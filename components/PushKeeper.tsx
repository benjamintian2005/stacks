'use client';

import { useEffect } from 'react';
import { keepUp, pause } from '@/lib/phone';

/** Keeps this phone's notifications with whoever is signed in. Without `user`, nobody is. */
export default function PushKeeper({ publicKey, user }: { publicKey?: string; user?: string }) {
  useEffect(() => {
    (publicKey && user ? keepUp(publicKey, user) : pause()).catch((error) => console.warn('Notifications:', error));
  }, [publicKey, user]);
  return null;
}
