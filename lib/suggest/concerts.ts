import { formatDay } from '@/lib/dates';
import type { Query } from './query';
import { bestMatch, expandPlace, isGeneric, isSmall, normalize, words } from './text';
import type { Suggestion } from './types';
import { isWholeYear, isWithin, parseWhen } from './when';
import { askWikipedia, fetchPages, type WikiPage } from './wikipedia';

const TOUR = /\b(?:concert tour|concert residency|co-headlining tour|tour) by (.+)$/i;

export type Tour = { id: number; key: string; title: string; artist: string; years: [number, number] };
export type Show = { date: string; venue: string; city: string; country: string };

/** "2022–2024 concert tour by Kendrick Lamar" */
export function toTour(page: WikiPage): Tour | null {
  const artist = page.description?.match(TOUR)?.[1];
  const years = page.description?.match(/^((?:19|20)\d{2})(?:[–-]((?:19|20)?\d{2}))?/);
  if (!artist || !years) return null;
  const from = Number(years[1]);
  const to = years[2] ? Number(years[2].length === 2 ? `${years[1].slice(0, 2)}${years[2]}` : years[2]) : from;
  return { id: page.id, key: page.key, title: page.title.replace(/ \([^)]*\)$/, ''), artist, years: [from, to] };
}

/** Lays a table out as a full grid, repeating cells that span several rows or columns. */
function grid(table: Element): string[][] {
  const rows = [...table.querySelectorAll('tr')];
  const out: string[][] = rows.map(() => []);
  rows.forEach((row, y) => {
    let x = 0;
    for (const cell of row.querySelectorAll(':scope > th, :scope > td')) {
      while (out[y][x] !== undefined) x += 1;
      const copy = cell.cloneNode(true) as Element;
      copy.querySelectorAll('sup, style, link, .mw-ref, .reference').forEach((extra) => extra.remove());
      const text = (copy.textContent ?? '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
      const span = (name: string) => Math.min(Number(cell.getAttribute(name)) || 1, 400);
      for (let dy = 0; dy < span('rowspan') && y + dy < rows.length; dy += 1) {
        for (let dx = 0; dx < span('colspan'); dx += 1) out[y + dy][x + dx] = text;
      }
      x += span('colspan');
    }
  });
  return out;
}

/** Reads the "Date, City, Country, Venue" tables that tour articles share. */
export function parseShows(page: ParentNode): Show[] {
  const shows: Show[] = [];
  for (const table of page.querySelectorAll('table')) {
    const caption = table.querySelector('caption')?.textContent ?? '';
    if (/cancell?ed|postponed/i.test(caption)) continue;
    const rows = grid(table);
    const top = rows.findIndex((row) => row.some((cell) => /^date/i.test(cell)) && row.some((cell) => /^venue/i.test(cell)));
    if (top === -1) continue;
    const column = (name: RegExp) => rows[top].findIndex((cell) => name.test(cell));
    const [date, city, country, venue] = [column(/^date/i), column(/^city/i), column(/^country/i), column(/^venue/i)];
    const tableYear = `${rows[top][date]} ${caption}`.match(/(?:19|20)\d{2}/)?.[0];

    for (const row of rows.slice(top + 1)) {
      // A region heading spans the whole width, so its date and venue are the same text.
      if (!row[date] || !row[venue] || row[date] === row[venue]) continue;
      const text = /(?:19|20)\d{2}/.test(row[date]) ? row[date] : `${row[date]} ${tableYear ?? ''}`;
      const when = parseWhen(text, '2100-01-01');
      if (!when || when.from !== when.to) continue;
      shows.push({ date: when.from, venue: row[venue], city: row[city] ?? '', country: row[country] ?? '' });
    }
  }
  return shows;
}

const showCache = new Map<string, Promise<Show[]>>();

function loadShows(key: string): Promise<Show[]> {
  const cached = showCache.get(key);
  if (cached) return cached;
  // Not tied to one search being cancelled: the next keystroke will most likely want the same page.
  const url = `https://en.wikipedia.org/w/rest.php/v1/page/${encodeURIComponent(key)}/html`;
  const loading = askWikipedia(url, AbortSignal.timeout(12_000)).then(async (response) =>
    parseShows(new DOMParser().parseFromString(await response.text(), 'text/html')),
  );
  showCache.set(key, loading);
  loading.catch(() => showCache.delete(key));
  return loading;
}

async function loadTours(artist: string): Promise<Tour[]> {
  const pages = await fetchPages('page', `${artist} concert tour`, AbortSignal.timeout(6000));
  return pages
    .flatMap((page) => toTour(page) ?? [])
    .filter((tour) => normalize(tour.artist).includes(normalize(artist)))
    .sort((a, b) => b.years[1] - a.years[1]);
}

const named = (tour: Tour, artist: string | null) =>
  artist && !normalize(tour.title).includes(normalize(artist)) ? `${artist}, ${tour.title}` : tour.title;

/** Shows on these tours that fit the place and date that were mentioned. */
export function matchShows(tours: { tour: Tour; shows: Show[] }[], rest: string[], query: Query, artist: string | null, today: string): Suggestion[] {
  const { when } = query;
  const place = rest.flatMap((word) => words(expandPlace(word)));
  return tours.flatMap(({ tour, shows }) =>
    shows.flatMap((show): Suggestion[] => {
      if (show.date > today || (when && !isWithin(show.date, when))) return [];
      const where = words(`${show.venue} ${show.city} ${show.country}`);
      const fit = place.length === 0 ? 1 : place.reduce((sum, word) => sum + bestMatch(word, where), 0) / place.length;
      if (fit < 0.6) return [];
      return [
        {
          key: `wikipedia:${tour.id}:${show.date}`,
          title: named(tour, artist),
          detail: `${formatDay(new Date(`${show.date}T00:00:00Z`))} at ${show.venue}, ${show.city}`,
          category: 'MUSIC',
          date: show.date,
          location: `${show.venue}, ${show.city}`,
          source: 'concerts',
          score: 0.8 + 0.2 * fit,
        },
      ];
    }),
  );
}

const MOST_TOURS = 3;
const MOST_SHOWS = 5;

/**
 * Finds the tour, and when a place or date was mentioned the exact night. `artist` is the performer
 * the wording is about; `tours` are tour articles that already matched by name.
 */
export async function searchConcerts(
  query: Query,
  artist: { name: string } | null,
  matchedTours: Tour[],
  today: string,
): Promise<Suggestion[]> {
  const { when } = query;
  const all = artist ? await loadTours(artist.name) : matchedTours;
  const inTime = when ? all.filter((tour) => tour.years[0] <= Number(when.to.slice(0, 4)) && (when.anyYear || tour.years[1] >= Number(when.from.slice(0, 4)))) : all;
  const tours = inTime.slice(0, MOST_TOURS);
  if (tours.length === 0) return [];

  const nameWords = words([artist?.name ?? '', ...tours.flatMap((tour) => [tour.title, tour.artist])].join(' '));
  const rest = words(query.core).filter(
    (word) => !isSmall(word) && !isGeneric(word) && !/^(?:19|20)\d{2}$/.test(word) && bestMatch(word, nameWords) === 0,
  );

  const list = artist
    ? tours.map((tour): Suggestion => ({
        key: `wikipedia:${tour.id}`,
        title: named(tour, artist.name),
        detail: `${tour.years[0] === tour.years[1] ? tour.years[0] : tour.years.join('–')} tour. Add the city or date for the exact night`,
        category: 'MUSIC',
        source: 'concerts',
        // Below a night that fits, and level with "live", so it asks rather than guesses.
        score: rest.length > 0 ? 0.7 : 0.97,
      }))
    : [];
  if (rest.length === 0 && (!when || isWholeYear(when))) return list;

  // Newest tour first, and no further once a night fits: these are big pages.
  for (const tour of tours) {
    const shows = await loadShows(tour.key).catch(() => []);
    const nights = matchShows([{ tour, shows }], rest, query, artist?.name ?? null, today);
    if (nights.length > 0) {
      nights.sort((a, b) => b.score - a.score || b.date!.localeCompare(a.date!));
      return [...nights.slice(0, MOST_SHOWS), ...list];
    }
  }
  return list;
}
