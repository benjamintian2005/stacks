/** Runs once when the server starts. Only local mode has anything to prepare. */
export async function register() {
  // Written out in full, not through isLocalMode alone, so production builds drop the whole block and
  // the 23 MB local database never gets deployed.
  if (process.env.NODE_ENV !== 'production' && process.env.NEXT_RUNTIME === 'nodejs') {
    const { isLocalMode } = await import('./lib/local-mode');
    if (!isLocalMode) return;
    const { openLocalDb } = await import('./lib/local-db');
    const { setDb } = await import('./lib/db');
    setDb(await openLocalDb());
  }
}
