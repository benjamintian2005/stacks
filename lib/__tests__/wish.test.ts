import { describe, expect, it } from 'vitest';
import { searchActivities } from '@/lib/suggest/activities';
import { parseQuery } from '@/lib/suggest/query';
import { autocorrection, mergeSuggestions } from '@/lib/suggest/rank';
import { didKey, inOwnWords } from '@/lib/suggest/verbs';
import { asDone, canStillDo, planName, withoutWanting } from '@/lib/suggest/wish';

describe('wishes', () => {
  it.each([
    ['go skydiving', 'went skydiving'],
    ['I want to go to Coachella', 'went to Coachella'],
    ['wanna see hamilton', 'saw hamilton'],
    ['I’d love to swim with manatees in florida', 'swam with manatees in florida'],
    ['build a treehouse', 'built a treehouse'],
    ['Hike Mission Peak', 'hiked Mission Peak'],
    ['eat at katz', 'ate at katz'],
    // Names stay names.
    ['Eat Pray Love', 'Eat Pray Love'],
    ['To Kill a Mockingbird', 'To Kill a Mockingbird'],
    ['Run Lola Run', 'Run Lola Run'],
    ['Go', 'Go'],
    ['skydiving', 'skydiving'],
    ['the new dune movie', 'the new dune movie'],
  ])('"%s" is "%s" once done', (wish, done) => expect(asDone(wish)).toBe(done));

  it.each([
    ['go skydiving', 'did:skydiving'],
    ['jump out of a plane', 'did:skydiving'],
    ['go on a safari in kenya', 'did:safari'],
    ['take a pottery class', 'did:pottery-class'],
    ['get a tattoo', 'did:tattoo'],
    ['run a marathon', 'did:marathon'],
    ['see the northern lights', 'did:northern-light'],
  ])('"%s" leads to the page of those who did it', (wish, key) => {
    const query = parseQuery(asDone(wish), '2026-12-29');
    expect(autocorrection(mergeSuggestions(searchActivities(query)))?.key).toBe(key);
  });

  it('meet the people who did it, also in own words', () => {
    const page = (text: string) => inOwnWords(parseQuery(text, '2026-12-29')).key;
    expect(page(asDone('I want to build a treehouse'))).toBe(page('Built a treehouse with my uncle'));
  });

  it('read as plans on the list', () => {
    const plan = (title: string) => planName(didKey(title), title);
    expect(['built a treehouse', 'skydiving', 'a pottery class', 'held a koala', 'rewired a lamp'].map(plan)).toEqual(['Build a treehouse', 'Skydiving', 'Pottery class', 'Hold a koala', 'Rewired a lamp']);
    expect(planName('wikipedia:1', 'Built to Spill')).toBe('Built to Spill');
    expect(withoutWanting('I want to see Rome')).toBe('see Rome');
  });

  it('are only for what can still be done', () => {
    expect(['did:skydiving', 'wikipedia:7', 'osm:N1'].every(canStillDo)).toBe(true);
    expect(['game:nba:1', 'worldcup:2026-06-13:brazil-morocco', 'wikipedia:7:2024-08-15'].some(canStillDo)).toBe(false);
  });
});
