import { useState, useEffect } from 'react';
import { decodeCode } from '@/lib/playground/utils';
import { CONFIG_STORAGE_KEY, DEFAULT_CONFIG } from '@/lib/playground/constants';
import type { Config } from '@/lib/playground/types';
import type { PlaygroundExample } from '@/lib/playground';

export interface PlaygroundState {
  currentExample: PlaygroundExample;
  code: string;
  layout: string;
  config: Config;
  iframeSrc: string;
  previewWidth: number | null;
  previewExpanded: boolean;
  editorWidthPct: number;
  isDragging: boolean;
  copied: boolean;
}

export interface PlaygroundStateActions {
  setCurrentExample: (e: PlaygroundExample) => void;
  setCode: (c: string) => void;
  setLayout: (l: string) => void;
  setConfig: (c: Config) => void;
  setIframeSrc: (s: string) => void;
  setPreviewWidth: (w: number | null) => void;
  setPreviewExpanded: (e: boolean) => void;
  setEditorWidthPct: (p: number) => void;
  setIsDragging: (d: boolean) => void;
  setCopied: (c: boolean) => void;
}

function debugFromUrl(params: URLSearchParams): boolean | null {
  const value = params.get('debug');
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return null;
}

function storedDebug(): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) ?? 'null');
    return stored?.debug === true;
  } catch {
    return DEFAULT_CONFIG.debug;
  }
}

export function usePlaygroundState(
  examples: PlaygroundExample[],
): [PlaygroundState, PlaygroundStateActions] {
  const [currentExample, setCurrentExample] = useState<PlaygroundExample>(examples[0]);
  const [code, setCode] = useState(examples[0].code);
  const [layout, setLayout] = useState(examples[0].layout);
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [iframeSrc, setIframeSrc] = useState('');
  const [previewWidth, setPreviewWidth] = useState<number | null>(null);
  // Editor hidden by default — revealed via the "Code" toggle in the preview bar.
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [editorWidthPct, setEditorWidthPct] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  // Initialize from URL params and localStorage
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    // Resolve example + code from URL
    const rawPreset = params.get('preset');
    const preset = rawPreset ? rawPreset.split('?')[0] : null;
    // Forgive `?preset=foo?debug=true` typos (second `?` instead of `&`) —
    // recover the trailing params into the main set.
    if (rawPreset && rawPreset.includes('?')) {
      const extra = new URLSearchParams(rawPreset.slice(rawPreset.indexOf('?') + 1));
      extra.forEach((v, k) => {
        if (!params.has(k)) params.set(k, v);
      });
    }
    const found = preset ? examples.find((e) => e.id === preset) : null;
    const example = found ?? examples[0];
    const encoded = params.get('code');
    const decoded = encoded ? decodeCode(encoded) : null;
    const initialCode = decoded ?? example.code;

    setCurrentExample(example);
    setCode(initialCode);
    setLayout(example.layout);

    setConfig({ debug: debugFromUrl(params) ?? storedDebug() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const state: PlaygroundState = {
    currentExample,
    code,
    layout,
    config,
    iframeSrc,
    previewWidth,
    previewExpanded,
    editorWidthPct,
    isDragging,
    copied,
  };

  const actions: PlaygroundStateActions = {
    setCurrentExample,
    setCode,
    setLayout,
    setConfig,
    setIframeSrc,
    setPreviewWidth,
    setPreviewExpanded,
    setEditorWidthPct,
    setIsDragging,
    setCopied,
  };

  return [state, actions];
}
