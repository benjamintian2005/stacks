import Picture from '@/components/Picture';
import type { Suggestion } from '@/lib/suggest/types';
import { nameOf } from '@/lib/suggest/verbs';

export function SuggestionText({ suggestion }: { suggestion: Suggestion }) {
  return (
    <>
      <Picture category={suggestion.category} url={null} size="h-11 w-11" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-extrabold leading-tight">{nameOf(suggestion.key, suggestion.title)}</span>
        <span className="line-clamp-2 text-sm leading-tight text-mute">{suggestion.detail}</span>
      </span>
    </>
  );
}

export const suggestionClass = 'flex min-h-16 cursor-pointer items-center gap-3 border-b border-line px-1 py-2';

export const suggestionId = (suggestion: Suggestion) => `${suggestion.source}-${suggestion.key ?? suggestion.title}`;
