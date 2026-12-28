'use client';

import { Check, Link, Menu, RotateCcw } from 'lucide-react';
import React from 'react';
import { SDK_VERSION } from '@/lib/playground/constants';

interface TopBarProps {
  onMenuOpen?: () => void;
  onReset: () => void;
  onShare: () => void;
  debug: boolean;
  onDebugChange: (debug: boolean) => void;
  copied: boolean;
}

export function TopBar({ onMenuOpen, onReset, onShare, debug, onDebugChange, copied }: TopBarProps) {
  return (
    <header className="flex items-center gap-2 md:gap-3 px-3 md:px-4 h-12 border-b border-fd-border shrink-0">
      {onMenuOpen && (
        <button
          type="button"
          onClick={onMenuOpen}
          className="md:hidden flex items-center justify-center p-1.5 text-fd-foreground hover:bg-fd-muted rounded-md"
          aria-label="Open examples"
        >
          <Menu size={16} />
        </button>
      )}
      <a href="/" className="flex items-center">
        <img src="/next-white.svg" alt="Next Commerce" className="hidden h-auto w-24 dark:block" />
        <img src="/next-dark.svg" alt="Next Commerce" className="block h-auto w-24 dark:hidden" />
      </a>
      <span className="text-fd-border hidden sm:inline">|</span>
      <span className="font-semibold text-sm hidden sm:inline">Playground</span>
      <span className="hidden lg:inline text-xs text-fd-muted-foreground">
        Campaign Cart SDK {SDK_VERSION}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-fd-border hover:bg-fd-muted rounded-md text-fd-foreground"
        >
          <RotateCcw size={11} /> Reset
        </button>
        <button
          type="button"
          onClick={onShare}
          title="Copy share link"
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-fd-border hover:bg-fd-muted rounded-md text-fd-foreground"
        >
          {copied ? <Check size={11} className="text-emerald-500" /> : <Link size={11} />}
          {copied ? 'Copied!' : 'Share'}
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={debug}
          onClick={() => onDebugChange(!debug)}
          title="Open the SDK debug panel in the preview and log at debug level"
          className="group flex items-center gap-2 pl-3 pr-2 py-1.5 text-xs font-medium border border-fd-border hover:bg-fd-muted rounded-md text-fd-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-fd-background"
        >
          Debug
          <span
            aria-hidden="true"
            className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
              debug ? 'bg-blue-600' : 'bg-fd-muted-foreground/40'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                debug ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>
    </header>
  );
}
