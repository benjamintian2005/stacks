import { wholeTourKey } from './link';
import { isActivity, nameOf } from './verbs';

/**
 * Pages are named after what people did ("built a treehouse"), but wishes are typed as "build a treehouse".
 * Putting the wish in the past tense first lets everything that understands the one understand the other.
 */
const WISH =
  /^(?:(?:so|just|really|finally|someday|one day)\s+)*(?:i(?:['’]d| would)\s+(?:really\s+)?(?:like|love)\s+to|(?:i(?:['’]ve| have)?\s+)?(?:(?:really|always)\s+)*(?:want(?:ed)? to|wanna|gotta|need to|hope to|plan to))\s+(?=\S)/i;

const pairs = (list: string) => list.trim().split(/\s+/).map((pair) => pair.split(':') as [string, string]);
/** Hardly ever the start of a name. */
const PAST = new Map(pairs(`go:went see:saw visit:visited hike:hiked climb:climbed read:read watch:watched try:tried attend:attended
  explore:explored tour:toured learn:learned swim:swam finish:finished meet:met build:built fly:flew cook:cooked bake:baked paint:painted
  listen:listened surf:surfed ski:skied skydive:skydived camp:camped travel:traveled volunteer:volunteered`));
/** These start names as well, like "Eat Pray Love" and "Run Lola Run", so they need "a", "at" or something like it next. */
const PAST_BEFORE_SMALL_WORD = new Map(pairs(`eat:ate take:took get:got run:ran ride:rode drive:drove make:made catch:caught hold:held feed:fed
  jump:jumped win:won write:wrote sing:sang do:did have:had play:played give:gave spend:spent sleep:slept walk:walked throw:threw
  bike:biked cross:crossed buy:bought grow:grew dive:dove sail:sailed touch:touched drink:drank host:hosted join:joined dance:danced stay:stayed
  rescue:rescued deliver:delivered plant:planted raise:raised teach:taught fight:fought break:broke ring:rang stand:stood shoot:shot fix:fixed
  restore:restored perform:performed compete:competed complete:completed adopt:adopted milk:milked hug:hugged kiss:kissed race:raced`));
const SMALL_WORD = /^\S+\s+(?:an?|the|my|our|some|at|in|on|to|with|from|through|across|around|up|down|over|off|under|into|\d+)\s/i;

/** "I want to build a treehouse" without the wanting: "build a treehouse". */
export const withoutWanting = (text: string) => text.trim().replace(WISH, '');

/** "I want to build a treehouse" as if it had happened: "built a treehouse". */
export function asDone(text: string): string {
  const wish = withoutWanting(text);
  const [first, ...rest] = wish.split(/\s+/);
  if (rest.length === 0) return wish;
  const past = PAST.get(first.toLowerCase()) ?? (SMALL_WORD.test(wish) ? PAST_BEFORE_SMALL_WORD.get(first.toLowerCase()) : undefined);
  return past ? [past, ...rest].join(' ') : wish;
}

const PRESENT = new Map([...PAST, ...PAST_BEFORE_SMALL_WORD].map(([present, past]) => [past, present]));

/** The name of a page as a plan: "built a treehouse" is "Build a treehouse", "skydiving" stays "Skydiving". */
export function planName(key: string, title: string): string {
  if (!isActivity(key)) return title;
  const [first, ...rest] = title.split(' ');
  const present = rest.length > 0 ? PRESENT.get(first.toLowerCase()) : undefined;
  return nameOf(key, present ? [present, ...rest].join(' ') : title);
}

/** One match or one concert night is over once people log it. Everything else can still be done. */
export const canStillDo = (key: string) => !/^(?:game|worldcup):/.test(key) && wholeTourKey(key) === null;
