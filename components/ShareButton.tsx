'use client';

import { useState } from 'react';
import { Share } from 'lucide-react';

/** The phone's own share sheet, or a copied link where there is none. */
export default function ShareButton({ path, title, children, className = 'btn btn-quiet' }: { path: string; title: string; children: React.ReactNode; className?: string }) {
  const [message, setMessage] = useState('');

  const share = async () => {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setMessage('Link copied');
    } catch (error) {
      // Closing the share sheet is no mistake.
      if ((error as Error).name !== 'AbortError') setMessage(url);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void share()} className={className}>
        <Share className="h-5 w-5" aria-hidden />
        {children}
      </button>
      <span role="status" className={message ? 'min-w-0 self-center break-all text-sm font-semibold' : 'sr-only'}>
        {message}
      </span>
    </>
  );
}
