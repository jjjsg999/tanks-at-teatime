import qrcode from "qrcode-generator";
import { DT, STAGES, SUDDEN_AT, stageRule, type Mode } from "../game/rules";
import { TICK_MS, cleanCode, cleanName, isOurs, type FromRoom, type Member, type Options, type Phase, type Row, type ToRoom, type Why } from "../net/protocol";
import { Controls, type Steering } from "./controls";
import { PAINT, View, sprite } from "./draw";
import { online, solo, type Link } from "./link";
import { Match } from "./match";
import { count, fanfare, hear as playSound, sound, wake } from "./sound";
import { NAME, T } from "./text";

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ----- What this phone remembers ----- */
const saved = { name: "", color: 0, steering: "dpad" as Steering, sound: true, furthest: 0, big: false, mode: "ffa" as Mode, hints: 0 };
try { const o = JSON.parse(localStorage.getItem("tanks-at-teatime") ?? "{}"); for (const k of Object.keys(saved) as (keyof typeof saved)[]) if (typeof o[k] === typeof saved[k]) (saved as Record<string, unknown>)[k] = o[k]; } catch { /* private mode */ }
if (!["dpad", "stick"].includes(saved.steering)) saved.steering = "dpad";
if (!["ffa", "duo", "coop"].includes(saved.mode)) saved.mode = "ffa";
const save = () => { try { localStorage.setItem("tanks-at-teatime", JSON.stringify(saved)); } catch { /* private mode */ } };
const seat = { get: (): { code: string; token: string } | null => { try { return JSON.parse(sessionStorage.getItem("seat") ?? "null"); } catch { return null; } }, set: (s: { code: string; token: string } | null) => { try { if (s) sessionStorage.setItem("seat", JSON.stringify(s)); else sessionStorage.removeItem("seat"); } catch { /* private mode */ } } };
sound.on = saved.sound;
/** The group's own room this tab came for, by its permanent link. m: the person's number there, or null for a guest. Forgotten when the tab closes. */
interface Ours { code: string; m: number | null; name: string }
let ours: Ours | null = null;
try { const o = JSON.parse(sessionStorage.getItem("ours") ?? "null"); if (o && isOurs(o.code)) ours = o; } catch { /* private mode */ }
const setOurs = (o: Ours) => { ours = o; try { sessionStorage.setItem("ours", JSON.stringify(o)); } catch { /* private mode */ } };

/* ----- State ----- */
type Screen = "profile" | "home" | "room" | "game";
let screen: Screen = "home", link: (Link & { pause?(on: boolean): void }) | null = null, alone = false, code = "", token = "", myId = 0;
let room: { members: Member[]; host: number; o: Options; phase: Phase } | null = null, match: Match | null = null, view: View | null = null, result: Extract<FromRoom, { k: "end" }> | null = null;
let tries = 0, retry = 0, wanted = "", /** a room this phone has just opened, waiting for its usual choices */ mineToSet = false;
const favourites = (): Partial<Options> => ({ mode: saved.mode, big: saved.big, stage: Math.min(saved.furthest, STAGES - 1) });
const me = () => room?.members.find((m) => m.id === myId);
const isHost = () => alone || room?.host === myId;

const controls = new Controls({ pad: $("pad"), cross: $("cross"), ring: $("ring"), fire: $("fire") }, () => saved.steering);

function show(s: Screen) {
  screen = s; controls.live = s === "game";
  for (const id of ["profile", "home", "room", "game"]) $(id).hidden = id !== s;
  document.body.dataset.screen = s;
  if (s !== "game") { controls.release(); awake(false); }
}
let toastTimer = 0;
function toast(text: string, long = false) { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (t.hidden = true), long ? 6000 : 3200); }
const reason = (w: Why | "net") => (w === "colour" ? "" : T.why[w] as string);
const tankPic = (color: number, px = 44) => { const c = document.createElement("canvas"); c.width = c.height = px * 2; c.getContext("2d")!.drawImage(sprite(color, 0, 0, 0, px * 2), 0, 0); c.style.width = c.style.height = px + "px"; return c; };
const fillPics = (root: HTMLElement) => root.querySelectorAll<HTMLElement>("[data-tank]").forEach((e) => e.replaceChildren(tankPic(Number(e.dataset.tank), Number(e.dataset.px ?? 44))));
const seg = (name: string, list: [string, string][], now: string, off = false) => `<div class="seg" role="radiogroup">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${v === now ? "checked" : ""} ${off ? "disabled" : ""}><span>${t}</span></label>`).join("")}</div>`;
const swatches = (now: number, taken: number[]) => `<div class="swatches">${T.colours.map((n, i) => `<label class="${taken.includes(i) ? "taken" : ""}"><input type="radio" name="color" value="${i}" aria-label="${n}" ${i === now ? "checked" : ""}><span data-tank="${i}" data-px="36"></span></label>`).join("")}</div>`;

/* ----- Name and colour ----- */
function profile() {
  $("profile").innerHTML = `<div class="scroll"><h1>${NAME}</h1><label class="field"><span>${T.yourName}</span><input id="name" maxlength="10" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="${T.namePlaceholder}" value="${esc(saved.name)}"></label><fieldset><legend>${T.yourColour}</legend>${swatches(saved.color, [])}</fieldset></div><div class="foot"><button class="big" id="saveMe">${wanted ? T.join : saved.name ? T.save : T.next}</button></div>`;
  fillPics($("profile")); show("profile");
  const done = () => { const v = $<HTMLInputElement>("name").value.trim(); if (!v) { $("name").focus(); return; } saved.name = cleanName(v); save(); wake(); if (wanted) { const c = wanted; wanted = ""; join(c); } else home(); };
  $("saveMe").onclick = done;
  $("name").onkeydown = (e) => { if (e.key === "Enter") done(); };
  $("profile").onchange = (e) => { const i = e.target as HTMLInputElement; if (i.name === "color") { saved.color = Number(i.value); save(); } };
}
/* ----- Home ----- */
let demo: Match | null = null, demoView: View | null = null, demoLink: ReturnType<typeof solo> | null = null;
function home(message = "") {
  if (!saved.name) { profile(); if (message) toast(message, true); return; }
  leave(false);
  $("home").innerHTML = `<div class="scroll"><canvas id="demo" aria-hidden="true"></canvas><div class="pad"><h1>${NAME}</h1><p class="dim">${T.tagline}</p>
    ${ours ? `<button class="big" id="oursIt">${T.ours}</button>` : ""}<button class="big${ours ? " second" : ""}" id="hostIt">${T.host}</button><button class="big second" id="soloIt">${T.solo}</button>
    <form id="joinForm"><label class="field"><span>${T.joinLabel}</span><span class="row"><input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${T.codePlaceholder}" inputmode="text"><button class="alt" type="submit">${T.join}</button></span></label></form>
    <button class="me" id="edit"><span data-tank="${saved.color}" data-px="30"></span><b>${esc(saved.name)}</b><span class="dim">${T.settings}</span></button></div></div>`;
  fillPics($("home")); show("home"); startDemo();
  $("hostIt").onclick = () => { wake(); void host(); };
  if (ours) $("oursIt").onclick = () => { wake(); toast(T.connecting); join(ours!.code); };
  $("soloIt").onclick = () => { wake(); playAlone(); };
  $("joinForm").onsubmit = (e) => { e.preventDefault(); wake(); const c = cleanCode($<HTMLInputElement>("code").value); if (c.length === 4) join(c); else toast(T.why.code); };
  $("edit").onclick = () => settings();
  if (message) toast(message, true);
}
function startDemo() {
  stopDemo();
  demoLink = solo({ open: () => {}, lost: () => {}, hear: (m) => {
    if (m.k === "go") { const setup = { ...m.setup }; demo = new Match(setup, m.cells, 0, () => {}, () => performance.now()); demoView = new View($<HTMLCanvasElement>("demo"), 13, 8, calm); demoView.setMap(demo.g.N, demo.cells()); demo.onCell = (x, y, v) => demoView?.setCell(x, y, v); demo.onEvent = (e, x, y) => demoView?.effect(e, x, y, false); }
    if (m.k === "s") demo?.receive(m);
    if (m.k === "end") startDemo();
  } }, true);
  // A match between computer players, seen from a seat that nobody holds.
  demoLink.send({ k: "hi", name: "x", color: saved.color }); demoLink.send({ k: "opt", o: { mode: "ffa", rule: "bases" } }); demoLink.send({ k: "start" });
}
function stopDemo() { demoLink?.close(); demoLink = null; demo = null; demoView = null; }

/* ----- Getting into a room ----- */
async function host() {
  toast(T.connecting);
  try {
    const r = await fetch("/api/rooms", { method: "POST" }), b = (await r.json().catch(() => ({ error: "busy" }))) as { code?: string; error?: Why };
    if (!b.code) { toast(reason(b.error ?? "busy"), true); return; }
    join(b.code); mineToSet = true;
  } catch { toast(T.why.net, true); }
}
function join(c: string) { leave(false); mineToSet = false; code = c; token = ""; tries = 0; alone = false; connect(); }
function connect() {
  const own = ours?.code === code ? ours : null;
  let inside = false;
  const mine = online(code, {
    open: () => mine.send({ k: "hi", name: own?.name || saved.name, color: saved.color, ...(token ? { token } : {}), ...(own && own.m !== null ? { m: own.m } : {}) }),
    hear: (m) => { if (m.k === "you") inside = true; hear(m); },
    lost: (why) => {
      if (link !== mine) return;
      link = null;
      // A group's own room never goes away. A seat that has expired there is simply taken afresh.
      if (own && why === "gone" && token && !inside) { seat.set(null); token = ""; match = null; result = null; $("sheet").hidden = true; connect(); return; }
      if (why === "net" && token && tries < 30) { tries++; again(true); clearTimeout(retry); retry = window.setTimeout(connect, tries < 3 ? 300 : 1000); return; }
      seat.set(null); again(false); home(why === "net" || why === "colour" ? T.why.net : own && why === "old" ? T.why.oldOurs : own && why === "gone" ? T.why.idle : reason(why));
    },
  });
  link = mine;
}
function again(on: boolean) { $("again").hidden = !on; if (on) $("again").innerHTML = `<div><b>${T.reconnecting}</b><br>${screen === "game" ? T.holding : ""}</div>`; }
function playAlone() {
  leave(false); alone = mineToSet = true; code = "";
  link = solo({ open: () => {}, hear, lost: () => {} });
  link.send({ k: "hi", name: saved.name, color: saved.color });
}
/** Leaves whatever is going on. */
function leave(goHome = true) {
  clearTimeout(retry); stopDemo(); again(false);
  if (link) { link.send({ k: "bye" }); const old = link; link = null; setTimeout(() => old.close(), 60); }
  seat.set(null); room = null; match = null; result = null; token = ""; $("sheet").hidden = true;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (goHome) home();
}

/* ----- Messages from the room ----- */
function hear(m: FromRoom) {
  if (m.k === "s") { match?.receive(m); return; }
  if (m.k === "you") { if (m.first) mineToSet = true; myId = m.id; token = m.token; tries = 0; again(false); if (!alone) seat.set({ code, token }); return; }
  if (m.k === "room") {
    room = { members: m.members, host: m.host, o: m.o, phase: m.phase };
    if (mineToSet && isHost()) { mineToSet = false; send({ k: "opt", o: favourites() }); return; }
    if (m.phase === "room") { result = null; if (match) { match = null; $("sheet").hidden = true; } roomScreen(); }
    else if (m.phase === "done" && result) resultSheet();
    else if (!match) roomScreen();
    return;
  }
  if (m.k === "go") { begin(m); return; }
  if (m.k === "end") { result = m; if (m.stage >= 0 && match?.g.setup.mode === "coop" && m.win === 0) { saved.furthest = Math.max(saved.furthest, Math.min(STAGES - 1, m.stage + 1)); save(); } fanfare(m.win === m.side); resultSheet(); return; }
  if (m.k === "no") {
    if (m.why === "colour") { const mine = me(); toast(mine && mine.color !== m.c && screen !== "room" ? T.why.colour(T.colours[m.c ?? 0], T.colours[mine.color].toLowerCase()) : mine ? T.why.colour(T.colours[m.c ?? 0], T.colours[mine.color].toLowerCase()) : T.why.colourNo(T.colours[m.c ?? 0]), true); if (screen === "room") roomScreen(); }
    else if (m.why === "three") toast(T.why.three, true);
  }
}
const send = (m: ToRoom) => link?.send(m);

/* ----- Room, and the same screen for solo play ----- */
function about(o: Options) { if (o.mode !== "coop") return o.rule === "hold" ? "" : T.about[o.rule]; const r = stageRule(o.stage); return `${r === "hold" ? T.about.hold : r === "last" ? T.about.coopLast : T.about.siege} ${T.teamSpares}`; }
function roomScreen() {
  if (!room) return;
  if ($("toast").textContent === T.connecting) $("toast").hidden = true;
  const { members, o, host: hostId, phase } = room, mine = me(), boss = isHost(), hostName = esc(members.find((m) => m.id === hostId)?.name ?? ""), top = document.querySelector("#room .scroll")?.scrollTop ?? 0;
  const seats = o.mode === "coop" ? 3 : 4, empty = Math.max(0, seats - members.length);
  const person = (m: Member) => `<li class="${m.away ? "away" : ""}"><span data-tank="${m.color}" data-px="30"></span><b>${esc(m.name)}</b><small>${[m.id === myId ? T.you : "", o.mode === "duo" ? (m.team ? T.teamB : T.teamA) : ""].filter(Boolean).join(", ")}</small><em class="${m.ready || m.id === hostId ? "ok" : ""}">${m.away ? T.away : m.id === hostId ? T.hostTag : m.ready ? T.ready : T.notReady}</em></li>`;
  const cpuFills = o.mode === "duo" || (o.mode === "ffa" && (o.fill || members.length === 1 || members.length === 3));
  const blanks = o.mode === "coop" ? "" : Array.from({ length: empty }, () => `<li class="blank"><span data-tank="6" data-px="30"></span><b>${cpuFills ? T.emptyCpu : T.emptySeat}</b></li>`).join("");
  const stage = `<fieldset><legend>${T.stage}</legend><div class="stages">${Array.from({ length: STAGES }, (_, i) => `<label class="${i > saved.furthest ? "locked" : ""}"><input type="radio" name="stage" value="${i}" ${i === o.stage ? "checked" : ""} ${i > saved.furthest || !boss ? "disabled" : ""}><span><b>${i + 1}</b>${T.stages[i % 3]}</span></label>`).join("")}</div></fieldset>`;
  const picks = `<fieldset><legend>${T.mode}</legend>${seg("mode", Object.entries(T.modes), o.mode, !boss)}</fieldset>${o.mode === "coop" ? stage : `<fieldset><legend>${T.win}</legend>${seg("rule", [["bases", T.rules.bases], ["last", T.rules.last], ["kills", T.rules.kills]], o.rule, !boss)}</fieldset>`}<p class="dim about">${about(o)}</p>
    <fieldset><legend>${T.view}</legend>${seg("big", [["0", T.whole], ["1", T.follow]], o.big ? "1" : "0", !boss)}</fieldset>${o.mode === "ffa" && !alone && members.length < 3 ? `<fieldset><legend>${T.fill}</legend>${seg("fill", [["1", T.fillOn], ["0", T.fillOff]], o.fill ? "1" : "0", !boss)}</fieldset>` : ""}`;
  const own = isOurs(code), url = `${location.origin}/#${own ? "r." : ""}${code}`;
  $("room").innerHTML = `<header><button class="alt small" id="out">${T.back}</button><h2>${alone ? T.solo : T.room}</h2><button class="alt small" id="prefs">${T.settings}</button></header><div class="scroll pad">
    ${alone ? "" : `<div class="invite"><div class="qr">${qr(url)}</div><div><small class="dim">${own ? T.scanOurs : T.scan}</small>${own ? `<strong class="ours">${T.ours}</strong>` : `<strong id="codeNow">${code}</strong>`}<button class="alt small" id="copy">${T.copy}</button></div></div><ul class="people">${members.map(person).join("")}${blanks}</ul>${o.mode === "duo" ? `<button class="alt" id="swap">${T.swap}</button>` : ""}`}
    ${phase === "play" && !match ? `<p class="note">${T.nextOne}</p>` : ""}${boss ? "" : `<p class="dim">${T.hostPicks(hostName)}</p>`}${picks}
    <fieldset><legend>${T.yourColour}</legend>${swatches(mine?.color ?? saved.color, members.filter((m) => m.id !== myId).map((m) => m.color))}</fieldset></div>
    <div class="foot">${boss ? `<button class="big" id="start">${alone ? T.play : T.start}</button>` : `<button class="big ${mine?.ready ? "second" : ""}" id="ready">${mine?.ready ? T.waitHost(hostName) : T.imReady}</button>`}</div>`;
  fillPics($("room")); if (screen !== "room") show("room"); document.querySelector("#room .scroll")!.scrollTop = top;
  $("out").onclick = () => leave();
  $("prefs").onclick = () => settings();
  const on = (id: string, fn: () => void) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  on("swap", () => send({ k: "team" })); on("start", () => { wake(); send({ k: "start" }); }); on("ready", () => { wake(); send({ k: "ready", on: !me()?.ready }); });
  on("copy", () => { navigator.clipboard?.writeText(url).then(() => toast(T.copied), () => toast(url, true)); });
  $("room").onchange = (e) => {
    const { name, value } = e.target as HTMLInputElement;
    if (name === "color") { send({ k: "color", c: Number(value) }); if (!members.some((m) => m.id !== myId && m.color === Number(value))) { saved.color = Number(value); save(); } }
    if (name === "mode") { saved.mode = value as Mode; save(); send({ k: "opt", o: { mode: saved.mode } }); }
    if (name === "rule") send({ k: "opt", o: { rule: value as Options["rule"] } });
    if (name === "big") { saved.big = value === "1"; save(); }
    if (name === "big" || name === "fill") send({ k: "opt", o: { [name]: value === "1" } });
    if (name === "stage") send({ k: "opt", o: { stage: Number(value) } });
  };
}
const codes = new Map<string, string>();
function qr(url: string) {
  if (codes.has(url)) return codes.get(url)!;
  const q = qrcode(0, "M"); q.addData(url); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  const svg = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="${T.scan}"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#082d37"/></svg>`;
  codes.set(url, svg);
  return svg;
}

/* ----- Battle ----- */
let hud = "", pausedByMe = false, hintsLeft = false;
function begin(m: Extract<FromRoom, { k: "go" }>) {
  $("sheet").hidden = true; result = null; stopDemo(); controls.release();
  match = new Match(m.setup, m.cells, m.tank, send, () => performance.now());
  const wide = m.setup.big ? 9 : 13;
  view = new View($<HTMLCanvasElement>("arena"), wide, wide, calm);
  view.setMap(match.g.N, match.cells());
  match.onCell = (x, y, v) => view!.setCell(x, y, v);
  match.onEvent = (e, x, y, mine) => { view!.effect(e, x, y, mine); playSound(e, mine); };
  hud = ""; hintsLeft = saved.hints < 2; controls.steered = controls.fired = 0;
  show("game"); layout(); awake(true); owed = 0;
}
function layout() {
  if (!match || !view) return;
  const W = $("app").clientWidth, H = $("app").clientHeight, side = Math.max(220, Math.floor(Math.min(W, H - 86 - (H < 640 ? 150 : 172))));
  $("stage").style.width = $("stage").style.height = side + "px"; view.fit(side);
  $("ctl").classList.toggle("hasmap", match.g.setup.big); $("mini").hidden = !match.g.setup.big; $("cross").hidden = saved.steering !== "dpad"; $("ring").hidden = saved.steering !== "stick"; controls.rest();
}
addEventListener("resize", layout);
function drawHud() {
  if (!match) return;
  const g = match.g, r = g.setup.rule, coop = g.setup.mode === "coop", mine = match.tank, G = T.goals, base = (s: number) => g.bases.find((b) => b.side === s);
  const left = (g.pool[2] ?? 0) + g.tanks.filter((t) => t.side === 2 && !t.out).length;
  let a: string, b: string;
  if (r === "kills") { const s = Math.max(0, Math.ceil(g.limit - g.t)); a = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : G.nextKill; b = G.kills; }
  else if (coop && r !== "bases") { a = String(left); b = G.left; }
  else { [a, b] = r === "last" ? G.last : g.score && Object.keys(g.score).length === 2 ? G.base : G.bases; if (g.sudden) { a = G.sudden; const s = Math.max(0, Math.ceil(g.limit - g.t)); if (!coop) b = s ? G.ends(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`) : G.nextKill; } }
  const val = (t: (typeof g.tanks)[number]) => { if (coop) return String(t.kills); if (r === "bases") { const h = base(t.side)!; return h.up ? `${h.hp}/3` : T.outTag; } if (r === "last") return t.out ? T.outTag : String(t.lives + 1); return String(g.setup.mode === "duo" ? t.kills : g.score[t.side] ?? t.kills); };
  const list = g.tanks.filter((t) => !(coop && t.cpu)).sort((p, q) => Number(q.side === match!.side) - Number(p.side === match!.side) || Number(q === mine) - Number(p === mine));
  let chips = "", side = list[0]?.side;
  for (const t of list) { if (g.setup.mode === "duo" && t.side !== side) { chips += "<i></i>"; side = t.side; } chips += `<div class="${t.out ? "off" : ""}"><s style="background:${PAINT[t.color][0]}"></s><span>${t === mine ? "You" : esc(t.name)}</span> ${val(t)}</div>`; }
  if (coop) { const h = base(0); chips += `<div>${T.spares} ${g.pool[0]}</div>${h ? `<div>${T.base} ${Math.max(0, h.hp)}/3</div>` : ""}`; }
  let msg = "";
  if (g.wait > 0) msg = `${Math.ceil(g.wait)}<small>${esc((coop ? (r === "hold" ? T.about.hold : r === "last" ? T.about.coopLast : T.about.siege) : T.about[r as "bases"]).split(".")[0])}</small>`;
  else if (g.t < 0.7) msg = T.go;
  else if (mine.out && !result) msg = `${T.out}<small>${T.watching}</small>`;
  else if (!mine.up && !result) msg = `<small>${T.backIn(Math.max(1, Math.ceil(mine.wait)))}</small>`;
  else if (g.sudden && g.t < SUDDEN_AT + 2.5) msg = `${G.sudden}<small>${r === "last" ? T.suddenSpares : T.suddenWalls}</small>`;
  const key = a + b + chips + msg;
  if (key !== hud) { if (g.wait > 0 && msg[0] !== lastCount) { lastCount = msg[0]; count(); } hud = key; $("goal").innerHTML = `<b>${a}</b>${b}`; $("chips").innerHTML = chips; $("msg").innerHTML = msg; }
}
let lastCount = "";
/* ----- Results ----- */
function resultSheet() {
  if (!result || !room) return;
  const { win, rows, side, stage } = result, coop = stageMode(), won = win === side, last = stage === STAGES - 1, boss = isHost();
  const title = coop ? (won ? (last ? T.campaign : T.cleared) : T.lost) : won ? (lastMode === "duo" ? T.teamWins : T.youWin) : lastMode === "duo" ? T.rivalsWin : T.wins(esc(rows.find((r) => r.side === win)?.name ?? ""));
  const go = coop ? (won ? (last ? T.again : T.nextStage) : T.retry) : T.again, hostName = esc(room.members.find((m) => m.id === room!.host)?.name ?? "");
  $("card").innerHTML = `<h2>${title}</h2><table><tr><th>${T.player}</th><th>${T.kills}</th><th>${T.tanksLost}</th></tr>${rows.map((r: Row) => `<tr><td><s style="background:${PAINT[r.color][0]}"></s>${esc(r.name)}${r.me === myId ? ` <small>${T.you}</small>` : r.cpu ? ` <small>${T.cpu}</small>` : ""}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join("")}</table>
    ${boss ? `<button class="big" id="rematch">${go}</button><div class="row"><button class="alt" id="setup">${T.change}</button><button class="alt" id="quit">${alone ? T.leave : T.leaveRoom}</button></div>` : `<p class="note">${T.waitHost(hostName)}</p><div class="row"><button class="alt" id="quit">${T.leaveRoom}</button></div>`}`;
  $("sheet").hidden = false; controls.release();
  const on = (id: string, fn: () => void) => { const e = document.getElementById(id); if (e) e.onclick = fn; };
  on("rematch", () => { wake(); send({ k: "start" }); }); on("setup", () => send({ k: "lobby" })); on("quit", () => leave());
}
let lastMode: Mode = "ffa";
const stageMode = () => { if (match) lastMode = match.g.setup.mode; return lastMode === "coop"; };
/* ----- Settings, also the pause sheet ----- */
function settings() {
  const playing = screen === "game" && !result;
  if (playing && alone) { pausedByMe = true; link?.pause?.(true); }
  $("card").innerHTML = `<h2>${playing && alone ? T.soloPaused : T.paused}</h2><fieldset><legend>${T.steering}</legend>${seg("steering", [["dpad", T.dpad], ["stick", T.stick]], saved.steering)}</fieldset><fieldset><legend>${T.sound}</legend>${seg("sound", [["1", T.on], ["0", T.off]], saved.sound ? "1" : "0")}</fieldset>
    ${screen === "home" ? `<button class="alt wide" id="who">${T.changeMe}</button>` : ""}<button class="big" id="closeSheet">${playing ? T.resume : T.back}</button>${playing ? `<div class="row"><button class="alt" id="quit">${T.leave}</button></div>` : ""}`;
  $("sheet").hidden = false; controls.release();
  $("card").onchange = (e) => { const { name, value } = e.target as HTMLInputElement; if (name === "steering") saved.steering = value as Steering; if (name === "sound") sound.on = saved.sound = value === "1"; save(); muteIcon(); layout(); };
  $("closeSheet").onclick = () => { $("sheet").hidden = true; if (pausedByMe) { pausedByMe = false; link?.pause?.(false); } wake(); if (result) resultSheet(); };
  const q = document.getElementById("quit"); if (q) q.onclick = () => { if (pausedByMe) { pausedByMe = false; link?.pause?.(false); } leave(); };
  const w = document.getElementById("who"); if (w) w.onclick = () => { $("sheet").hidden = true; stopDemo(); profile(); };
}
$("pause").onclick = () => settings();
const muteIcon = () => $("mute").classList.toggle("off", !saved.sound);
$("mute").onclick = () => { sound.on = saved.sound = !saved.sound; save(); wake(); muteIcon(); };
muteIcon();

/* ----- Keep the screen on during a match ----- */
let lock: { release(): Promise<void> } | null = null, keep = false;
async function awake(on: boolean) { keep = on; try { if (on && !lock && document.visibilityState === "visible") { lock = await (navigator as unknown as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen") ?? null; } else if (!on && lock) { const l = lock; lock = null; await l.release(); } } catch { lock = null; } }
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { lock = null; controls.release(); if (screen === "game" && alone && !result && !pausedByMe) settings(); return; }
  if (keep) void awake(true);
  if (!link && token) { clearTimeout(retry); connect(); }
});
addEventListener("pointerdown", () => wake(), { passive: true });
// No accidental zooming, scrolling or text selection while playing.
for (const k of ["touchstart", "touchmove", "contextmenu"]) $("game").addEventListener(k, (e) => { if (!(e.target as HTMLElement).closest("#bar")) e.preventDefault(); }, { passive: false });
document.addEventListener("gesturestart", (e) => e.preventDefault());

/* ----- The clock ----- */
let owed = 0, then = 0, miniAt = 0, reloadWas = -1;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - then) / 1000 || 0); then = now;
  if (screen === "home" && demo && demoView) { const c = $("demo"); if (c) { demoView.fit(c.clientWidth); const s = demo.show(dt); s.focus = { x: s.N / 2, y: s.N * 0.62 }; for (const t of s.tanks) t.mine = false; demoView.draw(s, calm ? 0 : dt); } return; }
  if (screen !== "game" || !match || !view || pausedByMe) return;
  owed = Math.min(owed + dt * 1000, TICK_MS * 6);
  while (owed >= TICK_MS) { owed -= TICK_MS; match.step(result ? -1 : controls.dir, !result && controls.fire); }
  const s = match.show(dt);
  if (!match.g.setup.big) s.focus = null;
  view.draw(s, dt); drawHud();
  const r = Math.round(match.reloading * 100) / 100;
  if (r !== reloadWas) $("fire").style.setProperty("--rl", `${(reloadWas = r)}turn`);
  if (match.g.setup.big && now - miniAt > 100) { miniAt = now; view.mini($<HTMLCanvasElement>("mini"), s, (id) => match!.g.tanks[id].ping > 0); }
  const h = hintsLeft && match.g.wait <= 0;
  $("hintSteer").hidden = !(h && controls.steered < 3); $("hintFire").hidden = !(h && controls.fired < 3);
  if (h && controls.steered >= 3 && controls.fired >= 3) { hintsLeft = false; saved.hints++; save(); }
}
$("upright").textContent = T.upright; $("hintSteer").textContent = T.hintSteer; $("hintFire").textContent = T.hintFire; $("fireText").textContent = T.fire; document.title = NAME;
requestAnimationFrame(frame);

/* ----- Arriving ----- */
/** #r.<room> is a guest. #r.<room>.<number>.<name> is somebody from the group, who goes straight in. */
function arriveOurs(): boolean {
  if (!location.hash.startsWith("#r.")) return false;
  const [, c, num, raw = ""] = /^#r\.([0-9a-f]{24})(?:\.(\d{1,9})(?:\.(.*))?)?$/.exec(location.hash) ?? [], old = seat.get(), m = num === undefined ? null : Number(num);
  history.replaceState(null, "", location.pathname + location.search);
  if (!c) { home(T.why.link); return true; }
  // Already there: as the same person, or through the room's own QR code or copied link.
  const same = ours?.code === c && (m === null || ours.m === m);
  if (same && link && code === c) return true;
  if (same && m === null && old?.code === c) { arrive(); return true; }
  let name = raw; try { name = decodeURIComponent(raw); } catch { /* use it as it is */ }
  name = name.trim() && cleanName(name);
  leave(false); setOurs({ code: c, m, name });
  // Nobody has to type a name twice, but a name typed here before is left alone.
  if (name && !saved.name) { saved.name = name; saved.color = m! % 6; save(); }
  if (name) { toast(T.connecting); join(c); } else { wanted = c; profile(); }
  return true;
}
function arrive() {
  if (arriveOurs()) return;
  const c = cleanCode(location.hash.slice(1)), old = seat.get();
  if (old && (!c || c === old.code)) { code = old.code; token = old.token; tries = 0; alone = false; show("home"); again(true); connect(); return; }
  if (c.length === 4) { history.replaceState(null, "", location.pathname + location.search); if (!saved.name) { wanted = c; profile(); } else join(c); return; }
  home();
}
addEventListener("hashchange", () => { if (location.hash.startsWith("#r.") || cleanCode(location.hash.slice(1)).length === 4) arrive(); });
arrive();
/** For the tests and for playing about in the console. */
Object.assign(window, { teatime: { get match() { return match; }, get room() { return room; }, get link() { return link; }, saved, drop: () => link?.cut?.(), DT } });
