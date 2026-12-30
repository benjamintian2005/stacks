'use client';

import { useEffect, useId, useState } from 'react';
import Image from 'next/image';
import { upload } from '@vercel/blob/client';
import { Loader2, X } from 'lucide-react';
import ReactionPicker from '@/components/ReactionPicker';
import SearchMapButton from '@/components/SearchMapButton';
import { suggestionClass, suggestionId, SuggestionText } from '@/components/SuggestionList';
import { useSuggestions } from '@/components/useSuggestions';
import { logExperience } from '@/lib/actions/experiences';
import { CATEGORIES, CATEGORY_COLOR, CATEGORY_LABEL, type Category } from '@/lib/categories';
import { formatDay, today } from '@/lib/dates';
import type { Reaction } from '@/lib/ranking';
import { autocorrection } from '@/lib/suggest/rank';
import { guessCategory } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { parseWhen } from '@/lib/suggest/when';

type PendingPhoto = { key: string; previewUrl: string; uploadedUrl?: string; error?: string };

/** What the title settled on: a known thing, or the user's own words. */
type Choice = { suggestion: Suggestion | null; title: string; corrected: boolean };

async function uploadPhoto(file: File): Promise<string> {
  if (process.env.NEXT_PUBLIC_STACKS_LOCAL !== '1') {
    return (await upload(file.name, file, { access: 'public', handleUploadUrl: '/api/upload' })).url;
  }
  const body = new FormData();
  body.set('file', file);
  const response = await fetch('/api/upload/local', { method: 'POST', body });
  const result = (await response.json()) as { url?: string; error?: string };
  if (!result.url) throw new Error(result.error ?? 'Upload failed');
  return result.url;
}

export default function LogExperienceForm({
  areaName,
  initialText = '',
  initial = null,
}: {
  areaName: string | null;
  initialText?: string;
  initial?: Suggestion | null;
}) {
  const listId = useId();
  const [text, setText] = useState(initial?.title ?? initialText);
  const [choice, setChoice] = useState<Choice | null>(initial && { suggestion: initial, title: initial.title, corrected: false });
  const [highlighted, setHighlighted] = useState(-1);
  /** The user moved on from the title, so a sure match may now be swapped in. */
  const [movedOn, setMovedOn] = useState(false);
  const [category, setCategory] = useState<Category>(initial?.category ?? 'OTHER');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [experiencedAt, setExperiencedAt] = useState(initial?.date ?? '');
  /** Once the date is set by hand, nothing overrides it. */
  const [dateIsMine, setDateIsMine] = useState(false);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { suggestions, current, status, searchMap } = useSuggestions(text, areaName, choice === null);
  const best = current ? autocorrection(suggestions) : null;
  /** Several games or concerts fit, and only the date or place tells them apart. */
  const nights = suggestions.filter((s) => s.date).length;

  // The server doesn't know the user's time zone, so "today" has to be filled in here.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setExperiencedAt((date) => date || today()), []);

  /** "...last night" fills in yesterday. Anything vaguer than one day is left at today. */
  const dayMentioned = () => {
    const when = parseWhen(text, today());
    return when && when.from === when.to ? when.from : today();
  };

  const pick = (suggestion: Suggestion, corrected: boolean) => {
    setChoice({ suggestion, title: suggestion.title, corrected });
    setCategory(suggestion.category);
    if (suggestion.date) setExperiencedAt(suggestion.date);
    else if (!dateIsMine) setExperiencedAt(dayMentioned());
    setLocation(suggestion.location ?? '');
    setHighlighted(-1);
  };

  const keepOwnWords = () => {
    const title = text.trim();
    if (!title) return;
    if (choice?.suggestion) {
      // Undoing a match also undoes what it filled in.
      setLocation('');
    }
    if (!dateIsMine) setExperiencedAt(dayMentioned());
    setChoice({ suggestion: null, title, corrected: false });
    setCategory(guessCategory(title));
    setHighlighted(-1);
  };

  const editTitle = () => {
    setChoice(null);
    setMovedOn(false);
  };

  // Autocorrect, like a phone keyboard: once you move on, a sure match replaces what you typed.
  if (movedOn && choice === null && best && status === 'done') pick(best, true);

  const onTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((i) => (i + step + suggestions.length + 1) % (suggestions.length + 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlighted >= 0 && highlighted < suggestions.length) pick(suggestions[highlighted], false);
      else if (highlighted === suggestions.length) keepOwnWords();
      else setMovedOn(true);
    }
  };

  const handleFiles = (files: FileList | null) => {
    Array.from(files ?? []).forEach((file) => {
      const key = `${file.name}-${Date.now()}-${Math.random()}`;
      setPhotos((prev) => [...prev, { key, previewUrl: URL.createObjectURL(file) }]);
      const finish = (change: Partial<PendingPhoto>) =>
        setPhotos((prev) => prev.map((p) => (p.key === key ? { ...p, ...change } : p)));
      uploadPhoto(file)
        .then((uploadedUrl) => finish({ uploadedUrl }))
        .catch((error: Error) => finish({ error: error.message }));
    });
  };

  const uploading = photos.some((p) => !p.uploadedUrl && !p.error);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const title = choice?.title ?? text.trim();
    if (!title) {
      setFormError('Say what you did first.');
      return;
    }

    if (!reaction) {
      setFormError('Did you like it?');
      return;
    }

    setIsSubmitting(true);
    const known = choice?.suggestion?.key ? choice.suggestion : null;
    try {
      const result = await logExperience({
        title,
        category: choice ? category : guessCategory(title),
        thing: known && { key: known.key!, title: known.title, detail: known.source === 'yours' ? '' : known.detail.slice(0, 300), date: known.date ?? null },
        reaction,
        description,
        location,
        experiencedAt,
        photoUrls: photos.flatMap((p) => p.uploadedUrl ?? []),
      });
      // On success the server sends us to the next page and there is no result.
      if (result?.error) setFormError(result.error);
      else return;
    } catch {
      setFormError("That didn't save. Check your connection and try again.");
    }
    setIsSubmitting(false);
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {choice ? (
        <div>
          <div className={`flex items-start gap-2 rounded-lg text-slab ${CATEGORY_COLOR[category]}`}>
            <div className="min-w-0 flex-1 py-4 pl-4">
              <p className="title text-3xl">{choice.title}</p>
              {choice.suggestion && <p className="mt-1 text-sm font-medium">{choice.suggestion.detail}</p>}
            </div>
            <button
              type="button"
              onClick={editTitle}
              aria-label="Change what you did"
              className="flex h-12 w-12 shrink-0 items-center justify-center focus-visible:-outline-offset-4 focus-visible:outline-slab"
            >
              <X className="h-5 w-5" strokeWidth={2.5} aria-hidden />
            </button>
          </div>
          {choice.corrected && (
            <p role="status" className="mt-1 text-sm text-mute">
              You typed “{text.trim()}”.{' '}
              <button type="button" onClick={keepOwnWords} className="min-h-11 font-bold text-ink underline underline-offset-2">
                Use my words
              </button>
            </p>
          )}
        </div>
      ) : (
        <div>
          <label htmlFor="title" className="title mb-3 block text-4xl">
            What did you do?
          </label>
          <input
            id="title"
            role="combobox"
            aria-expanded={suggestions.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
            autoFocus
            autoComplete="off"
            enterKeyHint="next"
            maxLength={200}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setHighlighted(-1);
              setMovedOn(false);
            }}
            onKeyDown={onTitleKeyDown}
            placeholder="Knicks Celtics game last night"
            className="field min-h-14 text-lg font-semibold"
          />

          <ul id={listId} role="listbox" aria-label="Did you mean" className="mt-1">
            {suggestions.map((s, i) => (
              <li
                key={suggestionId(s)}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={highlighted === i}
                onClick={() => pick(s, false)}
                className={`${suggestionClass} ${highlighted === i ? 'outline-3 -outline-offset-3 outline-ink' : ''}`}
              >
                <SuggestionText suggestion={s} />
              </li>
            ))}
            {suggestions.length > 0 && (
              <li
                id={`${listId}-${suggestions.length}`}
                role="option"
                aria-selected={highlighted === suggestions.length}
                onClick={keepOwnWords}
                className={`flex min-h-12 cursor-pointer items-center px-1 font-semibold ${
                  highlighted === suggestions.length ? 'outline-3 -outline-offset-4 outline-ink' : ''
                }`}
              >
                Keep “{text.trim()}”
              </li>
            )}
          </ul>
          <p role="status" className="mt-1 min-h-6 text-sm text-mute">
            {status === 'waiting' && suggestions.length === 0 && 'Looking for a match…'}
            {status === 'done' && !best && nights > 1 && 'Not there? Add the date, like “May 12”, or the place.'}
            {status === 'done' && suggestions.length === 0 && 'Nothing by that name. Your own words work fine.'}
            {status === 'failed' && suggestions.length === 0 && "Couldn't look that up right now. Your own words work fine."}
          </p>
          {(status === 'done' || status === 'failed') && !best && nights === 0 && <SearchMapButton key={text} onSearch={searchMap} />}
        </div>
      )}

      <ReactionPicker
        value={reaction}
        onChange={(next) => {
          setReaction(next);
          setMovedOn(true);
        }}
      />

      <div>
        <label htmlFor="description" className="mb-1 block font-bold">
          Say something about it <span className="font-normal text-mute">(optional)</span>
        </label>
        <textarea
          id="description"
          rows={3}
          maxLength={5000}
          value={description}
          onFocus={() => setMovedOn(true)}
          onChange={(e) => setDescription(e.target.value)}
          className="field text-lg"
        />
      </div>

      <div>
        <label htmlFor="photos" className="mb-1 block font-bold">
          Photos <span className="font-normal text-mute">(optional)</span>
        </label>
        <input
          id="photos"
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="block w-full text-sm file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-ink file:px-4 file:font-bold file:text-ground"
        />
        {photos.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <li key={photo.key} className="relative aspect-square overflow-hidden rounded-lg bg-line">
                <Image src={photo.previewUrl} alt="" fill sizes="150px" className="object-cover" unoptimized />
                {!photo.uploadedUrl && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60 p-2 text-center text-sm font-semibold text-white">
                    {photo.error ?? <Loader2 className="h-6 w-6 animate-spin" aria-label="Uploading" />}
                  </span>
                )}
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setPhotos((prev) => prev.filter((p) => p.key !== photo.key))}
                  className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-white"
                >
                  <span className="rounded-full bg-black/70 p-1.5">
                    <X className="h-4 w-4" aria-hidden />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <details>
        <summary className="flex min-h-12 items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-mute">
            {[
              experiencedAt === today() ? 'Today' : experiencedAt && formatDay(new Date(`${experiencedAt}T00:00:00Z`)),
              CATEGORY_LABEL[choice ? category : guessCategory(text)],
              location,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="font-bold underline underline-offset-4">Change</span>
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="experiencedAt" className="mb-1 block font-bold">
              When
            </label>
            <input
              id="experiencedAt"
              type="date"
              value={experiencedAt}
              onChange={(e) => {
                setExperiencedAt(e.target.value);
                setDateIsMine(true);
              }}
              className="field appearance-none"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="kind" className="mb-1 block font-bold">
              Kind
            </label>
            <select
              id="kind"
              value={choice ? category : guessCategory(text)}
              onChange={(e) => {
                if (!choice) keepOwnWords();
                setCategory(e.target.value as Category);
              }}
              className="field"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label htmlFor="location" className="mb-1 block font-bold">
              Where <span className="font-normal text-mute">(optional)</span>
            </label>
            <input
              id="location"
              value={location}
              maxLength={200}
              onChange={(e) => setLocation(e.target.value)}
              className="field"
            />
          </div>
        </div>
      </details>

      {formError && (
        <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
          {formError}
        </p>
      )}

      <button type="submit" disabled={isSubmitting || uploading} className="btn btn-main w-full text-lg">
        {isSubmitting ? 'Saving…' : uploading ? 'Uploading photos…' : 'Log it'}
      </button>
    </form>
  );
}
