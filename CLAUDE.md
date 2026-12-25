# Tanks at Teatime

A top-down tank battle for 2 to 4 phones held upright, played in the browser and hosted on Cloudflare.

## Read first

- `docs/design.md`: rules, modes, screens and numbers. It wins over the mock-up when they differ.
- `docs/build-m1-m4.md`: what M1 to M4 had to deliver. Done; see `docs/progress.md` for results, decisions and known problems.
- `public/mockup/index.html`: the playable mock-up the owner tried and liked. Its feel, Arcade look, maps and tuning are the reference. It opens in Arcade; ignore its other two styles. Its first script holds rules only, with no drawing.

## Ground rules

- Keep the rules in `src/game/`, with no DOM, timers, `Math.random` or `Date`. Pass in time and a seeded random source, so the phone, the server and the tests all run the same code and get the same result.
- The server decides every hit, kill and win. Phones send only steering and fire.
- Original name, art, maps and sound only. Never copy Namco's sprites, maps, music or the words "Battle City".
- Player-facing text is short, plain British English, kept in one file so it can be translated later. The game's name appears in that file once and is read from there everywhere, because it may still change before launch.
- A group's own room (`isOurs` in `src/net/protocol.ts`) is for J Games Library; see `docs/design.md`. This game must never call the library or wait for it. Keep `Library` in `src/worker.ts` to its one method, because the library can call every method in it.
- Rooms with a code and solo play must stay as they are. `scripts/compare.ts` proves it against an older copy.
- Prefer few dependencies. Use `wrangler` for Cloudflare; ignore its suggestion to install `cf`.

## Commands

- `npm run dev`: run the site and rooms locally
- `npm test`: automated tests
- `npm run check`: type check
- `npm run build`: makes `dist`, which is what gets deployed. It also runs after `npm install`.
- `docs/progress.md` lists the longer checks for fairness, online play, screens and speed

## Working in a cloud session

- Chrome is at `/usr/bin/google-chrome`. Drive it with `playwright-core`; do not download browsers.
- The session cannot reach Cloudflare. Never run `wrangler deploy` or `wrangler preview`, and never ask for a Cloudflare token. Pushing a branch makes Cloudflare build it.
- Work on a branch, never on `main`. Merging to `main` puts the game on the public address, and only the owner does that.
- Commit and push after each milestone, and whenever a long stretch of work is safe to keep.
- Bindings are not inherited by branch test addresses. Any new binding in `wrangler.jsonc` also goes in its `previews` block.
