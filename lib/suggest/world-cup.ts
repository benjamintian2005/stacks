import type { Suggestion } from './types';
import { parseQuery } from './query';
import { bestMatch, keywords, words, yearsIn } from './text';
// Every men's World Cup match since 1990: [date, team, team, round, ground].
// Source: github.com/openfootball/worldcup.json (public domain).
import rows from './data/world-cup-matches.json';

const TEAM_NAMES: Record<string, string> = {
  USA: 'United States',
  "Côte d'Ivoire": 'Ivory Coast',
  'Bosnia & Herzegovina': 'Bosnia and Herzegovina',
  'Bosnia-Herzegovina': 'Bosnia and Herzegovina',
};

const ALSO_CALLED: Record<string, string> = {
  Brazil: 'brasil',
  'United States': 'usa us usmnt america',
  Netherlands: 'holland dutch',
  'South Korea': 'korea',
  'Ivory Coast': 'cote divoire',
  'Czech Republic': 'czechia',
  Turkey: 'turkiye',
  'DR Congo': 'drc',
  'Cape Verde': 'cabo',
};

const EVENT_WORDS = ['world', 'cup', 'fifa', 'worldcup', 'soccer', 'football'];

type Match = {
  key: string;
  title: string;
  date: string;
  year: string;
  round: string;
  ground: string;
  teams: string[][];
  other: string[];
};

const matches: Match[] = (rows as string[][]).map(([date, a, b, round, ground]) => {
  const names = [a, b].map((name) => TEAM_NAMES[name] ?? name);
  const year = date.slice(0, 4);
  return {
    key: `worldcup:${date}:${names.map((name) => words(name).join('-')).join('-')}`,
    title: `${names[0]} vs ${names[1]}`,
    date,
    year,
    round,
    ground,
    teams: names.map((name) => [...words(name), ...words(ALSO_CALLED[name] ?? '')]),
    other: [...words(round), ...words(ground), year],
  };
});

const newest = Math.max(...matches.map((match) => Number(match.year)));

export function searchWorldCup(query: string, limit = 6): Suggestion[] {
  const typed = keywords(parseQuery(query, new Date().toISOString().slice(0, 10)).core);
  const years = yearsIn(query);
  const said = words(query);
  const mentionsEvent = said.some((word) => EVENT_WORDS.includes(word));
  const mentionsMatch = mentionsEvent || said.some((word) => ['game', 'match', 'vs', 'v', 'versus'].includes(word));

  const aboutCupOnly = typed.every((word) => EVENT_WORDS.includes(word) || years.includes(word));
  if (aboutCupOnly && (said.includes('worldcup') || (said.includes('world') && said.includes('cup')))) {
    const year = years.find((y) => matches.some((match) => match.year === y)) ?? String(newest);
    return [
      {
        key: `worldcup:${year}`,
        title: `${year} World Cup match`,
        detail: 'Add a team to find the exact match',
        category: 'SPORTS',
        source: 'worldcup',
        score: 1,
        vague: true,
      },
    ];
  }

  const scored = matches.flatMap((match): Suggestion[] => {
    if (years.length > 0 && !years.includes(match.year)) return [];

    const teamHits = match.teams.filter((team) => typed.some((word) => bestMatch(word, team) > 0)).length;
    // "morocco trip" is not about a match: one team alone needs something that says so.
    if (teamHits === 0 || (teamHits === 1 && !mentionsMatch)) return [];

    const everything = [...match.teams.flat(), ...match.other, ...EVENT_WORDS];
    const recall = typed.reduce((sum, word) => sum + bestMatch(word, everything), 0) / typed.length;
    // Without a year, assume the most recent tournament.
    const age = years.length > 0 ? 0 : (0.2 * (newest - Number(match.year))) / 36 + (Number(match.year) < newest ? 0.1 : 0);
    const score = 0.6 * recall + 0.2 * teamHits - age;

    return [
      {
        key: match.key,
        title: `${match.title}, ${match.year} World Cup`,
        detail: `${match.round} at ${match.ground}`,
        category: 'SPORTS',
        date: match.date,
        location: match.ground,
        source: 'worldcup',
        score,
      },
    ];
  });

  return scored.sort((a, b) => b.score - a.score || (b.date ?? '').localeCompare(a.date ?? '')).slice(0, limit);
}
