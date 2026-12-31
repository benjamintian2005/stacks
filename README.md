# Stacks

Stack what you did ("went skydiving in Monterey", "just finished Project Hail Mary"), and see who else did exactly
that. Every experience has a page: how many people did it, which of them you follow or live near you, and what they
thought. Pit your own experiences against each other and your picks work out a score for each of them.

Live at **https://stacks-mu-seven.vercel.app**.

## Technology stack

- **Frontend/Backend**: Next.js (App Router) + TypeScript (strict) + Tailwind CSS 4
- **Auth**: Clerk
- **Database**: Prisma + Neon Postgres (via the `@prisma/adapter-neon` driver adapter)
- **Photo storage**: Vercel Blob (client-side direct upload via `@vercel/blob/client`)
- **Hosting**: Vercel — Neon Postgres and Clerk both provisioned through the Vercel Marketplace

Mutations go through Server Actions (`lib/actions/*.ts`); data reads happen directly in Server Components.
There's no separate REST/GraphQL API layer, except `app/api/upload/route.ts`, which issues short-lived
client-upload tokens for Vercel Blob, `app/api/suggest` and `app/api/people`, which answer as you type, and
`app/api/activity`, which counts what is new.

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
npx web-push generate-vapid-keys   # for notifications; add the private key with the next line
vercel env add VAPID_PRIVATE_KEY production
vercel env pull .env.local

npx prisma migrate deploy       # creates or updates the tables in Neon; run it again after pulling new migrations
npm run dev
```

`prisma.config.ts` points Migrate at `DATABASE_URL_UNPOOLED` (Neon's direct, non-pooled connection —
required for migrations); the running app itself uses the pooled `DATABASE_URL` via the Neon driver adapter
in `lib/db.ts`.

## Scope

- **Auth**: Clerk sign-in/sign-up, a first step to choose a username and picture (`app/welcome`), route protection
  via `proxy.ts` (Next 16's renamed middleware).
- **What is stackable** (`lib/suggest/stackable.ts`): it has to pass three tests. It is finished, so you can say "I did
  it". A stranger could say it too, because they did the same or were there as well. And you would have an opinion about
  it. "Learning guitar" fails the first, "Dan's birthday" the second and "brushed my teeth" the third. Then the app says why
  and offers the closest thing that passes: a guitar lesson, a birthday party. When it can't tell, it lets you through.
- **Stacking** (`/log`): type what you did in your own words. It becomes a sentence, "Sam went skydiving in
  Monterey", with the date and place filled in when those are known. "Jumped out of a plane" and "went skydiving" end
  up on the same page. "Use my words" undoes a match. Then whether you liked it, plus optional words and photos.
- **Working out what you did**, in this order:
  1. What people stacked before, the word bank, and the free catalogs listed under "Where matches come from". The word
     bank is about 1,550 things people do, with some 4,400 ways to say them (`lib/suggest/bank`, one line each). All of them
     pass the three tests, and matching them needs no AI.
  2. If that leaves doubt, a small AI model gets the words and the best matches (`lib/suggest/understand.ts`). It
     picks one of them, names something to look up (which only counts if the search finds it), names an activity in
     plain words, or says it can't tell. It can't invent a catalog entry. It also applies the three tests.
  3. Otherwise your own words start a new page, and the next person who does the same joins it. Once the AI has said it
     passes, it is suggested to everybody, so the bank grows by itself.
- **Look**: Stacks is a stack of printed photos. A post is a print with the date in the corner, and one more print under it
  for everybody else who did the same (up to four). Every card carries its own words: who did what, and the score, are
  written on the edge below the photo. Tap the photo to turn it over: the note, comments and likes are on the back.
  One size of plain lettering, no icons, one button at the bottom. The parts are `Print`, `Pile`, `Flip`, `Caption` and
  `Line` in `components/`, the colours are in `app/globals.css`. The date is set in
  [DSEG7](https://github.com/keshikan/DSEG) (SIL Open Font License, see `app/fonts`). The treehouse in the app icon was
  photographed by Stefano Ferrario (CC0).
- **Ranking**: nobody types a number. You say "liked it", "it was fine" or "didn't like it", then answer "which did
  you like more?" against things you felt the same about, whatever kind they are. Halving the list each time, 31
  rivals take 5 questions. The place in your ranking decides the score: 6.7 to 10 for things you liked, 3.4 to 6.6
  for fine, 0 to 3.3 for the rest. The rules are in `lib/ranking.ts`.
- **Home** (`/`): posts from people you follow, people near you, or everyone.
- **Experiences** (`/thing/[key]`): one page each, with everyone's photos of it side by side, how many people did it and
  how many of them liked it. An activity has one page for the whole world, which you can narrow to a place. A game or concert night has its own, and concert nights also count towards their tour.
- **Want to do** (on every profile, `lib/wants.ts`): type a plan ("swim with manatees"), or tap "Want to do" on the page
  of an experience. Plans are put in the past tense first (`lib/suggest/wish.ts`), so "build a treehouse"
  leads to the page of those who built one. Pages show who wants to do it, lists show how many others do, and stacking
  something takes it off your list.
- **Search** (`/search`): what people did, people, and anything new to stack. Typos are fine.
- **Near you**: only for people who picked a city in Settings, and only shows others who did. The city's centre is
  stored rounded to about 10 km, and "near" means within about 50 miles.
- **Everything is public** to anyone signed in, whatever you type, except between people who blocked each other.
- **Profiles** (`/u/[username]`): a pile with your best photo on top, or another one you choose, then the ranking (best
  first) and the want to do list. On the back of the photo: your name, bio, link, city, followers and following. Capitals in a username don't matter,
  in links or when somebody picks one.
- **Social**: follow, like, comment, reply, share. "@sam" in a post, comment or bio links to Sam, and Sam hears about it.
  You can edit the words, place and date of your posts, and delete your own comments and any comment on your posts.
- **Activity** (`/activity`, `lib/notifications.ts`): who liked, commented, mentioned you, followed you, or did something
  you did. That last one goes to everybody who did it while they are 20 or fewer, and after that only to those who follow
  the person. Taking back a like or a follow takes back its line too.
- **Notifications on phones** (`lib/push.ts`, `lib/phone.ts`, `public/sw.js`): everything in Activity also reaches the phones of
  people who turned it on, under Activity or Edit profile. It is standard web push, delivered for free by Apple, Google,
  Mozilla or Microsoft, and encrypted on the way. iPhones need iOS 16.4 and Stacks on the Home Screen. A like that is taken back
  and given again isn't sent twice, likes on one post share one line, and moderators hear about the first report on something. Signing out stops
  them on that phone. It needs `VAPID_PRIVATE_KEY` (see `.env.example`); without it the app doesn't offer them.
- **Blocking**: "More" on a profile, post or comment. The two stop seeing each other's profile, posts, comments, likes and
  mentions, and stop following each other. What the blocked person left under your posts is deleted, because everybody else
  would still see it. They aren't told. Undo it under Edit profile. Totals like "12 people went skydiving" still count both.
  Every query that shows people has to use `visibleTo` in `lib/safety.ts`.
- **Reporting**: in the same menu. Reports keep what it said at the time, so editing or deleting it doesn't help. Moderators
  find them under Activity (`/reports`) and can delete a post or comment, suspend the person, or let it be. Nobody sees a
  suspended person or anything they made, and they can't use Stacks until they are let back in. Moderators are people
  with `isModerator` in the `Profile` table. There is no button for that. The migration that added it made the first person to
  join one; on a new database, set it yourself after signing up:
  `UPDATE "Profile" SET "isModerator" = true WHERE "username" = '…';`
- **Where matches come from** (`lib/suggest`): things you or anyone else stacked before; every men's World Cup match since 1990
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
- **The AI step** runs through [Vercel's AI Gateway](https://vercel.com/docs/ai-gateway), signed in as the Vercel project
  itself, so there is no key to set up. Only what you typed, today's date and the matches are sent, not who you are, and
  the gateway is told not to use providers that train on it. Set `AI_MODELS` (comma separated, best first) to change the
  models. On a free Vercel account it uses the free monthly credit and only certain models, each with a limit of a few
  requests a minute. When a model is busy the next one is tried. Answers are kept for a week, and one person can use 200 a
  day. Without AI, for example on your own computer without a Vercel token, everything else keeps working.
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
