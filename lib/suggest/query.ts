import { isWholeYear, parseWhen, type When } from './when';

/** "I went to the ... with Dan last night": everything around the thing itself. */
const LEAD = new RegExp(
  '^(?:(?:so|just|finally|also|today|yesterday|last night)\\s+)*' +
    '(?:(?:i|we|me and \\w+|\\w+ and i|my (?:friends?|family|wife|husband|partner|dad|mom|brother|sister)(?: and i)?)\\s+)?' +
    '(?:(?:just|finally|also|recently)\\s+)*' +
    '(?:(?:(?:went|go|going|been|got|gone)\\s+(?:to\\s+|on\\s+an?\\s+)?(?:go\\s+)?(?:(?:see|watch|try|eat at|visit|explore|(?:hike|hiking|climb|climbing)(?: up to| up| to| at| in| on)?)\\s+)?' +
    '|(?:see|saw|seen|seeing|watched|watching|attended|visited|visiting|did|tried|played|playing|read|reading|finished(?: reading| watching| playing| listening to)?|beat|heard|rode|riding|ran|(?:hiked|hiking|climbed|climbing)(?: up to| up| to| at| in| on)?|explored|toured|binged|rewatched|reread)\\s+' +
    '|(?:listened to|listening to|took an?|taking an?|took|got an?|ate at|ate|(?:had )?(?:dinner|lunch|brunch|drinks) at|(?:had )?breakfast at(?! tiffany)|had|trip to)\\s+))?',
  'i',
);

/** "swam with sharks in hawaii": the end of a companion is the place, if there is one. */
const WITH_ANYONE = /\s+with (?:my |the )?[\w' ]+?(?=\s+(?:at|@|in)\s|$)/i;
/** Only what can't be part of the thing itself: sharks can. */
const WITH_PEOPLE =
  /\s+with (?:(?:my|our|some) [\w' ]+?|(?:the )?(?:family|fam|friends|boys|girls|guys|kids|crew|team|roommates|coworkers))(?=\s+(?:at|@|in)\s|$)/i;
/** Not "at sunrise" or "in a tent". */
const PLACE = /^(.+?)\s+(?:at|@|in)\s+(?!(?:an?|my|our|(?:the )?(?:sunrise|sunset|night|midnight|dawn|dusk|noon|home|rain|snow|dark|morning|evening|afternoon))\b|\d+\s*[ap]m)(?:the\s+)?(.+)$/i;

export type Query = {
  /** What was typed, trimmed. */
  full: string;
  /** What was done, without the place, but with any company that might be part of it: "swam with sharks". */
  own: string;
  /** The same with the place, because it can be part of a name: "slept in a cabin in the woods". */
  whole: string;
  /** The lead-in that was taken off, in lower case: "i went to". */
  lead: string;
  /** Without the lead-in, the date and "with Dan". */
  core: string;
  /** The part before "at" or "in", when there is one: who or what, without where. */
  subject: string;
  place: string | null;
  when: When | null;
};

export function parseQuery(text: string, today: string): Query {
  const full = text.trim().replace(/\s+/g, ' ');
  const when = parseWhen(full, today);

  let core = full;
  if (when && !isWholeYear(when)) {
    const at = core.toLowerCase().indexOf(when.phrase);
    core = `${core.slice(0, at)} ${core.slice(at + when.phrase.length)}`.replace(/\s+/g, ' ').trim();
  }
  const lead = (core.match(LEAD)?.[0] ?? '').trim().toLowerCase();
  const said = core.replace(LEAD, '');
  const tidy = (text: string) => text.replace(/^(?:the|a|an|my)\s+(?=\S)/i, '').replace(/[\s,.!-]+$/, '').trim();
  core = tidy(said.replace(WITH_ANYONE, '')) || full;

  const split = core.match(PLACE);
  const own = tidy(said.replace(WITH_PEOPLE, '')) || full;
  return { full, lead, core, subject: split ? split[1] : core, place: split ? split[2] : null, own: own.match(PLACE)?.[1] ?? own, whole: own, when };
}
