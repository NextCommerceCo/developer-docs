/**
 * pm-debug.js — on-screen postMessage / iframe debugger (for Apple Pay on a phone, no devtools).
 *
 * OFF unless the URL carries ?pmdebug=…  (sticky for the tab via sessionStorage)
 *   ?pmdebug=1      log incoming + outgoing messages
 *   ?pmdebug=in     incoming only — does NOT wrap iframe.contentWindow (use if the wrapper is suspected
 *                   of changing behaviour)
 *   ?pmdebug=full   like 1, without truncating long strings
 *   ?pmdebug=0      turn off
 * Flags combine: ?pmdebug=in,full
 *
 * Must run BEFORE the SDK / payment.js (plain <script> at the top of the page body, not deferred).
 *
 * What it records
 *   ⬇ in    window "message" events: origin, which iframe sent it, data
 *   ⬆ out   postMessage() calls made through iframe.contentWindow / event.source / MessagePort
 *   ▣ frame iframes added / loaded / src+allow changes (allow="payment" matters for Apple Pay)
 *   ✖ err   window errors, unhandled rejections, CSP violations, console.error / console.warn
 *   ⇄ net   fetch / XHR: method, URL without query, status, duration (no bodies)
 *   ★ evt   "next:*" SDK events, taps on express buttons, focus moving into an iframe
 *
 * It cannot see what happens INSIDE a cross-origin iframe (e.g. ApplePaySession calls made there) —
 * only what crosses the boundary to this page.
 */
(function () {
  'use strict';

  var KEY = 'pmdebug';
  var param = /[?&]pmdebug=([^&#]*)/.exec(location.search);
  var mode = null;
  try {
    if (param) {
      if (param[1] === '0') sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, decodeURIComponent(param[1]) || '1');
    }
    mode = sessionStorage.getItem(KEY);
  } catch (e) {
    mode = param && param[1] !== '0' ? decodeURIComponent(param[1]) || '1' : null;
  }
  if (!mode || window.__pmDebug) return;

  var flags = mode.split(',');
  var HOOK_OUT = flags.indexOf('in') === -1;
  var MAX_STR = flags.indexOf('full') === -1 ? 300 : Infinity;
  var MAX_ENTRIES = 600;
  var STORE = 'pmdebug:log';

  var t0 = performance.now();
  var entries = [];
  var listeners = [];

  /* ---------- serialising ---------- */

  function short(s) {
    s = String(s);
    return s.length > MAX_STR ? s.slice(0, MAX_STR) + '…(' + s.length + ' chars)' : s;
  }

  function plain(v, depth, seen) {
    if (v === null || v === undefined) return v === null ? null : '[undefined]';
    var t = typeof v;
    if (t === 'string') return short(v);
    if (t === 'number' || t === 'boolean') return v;
    if (t === 'function') return '[function ' + (v.name || '') + ']';
    if (t === 'bigint' || t === 'symbol') return String(v);
    if (v instanceof Error) return { name: v.name, message: v.message, stack: short(v.stack || '') };
    if (typeof ArrayBuffer !== 'undefined' && (v instanceof ArrayBuffer || ArrayBuffer.isView(v))) {
      return '[' + v.constructor.name + ' ' + v.byteLength + ' bytes]';
    }
    if (typeof MessagePort !== 'undefined' && v instanceof MessagePort) return '[MessagePort]';
    if (seen.indexOf(v) !== -1) return '[circular]';
    if (depth > 6) return '[…]';
    seen.push(v);
    var out;
    try {
      if (Array.isArray(v)) {
        out = v.slice(0, 50).map(function (x) { return plain(x, depth + 1, seen); });
        if (v.length > 50) out.push('…' + (v.length - 50) + ' more');
      } else {
        out = {};
        Object.keys(v).slice(0, 60).forEach(function (k) { out[k] = plain(v[k], depth + 1, seen); });
      }
    } catch (e) {
      out = '[unreadable: ' + e.message + ']';
    }
    seen.pop();
    return out;
  }

  function dump(v) {
    if (typeof v === 'string') {
      // Many bridges send JSON as a string — show it parsed when it is.
      try { return 'string(JSON) ' + JSON.stringify(plain(JSON.parse(v), 0, []), null, 2); } catch (e) { return short(v); }
    }
    try { return JSON.stringify(plain(v, 0, []), null, 2); } catch (e) { return '[unserialisable: ' + e.message + ']'; }
  }

  /** A one-line hint of what a message is: its type/event/action/name field. */
  function hint(v) {
    if (typeof v === 'string') {
      try { v = JSON.parse(v); } catch (e) { return short(v).slice(0, 60); }
    }
    if (!v || typeof v !== 'object') return String(v);
    var keys = ['type', 'event', 'eventName', 'action', 'name', 'method', 'messageType', 'cmd', 'command', 'kind'];
    for (var i = 0; i < keys.length; i++) {
      if (typeof v[keys[i]] === 'string' || typeof v[keys[i]] === 'number') return keys[i] + '=' + v[keys[i]];
    }
    var own = [];
    try { own = Object.keys(v); } catch (e) { /* ignore */ }
    return '{' + own.slice(0, 5).join(', ') + (own.length > 5 ? ', …' : '') + '}';
  }

  /* ---------- log store ---------- */

  var saveTimer = 0;
  function save() {
    saveTimer = 0;
    try { sessionStorage.setItem(STORE, JSON.stringify(entries.slice(-300))); } catch (e) { /* quota / private mode */ }
  }

  function add(kind, title, body) {
    var entry = {
      k: kind,
      t: Math.round(performance.now() - t0),
      w: new Date().toISOString().slice(11, 23),
      title: String(title),
      body: body === undefined ? '' : typeof body === 'string' ? body : dump(body),
    };
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
    if (!saveTimer) saveTimer = setTimeout(save, 400);
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](entry); } catch (e) { /* UI must never break logging */ }
    }
    return entry;
  }

  try {
    var old = JSON.parse(sessionStorage.getItem(STORE) || '[]');
    if (old.length) {
      entries = old.map(function (e) { e.old = true; return e; });
      add('info', '──── new page load ────', location.pathname);
    }
  } catch (e) { /* ignore */ }

  /* ---------- iframe identification ---------- */

  var cwDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  var realContentWindow = cwDesc.get;

  function frameLabel(frame) {
    var src = frame.getAttribute('src') || (frame.hasAttribute('srcdoc') ? 'srcdoc' : 'about:blank');
    try {
      var u = new URL(src, location.href);
      if (u.protocol === 'http:' || u.protocol === 'https:') src = u.host + u.pathname;
    } catch (e) { /* keep raw */ }
    return 'iframe' + (frame.id ? '#' + frame.id : '') + (frame.name ? '[name=' + frame.name + ']' : '') + ' ' + short(src).slice(0, 80);
  }

  function frameOf(win) {
    var frames = document.querySelectorAll('iframe');
    for (var i = 0; i < frames.length; i++) {
      try { if (realContentWindow.call(frames[i]) === win) return frames[i]; } catch (e) { /* ignore */ }
    }
    return null;
  }

  function whoIs(win) {
    if (!win) return 'no source (worker / port / extension)';
    if (win === window) return 'this page (self)';
    try { if (win === window.parent && window.parent !== window) return 'parent window'; } catch (e) { /* ignore */ }
    try { if (win === window.opener) return 'opener window'; } catch (e) { /* ignore */ }
    var frame = frameOf(win);
    return frame ? frameLabel(frame) : 'window that is not a direct child iframe (nested frame / popup / removed iframe)';
  }

  /* ---------- outgoing: wrap cross-origin iframe windows ---------- */

  var toProxy = new WeakMap();
  var srcDesc = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'source');
  var realSource = function (ev) { return srcDesc.get.call(ev); };

  function isCrossOrigin(win) {
    try { return !win.location.href; } catch (e) { return true; }
  }

  function logOut(target, args) {
    var message = args[0];
    var opts = args[1];
    var targetOrigin = typeof opts === 'string' ? opts : opts && opts.targetOrigin !== undefined ? opts.targetOrigin : '/ (default: same origin only!)';
    add('out', '⬆ → ' + whoIs(target) + ' · ' + hint(message), 'targetOrigin: ' + targetOrigin + '\n' + dump(message));
  }

  function wrap(win) {
    // Same-origin frames are returned untouched: scripts reach deep into them and a wrapper would break that.
    if (!win || !isCrossOrigin(win)) return win;
    var proxy = toProxy.get(win);
    if (proxy) return proxy;

    var post = function () {
      try { logOut(win, arguments); } catch (e) { /* never block the real call */ }
      try {
        return win.postMessage.apply(win, arguments);
      } catch (err) {
        add('err', '✖ postMessage threw: ' + err.message, { to: whoIs(win), error: err });
        throw err;
      }
    };

    proxy = new Proxy(win, {
      get: function (target, key) {
        if (key === 'postMessage') return post;
        var value = target[key];
        if (value === target) return proxy; // window / self / frames
        return typeof value === 'function' ? value.bind(target) : value; // focus / blur / close
      },
      set: function (target, key, value) {
        target[key] = value;
        return true;
      },
    });
    toProxy.set(win, proxy);
    return proxy;
  }

  if (HOOK_OUT && typeof Proxy === 'function') {
    try {
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
        configurable: true,
        enumerable: cwDesc.enumerable,
        get: function () { return wrap(realContentWindow.call(this)); },
      });
      // event.source must be the same object as iframe.contentWindow, or `e.source === frame.contentWindow`
      // checks in payment.js would start failing because of this debugger.
      Object.defineProperty(MessageEvent.prototype, 'source', {
        configurable: true,
        enumerable: srcDesc.enumerable,
        get: function () {
          var real = realSource(this);
          return (real && toProxy.get(real)) || real;
        },
      });
    } catch (e) {
      add('err', '✖ pm-debug could not hook outgoing messages', e);
    }
  }

  if (typeof MessagePort !== 'undefined') {
    var portPost = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (message) {
      try { add('out', '⬆ → MessagePort · ' + hint(message), message); } catch (e) { /* ignore */ }
      return portPost.apply(this, arguments);
    };
  }

  /* ---------- incoming ---------- */

  window.addEventListener('message', function (ev) {
    var source = null;
    try { source = realSource(ev); } catch (e) { /* ignore */ }
    var ports = ev.ports ? ev.ports.length : 0;
    add('in', '⬇ ← ' + whoIs(source) + ' · ' + hint(ev.data), 'origin: ' + ev.origin + (ports ? '\nports: ' + ports : '') + '\n' + dump(ev.data));
    for (var i = 0; i < ports; i++) {
      // Listening does not start the port, so this cannot steal messages from the real receiver.
      ev.ports[i].addEventListener('message', function (pe) {
        add('in', '⬇ ← MessagePort (' + ev.origin + ') · ' + hint(pe.data), pe.data);
      });
    }
  }, true);

  /* ---------- iframes ---------- */

  function frameInfo(frame) {
    var r = frame.getBoundingClientRect();
    return {
      src: short(frame.getAttribute('src') || ''),
      id: frame.id || undefined,
      name: frame.name || undefined,
      allow: frame.getAttribute('allow') === null ? '(no allow attribute — cross-origin Apple Pay needs allow="payment")' : frame.getAttribute('allow'),
      sandbox: frame.getAttribute('sandbox') === null ? undefined : frame.getAttribute('sandbox'),
      size: Math.round(r.width) + 'x' + Math.round(r.height),
      inside: frame.parentElement ? (frame.parentElement.id ? '#' + frame.parentElement.id : frame.parentElement.className || frame.parentElement.tagName) : undefined,
    };
  }

  var seenFrames = new WeakSet();
  function watchFrame(frame) {
    if (seenFrames.has(frame)) return;
    seenFrames.add(frame);
    add('frame', '▣ added ' + frameLabel(frame), frameInfo(frame));
    frame.addEventListener('load', function () { add('frame', '▣ loaded ' + frameLabel(frame), frameInfo(frame)); });
    frame.addEventListener('error', function () { add('err', '✖ iframe error ' + frameLabel(frame)); });
  }

  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'IFRAME') watchFrame(node);
    else if (node.querySelectorAll) Array.prototype.forEach.call(node.querySelectorAll('iframe'), watchFrame);
  }

  new MutationObserver(function (records) {
    records.forEach(function (record) {
      if (record.type === 'attributes') {
        if (record.target.tagName === 'IFRAME' && seenFrames.has(record.target)) {
          add('frame', '▣ ' + record.attributeName + ' changed ' + frameLabel(record.target), frameInfo(record.target));
        }
        return;
      }
      Array.prototype.forEach.call(record.addedNodes, scan);
      Array.prototype.forEach.call(record.removedNodes, function (node) {
        if (node.nodeType !== 1) return;
        var gone = node.tagName === 'IFRAME' ? [node] : node.querySelectorAll ? node.querySelectorAll('iframe') : [];
        Array.prototype.forEach.call(gone, function (frame) { add('frame', '▣ removed ' + frameLabel(frame)); });
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'allow'] });
  scan(document.documentElement);

  /* ---------- errors ---------- */

  window.addEventListener('error', function (ev) {
    if (ev.target && ev.target !== window && ev.target.tagName) {
      add('err', '✖ failed to load <' + ev.target.tagName.toLowerCase() + '> ' + short(ev.target.src || ev.target.href || ''));
    } else {
      add('err', '✖ ' + ev.message, { at: (ev.filename || '') + ':' + ev.lineno + ':' + ev.colno, error: ev.error });
    }
  }, true);

  window.addEventListener('unhandledrejection', function (ev) {
    add('err', '✖ unhandled rejection: ' + (ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason)), ev.reason);
  });

  document.addEventListener('securitypolicyviolation', function (ev) {
    add('err', '✖ CSP blocked ' + ev.effectiveDirective, { blocked: ev.blockedURI, policy: short(ev.originalPolicy) });
  });

  ['error', 'warn'].forEach(function (level) {
    var original = console[level];
    console[level] = function () {
      try {
        var parts = Array.prototype.map.call(arguments, function (a) { return typeof a === 'string' ? a : dump(a); });
        add(level === 'error' ? 'err' : 'warn', (level === 'error' ? '✖' : '⚠') + ' console.' + level + ': ' + parts.join(' ').slice(0, 120), parts.join(' '));
      } catch (e) { /* ignore */ }
      return original.apply(console, arguments);
    };
  });

  /* ---------- network (no bodies: they may hold customer data) ---------- */

  function cleanUrl(url) {
    try {
      var u = new URL(String(url), location.href);
      return u.origin + u.pathname + (u.search ? '?…' : '');
    } catch (e) {
      return short(url);
    }
  }

  if (window.fetch) {
    var realFetch = window.fetch;
    window.fetch = function (input, init) {
      var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
      var url = cleanUrl(input && input.url ? input.url : input);
      var started = performance.now();
      var promise = realFetch.apply(this, arguments);
      promise.then(function (res) {
        add(res.ok ? 'net' : 'err', (res.ok ? '⇄ ' : '✖ ') + method + ' ' + res.status + ' ' + url, Math.round(performance.now() - started) + ' ms');
      }, function (err) {
        add('err', '✖ ' + method + ' FAILED ' + url, { ms: Math.round(performance.now() - started), error: err });
      });
      return promise;
    };
  }

  var xhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var xhr = this;
    var started = performance.now();
    xhr.addEventListener('loadend', function () {
      var ok = xhr.status >= 200 && xhr.status < 400;
      add(ok ? 'net' : 'err', (ok ? '⇄ ' : '✖ ') + String(method).toUpperCase() + ' ' + (xhr.status || 'FAILED') + ' ' + cleanUrl(url) + ' (xhr)', Math.round(performance.now() - started) + ' ms');
    });
    return xhrOpen.apply(this, arguments);
  };

  /* ---------- SDK events and taps ---------- */

  var realDispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    try {
      if (ev && typeof ev.type === 'string' && ev.type.indexOf('next:') === 0) add('evt', '★ ' + ev.type, ev.detail === undefined ? '' : ev.detail);
    } catch (e) { /* ignore */ }
    return realDispatch.apply(this, arguments);
  };

  var EXPRESS = '[data-next-express-native],[data-next-express-checkout]';
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest(EXPRESS) : null;
    if (!el) return;
    var btn = ev.target.closest('button,[role=button],a') || ev.target;
    add('evt', '★ tap on page element in express area', {
      target: btn.tagName.toLowerCase() + (btn.className ? '.' + String(btn.className).trim().replace(/\s+/g, '.') : ''),
      native: el.getAttribute('data-next-express-native') || undefined,
    });
  }, true);

  // A tap inside a cross-origin iframe never reaches this page as a click; the window losing focus to the
  // iframe is the only trace of it.
  window.addEventListener('blur', function () {
    setTimeout(function () {
      var el = document.activeElement;
      if (el && el.tagName === 'IFRAME') add('evt', '★ focus moved into ' + frameLabel(el) + ' (tap inside iframe)');
    }, 0);
  });

  document.addEventListener('visibilitychange', function () { add('evt', '★ page ' + document.visibilityState); });
  window.addEventListener('pagehide', save);

  /* ---------- environment ---------- */

  function env() {
    var info = {
      url: location.origin + location.pathname,
      userAgent: navigator.userAgent,
      secureContext: window.isSecureContext,
      insideIframe: window.top !== window,
      mode: mode + (HOOK_OUT ? ' (incoming + outgoing)' : ' (incoming only)'),
      PaymentRequest: typeof window.PaymentRequest,
      ApplePaySession: typeof window.ApplePaySession,
    };
    if (window.ApplePaySession) {
      try { info.canMakePayments = window.ApplePaySession.canMakePayments(); } catch (e) { info.canMakePayments = 'threw: ' + e.message; }
      try {
        for (var v = 16; v >= 1; v--) if (window.ApplePaySession.supportsVersion(v)) { info.applePayVersion = v; break; }
      } catch (e) { info.applePayVersion = 'threw: ' + e.message; }
    } else {
      info.note = 'No ApplePaySession on this page: not Safari/iOS WebKit, not HTTPS, or an in-app browser that hides it.';
    }
    try {
      var cfg = window.nextConfig || {};
      info.sdkExpressCheckout = cfg.paymentConfig && cfg.paymentConfig.expressCheckout;
    } catch (e) { /* ignore */ }
    return info;
  }
  add('info', 'ℹ environment', env());

  /* ---------- export ---------- */

  function line(e) {
    return '[' + e.w + ' +' + e.t + 'ms] ' + e.title + (e.body ? '\n' + e.body.replace(/^/gm, '    ') : '');
  }
  function exportText() {
    return 'pm-debug log — ' + new Date().toISOString() + '\n' + location.href.split('?')[0] + '\n\n' + entries.map(line).join('\n');
  }

  window.__pmDebug = {
    entries: entries,
    text: exportText,
    log: function (title, body) { return add('info', 'ℹ ' + title, body); },
    clear: function () { entries.length = 0; save(); },
  };

  /* ---------- UI ---------- */

  var COLORS = { in: '#7ee787', out: '#79c0ff', err: '#ff7b72', warn: '#e3b341', frame: '#d2a8ff', net: '#8b949e', evt: '#ffa657', info: '#c9d1d9' };
  var FILTERS = [
    ['all', 'All'],
    ['msg', 'Messages'],
    ['err', 'Errors'],
    ['frame', 'Iframes'],
    ['net', 'Network'],
    ['evt', 'Events'],
  ];

  function matches(entry, filter) {
    if (filter === 'all') return true;
    if (filter === 'msg') return entry.k === 'in' || entry.k === 'out';
    if (filter === 'err') return entry.k === 'err' || entry.k === 'warn';
    return entry.k === filter;
  }

  function el(tag, css, text) {
    var node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mountUi() {
    var host = el('div');
    host.id = 'pm-debug-root';
    host.style.cssText = 'position:fixed;z-index:2147483647;left:0;bottom:0;width:0;height:0;';
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    var FONT = 'font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;';
    var BTN = FONT + 'background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:6px;padding:7px 10px;margin:0;-webkit-appearance:none;appearance:none;';

    var open = false;
    var paused = false;
    var filter = 'all';
    var errors = 0;

    var pill = el('button', FONT + 'position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));background:#0d1117;color:#7ee787;border:1px solid #30363d;border-radius:999px;padding:8px 12px;box-shadow:0 2px 10px rgba(0,0,0,.4);-webkit-appearance:none;appearance:none;');
    var panel = el('div', FONT + 'position:fixed;left:0;right:0;bottom:0;height:62vh;display:none;flex-direction:column;background:#0d1117;color:#c9d1d9;border-top:1px solid #30363d;box-shadow:0 -4px 20px rgba(0,0,0,.5);padding-bottom:env(safe-area-inset-bottom,0px);box-sizing:border-box;');
    var bar = el('div', 'display:flex;gap:6px;padding:8px;overflow-x:auto;flex:none;border-bottom:1px solid #30363d;-webkit-overflow-scrolling:touch;');
    var chips = el('div', 'display:flex;gap:6px;padding:8px;overflow-x:auto;flex:none;border-bottom:1px solid #30363d;-webkit-overflow-scrolling:touch;');
    var list = el('div', 'flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;');
    var status = el('div', 'flex:none;padding:4px 8px;color:#8b949e;border-top:1px solid #30363d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;');

    function button(label, onTap) {
      var b = el('button', BTN + 'flex:none;white-space:nowrap;', label);
      b.type = 'button';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); onTap(b); });
      return b;
    }

    function updatePill() {
      var msgs = entries.filter(function (e) { return !e.old && (e.k === 'in' || e.k === 'out'); }).length;
      pill.textContent = 'PM ' + msgs + (errors ? ' · ✖' + errors : '');
      pill.style.color = errors ? '#ff7b72' : '#7ee787';
      status.textContent = entries.length + ' entries · ' + (HOOK_OUT ? 'in+out' : 'in only') + (paused ? ' · PAUSED (still recording)' : '') + ' · tap a row for detail';
    }

    function row(entry) {
      var wrap = el('div', 'border-bottom:1px solid #21262d;padding:6px 8px;' + (entry.old ? 'opacity:.55;' : ''));
      var head = el('div', 'display:flex;gap:8px;align-items:baseline;');
      head.appendChild(el('span', 'color:#8b949e;flex:none;', '+' + entry.t));
      head.appendChild(el('span', 'color:' + (COLORS[entry.k] || '#c9d1d9') + ';word-break:break-word;min-width:0;', entry.title));
      wrap.appendChild(head);
      if (entry.body) {
        var body = el('pre', FONT + 'display:none;margin:6px 0 0;padding:6px;background:#161b22;border-radius:6px;white-space:pre-wrap;word-break:break-word;color:#c9d1d9;-webkit-user-select:text;user-select:text;', entry.body);
        wrap.appendChild(body);
        head.style.cursor = 'pointer';
        head.addEventListener('click', function () { body.style.display = body.style.display === 'none' ? 'block' : 'none'; });
        // Messages and errors are what this is for: show them expanded.
        if (!entry.old && (entry.k === 'in' || entry.k === 'out' || entry.k === 'err')) body.style.display = 'block';
      }
      return wrap;
    }

    function render() {
      list.textContent = '';
      var frag = document.createDocumentFragment();
      entries.forEach(function (entry) { if (matches(entry, filter)) frag.appendChild(row(entry)); });
      list.appendChild(frag);
      list.scrollTop = list.scrollHeight;
      updatePill();
    }

    function toggle(next) {
      open = next;
      panel.style.display = open ? 'flex' : 'none';
      pill.style.display = open ? 'none' : 'block';
      if (open) render();
    }

    function flash(b, text) {
      var label = b.textContent;
      b.textContent = text;
      setTimeout(function () { b.textContent = label; }, 1200);
    }

    function copy(b) {
      var text = exportText();
      var fallback = function () {
        var ta = el('textarea', 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;');
        ta.value = text;
        root.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
        ta.remove();
        flash(b, ok ? 'Copied ✓' : 'Copy failed');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { flash(b, 'Copied ✓'); }, fallback);
      } else {
        fallback();
      }
    }

    bar.appendChild(button('Close', function () { toggle(false); }));
    bar.appendChild(button('Copy all', copy));
    if (navigator.share) {
      bar.appendChild(button('Share', function () {
        navigator.share({ title: 'pm-debug log', text: exportText() }).catch(function () { /* cancelled */ });
      }));
    }
    bar.appendChild(button('Pause', function (b) {
      paused = !paused;
      b.textContent = paused ? 'Resume' : 'Pause';
      if (!paused) render();
      updatePill();
    }));
    bar.appendChild(button('Mark', function () { add('info', '──── mark ────'); }));
    bar.appendChild(button('Clear', function () {
      entries.length = 0;
      errors = 0;
      save();
      add('info', 'ℹ environment', env());
      render();
    }));
    bar.appendChild(button('Off', function () {
      try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(STORE); } catch (e) { /* ignore */ }
      location.replace(location.href.replace(/([?&])pmdebug=[^&#]*&?/, '$1').replace(/[?&]$/, ''));
    }));

    var chipButtons = {};
    FILTERS.forEach(function (f) {
      chipButtons[f[0]] = button(f[1], function () {
        filter = f[0];
        Object.keys(chipButtons).forEach(function (k) {
          chipButtons[k].style.background = k === filter ? '#1f6feb' : '#21262d';
          chipButtons[k].style.color = k === filter ? '#fff' : '#c9d1d9';
        });
        render();
      });
      chips.appendChild(chipButtons[f[0]]);
    });
    chipButtons.all.style.background = '#1f6feb';
    chipButtons.all.style.color = '#fff';

    pill.type = 'button';
    pill.addEventListener('click', function () { toggle(true); });

    panel.appendChild(bar);
    panel.appendChild(chips);
    panel.appendChild(list);
    panel.appendChild(status);
    root.appendChild(pill);
    root.appendChild(panel);
    (document.body || document.documentElement).appendChild(host);

    listeners.push(function (entry) {
      if (entry.k === 'err') errors++;
      updatePill();
      if (!open || paused || !matches(entry, filter)) return;
      var stick = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      list.appendChild(row(entry));
      if (stick) list.scrollTop = list.scrollHeight;
    });

    errors = entries.filter(function (e) { return !e.old && e.k === 'err'; }).length;
    updatePill();
  }

  if (document.body) mountUi();
  else document.addEventListener('DOMContentLoaded', mountUi);
})();
