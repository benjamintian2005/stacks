'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';

/** Looks for a restaurant or place by name, for when nothing came up while typing. */
export default function SearchMapButton({ onSearch }: { onSearch: () => Promise<number> }) {
  const [state, setState] = useState<'idle' | 'busy' | 'none' | 'failed'>('idle');

  const search = async () => {
    setState('busy');
    try {
      setState((await onSearch()) > 0 ? 'idle' : 'none');
    } catch {
      setState('failed');
    }
  };

  return (
    <div>
      <button type="button" onClick={search} disabled={state === 'busy'} className="flex min-h-12 items-center gap-2 font-bold underline underline-offset-4">
        <MapPin className="h-5 w-5" aria-hidden />
        {state === 'busy' ? 'Searching the map…' : 'A restaurant or place? Search the map'}
      </button>
      <p role="status" className="text-sm text-mute">
        {state === 'none' && 'Not on the map by that name. Try adding the city.'}
        {state === 'failed' && "The map isn't answering right now."}
      </p>
    </div>
  );
}
