'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { addComment } from '@/lib/actions/comments';

export default function CommentForm({ experienceId }: { experienceId: string }) {
  const [text, setText] = useState('');
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    startTransition(async () => {
      await addComment({ experienceId, text });
      setText('');
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="mt-3 flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label="Add a comment"
        placeholder="Add a comment"
        className="field min-w-0 flex-1"
      />
      <button type="submit" disabled={isPending || !text.trim()} className="btn btn-main">
        Post
      </button>
    </form>
  );
}
