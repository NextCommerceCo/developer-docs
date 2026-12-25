import LZString from 'lz-string';
import type { Config } from './types';
import { LAYOUT_STYLES, SDK_LOADER_URL } from './constants';

function slugCategory(category: string): string {
  return category
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-/]/g, '');
}

/**
 * Build the URL of the static preview page for an example. Edited code travels
 * as `?code=`; `?debug=1|0` is read by the SDK itself, which remembers it for
 * the tab, so "off" is sent explicitly.
 *
 * Mirrors scripts/build-preview.mjs — the generated HTML reads `code` at runtime.
 */
export function buildPreviewUrl(
  exampleId: string,
  exampleCode: string,
  userHtml: string,
  config: Config,
  fullPage = false,
  orderRef: string | null = null,
): string {
  const slashIdx = exampleId.indexOf('/');
  const category = slashIdx === -1 ? '' : exampleId.slice(0, slashIdx);
  const name = slashIdx === -1 ? exampleId : exampleId.slice(slashIdx + 1);

  const params = new URLSearchParams();
  params.set('debug', config.debug ? '1' : '0');

  // Full-site pages are served verbatim from their copied directory
  // (build-preview.mjs preserves `<page>/index.html`). Link to the explicit
  // index.html — `next dev` serves public/ files at their exact path only, so a
  // bare directory URL 404s. A verbatim document has no `code` override.
  if (fullPage) {
    if (orderRef) params.set('ref_id', orderRef);
    return `/preview/${slugCategory(category)}/${name}/index.html?${params}`;
  }

  const path = category
    ? `/preview/${slugCategory(category)}/${name}.html`
    : `/preview/${name}.html`;

  if (userHtml !== exampleCode) params.set('code', encodeCode(userHtml));

  return `${path}?${params}`;
}

/** The example a preview URL shows, for a full-site page the visitor navigated to. */
export function exampleIdOfPreview(pathname: string, ids: string[]): string | undefined {
  const page = pathname.match(/^\/preview\/([^/]+)\/([^/]+)\/index\.html$/);
  if (!page) return undefined;
  return ids.find((id) => {
    const slash = id.indexOf('/');
    return slugCategory(id.slice(0, slash)) === page[1] && id.slice(slash + 1) === page[2];
  });
}

export function encodeCode(code: string): string {
  return LZString.compressToEncodedURIComponent(code);
}

export function decodeCode(encoded: string): string | null {
  return LZString.decompressFromEncodedURIComponent(encoded);
}

export function pushPresetParam(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('preset', id);
  url.searchParams.delete('code');
  window.history.pushState({}, '', url.toString());
}

export function wrapLayout(html: string, layout: string): string {
  const style = LAYOUT_STYLES[layout];
  if (!style) return html;
  return `<div class="playground-wrapper" style="${style}">${html}</div>`;
}

export function buildIframeHtml(userHtml: string, layout = ''): string {
  if (layout === 'full_page') {
    return userHtml;
  }

  return `<!DOCTYPE html>
<html lang="en" style="background: transparent !important;">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark">
  <style>
    body { background: transparent !important; margin: 0; }
  </style>
  <script type="module" src="${SDK_LOADER_URL}"><\/script>
</head>
<body>
  ${wrapLayout(userHtml, layout)}
</body>
</html>`;
}
