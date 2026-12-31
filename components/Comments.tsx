'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import MentionField from '@/components/MentionField';
import RichText from '@/components/RichText';
import SafetyMenu from '@/components/SafetyMenu';
import { addComment, deleteComment } from '@/lib/actions/comments';

export type CommentData = {
  id: string;
  text: string;
  /** "3h" */
  when: string;
  user: { id: string; username: string; displayName: string | null; avatarUrl: string | null };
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
          <li key={comment.id} className="mb-3 flex gap-3">
            <Link href={`/u/${comment.user.username}`} tabIndex={-1} aria-hidden className="h-9">
              <Avatar person={comment.user} size="h-9 w-9 text-base" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <Link href={`/u/${comment.user.username}`} className="font-extrabold hover:underline">
                  {comment.user.displayName || comment.user.username}
                </Link>{' '}
                <span className="text-mute">
                  @{comment.user.username} · {comment.when}
                </span>
              </p>
              <p className="whitespace-pre-wrap leading-snug [overflow-wrap:anywhere]">
                <RichText text={comment.text} mentions={mentions} />
              </p>
              <div className="-ml-2 flex text-sm font-bold text-mute">
                {comment.user.id !== me && (
                  <button type="button" onClick={() => reply(comment.user.username)} aria-label={`Reply to ${comment.user.username}`} className="min-h-11 px-2">
                    Reply
                  </button>
                )}
                {(comment.user.id === me || isMine) && (
                  <button type="button" disabled={isPending} onClick={() => remove(comment)} aria-label={`Delete the comment by ${comment.user.username}`} className="min-h-11 px-2">
                    Delete
                  </button>
                )}
                {comment.user.id !== me && <SafetyMenu kind="COMMENT" targetId={comment.id} person={{ id: comment.user.id, username: comment.user.username }} />}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-1 flex items-start gap-2">
        <MentionField fieldRef={fieldRef} value={text} onChange={setText} maxLength={2000} aria-label="Add a comment" placeholder="Add a comment" />
        <button type="submit" disabled={isPending || !text.trim()} className="btn btn-main shrink-0">
          Post
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </>
  );
}
