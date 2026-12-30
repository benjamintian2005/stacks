import { isCategory } from '@/lib/categories';
import type { Suggestion } from './types';

type Linkable = Pick<Suggestion, 'key' | 'title' | 'detail' | 'category'> & { date?: string | null; location?: string | null; verb?: string | null };

function describe(suggestion: Linkable): URLSearchParams {
  const query = new URLSearchParams({ title: suggestion.title, kind: suggestion.category, detail: suggestion.detail });
  // An empty verb says something too: it is part of the title.
  if (suggestion.verb != null) query.set('verb', suggestion.verb);
  if (suggestion.date) query.set('date', suggestion.date);
  if (suggestion.location) query.set('where', suggestion.location);
  return query;
}

/** "wikipedia:123:2025-05-09" is one night of the tour "wikipedia:123". */
export const wholeTourKey = (key: string) => key.match(/^(wikipedia:\d+):/)?.[1] ?? null;

/** Opens the log form with this already filled in. */
export function logHref(suggestion: Linkable): string {
  const query = describe(suggestion);
  if (suggestion.key) query.set('key', suggestion.key);
  return `/log?${query}`;
}

/** The page of something known. The description comes along in case nobody has logged it yet. */
export function thingHref(key: string, suggestion?: Linkable): string {
  return `/thing/${encodeURIComponent(key)}${suggestion ? `?${describe(suggestion)}` : ''}`;
}

type Params = Record<string, string | string[] | undefined>;

/** Reads what logHref wrote. The link could have been edited, so nothing in it is trusted to be well formed. */
export function suggestionFromParams(params: Params): Suggestion | null {
  const read = (name: string, max: number) => {
    const value = params[name];
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
  };
  const title = read('title', 200);
  const kind = read('kind', 20);
  if (!title || !isCategory(kind)) return null;
  const date = read('date', 10);
  return {
    key: read('key', 200) ?? null,
    title,
    detail: read('detail', 300) ?? '',
    ...(typeof params.verb === 'string' && { verb: params.verb.trim().slice(0, 40) }),
    category: kind,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    location: read('where', 200),
    source: 'yours',
    score: 1,
  };
}
