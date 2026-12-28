import type { Category } from '@/lib/categories';
import type { Suggestion } from './types';
import { keywords, normalize, scoreText } from './text';

export type PhotonPlace = {
  name?: string;
  osm_type: string;
  osm_id: number;
  osm_key: string;
  osm_value: string;
  city?: string;
  state?: string;
  country?: string;
};

const FOOD = ['restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten', 'bakery'];
const NATURE = ['nature_reserve', 'park', 'beach_resort'];
const VENUES = ['theatre', 'cinema', 'arts_centre', 'nightclub', 'music_venue', 'stadium', 'sports_centre', 'marketplace', 'water_park', 'ice_rink'];
const SETTLEMENTS = ['city', 'town', 'village', 'island', 'borough', 'suburb', 'neighbourhood'];

function placeCategory({ osm_key: key, osm_value: value }: PhotonPlace): Category | null {
  if (FOOD.includes(value)) return 'FOOD';
  if (key === 'natural' || NATURE.includes(value) || value === 'national_park') return 'OUTDOORS';
  if (key === 'tourism' || key === 'historic' || VENUES.includes(value)) return 'PLACES';
  if (key === 'place' && SETTLEMENTS.includes(value)) return 'PLACES';
  return null; // roads, offices, plain buildings
}

export function placeToExperience(place: PhotonPlace): Omit<Suggestion, 'score'> | null {
  const category = placeCategory(place);
  if (!category || !place.name) return null;
  const location = [place.city, place.state, place.country].filter((part) => part && part !== place.name).slice(0, 2).join(', ');
  return {
    key: `osm:${place.osm_type}${place.osm_id}`,
    title: place.name,
    detail: [place.osm_value.replace(/_/g, ' '), location].filter(Boolean).join(' in '),
    category,
    location: location || undefined,
    source: 'places',
  };
}

/** OpenStreetMap search by Photon: free, no key, asks for fair use. Called from the browser. */
export async function searchPlaces(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({ q: keywords(query).join(' '), limit: '8', lang: 'en' }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Photon answered ${response.status}`);
  const data = (await response.json()) as { features: { properties: PhotonPlace }[] };

  const seen = new Set<string>();
  return data.features.flatMap(({ properties }) => {
    const experience = placeToExperience(properties);
    if (!experience) return [];
    const same = normalize(`${experience.title} ${experience.location ?? ''}`);
    if (seen.has(same)) return [];
    seen.add(same);
    const score = scoreText(query, experience.title, `${experience.location ?? ''} ${properties.country ?? ''}`);
    // Slightly behind an equally good article: "coachella" should mean the festival, not the city.
    return [{ ...experience, score: score * 0.97 }];
  });
}
