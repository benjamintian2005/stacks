import { describe, expect, it } from 'vitest';
import { keepInside, START, visibleRect } from '@/lib/crop';
import { mentionedIn, pieces, typingMention } from '@/lib/mentions';
import { isOwnPicture, isUpload } from '@/lib/uploads';
import { toWebsite, websiteLabel } from '@/lib/website';

describe('mentions', () => {
  it('are found once each, whatever the capitals, and not in addresses', () => {
    expect(mentionedIn('with @Sam, @ana_k and @sam! (@joe)')).toEqual(['sam', 'ana_k', 'joe']);
    expect(mentionedIn('mail me@sam.com or see medium.com/@sam, @ab, @@sam')).toEqual([]);
    expect(mentionedIn(`@${'x'.repeat(21)}`)).toEqual([]);
    expect(mentionedIn(null)).toEqual([]);
  });

  it('become links only for people who exist, and nothing gets lost', () => {
    const text = 'Went with @Sam and @nobody.\nPhotos: https://x.com/@sam/1, see?';
    const cut = pieces(text, ['sam']);
    expect(cut.map((piece) => piece.text).join('')).toBe(text);
    expect(cut.filter((piece) => piece.mention || piece.href)).toEqual([
      { text: '@Sam', mention: 'Sam' },
      { text: 'https://x.com/@sam/1', href: 'https://x.com/@sam/1' },
    ]);
    expect(pieces('', [])).toEqual([]);
    // Only web links.
    expect(pieces('javascript:alert(1) data:text/html,x', []).some((piece) => piece.href)).toBe(false);
  });

  it('are noticed while typing, at the cursor', () => {
    expect(typingMention('with @sa', 8)).toBe('sa');
    expect(typingMention('@sa and more', 3)).toBe('sa');
    expect(typingMention('@sa and more', 8)).toBeNull();
    expect(typingMention('me@sa', 5)).toBeNull();
    expect(typingMention('with @', 6)).toBeNull();
  });
});

describe('websites', () => {
  it.each([
    ['example.com', 'https://example.com/', 'example.com'],
    [' https://www.example.com/me ', 'https://www.example.com/me', 'example.com/me'],
    ['example.com:8080/x', 'https://example.com:8080/x', 'example.com:8080/x'],
    ['http://example.com', 'http://example.com/', 'example.com'],
  ])('"%s"', (typed, url, label) => {
    expect(toWebsite(typed)).toBe(url);
    expect(websiteLabel(url)).toBe(label);
  });

  it.each(['', 'hello', 'not a link.com', 'javascript:alert(1)', 'data:text/html,x', 'mailto:me@example.com', 'https://user:pass@example.com', 'ftp://example.com', 'https://'])('not "%s"', (typed) =>
    expect(toWebsite(typed)).toBeNull(),
  );
});

describe('cropping', () => {
  const wide = { width: 4000, height: 2000 };

  it('starts with the middle, as large as fits', () => {
    expect(visibleRect(START, wide, 1)).toEqual({ width: 2000, height: 2000, left: 1000, top: 0 });
    expect(visibleRect(START, { width: 1000, height: 3000 }, 3)).toMatchObject({ width: 1000, left: 0 });
  });

  it('never shows anything outside the photo', () => {
    for (const aspect of [1, 3]) for (const zoom of [0.2, 1, 2.5, 99]) for (const x of [-1, 0, 0.3, 2]) for (const y of [-3, 0.9, 5]) {
      const { left, top, width, height } = visibleRect({ zoom, x, y }, wide, aspect);
      expect(width / height).toBeCloseTo(aspect);
      expect(Math.min(left, top)).toBeGreaterThanOrEqual(-1e-6);
      expect(left + width).toBeLessThanOrEqual(wide.width + 1e-6);
      expect(top + height).toBeLessThanOrEqual(wide.height + 1e-6);
    }
    expect(keepInside({ zoom: 2, x: 0, y: 1 }, wide, 1)).toEqual({ zoom: 2, x: 0.125, y: 0.75 });
  });
});

describe('pictures', () => {
  const blob = (path: string) => `https://abc.public.blob.vercel-storage.com${path}`;

  it('have to be uploaded here', () => {
    expect(isUpload(blob('/photo-x.jpg'))).toBe(true);
    for (const bad of ['https://evil.com/x.jpg', 'http://abc.public.blob.vercel-storage.com/x.jpg', 'https://evil.com/?.public.blob.vercel-storage.com', '/api/upload/local/x.jpg', 'x']) expect(isUpload(bad)).toBe(false);
  });

  it("can't be somebody else's", () => {
    expect(isOwnPicture(blob('/people/user_1/picture-x.jpg'), 'user_1')).toBe(true);
    expect(isOwnPicture(blob('/people/user_12/picture-x.jpg'), 'user_1')).toBe(false);
    expect(isOwnPicture(blob('/photo-x.jpg'), 'user_1')).toBe(false);
    expect(isOwnPicture(blob('/people/user_1/../user_2/x.jpg'), 'user_1')).toBe(false);
  });
});
