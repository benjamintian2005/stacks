'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { blockPerson, report } from '@/lib/actions/safety';
import { KIND_LABEL, REASON_LABEL, REASONS, type ReportKind, type ReportReason } from '@/lib/reasons';

type Props = {
  kind: ReportKind;
  /** The post, comment or person this is about. */
  targetId: string;
  person: { id: string; username: string };
  /** Already blocked, so there is only reporting left. */
  isBlocked?: boolean;
  /** Blocking makes this page disappear, so go to their profile. */
  leave?: boolean;
  className?: string;
};
type Step = 'menu' | 'report' | 'sent' | 'block';

const FAILED = "That didn't work. Check your connection and try again.";

/** "More" next to something somebody else made: report it, or block them. */
export default function SafetyMenu({ className = 'link', ...props }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const { kind, person } = props;

  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`More about ${kind === 'PERSON' ? `@${person.username}` : `the ${KIND_LABEL[kind]} by @${person.username}`}`} onClick={() => setIsOpen(true)} className={className}>
        More
      </button>
      {isOpen && <SafetyDialog {...props} onClose={() => setIsOpen(false)} />}
    </>
  );
}

function SafetyDialog({ kind, targetId, person, isBlocked = false, leave = false, onClose }: Props & { onClose: () => void }) {
  const [step, setStep] = useState<Step>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const at = `@${person.username}`;

  useEffect(() => dialogRef.current?.showModal(), []);
  // What had the focus is gone after each step.
  useEffect(() => headingRef.current?.focus(), [step]);

  // Closing it properly gives the focus back to the button that opened it.
  const close = () => dialogRef.current?.close();
  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };
  const run = (action: () => Promise<{ error: string } | null>, done: () => void) => {
    setError(null);
    startTransition(async () => {
      const failed = await action().catch(() => ({ error: FAILED }));
      if (failed) setError(failed.error);
      else done();
    });
  };

  const title = {
    menu: at,
    report: `What's wrong with this ${KIND_LABEL[kind]}?`,
    sent: 'Thanks, we will look at it',
    block: `Block ${at}?`,
  }[step];

  return (
    <dialog ref={dialogRef} aria-labelledby="safety-title" onClose={onClose} className="m-auto paper w-[min(26rem,calc(100vw-1.5rem))] p-5 text-left backdrop:bg-black/60">
      <h2 id="safety-title" ref={headingRef} tabIndex={-1} className="font-bold outline-none">
        {title}
      </h2>

      {step === 'menu' && (
        <div className="mt-2 grid justify-items-start">
          <button type="button" onClick={() => go('report')} className="link">
            Report this {KIND_LABEL[kind]}
          </button>
          {!isBlocked && (
            <button type="button" onClick={() => go('block')} className="link">
              Block {at}
            </button>
          )}
          <button type="button" onClick={close} className="link">
            Cancel
          </button>
        </div>
      )}

      {step === 'report' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason) return setError('Pick a reason');
            run(() => report({ kind, targetId, reason, note }), () => go('sent'));
          }}
        >
          <fieldset className="mt-3">
            <legend className="sr-only">Reason</legend>
            {REASONS.map((option) => (
              <label key={option} className="flex min-h-11 items-center gap-3 border-b border-line">
                <input type="radio" name="reason" value={option} checked={reason === option} onChange={() => { setReason(option); setError(null); }} className="h-5 w-5 accent-ink" />
                {REASON_LABEL[option]}
              </label>
            ))}
          </fieldset>
          <label htmlFor="safety-note" className="mb-1 mt-4 block">
            Anything to add? <span className="text-mute">(optional)</span>
          </label>
          <textarea id="safety-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="field" />
          <p className="mt-1 text-mute">{at} won&apos;t be told.</p>
          <Problem error={error} />
          <Buttons>
            <button type="button" onClick={close} className="btn flex-1">
              Cancel
            </button>
            <button type="submit" disabled={isPending} className="btn flex-1">
              {isPending ? 'Sending…' : 'Send'}
            </button>
          </Buttons>
        </form>
      )}

      {step === 'sent' && (
        <>
          <p className="mt-2">{isBlocked ? "You won't see each other in the meantime." : `If you don't want to see ${at} any more, block them too.`}</p>
          <Buttons>
            {!isBlocked && (
              <button type="button" onClick={() => go('block')} className="btn flex-1">
                Block {at}
              </button>
            )}
            <button type="button" onClick={close} className="btn flex-1">
              Done
            </button>
          </Buttons>
        </>
      )}

      {step === 'block' && (
        <>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>You won&apos;t see each other&apos;s profile, posts or comments.</li>
            <li>You stop following each other.</li>
            <li>Their likes and comments on your posts are deleted for good.</li>
          </ul>
          <p className="mt-2 text-mute">They won&apos;t be told. You can unblock them later in Edit profile.</p>
          <Problem error={error} />
          <Buttons>
            <button type="button" onClick={close} className="btn flex-1">
              Cancel
            </button>
            <button type="button" disabled={isPending} onClick={() => run(() => blockPerson(person.id, leave), close)} className="btn flex-1">
              {isPending ? 'Blocking…' : 'Block'}
            </button>
          </Buttons>
        </>
      )}
    </dialog>
  );
}

const Buttons = ({ children }: { children: React.ReactNode }) => <div className="mt-4 flex flex-wrap gap-2">{children}</div>;
const Problem = ({ error }: { error: string | null }) =>
  error && (
    <p role="alert" className="mt-2 text-bad">
      {error}
    </p>
  );
