'use client';

import { useState, useTransition } from 'react';
import { setArea } from '@/lib/actions/profile';

type City = { name: string; lat: number; lng: number };

/** Asks OpenStreetMap for cities by name. Only when "Find" is tapped, its rules forbid it while typing. */
async function findCities(query: string): Promise<City[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', featureType: 'city', limit: '5', 'accept-language': 'en' }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`OpenStreetMap answered ${response.status}`);
  const found = (await response.json()) as { name: string; lat: string; lon: string; address?: { state?: string; country?: string } }[];
  const cities = found.map((c) => ({ name: [c.name, c.address?.state ?? c.address?.country].filter(Boolean).join(', '), lat: Number(c.lat), lng: Number(c.lon) }));
  return cities.filter((city, i) => cities.findIndex((other) => other.name === city.name) === i);
}

/** Choosing a city is what turns on everything "near you", in both directions. */
export default function AreaPicker({ current }: { current: string | null }) {
  const [text, setText] = useState('');
  const [cities, setCities] = useState<City[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const find = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setMessage(null);
    startTransition(async () => {
      try {
        const found = await findCities(text.trim());
        setCities(found);
        if (found.length === 0) setMessage('No city by that name.');
      } catch {
        setMessage("The map isn't answering right now.");
      }
    });
  };

  const choose = (city: City | null) =>
    startTransition(async () => {
      const result = await setArea(city);
      setMessage(result.error ?? null);
      if (!result.error) {
        setCities(null);
        setText('');
      }
    });

  return (
    <div>
      <form onSubmit={find}>
        <label htmlFor="area" className="mb-1 block font-bold">
          Your city
        </label>
        <p className="mb-2 text-sm text-mute">
          Shows you what people within about 50 miles did, and shows them you. Others see the name of the city, nothing more exact.
        </p>
        {current && (
          <p className="mb-2 flex items-center justify-between gap-3 font-semibold">
            {current}
            <button type="button" disabled={isPending} onClick={() => choose(null)} className="min-h-11 underline underline-offset-4">
              Remove
            </button>
          </p>
        )}
        <div className="flex gap-2">
          <input id="area" value={text} maxLength={80} onChange={(e) => setText(e.target.value)} placeholder={current ? 'Change it' : 'Oakland'} autoComplete="address-level2" className="field min-w-0 flex-1" />
          <button type="submit" disabled={isPending || !text.trim()} className="btn btn-quiet">
            Find
          </button>
        </div>
      </form>
      {cities && cities.length > 0 && (
        <ul className="mt-2">
          {cities.map((city) => (
            <li key={city.name}>
              <button type="button" disabled={isPending} onClick={() => choose(city)} className="flex min-h-12 w-full items-center border-b border-line text-left font-semibold">
                {city.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="mt-1 text-sm text-mute">
        {message}
      </p>
    </div>
  );
}
