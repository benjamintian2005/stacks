import { createECDH } from 'node:crypto';
import { sendNotification, WebPushError } from 'web-push';
import { getDb } from './db';

/** Notifications on phones. Delivered by the maker of the phone or browser, for free. */
export type PushMessage = {
  title: string;
  body: string;
  /** Where a tap goes, on this site. */
  url: string;
  /** A newer message with the same tag takes the place of the older one. */
  tag: string;
  /** The number on the app's icon. */
  news?: number;
};

let keys: { publicKey: string; privateKey: string } | null | undefined;

/** Made from the one secret there is, so the two can't get mixed up. Null when it isn't set: then there are no notifications. */
function vapidKeys() {
  if (keys !== undefined) return keys;
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!privateKey) return (keys = null);
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(privateKey, 'base64url');
  return (keys = { publicKey: pair.getPublicKey('base64url'), privateKey });
}

/** What a browser needs to sign up. */
export const pushPublicKey = () => vapidKeys()?.publicKey ?? null;

/** The push services of Apple, Google, Mozilla and Microsoft. Our server posts to these addresses, so not just any will do. */
const SERVICES = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];

export function isPushEndpoint(address: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(address);
    return protocol === 'https:' && !port && !username && SERVICES.some((service) => service.test(hostname));
  } catch {
    return false;
  }
}

/** Push services want to know whom to contact about a sender: the site itself. */
const sender = () => `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'example.com'}`;
const DAY = 24 * 3600;
const shorten = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

type Phone = { endpoint: string; p256dh: string; auth: string };

/** Whether it was accepted. Phones that are gone are forgotten. */
async function sendToPhone({ endpoint, p256dh, auth }: Phone, message: PushMessage): Promise<boolean> {
  const vapidDetails = vapidKeys();
  if (!vapidDetails) return false;
  try {
    // A message can be 4 KB at most.
    const text = JSON.stringify({ ...message, title: shorten(message.title, 150), body: shorten(message.body, 300) });
    await sendNotification({ endpoint, keys: { p256dh, auth } }, text, { vapidDetails: { ...vapidDetails, subject: sender() }, TTL: DAY, timeout: 8000 });
    return true;
  } catch (error) {
    const status = error instanceof WebPushError ? error.statusCode : null;
    if (status === 404 || status === 410) await getDb().pushSubscription.deleteMany({ where: { endpoint } });
    // The address is a secret, so it stays out of the logs.
    else console.warn('Could not send a notification:', status ?? (error as Error).message);
    return false;
  }
}

/** Sends to every phone of this person, or to the one at `endpoint`. Returns how many took it. */
export async function sendTo(userId: string, message: PushMessage, endpoint?: string): Promise<number> {
  const phones = await getDb().pushSubscription.findMany({ where: { userId, endpoint, user: { suspendedAt: null } } });
  return (await Promise.all(phones.map((phone) => sendToPhone(phone, message)))).filter(Boolean).length;
}
