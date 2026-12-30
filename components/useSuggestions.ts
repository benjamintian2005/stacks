'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { today } from '@/lib/dates';
import { lookUpPlace } from '@/lib/suggest/places';
import { parseQuery } from '@/lib/suggest/query';
import { favourNearby, isSettled, mergeSuggestions } from '@/lib/suggest/rank';
import { applyReading, failedTest, MOST_CANDIDATES, type Reading } from '@/lib/suggest/reading';
import { whyNot, type Reason } from '@/lib/suggest/stackable';
import type { Suggestion } from '@/lib/suggest/types';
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
/** What the AI said, apart from its suggestion. `unsure`: it couldn't tell either. `passed`: their own words are stackable. `known`: it named something in the word bank. */
type Verdict = { unsure: boolean; fails: Reason | null; passed: boolean; known: boolean };
const NO_VERDICT: Verdict = { unsure: false, fails: null, passed: false, known: false };
type State = { query: string; found: Partial<Record<Source, Suggestion[]>>; waiting: number; failed: boolean; verdict: Verdict };
const EMPTY: State = { query: '', found: {}, waiting: 0, failed: false, verdict: NO_VERDICT };
/** When their own words can't be stacked, a look-alike from the web is only worth showing if it is really called that. */
const SAME_NAME = 0.95;

async function understand(text: string, day: string, candidates: Suggestion[], signal: AbortSignal): Promise<{ ai: Suggestion[]; verdict: Verdict }> {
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
  const fails = failedTest(reading);
  return { ai, verdict: { unsure: reading !== null && reading.answer !== 'none' && ai.length === 0, fails, passed: reading !== null && reading.answer !== 'unclear' && !fails, known: reading?.answer === 'activity' && reading.known } };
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
  const parsed = parseQuery(query, today());
  const clearly = active ? whyNot(parsed) : null;
  const reason = (current ? state.verdict.fails : null) ?? clearly;
  const merged = active ? mergeSuggestions(everything) : [];
  const suggestions = reason ? merged.filter((s) => s.score >= SAME_NAME || (reason !== 'everyday' && isActivity(s.key))) : merged;
  const needsAi =
    withAi && current && state.waiting === 0 && state.found.ai === undefined && query.length >= AI_MIN_LENGTH && clearly !== 'everyday' && !isSettled(suggestions, parsed);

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
      const { ai, verdict } = await understand(query, today(), candidates, controller.signal).catch(() => ({ ai: [], verdict: NO_VERDICT }));
      if (!controller.signal.aborted) setState((prev) => (prev.query === query ? { ...prev, found: { ...prev.found, ai }, verdict } : prev));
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
    /**
     * True when a really good match may be swapped in without asking. The list has to belong to exactly this text.
     * "Dan's birthday" was a birthday party. But "learning guitar" may not have been a guitar lesson, so that is up to them.
     */
    mayCorrect: current && !state.verdict.unsure && (!reason || (reason === 'private' && (state.verdict.known || suggestions[0]?.source === 'activity'))),
    /** True when the AI couldn't tell either. */
    unsure: current && state.verdict.unsure,
    /** Why their own words can't be stacked. The suggestions are then the closest things that can. */
    reason,
    /** The AI looked at their own words and they can be stacked. False when it wasn't asked. */
    passed: current && state.verdict.passed,
    status: status as 'idle' | 'waiting' | 'done' | 'failed',
    searchMap,
  };
}
