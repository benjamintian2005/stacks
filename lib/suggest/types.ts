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
  /** What goes between the person and the title: "went", "listened to". Left out when the kind decides. */
  verb?: string;
  source: 'yours' | 'others' | 'activity' | 'ai' | 'worldcup' | 'games' | 'concerts' | 'wikipedia' | 'places';
  /** 0..1, how well it fits what was typed. */
  score: number;
  /** The user has to add something to pin it down, so it is never swapped in automatically. */
  vague?: boolean;
};
