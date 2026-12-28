import { CATEGORY_COLOR } from '@/lib/categories';
import type { Suggestion } from '@/lib/suggest/types';

export function SuggestionText({ suggestion }: { suggestion: Suggestion }) {
  return (
    <>
      <span className="title text-xl">{suggestion.title}</span>
      <span className="text-sm font-medium leading-tight">{suggestion.detail}</span>
    </>
  );
}

export const suggestionClass = (suggestion: Suggestion) =>
  `flex min-h-14 cursor-pointer flex-col justify-center px-4 py-2 text-slab ${CATEGORY_COLOR[suggestion.category]}`;

export const suggestionId = (suggestion: Suggestion) => `${suggestion.source}-${suggestion.key ?? suggestion.title}`;
