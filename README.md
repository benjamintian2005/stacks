# Stacks

Log the things you go and do (a World Cup match, a concert, a hike, a meal, an album), say whether you liked
them, and pit them against each other. Your picks work out a score for everything, and every known thing has a
page with what everyone, the people you follow and the people near you made of it.

Live at **https://stacks-mu-seven.vercel.app**.

## Technology stack

- **Frontend/Backend**: Next.js (App Router) + TypeScript (strict) + Tailwind CSS 4
- **Auth**: Clerk
- **Database**: Prisma + Neon Postgres (via the `@prisma/adapter-neon` driver adapter)
- **Photo storage**: Vercel Blob (client-side direct upload via `@vercel/blob/client`)
- **Hosting**: Vercel — Neon Postgres and Clerk both provisioned through the Vercel Marketplace

Mutations go through Server Actions (`lib/actions/*.ts`); data reads happen directly in Server Components.
There's no separate REST/GraphQL API layer, except `app/api/upload/route.ts`, which issues short-lived
client-upload tokens for Vercel Blob, and `app/api/suggest`, which answers as you type.

## Try it on your own computer

No accounts or cloud services needed:

```bash
npm install
npm run local         # http://localhost:3000, this computer only
npm run local:phone   # also reachable from a phone on the same Wi-Fi, at the "Network" address it prints
```

This uses one built-in user, a Postgres database in `.local/db` and photos in `.local/photos`. Delete `.local`
to start over. There is no sign-in, so while `local:phone` is running, anyone on the same Wi-Fi can open it.
Local mode refuses to start in a production build or on Vercel.

## On an iPhone

Open the deployed site in Safari, tap Share, then **Add to Home Screen**. It gets its own icon and opens full
screen like an app. No App Store or Apple developer membership involved.

## Setting up the hosted version

```bash
npm install

vercel link                     # link this directory to your Vercel project
vercel integration add neon     # provisions Postgres, injects DATABASE_URL etc.
vercel integration add clerk    # provisions auth, injects Clerk keys
# Create a Blob store at https://vercel.com/dashboard/stores and connect it to this project
# (injects BLOB_READ_WRITE_TOKEN)
vercel env pull .env.local

npx prisma migrate deploy       # creates or updates the tables in Neon; run it again after pulling new migrations
npm run dev
```

`prisma.config.ts` points Migrate at `DATABASE_URL_UNPOOLED` (Neon's direct, non-pooled connection —
required for migrations); the running app itself uses the pooled `DATABASE_URL` via the Neon driver adapter
in `lib/db.ts`.

## Scope

- **Auth & profiles**: Clerk sign-in/sign-up, first-login username picker (`app/welcome`), route protection
  via `proxy.ts` (Next 16's renamed middleware).
- **Logging** (`/log`): type what you did in your own words and it is matched to a known thing, with its date and
  place filled in when those are known. A sure match replaces your text once you move on, and "Use my words" undoes
  it. Then whether you liked it, plus optional words and photos.
- **Ranking**: nobody types a number. You say "liked it", "it was fine" or "didn't like it", then answer "which did
  you like more?" against things you felt the same about, whatever kind they are. Halving the list each time, 31
  rivals take 5 questions. The place in your ranking decides the score: 6.7 to 10 for things you liked, 3.4 to 6.6
  for fine, 0 to 3.3 for the rest. The rules are in `lib/ranking.ts`.
- **Home** (`/`): posts from people you follow, people near you, or everyone.
- **Things** (`/thing/[key]`): one page per known thing, with average scores (one vote per person), how many liked
  it, how often it won a matchup, and what people said. Concert nights also count towards their tour.
- **Search** (`/search`): things people rated, people, your own entries, and anything new to log. Typos are fine.
- **Near you**: only for people who picked a city in Settings, and only shows others who did. The city's centre is
  stored rounded to about 10 km, and "near" means within about 50 miles.
- **Your own words stay with your people**: an entry that isn't a known thing shows on your profile and to your
  followers, never in "Near you", in "Everyone" for strangers, or in other people's search.
- **Social**: follow/unfollow, likes and comments.
- **Profiles** (`/u/[username]`): someone's ranking, best first, and their posts.
- **Where matches come from** (`lib/suggest`): things you or anyone else logged before; every men's World Cup match since 1990
  ([openfootball](https://github.com/openfootball/worldcup.json), public domain, stored in this repo); and these
  free services that need no key:
  - ESPN's schedules for single games: NBA, WNBA, NFL, MLB, NHL, college football and basketball, and soccer. This is
    ESPN's own public data service but not an official API, so it could change without notice. Our server asks it.
    Team names live in `lib/suggest/data/teams.json`; refresh them with `node scripts/update-teams.mjs`.
  - Wikipedia for movies, shows, books, albums, games, artists, landmarks and events, and for the dates of concert
    tours, read from the tables in tour articles.
  - OpenStreetMap for restaurants and places, through [Photon](https://photon.komoot.io) while typing and Nominatim
    when you tap "Search the map" (its rules don't allow searching while someone types).

  Wikipedia and OpenStreetMap are called from the browser, so what you type in the title box is sent to them.
- `loading.tsx` skeletons on the data-heavy routes (feed, experience detail, profile) so navigation doesn't
  show a blank page while Prisma queries resolve.

Known gaps, by design (not oversights):
- Exact concert nights are only known for tours with a Wikipedia article. Otherwise it is "Artist live" plus a place.
- No logged-out browsing — every route except `/sign-in`, `/sign-up`, and `/welcome` requires a session.
- No avatar/banner upload UI (would reuse the same Vercel Blob upload path as experience photos).
- Clerk is still running in development mode (test API keys) — a production Clerk instance needs a
  verified custom domain.

## Testing

```bash
npm run lint
npm run build   # tsc + next build
npm test        # vitest
```
