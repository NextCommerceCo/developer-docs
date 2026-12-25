'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaygroundExample } from '@/lib/playground';
import { Sidebar } from '@/components/Playground/Sidebar';
import { TopBar } from '@/components/Playground/TopBar';
import { EditorPanel } from '@/components/Playground/EditorPanel';
import { PreviewPanel } from '@/components/Playground/PreviewPanel';
import {
  encodeCode,
  exampleIdOfPreview,
  pushPresetParam,
} from '@/lib/playground/utils';
import { useDarkMode } from '@/hooks/useDarkMode';
import { usePlaygroundState } from '@/hooks/usePlaygroundState';
import { usePreviewUpdater } from '@/hooks/usePreviewUpdater';
import { CONFIG_STORAGE_KEY } from '@/lib/playground/constants';
import type { Config } from '@/lib/playground/types';

export function PlaygroundClient({
  examples,
}: {
  examples: PlaygroundExample[];
}) {
  const isDark = useDarkMode();
  const [state, actions] = usePlaygroundState(examples);
  const contentRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  // The order the visitor placed in the preview, and the page they walked to.
  const orderRef = useRef<string | null>(null);
  const walkedToRef = useRef<string | null>(null);
  const readOrderRef = useCallback(() => orderRef.current, []);

  const { runPreview } = usePreviewUpdater(
    actions.setIframeSrc,
    state.currentExample,
    readOrderRef,
  );

  // Track the code currently rendered in the preview so we can detect
  // unapplied edits and show an "Update Preview" button.
  const [appliedCode, setAppliedCode] = useState(state.code);
  // Forces the iframe to remount even if the URL is unchanged (e.g. Reset).
  const [reloadNonce, setReloadNonce] = useState(0);
  // Mobile sidebar drawer state (below md).
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const applyPreview = useCallback(
    (html: string, cfg: Config, lyt: string) => {
      runPreview(html, cfg, lyt);
      setAppliedCode(html);
    },
    [runPreview],
  );

  // Run preview on mount and whenever the example/config/layout changes.
  // Code edits no longer auto-trigger — the user clicks "Update Preview".
  useEffect(() => {
    // A page the visitor walked to is already in the preview.
    if (walkedToRef.current === state.currentExample.id) {
      walkedToRef.current = null;
      setAppliedCode(state.code);
      return;
    }
    applyPreview(state.code, state.config, state.layout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.currentExample.id, state.config, state.layout]);

  const handleEditorChange = useCallback(
    (value: string | undefined) => {
      actions.setCode(value ?? '');
    },
    [actions],
  );

  const handleApplyChanges = useCallback(() => {
    applyPreview(state.code, state.config, state.layout);
  }, [state.code, state.config, state.layout, applyPreview]);

  const showExample = useCallback(
    (example: PlaygroundExample) => {
      actions.setCurrentExample(example);
      actions.setCode(example.code);
      actions.setLayout(example.layout);
      pushPresetParam(example.id);
    },
    [actions],
  );

  // The cart and the order stay, so each page of a funnel opens where the visitor is.
  const handleSelectExample = useCallback(
    (example: PlaygroundExample) => {
      showExample(example);
      setReloadNonce((n) => n + 1);
    },
    [showExample],
  );

  // Start over: forget what the SDK saved (cart, checkout fields, order) and open the first page.
  const handleReset = useCallback(() => {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store)
        .filter((key) => key.startsWith('next:'))
        .forEach((key) => store.removeItem(key));
    }
    orderRef.current = null;
    const first =
      examples.find((e) => e.category === state.currentExample.category) ?? state.currentExample;
    showExample(first);
    setReloadNonce((n) => n + 1);
  }, [examples, state.currentExample, showExample]);

  // The visitor moved inside the preview (landing → checkout → …): follow them.
  const handlePreviewNavigate = useCallback(
    (url: URL) => {
      const ref = url.searchParams.get('ref_id');
      if (ref) orderRef.current = ref;
      const id = exampleIdOfPreview(
        url.pathname,
        examples.map((e) => e.id),
      );
      const example = examples.find((e) => e.id === id);
      if (!example || example.id === state.currentExample.id) return;
      walkedToRef.current = example.id;
      showExample(example);
    },
    [examples, state.currentExample.id, showExample],
  );

  // Share button
  const handleShare = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('preset', state.currentExample.id);
    if (state.code !== state.currentExample.code) {
      url.searchParams.set('code', encodeCode(state.code));
    } else {
      url.searchParams.delete('code');
    }
    if (state.config.debug) url.searchParams.set('debug', '1');
    else url.searchParams.delete('debug');
    navigator.clipboard.writeText(url.toString()).then(() => {
      actions.setCopied(true);
      setTimeout(() => actions.setCopied(false), 2000);
    });
  }, [state, actions]);

  const handleDebugChange = useCallback(
    (debug: boolean) => {
      const config: Config = { debug };
      actions.setConfig(config);
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
      // A `debug` param in the address bar would win over the saved choice on reload.
      const url = new URL(window.location.href);
      if (url.searchParams.has('debug')) {
        url.searchParams.delete('debug');
        window.history.replaceState({}, '', url.toString());
      }
    },
    [actions],
  );

  // Drag handle for editor/preview splitter
  const handleDragStart = useCallback(() => {
    isDraggingRef.current = true;
    actions.setIsDragging(true);

    const container = contentRef.current;
    if (!container) return;

    const onMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const rect = container.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      actions.setEditorWidthPct(Math.min(80, Math.max(20, pct)));
    };

    const onUp = () => {
      isDraggingRef.current = false;
      actions.setIsDragging(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [actions]);

  return (
    <div className="flex flex-col h-screen bg-fd-background text-fd-foreground">
      {/* Top bar */}
      <TopBar
        onMenuOpen={() => setMobileSidebarOpen(true)}
        onReset={handleReset}
        onShare={handleShare}
        debug={state.config.debug}
        onDebugChange={handleDebugChange}
        copied={state.copied}
      />

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <Sidebar
          examples={examples}
          selected={state.currentExample}
          onSelect={handleSelectExample}
          mobileOpen={mobileSidebarOpen}
          onMobileClose={() => setMobileSidebarOpen(false)}
        />

        {/* Editor + Drag + Preview wrapper */}
        <div ref={contentRef} className="flex flex-1 min-w-0 min-h-0">
          {/* Editor */}
          <EditorPanel
            example={state.currentExample}
            code={state.code}
            isDark={isDark}
            isDragging={state.isDragging}
            editorWidthPct={state.editorWidthPct}
            expanded={state.previewExpanded}
            hasPendingChanges={state.code !== appliedCode}
            onCodeChange={handleEditorChange}
            onApplyChanges={handleApplyChanges}
          />

          {/* Drag handle — desktop only */}
          {!state.previewExpanded && (
            <div
              className="hidden lg:block w-1 shrink-0 cursor-col-resize hover:bg-blue-500 active:bg-blue-600 transition-colors bg-fd-border"
              onMouseDown={(e) => {
                e.preventDefault();
                handleDragStart();
              }}
            />
          )}

          {/* Preview */}
          <PreviewPanel
            iframeSrc={state.iframeSrc}
            reloadNonce={reloadNonce}
            isDark={isDark}
            isDragging={state.isDragging}
            previewWidth={state.previewWidth}
            onPreviewWidthChange={actions.setPreviewWidth}
            onExpandToggle={() => actions.setPreviewExpanded(!state.previewExpanded)}
            onNavigate={handlePreviewNavigate}
            expanded={state.previewExpanded}
            code={state.code}
            layout={state.layout}
          />
        </div>
      </div>
    </div>
  );
}
