import type { Category } from '@/lib/categories';
import type { Query } from './query';
import { expandPlace, normalize, scoreText } from './text';
import type { Suggestion } from './types';

export type Place = {
  name?: string;
  osmType: string;
  osmId: number;
  kind: string;
  value: string;
  city?: string;
  state?: string;
  country?: string;
};

const FOOD = ['restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten', 'bakery', 'deli', 'coffee'];
const NATURE = ['nature_reserve', 'park', 'beach_resort', 'national_park', 'garden'];
const VENUES = ['theatre', 'cinema', 'arts_centre', 'nightclub', 'music_venue', 'stadium', 'sports_centre', 'marketplace', 'water_park', 'ice_rink', 'events_venue', 'place_of_worship', 'library'];
const SETTLEMENTS = ['city', 'town', 'village', 'island', 'borough', 'suburb', 'neighbourhood', 'administrative'];

function placeCategory({ kind, value }: Place): Category | null {
  if (FOOD.includes(value)) return 'FOOD';
  if (kind === 'natural' || NATURE.includes(value)) return 'OUTDOORS';
  if (kind === 'tourism' || kind === 'historic' || VENUES.includes(value)) return 'PLACES';
  if ((kind === 'place' || kind === 'boundary') && SETTLEMENTS.includes(value)) return 'PLACES';
  return null; // roads, offices, plain buildings
}

export function placeToExperience(place: Place): Omit<Suggestion, 'score'> | null {
  const category = placeCategory(place);
  if (!category || !place.name) return null;
  const location = [place.city, place.state, place.country].filter((part) => part && part !== place.name).slice(0, 2).join(', ');
  const kind = place.value === 'administrative' ? 'place' : place.value.replace(/_/g, ' ');
  return {
    key: `osm:${place.osmType}${place.osmId}`,
    title: place.name,
    detail: [kind, location].filter(Boolean).join(' in '),
    category,
    location: location || undefined,
    source: 'places',
  };
}

function scorePlaces(query: Query, places: Place[]): Suggestion[] {
  const seen = new Set<string>();
  return places.flatMap((place) => {
    const experience = placeToExperience(place);
    if (!experience) return [];
    const same = normalize(`${experience.title} ${experience.location ?? ''}`);
    if (seen.has(same)) return [];
    seen.add(same);
    const where = `${experience.location ?? ''} ${place.country ?? ''}`;
    const score = Math.max(
      scoreText(query.core, experience.title, where),
      query.place ? scoreText(`${query.subject} ${expandPlace(query.place)}`, experience.title, where) : 0,
    );
    // Slightly behind an equally good article: "coachella" should mean the festival, not the city.
    return [{ ...experience, score: score * 0.97 }];
  });
}

/** Set once the as-you-type service fails, so it isn't asked again and again while it is down. */
let photonIsDown = false;

/** OpenStreetMap search as you type, by Photon: free, no key, asks for fair use. Called from the browser. */
export async function searchPlaces(query: Query, signal: AbortSignal): Promise<Suggestion[]> {
  if (photonIsDown) return [];
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: query.core, limit: '8', lang: 'en' }).toString();
  try {
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]) });
    if (!response.ok) throw new Error(`Photon answered ${response.status}`);
    const data = (await response.json()) as {
      features: { properties: { name?: string; osm_type: string; osm_id: number; osm_key: string; osm_value: string; city?: string; state?: string; country?: string } }[];
    };
    return scorePlaces(
      query,
      data.features.map(({ properties: p }) => ({ ...p, osmType: p.osm_type, osmId: p.osm_id, kind: p.osm_key, value: p.osm_value })),
    );
  } catch (error) {
    if (!signal.aborted) photonIsDown = true;
    throw error;
  }
}

/**
 * The same map data from OpenStreetMap's own search. Its rules forbid searching while someone types,
 * so this only ever runs when the user taps "Search the map".
 */
export async function lookUpPlace(query: Query): Promise<Suggestion[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    q: query.place ? `${query.subject}, ${expandPlace(query.place)}` : query.core,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '8',
    'accept-language': 'en',
  }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`OpenStreetMap answered ${response.status}`);
  const data = (await response.json()) as {
    name?: string;
    osm_type: string;
    osm_id: number;
    category: string;
    type: string;
    address?: { city?: string; town?: string; village?: string; state?: string; country?: string };
  }[];
  const found = scorePlaces(
    query,
    data.map((p) => ({
      name: p.name,
      osmType: p.osm_type[0].toUpperCase(),
      osmId: p.osm_id,
      kind: p.category,
      value: p.type,
      city: p.address?.city ?? p.address?.town ?? p.address?.village,
      state: p.address?.state,
      country: p.address?.country,
    })),
  );
  // Asked for by hand, so show what came back even when the wording differs.
  return found.map((suggestion) => ({ ...suggestion, score: Math.max(suggestion.score, 0.6) }));
}
