# Design

Friends in the same room play together on their own phones, in portrait, from a link. Every player has the same tank. Tank types and abilities come later.

Where a number is not given here, use the one in the mock-up.

## Settled choices

- **Look:** the mock-up's Arcade style only: teal ground, coral bricks with depth, chunky outlined tanks, glowing shells, big explosions and screen shake. A playtester clearly preferred it. Drop the 8-bit and Toy table styles. Turn screen shake off when the phone asks for reduced motion.
- **Font:** Lilita One for headings and buttons, Rubik for everything else, both served from the site. Numbers must be easy to tell apart, 2 and 8 above all.
- **Map view:** Whole arena (13 x 13 tiles, everything on screen) is the default. Follow camera (21 x 21 map, 9 x 9 tiles on screen, with a mini-map) is the other option. The host chooses for the room.
- **Steering:** D-pad is the default and a floating thumbstick is the other option. Each player chooses their own, and can switch during a match.
- **Colours:** red, yellow, green, blue, purple, pink. One player per colour in a room. Campaign enemies are grey. Computer tanks in player vs player take a spare colour and a teatime name.

## Rules

- Tanks move in four directions. On a turn, the tank lines up with the half-tile grid, favouring the opening.
- One hit destroys a player tank. It returns after 2.2 seconds with a 2.5-second shield and loses its stars.
- **Firing is limited so nobody can spam:** one shell in the air, and 0.6 seconds between shots. From two stars, two shells in the air and 0.45 seconds. Holding Fire shoots as fast as allowed, and rapid tapping gains nothing. The server enforces this. The Fire button shows the reload.
- Opposing shells cancel each other out, and each gun is jolted by up to 0.3 seconds, so a nose-to-nose stand-off breaks within seconds. Friendly shells never hurt teammates or your own base.
- A base takes three hits, with a 6-second shield after each.
- Sudden death at 2:30 in Smash bases: base walls fall and each base is down to its last hit. In Last tank: spare tanks are removed. At 4:00 the match ends and the most kills among those left wins; a tie waits for the next kill.
- A tie that nobody breaks within a minute goes to the side that lost fewest tanks.

| Tile | Tanks | Shells |
| --- | --- | --- |
| Brick | Blocked | Breaks it, half a tile at a time |
| Steel | Blocked | Blocked, unless the gun has three stars |
| Water | Blocked | Pass over |
| Trees | Pass, and are hidden | Pass |
| Ice | Pass, and slide on after letting go | Pass |

| Power-up | Effect | Appears in |
| --- | --- | --- |
| Star | 1: faster shells, 2: two shells, 3: breaks steel | All modes |
| Shield | 8 seconds | All modes |
| Walls | Steel around your base for 14 seconds | Modes with a base |
| Extra tank | One more spare | Last tank and co-op |
| Freeze | Enemies stop for 6 seconds | Co-op only |
| Bomb | Destroys every enemy on the field | Co-op only |

## Modes

Each map is one quarter turned four times, so all sides are identical. Each phone turns the map so its own base is at the bottom. Steering turns with it.

**Player vs player, 2 to 4 players.** Free-for-all or 2 v 2, each with three ways to win:

- **Smash bases:** last base standing. Unlimited respawns while your base stands.
- **Last tank:** three tanks each.
- **Most kills:** two minutes, unlimited respawns. A tie goes to the next kill.

With three players in free-for-all, a CPU tank takes the fourth side. In 2 v 2, CPU tanks fill empty seats.

**Co-op campaign, 1 to 3 players.** The team shares spare tanks. Two CPU tanks at a time against a solo player, three against two or three players. Nine stages, in three rounds of:

1. **Hold:** keep your base standing until every CPU tank is gone.
2. **Shootout:** no bases; empty the other side's pool of tanks.
3. **Siege:** both sides have a base; break theirs first.

Each round has new maps and sharper CPU tanks. Every third CPU tank is fast; every fifth is armoured, takes three hits and drops a power-up. After a loss, the team can retry the same stage at once.

Difficulty should feel rewarding for beginners: stage 1 is comfortably winnable, and stage 9 is a real test.

## Screens

1. **Name and colour:** typed once, remembered on the phone.
2. **Host or join:** the host gets a four-letter code and a QR code. Friends scan it or type the code.
3. **Room:** who is in, their colours, and a ready mark. The host picks mode, way to win and map view.
4. **Battle:** arena on top, controls underneath, as in the mock-up. An arrow marks you and a dot marks teammates.
5. **Results:** kills and tanks lost, with a rematch in one tap that keeps the room together.

Anyone can also play alone against the CPU without making a room.

## A group's own room

J Games Library gives a group one private link. Tapping Tanks there goes straight into the group's room, with no code.

| Link | Who |
| --- | --- |
| `#r.<room>.<number>.<name>` | Somebody from the group. They go straight in under that name. |
| `#r.<room>` | A guest, by the room's QR code or **Copy link**. They are asked for a name. |

- `<room>` is 24 characters, 0-9 and a-f. `<number>` is the person's number in the group. `<name>` is URL-encoded, and cut to 10 letters like every name here.
- The first to arrive opens the room and is host, starting from their own last choices. When everyone has gone, the room forgets everything and the next person opens it afresh.
- The same number on another phone takes over that seat, tank and all. The first phone is told, and doesn't take it back by itself. Guests have no number, so only their own phone can return to their seat.
- A seat is held for 30 seconds, as in any room. After that the phone comes back in as new, with nothing to tap.
- After leaving, the home screen has an **Our room** button until that tab is closed.
- A name typed on the phone before is never changed. A phone with no name yet keeps the one from the link.

**The library depends on this game, never the other way round.** Nothing here calls it, links to it or waits for it. Its server may ask one question, `table(room)`, and gets `{ phase: "lobby" | "play", people: [{ m, name }], seated: [numbers] }`. `people` are those connected now, and `m` is null for a guest. `seated` are the numbers with a tank in the match, including one being held for somebody who stepped out.

Rooms with a code, their QR codes and links, and solo play know nothing of any of this.

## Later, not in this build

- Tank types (Scout, Heavy, Engineer) and abilities.
- Playing across countries, such as Singapore to Hong Kong. This build only leaves room for it: number every message from a phone, stamp every server update with its tick, and keep the fake-delay test switch.
