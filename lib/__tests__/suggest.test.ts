import { describe, expect, it } from 'vitest';
import { searchHistory } from '@/lib/suggest/history';
import { placeToExperience } from '@/lib/suggest/places';
import { autocorrection, mergeSuggestions } from '@/lib/suggest/rank';
import { guessCategory, scoreText, wordMatch } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { pageToExperience, scorePages } from '@/lib/suggest/wikipedia';
import { searchWorldCup } from '@/lib/suggest/world-cup';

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
  const page = (title: string, description: string) => pageToExperience({ id: 1, title, description });

  it.each([
    ['The Eras Tour', '2023–2024 concert tour by Taylor Swift', 'The Eras Tour', 'MUSIC'],
    ['Kendrick Lamar', 'American rapper and songwriter (born 1987)', 'Kendrick Lamar live', 'MUSIC'],
    ['Coachella 2025', 'Music festival in California, U.S.', 'Coachella 2025', 'MUSIC'],
    ['Hamilton (musical)', '2015 biographical musical by Lin-Manuel Miranda', 'Hamilton', 'STAGE'],
    ['Angels Landing', 'Rock formation in Zion National Park, Utah, United States', 'Angels Landing', 'OUTDOORS'],
    ['New York Knicks', 'National Basketball Association team in New York City', 'New York Knicks game', 'SPORTS'],
    ['Louvre', 'Art museum in Paris, France', 'Louvre', 'PLACES'],
  ])('%s', (title, description, expectedTitle, category) => {
    expect(page(title, description)).toMatchObject({ title: expectedTitle, category });
  });

  it.each([
    ['The Eras Tour Book', '2024 photobook by Taylor Swift'],
    ['Kendrick Lamar albums discography', ''],
    ['Eras', 'Topics referred to by the same term'],
    ['Hamilton (album)', 'Album of the stage musical Hamilton'],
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
    expect(knicks.score).toBeGreaterThan(0.9);
  });

  it('does not offer the wrong year', () => {
    const pages = [{ id: 1, title: 'Coachella 2024', description: 'Music festival in California, U.S.' }];
    expect(mergeSuggestions(scorePages('coachella 2025', pages))).toEqual([]);
  });
});

describe('placeToExperience', () => {
  const place = { osm_type: 'N', osm_id: 1, city: 'New York', state: 'NY', country: 'United States' };

  it('keeps restaurants and drops roads', () => {
    expect(placeToExperience({ ...place, name: "Joe's Pizza", osm_key: 'amenity', osm_value: 'fast_food' })).toMatchObject({
      title: "Joe's Pizza",
      category: 'FOOD',
      location: 'New York, NY',
    });
    expect(placeToExperience({ ...place, name: 'MetLife Stadium Drive', osm_key: 'highway', osm_value: 'service' })).toBeNull();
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

  it('recognises something you logged before', () => {
    const past = [{ title: "Sunday run club at Dan's", category: 'SPORTS' as const, catalogKey: null, location: null }];
    expect(searchHistory('run club', past)[0]).toMatchObject({ title: past[0].title, source: 'yours' });
  });
});
