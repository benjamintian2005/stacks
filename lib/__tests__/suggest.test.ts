import { describe, expect, it } from 'vitest';
import { searchHistory } from '@/lib/suggest/history';
import { placeToExperience } from '@/lib/suggest/places';
import { autocorrection, favourNearby, mergeSuggestions } from '@/lib/suggest/rank';
import { guessCategory, scoreText, wordMatch } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { parseQuery } from '@/lib/suggest/query';
import { pageToExperience, scorePages as scoreFor, searchTerms, type WikiPage } from '@/lib/suggest/wikipedia';
import { searchWorldCup } from '@/lib/suggest/world-cup';

const TODAY = '2026-12-28';
const scorePages = (text: string, pages: Omit<WikiPage, 'key'>[]) =>
  scoreFor(parseQuery(text, TODAY), pages.map((page) => ({ ...page, key: page.title })));
const corrected = (query: string) => autocorrection(mergeSuggestions(searchWorldCup(query)))?.title ?? null;

describe('World Cup matches', () => {
  it.each([
    'I went to the 2026 World Cup Brazil-Morocco',
    'Brazil-Morocco World Cup game',
    'brazil morocco',
    'morocco v brazil',
    'brasil vs morroco world cup',
  ])('turns "%s" into the match', (query) => {
    expect(corrected(query)).toBe('Brazil vs Morocco, 2026 World Cup');
  });

  it('fills in when and where', () => {
    expect(searchWorldCup('brazil morocco')[0]).toMatchObject({
      date: '2026-06-13',
      location: 'New York/New Jersey (East Rutherford)',
      category: 'SPORTS',
    });
  });

  it('respects the year and the round', () => {
    expect(corrected('1998 world cup brazil morocco')).toBe('Brazil vs Morocco, 1998 World Cup');
    expect(corrected('argentina france 2022')).toBe('Argentina vs France, 2022 World Cup');
    expect(corrected('spain argentina world cup final')).toBe('Spain vs Argentina, 2026 World Cup');
    expect(searchWorldCup('brazil morocco 2014')).toEqual([]);
  });

  it('offers a choice instead of guessing when one team played several matches', () => {
    expect(corrected('usa world cup game')).toBeNull();
    expect(searchWorldCup('usa world cup game').length).toBeGreaterThan(1);
  });

  it('asks which match when only the World Cup was mentioned', () => {
    const suggestions = mergeSuggestions(searchWorldCup('I went to the World Cup game'));
    expect(suggestions).toMatchObject([{ title: '2026 World Cup match', vague: true }]);
    expect(autocorrection(suggestions)).toBeNull();
  });

  it('stays out of the way of a trip to the same country', () => {
    expect(searchWorldCup('trip to morocco')).toEqual([]);
    expect(searchWorldCup('mexico city')).toEqual([]);
  });
});

describe('pageToExperience', () => {
  const page = (title: string, description: string) => pageToExperience({ id: 1, key: title, title, description });

  it.each([
    ['The Eras Tour', '2023–2024 concert tour by Taylor Swift', 'The Eras Tour', 'MUSIC'],
    ['Kendrick Lamar', 'American rapper and songwriter (born 1987)', 'Kendrick Lamar live', 'MUSIC'],
    ['Coachella 2025', 'Music festival in California, U.S.', 'Coachella 2025', 'MUSIC'],
    ['Hamilton (musical)', '2015 biographical musical by Lin-Manuel Miranda', 'Hamilton', 'STAGE'],
    ['Angels Landing', 'Rock formation in Zion National Park, Utah, United States', 'Angels Landing', 'OUTDOORS'],
    ['New York Knicks', 'National Basketball Association team in New York City', 'New York Knicks game', 'SPORTS'],
    ['Louvre', 'Art museum in Paris, France', 'Louvre', 'PLACES'],
    ['It Takes Two (video game)', '2021 video game', 'It Takes Two', 'GAMES'],
    ['Project Hail Mary', '2021 novel by Andy Weir', 'Project Hail Mary', 'BOOKS'],
    ['The Bear (TV series)', 'American television series', 'The Bear', 'STAGE'],
    ['Squid Game', 'South Korean television series (2021–2025)', 'Squid Game', 'STAGE'],
    ['Met Gala', 'Annual fundraising gala held in New York City', 'Met Gala', 'OTHER'],
    ['Blonde (Frank Ocean album)', '2016 studio album by Frank Ocean', 'Blonde', 'MUSIC'],
    ['Starship Troopers (film)', '1997 film by Paul Verhoeven', 'Starship Troopers', 'STAGE'],
  ])('%s', (title, description, expectedTitle, category) => {
    expect(page(title, description)).toMatchObject({ title: expectedTitle, category });
  });

  it.each([
    ['Bear McCreary', 'American film and television composer'],
    ['It takes two to tango', 'Idiom'],
    ['Kendrick Lamar albums discography', ''],
    ['Eras', 'Topics referred to by the same term'],
    ['Eratosthenes', 'Greek librarian, mathematician, geographer, and poet'],
    ['2026 FIFA World Cup squads', 'List of squads'],
    ['2025–26 New York Knicks season', 'Season of National Basketball Association team the New York Knicks'],
    ['Heat–Knicks rivalry', 'National Basketball Association rivalry'],
  ])('leaves out %s', (title, description) => {
    expect(page(title, description)).toBeNull();
  });
});

describe('scorePages', () => {
  const eras = [
    { id: 1, title: 'The Eras Tour Book', description: '2024 photobook by Taylor Swift' },
    { id: 2, title: 'The Eras Tour', description: '2023–2024 concert tour by Taylor Swift' },
    { id: 3, title: 'Taylor Swift: The Eras Tour', description: '2023 and 2025 concert films' },
  ];

  it('corrects a misspelled tour', () => {
    expect(autocorrection(mergeSuggestions(scorePages('eras tuor', eras)))).toMatchObject({ title: 'The Eras Tour', category: 'MUSIC' });
  });

  it('puts the show ahead of the city, and asks when a film shares its name', () => {
    const merged = mergeSuggestions(
      scorePages('hamilton broadway', [
        { id: 1, title: 'Hamilton, Ontario', description: 'City in Ontario, Canada' },
        { id: 2, title: 'Hamilton (musical)', description: '2015 biographical musical by Lin-Manuel Miranda' },
        { id: 3, title: 'Hamilton (2020 film)', description: '2020 American film of the Broadway musical' },
      ]),
    );
    expect(merged.slice(0, 2).map((s) => s.category)).toEqual(['STAGE', 'STAGE']);
    expect(autocorrection(merged)).toBeNull();
  });

  it('understands nicknames for teams', () => {
    const [knicks] = scorePages('knicks game', [
      { id: 1, title: 'New York Knicks', description: 'National Basketball Association team in New York City' },
    ]);
    expect(knicks.title).toBe('New York Knicks game');
    expect(knicks.score).toBeGreaterThan(0.8);
    // It never says which game, so it is only ever offered.
    expect(autocorrection([knicks])).toBeNull();
  });

  it('does not offer the wrong year', () => {
    const pages = [{ id: 1, title: 'Coachella 2024', description: 'Music festival in California, U.S.' }];
    expect(mergeSuggestions(scorePages('coachella 2025', pages))).toEqual([]);
  });
});

describe('names made of small words', () => {
  const pages = [
    { id: 1, title: 'It Takes Two (video game)', description: '2021 video game' },
    { id: 2, title: 'It Takes Two (1995 film)', description: '1995 comedy film directed by Andy Tennant' },
    { id: 3, title: 'Takes Two to Tango (song)', description: 'Song performed by Louis Armstrong' },
  ];

  it('searches for the whole name, not just its long words', () => {
    expect(searchTerms(parseQuery('it takes two', TODAY))[0]).toBe('it takes two');
    expect(searchTerms(parseQuery('I went to the eras tour last night', TODAY))[0]).toBe('eras tour');
  });

  it('finds It Takes Two, and lets "played" settle which one', () => {
    const merged = mergeSuggestions(scorePages('it takes two', pages));
    expect(merged.slice(0, 2).map((s) => s.category)).toEqual(['GAMES', 'STAGE']);
    expect(autocorrection(merged)).toBeNull();
    expect(autocorrection(mergeSuggestions(scorePages('played it takes two', pages)))).toMatchObject({ category: 'GAMES' });
  });
});

describe('an artist and a place without "at"', () => {
  it('offers the artist above a song of the same name, without assuming it', () => {
    expect(searchTerms(parseQuery('billie eilish msg', TODAY))).toContain('billie eilish');
    const found = mergeSuggestions(
      scorePages('billie eilish msg', [
        { id: 1, title: 'Billie Eilish (song)', description: '2022 single by Armani White' },
        { id: 2, title: 'Billie Eilish', description: 'American singer-songwriter (born 2001)' },
      ]),
    );
    expect(found[0].title).toBe('Billie Eilish live');
    expect(autocorrection(found)).toBeNull();
  });
});

describe('placeToExperience', () => {
  const place = { osmType: 'N', osmId: 1, city: 'New York', state: 'NY', country: 'United States' };

  it('keeps restaurants and drops roads', () => {
    expect(placeToExperience({ ...place, name: "Joe's Pizza", kind: 'amenity', value: 'fast_food' })).toMatchObject({
      title: "Joe's Pizza",
      category: 'FOOD',
      location: 'New York, NY',
    });
    expect(placeToExperience({ ...place, name: 'MetLife Stadium Drive', kind: 'highway', value: 'service' })).toBeNull();
  });
});

describe('matching text', () => {
  it('forgives typos in words but not in numbers', () => {
    expect(wordMatch('tuor', 'tour')).toBeGreaterThan(0.7);
    expect(wordMatch('kendrik', 'kendrick')).toBeGreaterThan(0.7);
    expect(wordMatch('2025', '2026')).toBe(0);
    expect(wordMatch('cat', 'car')).toBe(0);
  });

  it('prefers the thing itself over something with extra words', () => {
    expect(scoreText('eras tour', 'The Eras Tour')).toBeGreaterThan(scoreText('eras tour', 'The Eras Tour Book'));
  });

  it('guesses a category from your own words', () => {
    expect(guessCategory('Ate at the taco place by my house')).toBe('FOOD');
    expect(guessCategory("Dan's birthday")).toBe('OTHER');
  });
});

describe('merging', () => {
  const base: Suggestion = { key: 'a', title: 'A', detail: '', category: 'OTHER', source: 'wikipedia', score: 0.9 };

  it('drops weak matches and duplicates', () => {
    const merged = mergeSuggestions([
      base,
      { ...base, score: 0.8 },
      { ...base, key: 'b', source: 'places', score: 0.85 },
      { ...base, key: 'c', title: 'C', score: 0.2 },
    ]);
    expect(merged).toEqual([base]);
  });

  it('only autocorrects when one match is clearly ahead', () => {
    const rival = { ...base, key: 'b', title: 'B', score: 0.89 };
    expect(autocorrection([base])).toBe(base);
    expect(autocorrection([base, rival])).toBeNull();
    expect(autocorrection([{ ...base, score: 0.7 }])).toBeNull();
    // Two delis with similar names: ask.
    expect(autocorrection([{ ...base, source: 'places', score: 0.97 }, { ...rival, score: 0.86 }])).toBeNull();
  });

  it('keeps two games between the same teams apart', () => {
    const game = { ...base, title: 'Knicks vs Celtics', source: 'games' as const };
    expect(mergeSuggestions([{ ...game, key: 'g1', date: '2026-04-09' }, { ...game, key: 'g2', date: '2026-10-23' }])).toHaveLength(2);
  });

  it("doesn't suggest a one-off event you already logged", () => {
    const past = { verb: null, category: 'SPORTS' as const, location: null };
    expect(searchHistory('knicks celtics', [{ ...past, title: 'Knicks vs Celtics', catalogKey: 'game:nba:1' }])).toEqual([]);
    expect(searchHistory('metlife', [{ ...past, title: 'MetLife Stadium', catalogKey: 'osm:W1' }])).toHaveLength(1);
  });

  it('recognises something you logged before', () => {
    const past = [{ title: "Sunday run club at Dan's", category: 'SPORTS' as const, verb: null, catalogKey: null, location: null }];
    expect(searchHistory('run club', past)[0]).toMatchObject({ title: past[0].title, source: 'yours' });
  });
});

describe('namesakes', () => {
  const peaks = scorePages('hiking mission peak', [
    { id: 1, title: 'Mission Peak (Washington)', description: 'Mountain in the U.S. state of Washington' },
    { id: 2, title: 'Mission Peak', description: 'Public park in California, United States' },
  ]);

  it('are both kept, and never guessed between', () => {
    const found = mergeSuggestions(peaks);
    expect(found).toHaveLength(2);
    expect(autocorrection(found)).toBeNull();
  });

  it('are settled by where you live', () => {
    expect(autocorrection(mergeSuggestions(favourNearby(peaks, 'Fremont, California')))?.key).toBe('wikipedia:2');
    expect(autocorrection(mergeSuggestions(favourNearby(peaks, 'Seattle, Washington')))?.key).toBe('wikipedia:1');
  });

  it('are settled by what people here logged before', () => {
    const others: Suggestion = { ...peaks[1], source: 'others', score: 1.05 };
    expect(autocorrection(mergeSuggestions([...peaks, others]))?.key).toBe('wikipedia:2');
  });
});
