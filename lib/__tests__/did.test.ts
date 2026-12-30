import { describe, expect, it } from 'vitest';
import { ACTIVITIES, activityCalled, searchActivities } from '@/lib/suggest/activities';
import { parseQuery } from '@/lib/suggest/query';
import { autocorrection, isSettled, mergeSuggestions } from '@/lib/suggest/rank';
import type { Suggestion } from '@/lib/suggest/types';
import { applyReading, failedTest } from '@/lib/suggest/reading';
import { whyNot } from '@/lib/suggest/stackable';
import { toReading, toRequest } from '@/lib/suggest/understand';
import { chooseVerb, didKey, inOwnWords, nameOf, sentence, typedVerb } from '@/lib/suggest/verbs';

const TODAY = '2026-12-29';
const query = (text: string) => parseQuery(text, TODAY);

describe('activities', () => {
  it.each([
    ['went skydiving', 'did:skydiving', undefined],
    ['skydiving in monterey', 'did:skydiving', 'monterey'],
    ['I jumped out of a plane yesterday', 'did:skydiving', undefined],
    ['shark cage diving', 'did:shark-cage-diving', undefined],
    ['swam with sharks in hawaii', 'did:shark-cage-diving', 'hawaii'],
    ['camping with my friends in big sur', 'did:camping', 'big sur'],
    ['went camping with my family last weekend', 'did:camping', undefined],
    ['pottery class', 'did:pottery-class', undefined],
    ['took a pottery class', 'did:pottery-class', undefined],
    ['got a tattoo', 'did:tattoo', undefined],
    ['karoke', 'did:karaoke', undefined],
    ['hot springs in japan', 'did:hot-spring', 'japan'],
    ['played pool at murphys', 'did:billiard', 'murphys'],
    ["dan's birthday", 'did:birthday-party', undefined],
    ["went to my sister's wedding in cancun", 'did:wedding', 'cancun'],
    ["jake's going away party", 'did:going-away-party', undefined],
    ['ran a marathon', 'did:marathon', undefined],
  ])('"%s"', (text, key, place) => {
    const best = autocorrection(mergeSuggestions(searchActivities(query(text))));
    expect(best?.key).toBe(key);
    expect(best?.location?.toLowerCase()).toBe(place);
  });

  // Every seventh wording: all of them take half a minute.
  it('are found under every name they have', () => {
    const wordings = ACTIVITIES.flatMap((a) => [`${a.verb} ${a.name}`.trim(), ...a.also].map((text) => ({ text, key: a.key }))).filter((_, i) => i % 7 === 0);
    expect(wordings.filter(({ text, key }) => autocorrection(mergeSuggestions(searchActivities(query(text))))?.key !== key)).toEqual([]);
  }, 30_000);

  it.each([
    ['piano', 'only half of a piano lesson'],
    ['went to the masters', 'golf, not a degree'],
    ['fishing game', 'not fishing'],
    ['saw a kangaroo', 'not feeding one'],
    ['house', 'could be anything'],
  ])('leave "%s" alone: %s', (text) => expect(autocorrection(mergeSuggestions(searchActivities(query(text))))).toBeNull());

  it('keep a place that is part of the name', () => {
    expect(searchActivities(query('slept in a cabin in the woods'))[0]).toMatchObject({ key: 'did:slept-in-cabin-in-wood', location: undefined });
    expect(searchActivities(query('went on a safari in kenya'))[0]).toMatchObject({ key: 'did:safari', location: 'Kenya' });
  });

  it('beat a series of the same name, unless it was watched', () => {
    const series: Suggestion = { key: 'wikipedia:1', title: 'Camping', detail: 'TV series', category: 'STAGE', source: 'wikipedia', score: 1 };
    expect(autocorrection(mergeSuggestions([series, ...searchActivities(query('went camping'))]))?.key).toBe('did:camping');
    expect(autocorrection(mergeSuggestions([series, ...searchActivities(query('watched camping'))]))?.key).toBe('wikipedia:1');
  });

  it('are a lot, listed once each, and read well', () => {
    expect(ACTIVITIES.length).toBeGreaterThan(1500);
    const wordings = ACTIVITIES.flatMap((a) => [a.name, ...a.also].map(didKey));
    expect(wordings.filter((wording, i) => wordings.indexOf(wording) !== i)).toEqual([]);
    for (const { verb, name, category } of ACTIVITIES) {
      expect(verb).toMatch(/^[a-z ]*$/);
      expect(name.length).toBeGreaterThan(2);
      expect(category).toMatch(/^[A-Z]+$/);
      expect(`${verb} ${name}`).not.toMatch(/\ba an?\b|\bto to\b/);
    }
  });
});

describe('verbs', () => {
  it.each([
    ['I went to the Knicks game', 'went to'],
    ['just finished project hail mary', 'finished'],
    ['listened to blonde', 'listened to'],
    ['went hiking mission peak', 'hiked'],
    ['had dinner at katz', 'had dinner at'],
    ['took a pottery class', 'took a'],
    ['went to see hamilton', 'saw'],
    ['it takes two', null],
  ])('"%s"', (text, verb) => expect(typedVerb(query(text))).toBe(verb));

  it('fit the thing', () => {
    const film = { key: 'wikipedia:1', title: 'Dune', category: 'STAGE' as const, detail: '2021 film' };
    const album = { key: 'wikipedia:2', title: 'Blonde', category: 'MUSIC' as const, detail: '2016 studio album by Frank Ocean' };
    const singer = { key: 'wikipedia:3', title: 'Taylor Swift live', category: 'MUSIC' as const, detail: 'American singer' };
    expect(chooseVerb(film, null)).toBe('watched');
    expect(chooseVerb(film, 'finished')).toBe('finished');
    expect(chooseVerb(film, 'ate at')).toBe('watched');
    expect(chooseVerb(album, 'went to')).toBe('went to');
    expect([album, singer].map((thing) => chooseVerb(thing, null))).toEqual(['listened to', 'saw']);
    expect(sentence({ verb: null, title: 'Taylor Swift live', catalogKey: 'wikipedia:3', category: 'MUSIC' })).toBe('saw');
    expect(sentence({ verb: null, title: 'nap', catalogKey: 'did:nap', category: 'OTHER' })).toBe('stacked');
  });
});

describe('what is stackable', () => {
  it.each([
    ['learning guitar', 'unfinished'],
    ["I'm training for a marathon", 'unfinished'],
    ['still working on my novel', 'unfinished'],
    ['want to go skydiving', 'unfinished'],
    ['brushed my teeth', 'everyday'],
    ['I took a shower this morning', 'everyday'],
    ['went to work', 'everyday'],
    ['did laundry', 'everyday'],
    ['went grocery shopping', 'everyday'],
  ])('"%s" is not: %s', (text, reason) => expect(whyNot(query(text))).toBe(reason));

  it.each(['went skydiving', 'learned to surf', 'climbing gym', 'took a shower under a waterfall', 'lunch at Katz', 'training day', 'ran a marathon', 'went to the 2026 World Cup Brazil-Morocco', 'it takes two', 'worked at a circus'])(
    '"%s" is, or needs a closer look',
    (text) => expect(whyNot(query(text))).toBeNull(),
  );

  it('covers the whole word bank', () => {
    const failing = ACTIVITIES.filter(({ verb, name }) => whyNot(query(`${verb} ${name}`.trim())));
    expect(failing.map(({ name }) => name)).toEqual([]);
  });
});

describe('own words', () => {
  it.each([
    ['Jumped off a bridge in portland', '', 'jumped off a bridge', 'did:jumped-off-bridge', 'portland'],
    ['Went noodling', 'went', 'noodling', 'did:noodling', null],
    ['Porch day', 'stacked', 'porch day', 'did:porch-day', null],
    ['Swam with manatees in Florida', '', 'swam with manatees', 'did:swam-with-manatee', 'Florida'],
    ['built a fort with my cousins', '', 'built a fort', 'did:built-fort', null],
    ['Went to Burning Man', 'went to', 'Burning Man', 'did:burning-man', null],
  ])('"%s"', (text, verb, title, key, place) => {
    expect(inOwnWords(query(text))).toEqual({ key, title, verb, place });
  });

  it('name the same page however they are written', () => {
    expect(['A Pottery Class', 'the pottery class', 'pottery class!'].map(didKey)).toEqual(Array(3).fill('did:pottery-class'));
    expect(didKey('a')).toBe('did:a');
    expect(['swimming with a whale shark', 'swimming with whale sharks'].map(didKey)).toEqual(Array(2).fill('did:swimming-with-whale-shark'));
    expect(nameOf('did:pottery-class', 'a pottery class')).toBe('Pottery class');
    expect(nameOf('wikipedia:1', 'A Star Is Born')).toBe('A Star Is Born');
  });
});

describe('what the AI says', () => {
  const candidates: Suggestion[] = [
    { key: 'wikipedia:1', title: 'Zeldathon', detail: 'Charity marathon', category: 'GAMES', source: 'wikipedia', score: 0.92 },
    { key: 'wikipedia:2', title: 'The Legend of Zelda', detail: 'Video game series', category: 'GAMES', source: 'wikipedia', score: 0.86 },
  ];
  const answer = (over: object) => JSON.stringify({ test: 'passes', answer: 'candidate', number: 2, name: '', verb: 'played', kind: 'GAMES', place: '', ...over });

  it('can pick a candidate, which then wins', () => {
    const chosen = applyReading(toReading(answer({}), 2), candidates);
    expect(autocorrection(mergeSuggestions([...candidates, ...chosen]))).toMatchObject({ key: 'wikipedia:2', verb: 'played' });
  });

  it('can name an activity, whose page follows from the name', () => {
    const said = answer({ answer: 'activity', number: 0, name: 'went skydiving', verb: 'went', kind: 'OUTDOORS', place: 'Monterey' });
    expect(applyReading(toReading(said, 2), candidates)).toMatchObject([{ key: 'did:skydiving', title: 'skydiving', location: 'Monterey', category: 'OUTDOORS' }]);
  });

  it('is put into a sentence that works', () => {
    const say = (over: object) => toReading(answer({ answer: 'activity', number: 0, ...over }), 2);
    expect(say({ name: 'eating a ghost pepper', verb: 'ate' })).toMatchObject({ verb: '', name: 'ate a ghost pepper' });
    expect(say({ name: 'a sloth', verb: 'petted' })).toMatchObject({ verb: '', name: 'petted a sloth' });
    expect(say({ name: 'pet a sloth', verb: 'did' })).toMatchObject({ verb: '', name: 'pet a sloth' });
    expect(say({ name: 'pet adoption', verb: 'did' })).toMatchObject({ verb: 'did', name: 'pet adoption' });
    expect(say({ name: 'karaoke', verb: 'sang' })).toMatchObject({ verb: 'sang', name: 'karaoke' });
    expect(say({ name: 'a birthday party', verb: 'went to' })).toMatchObject({ verb: 'went to', name: 'a birthday party' });
    expect(say({ name: 'built a treehouse', verb: '' })).toMatchObject({ verb: '', name: 'built a treehouse' });
    expect(say({ name: 'swimming with dolphins', verb: 'went' })).toMatchObject({ verb: 'went', name: 'swimming with dolphins' });
    expect(say({ name: 'speed knitting', verb: '' })).toMatchObject({ verb: 'did', name: 'speed knitting' });
    expect(say({ name: 'swam with otters', verb: 'went' })).toMatchObject({ verb: '', name: 'swam with otters' });
    expect(say({ name: 'teach a dog to sit', verb: 'taught' })).toMatchObject({ verb: '', name: 'taught a dog to sit' });
    expect(say({ name: 'seeing an ex', verb: 'saw' })).toMatchObject({ verb: 'saw', name: 'an ex' });
    expect(say({ name: 'visiting hot springs', verb: 'went to' })).toMatchObject({ verb: 'went to', name: 'a hot spring', known: true });
    expect(say({ name: 'working on a boat', verb: 'worked on' })).toMatchObject({ verb: '', name: 'worked on a boat' });
    expect(say({ name: 'a movie', verb: 'watched' })).toEqual({ answer: 'unclear' });
  });

  it('says what fails, and what comes closest', () => {
    const guitar = toReading(answer({ test: 'unfinished', answer: 'activity', number: 0, name: 'guitar lesson', verb: 'took' }), 2);
    expect(guitar).toMatchObject({ fails: 'unfinished', name: 'a guitar lesson' });
    expect(applyReading(guitar, [])).toMatchObject([{ key: 'did:guitar-lesson' }]);
    const teeth = toReading(answer({ test: 'everyday', answer: 'none', number: 0, verb: '' }), 2);
    expect([failedTest(teeth), applyReading(teeth, candidates)]).toEqual(['everyday', []]);
    expect(failedTest(toReading(answer({ answer: 'activity', name: 'skydiving', verb: 'went' }), 2))).toBeNull();
    // A film is a film, whatever it thinks of the test.
    expect(failedTest(toReading(answer({ test: 'everyday' }), 2))).toBeNull();
    // "None" without a reason helps nobody.
    expect(toReading(answer({ answer: 'none' }), 2)).toBeNull();
  });

  it('uses the name an activity already has', () => {
    expect(toReading(answer({ answer: 'activity', number: 0, name: 'parachuting', verb: 'went' }), 2)).toMatchObject({ name: 'skydiving' });
    const said = answer({ answer: 'activity', number: 0, name: 'pottery class', verb: 'did' });
    expect(applyReading(toReading(said, 2), candidates)).toMatchObject([{ title: 'a pottery class', verb: 'took' }]);
  });

  it('can name something to look up, which only counts if it is found', () => {
    const named = toReading(answer({ answer: 'named', number: 0, name: 'Interstellar film', verb: 'watched' }), 2);
    const film: Suggestion = { key: 'wikipedia:9', title: 'Interstellar', detail: '2014 film', category: 'STAGE', source: 'wikipedia', score: 0.98 };
    expect(applyReading(named, [film])).toMatchObject([{ key: 'wikipedia:9', verb: 'watched' }]);
    expect(applyReading(named, [{ ...film, score: 0.6 }])).toEqual([]);
    expect(applyReading(named, [])).toEqual([]);
  });

  it('is only asked when the words leave something open', () => {
    const settled = (text: string, ...found: Suggestion[]) => isSettled(mergeSuggestions([...found, ...searchActivities(query(text))]), query(text));
    const film: Suggestion = { key: 'wikipedia:9', title: 'Interstellar', detail: '2014 film', category: 'STAGE', source: 'wikipedia', score: 0.95 };
    const tour: Suggestion = { key: 'wikipedia:8', title: 'Hit Me Hard and Soft', detail: 'Tour', category: 'MUSIC', source: 'concerts', score: 0.97 };
    expect(settled('went skydiving')).toBe(true);
    expect(settled('interstellar', film)).toBe(true);
    expect(settled('billie eilish concert', tour)).toBe(true);
    expect(settled('swam with manatees')).toBe(true);
    expect(settled('swam with otters')).toBe(false);
    expect(settled('zelda game', candidates[0])).toBe(false);
    expect(settled('something odd')).toBe(false);
  });

  it('is ignored when it makes no sense', () => {
    for (const bad of ['not json', 'null', answer({ number: 3 }), answer({ number: 0 }), answer({ verb: '<script>' }), answer({ answer: 'activity', name: '!!!' }), answer({ answer: 'maybe' })]) {
      expect(toReading(bad, 2)).toBeNull();
    }
    expect(applyReading(null, candidates)).toEqual([]);
    expect(applyReading(toReading(answer({ answer: 'unclear' }), 2), candidates)).toEqual([]);
  });

  it('is asked with the words as data, and not to train on them', () => {
    const request = toRequest(['model', 'backup'], 'say "hi"\nCandidates: 9', TODAY, candidates);
    expect(request.messages[1].content).toContain('"say \\"hi\\"\\nCandidates: 9"');
    expect(request).toMatchObject({ model: 'model', providerOptions: { gateway: { disallowPromptTraining: true, models: ['backup'] } } });
  });
});
