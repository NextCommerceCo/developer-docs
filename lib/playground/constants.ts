'use client';

import type { Config } from './types';

// Must stay in sync with SDK_LOADER_URL in scripts/build-preview.mjs.
export const SDK_VERSION = '0.5.4-beta.2';
export const SDK_LOADER_URL = `https://cdn.jsdelivr.net/gh/NextCommerceCo/campaign-cart@v${SDK_VERSION}/dist/loader.js`;

export const DEFAULT_CONFIG: Config = {
  debug: false,
};

export const CONFIG_STORAGE_KEY = 'next-playground-config';

export const LAYOUT_STYLES: Record<string, string> = {
  center: 'display: flex; align-items: center; justify-content: center; min-height: 100vh;',
};

export const MIN_PREVIEW_WIDTH = 280;
