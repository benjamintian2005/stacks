'use client';

import { useEffect, useRef, useState } from 'react';
import Avatar from '@/components/Avatar';
import { typingMention } from '@/lib/mentions';

type Found = { username: string; displayName: string | null; avatarUrl: string | null };

/** A text field that helps with "@sam": people show up under it as you type their name. */
export default function MentionField({
  value,
  onChange,
  rows,
  fieldRef,
  className = '',
  ...rest
}: {
  value: string;
  onChange: (text: string) => void;
  /** Without rows it is a single line. */
  rows?: number;
  fieldRef?: React.RefObject<HTMLInputElement & HTMLTextAreaElement | null>;
  className?: string;
} & Pick<React.ComponentProps<'textarea'>, 'id' | 'maxLength' | 'placeholder' | 'aria-label' | 'onFocus'>) {
  const own = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const ref = fieldRef ?? own;
  const [typed, setTyped] = useState<string | null>(null);
  const [people, setPeople] = useState<Found[]>([]);

  useEffect(() => {
    if (!typed) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/people?q=${encodeURIComponent(typed)}`, { signal: controller.signal });
        if (response.ok) setPeople((await response.json()) as Found[]);
      } catch {
        // Typing the whole name works too.
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [typed]);

  const look = (field: { value: string; selectionStart: number | null }) => {
    const next = typingMention(field.value, field.selectionStart ?? field.value.length);
    setTyped(next);
    if (!next) setPeople([]);
  };

  const choose = (username: string) => {
    const field = ref.current;
    const cursor = field?.selectionStart ?? value.length;
    const start = cursor - (typed?.length ?? 0);
    const before = `${value.slice(0, start)}${username} `;
    onChange(before + value.slice(cursor).replace(/^ /, ''));
    setTyped(null);
    setPeople([]);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(before.length, before.length);
    });
  };

  const shared = {
    ...rest,
    ref,
    value,
    autoComplete: 'off',
    className: `field ${className}`,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(e.target.value);
      look(e.target);
    },
    onSelect: (e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => look(e.currentTarget),
  };
  const isOpen = typed !== null && people.length > 0;

  return (
    <div className="min-w-0 flex-1">
      {rows ? <textarea rows={rows} {...shared} /> : <input {...(shared as React.ComponentProps<'input'>)} />}
      {isOpen && (
        <ul aria-label="People to mention" className="mt-1 overflow-hidden rounded-lg border-[1.5px] border-line">
          {people.map((person) => (
            <li key={person.username} className="border-b border-line last:border-0">
              <button type="button" onClick={() => choose(person.username)} className="flex min-h-12 w-full items-center gap-3 px-3 py-1.5 text-left">
                <Avatar person={person} size="h-8 w-8 text-sm" />
                <span className="min-w-0 truncate">
                  <b className="font-extrabold">{person.displayName || person.username}</b> <span className="text-mute">@{person.username}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <span role="status" className="sr-only">
        {isOpen && `${people.length} ${people.length === 1 ? 'person' : 'people'} to mention below`}
      </span>
    </div>
  );
}
