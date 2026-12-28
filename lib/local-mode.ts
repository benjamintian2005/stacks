/**
 * `npm run local`: no accounts, no cloud. One built-in user, a Postgres that lives in .local/db, and
 * photos in .local/photos. It has no sign-in, so it refuses to switch on in a production build or on
 * Vercel even if the variable is set there by mistake.
 */
export const isLocalMode =
  process.env.STACKS_LOCAL === '1' && process.env.NODE_ENV !== 'production' && !process.env.VERCEL;

export const LOCAL_USER_ID = 'local-user';
export const LOCAL_DIR = '.local';
