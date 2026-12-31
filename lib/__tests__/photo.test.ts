import { describe, expect, it } from 'vitest';
import { isTallPhoto, photoName, stampOf } from '@/lib/photo';
import { didIt } from '@/lib/suggest/verbs';

describe('prints', () => {
  it('know from their name whether they are upright', () => {
    expect([photoName(true), photoName(false)].map(isTallPhoto)).toEqual([true, false]);
    // What Vercel Blob and the local route make of the name.
    expect(isTallPhoto('https://x.public.blob.vercel-storage.com/user/photo-tall-aB3dE.jpg')).toBe(true);
    expect(isTallPhoto('/api/upload/local/3f0c1c1e-1111-4222-8333-444455556666-tall.jpg')).toBe(true);
    expect(isTallPhoto('/api/upload/local/3f0c1c1e-1111-4222-8333-444455556666.jpg')).toBe(false);
    expect(isTallPhoto('https://x.com/very-tall-people/photo.jpg')).toBe(false);
  });

  it('carry the day it happened, whatever the time zone', () => {
    expect(stampOf(new Date('2026-12-28T00:00:00Z'))).toEqual(['12', '28', '26']);
    expect(stampOf(new Date('2005-03-04T00:00:00Z'))).toEqual(['3', '04', '05']);
  });
});

it.each([['went to', 'went'], ['ate at', 'ate there'], ['watched', 'watched it'], ['hiked', 'hiked it']])('says %s as "%s"', (verb, said) => {
  expect(didIt(verb)).toBe(said);
});
