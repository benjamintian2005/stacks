/** Experience dates are calendar days stored at midnight UTC, so they must also be read in UTC. */
export function formatDay(date: Date): string {
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

/** Today as yyyy-mm-dd where the user is. (toISOString would already say tomorrow in a US evening.) */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
