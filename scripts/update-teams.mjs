// Refreshes lib/suggest/data/teams.json from ESPN's public team lists. Run it when leagues change:
//   node scripts/update-teams.mjs
import { writeFile } from 'node:fs/promises';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports';
// Soccer schedules are looked up across all competitions, so a league here only contributes its teams.
const LEAGUES = {
  nba: 'basketball/nba',
  wnba: 'basketball/wnba',
  nfl: 'football/nfl',
  mlb: 'baseball/mlb',
  nhl: 'hockey/nhl',
  // The same school has the same id in every college sport.
  college: 'basketball/mens-college-basketball',
  national: 'soccer/fifa.world',
  ...Object.fromEntries(
    ['usa.1', 'usa.nwsl', 'eng.1', 'eng.2', 'esp.1', 'ger.1', 'ita.1', 'fra.1', 'por.1', 'ned.1', 'sco.1', 'mex.1', 'uefa.champions'].map(
      (league) => [`soccer:${league}`, `soccer/${league}`],
    ),
  ),
};

const lists = await Promise.all(
  Object.entries(LEAGUES).map(async ([key, path]) => {
    const response = await fetch(`${BASE}/${path}/teams?limit=1000`);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    const data = await response.json();
    return data.sports[0].leagues[0].teams.map(({ team }) => [
      key.split(':')[0],
      team.id,
      team.displayName,
      team.name ?? '',
      team.location ?? '',
      team.abbreviation ?? '',
    ]);
  }),
);

const seen = new Set();
const teams = lists.flat().filter(([league, id]) => !seen.has(`${league}:${id}`) && seen.add(`${league}:${id}`));
await writeFile(new URL('../lib/suggest/data/teams.json', import.meta.url), `[\n${teams.map((t) => JSON.stringify(t)).join(',\n')}\n]\n`);
console.log(`${teams.length} teams`);
