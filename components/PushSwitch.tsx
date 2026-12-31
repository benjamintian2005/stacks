'use client';

import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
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
    <p role="alert" className="mt-2 text-bad">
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
      <div className="flex flex-wrap items-center gap-x-5.5 empty:hidden">
        {state === 'off' && (
          <button type="button" disabled={isPending} onClick={on} className="btn">
            {isPending ? 'Turning on…' : 'Turn on notifications'}
          </button>
        )}
        {state === 'on' && (
          <>
            <button type="button" disabled={isPending} onClick={tryIt} className="link">
              Send a test
            </button>
            <button type="button" disabled={isPending} onClick={off} className="link">
              Turn off
            </button>
          </>
        )}
      </div>
      {isSent && state === 'on' && (
        <p role="status" className="mt-2">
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
    <section aria-label="Notifications" className="paper my-4 px-5 py-4">
      <div>
        <h2>Get these on your phone?</h2>
        {state === 'install' ? (
          <p className="mt-1 text-mute">
            <HowToInstall />
          </p>
        ) : (
          <button type="button" disabled={isPending} onClick={on} className="link">
            {isPending ? 'Turning on…' : 'Turn on notifications'}
          </button>
        )}
        <Problem>{error}</Problem>
      </div>
      <button type="button" onClick={dismiss} className="link">
        No thanks
      </button>
    </section>
  );
}
