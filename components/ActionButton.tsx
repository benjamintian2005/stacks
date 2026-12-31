'use client';

import { useState, useTransition } from 'react';

/** A button that runs one server action. With `question`, only after a yes. */
export default function ActionButton({ action, question, children, className = 'btn btn-quiet min-h-11 px-3 text-sm' }: { action: () => Promise<unknown>; question?: string; children: React.ReactNode; className?: string }) {
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          if (question && !confirm(question)) return;
          setFailed(false);
          startTransition(async () => {
            await action().catch(() => setFailed(true));
          });
        }}
        className={className}
      >
        {children}
      </button>
      {failed && (
        <span role="alert" className="font-semibold text-red-700 dark:text-red-400">
          That didn&apos;t work. Try again.
        </span>
      )}
    </>
  );
}
