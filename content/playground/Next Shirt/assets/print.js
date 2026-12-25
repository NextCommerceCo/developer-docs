(() => {
  const ASSETS = new URL('.', document.currentScript.src).pathname;
  const SPRITE = `${ASSETS}prints.svg`;
  const DESIGNS = [
    ['BP-01', 'Rearview'],
    ['BP-02', 'Contour'],
    ['BP-03', 'Burst'],
    ['BP-04', 'Orbit'],
    ['BP-05', 'Care Label'],
    ['BP-06', 'Night Shift'],
    ['BP-07', 'Echo'],
    ['BP-08', 'Scan'],
  ].map(([code, name]) => ({ code, name, href: `${SPRITE}#${code.toLowerCase()}` }));
  const CUSTOM = 'CUSTOM';
  const MAX_BYTES = 8 * 1024 * 1024;
  const TYPES = { 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/svg+xml': 'SVG', 'image/webp': 'WebP' };
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_QUANTITY = 10;
  const TONES = ['grey', 'gray', 'white', 'black', 'green', 'light-blue', 'pink', 'purple', 'yellow', 'orange', 'red'];

  const store = {
    get(key) {
      try {
        return JSON.parse(sessionStorage.getItem(key));
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        sessionStorage.setItem(key, JSON.stringify(value));
      } catch {}
    },
    drop(key) {
      try {
        sessionStorage.removeItem(key);
      } catch {}
    },
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const slug = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const designOf = (code) => DESIGNS.find((d) => d.code === code);
  const ready = (fn) => (window.nextReady ||= []).push(fn);

  /* Artwork */

  const live = new Map();
  const artworkUrl = (ref) => live.get(ref) ?? store.get(`ns:art:${ref}`) ?? '';

  const loadImage = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  async function thumbnail(src, size = 480) {
    const img = await loadImage(src);
    const scale = Math.min(1, size / Math.max(img.naturalWidth || size, img.naturalHeight || size));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.naturalWidth || size) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || size) * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.8);
  }

  /**
   * Demo: the file stays in this tab and the reference is local. A store uploads the file to its own
   * endpoint here and returns that URL, which is then sent as the line's `artwork_ref`.
   */
  async function saveArtwork(file) {
    const ref = `local:${Math.random().toString(36).slice(2, 10)}`;
    const url = URL.createObjectURL(file);
    await loadImage(url);
    live.set(ref, url);
    const small = await thumbnail(url).catch(() => null);
    if (small) store.set(`ns:art:${ref}`, small);
    return ref;
  }

  function refuse(file) {
    const megabytes = (file.size / 1024 / 1024).toFixed(1);
    if (!TYPES[file.type]) {
      const ext = (file.name.split('.').pop() || 'file').toUpperCase();
      return `"${file.name}" is a ${ext} file. Use a PNG, JPG, SVG or WebP image.`;
    }
    if (file.size > MAX_BYTES)
      return `"${file.name}" is ${megabytes} MB. The limit is 8 MB: export it smaller and try again.`;
    return '';
  }

  /* The picked print, and the line properties it sends */

  const propertiesOf = (pick) =>
    pick.code === CUSTOM
      ? { print: 'Custom artwork', print_code: CUSTOM, artwork: pick.artwork, artwork_ref: pick.ref }
      : { print: designOf(pick.code).name, print_code: pick.code };

  const svgEl = (name, attributes = {}, children = []) => {
    const el = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    el.append(...children);
    return el;
  };
  const TEE = { width: 864, height: 1152 };
  const PRINT_AREA = { x: 318, y: 275, width: 236, height: 315 };

  /** The recoloured tee drawings, for pages whose markup does not carry them. */
  function teeSymbols() {
    if ($('#tee-back')) return;
    const side = (name) => {
      const image = (extra) => svgEl('image', { href: `${ASSETS}img/tee-${name}.webp`, ...TEE, ...extra });
      const mask = svgEl('mask', { id: `tee-${name}-mask`, style: 'mask-type: alpha' }, [image()]);
      const body = svgEl('rect', { class: 'tee-body', ...TEE, mask: `url(#tee-${name}-mask)` });
      return [
        mask,
        svgEl('symbol', { id: `tee-${name}`, viewBox: `0 0 ${TEE.width} ${TEE.height}` }, [
          body,
          image({ class: 'tee-shade' }),
        ]),
      ];
    };
    document.body.append(svgEl('svg', { width: 0, height: 0, class: 'k', 'aria-hidden': 'true' }, side('back')));
  }

  /** A small back view of the tee with the line's print, in the row's colour. */
  function drawPrint(holder, properties) {
    const code = properties.print_code;
    const key = `${code}|${properties.artwork_ref ?? ''}`;
    if (holder.dataset.key === key) return;
    const design = designOf(code);
    const src = code === CUSTOM ? artworkUrl(properties.artwork_ref) : '';
    if (!design && !src) return;
    holder.dataset.key = key;
    holder.querySelector('.print-thumb')?.remove();
    teeSymbols();
    const print = design
      ? svgEl('svg', { class: 'mock-print', ...PRINT_AREA, viewBox: '0 0 300 400' }, [
          svgEl('use', { href: design.href }),
        ])
      : svgEl('image', { class: 'mock-art', href: src, ...PRINT_AREA, preserveAspectRatio: 'xMidYMid meet' });
    holder.append(
      svgEl('svg', { class: 'print-thumb', viewBox: '22 153 820 848', 'aria-hidden': 'true' }, [
        svgEl('use', { href: '#tee-back' }),
        print,
      ]),
    );
  }

  function showOnMockups(pick) {
    const design = designOf(pick.code);
    const src = pick.code === CUSTOM ? artworkUrl(pick.ref) : '';
    for (const use of $$('[data-print-use]')) {
      if (design) use.setAttribute('href', design.href);
      use.style.display = design ? '' : 'none';
    }
    for (const image of $$('[data-print-img]')) {
      if (src) image.setAttribute('href', src);
      image.style.display = src ? '' : 'none';
    }
    for (const el of $$('[data-print-name]')) el.textContent = design ? design.name : 'Your artwork';
    for (const el of $$('[data-print-code]')) el.textContent = pick.code;
    for (const plate of $$('[data-print-pick]'))
      plate.setAttribute('aria-pressed', String(plate.dataset.printPick === pick.code));
  }

  function configurator(root) {
    const key = `ns:pick:${root.dataset.printConfig || 'main'}`;
    const fields = Object.fromEntries(
      $$('[data-next-field^="properties."]', root).map((input) => [
        input.getAttribute('data-next-field').slice('properties.'.length),
        input,
      ]),
    );
    const file = $('[data-print-file]', root);
    const drop = $('[data-print-drop]', root);
    const error = $('[data-print-error]', root);
    const own = $('[data-print-own]', root);
    const fileBox = $('[data-print-filebox]', root);
    let pick = store.get(key) ?? { code: DESIGNS[0].code };
    let custom = pick.code === CUSTOM ? pick : store.get(`${key}:own`);
    if (custom && !artworkUrl(custom.ref)) custom = null;
    if (pick.code === CUSTOM && !custom) pick = { code: DESIGNS[0].code };
    let bound = false;

    const render = () => {
      const properties = propertiesOf(pick);
      for (const [name, input] of Object.entries(fields)) input.value = properties[name] ?? '';
      if (bound) Object.values(fields)[0]?.dispatchEvent(new Event('change', { bubbles: true }));
      const radio = $(`input[data-print-radio][value="${pick.code}"]`, root);
      if (radio) radio.checked = true;
      own.hidden = !custom;
      fileBox.hidden = !custom;
      if (custom) {
        $('[data-print-own-img]', root).src = artworkUrl(custom.ref);
        $('[data-print-filename]', root).textContent = custom.artwork;
      }
      showOnMockups(pick);
      store.set(key, pick);
      if (custom) store.set(`${key}:own`, custom);
      else store.drop(`${key}:own`);
    };

    const choose = (code) => {
      if (code === CUSTOM && !custom) return file.click();
      pick = code === CUSTOM ? custom : { code };
      error.textContent = '';
      render();
    };

    const take = async (picked) => {
      if (!picked) return;
      const refused = refuse(picked);
      if (refused) return void (error.textContent = refused);
      try {
        const ref = await saveArtwork(picked);
        custom = { code: CUSTOM, artwork: picked.name.slice(0, 80), ref };
        pick = custom;
        error.textContent = '';
        render();
      } catch {
        error.textContent = `"${picked.name}" could not be read as an image. Try another file.`;
      }
    };

    root.addEventListener('change', (e) => {
      if (e.target === file) {
        void take(file.files[0]);
        file.value = '';
      } else if (e.target.matches('input[type="radio"][data-print-radio]')) choose(e.target.value);
    });
    $('[data-print-replace]', root).addEventListener('click', () => file.click());
    $('[data-print-remove]', root).addEventListener('click', () => {
      custom = null;
      if (pick.code === CUSTOM) pick = { code: DESIGNS[0].code };
      render();
      file.focus();
    });
    for (const type of ['dragenter', 'dragover'])
      drop.addEventListener(type, (e) => {
        e.preventDefault();
        drop.toggleAttribute('data-over', true);
      });
    for (const type of ['dragleave', 'drop'])
      drop.addEventListener(type, (e) => {
        e.preventDefault();
        drop.toggleAttribute('data-over', false);
        if (type === 'drop') void take(e.dataTransfer?.files[0]);
      });

    render();
    ready(() => {
      bound = true;
      render();
    });
    return { choose, current: () => pick };
  }

  /* Bag: one cart group per package and print, so two prints of one tee stay two lines. */

  const groupOf = (packageId, properties = {}) =>
    `print:${packageId}:${properties.print_code ?? ''}:${properties.artwork_ref ?? ''}`;
  const same = (a = {}, b = {}) =>
    JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

  function setLine(next, line, quantity) {
    const id = groupOf(line.package_id, line.properties);
    if (quantity <= 0) return next.actions.setGroup(id, null);
    const properties = line.properties && Object.keys(line.properties).length ? { properties: line.properties } : {};
    return next.actions.setGroup(id, { lines: [{ packageId: line.package_id, quantity, ...properties }] });
  }

  function bindAdd(next, config) {
    const status = $('[data-print-status]');
    for (const button of $$('[data-print-add]')) {
      button.disabled = false;
      button.addEventListener('click', async () => {
        if (button.getAttribute('aria-busy') === 'true') return;
        button.setAttribute('aria-busy', 'true');
        try {
          const selector = await next.query(`selector.${button.dataset.printAdd}`);
          const picked = selector?.lines?.[0];
          if (!picked) return;
          const properties = picked.properties ?? propertiesOf(config.current());
          const inCart = next
            .snapshot()
            .cart.lines.find((l) => l.package_id === picked.package_id && same(l.properties, properties));
          const quantity = (inCart?.quantity ?? 0) + 1;
          if (quantity > MAX_QUANTITY) {
            if (status) status.textContent = `The bag holds up to ${MAX_QUANTITY} of one tee and print.`;
            return;
          }
          await setLine(next, { package_id: picked.package_id, properties }, quantity);
          if (status) status.textContent = `Added: ${picked.variant_title ?? 'tee'} with ${properties.print}.`;
        } finally {
          button.removeAttribute('aria-busy');
        }
      });
    }
  }

  function bindBag(next) {
    document.addEventListener('click', (e) => {
      const button = e.target.closest('[data-line-step], [data-line-remove]');
      const row = button?.closest('.line');
      if (!row) return;
      const line =
        next.snapshot().cart.lines[[...row.parentElement.children].filter((el) => el.matches('.line')).indexOf(row)];
      if (!line) return;
      const quantity = button.hasAttribute('data-line-remove') ? 0 : line.quantity + Number(button.dataset.lineStep);
      if (quantity > MAX_QUANTITY || (quantity < 1 && !button.hasAttribute('data-line-remove'))) return;
      void setLine(next, line, quantity);
    });
  }

  /* Lines: the tee's colour and its print on every bag, summary and receipt row */

  function dressRow(row, properties) {
    const variant = $('.line-variant', row)?.textContent ?? '';
    const parts = variant.split('/').map((part) => slug(part.trim()));
    const tone = TONES.find((name) => parts.includes(name));
    if (tone && row.dataset.tone !== tone) row.dataset.tone = tone;
    const quantity = Number($('[data-line-quantity]', row)?.textContent);
    const less = $('[data-line-step="-1"]', row);
    const more = $('[data-line-step="+1"]', row);
    if (less && less.disabled !== quantity <= 1) less.disabled = quantity <= 1;
    if (more && more.disabled !== quantity >= MAX_QUANTITY) more.disabled = quantity >= MAX_QUANTITY;
    const holder = $('.line-thumb', row);
    if (holder && properties?.print_code) drawPrint(holder, properties);
  }

  const rowProperties = (row) => {
    const read = (name) => $(`[data-next-query="properties.${name}"]`, row)?.textContent.trim() ?? '';
    return { print_code: read('print_code'), artwork_ref: read('artwork_ref') };
  };

  function dressLists(lists, propertiesFor) {
    const dress = () => {
      for (const list of lists) $$('.line', list).forEach((row, index) => dressRow(row, propertiesFor(row, index)));
    };
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        dress();
      });
    });
    for (const list of lists) observer.observe(list, { childList: true, subtree: true, characterData: true });
    dress();
  }

  /* Receipt: `order.lines` has no properties, so the tab keeps what each line was ordered with. */

  const orderRef = new URLSearchParams(location.search).get('ref_id');
  const printed = (line, upsell) => ({
    variant_title: line.variant_title ?? '',
    quantity: line.quantity,
    properties: line.properties ?? {},
    ...(upsell && { upsell }),
  });

  function rememberCart(next) {
    const save = () => {
      const lines = next.snapshot().cart.lines;
      if (lines.length)
        store.set(
          'ns:prints:pending',
          lines.map((l) => printed(l)),
        );
    };
    next.on('cart.updated', save);
    save();
  }

  function claimOrder() {
    if (!orderRef) return [];
    const kept = store.get(`ns:prints:${orderRef}`);
    if (kept) return kept;
    const pending = store.get('ns:prints:pending') ?? [];
    store.set(`ns:prints:${orderRef}`, pending);
    store.drop('ns:prints:pending');
    return pending;
  }

  function dressReceipt(list) {
    const kept = claimOrder();
    dressLists([list], (row, index) => {
      const line = kept[index];
      const variant = $('.line-variant', row)?.textContent.trim();
      if (!line || (line.variant_title && variant && line.variant_title !== variant)) return undefined;
      const note = $('[data-line-print]', row);
      if (note && line.properties.print && !note.textContent) {
        note.hidden = false;
        note.append(
          'Back print: ',
          Object.assign(document.createElement('b'), { textContent: line.properties.print }),
          ' ',
        );
        note.append(Object.assign(document.createElement('code'), { textContent: line.properties.print_code }));
        if (line.properties.artwork) note.append(` · ${line.properties.artwork}`);
      }
      return line.properties;
    });
  }

  /* Exit offer: the SDK shows the template once; this keeps the keyboard inside it while it is open. */

  function exitOffer(next) {
    const template = $('template[data-template="exit-offer"]');
    if (!template || store.get('ns:exit')) return;
    const code = $('[data-coupon-code]', template.content)?.dataset.couponCode;
    let opener;
    const trap = (e) => {
      const popup = $('.exit-intent-popup');
      if (e.key !== 'Tab' || !popup) return;
      const stops = $$('button, [href]', popup);
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!popup.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    next.on('promotion.viewed', (promotion) => {
      if (promotion.type !== 'exit_intent') return;
      store.set('ns:exit', 1);
      opener = document.activeElement;
      document.addEventListener('keydown', trap);
      $('.exit-intent-popup button')?.focus();
    });
    next.on('promotion.clicked', (promotion) => {
      const status = $('[data-print-status]') ?? $('[data-exit-status]');
      if (promotion.type === 'exit_intent' && promotion.coupon_code && status)
        status.textContent = `Code ${promotion.coupon_code} is saved: its discount shows on the bag.`;
    });
    next.on('promotion.closed', (promotion) => {
      if (promotion.type !== 'exit_intent') return;
      document.removeEventListener('keydown', trap);
      if (opener instanceof HTMLElement && opener !== document.body) opener.focus();
    });
    if (code && next.snapshot().cart.coupons.includes(code)) return;
    void next.exitIntent({ id: 'exit-offer', name: 'Exit offer', template: 'exit-offer' });
  }

  /* Page */

  const root = $('[data-print-config]');
  const config = root && configurator(root);
  for (const plate of $$('[data-print-pick]'))
    plate.addEventListener('click', () => {
      config?.choose(plate.dataset.printPick);
      $(plate.dataset.printGo || '#buy')?.scrollIntoView();
    });

  const cartLists = $$('[data-next-each="cart.lines"]');
  if (cartLists.length) dressLists(cartLists, (row) => rowProperties(row));
  const receipt = $('[data-next-each="order.lines"]');
  if (receipt) dressReceipt(receipt);
  else claimOrder();

  ready((next) => {
    if (config) bindAdd(next, config);
    if (cartLists.length) bindBag(next);
    if ($('form[data-next-checkout]')) rememberCart(next);
    if (orderRef && config)
      next.on('upsell.accepted', () => {
        const kept = claimOrder();
        const properties = propertiesOf(config.current());
        store.set(`ns:prints:${orderRef}`, [...kept, printed({ quantity: 1, properties }, true)]);
      });
    exitOffer(next);
  });
})();
