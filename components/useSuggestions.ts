'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { today } from '@/lib/dates';
import { lookUpPlace } from '@/lib/suggest/places';
import { parseQuery } from '@/lib/suggest/query';
import { favourNearby, mergeSuggestions } from '@/lib/suggest/rank';
import type { Suggestion } from '@/lib/suggest/types';
import { searchWeb } from '@/lib/suggest/web';

const NEAR_DELAY_MS = 120;
/** Long enough that a word is finished first: these are free public services, so go easy on them. */
const FAR_DELAY_MS = 450;
const MIN_LENGTH = 3;

type Source = 'near' | 'games' | 'web' | 'places';
type State = { query: string; found: Partial<Record<Source, Suggestion[]>>; waiting: number; failed: boolean };
const EMPTY: State = { query: '', found: {}, waiting: 0, failed: false };

async function ask(path: string, signal: AbortSignal): Promise<Suggestion[]> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as Suggestion[];
}

/** Suggestions for `text`: our own data at once, then real games, Wikipedia, tour dates and places. */
export function useSuggestions(text: string, areaName: string | null, enabled = true) {
  const query = text.trim();
  const active = enabled && query.length >= MIN_LENGTH;
  const [state, setState] = useState<State>(EMPTY);
  const cache = useRef(new Map<string, Suggestion[]>());

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const { signal } = controller;
    const day = today();

    const sources: [Source, number, () => Promise<Suggestion[]>][] = [
      ['near', NEAR_DELAY_MS, () => ask(`/api/suggest?q=${encodeURIComponent(query)}`, signal)],
      ['games', FAR_DELAY_MS, () => ask(`/api/suggest/games?q=${encodeURIComponent(query)}&today=${day}`, signal)],
      ['web', FAR_DELAY_MS, () => searchWeb(query, day, signal)],
    ];
    const timers = sources.map(([source, delay, load]) => {
      const key = `${source}:${query.toLowerCase()}`;
      const cached = cache.current.get(key);
      return setTimeout(
        async () => {
          let result: Suggestion[] | null = cached ?? null;
          try {
            result ??= await load();
            cache.current.set(key, result);
          } catch {
            // One source being down shouldn't hide the others. It is reported below if nothing came back.
          }
          // Results for an older text never land on a newer one.
          if (signal.aborted) return;
          setState((prev) => {
            const base = prev.query === query ? prev : { ...EMPTY, query, waiting: sources.length };
            return {
              ...base,
              found: result ? { ...base.found, [source]: result } : base.found,
              waiting: base.waiting - 1,
              failed: base.failed || (result === null && source === 'web'),
            };
          });
        },
        cached ? 0 : delay,
      );
    });

    return () => {
      controller.abort();
      timers.forEach(clearTimeout);
    };
  }, [active, query]);

  /** Searches the map for exactly this text. Only on request, see lookUpPlace. */
  const searchMap = useCallback(async () => {
    const places = await lookUpPlace(parseQuery(query, today()));
    setState((prev) => (prev.query === query ? { ...prev, found: { ...prev.found, places } } : prev));
    return places.length;
  }, [query]);

  const current = active && state.query === query;
  const status = !active ? 'idle' : !current || state.waiting > 0 ? 'waiting' : state.failed ? 'failed' : 'done';
  return {
    /** While a new search runs, the previous list stays up so the page doesn't jump. */
    suggestions: active ? mergeSuggestions(favourNearby(Object.values(state.found).flat(), areaName)) : [],
    /** True once the list belongs to exactly this text, so it is safe to act on. */
    current,
    status: status as 'idle' | 'waiting' | 'done' | 'failed',
    searchMap,
  };
}
