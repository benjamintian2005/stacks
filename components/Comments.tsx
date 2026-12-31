'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import MentionField from '@/components/MentionField';
import RichText from '@/components/RichText';
import SafetyMenu from '@/components/SafetyMenu';
import { addComment, deleteComment } from '@/lib/actions/comments';

export type CommentData = {
  id: string;
  text: string;
  /** "3h" */
  when: string;
  user: { id: string; username: string; displayName: string | null };
};

const FAILED = "That didn't save. Check your connection and try again.";

export default function Comments({ experienceId, comments, me, isMine, mentions }: { experienceId: string; comments: CommentData[]; me: string; /** Whether the post is yours. */ isMine: boolean; mentions: string[] }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  const reply = (username: string) => {
    const start = `@${username} `;
    setText((before) => (before.toLowerCase().includes(start.trim().toLowerCase()) ? before : start + before));
    fieldRef.current?.focus();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError(null);
    startTransition(async () => {
      const failed = await addComment({ experienceId, text }).catch(() => ({ error: FAILED }));
      if (failed) setError(failed.error);
      else setText('');
    });
  };

  const remove = (comment: CommentData) => {
    if (!confirm('Delete this comment?')) return;
    setError(null);
    startTransition(async () => {
      await deleteComment(comment.id).catch(() => setError(FAILED));
    });
  };

  return (
    <>
      <ul>
        {comments.map((comment) => (
          <li key={comment.id} className="mt-1">
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              <Link href={`/u/${comment.user.username}`} className="hover:underline">
                {comment.user.displayName || comment.user.username}
              </Link>
              : <RichText text={comment.text} mentions={mentions} />
            </p>
            <div className="flex items-center gap-5.5 text-mute">
              <span>{comment.when}</span>
              {comment.user.id !== me && (
                <button type="button" onClick={() => reply(comment.user.username)} aria-label={`Reply to ${comment.user.username}`} className="link">
                  Reply
                </button>
              )}
              {(comment.user.id === me || isMine) && (
                <button type="button" disabled={isPending} onClick={() => remove(comment)} aria-label={`Delete the comment by ${comment.user.username}`} className="link">
                  Delete
                </button>
              )}
              {comment.user.id !== me && <SafetyMenu kind="COMMENT" targetId={comment.id} person={{ id: comment.user.id, username: comment.user.username }} />}
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-2 flex items-start gap-3">
        <MentionField fieldRef={fieldRef} value={text} onChange={setText} maxLength={2000} aria-label="Write a comment" placeholder="Write something" />
        <button type="submit" disabled={isPending || !text.trim()} className="link min-h-14 shrink-0">
          Send
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-bad">
          {error}
        </p>
      )}
    </>
  );
}
