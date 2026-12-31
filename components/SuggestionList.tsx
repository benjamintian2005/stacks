import type { Suggestion } from '@/lib/suggest/types';
import { nameOf } from '@/lib/suggest/verbs';

export function SuggestionText({ suggestion }: { suggestion: Suggestion }) {
  return (
    <span className="min-w-0 [overflow-wrap:anywhere]">
      {nameOf(suggestion.key, suggestion.title)}
      {suggestion.detail && <span className="line-clamp-2 text-mute">{suggestion.detail}</span>}
    </span>
  );
}

export const suggestionClass = 'flex min-h-13 cursor-pointer items-center border-b border-line py-2.5';

export const suggestionId = (suggestion: Suggestion) => `${suggestion.source}-${suggestion.key ?? suggestion.title}`;
