'use client';

import { useEffect } from 'react';
import { markActivitySeen } from '@/lib/actions/activity';

/** Looking at the list is what makes it seen. A link to it that a browser loads ahead of time isn't. */
export default function MarkActivitySeen() {
  useEffect(() => {
    void markActivitySeen().catch(() => {});
  }, []);
  return null;
}
