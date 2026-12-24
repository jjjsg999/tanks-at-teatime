# Build M1 to M4

Work through the milestones in order on one branch. At the end of each one: run its proof, record the results in `docs/progress.md`, commit, push, and open or update a single draft pull request. The owner plays each milestone from the pull request's test link while the next one is built.

If a detail is missing, choose what best fits `docs/design.md`, write the choice under "Decisions" in `docs/progress.md`, and carry on.

## M1 Solid game

Rebuild the mock-up as proper code: rules in `src/game/`, Arcade-style drawing and controls in the site, one player against the CPU in every mode. The home page becomes the game. Move the setup check to `/check/` and keep `/mockup/` as it is.

**Proof**

- Tests cover movement, corner line-up, every tile, shells, the firing limit, bases, every power-up, respawns, sudden death and every way to win.
- The same seed and inputs give exactly the same match twice.
- At least 200 computer-only matches for each player vs player mode, on both map sizes: all finish, and in free-for-all with four equal CPU tanks each side wins 15% to 35%.
- Screenshots at 375 x 553 and 393 x 736 show no cut-off text or controls, and 2 and 8 are easy to tell apart.
- Rapid tapping for ten seconds never fires more shells than holding Fire.

## M2 Online rooms

One Durable Object for each room runs the match at 30 ticks a second and sends updates about 20 times a second. Phones move their own tank at once and correct it gently, and smooth everyone else. Name and colour, room code and QR, room screen, all player vs player modes, results and rematch. If a phone drops, the CPU drives its tank for 30 seconds while it reconnects to the same seat; if the host leaves, another player becomes host.

**Proof**

- Real WebSocket clients against the local server play every player vs player mode with 2, 3 and 4 phones to the end, and all agree on the result. Repeat with 0 and 150 ms of added delay.
- A client that sends fire on every tick, false positions, broken messages or messages out of order gains nothing and crashes nothing.
- Drop and reconnect mid-match returns to the same tank. Host leaving, a full room, a wrong code and a taken colour all show a clear message.
- Two Chrome windows at phone size join by code and finish a match, with screenshots of every screen.
- A room with nobody in it stops running.

## M3 Co-op campaign

One to three players online or one player alone, nine stages, shared spare tanks, retry after a loss. A phone remembers the furthest stage it has reached.

**Proof**

- Simulated teams of 1, 2 and 3 can clear every stage.
- With computer players standing in for people over at least 100 matches a stage, stage 1 is won at least 80% of the time and stage 9 between 25% and 60%, for each team size.
- A three-client online run plays stages 1 to 3 in a row, including one loss and retry.

## M4 Ready to share

Sound effects with a mute button, and no music. First-time hints of a few words. Keep the screen awake during a match where the phone allows it. Add to home screen with an icon. A link preview picture. Limits on room creation, players in a room and message rate. A clear message when the game server is busy or the daily free limit is used up.

**Proof**

- Flooding a room with messages and creating rooms quickly from one address are both limited, while a normal match in another room carries on.
- A four-player ten-minute session is measured for messages sent, and `docs/progress.md` states how many hours of play a day fit in the Workers Free plan's 100,000 requests, counting 20 incoming messages as one request.
- A drawing test at phone size holds 55 frames a second or more in the local Chrome, with six tanks and explosions on screen.
- Every screen is checked again at both sizes, and all earlier proofs still pass.

## Finish

`docs/progress.md` ends with a short playtest guide for the owner: how to open the test link on iPhone and Android, what to try in each mode, and five questions about feel, difficulty and lag. Mark the pull request ready for review. Do not merge it.
