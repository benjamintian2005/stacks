import { describe, expect, it } from 'vitest';
import { matchShows, parseShows, toTour } from '@/lib/suggest/concerts';
import { searchGames, seasonsFor, toGame, type Game, type LoadSeason } from '@/lib/suggest/games';
import { logHref, suggestionFromParams } from '@/lib/suggest/link';
import { parseQuery } from '@/lib/suggest/query';
import { autocorrection, mergeSuggestions } from '@/lib/suggest/rank';
import { findTeams } from '@/lib/suggest/teams';
import type { Suggestion } from '@/lib/suggest/types';
import { parseWhen } from '@/lib/suggest/when';

const TODAY = '2026-12-28'; // a Monday

describe('parseWhen', () => {
  it.each([
    ['knicks last night', '2026-12-27', '2026-12-27'],
    ['knicks celtics may 12', '2026-05-12', '2026-05-12'],
    ['knicks celtics May 12th, 2025', '2025-05-12', '2025-05-12'],
    ['12 may 2025', '2025-05-12', '2025-05-12'],
    ['5/12/25 game', '2025-05-12', '2025-05-12'],
    ['new years eve', '2025-12-31', '2025-12-31'],
    ['concert in june', '2026-06-01', '2026-06-30'],
    ['feb 2024', '2024-02-01', '2024-02-29'],
    ['last summer', '2026-06-01', '2026-08-31'],
    ['last weekend', '2026-12-25', '2026-12-27'],
    ['on saturday', '2026-12-26', '2026-12-26'],
    ['coachella 2025', '2025-01-01', '2025-12-31'],
  ])('%s', (text, from, to) => {
    expect(parseWhen(text, TODAY)).toMatchObject({ from, to });
  });

  it.each(['may the best team win', 'the nightmare before christmas', '9/11 memorial', 'feb 30', '24/7 diner', 'march of the penguins'])(
    'sees no date in "%s"',
    (text) => expect(parseWhen(text, TODAY)).toBeNull(),
  );
});

describe('parseQuery', () => {
  it.each([
    ['I went to the Knicks game with my dad last night', 'Knicks game'],
    ['saw kendrick lamar at metlife', 'kendrick lamar at metlife'],
    ['It Takes Two', 'It Takes Two'],
    ['breakfast at tiffanys', 'breakfast at tiffanys'],
    ['The Bear', 'Bear'],
    ['went hiking mission peak yesterday', 'mission peak'],
    ['hiked up Mission Peak', 'Mission Peak'],
    ['went hiking', 'hiking'],
    ['skydiving in monterey', 'skydiving in monterey'],
  ])('%s', (text, core) => expect(parseQuery(text, TODAY).core).toBe(core));

  it('separates who from where', () => {
    expect(parseQuery('saw kendrick lamar at metlife', TODAY)).toMatchObject({ subject: 'kendrick lamar', place: 'metlife' });
  });
});

describe('findTeams', () => {
  const sides = (text: string) => findTeams(text, false).map((c) => c.sides.map((team) => team.label).join(' / '));

  it('knows full names, nicknames, cities and typos', () => {
    expect(sides('knicks celtics')).toEqual(['Knicks / Celtics']);
    expect(sides('sixers boston')).toEqual(['76ers / Celtics']);
    expect(sides('kniks celtcs')).toEqual(['Knicks / Celtics']);
    expect(sides('arsenal man united')).toEqual(['Arsenal / Manchester United']);
    expect(sides('duke unc')).toEqual(['Duke / North Carolina']);
  });

  it('uses the other team to settle a shared name', () => {
    expect(sides('giants eagles')).toEqual(['Giants / Eagles']);
    expect(sides('giants dodgers')).toEqual(['Giants / Dodgers']);
  });

  it('leaves ordinary words and trips alone', () => {
    for (const text of ['heat', 'jazz concert', 'trip to miami', 'new york boston', 'the lion king', 'michigan']) expect(sides(text)).toEqual([]);
  });
});

const game = (id: string, date: string, home: [string, string], away: [string, string], extra: Partial<Game> = {}): Game => ({
  id, date, homeId: home[0], home: home[1], awayId: away[0], away: away[1], score: '1–0', venue: 'Arena', city: 'Town, ST', note: '', ...extra,
});
const NYK: [string, string] = ['18', 'Knicks'];
const BOS: [string, string] = ['2', 'Celtics'];
const IND: [string, string] = ['11', 'Pacers'];

describe('searchGames', () => {
  const season = [
    game('1', '2026-04-09', NYK, BOS, { venue: 'Madison Square Garden', city: 'New York, NY' }),
    game('2', '2026-10-23', BOS, NYK, { venue: 'TD Garden', city: 'Boston, MA' }),
    game('3', '2026-05-31', IND, NYK, { note: 'East Finals - Game 6' }),
    game('4', '2026-05-29', NYK, IND, { note: 'East Finals - Game 5' }),
    game('5', '2027-01-04', NYK, BOS),
  ];
  const load: LoadSeason = async ({ teamId, type }) => (teamId === '18' && type === 2 ? season : []);
  const search = async (text: string) => mergeSuggestions(await searchGames(text, TODAY, load));

  it('lists past meetings, newest first, and asks which one', async () => {
    const found = await search('went to the knicks celtics game');
    expect(found.map((s) => s.key)).toEqual(['game:nba:2', 'game:nba:1']);
    expect(autocorrection(found)).toBeNull();
  });

  it('settles it with a date, a place or a round', async () => {
    expect(autocorrection(await search('knicks celtics april 9'))).toMatchObject({ key: 'game:nba:1', date: '2026-04-09' });
    expect(autocorrection(await search('knicks celtics at msg'))).toMatchObject({ key: 'game:nba:1' });
    expect(autocorrection(await search('knicks pacers game 6'))).toMatchObject({ title: 'Pacers vs Knicks, East Finals Game 6' });
  });

  it('goes back a year when they did not play on that day in the latest one', async () => {
    const older = [game('8', '2024-12-25', NYK, BOS), game('7', '2025-12-25', NYK, IND)];
    const byYear: LoadSeason = async ({ season: label, type }) => (type === 2 ? older.filter((g) => seasonsFor('basketball/nba', 'nba', g.date, g.date)[0] === label) : []);
    const found = mergeSuggestions(await searchGames('knicks celtics christmas day', TODAY, byYear));
    expect(found.map((s) => s.date)).toEqual(['2024-12-25']);
    // With a year, only that year will do.
    expect(await searchGames('knicks celtics 12/25/2025', TODAY, byYear)).toEqual([]);
  });

  it('takes "playoff game" literally when there was one', async () => {
    const both: LoadSeason = async ({ type, season: label }) =>
      label !== 2026 ? [] : type === 3 ? [game('6', '2026-05-16', NYK, BOS, { note: 'East Semifinals - Game 6' })] : season;
    expect(autocorrection(await searchGames('knicks celtics playoff game', TODAY, both))).toMatchObject({ key: 'game:nba:6' });
    expect(await searchGames('knicks celtics playoff game', TODAY, load)).toHaveLength(2);
  });

  it('offers a game from a day or two off, without assuming it', async () => {
    const found = await search('knicks celtics april 10');
    expect(found[0].key).toBe('game:nba:1');
    expect(autocorrection(found)).toBeNull();
  });

  it('reports an outage, but not a missing playoff run', async () => {
    await expect(searchGames('knicks celtics', TODAY, () => Promise.reject(new Error('down')))).rejects.toThrow('down');
    const half: LoadSeason = (request) => (request.type === 3 ? Promise.reject(new Error('down')) : load(request));
    expect(await searchGames('knicks celtics', TODAY, half)).toHaveLength(2);
  });

  it('uses the season labels ESPN uses', () => {
    expect(seasonsFor('basketball/nba', 'nba', '2025-05-01', '2026-12-28')).toEqual([2027, 2026, 2025]);
    expect(seasonsFor('football/nfl', 'nfl', '2025-02-09', '2025-02-09')).toEqual([2024]);
    expect(seasonsFor('baseball/mlb', 'mlb', '2024-10-30', '2024-10-30')).toEqual([2024]);
  });

  it('reads an evening game as the day it was played', () => {
    const event = {
      id: '9',
      date: '2025-05-13T00:00Z',
      competitions: [{ competitors: [
        { homeAway: 'home', team: { id: '18' }, score: { displayValue: '121' } },
        { homeAway: 'away', team: { id: '2' }, score: { displayValue: '113' } },
      ] }],
    };
    expect(toGame(event, 'nba')).toMatchObject({ date: '2025-05-12', home: 'Knicks', away: 'Celtics', score: '121–113' });
  });
});

describe('concert nights', () => {
  // The shape of Wikipedia's tour tables: cells that span rows, footnotes, region headings.
  const page = new DOMParser().parseFromString(
    `<table><caption>List of 2025 concerts</caption>
      <tr><th>Date (2025)</th><th>City</th><th>Country</th><th>Venue</th><th>Attendance</th></tr>
      <tr><th colspan="5">North America</th></tr>
      <tr><th>April 19</th><td>Minneapolis</td><td rowspan="3">United States</td><td>U.S. Bank Stadium<sup>[a]</sup></td><td>47,354</td></tr>
      <tr><th>May 8</th><td rowspan="2">East Rutherford</td><td rowspan="2">MetLife Stadium</td><td rowspan="2">100,000</td></tr>
      <tr><th>May 9</th></tr>
      <tr><th>July 8</th><td>Cologne</td><td>Germany</td><td>RheinEnergieStadion</td><td>—</td></tr>
    </table>
    <table><caption>Cancelled shows</caption><tr><th>Date</th><th>City</th><th>Country</th><th>Venue</th></tr>
      <tr><td>May 1, 2025</td><td>Nowhere</td><td>X</td><td>Y</td></tr></table>`,
    'text/html',
  );
  const tour = toTour({ id: 7, key: 'Grand_National_Tour', title: 'Grand National Tour', description: '2025 concert tour by Kendrick Lamar and SZA' })!;
  const nights = (rest: string[], text: string) =>
    mergeSuggestions(matchShows([{ tour, shows: parseShows(page) }], rest, parseQuery(text, TODAY), 'Kendrick Lamar', TODAY));

  it('reads every show, and none that were cancelled', () => {
    expect(parseShows(page)).toEqual([
      { date: '2025-04-19', city: 'Minneapolis', country: 'United States', venue: 'U.S. Bank Stadium' },
      { date: '2025-05-08', city: 'East Rutherford', country: 'United States', venue: 'MetLife Stadium' },
      { date: '2025-05-09', city: 'East Rutherford', country: 'United States', venue: 'MetLife Stadium' },
      { date: '2025-07-08', city: 'Cologne', country: 'Germany', venue: 'RheinEnergieStadion' },
    ]);
  });

  it('finds the night by city, and asks when there were two', () => {
    expect(autocorrection(nights(['minneapolis'], 'kendrick in minneapolis'))).toMatchObject({
      title: 'Kendrick Lamar, Grand National Tour',
      date: '2025-04-19',
      location: 'U.S. Bank Stadium, Minneapolis',
    });
    expect(nights(['metlife'], 'kendrick at metlife')).toHaveLength(2);
    expect(autocorrection(nights(['metlife'], 'kendrick at metlife may 9 2025'))).toMatchObject({ date: '2025-05-09' });
    expect(autocorrection(nights(['metlife'], 'kendrick at metlife may 9'))).toMatchObject({ date: '2025-05-09' });
    expect(nights(['metlife'], 'kendrick at metlife may 9 2024')).toEqual([]);
  });

  it('reads the years of a tour', () => {
    expect(tour).toMatchObject({ artist: 'Kendrick Lamar and SZA', years: [2025, 2025] });
    expect(toTour({ id: 1, key: 'x', title: 'X', description: '2023–24 concert tour by Karol G' })?.years).toEqual([2023, 2024]);
    expect(toTour({ id: 1, key: 'x', title: 'X', description: '2021 video game' })).toBeNull();
  });
});

describe('log links', () => {
  it('survive the trip through the address bar', () => {
    const suggestion: Suggestion = {
      key: 'game:nba:1', title: 'Knicks & Celtics?', detail: 'Apr 9', category: 'SPORTS', date: '2026-04-09', location: 'MSG', source: 'games', score: 1,
    };
    const params = Object.fromEntries(new URL(logHref(suggestion), 'http://x').searchParams);
    expect(suggestionFromParams(params)).toEqual({ ...suggestion, source: 'yours' });
  });

  it('ignore links that make no sense', () => {
    expect(suggestionFromParams({ title: 'X', kind: 'NOPE' })).toBeNull();
    expect(suggestionFromParams({ title: 'X', kind: 'FOOD', date: 'soon' })?.date).toBeUndefined();
  });
});
