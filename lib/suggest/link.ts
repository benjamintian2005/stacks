import { isCategory } from '@/lib/categories';
import type { Suggestion } from './types';

/** Opens the log form with this already filled in. */
export function logHref(suggestion: Suggestion): string {
  const query = new URLSearchParams({ title: suggestion.title, kind: suggestion.category, detail: suggestion.detail });
  if (suggestion.key) query.set('key', suggestion.key);
  if (suggestion.date) query.set('date', suggestion.date);
  if (suggestion.location) query.set('where', suggestion.location);
  return `/log?${query}`;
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
    category: kind,
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    location: read('where', 200),
    source: 'yours',
    score: 1,
  };
}
