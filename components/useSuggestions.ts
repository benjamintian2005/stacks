'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { today } from '@/lib/dates';
import { lookUpPlace } from '@/lib/suggest/places';
import { parseQuery } from '@/lib/suggest/query';
import { favourNearby, isSettled, mergeSuggestions } from '@/lib/suggest/rank';
import type { Suggestion } from '@/lib/suggest/types';
import { applyReading, MOST_CANDIDATES, type Reading } from '@/lib/suggest/understand';
import { isActivity } from '@/lib/suggest/verbs';
import { searchWeb } from '@/lib/suggest/web';

const NEAR_DELAY_MS = 120;
/** Long enough that a word is finished first: these are free public services, so go easy on them. */
const FAR_DELAY_MS = 450;
const MIN_LENGTH = 3;
/** The AI is only asked once everything else has answered and the typing has really stopped. */
const AI_DELAY_MS = 250;
const AI_MIN_LENGTH = 5;

type Source = 'near' | 'games' | 'web' | 'places' | 'ai';
type State = { query: string; found: Partial<Record<Source, Suggestion[]>>; waiting: number; failed: boolean; /** The AI couldn't tell either. */ unsure: boolean };
const EMPTY: State = { query: '', found: {}, waiting: 0, failed: false, unsure: false };

async function understand(text: string, day: string, candidates: Suggestion[], signal: AbortSignal): Promise<{ ai: Suggestion[]; unsure: boolean }> {
  const response = await fetch('/api/suggest/understand', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, today: day, candidates: candidates.map(({ title, detail, category }) => ({ title, detail: detail.slice(0, 300), category })) }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error(`The AI step answered ${response.status}`);
  const reading = (await response.json()) as Reading | null;
  // The AI can be wrong about what exists. What it named has to turn up in a search.
  const ai = applyReading(reading, reading?.answer === 'named' ? await searchWeb(reading.name, day, signal) : candidates);
  return { ai, unsure: reading !== null && ai.length === 0 };
}

async function ask(path: string, signal: AbortSignal): Promise<Suggestion[]> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as Suggestion[];
}

/** Suggestions for `text`: our own data at once, then real games, Wikipedia, tour dates and places. */
export function useSuggestions(text: string, areaName: string | null, { enabled = true, withAi = false } = {}) {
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

  const current = active && state.query === query;
  const everything = favourNearby(Object.values(state.found).flat(), areaName);
  const suggestions = active ? mergeSuggestions(everything) : [];
  const needsAi = withAi && current && state.waiting === 0 && state.found.ai === undefined && query.length >= AI_MIN_LENGTH && !isSettled(suggestions, parseQuery(query, today()));

  const latest = useRef(everything);
  useEffect(() => {
    latest.current = everything;
  });
  useEffect(() => {
    if (!needsAi) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const candidates = latest.current
        // Names of activities it knows by itself. A list of them only tempts it to pick a similar one.
        .filter((s) => !s.vague && s.score > 0.4 && !isActivity(s.key))
        .sort((a, b) => b.score - a.score)
        .filter((s, i, all) => all.findIndex((other) => other.key === s.key) === i)
        .slice(0, MOST_CANDIDATES);
      // Without an answer everything works as before, so failing here is quiet.
      const { ai, unsure } = await understand(query, today(), candidates, controller.signal).catch(() => ({ ai: [], unsure: false }));
      if (!controller.signal.aborted) setState((prev) => (prev.query === query ? { ...prev, found: { ...prev.found, ai }, unsure } : prev));
    }, AI_DELAY_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [needsAi, query]);

  /** Searches the map for exactly this text. Only on request, see lookUpPlace. */
  const searchMap = useCallback(async () => {
    const places = await lookUpPlace(parseQuery(query, today()));
    setState((prev) => (prev.query === query ? { ...prev, found: { ...prev.found, places } } : prev));
    return places.length;
  }, [query]);

  const status = !active ? 'idle' : !current || state.waiting > 0 || needsAi ? 'waiting' : state.failed ? 'failed' : 'done';
  return {
    /** While a new search runs, the previous list stays up so the page doesn't jump. */
    suggestions,
    /** True once the list belongs to exactly this text, so it is safe to act on. */
    current,
    /** True when none of them is sure enough to swap in without asking. */
    unsure: current && state.unsure,
    status: status as 'idle' | 'waiting' | 'done' | 'failed',
    searchMap,
  };
}
