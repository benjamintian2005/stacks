import { after } from 'next/server';

/** Runs something once the answer is on its way. It is never worth failing for. */
export function later(what: string, run: () => Promise<unknown>): void {
  try {
    after(() => run().catch((error) => console.warn(`${what} failed:`, error)));
  } catch (error) {
    console.warn(`${what} failed:`, error);
  }
}
