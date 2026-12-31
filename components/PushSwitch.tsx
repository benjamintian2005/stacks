'use client';

import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { Bell, X } from 'lucide-react';
import { tryPhone } from '@/lib/actions/push';
import { phoneAddress, pushState, turnOff, turnOn, type PushState } from '@/lib/phone';

type Props = { publicKey: string; user: string };
const FAILED = "That didn't work. Check your connection and try again.";

function usePush({ publicKey, user }: Props) {
  /** Null until this phone has been looked at. */
  const [state, setState] = useState<PushState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const look = () => void pushState().then(setState, () => setState('unsupported'));
    look();
    // Permission may have changed in the phone's settings meanwhile.
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  const run = (change: () => Promise<PushState>) => {
    setError(null);
    startTransition(async () => {
      try {
        setState(await change());
      } catch {
        setError(FAILED);
      }
    });
  };
  return { state, error, setError, isPending, startTransition, on: () => run(() => turnOn(publicKey, user)), off: () => run(turnOff) };
}

const HowToInstall = () => (
  <>
    On an iPhone this only works from the Home Screen. In Safari, tap <b className="text-ink">Share</b>, then <b className="text-ink">Add to Home Screen</b>. Open Stacks from there and turn them on.
  </>
);
const Problem = ({ children }: { children: React.ReactNode }) =>
  children && (
    <p role="alert" className="mt-2 font-semibold text-red-700 dark:text-red-400">
      {children}
    </p>
  );

/** Notifications on this phone, in the settings. */
export default function PushSwitch(props: Props) {
  const { state, error, setError, isPending, startTransition, on, off } = usePush(props);
  const [isSent, setIsSent] = useState(false);

  const tryIt = () => {
    setError(null);
    setIsSent(false);
    startTransition(async () => {
      const address = await phoneAddress();
      if (address && (await tryPhone(address).catch(() => false))) setIsSent(true);
      else setError("That one didn't arrive. Turn notifications off and on again.");
    });
  };

  return (
    <>
      <p className="text-mute">
        {state === 'install' ? (
          <HowToInstall />
        ) : state === 'unsupported' ? (
          "This browser can't show notifications."
        ) : state === 'denied' ? (
          "They are blocked for Stacks. Allow them in your phone's settings, under Notifications, then come back."
        ) : state === 'on' ? (
          'On for this phone. You hear about likes, comments, mentions, followers, and people who did what you did.'
        ) : (
          'Hear about likes, comments, mentions, followers, and people who did what you did.'
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
        {state === 'off' && (
          <button type="button" disabled={isPending} onClick={on} className="btn btn-main">
            <Bell className="h-5 w-5" aria-hidden />
            {isPending ? 'Turning on…' : 'Turn on notifications'}
          </button>
        )}
        {state === 'on' && (
          <>
            <button type="button" disabled={isPending} onClick={tryIt} className="btn btn-quiet min-h-11 px-3 text-sm">
              Send a test
            </button>
            <button type="button" disabled={isPending} onClick={off} className="btn btn-quiet min-h-11 px-3 text-sm">
              Turn off
            </button>
          </>
        )}
      </div>
      {isSent && state === 'on' && (
        <p role="status" className="mt-2 font-semibold">
          Sent. It should show up in a moment.
        </p>
      )}
      <Problem>{error}</Problem>
    </>
  );
}

const DISMISSED = 'stacks-push-no-thanks';
const listeners = new Set<() => void>();
const isDismissed = () => {
  try {
    return localStorage.getItem(DISMISSED) !== null;
  } catch {
    return false;
  }
};

/** Asks once, on top of Activity, until it is turned on or waved away. */
export function PushPrompt(props: Props) {
  const { state, error, isPending, on } = usePush(props);
  const dismissed = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isDismissed,
    () => true,
  );
  if (dismissed || (state !== 'off' && state !== 'install')) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {
      // It asks again next time, then.
    }
    listeners.forEach((listener) => listener());
  };

  return (
    <section aria-label="Notifications" className="flex items-start gap-2 border-b border-line py-3 pl-4 pr-1">
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">Get these on your phone</h2>
        {state === 'install' ? (
          <p className="mt-1 text-mute">
            <HowToInstall />
          </p>
        ) : (
          <button type="button" disabled={isPending} onClick={on} className="btn btn-main mt-2 min-h-11">
            {isPending ? 'Turning on…' : 'Turn on notifications'}
          </button>
        )}
        <Problem>{error}</Problem>
      </div>
      <button type="button" onClick={dismiss} aria-label="No thanks" className="flex h-11 w-11 shrink-0 items-center justify-center text-mute">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </section>
  );
}
