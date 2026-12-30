'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { suggestionClass, suggestionId, SuggestionText } from '@/components/SuggestionList';
import { useSuggestions } from '@/components/useSuggestions';
import { addWant } from '@/lib/actions/wants';
import { today } from '@/lib/dates';
import { parseQuery } from '@/lib/suggest/query';
import { autocorrection } from '@/lib/suggest/rank';
import { WHY_NOT, type Reason } from '@/lib/suggest/stackable';
import { guessCategory, placeLabel } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { inOwnWords, isActivity } from '@/lib/suggest/verbs';
import { asDone, canStillDo, planName, withoutWanting } from '@/lib/suggest/wish';

/** A plan isn't finished yet, but it has to be something that can be. */
const WHY_NOT_WANT: Record<Reason, string> = { ...WHY_NOT, unfinished: 'Make it something you can finish, so that one day you can say “I did it”.' };

/** "Swim with manatees in Florida": works out what that is the same way stacking does, then puts it on the list. */
export default function AddWant({ areaName }: { areaName: string | null }) {
  const [text, setText] = useState('');
  /** "Add" was tapped, maybe while we were still working out what this is. */
  const [isAdding, setIsAdding] = useState(false);
  const [message, setMessage] = useState('');
  const [isPending, startTransition] = useTransition();
  const inputId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const done = asDone(text);
  const { suggestions, mayCorrect, reason, passed, status } = useSuggestions(done, areaName, { withAi: true });
  // Tours ask for the exact night when stacking. A plan doesn't have one yet.
  const options = suggestions.filter((s) => s.key !== null && canStillDo(s.key)).map((s) => ({ ...s, detail: s.detail.replace(/\. Add the city.*$/, '') }));
  const best = mayCorrect ? autocorrection(options) : null;

  const add = (choice: Suggestion | null) => {
    setIsAdding(false);
    const query = parseQuery(done, today());
    const thing = choice ?? { ...inOwnWords(query), detail: '', category: guessCategory(done) };
    const place = isActivity(thing.key) ? (choice?.location ?? (query.place && placeLabel(query.place))) : null;
    startTransition(async () => {
      const failed = await addWant({
        key: thing.key!,
        title: thing.title,
        detail: choice && choice.source !== 'others' && choice.source !== 'yours' && !isActivity(choice.key) ? choice.detail.slice(0, 300) : '',
        verb: thing.verb ?? null,
        category: thing.category,
        passed: choice ? choice.source === 'ai' : passed,
        location: place || null,
      }).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
      setMessage(failed ? failed.error : `Added “${planName(thing.key!, thing.title)}”.`);
      if (!failed) setText('');
    });
  };

  // "Add" was tapped while we were still working it out: submit as soon as it is clear what it is.
  const isClear = status !== 'waiting' && (best !== null || (options.length === 0 && !reason));
  if (isAdding && status !== 'waiting' && !isClear) setIsAdding(false);
  useEffect(() => {
    if (isAdding && isClear) formRef.current?.requestSubmit();
  }, [isAdding, isClear]);

  const waiting = isAdding && status === 'waiting';
  const mustChoose = !best && !reason && options.length > 0 && status === 'done';

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        if (!/[\p{L}\p{N}]/u.test(text)) return;
        setMessage('');
        if (isClear) add(best);
        else setIsAdding(true);
      }}
      className="border-b border-line p-4"
    >
      <label htmlFor={inputId} className="mb-1 block font-bold">
        What do you want to do?
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={text}
          maxLength={200}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Swim with manatees"
          onChange={(e) => {
            setText(e.target.value);
            setIsAdding(false);
            setMessage('');
          }}
          className="field min-w-0 flex-1"
        />
        <button type="submit" disabled={isPending || waiting || !text.trim()} className="btn btn-main shrink-0">
          Add
        </button>
      </div>
      {text.trim() !== '' && options.length > 0 && !isPending && (
        <ul className="mt-1">
          {options.slice(0, 4).map((option) => (
            <li key={suggestionId(option)}>
              <button type="button" onClick={() => add(option)} className={`${suggestionClass} w-full text-left`}>
                <SuggestionText suggestion={option} />
              </button>
            </li>
          ))}
          {mustChoose && (
            <li>
              <button type="button" onClick={() => add(null)} className="flex min-h-12 w-full items-center px-1 text-left font-semibold">
                None of these, add “{withoutWanting(text)}”
              </button>
            </li>
          )}
        </ul>
      )}
      <p role="status" className="mt-1 min-h-6 text-sm text-mute">
        {message || (waiting ? 'Working out what that is…' : mustChoose ? 'Which one is it?' : reason && text.trim() && !best ? WHY_NOT_WANT[reason] : '')}
      </p>
    </form>
  );
}
