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
  const TONES = [
    'gray',
    'grey',
    'white',
    'black',
    'green',
    'blue',
    'light-blue',
    'pink',
    'violet',
    'purple',
    'yellow',
    'orange',
    'red',
  ];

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

  /* Texts: `nextConfig.translations` in the page's language (`xx-YY`, then `xx`), else the English written here. */

  const TEXTS = Object.fromEntries(
    Object.entries(window.nextConfig?.translations ?? {}).map(([code, texts]) => [code.toLowerCase(), texts]),
  );
  let lang = new URLSearchParams(location.search).get('lang') || window.nextConfig?.locale || '';
  const baseLang = () => lang.toLowerCase().split(/[-_]/)[0];
  const t = (key, fallback, vars = {}) =>
    (TEXTS[lang.toLowerCase()]?.[key] ?? TEXTS[baseLang()]?.[key] ?? fallback)?.replace(
      /\{\{(\w+)\}\}/g,
      (match, name) => vars[name] ?? match,
    );

  /** `data-next-i18n` on an element the SDK rendered from a `<template>`, which its own binding does not reach. */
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

  /** The texts and links this script owns outside the print picker. */
  function pageTexts() {
    if (lang) document.documentElement.lang = lang;
    document.documentElement.style.setProperty('--tee-word', JSON.stringify(t('page.print.tee', 'Tee')));
    for (const plate of $$('[data-print-pick]')) {
      const design = designOf(plate.dataset.printPick);
      if (design) plate.setAttribute('aria-label', t('page.print.choose_design', 'Choose {{name}}, {{code}}', design));
    }
    for (const link of $$('.langs a')) {
      const url = new URL(location.href);
      url.searchParams.set('lang', link.hreflang);
      link.href = url.href;
      if (link.hreflang === (baseLang() || 'en')) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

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
   * Demo: nothing is uploaded, the file stays in this tab, and the URL is made up. A store uploads the
   * file to its own endpoint here and sends the URL it gets back as the line's `artwork_ref`.
   */
  async function saveArtwork(file) {
    const id = Math.random().toString(36).slice(2, 10);
    const name = slug(file.name.replace(/\.[^.]*$/, '')).replace(/^-+|-+$/g, '').slice(0, 40) || 'artwork';
    const ref = `https://uploads.example.com/artwork/${id}/${name}.${TYPES[file.type].toLowerCase()}`;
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
      const ext = /\.([^.]+)$/.exec(file.name)?.[1].toUpperCase();
      if (!ext)
        return t(
          'page.print.wrong_type_unknown',
          '"{{name}}" is not an image file. Use a PNG, JPG, SVG or WebP image.',
          { name: file.name },
        );
      return t('page.print.wrong_type', '"{{name}}" is a {{type}} file. Use a PNG, JPG, SVG or WebP image.', {
        name: file.name,
        type: ext,
      });
    }
    if (file.size > MAX_BYTES)
      return t('page.print.too_large', '"{{name}}" is {{size}} MB. The limit is 8 MB: export it smaller and try again.', {
        name: file.name,
        size: megabytes,
      });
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
  const PRINT_AREA = { x: 292, y: 290, width: 280, height: 373 };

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

  /** A small back view of the tee with the line's print, in the row's color. */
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
        svgEl('use', { href: '#tee-back', ...TEE }),
        print,
      ]),
    );
  }

  /** Restarts a CSS animation keyed on an attribute. */
  function replay(el, name) {
    el.removeAttribute(name);
    void el.getBoundingClientRect();
    el.setAttribute(name, '');
  }

  let shownPrint;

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
    const key = `${pick.code}|${pick.ref ?? ''}`;
    if (shownPrint && shownPrint !== key) for (const el of $$('.mock, .stage')) replay(el, 'data-inking');
    shownPrint = key;
    for (const el of $$('[data-print-name]')) el.textContent = design ? design.name : t('page.print.your_artwork', 'Your artwork');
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
      if (own) own.hidden = !custom;
      if (fileBox) fileBox.hidden = !custom;
      if (custom && own) {
        $('[data-print-own-img]', root).src = artworkUrl(custom.ref);
        $('[data-print-filename]', root).textContent = custom.artwork;
      }
      showOnMockups(pick);
      document.dispatchEvent(new Event('print:change'));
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
        error.textContent = t('page.print.unreadable', '"{{name}}" could not be read as an image. Try another file.', {
          name: picked.name,
        });
      }
    };

    root.addEventListener('change', (e) => {
      if (e.target === file) {
        void take(file.files[0]);
        file.value = '';
      } else if (e.target.matches('input[type="radio"][data-print-radio]')) choose(e.target.value);
    });
    $('[data-print-replace]', root)?.addEventListener('click', () => file.click());
    $('[data-print-remove]', root)?.addEventListener('click', () => {
      custom = null;
      if (pick.code === CUSTOM) pick = { code: DESIGNS[0].code };
      render();
      file.focus();
    });
    for (const type of ['dragenter', 'dragover'])
      drop?.addEventListener(type, (e) => {
        e.preventDefault();
        drop.toggleAttribute('data-over', true);
      });
    for (const type of ['dragleave', 'drop'])
      drop?.addEventListener(type, (e) => {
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

  /*
   * Tees: every unit of the picked pack is a slot with its own color and size. The one print is written
   * into each slot's property inputs. Slots belong to one pack size, so a tee's color and size are kept
   * here and carried to the pack just picked: a tee keeps its choices when the pack grows or shrinks.
   */

  function tees(config) {
    const selectorEl = $('[data-next-selector]:has([data-next-slots])');
    if (!selectorEl) return;
    const selectorId = selectorEl.getAttribute('data-next-selector');
    const CODES = ['color', 'size'];
    const asked = new Map();
    const kept = [];
    let next;
    let busy = false;
    let carrying = false;
    let shownOption;
    let active = 0;
    let clicked;
    let queued = false;

    const valueOf = (row, code) => $(`[data-next-variant="${code}"] [data-next-selected]`, row);

    const writePrint = (row, properties) => {
      const key = `${properties.print_code}|${properties.artwork_ref ?? ''}`;
      if (row.dataset.print === key) return;
      row.dataset.print = key;
      const inputs = $$('[data-next-field^="properties."]', row);
      for (const input of inputs)
        input.value = properties[input.getAttribute('data-next-field').slice('properties.'.length)] ?? '';
      inputs[0]?.dispatchEvent(new Event('change', { bubbles: true }));
    };

    /** A tee's color or size carried to the pack just picked; one request at a time, three tries a value. */
    const carry = (optionId, index, code, value) => {
      const key = `${optionId}:${index}:${code}:${value}`;
      const tries = asked.get(key) ?? 0;
      if (busy || tries >= 3) return tries < 3;
      asked.set(key, tries + 1);
      busy = true;
      next.actions
        .selectVariant({ selector_id: selectorId, option_id: optionId, slot_index: index, code, value })
        .finally(() => {
          busy = false;
          schedule();
        });
      return true;
    };

    const sync = () => {
      const properties = propertiesOf(config.current());
      const packs = $$('[data-next-option]', selectorEl);
      const picked = packs.find((pack) => pack.hasAttribute('data-next-selected'));
      const rows = picked ? $$('.slot', picked) : [];
      const optionId = picked?.getAttribute('data-next-option');
      if (optionId !== shownOption) {
        if (shownOption) {
          carrying = true;
          replay(picked.parentElement, 'data-fresh');
        }
        shownOption = optionId;
        asked.clear();
      }
      let waiting = false;
      rows.forEach((row, index) => {
        if (next) writePrint(row, properties);
        const tone = valueOf(row, 'color')?.getAttribute('data-next-value');
        if (tone && row.dataset.tone !== tone) row.dataset.tone = tone;
        drawPrint($('.slot-thumb', row), properties);
        for (const code of CODES) {
          const group = $(`[data-next-field="variants.${code}"]`, row);
          const label =
            code === 'color'
              ? t('page.print.tee_color', 'Tee {{n}} color', { n: index + 1 })
              : t('page.print.tee_size', 'Tee {{n}} size', { n: index + 1 });
          if (group && group.getAttribute('aria-label') !== label) group.setAttribute('aria-label', label);
          const has = valueOf(row, code)?.dataset.nextValueRaw;
          const want = kept[index]?.[code];
          if (!has) waiting = true;
          else if (next && carrying && want && want !== has) waiting = carry(optionId, index, code, want) || waiting;
          else if (!carrying) (kept[index] ??= {})[code] = has;
        }
        row.toggleAttribute('data-active', index === Math.min(active, rows.length - 1));
      });
      if (carrying && next && !waiting && !busy) {
        carrying = false;
        schedule();
      }
      const shown = rows[Math.min(active, rows.length - 1)]?.dataset.tone;
      if (shown && document.body.dataset.tone !== shown) document.body.dataset.tone = shown;
      const shot = $('.offer-shot');
      if (shown && shot && shot.dataset.tone !== shown) shot.dataset.tone = shown;
      if (clicked && Date.now() - clicked.at < 1500 && document.activeElement === document.body)
        $(`[data-next-variant="${clicked.code}"] [data-next-value="${clicked.value}"]`, rows[clicked.index])?.focus();
    };

    function schedule() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        sync();
      });
    }

    const noteRow = (e) => {
      const row = e.target.closest?.('.slot');
      if (!row) return;
      active = $$('.slot', row.parentElement).indexOf(row);
      const button = e.type === 'click' && e.target.closest('[data-next-value]');
      const code = button ? button.parentElement.getAttribute('data-next-variant') : '';
      if (code) clicked = { index: active, code, value: button.getAttribute('data-next-value'), at: Date.now() };
      schedule();
    };
    selectorEl.addEventListener('focusin', noteRow);
    selectorEl.addEventListener('click', noteRow, true);
    document.addEventListener('print:change', schedule);
    new MutationObserver(schedule).observe(selectorEl, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-next-selected'],
    });
    ready((sdk) => {
      next = sdk;
      schedule();
    });
    sync();
  }

  /* Lines: the tee's color and its print on every bag, summary and receipt row */

  function dressRow(row, properties) {
    const title = $('.line-variant', row);
    const words = `-${slug(title?.textContent.trim() || title?.nextElementSibling?.textContent || '')}-`;
    const tone = [...TONES].sort((a, b) => b.length - a.length).find((name) => words.includes(`-${name}-`));
    if (tone && row.dataset.tone !== tone) row.dataset.tone = tone;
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
        const print =
          line.properties.print_code === CUSTOM
            ? t('page.print.custom_artwork', 'Custom artwork')
            : line.properties.print;
        note.append(
          `${t('page.print.back_print_label', 'Back print:')} `,
          Object.assign(document.createElement('b'), { textContent: print }),
          ' ',
        );
        note.append(Object.assign(document.createElement('code'), { textContent: line.properties.print_code }));
        if (line.properties.artwork) note.append(` · ${line.properties.artwork}`);
        if (line.properties.artwork_ref)
          note.append(Object.assign(document.createElement('small'), { textContent: line.properties.artwork_ref }));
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
      const status = $('[data-exit-status]');
      if (promotion.type === 'exit_intent' && promotion.coupon_code && status)
        status.textContent = t('page.print.code_saved', 'Code {{code}} is saved: its discount shows in the total.', {
          code: promotion.coupon_code,
        });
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

  pageTexts();
  if (lang) localizeIn(document.body);
  else
    ready((next) => {
      lang = next.snapshot().campaign?.language || '';
      pageTexts();
      localizeIn(document.body);
    });
  new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) localizeIn(node);
  }).observe(document.body, { childList: true, subtree: true });

  const root = $('[data-print-config]');
  const config = root && configurator(root);
  for (const plate of $$('[data-print-pick]'))
    plate.addEventListener('click', () => {
      config?.choose(plate.dataset.printPick);
      $(plate.dataset.printGo || '#buy')?.scrollIntoView();
    });

  if (config) tees(config);

  const cartLists = $$('[data-next-each="cart.lines"]');
  if (cartLists.length) dressLists(cartLists, (row) => rowProperties(row));
  const receipt = $('[data-next-each="order.lines"]');
  if (receipt) dressReceipt(receipt);
  else claimOrder();

  ready((next) => {
    if ($('form[data-next-checkout]')) rememberCart(next);
    if (orderRef && config)
      next.on('upsell.accepted', () => {
        const kept = claimOrder();
        const properties = propertiesOf(config.current());
        const added = $$('[data-next-option][data-next-selected] .slot').map(() =>
          printed({ quantity: 1, properties }, true),
        );
        store.set(`ns:prints:${orderRef}`, [...kept, ...added]);
      });
    exitOffer(next);
  });
})();
