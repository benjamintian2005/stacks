# Stacks

Log the things you go and do (a World Cup match, a concert, a hike, a meal), rate them out of 10, and pit
them against each other until you know what the best thing you've ever done is.

Live at **https://stacks-mu-seven.vercel.app**.

## Technology stack

- **Frontend/Backend**: Next.js (App Router) + TypeScript (strict) + Tailwind CSS 4
- **Auth**: Clerk
- **Database**: Prisma + Neon Postgres (via the `@prisma/adapter-neon` driver adapter)
- **Photo storage**: Vercel Blob (client-side direct upload via `@vercel/blob/client`)
- **Hosting**: Vercel — Neon Postgres and Clerk both provisioned through the Vercel Marketplace

Mutations go through Server Actions (`lib/actions/*.ts`); data reads happen directly in Server Components.
There's no separate REST/GraphQL API layer, except `app/api/upload/route.ts`, which issues short-lived
client-upload tokens for Vercel Blob, and `app/api/suggest/route.ts`, which answers as you type.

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
  it. Then a rating, plus optional photos and a note.
- **Ranking**: the rating decides roughly where something lands in your stack; up to four "which was better?"
  matchups decide exactly where. `/versus` keeps asking about close neighbours. If the lower one wins, it moves
  to just above the one it beat. The rules are in `lib/ranking.ts`.
- **Your stack** (`/`): everything you've ranked, best first, or by date, filtered by kind.
- **Social**: follow/unfollow, a feed (`/feed`) of recent experiences from people you follow, likes and
  comments on experiences.
- **Profile browsing**: `/u/[username]` shows a user's bio and their logged experiences, with a follow
  button.
- **Where matches come from** (`lib/suggest`): things you logged before; every men's World Cup match since 1990
  ([openfootball](https://github.com/openfootball/worldcup.json), public domain, stored in this repo); Wikipedia;
  and OpenStreetMap places through [Photon](https://photon.komoot.io). The last two are free, need no key, and
  are called from the browser, so what you type in the title box is sent to them.
- `loading.tsx` skeletons on the data-heavy routes (feed, experience detail, profile) so navigation doesn't
  show a blank page while Prisma queries resolve.

Known gaps, by design (not oversights):
- Single games are only known for the World Cup. Other sports match the team ("New York Knicks game") or the event.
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
