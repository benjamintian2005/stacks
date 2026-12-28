'use client';

import { useEffect, useRef, useState } from 'react';
import { mergeSuggestions } from '@/lib/suggest/rank';
import type { Suggestion } from '@/lib/suggest/types';
import { searchWeb } from '@/lib/suggest/web';

const NEAR_DELAY_MS = 120;
/** Long enough that a word is finished first: these are free public services, so go easy on them. */
const WEB_DELAY_MS = 450;
const MIN_LENGTH = 3;

type State = { query: string; near: Suggestion[]; web: Suggestion[]; status: 'waiting' | 'done' | 'failed' };
const EMPTY: State = { query: '', near: [], web: [], status: 'done' };

/** Suggestions for `text`, first from our own data, then from the web. */
export function useSuggestions(text: string, enabled: boolean) {
  const query = text.trim();
  const active = enabled && query.length >= MIN_LENGTH;
  const [state, setState] = useState<State>(EMPTY);
  const cache = useRef(new Map<string, Suggestion[]>());

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Results for an older text never land on a newer one.
    const update = (change: Partial<State>) => {
      if (signal.aborted) return;
      setState((prev) => ({ ...(prev.query === query ? prev : { ...EMPTY, status: 'waiting' as const }), ...change, query }));
    };

    const nearTimer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/suggest?q=${encodeURIComponent(query)}`, { signal });
        if (response.ok) update({ near: (await response.json()) as Suggestion[] });
      } catch {
        // Offline or replaced by a newer search. The web lookup reports its own state.
      }
    }, NEAR_DELAY_MS);

    const cached = cache.current.get(query.toLowerCase());
    const webTimer = setTimeout(
      async () => {
        try {
          const web = cached ?? (await searchWeb(query, AbortSignal.any([signal, AbortSignal.timeout(4000)])));
          cache.current.set(query.toLowerCase(), web);
          update({ web, status: 'done' });
        } catch {
          update({ status: 'failed' });
        }
      },
      cached ? 0 : WEB_DELAY_MS,
    );

    return () => {
      controller.abort();
      clearTimeout(nearTimer);
      clearTimeout(webTimer);
    };
  }, [active, query]);

  const current = active && state.query === query;
  return {
    /** While a new search runs, the previous list stays up so the page doesn't jump. */
    suggestions: active ? mergeSuggestions([...state.near, ...state.web]) : [],
    /** True once the list belongs to exactly this text, so it is safe to act on. */
    current,
    status: !active ? ('idle' as const) : current ? state.status : ('waiting' as const),
  };
}
