'use client';

import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import MentionField from '@/components/MentionField';
import { Stamp } from '@/components/Print';
import ReactionPicker from '@/components/ReactionPicker';
import SearchMapButton from '@/components/SearchMapButton';
import { suggestionClass, suggestionId, SuggestionText } from '@/components/SuggestionList';
import { useSuggestions } from '@/components/useSuggestions';
import { logExperience } from '@/lib/actions/experiences';
import { CATEGORIES, CATEGORY_LABEL, type Category } from '@/lib/categories';
import { formatDay, today } from '@/lib/dates';
import { photoName } from '@/lib/photo';
import { shrinkPhoto, uploadPicture } from '@/lib/picture';
import type { Reaction } from '@/lib/ranking';
import { autocorrection } from '@/lib/suggest/rank';
import { parseQuery } from '@/lib/suggest/query';
import { WHY_NOT, type Reason } from '@/lib/suggest/stackable';
import { guessCategory, normalize, placeLabel } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { chooseVerb, inOwnWords, isActivity, nameOf, typedVerb, USUAL_VERB, verbsFor } from '@/lib/suggest/verbs';
import { parseWhen } from '@/lib/suggest/when';

type PendingPhoto = { key: string; previewUrl: string; isTall?: boolean; uploadedUrl?: string; error?: string };

/** What the title settled on: a known thing, or the user's own words. */
type Choice = {
  suggestion: Suggestion | null;
  title: string;
  corrected: boolean;
  /** Their own words can't be stacked, so there is no going back to them. */
  reason: Reason | null;
  /** The AI said it can be stacked. */
  passed: boolean;
};

/** Things people do bring their own verb. For the rest it is the typed one, or else what others did, if it fits. */
function verbOf(suggestion: Suggestion, typed: string | null): string {
  if (isActivity(suggestion.key)) return suggestion.verb ?? typed ?? USUAL_VERB;
  return chooseVerb(suggestion, chooseVerb(suggestion, typed) === typed ? typed : (suggestion.verb ?? null));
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
  const [choice, setChoice] = useState<Choice | null>(initial && { suggestion: initial, title: initial.title, corrected: false, reason: null, passed: false });
  const [highlighted, setHighlighted] = useState(-1);
  /** The user moved on from the title, so a sure match may now be swapped in. */
  const [movedOn, setMovedOn] = useState(false);
  const [verb, setVerb] = useState(initial ? verbOf(initial, null) : '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'OTHER');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [experiencedAt, setExperiencedAt] = useState(initial?.date ?? '');
  /** Once the date is set by hand, nothing overrides it. */
  const [dateIsMine, setDateIsMine] = useState(false);
  /** Answered, so it is being saved, or will be once the photos are there. */
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  /** They want their own words, but first we have to know whether those can be stacked. */
  const [wantsOwn, setWantsOwn] = useState(false);
  const isSaving = useRef(false);

  const { suggestions, mayCorrect, unsure, reason, passed, status, searchMap } = useSuggestions(text, areaName, { enabled: choice === null, withAi: true });
  const best = mayCorrect ? autocorrection(suggestions) : null;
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
    setChoice({ suggestion, title: suggestion.title, corrected, reason, passed: suggestion.source === 'ai' });
    setCategory(suggestion.category);
    const query = parseQuery(text, today());
    setVerb(verbOf(suggestion, typedVerb(query)));
    if (suggestion.date) setExperiencedAt(suggestion.date);
    else if (!dateIsMine) setExperiencedAt(dayMentioned());
    // "breakfast at tiffanys" has no place in it, "dune at the metreon" does.
    const place = query.place && !normalize(suggestion.title).includes(normalize(query.place)) ? placeLabel(query.place) : '';
    setLocation(suggestion.location ?? place);
    setHighlighted(-1);
  };

  const keepOwnWords = () => {
    if (!text.trim()) return;
    if (choice === null && status === 'waiting') return setWantsOwn(true);
    setWantsOwn(false);
    if (choice === null && reason) return;
    const own = inOwnWords(parseQuery(text, today()));
    // Also replaces whatever a match had filled in.
    setLocation(own.place ? placeLabel(own.place) : '');
    if (!dateIsMine) setExperiencedAt(dayMentioned());
    setChoice({ suggestion: null, title: own.title, corrected: false, reason: null, passed });
    setVerb(own.verb);
    setCategory(guessCategory(text));
    setHighlighted(-1);
  };

  const editTitle = () => {
    setChoice(null);
    setMovedOn(false);
    setWantsOwn(false);
  };

  // Autocorrect, like a phone keyboard: once you move on, a sure match replaces what you typed.
  if (movedOn && !wantsOwn && choice === null && best && status === 'done') pick(best, true);
  // Without anything like it, it is what they typed, if that can be stacked. Otherwise they have to choose.
  else if ((wantsOwn || (movedOn && suggestions.length === 0)) && choice === null && status !== 'waiting' && !reason) keepOwnWords();

  const onTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // One more for keeping their own words, when that is possible.
      const options = suggestions.length + (reason ? 0 : 1);
      setHighlighted((i) => (i === -1 && step === -1 ? options - 1 : (i + step + options) % options));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlighted >= 0 && highlighted < suggestions.length) pick(suggestions[highlighted], false);
      else if (highlighted === suggestions.length) keepOwnWords();
      else if (text.trim()) setMovedOn(true);
    }
  };

  const handleFiles = (files: FileList | null) => {
    Array.from(files ?? []).forEach((file) => {
      const key = `${file.name}-${Date.now()}-${Math.random()}`;
      setPhotos((prev) => [...prev, { key, previewUrl: URL.createObjectURL(file) }]);
      const finish = (change: Partial<PendingPhoto>) =>
        setPhotos((prev) => prev.map((p) => (p.key === key ? { ...p, ...change } : p)));
      shrinkPhoto(file)
        .then(({ picture, isTall }) => {
          finish({ isTall });
          return uploadPicture(picture, photoName(isTall));
        })
        .then((uploadedUrl) => finish({ uploadedUrl }))
        .catch((error: Error) => finish({ error: error.message }));
    });
  };

  const uploading = photos.some((p) => !p.uploadedUrl && !p.error);

  const save = async (answer: Reaction) => {
    if (!choice || isSaving.current) return;
    isSaving.current = true;
    const known = choice.suggestion?.key ? choice.suggestion : null;
    const result = await logExperience({
      title: choice.title,
      verb,
      category,
      thing: known && {
        key: known.key!,
        title: known.title,
        detail: known.source === 'yours' || known.source === 'others' ? '' : known.detail.slice(0, 300),
        date: known.date ?? null,
      },
      passed: choice.passed,
      reaction: answer,
      description,
      location,
      experiencedAt,
      photoUrls: photos.flatMap((p) => p.uploadedUrl ?? []),
    }).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    isSaving.current = false;
    // On success the server sends us to the next page and there is no result.
    if (!result) return;
    setFormError(result.error);
    setReaction(null);
  };

  // An answer given while photos are still on their way waits for them.
  const saveNow = useEffectEvent(save);
  useEffect(() => {
    // Nothing changes on the page until the server has answered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (reaction && !uploading) void saveNow(reaction);
  }, [reaction, uploading]);

  if (!choice) {
    return (
      <div>
        <label htmlFor="title" className="mb-3 block font-bold">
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
            setWantsOwn(false);
          }}
          onKeyDown={onTitleKeyDown}
          placeholder="Went skydiving in Monterey"
          className="field"
        />

        <p role="status" className="mt-3 empty:hidden">
          {reason && WHY_NOT[reason]}
          {reason && suggestions.length > 0 && ' Did you do one of these?'}
        </p>
        <ul id={listId} role="listbox" aria-label="Did you mean" className="mt-2">
          {suggestions.map((s, i) => (
            <li
              key={suggestionId(s)}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={highlighted === i}
              onClick={() => pick(s, false)}
              className={`${suggestionClass} ${highlighted === i ? 'outline-3 outline-offset-1 outline-ink' : ''}`}
            >
              <SuggestionText suggestion={s} />
            </li>
          ))}
          {suggestions.length > 0 && !reason && (
            <li
              id={`${listId}-${suggestions.length}`}
              role="option"
              aria-selected={highlighted === suggestions.length}
              onClick={keepOwnWords}
              className={`${suggestionClass} ${highlighted === suggestions.length ? 'outline-3 outline-offset-1 outline-ink' : ''}`}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                None of these
                <span className="block text-mute">Keep “{text.trim()}”</span>
              </span>
            </li>
          )}
        </ul>
        <p role="status" className="mt-2 text-mute empty:hidden">
          {!text.trim() && 'Anything you finished that other people could do too.'}
          {status === 'waiting' && (suggestions.length === 0 || movedOn || wantsOwn) && reason !== 'everyday' && 'Working out what that is…'}
          {status === 'done' && (unsure || movedOn) && !reason && nights === 0 && suggestions.length > 0 && 'Which one was it?'}
          {status === 'done' && !best && !reason && nights > 1 && 'Not there? Add the date, like “May 12”, or the place.'}
          {status === 'done' && !reason && suggestions.length === 0 && 'Nobody has stacked that yet. You can be the first.'}
          {status === 'failed' && !reason && suggestions.length === 0 && "Couldn't look that up right now. Your own words work fine."}
        </p>
        {text.trim() && !reason && suggestions.length === 0 && (
          <button type="button" onClick={keepOwnWords} className="btn mt-3 w-full [overflow-wrap:anywhere]">
            Stack “{text.trim()}”
          </button>
        )}
        {(status === 'done' || status === 'failed') && !best && !reason && nights === 0 && <SearchMapButton key={text} onSearch={searchMap} />}
      </div>
    );
  }

  const isActivityChoice = isActivity(choice.suggestion?.key ?? 'did:');
  const day = new Date(`${experiencedAt || today()}T00:00:00Z`);

  return (
    <div>
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">You {[verb, isActivityChoice || verb ? choice.title : nameOf(choice.suggestion?.key, choice.title)].filter(Boolean).join(' ')}</h2>
        <button type="button" onClick={editTitle} className="link -my-2.5">
          Change<span className="sr-only"> what you did</span>
        </button>
      </div>
      {choice.corrected && (
        <p role="status" className="mb-3 text-mute">
          You typed “{text.trim()}”.{' '}
          {choice.reason ? (
            'Only the people who were there could say that, so this is the version anyone could do.'
          ) : (
            <button type="button" onClick={keepOwnWords} className="text-ink underline underline-offset-3">
              Use my words
            </button>
          )}
        </p>
      )}

      {photos.length > 0 && (
        <ul className={`mb-3 grid items-start gap-3 ${photos.length > 1 ? 'grid-cols-2' : ''}`}>
          {photos.map((photo) => (
            <li key={photo.key}>
              <span className={`paper block ${photos.length > 1 ? 'p-1.5' : 'p-2.5'}`}>
                <span className={`relative block overflow-hidden bg-film ${photo.isTall ? 'aspect-[3/4]' : 'aspect-[4/3]'}`}>
                  {/* Still only on this device, so there is nothing for next/image to do. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.previewUrl} alt="Your photo" className={`h-full w-full object-cover ${photo.uploadedUrl ? '' : 'opacity-50'}`} />
                  {photo.uploadedUrl ? <Stamp date={day} small={photos.length > 1} /> : <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-white">{photo.error ?? 'Adding…'}</span>}
                </span>
              </span>
              <button type="button" onClick={() => setPhotos((prev) => prev.filter((p) => p.key !== photo.key))} className="link">
                Remove<span className="sr-only"> this photo</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="photos"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
        className="peer sr-only"
      />
      {photos.length === 0 ? (
        <label htmlFor="photos" className="paper block cursor-pointer p-2.5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
          <span className="relative flex aspect-[4/3] items-center justify-center bg-film text-white">
            Add a photo
            <Stamp date={day} />
          </span>
        </label>
      ) : (
        <label htmlFor="photos" className="link cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-ink">
          Add another photo
        </label>
      )}

      <div className="mt-3">
        <MentionField id="description" rows={2} maxLength={5000} value={description} onChange={setDescription} aria-label="Write something on the back" placeholder="Write something on the back" />
      </div>

      <details className="mb-3">
        <summary className="flex min-h-12 items-center gap-3 text-mute">
          <span className="min-w-0 flex-1 truncate">{[experiencedAt === today() ? 'Today' : formatDay(day), location].filter(Boolean).join(', ')}</span>
          <span className="text-ink underline underline-offset-3">Change</span>
        </summary>
        <div className="mb-3 mt-1 space-y-3">
          <div>
            <label htmlFor="experiencedAt" className="mb-1 block">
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
          <div>
            <label htmlFor="location" className="mb-1 block">
              Where
            </label>
            <input id="location" value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} className="field" />
          </div>
          <div>
            <label htmlFor="verb" className="mb-1 block">
              How to say it
            </label>
            <select id="verb" value={verb} onChange={(e) => setVerb(e.target.value)} className="field appearance-none">
              {[...new Set([verb, ...verbsFor({ key: choice.suggestion?.key ?? 'did:', title: choice.title, category, detail: choice.suggestion?.detail })])].map((option) => (
                <option key={option} value={option}>
                  {[option, choice.title].filter(Boolean).join(' ')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="kind" className="mb-1 block">
              Kind
            </label>
            <select id="kind" value={category} onChange={(e) => setCategory(e.target.value as Category)} className="field appearance-none">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </details>

      <ReactionPicker
        disabled={reaction !== null}
        onPick={(answer) => {
          setFormError(null);
          setReaction(answer);
        }}
      />
      <p role="status" className="mt-3 empty:hidden">
        {reaction && (uploading ? 'Waiting for your photos…' : 'Stacking it…')}
      </p>
      {formError && (
        <p role="alert" className="mt-3 text-bad">
          {formError}
        </p>
      )}
    </div>
  );
}
