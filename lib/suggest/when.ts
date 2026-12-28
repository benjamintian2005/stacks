/** A stretch of days someone mentioned, inclusive, as yyyy-mm-dd. A single day has from === to. */
export type When = {
  from: string;
  to: string;
  /** The words that said so, as typed. */
  phrase: string;
  /** A day or month without a year. It is read as the latest one, but an earlier year is possible. */
  anyYear?: true;
};

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTH = `(${MONTHS.map((m) => (m === 'may' ? m : `${m.slice(0, 3)}(?:${m.slice(3)})?`)).join('|')}|sept)\\.?`;
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const YEAR = '((?:19|20)\\d{2})';

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const monthNumber = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.slice(0, 3))) + 1;

export function shiftDay(day: string, by: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

function realDay(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && m <= 12 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? iso(y, m, d) : null;
}

/** Finds a date in everyday wording. Without a year it means the last time that day came around. */
export function parseWhen(text: string, today: string): When | null {
  const input = text.toLowerCase();
  const thisYear = Number(today.slice(0, 4));
  const find = (pattern: string) => input.match(new RegExp(`(?<![\\w/])${pattern}(?![\\w/])`));

  const single = (match: RegExpMatchArray, m: number, d: number, year?: string): When | null => {
    let y = year ? Number(year.length === 2 ? `20${year}` : year) : thisYear;
    if (!year && iso(y, m, d) > today) y -= 1;
    const day = realDay(y, m, d);
    return day ? { from: day, to: day, phrase: match[0], ...(year ? {} : { anyYear: true as const }) } : null;
  };
  const range = (match: RegExpMatchArray, from: string, to: string): When => ({ from, to, phrase: match[0] });

  let match = find(`${YEAR}-(\\d{2})-(\\d{2})`);
  if (match) return single(match, Number(match[2]), Number(match[3]), match[1]);

  match = find('(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?');
  // "9/11 memorial" is a place, not a day out in September.
  if (match && match[0] !== '9/11') {
    const found = single(match, Number(match[1]), Number(match[2]), match[3]);
    if (found) return found;
  }

  match = find(`(?:on )?${MONTH} ${DAY}(?:,? ${YEAR})?`);
  if (match) {
    const found = single(match, monthNumber(match[1]), Number(match[2]), match[3]);
    if (found) return found;
  }
  match = find(`(?:on )?(?:the )?${DAY} (?:of )?${MONTH}(?:,? ${YEAR})?`);
  if (match) {
    const found = single(match, monthNumber(match[2]), Number(match[1]), match[3]);
    if (found) return found;
  }

  match = find(`(?:in )?${MONTH},? ${YEAR}`) ?? find(`(?:in|last|this) ${MONTH}`);
  if (match) {
    const m = monthNumber(match[1]);
    let y = match[2] ? Number(match[2]) : thisYear;
    if (!match[2] && iso(y, m, 1) > today) y -= 1;
    const month = range(match, iso(y, m, 1), shiftDay(m === 12 ? iso(y + 1, 1, 1) : iso(y, m + 1, 1), -1));
    return match[0].startsWith('in ') && !match[2] ? { ...month, anyYear: true } : month;
  }

  match = find("on (?:christmas(?: day)?|xmas)|christmas day");
  if (match) return single(match, 12, 25);
  match = find('(?:on )?christmas eve');
  if (match) return single(match, 12, 24);
  match = find("(?:on )?new year'?s? eve|nye");
  if (match) return single(match, 12, 31);
  match = find("(?:on )?new year'?s? day");
  if (match) return single(match, 1, 1);
  match = find('on halloween');
  if (match) return single(match, 10, 31);
  match = find('(?:on )?(?:the )?(?:4th|fourth) of july');
  if (match) return single(match, 7, 4);

  match = find('today|tonight|this (?:morning|afternoon|evening)|just now');
  if (match) return range(match, today, today);
  match = find('yesterday|last night');
  if (match) return range(match, shiftDay(today, -1), shiftDay(today, -1));

  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  match = find('(?:last|this|over the|this past) weekend');
  if (match) {
    const sunday = shiftDay(today, -weekday);
    return range(match, shiftDay(sunday, -2), sunday);
  }
  match = find(`(?:last|on|this past) (${WEEKDAYS.join('|')})(?: night)?`);
  if (match) {
    const back = (weekday - WEEKDAYS.indexOf(match[1]) + 7) % 7 || 7;
    return range(match, shiftDay(today, -back), shiftDay(today, -back));
  }
  match = find('last week');
  if (match) return range(match, shiftDay(today, -13), today);

  match = find('(?:in |over )?(?:the )?(last|this|past) (spring|summer|fall|autumn|winter)');
  if (match) {
    const start = { spring: 3, summer: 6, fall: 9, autumn: 9, winter: 12 }[match[2] as 'spring' | 'summer' | 'fall' | 'autumn' | 'winter'];
    const y = iso(thisYear, start, 1) > today ? thisYear - 1 : thisYear;
    const end = start === 12 ? iso(y + 1, 3, 1) : iso(y, start + 3, 1);
    return range(match, iso(y, start, 1), shiftDay(end, -1));
  }

  match = find('last year');
  if (match) return range(match, iso(thisYear - 1, 1, 1), iso(thisYear - 1, 12, 31));
  match = find(`(?:in |back in )?${YEAR}`);
  if (match) return range(match, `${match[1]}-01-01`, `${match[1]}-12-31`);

  return null;
}

/** Whether a day falls in the stretch that was mentioned, in any year if none was given. */
export function isWithin(day: string, when: When): boolean {
  if (day >= when.from && day <= when.to) return true;
  return when.anyYear === true && day < when.from && day.slice(5) >= when.from.slice(5) && day.slice(5) <= when.to.slice(5);
}

/** Just the year was given, which often belongs to the name: "Coachella 2025", "2024 US Open". */
export function isWholeYear(when: When | null): boolean {
  return when !== null && when.from.endsWith('-01-01') && when.to.endsWith('-12-31');
}
