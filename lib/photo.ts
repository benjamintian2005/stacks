/** Prints are 4:3, or 3:4 for a photo taken upright. The name of the file says which, so the page knows before it loads. */
export const photoName = (isTall: boolean) => (isTall ? 'photo-tall.jpg' : 'photo.jpg');
export const isTallPhoto = (address: string) => /-tall[-.][^/]*$/.test(address);

/** "12 28 26", the way old cameras wrote it. Experiences are days at midnight UTC, see lib/dates.ts. */
export function stampOf(date: Date): [string, string, string] {
  const two = (n: number) => String(n).padStart(2, '0');
  return [String(date.getUTCMonth() + 1), two(date.getUTCDate()), two(date.getUTCFullYear() % 100)];
}
