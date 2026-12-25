/* Every word a player sees, in one place, so the game can be renamed or translated here. */
export const NAME = "Tanks at Teatime";
export const T = {
  tagline: "Tank battles for 2 to 4 phones",
  yourName: "Your name", namePlaceholder: "Up to 10 letters", yourColour: "Your colour", colours: ["Red", "Yellow", "Green", "Blue", "Purple", "Pink"], save: "Save", next: "Next", back: "Back",
  solo: "Play alone", host: "Host a game", join: "Join", joinLabel: "Join with a code", codePlaceholder: "ABCD", settings: "Settings", changeMe: "Change name or colour", cpu: "CPU",
  steering: "Steering", dpad: "D-pad", stick: "Thumbstick", sound: "Sound", on: "On", off: "Off",
  room: "Room", scan: "Scan to join, or type the code", ours: "Our room", scanOurs: "Friends can scan this to join", you: "you", hostTag: "Host", ready: "Ready", notReady: "Not ready", away: "Away", emptyCpu: "CPU tank", emptySeat: "Empty", teamA: "Team 1", teamB: "Team 2", swap: "Swap team",
  mode: "Mode", modes: { ffa: "Free-for-all", duo: "2 v 2", coop: "Co-op" }, win: "How to win", rules: { bases: "Smash bases", last: "Last tank", kills: "Most kills", hold: "Hold" },
  view: "Map view", whole: "Whole arena", follow: "Follow camera", fill: "Empty seats", fillOn: "CPU tanks", fillOff: "Leave empty", stage: "Campaign stage",
  about: {
    bases: "Guard your base and break theirs. A base takes three hits, with a short shield after each. Lose it and you're out.",
    last: "Three tanks each. The last one still rolling wins.", kills: "Two minutes, unlimited respawns. Most kills wins.",
    hold: "Keep your base standing until every enemy tank is gone.", coopLast: "No bases. Destroy every enemy tank before you run out of spares.", siege: "Both sides have a base. Break theirs first.",
  },
  teamSpares: "Your team shares its spare tanks.",
  stages: ["Hold", "Shootout", "Siege"],
  start: "Start", play: "Play", imReady: "I'm ready", waitHost: (n: string) => `Waiting for ${n} to start`, hostPicks: (n: string) => `${n} picks the game`, nextOne: "A match is on. You're in the next one.",
  goals: { bases: ["Break their bases", "Keep yours standing"], base: ["Break their base", "Keep yours standing"], last: ["Last tank wins", "One hit destroys a tank"], kills: "Most kills wins", nextKill: "Next kill wins", left: "Enemy tanks left", sudden: "Sudden death", ends: (t: string) => `Most kills wins in ${t}` },
  go: "Go", backIn: (s: number) => `Back in ${s}`, out: "Out", watching: "Watching the rest", suddenWalls: "Base walls are down", suddenSpares: "No spare tanks left", spares: "Spares", base: "Base", outTag: "out", fire: "Fire",
  upright: "Turn your phone upright to play",
  hintSteer: "Slide to steer", hintFire: "Hold Fire to shoot",
  paused: "Settings", resume: "Back to the game", leave: "Leave", soloPaused: "Paused",
  youWin: "You win", teamWins: "Your team wins", rivalsWin: "Rivals win", wins: (n: string) => `${n} wins`, cleared: "Stage cleared", lost: "Stage lost", campaign: "Campaign cleared",
  player: "Player", kills: "Kills", tanksLost: "Tanks lost", again: "Play again", nextStage: "Next stage", retry: "Try again", change: "Change setup", leaveRoom: "Leave room",
  reconnecting: "Reconnecting", holding: "The computer is driving your tank", connecting: "Connecting",
  why: {
    full: "That room is full. Four can play.", code: "No room has that code. Check it and try again.", colour: (c: string, mine: string) => `${c} is taken, so you're ${mine}.`, colourNo: (c: string) => `${c} is taken.`, gone: "That room has closed.",
    busy: "The game server is busy or has used up today's free play. Try again later, or play alone.", limit: "Too many rooms opened from here. Wait a few minutes.", fast: "Your phone sent too much at once and was disconnected.",
    idle: "The room closed because nobody was playing.", three: "Co-op is for up to 3 players.", old: "You joined from another tab.", oldOurs: "You're now playing on another phone or tab.", link: "That link isn't complete. Ask for it again.", net: "Can't reach the game. Check your connection.",
  },
  copy: "Copy link", copied: "Link copied",
};
