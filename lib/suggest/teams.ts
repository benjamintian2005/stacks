import { bestMatch, isGeneric, isSmall, wordMatch, words } from './text';
import { NICKNAMES } from './team-nicknames';
// [league, ESPN id, full name, name, city or school, abbreviation]. Refresh with scripts/update-teams.mjs.
import rows from './data/teams.json';

export type League = 'nba' | 'wnba' | 'nfl' | 'mlb' | 'nhl' | 'college' | 'national' | 'soccer';
export type Team = { league: League; id: string; label: string; home: string };

type Names = { sure: Set<Team>; loose: Set<Team> };

/** Abbreviations that are ordinary words or places. */
const NOT_ABBREVIATIONS = new Set('was min den car ind pit sea cal mia dal phi det cle hou chi bos tor atl'.split(' '));

const teams = new Map<string, Team>();
const names = new Map<string, Names>();

function addName(name: string, team: Team, sure: boolean) {
  const key = words(name).join(' ');
  if (!key) return;
  const entry = names.get(key) ?? { sure: new Set<Team>(), loose: new Set<Team>() };
  entry[sure ? 'sure' : 'loose'].add(team);
  names.set(key, entry);
}

for (const [league, id, full, name, home, abbreviation] of rows as [League, string, string, string, string, string][]) {
  const isClub = league === 'soccer' || league === 'national';
  // "Knicks", but "Duke" rather than "Blue Devils", and a soccer club's whole name.
  const team: Team = { league, id, label: league === 'college' ? home : isClub ? full : name, home };
  teams.set(`${league}:${id}`, team);
  addName(full, team, true);
  addName(full.replace(/\b(?:FC|CF|SC|AFC)\b/g, ''), team, true);
  addName(name, team, league !== 'college');
  addName(home, team, league === 'college' || isClub);
  if (abbreviation.length >= 3 && !NOT_ABBREVIATIONS.has(abbreviation.toLowerCase())) addName(abbreviation, team, false);
  NICKNAMES[`${league}:${id}`]?.split('|').forEach((nickname) => addName(nickname, team, true));
}

const LONGEST = 5;
const singleNames = [...names].filter(([key, entry]) => !key.includes(' ') && entry.sure.size > 0 && key.length >= 5);

export function teamById(league: League, id: string): Team | undefined {
  return teams.get(`${league}:${id}`);
}

const LEAGUE_WORDS: [RegExp, League[]][] = [
  [/\bwnba\b/, ['wnba']],
  [/\bnba\b/, ['nba']],
  [/\bnfl\b|\bsuper bowl\b/, ['nfl']],
  [/\bmlb\b|\bbaseball\b|\bworld series\b/, ['mlb']],
  [/\bnhl\b|\bhockey\b|\bstanley cup\b/, ['nhl']],
  [/\bncaa\b|\bcollege\b|\bmarch madness\b|\bfinal four\b|\bbowl\b/, ['college']],
  [/\bbasketball\b/, ['nba', 'wnba', 'college']],
  [/\bsoccer\b|\bpremier league\b|\bepl\b|\bla liga\b|\bchampions league\b|\bmls\b|\bnwsl\b/, ['soccer', 'national']],
  [/\bfootball\b/, ['nfl', 'college', 'soccer', 'national']],
];
const GAME_WORDS = /\b(games?|match|matches|vs|v|versus|playoffs?|finals?|semis|semifinals?|series|opener|derby|clasico)\b/;

export type TeamQuery = {
  /** Either one team, or two that met. Several when the wording fits more than one. */
  sides: [Team] | [Team, Team];
  /** Typed words that aren't team names: a place, a round, "game 7". */
  rest: string[];
  /** The wording itself says it was a game. */
  saysGame: boolean;
}[];

type Mention = { from: number; to: number; sure: Team[]; loose: Team[] };

function findMentions(typed: string[]): Mention[] {
  const mentions: Mention[] = [];
  for (let i = 0; i < typed.length; ) {
    let found: Mention | null = null;
    for (let length = Math.min(LONGEST, typed.length - i); length > 0 && !found; length -= 1) {
      const entry = names.get(typed.slice(i, i + length).join(' '));
      if (entry) found = { from: i, to: i + length, sure: [...entry.sure], loose: [...entry.loose] };
    }
    const word = typed[i];
    if (!found && word.length >= 5 && !isGeneric(word) && !isSmall(word)) {
      const scored = singleNames.map(([key, entry]) => ({ entry, match: wordMatch(word, key) })).filter(({ match }) => match > 0);
      const best = Math.max(0, ...scored.map(({ match }) => match));
      const sure = scored.filter(({ match }) => match === best).flatMap(({ entry }) => [...entry.sure]);
      if (sure.length > 0) found = { from: i, to: i + 1, sure, loose: [] };
    }
    if (found) mentions.push(found);
    i = found ? found.to : i + 1;
  }
  return mentions;
}

/** Which team, or which two teams, the wording is about. Empty when it isn't about a game. */
export function findTeams(text: string, hasDateOrPlace: boolean): TeamQuery {
  const typed = words(text);
  const joined = typed.join(' ');
  const leagues = LEAGUE_WORDS.find(([pattern]) => pattern.test(joined))?.[1];
  const saysGame = GAME_WORDS.test(joined) || leagues !== undefined;
  const allowed = (team: Team) => !leagues || leagues.includes(team.league);
  const mentions = findMentions(typed);
  const without = (...used: Mention[]) =>
    typed.filter(
      (word, i) =>
        !isSmall(word) &&
        !isGeneric(word) &&
        !GAME_WORDS.test(word) &&
        !LEAGUE_WORDS.some(([pattern]) => pattern.test(word)) &&
        !used.some((m) => i >= m.from && i < m.to),
    );

  const everyone = (mention: Mention) => [...new Set([...mention.sure, ...mention.loose])].filter(allowed);

  const pairs: TeamQuery = [];
  mentions.forEach((a, i) =>
    mentions.slice(i + 1).forEach((b) => {
      for (const first of everyone(a)) {
        for (const second of everyone(b)) {
          if (first.league !== second.league || first === second) continue;
          // "New York Boston" could be anything, unless something says it was a game.
          if (!a.sure.includes(first) && !b.sure.includes(second) && !leagues) continue;
          pairs.push({ sides: [first, second], rest: without(a, b), saysGame: true });
        }
      }
    }),
  );
  if (pairs.length > 0) return pairs.slice(0, 4);

  // One team is only a game if something says so: "heat" and "jazz" are ordinary words too.
  const [only] = mentions.filter((mention) => mention.sure.some(allowed));
  if (!only || !(saysGame || hasDateOrPlace)) return [];
  return only.sure
    .filter(allowed)
    .filter((team) => saysGame || team.league !== 'college')
    .slice(0, 3)
    .map((team) => ({ sides: [team], rest: without(only), saysGame }));
}

/** How much of `rest` is explained by what we know about a game, 0..1. */
export function explained(rest: string[], context: string[]): number {
  if (rest.length === 0) return 1;
  return rest.reduce((sum, word) => sum + bestMatch(word, context), 0) / rest.length;
}
