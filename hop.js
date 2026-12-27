/* Hop po lodzie. Oboje biegną jednocześnie przez ten sam świat: rzędy zależą tylko od losu meczu (G.seed), a pojazdy i kry
   tylko od czasu od startu, więc nic poza własną postacią nie trzeba przesyłać. x to kolumna (0-6), row to rząd.
   me.n = najdalszy rząd. me.s = [serca, 1 gdy koniec, czas dojścia do najdalszego rzędu, x, rząd].
   Kto stracił serca, ten czeka, aż rywal go minie albo też skończy. Porażkę ogłasza ten, kto doszedł bliżej. */
{
const { $, at, me } = G;
/* Trudność: HARD po ilu rzędach jest najtrudniej, CAR i FLOE prędkość pojazdów i kry (start, los, przyrost),
   GAP odstęp między pojazdami, CRACK po ilu sekundach pęka cienki lód, STORM prędkość zamieci (start, przyrost, limit). */
const K = { HEARTS: 3, HOP: .13, HARD: 110, CAR: [1.3, 1.1, 1.5], FLOE: [.7, .6, .7], GAP: [2.5, 2.2, .8], CRACK: 1.1, STORM: [.35, .009, 1.15], BACK: 7 };
const COLS = 7, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mod = (a, n) => (a % n + n) % n, gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;
const LEN = { sanie: 2.1, ratrak: 1.8, kula: .95, ekspres: 8 };

/* ---------- Świat ---------- */
function world(seed) {
  let s = (seed * 73856093 ^ 0x5bd1e995) >>> 0, path = 3, left = 0, kind = 'snow', dir = 1; const rows = [];
  const r = () => { s = s + 0x6D2B79F5 >>> 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
  const moving = (art, len, v, gap) => { const P = len + gap, pad = len / 2 + .7, n = Math.ceil((COLS + 2 * pad) / P); return { art, len, v, P, n, pad, S: n * P, off: r() * n * P }; };
  function add() {
    const i = rows.length, d = Math.min(1, i / K.HARD);
    if (i >= 4 && !left) {
      if (kind !== 'snow') { kind = 'snow'; left = r() < .35 ? 2 : 1; }
      else { const q = r(); kind = i < 5 || q < .43 ? 'road' : q < .74 ? 'water' : q < .9 ? 'thin' : 'train'; left = kind === 'road' ? 1 + Math.floor(r() * (1.4 + 2.6 * d)) : kind === 'water' ? 1 + Math.floor(r() * (1.4 + 1.8 * d)) : kind === 'thin' ? 1 + Math.floor(r() * 2.3) : 1; }
      dir = r() < .5 ? 1 : -1;
    }
    left = Math.max(0, left - 1);
    const row = { kind, block: null, path };
    if (kind === 'snow' || kind === 'thin') {     // wolna ścieżka: z pola wejścia da się dojść do pola wyjścia
      const from = path; path = i < 3 ? 3 : clamp(path + Math.floor(r() * 5) - 2, 0, COLS - 1); const a = Math.min(from, path), b = Math.max(from, path), p = i < 4 ? .12 : kind === 'thin' ? .24 + .2 * d : .2 + .16 * d;
      row.block = Array.from({ length: COLS }, (_, c) => { const q = r(), w = r(); return c >= a && c <= b || i < 4 && c > 1 && c < 5 || q > p ? 0 : kind === 'thin' ? 4 : w < .6 ? 1 : w < .8 ? 2 : 3; });
    } else if (kind === 'water') { dir = -dir; const len = r() < .55 - .25 * d ? 3 : 2; Object.assign(row, moving('kra', len, dir * (K.FLOE[0] + K.FLOE[1] * r() + K.FLOE[2] * d), 1.1 + 1.2 * r() + .5 * d)); }
    else if (kind === 'train') { const v = 17, P = v * (4 + 2 * r()); Object.assign(row, { art: 'ekspres', len: LEN.ekspres, v: dir * v, P, n: 1, pad: P / 2, S: P, off: r() * P }); }
    else {
      const q = r(), art = q < .42 ? 'sanie' : q < .72 ? 'ratrak' : 'kula', v = (K.CAR[0] + K.CAR[1] * r() + K.CAR[2] * d) * (art === 'kula' ? 1.25 : art === 'ratrak' ? .8 : 1); if (r() < .6) dir = -dir;
      Object.assign(row, moving(art, LEN[art], dir * v, Math.max(K.GAP[0] + K.GAP[1] * r() - K.GAP[2] * d, .8 * v + .7)));
    }
    rows.push(row);
  }
  const wall = { kind: 'snow', block: Array(COLS).fill(1), path: 3 };
  return { seed, row(i) { if (i < 0) return wall; while (rows.length <= i) add(); return rows[i]; } };
}
const place = (r, k, t) => mod(r.off + k * r.P + r.v * t, r.S) - r.pad;       // środek k-tego pojazdu albo kry
function near(r, x, t, reach) { for (let k = 0; k < r.n; k++) if (Math.abs(place(r, k, t) - x) < r.len / 2 + reach) return true; return false; }

/* ---------- Postać ---------- */
const runner = () => ({ x: 3, row: 0, fx: 3, fr: 0, at: -9, next: null, best: 0, last: 0, hearts: K.HEARTS, out: false, gone: 0, how: '', storm: -K.BACK, cracks: new Map(), bump: -9, think: 0, side: 0 });
const air = (s, t) => t - s.at < K.HOP;
function go(s, w, d, t) {
  if (s.out || s.gone) return false; if (air(s, t)) { s.next = d; return false; }
  const row = s.row + (d === 'up' ? 1 : d === 'down' ? -1 : 0), to = w.row(row), wet = to.kind === 'water'; let x = s.x + (d === 'left' ? -1 : d === 'right' ? 1 : 0);
  if (!wet) x = Math.round(x);
  if (row < 0 || x < -.45 || x > COLS - .55 || to.block && to.block[x] && to.kind === 'snow') { s.bump = t; return false; }
  s.fx = s.x; s.fr = s.row; s.x = x; s.row = row; s.at = t; s.side = d === 'left' ? -1 : d === 'right' ? 1 : 0; return true;
}
const key = (row, x) => row * 10 + x;
const cracked = (s, row, x, t) => { const c = s.cracks.get(key(row, x)); return c !== undefined && t - c > K.CRACK && t - c < K.CRACK + 4; };
/* Jeden krok. Zwraca '' albo sposób utraty serca: plusk | bęc | trzask | zamieć. */
function advance(s, w, t, dt) {
  if (s.out) return '';
  if (s.gone) {
    if (t < s.gone) return '';
    let r = s.row; while (r > 0 && w.row(r).kind !== 'snow') r--;            // wraca na ostatni bezpieczny śnieg
    s.row = s.fr = r; s.x = s.fx = w.row(r).path; s.gone = 0; s.at = -9; s.next = null; s.storm = Math.min(s.storm, r - 5);
  }
  s.storm = Math.max(s.storm + Math.min(K.STORM[2], K.STORM[0] + K.STORM[1] * t) * dt, s.row - K.BACK - 1);
  const fly = air(s, t), r = w.row(s.row);
  if (r.kind === 'water' && (!fly || s.fr === s.row)) { s.x += r.v * dt; if (fly) s.fx += r.v * dt; }
  const p = clamp((t - s.at) / K.HOP, 0, 1), under = w.row(p < .5 ? s.fr : s.row), px = s.fx + (s.x - s.fx) * p; let how = '';
  if ((under.kind === 'road' || under.kind === 'train') && near(under, px, t, .22)) how = 'bęc';
  else if (!fly) {
    if (r.kind === 'water') {
      if (!near(r, s.x, t, .14) || s.x < -.75 || s.x > COLS - .25) how = 'plusk';
      else for (let k = 0; k < r.n; k++) { const c = place(r, k, t), far = s.x - c, lim = r.len / 2 - .28; if (Math.abs(far) < r.len / 2 + .14 && Math.abs(far) > lim) s.x += (c + Math.sign(far) * lim - s.x) * Math.min(1, dt * 14); }   // z brzegu kry na jej środek
    }
    if (r.kind === 'thin') {
      const c = Math.round(s.x), k = key(s.row, c), old = s.cracks.get(k);
      if (r.block[c]) how = 'plusk'; else if (cracked(s, s.row, c, t)) how = 'trzask'; else if (old === undefined || t - old >= K.CRACK + 4) s.cracks.set(k, t);
    }
  }
  if (!how && s.storm > s.row - .4) how = 'zamieć';
  if (how) { s.how = how; s.next = null; s.hearts--; s.gone = t + 1; if (s.hearts <= 0) s.out = true; return how; }
  if (!fly) { if (s.row > s.best) { s.best = s.row; s.last = t; } if (s.next) { const d = s.next; s.next = null; go(s, w, d, t); } }
  return '';
}

/* Komputer: patrzy na chwilę do przodu i skacze, gdy pole będzie wolne. p.pace przerwa między decyzjami,
   p.err jak źle ocenia odległość, p.slip jak często skacze bez patrzenia. */
function brain(s, w, t, p) {
  if (s.out || s.gone || air(s, t) || t < s.think) return null;
  s.think = t + p.pace * (.65 + .7 * Math.random()); const e = gauss() * p.err, hold = p.pace * 1.2 + .1;
  const ok = (row, x, from, dur) => {
    const r = w.row(row); if (row < 0) return false; if (r.kind !== 'water') x = Math.round(x); if (x < -.45 || x > COLS - .55) return false;
    if (r.kind === 'snow') return !r.block[x]; if (r.kind === 'thin') return !r.block[x] && !cracked(s, row, x, from) && !(s.cracks.has(key(row, x)) && t - s.cracks.get(key(row, x)) < K.CRACK + 4);
    if (r.kind === 'water') return near(r, x + e, from, -.12) && x + r.v * dur > -.6 && x + r.v * dur < COLS - .4;
    for (let q = 0; q <= dur; q += .07) if (near(r, x + e, from + q, .36)) return false; return true;
  };
  if (Math.random() < p.slip) return 'up';
  if (ok(s.row + 1, s.x, t + K.HOP, hold)) return 'up';
  const here = w.row(s.row), up = w.row(s.row + 1), c = Math.round(s.x), solid = up.block;
  if (solid) {                               // przede mną choinka albo dziura: szukam najbliższej wolnej kolumny
    let best = null;
    for (let x = 0; x < COLS; x++) { if (solid[x] || cracked(s, s.row + 1, x, t)) continue; let free = true; if (here.block) for (let q = c; q !== x;) { q += Math.sign(x - c); if (here.block[q]) free = false; } if (free && (best === null || Math.abs(x - c) < Math.abs(best - c))) best = x; }
    if (best !== null && best !== c) { const d = best < c ? 'left' : 'right', x = s.x + (best < c ? -1 : 1); if (here.kind !== 'water' ? ok(s.row, x, t + K.HOP, hold) : near(here, x, t + K.HOP, -.1)) return d; }
  }
  const danger = here.kind === 'thin' ? true : here.kind === 'water' ? s.x + here.v * hold < -.5 || s.x + here.v * hold > COLS - .5 : here.kind !== 'snow' && !ok(s.row, s.x, t, hold + .1);
  if (danger) for (const [d, row, x] of [['left', s.row, s.x - 1], ['right', s.row, s.x + 1], ['down', s.row - 1, s.x]].sort(() => Math.random() - .5)) if (ok(row, x, t + K.HOP, hold)) return d;
  return null;
}
const level = () => { const l = Math.min(6, G.score.me); return { pace: .43 - .02 * l, err: .2 - .015 * l, slip: .032 - .004 * l }; };

/* ---------- Przebieg ---------- */
const a = runner(), z = runner();            // ja i komputer
let land = world(1), prev = 0, seen = null, word = '', wordAt = -9e9, hops = 0, demo = null, ghost = null, ends = null;
const flash = (s, now) => { word = s; wordAt = now; };
const SAY = { plusk: 'Plusk!', bęc: 'Bęc!', trzask: 'Trzask!', zamieć: 'Zamieć!' };
const num = v => +v.toFixed(3), time = () => (performance.now() - G.t0) / 1000;
// czy ten bieg jest przegrany: skończony i krótszy, a przy remisie późniejszy
const beaten = (n, out, last, n2, out2, last2, tie) => out && (n2 > n || out2 && n2 === n && (last2 < last || last2 === last && tie));
function tell() { me.n = a.best; me.s = [a.hearts, a.out ? 1 : 0, num(a.last), num(a.x), a.gone ? -1 : a.row]; G.push(); }
function hop(d) { if (G.phase !== 'play') return; const was = a.at; go(a, land, d, time()); if (a.at !== was) hops++; }

const fingers = new Map();
G.games.hop = {
  name: 'Hop po lodzie', head: 'Kto dojdzie dalej?', lose: 'Przegrana', exit: true,
  rule: 'Stuknij, aby skoczyć do przodu. Przesuń palcem, aby skoczyć w bok. Uważaj na sanie, wodę i cienki lód. Masz 3 serca.',
  hint: () => G.phase === 'play' && a.out ? `Koniec! Teraz gra ${G.foe() === 'Rywal' ? 'rywal' : G.foe()}` : hops < 4 ? 'Stuknij: skok. Przesuń: w bok.' : '',
  result: () => ends ? `Rzędy ${ends[0]} : ${ends[1]}${ends[0] === ends[1] ? ', zdecydował czas' : ''}. Mecze: ` : 'Mecze: ',
  show(on) { $('hop').style.display = on ? '' : 'none'; if (!on) demo = null; },
  resize() { scene(); },
  begin() {
    for (const s of [a, z]) { Object.assign(s, runner()); s.cracks = new Map(); }
    land = world(G.seed); prev = hops = 0; word = ''; wordAt = -9e9; ends = ghost = null; fingers.clear(); tell();
  },
  /* Przesunięcie działa od razu, gdy palec ruszy o 22 px, a stuknięcie po oderwaniu palca. Każdy palec liczy się osobno. */
  tap(kind, e) {
    if (e.pointerId === undefined) return hop('up');
    if (kind === 'down') { fingers.set(e.pointerId, [e.clientX, e.clientY]); return; }
    const p = fingers.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1], far = Math.max(Math.abs(dx), Math.abs(dy)) > 22;
    if (far || kind === 'up') fingers.delete(e.pointerId);
    if (e.type === 'pointercancel') return;
    if (far) hop(Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'up' : 'down'); else if (kind === 'up') hop('up');
  },
  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot', s = !bot && o.s && o.s.length === 5 ? o.s : null; prev = now;
    const how = advance(a, land, t, dt); if (how) flash(a.out ? 'Koniec!' : SAY[how], now);
    if (bot) { const d = brain(z, land, t, level()); if (d) go(z, land, d, t); advance(z, land, t, dt); G.bot.n = z.best; }
    tell();
    const r = bot ? [z.best, z.out, num(z.last)] : [o.n, !!(s && s[1]), s ? s[2] : 0], my = [a.best, a.out, num(a.last)]; ends = [a.best, r[0]];
    if (beaten(...my, ...r, !G.penguin)) return G.finish(false);
    if (bot && beaten(...r, ...my, false)) G.finish(true);
  },
  render,
};

/* ---------- Rysowanie ---------- */
const NS = 'http://www.w3.org/2000/svg', TINT = { snow: ['light-dark(#fff,#c9e3ea)', 'light-dark(#edf7fa,#bbd8e1)'], road: ['light-dark(#9fd3e3,#2f7f93)', 'light-dark(#94cbdc,#2b778b)'], water: ['light-dark(#1f7fae,#0c3a5e)', 'light-dark(#1b77a5,#0a3556)'], thin: ['light-dark(#c9f4f5,#5bb9c6)', 'light-dark(#bdeef0,#54b0be)'], train: ['light-dark(#7d95ad,#3c5268)', 'light-dark(#7d95ad,#3c5268)'] };
let U = 55, RH = 47, X0 = 0, cam = null, low = null, view = null;                // view: które rzędy są teraz narysowane
const el = html => { const g = document.createElementNS(NS, 'g'); g.innerHTML = html; return g; };
const px = c => (c + .5) * U;

function scene() {
  const { W, H } = G; U = Math.min(W / COLS, H * .62 / COLS); RH = U * .86; X0 = (W - U * COLS) / 2; view = null; cam = low = null;
  const side = X0 > 1 ? `<rect width="${X0}" height="${H}" fill="var(--snow)"/><rect x="${W - X0}" width="${X0}" height="${H}" fill="var(--snow)"/>` : '';
  $('hop').innerHTML = `<rect width="${W}" height="${H}" fill="var(--snow)"/><g id="hpWorld"><g id="hpRows"></g><g id="hpFlag"><path d="M${-X0} 0H${W}" stroke="#e5243b" stroke-width="4" stroke-dasharray="10 8"/><rect rx="11" height="24" fill="#e5243b"/><text class="ice" font-size="15"></text></g>
<g id="hpStorm"><path fill="#fff" opacity=".55"/><path fill="#fff"/><g stroke="#a9cbd8" stroke-width="4" stroke-linecap="round" fill="none"><path d="M30 60h70q16 0 16-12t-13-11M${W * .45} 90h90q18 0 18 14t-14 13M${W * .7} 50h60"/></g></g></g>${side}<path id="hpTop" d="M0 0H${W}V72Q${W * .92} 88 ${W * .8} 74T${W * .6} 76T${W * .4} 74T${W * .2} 77T0 74Z" fill="var(--ice)" stroke="var(--snow)" stroke-width="6"/>
<g id="hpBoard" class="tale"></g>`;
  $('hpFoe')?.remove();
}
const runnerEl = id => { const g = el(`<ellipse class="s" rx="${U * .36}" ry="${U * .11}" fill="#0b2545" opacity=".22"/><g class="b"><use/></g><text class="ice" font-size="13" stroke="#0b2545" stroke-width="4" paint-order="stroke" stroke-linejoin="round"></text>`); g.id = id; return g; };

const THING = [
  '', `<use href="#pine" transform="scale(.8)"/>`,
  `<ellipse cx="6" cy="2" rx="30" ry="8" fill="#0b2545" opacity=".15"/><circle cy="-20" r="23" fill="#fff" stroke="#9fc3cd" stroke-width="2.5"/><circle cy="-52" r="16" fill="#fff" stroke="#9fc3cd" stroke-width="2.5"/><path d="M-12-41Q0-34 12-41L14-35Q0-27-14-35Z" fill="#e5243b"/><circle cx="-5" cy="-55" r="2.4" fill="#0b2545"/><circle cx="6" cy="-55" r="2.4" fill="#0b2545"/><path d="M1-52 15-49 1-47Z" fill="#ff9d1c"/><path d="M-13-65H13V-69H8V-82H-8V-69H-13Z" fill="#0b2545"/>`,
  `<ellipse cx="6" cy="2" rx="34" ry="8" fill="#0b2545" opacity=".15"/><rect x="-30" y="-34" width="60" height="34" rx="4" fill="#14735a"/><path d="M0-34V0M-30-17H30" stroke="#ffc21a" stroke-width="7"/><rect x="-18" y="-60" width="38" height="26" rx="4" fill="#e5243b"/><path d="M1-60V-34M-18-47H20" stroke="#fff" stroke-width="6"/><path d="M1-60Q-14-74-15-63T1-60Q16-74 17-63T1-60Z" fill="#fff"/>`];
function build(w, i) {
  const r = w.row(i), { W } = G, L = -X0, top = -RH * .66, g = el(''), k = U / 100; g.setAttribute('transform', `translate(0 ${-i * RH})`);
  let h = `<rect x="${L}" y="${top}" width="${W}" height="${RH + 1}" fill="${TINT[r.kind][mod(i, 2)]}"/>`;
  if (r.kind === 'road') h += `<path d="M${L} ${top + RH * .28}H${W}M${L} ${top + RH * .8}H${W}" stroke="light-dark(#d5eef5,#4b9bad)" stroke-width="3" stroke-dasharray="${U * .5} ${U * .22}" stroke-dashoffset="${i * 17 % 40}"/>`;
  if (r.kind === 'train') h += `<path d="M${L} ${-RH * .1}H${W}" stroke="#5b4636" stroke-width="${RH * .46}" stroke-dasharray="7 11"/><path d="M${L} ${-RH * .26}H${W}M${L} ${RH * .06}H${W}" stroke="#dfe9f0" stroke-width="4"/>`;
  if (r.kind === 'water') h += `<path d="${[0, 1, 2, 3].map(q => `M${(q * 1.9 + i * .7 % 1.6) * U} ${top + RH * (.3 + .4 * (q % 2))}q8-6 16 0t16 0`).join('')}" stroke="#8fd3ee" stroke-opacity=".6" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (r.kind === 'snow' && w.row(i - 1).kind !== 'snow') h += `<rect x="${L}" y="${top + RH - 5}" width="${W}" height="6" fill="light-dark(#b9dbe6,#8db6c3)"/>`;
  if (r.kind === 'thin') for (let c = 0; c < COLS; c++) h += r.block[c]
    ? `<ellipse cx="${px(c)}" cy="${top + RH * .5}" rx="${U * .44}" ry="${RH * .42}" fill="#fff"/><ellipse cx="${px(c)}" cy="${top + RH * .54}" rx="${U * .38}" ry="${RH * .34}" fill="light-dark(#1f7fae,#0c3a5e)"/>`
    : `<rect x="${px(c) - U * .47}" y="${top + 2}" width="${U * .94}" height="${RH - 4}" rx="7" fill="#fff" opacity=".28"/><path class="c${c}" transform="translate(${px(c)} ${top + RH / 2}) scale(${k})" d="M0 0-14-30M0 0 30-22M0 0 38 16M0 0 6 34M0 0-34 22M0 0-40-8M-14-30-4-38M30-22 40-34M-34 22-28 34" stroke="#1f7fae" stroke-width="5" fill="none" stroke-linecap="round" style="display:none"/><ellipse class="h${c}" cx="${px(c)}" cy="${top + RH * .52}" rx="${U * .42}" ry="${RH * .4}" fill="light-dark(#1f7fae,#0c3a5e)" style="display:none"/>`;
  g.innerHTML = h + '<g class="m"></g>' + (r.kind === 'snow' ? r.block.map((b, c) => b ? `<g transform="translate(${px(c)} ${b === 1 ? 2 : 0}) scale(${k * 1.05})">${THING[b]}</g>` : '').join('') : '')
    + (r.kind === 'train' ? [.12, COLS - .12].map(c => `<g transform="translate(${c * U} ${RH * .28})"><rect x="-3" y="-44" width="6" height="44" fill="#0b2545"/><circle class="lamp" cy="-46" r="9" fill="#5d2430" stroke="#0b2545" stroke-width="3"/></g>`).join('') : '');
  const m = g.querySelector('.m'), cars = [], flip = r.v < 0 ? -1 : 1;
  for (let q = 0; q < (r.n || 0); q++) {
    const c = r.art === 'kra' ? el(`<path d="M${-r.len * U / 2} ${-RH * .06}q-3 ${-RH * .36} ${U * .2} ${-RH * .42}L${r.len * U / 2 - U * .24} ${-RH * .5}q${U * .24} 0 ${U * .23} ${RH * .4}L${r.len * U / 2 - U * .12} ${RH * .2}Q0 ${RH * .3} ${-r.len * U / 2 + U * .1} ${RH * .2}Z" fill="#8fc9dd"/><path d="M${-r.len * U / 2} ${-RH * .12}q-3 ${-RH * .32} ${U * .2} ${-RH * .36}L${r.len * U / 2 - U * .24} ${-RH * .5}q${U * .24} 0 ${U * .23} ${RH * .34}L${r.len * U / 2 - U * .12} ${RH * .08}Q0 ${RH * .18} ${-r.len * U / 2 + U * .1} ${RH * .08}Z" fill="light-dark(#fff,#dcf0f5)"/>`)
      : r.art === 'kula' ? el(`<ellipse cx="4" cy="3" rx="44" ry="9" fill="#0b2545" opacity=".18"/><circle cy="-42" r="45" fill="#fff" stroke="#0b2545" stroke-width="5"/><g class="r" transform="translate(0 -42)"><path d="M-26-14Q-4-34 22-18M-30 12Q-8-2 12 8M4 30Q20 26 30 12" stroke="#a9cbd8" stroke-width="7" fill="none" stroke-linecap="round"/></g>`)
      : el(`<use href="#${{ sanie: 'hpSled', ratrak: 'hpPlow', ekspres: 'hpTrain' }[r.art]}"/>`);
    m.append(c); cars.push(c);
  }
  return { g, r, m, cars, flip, i };
}
/* Rysuje rzędy od dolnego do górnego brzegu ekranu; wyższy rząd leży dalej, więc trafia pod niższe. */
function rows(w, from, to, t, s) {
  const box = $('hpRows'); if (!view || view.w !== w) { box.innerHTML = ''; view = { w, map: new Map() }; }
  for (const [i, v] of view.map) if (i < from || i > to) { v.g.remove(); view.map.delete(i); }
  for (let i = from; i <= to; i++) if (!view.map.has(i)) { const v = build(w, i); let before = null; for (const c of box.children) if (+c.dataset.i < i) { before = c; break; } v.g.dataset.i = i; box.insertBefore(v.g, before); view.map.set(i, v); }
  const k = U / 100;
  for (const v of view.map.values()) {
    const r = v.r;
    v.cars.forEach((c, q) => { const x = place(r, q, t), on = Math.abs(x - 3) < COLS / 2 + r.len / 2 + X0 / U + .2; c.style.display = on ? '' : 'none'; if (!on) return;
      if (r.art === 'kra') c.setAttribute('transform', `translate(${px(x)} 0)`); else { c.setAttribute('transform', `translate(${px(x)} ${RH * .16}) scale(${k * v.flip} ${k})`); if (r.art === 'kula') c.querySelector('.r').setAttribute('transform', `translate(0 -42) rotate(${mod(x / .45 * 57.3 * v.flip, 360)})`); } });
    if (r.kind === 'train') { const x = place(r, 0, t), away = (r.v > 0 ? -x : x - 6) - r.len / 2, on = away > -r.len - COLS && away < 21 && (G.calm || Math.floor(t * 7) % 2); v.g.querySelectorAll('.lamp').forEach(l => l.setAttribute('fill', on ? '#ff4d5e' : '#5d2430')); }
    if (r.kind === 'thin') for (let c = 0; c < COLS; c++) if (!r.block[c]) { const at0 = s.cracks.get(key(v.i, c)), age = at0 === undefined ? 99 : t - at0; v.g.querySelector('.c' + c).style.display = age < K.CRACK ? '' : 'none'; v.g.querySelector('.h' + c).style.display = age >= K.CRACK && age < K.CRACK + 4 ? '' : 'none'; }
  }
}
/* Postać siedzi w grupie swojego rzędu, dzięki czemu choinka z niższego rzędu ją zasłania. */
function person(id, s, t, skin, name) {
  let g = $(id); if (!g) g = runnerEl(id);
  const p = clamp((t - s.at) / K.HOP, 0, 1), row = s.fr + (s.row - s.fr) * p, x = s.fx + (s.x - s.fx) * p, host = view.map.get(Math.min(s.fr, s.row)) || view.map.get(s.row); if (!host) { g.remove(); return; }
  if (g.parentNode !== host.g) host.g.append(g);
  const lost = s.gone ? clamp((t - s.gone + 1) / .55, 0, 1) : 0, wet = lost && s.how !== 'bęc', up = Math.sin(p * Math.PI) * U * .32, k = U / 100 * .72, b = g.querySelector('.b'), nudge = Math.max(0, 1 - (t - s.bump) / .15) * 4;
  g.setAttribute('transform', `translate(${px(x)} ${(host.i - row) * RH})`);
  b.setAttribute('transform', `translate(0 ${-U * .34 - up + (wet ? lost * U * .3 : -Math.sin(lost * Math.PI) * U * .9) + nudge}) rotate(${s.how === 'bęc' ? lost * 200 : s.side * Math.sin(p * Math.PI) * 14}) scale(${k * (wet ? 1 - lost * .7 : 1)} ${k * (wet ? 1 - lost * .9 : 1 - nudge * .02)})`);
  b.setAttribute('opacity', lost ? 1 - lost ** 3 : 1); g.querySelector('.s').setAttribute('opacity', lost ? 0 : .22); G.wear(g.querySelector('use'), skin);
  const n = g.querySelector('text'); if (n.textContent !== name) n.textContent = name; n.setAttribute('y', -U * .95 - up); n.style.display = lost ? 'none' : ''; return g;
}

function render(now, t) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', ended = phase === 'end', T = ended ? (G.endAt - G.t0) / 1000 : t;
  let w = land, s = a, clock = T;
  if (home) {                                 // pokaz nad panelem: ktoś biegnie po tym samym lodzie
    if (!demo) { demo = { w: world(4), s: runner(), at: now, prev: now }; cam = low = null; }
    clock = calm ? 0 : (now - demo.at) / 1000; const dt = Math.min(.05, (now - demo.prev) / 1000); demo.prev = now;
    if (!calm) { const d = brain(demo.s, demo.w, clock, { pace: .5, err: .03, slip: 0 }); if (d) go(demo.s, demo.w, d, clock); advance(demo.s, demo.w, clock, dt); demo.s.storm = -99; if (demo.s.out && clock > demo.s.gone) demo = { w: world(demo.w.seed + 1), s: runner(), at: now, prev: now }; }
    w = demo.w; s = demo.s;
  } else if (demo) { demo = null; cam = low = null; }
  $('hpTop').style.display = home ? '' : 'none';
  const line = home || ended && G.settled ? H - G.sheetH - U * 1.1 : H * .7, row = s.gone && t < s.gone ? s.row : s.row;
  low = low === null ? line : low + (line - low) * .12; cam = cam === null ? row : cam + (row - cam) * (calm ? 1 : .14);
  $('hpWorld').setAttribute('transform', `translate(${X0} ${low + cam * RH})`);
  rows(w, Math.max(-9, Math.floor(cam - (H - low) / RH) - 1), Math.ceil(cam + low / RH) + 2, clock, s);

  // rywal: duszek w tym samym świecie, a po jego końcu linia z wynikiem do pobicia
  const o = home ? null : G.rival(), name = G.foe(), bot = G.mode === 'bot', st = !bot && o && o.r === me.r && o.s && o.s.length === 5 ? o.s : null;
  const foe = home ? null : bot ? { n: z.best, hearts: z.hearts, out: z.out } : st ? { n: o.n, hearts: st[0], out: st[1] > 0 } : { n: 0, hearts: K.HEARTS, out: false };
  let shown = null;
  if (foe && bot && !(z.out && z.gone && t > z.gone)) shown = z;
  else if (foe && !bot && !foe.out && (!st || st[4] >= 0)) {
    const x = st ? clamp(st[3], -1, COLS) : 3, r = st ? Math.round(st[4]) : 0;
    if (!ghost) ghost = { ...runner(), x, fx: x, row: r, fr: r };
    if (r !== ghost.row || Math.abs(x - ghost.x) > .6) Object.assign(ghost, { fx: ghost.x, fr: Math.abs(r - ghost.row) > 1 ? r : ghost.row, x, row: r, at: T }); else ghost.x += (x - ghost.x) * .5;
    shown = ghost;
  }
  if (shown) { const g = person('hpFoe', shown, T, G.skin.opp.body, name); g?.setAttribute('opacity', .6); } else $('hpFoe')?.remove();
  const mine = person('hpMe', s, clock, G.skin.me.body, ''); if (mine?.nextSibling) mine.parentNode.append(mine);   // ja zawsze nad duszkiem
  const flag = $('hpFlag'), mark = foe && foe.out; flag.style.display = mark ? '' : 'none';
  if (mark) { const n = flag.querySelector('text'), txt = `${name} ${foe.n}`, wd = txt.length * 8.5 + 18; if (n.textContent !== txt) n.textContent = txt; flag.setAttribute('transform', `translate(0 ${-(foe.n + 1) * RH + RH * .34})`); const b = flag.querySelector('rect'); b.setAttribute('width', wd); b.setAttribute('x', U * COLS - wd - 6); b.setAttribute('y', -12); n.setAttribute('x', U * COLS - wd / 2 - 6); n.setAttribute('y', 5.5); }

  const storm = $('hpStorm'); storm.style.display = home || s.storm < cam - (H - low) / RH - 2 ? 'none' : '';
  if (!home) {
    storm.setAttribute('transform', `translate(${-X0} ${-(s.storm + .5) * RH + RH * .5})`);
    [...storm.children].slice(0, 2).forEach((p, q) => { const f = calm ? 0 : now / (q ? 520 : 380), n = 6, st = W / n; let d = `M-10 ${H}V${20 - q * -14}`; for (let i = 0; i <= n; i++) d += `Q${(i - .5) * st} ${-26 + q * 16 + Math.sin(f + i * 1.7) * 9} ${i * st + 4} ${12 + q * 14 + Math.sin(f + i) * 5}`; p.setAttribute('d', d + `V${H}Z`); });
    storm.lastElementChild.setAttribute('transform', `translate(${calm ? 0 : Math.sin(now / 400) * 14} 0)`);
  }
  board(home, foe, name);
  G.big(home ? '' : phase === 'count' ? G.countdown(now) : ended ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : now - wordAt < 850 ? word : t < .8 ? 'Hop!' : '', W / 2, H * (phase === 'count' ? .42 : .36), phase === 'count', ended ? 0 : 52);
}
let boardKey = '';
function board(home, foe, name) {
  const b = $('hpBoard'); b.style.display = home ? 'none' : ''; if (home) return;
  const k = [a.best, a.hearts, foe.n, foe.hearts, name, G.skin.me.id, G.skin.opp.id].join('|'); if (k === boardKey && b.firstChild) return; boardKey = k;
  const x = 10, wide = 230, rh = 35, heart = (hx, y, on) => `<path transform="translate(${hx} ${y})" d="M0 7C-13-3-7-12 0-6 7-12 13-3 0 7Z" fill="${on ? '#e5243b' : 'var(--soft)'}" opacity="${on ? 1 : .35}"/>`;
  b.innerHTML = [[a.best, a.hearts, a.best >= foe.n], [foe.n, foe.hearts, foe.n > a.best]].map(([n, h, lead], i) => { const y = 12 + i * (rh + 3), my = y + rh / 2; return `<rect x="${x}" y="${y}" width="${wide}" height="${rh}" rx="11" fill="var(--sheet)" stroke="${lead ? '#ffc21a' : 'var(--shade)'}" stroke-width="${lead ? 4 : 1}"/>${G.badge(i, x + 17, my, i ? '#ffc21a' : '#e5243b')}<text class="hpN" x="${x + 33}" y="${my + 5}" style="text-anchor:start"></text><text x="${x + 136}" y="${my + 8}" font-size="23">${n}</text>${[0, 1, 2].map(q => heart(x + 174 + q * 20, my + 1, q < h)).join('')}`; }).join('');
  ['Ty', name].forEach((s, i) => { const n = b.querySelectorAll('.hpN')[i]; n.textContent = s; n.setAttribute('font-size', Math.min(16, 134 / s.length)); });
}
G.games.hop.test = { K, COLS, world, runner, go, advance, brain, level, near, place, a, z, get land() { return land; }, get ghost() { return ghost; } };
}
