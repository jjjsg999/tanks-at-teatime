# Progress: M1 to M4

All four milestones are built and every proof passes on the final code. What nobody has done yet is play it on real phones. That is the next step, and the guide is at the end.

## Results

### M1 Solid game

| Proof | Result |
| --- | --- |
| Tests cover movement, corners, every tile, shells, the firing limit, bases, power-ups, respawns, sudden death and every way to win | PASS: 54 tests |
| The same seed and steering give the same match | PASS |
| 200 computer-only matches for each player vs player mode, on both map sizes | PASS: all finish. With four equal tanks each side wins 19% to 32%; with two sides, 45% to 56% |
| Screens at 375 x 553 and 393 x 736 have no cut-off or overlapping parts; 2 and 8 are easy to tell apart | PASS: 70 screen checks, and every picture looked at |
| Rapid tapping never fires more than holding | PASS: 12 shells in ten seconds online, either way |

### M2 Online rooms

| Proof | Result |
| --- | --- |
| Every player vs player mode with 2, 3 and 4 phones, at 0 and 150 ms | PASS: 36 of 36 matches, same winner and scores on every phone |
| Your own tank stays smooth | At 150 ms, 99% of corrections are under 0.4 of a half tile |
| Firing every tick, false positions, broken and out-of-order messages gain nothing | PASS |
| Dropping and returning, host leaving, full room, wrong code, taken colour | PASS: same tank back, and a clear message for each |
| Two Chrome windows join by code and finish a match | PASS |
| An empty room stops running | PASS, after 30 seconds |

It was also played on Cloudflare's own servers from a branch test link: 30.0 steps and 20 updates a second, 99% of updates within 86 ms, and an 8 ms round trip.

### M3 Co-op campaign

Computer players standing in for people, 100 matches for each cell. The three numbers are 1, 2 and 3 players.

| Stage | Whole arena | Large map |
| --- | --- | --- |
| 1 Hold | 91%, 94%, 91% | 91%, 96%, 87% |
| 2 Shootout | 86%, 86%, 92% | 88%, 94%, 91% |
| 3 Siege | 80%, 89%, 81% | 74%, 87%, 79% |
| 4 Hold | 76%, 74%, 81% | 82%, 80%, 84% |
| 5 Shootout | 67%, 59%, 66% | 91%, 78%, 71% |
| 6 Siege | 58%, 58%, 50% | 54%, 59%, 67% |
| 7 Hold | 54%, 54%, 56% | 46%, 58%, 57% |
| 8 Shootout | 44%, 45%, 53% | 46%, 52%, 50% |
| 9 Siege | 50%, 35%, 37% | 38%, 45%, 55% |

- PASS: every stage can be cleared by every team size. Stage 1 is won at least 80% of the time, and stage 9 between 25% and 60%.
- PASS: three online phones cleared stages 1 to 3 in a row, with a loss and retry.
- PASS: the phone remembers the furthest stage reached.

### M4 Ready to share

| Proof | Result |
| --- | --- |
| Flooding a room, and opening rooms quickly from one address | PASS: the flooding phone is cut off and the 21st room in ten minutes is refused, while a normal match elsewhere keeps 20 updates a second |
| Ten minutes of four-player play | 18,936 messages with everyone tapping Fire non-stop |
| Drawing with six tanks and explosions | PASS: 60 frames a second in the whole arena, 58 with the follow camera, on a computer with no graphics chip |

**Free play a day:** the Workers Free plan's 100,000 requests, at 20 incoming messages a request, allow about **17 hours** of one four-player room a day. Two rooms at once use it twice as fast. When it runs out, the game says so and solo play still works.

## Decisions made along the way

- **Four-minute limit.** Careful players could hold out for ever after sudden death. Player vs player now ends at 4:00 and most kills wins. A tie waits up to a minute for a deciding kill, then goes to the side that lost fewest tanks.
- **Stand-offs break by themselves.** Two tanks holding Fire nose to nose cancelled each other out for ever. When shells collide, each gun is now jolted by up to 0.3 seconds. Stand-offs last about 3 seconds.
- **The host picks the map view for the room**, because the follow camera uses a bigger map. Each player picks their own steering.
- **Computer tanks have teatime names** (Scone, Bun, Tart), because "CPU 2 2" on the score strip was confusing. In player vs player they take a spare colour; grey is kept for campaign enemies.
- **Enemy sharpness is set for each stage and team size** by `scripts/tune.ts`, so one player isn't swamped and three aren't bored.
- **Solo play runs the same room code on the phone**, so solo and online can't drift apart. It needs no connection once the page has loaded.
- **Room codes have no vowels**, so they never spell a word.

## Known problems and things not tested

- Not yet tried on a real iPhone or Android phone: thumb feel, sound, keeping the screen on, and adding to the home screen.
- The link preview picture points at the public address, so it appears in chats only after merging.
- If Cloudflare restarts a room mid-match, that match is lost and players see "That room has closed".
- Difficulty is tuned against computer players. Real people may find it easier or harder.

## Playtest guide

1. Open https://claude-m1-m4-tanks-at-teatime.jjjsg999.workers.dev on every phone. It always has the latest version of this branch. Use Safari on iPhone and Chrome on Android.
2. Type a name and pick a colour. One person taps **Host a game**; the others scan the QR code.
3. Play these, about 20 minutes in all:
   - Free-for-all, Smash bases, Whole arena
   - 2 v 2, Last tank, Follow camera
   - Co-op, stages 1 to 3
   - Lock one phone mid-match, unlock it, and see that it returns to the same tank
4. Adding `?lag=150` to the address before hosting or joining shows how Singapore to Hong Kong might feel, or worse.

**Five questions**

1. Did steering do what your thumb meant? D-pad or thumbstick?
2. Did the 0.6-second reload feel right, too slow or too fast?
3. Which map view was more fun?
4. Was co-op too easy, about right or too hard, and at which stage?
5. Did anything lag, jump or feel unfair?

## Running the checks again

| Command | What it checks |
| --- | --- |
| `npm test` | Rules, rooms and each phone's view |
| `node scripts/run.mjs scripts/balance.ts` | Fairness and campaign difficulty |
| `node scripts/run.mjs scripts/online.ts modes` | Every online mode. Also `abuse`, `coop` and `session` |
| `node scripts/run.mjs scripts/screens.ts` | Two phones from link to result, with pictures in `proofs/` |
| `node scripts/run.mjs scripts/frames.ts` | Drawing speed |
