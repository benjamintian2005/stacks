import { forgetPhone, savePhone } from './actions/push';

/** Browser only: signing this phone up for notifications. */

export type PushState =
  /** Not for this browser at all. */
  | 'unsupported'
  /** An iPhone, but in Safari: there it only works for apps on the Home Screen. */
  | 'install'
  /** Said no before, so only the phone's own settings can change it. */
  | 'denied'
  | 'off'
  | 'on';

/** Whose notifications this phone last asked for. Survives signing out, so they come back with the same person. */
const OWNER = 'stacks-push-owner';
const remember = (userId: string | null) => {
  try {
    if (userId) localStorage.setItem(OWNER, userId);
    else localStorage.removeItem(OWNER);
  } catch {
    // Private windows may refuse. Then it has to be turned on again after signing out.
  }
};
const owner = () => {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
};

const isSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const current = async () => (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()) ?? null;

export async function pushState(): Promise<PushState> {
  if (!isSupported()) return isApple() && !isInstalled() ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
}

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0));
const isSameKey = (subscription: PushSubscription, key: Uint8Array) => {
  const used = subscription.options.applicationServerKey;
  return !used || new Uint8Array(used).every((byte, i) => byte === key[i]);
};

async function subscribe(publicKey: string, userId: string): Promise<boolean> {
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const key = toBytes(publicKey);
  let subscription = await pushManager.getSubscription();
  if (subscription && !isSameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  const isSaved = await savePhone({ endpoint: endpoint ?? '', keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } });
  if (!isSaved) await subscription.unsubscribe();
  remember(isSaved ? userId : null);
  return isSaved;
}

/** Has to be called straight from a tap: iPhones only ask for permission then. */
export async function turnOn(publicKey: string, userId: string): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  if (!(await subscribe(publicKey, userId))) throw new Error('Not saved');
  return 'on';
}

export async function turnOff(): Promise<PushState> {
  remember(null);
  const subscription = await current();
  if (subscription) {
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    await forgetPhone(endpoint);
  }
  return 'off';
}

/** On opening the app: renews what may have run out, and drops what belongs to somebody else who used this phone. */
export async function keepUp(publicKey: string, userId: string): Promise<void> {
  if (!isSupported() || Notification.permission !== 'granted') return;
  if (owner() === userId) await subscribe(publicKey, userId);
  else await (await current())?.unsubscribe();
}

/** On the sign-in page: nobody is signed in, so nothing should arrive. Our server hears about it with the next message. */
export async function pause(): Promise<void> {
  if (!isSupported()) return;
  await (await current())?.unsubscribe();
  await navigator.clearAppBadge?.();
}

/** The address of this phone, for trying it out. */
export const phoneAddress = async () => (await current())?.endpoint ?? null;
