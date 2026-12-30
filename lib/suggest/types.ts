import type { Category } from '@/lib/categories';

export type Suggestion = {
  /** Stable id of the known thing. Null for something the user named themselves. */
  key: string | null;
  title: string;
  detail: string;
  category: Category;
  /** yyyy-mm-dd, only when the thing happened on one known day. */
  date?: string;
  location?: string;
  source: 'yours' | 'others' | 'worldcup' | 'games' | 'concerts' | 'wikipedia' | 'places';
  /** 0..1, how well it fits what was typed. */
  score: number;
  /** The user has to add something to pin it down, so it is never swapped in automatically. */
  vague?: boolean;
};
