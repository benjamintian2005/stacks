import type { Category } from '@/lib/categories';
import type { Query } from './query';
import { placeLabel, scoreText } from './text';
import type { Suggestion } from './types';
import { didKey, typedVerb } from './verbs';

/**
 * Common things people do, so that the usual wordings meet on one page at once and without asking the AI.
 * One per line: kind, verb, name as it reads in a sentence, then other ways to say it. Anything missing
 * still works: it gets its page from the AI or from the first person's own words.
 */
const LIST = `
OUTDOORS|went|skydiving|parachuting, tandem skydive, skydive, jumped out of a plane, jumping out of a plane, jump out of a plane
OUTDOORS|went|indoor skydiving|ifly
OUTDOORS|went|bungee jumping|bungee, bungee jump
OUTDOORS|went|cliff jumping|jumped off a cliff, cliff diving
OUTDOORS|went|base jumping|
OUTDOORS|went|paragliding|
OUTDOORS|went|hang gliding|
OUTDOORS|went|parasailing|
OUTDOORS|went|ziplining|zip lining, zipline, zip line
OUTDOORS|went|shark cage diving|shark diving, cage diving, cage diving with sharks, diving with sharks, swam with sharks, swimming with sharks
OUTDOORS|went|scuba diving|scuba, scuba dive
OUTDOORS|went|snorkeling|snorkelling, snorkel
OUTDOORS|went|freediving|free diving
OUTDOORS|went|surfing|surf lesson, surfed, surf
OUTDOORS|went|kayaking|kayaked, kayak
OUTDOORS|went|canoeing|canoe
OUTDOORS|went|paddleboarding|paddle boarding, stand up paddle, sup
OUTDOORS|went|white water rafting|whitewater rafting, river rafting, rafting
OUTDOORS|went|sailing|sailed
OUTDOORS|went|jet skiing|jet ski, jetski
OUTDOORS|went|wakeboarding|
OUTDOORS|went|whale watching|saw whales, whale watch
OUTDOORS|went|swimming with dolphins|swam with dolphins, dolphins
OUTDOORS|went|fishing|deep sea fishing
OUTDOORS|went|swimming|swam
OUTDOORS|went|skinny dipping|
OUTDOORS|went|cold plunging|cold plunge, ice bath, polar plunge, polar bear plunge
OUTDOORS|went|camping|camped, camping trip
OUTDOORS|went|backpacking|backpacking trip
OUTDOORS|went|hiking|a hike, hike
OUTDOORS|went|rock climbing|outdoor climbing, lead climbing
OUTDOORS|went|bouldering|climbing gym, indoor climbing
OUTDOORS|went|ice climbing|
OUTDOORS|went|mountain biking|
OUTDOORS|went|horseback riding|horse riding, rode a horse
OUTDOORS|went|skiing|skied, ski trip
OUTDOORS|went|snowboarding|snowboarded
OUTDOORS|went|cross-country skiing|nordic skiing
OUTDOORS|went|snowshoeing|
OUTDOORS|went|sledding|
OUTDOORS|went|dog sledding|dogsledding
OUTDOORS|went|ice skating|
OUTDOORS|went|foraging|mushroom hunting, mushroom foraging
OUTDOORS|went|stargazing|star gazing
OUTDOORS|saw|the northern lights|northern lights, aurora borealis, aurora
OUTDOORS|saw|a total solar eclipse|total eclipse, solar eclipse
OUTDOORS|took|a hot air balloon ride|hot air balloon, hot air ballooning, hot air balloon ride
OUTDOORS|took|a helicopter ride|helicopter, helicopter tour, helicopter ride
OUTDOORS|went on|a safari|safari
SPORTS|ran|a marathon|marathon, ran a marathon
SPORTS|ran|a half marathon|half marathon, ran a half marathon
SPORTS|ran|a 5k|5k, ran a 5k
SPORTS|ran|a 10k|10k, ran a 10k
SPORTS|did|a triathlon|triathlon, ironman
SPORTS|went|running|jogging, a run
SPORTS|went|cycling|bike ride, biking, bike riding
SPORTS|played|pickleball|
SPORTS|played|tennis|
SPORTS|played|golf|golfing
SPORTS|played|pickup basketball|pick up basketball
SPORTS|played|pickup soccer|pick up soccer
SPORTS|went|bowling|
SPORTS|went|roller skating|rollerskating, roller rink
SPORTS|went|skateboarding|
SPORTS|went|go-karting|go karting, go karts, gokarting
SPORTS|went|axe throwing|
SPORTS|went to|a shooting range|shooting range, gun range
SPORTS|did|archery|
SPORTS|did|yoga|yoga class
SPORTS|did|hot yoga|bikram yoga
SPORTS|did|pilates|pilates class
SPORTS|took|a boxing class|boxing class
SPORTS|did|brazilian jiu-jitsu|bjj, jiu jitsu, jiujitsu
MUSIC|sang|karaoke|karaoke night
MUSIC|went to|an open mic|open mic, open mic night
MUSIC|went to|a rave|rave
MUSIC|went|clubbing|nightclub, night club
STAGE|did|stand-up comedy|did stand up, performed stand up
GAMES|did|an escape room|escape room
GAMES|played|paintball|
GAMES|played|laser tag|
GAMES|played|mini golf|minigolf, putt putt
GAMES|went to|an arcade|arcade, barcade
GAMES|played|Dungeons & Dragons|dnd, d&d, dungeons and dragons
GAMES|did|trivia night|pub trivia, bar trivia, pub quiz, trivia
GAMES|played|poker|poker night
FOOD|went|wine tasting|winery tour, wine tour
FOOD|went on|a brewery tour|brewery tour, brewery crawl
FOOD|went on|a bar crawl|bar crawl, pub crawl
FOOD|took|a cooking class|cooking class
FOOD|took|a sushi making class|sushi making, sushi class
FOOD|went|apple picking|
FOOD|went|strawberry picking|berry picking
FOOD|had|an omakase|omakase
FOOD|had|hot pot|hotpot
FOOD|had|Korean barbecue|kbbq, korean bbq
OTHER|took|a pottery class|pottery class, pottery, ceramics class, wheel throwing, pottery wheel
OTHER|took|a painting class|painting class, paint and sip, sip and paint
OTHER|took|a dance class|dance class
OTHER|went|salsa dancing|salsa class, salsa night
OTHER|took|a glassblowing class|glass blowing, glassblowing, glassblowing class
OTHER|took|a flying lesson|flying lesson, flight lesson, flew a plane
OTHER|did|improv|improv class
OTHER|got|a tattoo|tattoo, first tattoo, got a tattoo
OTHER|got|a massage|massage
OTHER|went to|a spa|spa day, spa
OTHER|went to|an onsen|onsen, hot springs, hot spring, korean spa, jjimjilbang
OTHER|did|a meditation retreat|meditation retreat, silent retreat, vipassana
OTHER|went|thrifting|thrift shopping
OTHER|went to|a flea market|flea market
OTHER|went on|a road trip|road trip, roadtrip
OTHER|went on|a cruise|cruise
OTHER|took|a road test|driving test
OTHER|donated|blood|blood donation, gave blood
OTHER|volunteered at|an animal shelter|animal shelter
OTHER|went to|a hackathon|hackathon
OTHER|went to|a protest|protest
OTHER|went to|a wedding|wedding
OTHER|went to|a haunted house|haunted house
OTHER|went to|a drag show|drag show, drag brunch
OTHER|went to|a farmers market|farmers market
OTHER|studied|abroad|study abroad, studying abroad
`;

export type Activity = { key: string; category: Category; verb: string; name: string; also: string[] };

export const ACTIVITIES: Activity[] = LIST.trim()
  .split('\n')
  .map((line) => {
    const [category, verb, name, also] = line.split('|');
    return { key: didKey(name), category: category as Category, verb, name, also: also.split(',').map((a) => a.trim()).filter(Boolean) };
  });

const byKey = new Map(ACTIVITIES.map((activity) => [activity.key, activity]));
export const activityByKey = (key: string) => byKey.get(key);

/** Verbs for taking something in. After these, "Camping" is the TV series. */
const MEDIA_VERBS = ['watched', 'rewatched', 'binged', 'read', 'reread', 'finished', 'listened to', 'beat'];

/** "went camping" is about camping, not about the series called Camping. */
const HEAD_START = 0.06;

export function searchActivities(query: Query, limit = 3): Suggestion[] {
  const verb = typedVerb(query);
  if (verb && MEDIA_VERBS.includes(verb)) return [];
  // "swam with sharks" is more than swimming, so leaving out the company counts for a little less.
  const wordings: [string, number][] = [[query.own, 1], [query.subject, query.subject === query.own ? 1 : 0.92]];
  if (!query.place) wordings.push([query.full, 1]);
  return ACTIVITIES.map((activity): Suggestion => {
    const score = Math.max(...[activity.name, ...activity.also].flatMap((name) => wordings.map(([wording, weight]) => scoreText(wording, name) * weight)));
    return {
      key: activity.key,
      title: activity.name,
      verb: activity.verb,
      detail: query.place ? `Activity, in ${placeLabel(query.place)}` : 'Activity',
      category: activity.category,
      location: query.place ? placeLabel(query.place) : undefined,
      source: 'activity',
      // Only a really close match gets the advantage: "shark" alone shouldn't beat everything about sharks.
      score: score >= 0.85 ? score + HEAD_START : score * 0.9,
    };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
