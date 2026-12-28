import { formatDay } from '@/lib/dates';
import { parseQuery } from './query';
import { explained, findTeams, teamById, type League, type Team } from './teams';
import { expandPlace, words } from './text';
import type { Suggestion } from './types';
import { isWholeYear, isWithin, shiftDay, type When } from './when';

/** One finished or scheduled game, cut down from ESPN's much larger schedule. */
export type Game = {
  id: string;
  /** Calendar day where it was played, yyyy-mm-dd. */
  date: string;
  homeId: string;
  awayId: string;
  home: string;
  away: string;
  score: string | null;
  venue: string;
  city: string;
  /** "East Finals - Game 6", "2025-26 English Premier League" */
  note: string;
};

/** One team's season in one sport, the unit ESPN hands out. */
export type SeasonRequest = { path: string; league: League; teamId: string; season: number; type: 2 | 3 | null };
export type LoadSeason = (request: SeasonRequest) => Promise<Game[]>;

const PATHS: Partial<Record<League, string[]>> = {
  nba: ['basketball/nba'],
  wnba: ['basketball/wnba'],
  nfl: ['football/nfl'],
  mlb: ['baseball/mlb'],
  nhl: ['hockey/nhl'],
  college: ['football/college-football', 'basketball/mens-college-basketball', 'basketball/womens-college-basketball'],
  soccer: ['soccer/all'],
  national: ['soccer/all'],
};

type EspnEvent = {
  id: string;
  date: string;
  seasonType?: { name?: string };
  competitions: {
    venue?: { fullName?: string; address?: { city?: string; state?: string; country?: string } };
    notes?: { headline?: string }[];
    competitors: { homeAway: string; team: { id: string; displayName?: string }; score?: { displayValue?: string } }[];
  }[];
};

/** ESPN gives the start in UTC, so an evening game in the US would land on the next day. */
function localDay(start: string, league: League): string {
  const timeZone = league === 'soccer' ? 'UTC' : 'America/New_York';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(start));
}

export function toGame(event: EspnEvent, league: League): Game | null {
  const [competition] = event.competitions;
  const home = competition?.competitors.find((c) => c.homeAway === 'home');
  const away = competition?.competitors.find((c) => c.homeAway === 'away');
  if (!home || !away) return null;
  const name = (side: typeof home) => teamById(league, side.team.id)?.label ?? side.team.displayName ?? 'Unknown';
  const { city, state, country } = competition.venue?.address ?? {};
  const isSoccer = league === 'soccer' || league === 'national';
  return {
    id: event.id,
    date: localDay(event.date, league),
    homeId: home.team.id,
    awayId: away.team.id,
    home: name(home),
    away: name(away),
    score: home.score?.displayValue && away.score?.displayValue ? `${home.score.displayValue}\u2013${away.score.displayValue}` : null,
    venue: competition.venue?.fullName ?? '',
    city: [city, state ?? country].filter(Boolean).join(', '),
    note: competition.notes?.[0]?.headline ?? (isSoccer ? (event.seasonType?.name ?? '') : ''),
  };
}

/** Asks ESPN's public, but undocumented, schedule service. Server only: the full answers run to megabytes. */
export async function loadSeason({ path, league, teamId, season, type }: SeasonRequest): Promise<Game[]> {
  const url = new URL(`https://site.api.espn.com/apis/site/v2/sports/${path}/teams/${teamId}/schedule`);
  url.searchParams.set('season', String(season));
  if (type) url.searchParams.set('seasontype', String(type));
  const response = await fetch(url, { signal: AbortSignal.timeout(7000), cache: 'no-store' });
  // A team without a playoff run, or a school without a football team.
  if (response.status === 400 || response.status === 404) return [];
  if (!response.ok) throw new Error(`ESPN answered ${response.status}`);
  const data = (await response.json()) as { events?: EspnEvent[] };
  return (data.events ?? []).flatMap((event) => toGame(event, league) ?? []);
}

/** The season labels ESPN uses that can contain these days. */
export function seasonsFor(path: string, league: League, from: string, to: string): number[] {
  const label = (day: string) => {
    const year = Number(day.slice(0, 4));
    const month = Number(day.slice(5, 7));
    if (path === 'basketball/nba' || path === 'hockey/nhl' || path.includes('college-basketball')) return month >= 9 ? year + 1 : year;
    if (path.startsWith('football/')) return month >= 7 ? year : year - 1;
    if (league === 'soccer') return month >= 7 ? year : year - 1;
    return year;
  };
  const [first, last] = [label(from), label(to)];
  return Array.from({ length: last - first + 1 }, (_, i) => last - i);
}

function sportPaths(league: League, text: string): string[] {
  const paths = PATHS[league]!;
  if (league !== 'college') return paths;
  if (/\bfootball\b|\bbowl\b/i.test(text)) return paths.slice(0, 1);
  if (/\bwomen/i.test(text)) return paths.slice(2);
  if (/\bbasketball\b|march madness|final four|elite eight|sweet sixteen/i.test(text)) return paths.slice(1);
  return paths;
}

const YEARS_BACK = 2;
/** Playoff games are few and memorable, so it is worth looking further back for them. */
const YEARS_BACK_PLAYOFFS = 5;
/** Sports where ESPN keeps the playoffs apart from the regular season. */
const HAS_PLAYOFFS: League[] = ['nba', 'wnba', 'nfl', 'mlb', 'nhl'];
/** ESPN calls keep going past a stray failure, but give up if nothing answers. */
async function loadAll(requests: SeasonRequest[], load: LoadSeason): Promise<Game[]> {
  const results = await Promise.allSettled(requests.map(load));
  const failed = results.find((result) => result.status === 'rejected');
  if (failed && results.every((result) => result.status === 'rejected')) throw failed.reason;
  return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}

const isNear = (date: string, when: When) => date >= shiftDay(when.from, -3) && date <= shiftDay(when.to, 3);

function describe(game: Game, league: League, score: number, vague: boolean): Suggestion {
  const note = game.note.replace(/\s+-\s+/g, ' ');
  const inTitle = note !== '' && note.length <= 34 && league !== 'soccer' && league !== 'national';
  const facts = [
    `${formatDay(new Date(`${game.date}T00:00:00Z`))}${game.venue ? ` at ${game.venue}` : ''}`,
    game.score,
    inTitle ? null : note,
  ];
  return {
    key: `game:${league}:${game.id}`,
    title: `${game.home} vs ${game.away}${inTitle ? `, ${note}` : ''}`,
    detail: facts.filter(Boolean).join(', '),
    category: 'SPORTS',
    date: game.date,
    location: [game.venue, game.city].filter(Boolean).join(', ') || undefined,
    source: 'games',
    score,
    vague,
  };
}

/** Real games that fit: "knicks celtics may 12", "yankees game last night", "michigan ohio state". */
export async function searchGames(text: string, today: string, load: LoadSeason = loadSeason, limit = 6): Promise<Suggestion[]> {
  const { full, when, place } = parseQuery(text, today);
  const wording = when ? full.toLowerCase().replace(when.phrase, ' ') : full;
  const candidates = findTeams(wording, when !== null || place !== null);

  const found = await Promise.all(
    candidates.map(async ({ sides, rest, saysGame }) => {
      const [team, rival] = sides as [Team, Team?];
      const back = (day: string, years: number) => `${Number(day.slice(0, 4)) - years}${day.slice(4)}`;
      if (when && when.from > today) return [];

      const gamesBetween = async (from: string, to: string, types: (2 | 3)[]) => {
        const requests = sportPaths(team.league, full).flatMap((path) =>
          seasonsFor(path, team.league, from, to).flatMap((season): SeasonRequest[] => {
            const base = { path, league: team.league, teamId: team.id, season };
            return path === 'soccer/all' ? [{ ...base, type: null }] : types.map((type) => ({ ...base, type }));
          }),
        );
        return (await loadAll(requests, load)).filter(
          (game) =>
            game.date <= today &&
            (!rival || game.homeId === rival.id || game.awayId === rival.id) &&
            // These come from our own World Cup list, which goes back further.
            !(team.league === 'national' && /FIFA World Cup$/i.test(game.note)),
        );
      };

      let exact: Game[] = [];
      let near: Game[] = [];
      if (when) {
        const games = await gamesBetween(when.from, when.to < today ? when.to : today, [3, 2]);
        exact = games.filter((game) => isWithin(game.date, when));
        // "Christmas day" is the last one they played on, not always the last one there was.
        for (let years = 1; exact.length === 0 && when.anyYear && years <= YEARS_BACK; years += 1) {
          exact = (await gamesBetween(back(when.from, years), back(when.to, years), [3, 2])).filter((game) => isWithin(game.date, when));
        }
        // People misremember by a day or two. Offer those, but don't assume.
        if (exact.length === 0) near = games.filter((game) => isNear(game.date, when));
      } else {
        if (HAS_PLAYOFFS.includes(team.league) && /\b(playoffs?|postseason)\b/i.test(full)) {
          exact = await gamesBetween(back(today, YEARS_BACK_PLAYOFFS), today, [3]);
        }
        if (exact.length === 0) exact = await gamesBetween(back(today, rival ? YEARS_BACK : 1), today, [3, 2]);
      }

      return [...exact, ...near].map((game) => {
        const context = words(`${game.note} ${game.venue} ${game.city} ${team.home} ${rival?.home ?? ''} playoffs regular season stadium arena ${expandPlace(game.city)}`);
        const fit = explained(rest.flatMap((word) => words(expandPlace(word))), context);
        let score = (rival ? 0.95 : 0.9) * (0.65 + 0.35 * fit);
        if (when && !isWholeYear(when) && exact.length > 0 && fit > 0.6) score += 0.05;
        if (near.length > 0) score -= 0.1;
        return describe(game, team.league, score, near.length > 0 || !saysGame);
      });
    }),
  );

  const unique = new Map(found.flat().map((suggestion) => [suggestion.key, suggestion]));
  return [...unique.values()].sort((a, b) => b.score - a.score || b.date!.localeCompare(a.date!)).slice(0, limit);
}
