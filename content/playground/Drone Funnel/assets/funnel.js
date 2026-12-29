(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const ready = (fn) => (window.nextReady ||= []).push(fn);

  /* Texts: `nextConfig.translations` in the page's language (`xx-YY`, then `xx`), else the English on the page. */

  const TEXTS = Object.fromEntries(
    Object.entries(window.nextConfig?.translations ?? {}).map(([code, texts]) => [code.toLowerCase(), texts]),
  );
  let lang = new URLSearchParams(location.search).get('lang') || window.nextConfig?.locale || '';
  const t = (key, fallback, vars = {}) =>
    (TEXTS[lang.toLowerCase()]?.[key] ?? TEXTS[lang.toLowerCase().split(/[-_]/)[0]]?.[key] ?? fallback)?.replace(
      /\{\{(\w+)\}\}/g,
      (match, name) => vars[name] ?? match,
    );

  /** `data-next-i18n` on an element that came from a `<template>`, which the SDK's own binding does not reach. */
  function localize(el) {
    for (const part of el.getAttribute('data-next-i18n').split(';')) {
      const [, attribute, key] = /^\s*(?:\[([^\]]*)\])?(.*)$/.exec(part);
      const text = t(key.trim());
      if (text === undefined) continue;
      if (attribute) {
        if (el.getAttribute(attribute) !== text) el.setAttribute(attribute, text);
      } else if (!el.children.length && el.textContent !== text) el.textContent = text;
    }
  }
  const localizeIn = (root) => {
    if (root.matches('[data-next-i18n]')) localize(root);
    $$('[data-next-i18n]', root).forEach(localize);
  };

  /** `data-empty-i18n="key"`: the key's text as the element's `data-next-empty`, which the SDK reads on every render. */
  function emptyTexts() {
    for (const el of $$('[data-empty-i18n]')) {
      const text = t(el.dataset.emptyI18n);
      const shown = el.getAttribute('data-next-empty');
      if (text === undefined || text === shown) continue;
      el.setAttribute('data-next-empty', text);
      if (el.textContent === shown) el.textContent = text;
    }
  }

  function translate() {
    emptyTexts();
    localizeIn(document.body);
  }

  /* Exit offer: the SDK shows the template once; this keeps the keyboard inside it while it is open. */

  const SEEN = 'dh:exit';
  const seen = () => {
    try {
      return !!sessionStorage.getItem(SEEN);
    } catch {
      return false;
    }
  };
  const markSeen = () => {
    try {
      sessionStorage.setItem(SEEN, '1');
    } catch {}
  };

  function exitOffer(next) {
    const template = $('template[data-template="exit-offer"]');
    if (!template || seen()) return;
    const code = $('[data-coupon-code]', template.content)?.dataset.couponCode;
    if (code && next.snapshot().cart.coupons.includes(code)) return;

    let opener;
    const trap = (e) => {
      const popup = $('.exit-intent-popup');
      if (e.key !== 'Tab' || !popup) return;
      const stops = $$('button, [href]', popup);
      const first = stops[0];
      const last = stops[stops.length - 1];
      const inside = popup.contains(document.activeElement);
      if (!inside || (!e.shiftKey && document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    };

    next.on('promotion.viewed', (promotion) => {
      if (promotion.type !== 'exit_intent') return;
      markSeen();
      opener = document.activeElement;
      document.addEventListener('keydown', trap);
      $('.exit-intent-popup button')?.focus();
    });
    next.on('promotion.clicked', (promotion) => {
      const status = $('[data-exit-status]');
      if (promotion.type === 'exit_intent' && promotion.coupon_code && status)
        status.textContent = t('page.common.exit_saved', 'Code {{code}} is saved: its discount shows in the total.', {
          code: promotion.coupon_code,
        });
    });
    next.on('promotion.closed', (promotion) => {
      if (promotion.type !== 'exit_intent') return;
      document.removeEventListener('keydown', trap);
      if (opener instanceof HTMLElement && opener !== document.body) opener.focus();
    });
    void next.exitIntent({ id: 'exit-offer', name: 'Exit offer', template: 'exit-offer' });
  }

  /* Page: this runs before the SDK binds, so a `?lang=` or `nextConfig.locale` fallback is in place for its first render. */

  if (lang) translate();
  new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) localizeIn(node);
  }).observe(document.body, { childList: true, subtree: true });

  ready((next) => {
    if (!lang) {
      lang = next.snapshot().campaign?.language || '';
      translate();
    }
    exitOffer(next);
  });
})();
