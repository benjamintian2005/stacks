import type { ReportKind, ReportReason } from './generated/prisma';

/** What you can choose when you report something, in the order shown. */
export const REASONS = ['SPAM', 'HARASSMENT', 'HARMFUL', 'IMPERSONATION', 'OTHER'] as const satisfies ReportReason[];
export const REASON_LABEL: Record<ReportReason, string> = {
  SPAM: 'Spam or fake',
  HARASSMENT: 'Bullying or hate',
  HARMFUL: 'Sexual, violent or dangerous',
  IMPERSONATION: 'Pretending to be someone else',
  OTHER: 'Something else',
};

export const KINDS = ['POST', 'COMMENT', 'PERSON'] as const satisfies ReportKind[];
export const KIND_LABEL: Record<ReportKind, string> = { POST: 'post', COMMENT: 'comment', PERSON: 'profile' };
export type { ReportKind, ReportReason };
