/* Kręgle. Gracze rzucają na zmianę na wspólnym torze. Jednostką jest szerokość toru: x od -0,5 do 0,5,
   z to odległość od gracza (pierwszy kręgiel stoi w D). Cały stan gry to dwie listy rzutów.
   me.s = [x mojej kuli, a potem każdy mój rzut: x, kierunek, prędkość, podkręcenie, maska stojących kręgli].
   Rzut jest policzony od razu w chwili puszczenia kuli, a oba telefony tylko odtwarzają ten sam ruch, więc
   fizyka używa stałego kroku oraz wyłącznie + - * / i pierwiastka, które wszędzie dają ten sam wynik.
   Kto rzuca i kto wygrał, wynika z obu list, więc każdy telefon dochodzi do tego sam. */
{
const { $, at, me } = G;
const FRAMES = 5;                            // liczba kolejek; przy remisie dogrywka po jednym rzucie
/* AIM czułość kierunku, HOOK siła podkręcenia, V0-V1 prędkość kuli, GAIN jak szybko rośnie z prędkością palca (px/ms),
   WILD od jakiej prędkości i jak mocno kulę znosi na boki, M masa kuli względem kręgla, E sprężystość,
   LIE jak szeroko zahacza przewrócony kręgiel, TIP jak lekko się przewraca, DRAG tarcie kręgli. */
const K = { AIM: .3, HOOK: .42, V0: 2.1, V1: 6.6, GAIN: 1.1, WILD: [5, .012], M: 3.6, E: .62, LIE: .078, TIP: .2, DRAG: 1.9 };
// siła rzutu: od jakiej prędkości, nazwa, kolor na wskaźniku
const POWER = [[0, 'Lekko', '#4fcad3'], [3.2, 'Średnio', '#2f9e6e'], [4.4, 'Mocno', '#ffc21a'], [5.6, 'Petarda!', '#e5243b']];
const power = v => POWER.findLastIndex(p => v >= p[0]);
const D = 4, BR = .105, PR = .058, ROW = .2511, END = D + 3 * ROW + .42, STEP = 1 / 240, ALL = 1023;
const SPOT = [[0, 0], [-.5, 1], [.5, 1], [-1, 2], [0, 2], [1, 2], [-1.5, 3], [-.5, 3], [.5, 3], [1.5, 3]].map(([x, r]) => [x * .29, D + r * ROW]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;

/* ---------- Fizyka ---------- */
const launch = (r, up) => ({ t: 0, over: false, b: { x: r.x, z: 0, vx: r.dir * r.v, vz: r.v, spin: r.spin, gutter: false },
  pins: SPOT.map(([x, z], i) => ({ i, x, z, vx: 0, vz: 0, down: false, at: 0, side: 1 })).filter(p => up >> p.i & 1) });
function bump(s, p) { if (!p.down && p.vx * p.vx + p.vz * p.vz > K.TIP * K.TIP) { p.down = true; p.at = s.t; p.side = p.vx < 0 ? -1 : 1; } else if (!p.down) p.vx = p.vz = 0; }
function tick(s) {
  const { b, pins } = s; s.t += STEP;
  if (!b.gutter) { b.vx += b.spin * K.HOOK * STEP; if ((b.x > .5 || b.x < -.5) && b.z < END) { b.gutter = true; b.side = b.x < 0 ? -1 : 1; b.vx = 0; b.x = b.side * .59; } }
  b.x += b.vx * STEP; b.z += b.vz * STEP;
  let live = b.z < END + .3;
  for (const p of pins) {
    const v = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (v > 0) { const k = Math.max(0, v - K.DRAG * STEP) / v; p.vx *= k; p.vz *= k; p.x += p.vx * STEP; p.z += p.vz * STEP; if (k > 0) live = true; }
    if (p.x > .64 && p.vx > 0 || p.x < -.64 && p.vx < 0) p.vx *= -.5;
    if (p.z > END) { p.vx = p.vz = 0; p.gone = true; continue; }
    if (b.gutter) continue;
    const r = BR + (p.down ? K.LIE : PR), dx = p.x - b.x, dz = p.z - b.z, d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 0) {
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rel = (b.vx - p.vx) * nx + (b.vz - p.vz) * nz;
      if (rel > 0) { const j = (1 + (p.down ? .2 : K.E)) * rel / (1 / K.M + 1); b.vx -= j / K.M * nx; b.vz -= j / K.M * nz; p.vx += j * nx; p.vz += j * nz; }
      p.x = b.x + nx * r; p.z = b.z + nz * r; bump(s, p);
    }
  }
  for (let i = 0; i < pins.length; i++) for (let k = i + 1; k < pins.length; k++) {
    const p = pins[i], q = pins[k]; if (!p.vx && !p.vz && !q.vx && !q.vz || p.gone || q.gone) continue;
    const r = (p.down ? K.LIE : PR) + (q.down ? K.LIE : PR), dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz;
    if (d2 >= r * r || !d2 || p.down && q.down) continue;            // dwa leżące kręgle już sobie nie przeszkadzają
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rel = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
    if (rel > 0) { const j = (1 + K.E) * rel / 2; p.vx -= j * nx; p.vz -= j * nz; q.vx += j * nx; q.vz += j * nz; }
    bump(s, p); bump(s, q);
  }
  if (b.vz < .3 && b.z < END) b.vz = .3;                              // kula zawsze dojeżdża do końca
  if (!live || s.t > 7) s.over = true;
}
const standing = s => s.pins.reduce((m, p) => p.down ? m : m | 1 << p.i, 0);
const outcome = (r, up) => { const s = launch(r, up); while (!s.over) tick(s); return standing(s); };
const r3 = v => Math.round(v * 1000) / 1000;
const wild = v => gauss() * Math.max(0, v - K.WILD[0]) * K.WILD[1];      // losuje tylko rzucający, a rywal dostaje gotowy kierunek
const shape = (x, dir, v, spin) => ({ x: r3(clamp(x, -.38, .38)), dir: r3(clamp(dir, -.14, .14)), v: r3(clamp(v, K.V0, K.V1)), spin: r3(clamp(spin, -1, 1)) });

/* ---------- Punktacja ---------- */
function card(rolls) {
  const frames = [], flat = []; let f = null, up = ALL;
  for (const r of rolls) {
    if (!f || f.done) { f = { at: flat.length, pins: [], done: false }; frames.push(f); up = ALL; }
    const left = r.mask & up, n = bits(up) - bits(left), i = frames.length - 1, p = f.pins; flat.push(n); p.push(n); up = left;
    if (i >= FRAMES) f.done = true;
    else if (i < FRAMES - 1) f.done = !up || p.length === 2;
    else { if (!up) up = ALL; f.done = p.length === 3 || p.length === 2 && p[0] + p[1] < 10; }
  }
  let score = 0;
  frames.forEach((f, i) => {
    const p = f.pins, n = p.reduce((a, b) => a + b, 0); score += n;
    if (i < FRAMES - 1 && n === 10) score += (flat[f.at + p.length] || 0) + (p.length === 1 ? flat[f.at + 2] || 0 : 0);   // premia za strike i spare
  });
  return { frames, score, full: frames.filter(f => f.done).length, up: f && !f.done ? up : ALL, mid: !!f && !f.done };
}
function marks(f) {
  let left = 10; return f.pins.map((n, i) => { const was = left; left = left - n || 10; return n === 10 && was === 10 ? 'X' : n === was ? '/' : n || '–'; }).join(f.pins.length > 2 ? '' : ' ');
}
// 1 = rzuca zaczynający, 2 = drugi gracz, 0 = koniec meczu
const whose = (a, b) => a.full === b.full && a.full >= FRAMES && a.score !== b.score ? 0 : a.full <= b.full ? 1 : 2;

/* ---------- Przebieg ---------- */
let mine = [], his = [], seen = [0, 0];      // rzuty i ile z nich już pokazałem: [moje, rywala]
let first = true, cur = null, ballX = 0, hisX = 0, word = '', wordAt = -9e9, prev = 0, tried = false, plan = null, rack = [], cheer = [-9e9, -9e9], zoom = 1, V = null, demo = null, boardKey = '';
const mineCard = () => card(mine.slice(0, seen[0])), hisCard = () => card(his.slice(0, seen[1]));
const turn = () => { const a = mineCard(), b = hisCard(), w = first ? whose(a, b) : whose(b, a); return !w ? 0 : (w === 1) === first ? 1 : 2; };   // 1 = ja, 2 = rywal
const flash = (s, now) => { word = String(s); wordAt = now; };

function play(who, r, up) { cur = { who, r, up, sim: launch(r, up), acc: 0, hold: 0 }; }
function bowl(x, dir, v, spin) {
  const up = mineCard().up, r = shape(x, dir, v, spin); r.mask = outcome(r, up);
  tried = true; mine.push(r); play(0, r, up); tell();
}
function tell() { me.n = mineCard().score; me.s = [r3(ballX), ...mine.flatMap(r => [r.x, r.dir, r.v, r.spin, r.mask])]; G.push(); }
function hear(s) {                           // lista rywala tylko rośnie; dopisuję z niej nowe rzuty
  hisX = clamp(s[0], -.38, .38);
  for (let i = 1 + his.length * 5; i + 4 < s.length && his.length < 31; i += 5) his.push({ ...shape(s[i], s[i + 1], s[i + 2], s[i + 3]), mask: Math.round(clamp(s[i + 4], 0, ALL)) });
}
/* Komputer sprawdza kilkanaście torów i wybiera najlepszy, a potem trochę chybia. */
function aim(up, err) {
  let best = -1, out = null;
  for (let i = 0; i < 16; i++) {
    const x = (Math.random() - .5) * .5, to = (Math.random() - .5) * .9, r = shape(x, (to - x) / D, 2.6 + Math.random() * 3.4, 0), n = 10 - bits(outcome(r, up)); if (n > best) { best = n; out = r; }
  }
  return shape(out.x + gauss() * err * .3, out.dir + gauss() * err / D + wild(out.v), out.v, gauss() * .12);
}
const level = () => .135 - .012 * Math.min(6, G.score.me);

/* Siła rzutu to najszybszy fragment ruchu (co najmniej 28 ms), a nie średnia od dotknięcia ekranu,
   bo palec często chwilę stoi albo rusza powoli, zanim machnie. */
function swift(log) {
  let best = 0;
  for (let i = 1; i < log.length; i++) for (let j = i + 1; j < log.length; j++) { const dt = log[j].t - log[i].t; if (dt >= 28) { best = Math.max(best, (log[i].y - log[j].y) / dt); break; } }
  return best;
}
const fingers = new Map();
G.games.kregle = {
  name: 'Kręgle', head: 'Kto zbije więcej?', lose: 'Przegrana', exit: true,
  rule: `Przesuń kulę na boki i machnij palcem w górę: im szybciej, tym mocniej. Zakręć machnięciem, a kula skręci. Lekka skręca najbardziej. ${FRAMES} kolejek.`,
  hint() {
    if (cur) return ''; const w = turn(), who = G.foe() === 'Rywal' ? 'rywal' : G.foe();
    if (w && Math.min(mineCard().full, hisCard().full) >= FRAMES) return 'Dogrywka! ' + (w === 1 ? 'Twój rzut' : 'Rzuca ' + who);
    return !w ? '' : G.phase === 'count' ? w === 1 ? 'Zaczynasz' : 'Zaczyna ' + who : w === 2 ? 'Rzuca ' + who : tried ? 'Twój rzut' : 'Przesuń kulę i machnij w górę';
  },
  result: () => `Punkty ${mineCard().score} : ${hisCard().score}. Mecze: `,
  show(on) { $('kregle').style.display = on ? '' : 'none'; if (!on) demo = null; },
  resize() { scene(); },
  begin(starts) {
    first = starts; mine = []; his = []; seen = [0, 0]; cur = plan = null; ballX = hisX = 0; word = ''; wordAt = -9e9; cheer = [-9e9, -9e9]; prev = 0; tried = false; zoom = 1; boardKey = ''; fingers.clear();
    rack = SPOT.map(() => performance.now()); tell();
  },
  tap(kind, e) {
    if (e.pointerId === undefined) return;
    const now = e.timeStamp || performance.now(), ready = (G.phase === 'play' || G.phase === 'count') && !cur && turn() === 1;
    if (kind === 'down') { if (ready && !fingers.size) fingers.set(e.pointerId, { log: [{ t: now, x: e.clientX, y: e.clientY }] }); return; }
    const p = fingers.get(e.pointerId); if (!p) return;
    if (kind === 'up') fingers.delete(e.pointerId); if (!ready || e.type === 'pointercancel') return;
    const log = p.log, was = log[log.length - 1], x = e.clientX, y = e.clientY; log.push({ t: now, x, y });
    while (log.length > 3 && now - log[0].t > 170) log.shift();
    const f = log[0], up = f.y - y, dx = x - f.x, speed = up / Math.max(16, now - f.t), flick = speed > .3 && up > 18 && up > Math.abs(dx) * .8;
    if (!flick) { ballX = clamp(ballX + (x - was.x) / V.S * 1.1, -.38, .38); return; }
    if (G.phase !== 'play' || up < 45 || kind !== 'up' && up < 170) return;       // rzut po puszczeniu palca albo po długim ruchu
    const m = log.find(q => f.y - q.y >= up / 2) || was, bend = (x - m.x) / Math.max(8, m.y - y) - (m.x - f.x) / Math.max(8, f.y - m.y);
    fingers.delete(e.pointerId);
    const v = clamp(K.V0 + K.GAIN * (Math.max(speed, swift(log)) - .35), K.V0, K.V1);
    bowl(ballX, dx / up * K.AIM + wild(v), v, Math.sign(bend) * Math.max(0, Math.abs(bend) - .15) * 1.5);
  },

  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot'; prev = now;
    if (!bot) { if (o.s && o.s.length) hear(o.s); if (!cur) tell(); }
    if (cur) return advance(now, dt);
    const w = turn();
    if (!w) return G.finish(mineCard().score > hisCard().score);
    if (w === 1) return;
    if (his.length > seen[1]) { const c = hisCard(); return play(1, his[seen[1]], c.up); }
    if (bot) {
      const up = hisCard().up; plan ||= { r: aim(up, level()), at: now + 900 + Math.random() * 500 };
      hisX += (plan.r.x - hisX) * Math.min(1, dt * 5);
      if (now > plan.at) { const r = plan.r; r.mask = outcome(r, up); his.push(r); plan = null; }
    }
  },
  render,
};

/* Odtwarzanie rzutu, a po nim chwila na obejrzenie wyniku. */
function advance(now, dt) {
  const s = cur.sim;
  if (!s.over) { cur.acc += dt; while (cur.acc >= STEP && !s.over) { tick(s); cur.acc -= STEP; } if (!s.over) return; }
  if (!cur.hold) {
    for (const p of s.pins) if (p.down === !!(cur.r.mask >> p.i & 1)) { p.down = !p.down; p.at = s.t; }   // ważny jest wynik ogłoszony przez rzucającego
    const n = bits(cur.up) - bits(cur.r.mask & cur.up), left = cur.r.mask & cur.up; seen[cur.who]++; cur.hold = now + 1150; cur.done = now;
    if (!left) cheer[cur.who] = now;
    flash(!left ? cur.up === ALL ? 'Strike!' : 'Spare!' : n ? n : s.b.gutter ? 'Rynna!' : 'Pudło!', now);
    if (cur.who) G.bot.n = hisCard().score; else tell();
  }
  if (now < cur.hold) return;
  const after = cur.who ? hisCard() : mineCard(), next = turn(), up = next === 1 ? mineCard().up : next === 2 ? hisCard().up : after.up, old = standing(s) & cur.up;
  rack = SPOT.map((_, i) => up >> i & 1 && !(old >> i & 1 && up === old) ? now : -9e9);     // nowe kręgle zjeżdżają z góry
  if (next === 1) ballX = after.mid && !cur.who ? ballX : 0; cur = null;
}

/* ---------- Rysowanie ---------- */
// rzut z perspektywą: Y i szerokość zależą liniowo od s, więc proste zostają prostymi
const view = (cx, yb, yt, S) => { const A = (yb - yt) * 2, y0 = yt - A / 2; return { cx, S, yt, at: (x, z) => { const s = 4 / (z + 4); return [cx + x * S * s, y0 + A * s, S * s]; } }; };
const poly = (V, pts) => 'M' + pts.map(([x, z]) => V.at(x, z).slice(0, 2).map(v => v.toFixed(1)).join(' ')).join('L') + 'Z';
const PIN = `<path d="M-4.2 0C-6.8-6-6.5-12-4.6-17-3.6-20-3-22-3.4-25A4 4 0 1 1 3.4-25C3-22 3.6-20 4.6-17 6.5-12 6.8-6 4.2 0Z" fill="#fff" stroke="#0b2545" stroke-width=".9"/><path d="M1.6 -.6Q5-9 2.6-17 4.6-14 5.4-10 5.8-5 3.7-.6Z" fill="#c4dbe6"/><path d="M-3.6-20.4H3.6M-4.1-18H4.1" stroke="#e5243b" stroke-width="1.4"/><path d="M-4-27.6Q-3-36 5-34.6 2.6-32 4-27.6Z" fill="#e5243b"/><rect x="-4.9" y="-29" width="9.8" height="2.9" rx="1.4" fill="#fff" stroke="#0b2545" stroke-opacity=".35" stroke-width=".5"/><circle cx="5.4" cy="-34.2" r="1.9" fill="#fff" stroke="#0b2545" stroke-opacity=".35" stroke-width=".5"/>`;
const BALL = ['#e5243b', '#ffc21a'], DARK = ['#a51226', '#d99400'];

function scene() {
  const { W, H } = G, S = Math.min(W * .86, H * .56);
  V = view(W / 2, H * .8, Math.max(H * .325, 100 + S * .35), S); V.home = null; boardKey = '';
  $('kregle').innerHTML = `<defs><clipPath id="krClip"><circle r="100"/></clipPath></defs><rect width="${W}" height="${H}" fill="var(--ice)"/><g id="krCam"><g id="krLane"></g>
<g id="krShade" fill="#0b2545" opacity=".18">${SPOT.map(() => '<ellipse/>').join('')}</g><g id="krPins">${SPOT.map(() => `<g>${PIN}</g>`).join('')}</g>
<path id="krTail"/><ellipse id="krUnder" fill="#0b2545" opacity=".2"/><g id="krBall"><circle r="100"/><g clip-path="url(#krClip)"><path d="M100 0A100 100 0 0 1-60 80 118 118 0 0 0 62-78 100 100 0 0 1 100 0Z"/><g id="krDots" fill="#fff">${'<ellipse/>'.repeat(6)}</g></g><circle r="100" fill="none" stroke="#0b2545" stroke-width="9"/><ellipse cx="-36" cy="-44" rx="22" ry="14" fill="#fff" opacity=".75" transform="rotate(-35 -36 -44)"/></g></g>
<g id="krL"><ellipse cy="59" rx="46" ry="9" fill="var(--shade)" opacity=".5"/><use href="#penguin"/></g><g id="krR"><ellipse cy="59" rx="46" ry="9" fill="var(--shade)" opacity=".5"/><use href="#walrus"/></g><g id="krBoard" class="tale"></g><g id="krPower" class="tale" transform="translate(${W / 2} ${H - 52})"><rect x="-112" y="-30" width="224" height="62" rx="18" fill="var(--sheet)" stroke="var(--shade)"/><text y="-7" font-size="19"></text>
${POWER.map((p, i) => { const a = (p[0] || K.V0) - K.V0, b = (POWER[i + 1]?.[0] || K.V1) - K.V0, k = 192 / (K.V1 - K.V0); return `<rect x="${-96 + a * k + 1}" y="7" width="${(b - a) * k - 2}" height="12" rx="3" fill="${p[2]}"/>`; }).join('')}<path id="krNeedle" d="M0 5-7-3H7ZM0 21-7 27H7Z" fill="var(--ink)"/></g>`;
}
/* Tor, rynny i ściana z lampkami za kręglami. */
function lane(V) {
  const e = END, wall = V.at(0, e), [, wy, ws] = wall, x = v => V.cx + v * ws, top = wy - ws * .56, bulbs = ['#ffc21a', '#ff7a86', '#fff', '#4fcad3'];
  const mark = [-.3, -.15, 0, .15, .3].map((x, i) => { const z = 1.75 - Math.abs(i - 2) * .16; return `<path d="${poly(V, [[x - .022, z], [x + .022, z], [x, z + .24]])}" fill="#e5243b" opacity=".75"/>`; }).join('');
  const pine = (at, k) => `<use href="#pine" transform="translate(${x(at)} ${wy - ws * .02}) scale(${ws / 100 * k})"/>`;
  $('krLane').innerHTML = `<ellipse cx="${V.cx}" cy="${wy + ws * .12}" rx="${ws * 1.7}" ry="${ws * .2}" fill="var(--snow)"/>${pine(-1.12, .85)}${pine(1.14, .75)}${pine(-.9, .6)}${pine(.93, .62)}<path d="${poly(V, [[-.72, -1.6], [-.72, e], [.72, e], [.72, -1.6]])}" fill="#0b2545"/><path d="${poly(V, [[-.665, -1.6], [-.665, e], [-.52, e], [-.52, -1.6]])}" fill="#1d3a6d"/><path d="${poly(V, [[.665, -1.6], [.665, e], [.52, e], [.52, -1.6]])}" fill="#1d3a6d"/>
<path d="${poly(V, [[-.5, -1.6], [-.5, e], [.5, e], [.5, -1.6]])}" fill="light-dark(#c9f4f5,#3fa5b5)"/><g fill="light-dark(#fff,#7fd0da)" opacity=".6">${[-.36, -.02, .3].map((x, i) => `<path d="${poly(V, [[x, -1.6], [x, e], [x + .05 + i * .02, e], [x + .05 + i * .02, -1.6]])}"/>`).join('')}</g>
<path d="${poly(V, [[-.5, .3], [-.5, .34], [.5, .34], [.5, .3]])}" fill="#e5243b"/>${mark}
<rect x="${x(-.8)}" y="${top}" width="${ws * 1.6}" height="${wy - top}" fill="#0b2545"/><rect x="${x(-.8)}" y="${top}" width="${ws * .1}" height="${wy - top + ws * .05}" fill="#a51226"/><rect x="${x(.7)}" y="${top}" width="${ws * .1}" height="${wy - top + ws * .05}" fill="#a51226"/>
<path d="M${x(-.86)} ${top + 7}Q${x(-.88)} ${top - 12} ${x(-.6)} ${top - 9}Q${x(-.3)} ${top - 19} ${x(0)} ${top - 11}Q${x(.35)} ${top - 20} ${x(.62)} ${top - 9}Q${x(.89)} ${top - 12} ${x(.86)} ${top + 7}Q${x(.6)} ${top + 14} ${x(.42)} ${top + 6}Q${x(.1)} ${top + 13} ${x(-.2)} ${top + 6}Q${x(-.6)} ${top + 14} ${x(-.86)} ${top + 7}Z" fill="#fff"/>
${Array.from({ length: 9 }, (_, i) => `<circle cx="${x(-.64 + i * .16)}" cy="${top + 17 + (i % 2) * 5}" r="${ws * .022}" fill="${bulbs[i % 4]}"/>`).join('')}`;
}

function render(now, t) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', ended = phase === 'end';
  let v = V, s, who, idle = false, fade = 0;
  if (home) {                                 // pokaz nad panelem: kula wyjeżdża zza panelu i zbija kręgle
    const low = H - G.sheetH, far = clamp((low - 96) * .66, 50, 170), key = [W, H, low].join();
    if (V.home?.key !== key) { V.home = view(W / 2, low + 170, low - far * .3 - 4, far * 2); V.home.key = key; V.drawn = null; }
    v = V.home;
    if (!demo || now - demo.at > 5200) { const r = shape(.16, -.026, 3.1, 0); demo = { at: now, sim: launch(r, ALL), acc: 0, prev: now }; rack = SPOT.map(() => now); }
    s = demo.sim; const run = !calm && now - demo.at > 900; if (run) { demo.acc += Math.min(.05, (now - demo.prev) / 1000); while (demo.acc >= STEP && !s.over) { tick(s); demo.acc -= STEP; } } demo.prev = now;
    who = 0; fade = s.over ? 1 : 0;
  } else if (cur) { s = cur.sim; who = cur.who; fade = cur.hold ? clamp((now - cur.done - 500) / 350, 0, 1) : 0; }
  else { const w = turn(), c = w === 2 ? hisCard() : mineCard(); who = w === 2 ? 1 : 0; idle = true; s = launch({ x: who ? hisX : ballX, dir: 0, v: 1, spin: 0 }, ended || !w ? ALL : c.up); }
  if (V.drawn !== v) { V.drawn = v; lane(v); }

  const near = !idle && !home && !calm ? clamp((s.b.z - 1.6) / 2, 0, 1) * (1 - fade) : 0; zoom += (1 + near * .24 - zoom) * .12;
  const fy = v.yt - v.S * .3; $('krCam').setAttribute('transform', `translate(${W / 2} ${fy}) scale(${zoom.toFixed(4)}) translate(${-W / 2} ${-fy})`);

  // kręgle od najdalszego do najbliższego
  const list = s.pins.slice().sort((p, q) => q.z - p.z), kids = $('krPins').children, shades = $('krShade').children;
  for (let i = 0; i < 10; i++) {
    const p = list[i], g = kids[i], h = shades[i], on = p && !p.gone && !(p.down && fade >= 1); g.style.display = h.style.display = on ? '' : 'none'; if (!on) continue;
    const [x, y, k] = v.at(p.x, p.z), fall = p.down ? Math.min(1, (s.t - p.at + (s.over && cur?.done ? (now - cur.done) / 1000 : 0)) / .3) : 0, drop = calm || !(idle || home) ? 0 : Math.max(0, 1 - (now - rack[p.i]) / 380) ** 2 * 1.1;
    g.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - drop * k * .5 - (calm ? 0 : Math.sin(fall * Math.PI) * k * .07)).toFixed(1)}) rotate(${(p.side * fall * (78 + p.i * 3)).toFixed(1)}) scale(${(k / 100).toFixed(4)})`);
    g.setAttribute('opacity', p.down ? 1 - fade : 1 - Math.min(1, drop)); h.setAttribute('cx', x + k * .02); h.setAttribute('cy', y); h.setAttribute('rx', k * (p.down ? .12 : .07)); h.setAttribute('ry', k * .022); h.setAttribute('opacity', p.down ? 1 - fade : 1);
  }
  // kula: bombka, której kropki pokazują toczenie; za ostatnim rzędem wpada w ciemność
  const b = s.b, show = (home ? now - demo.at > 900 : !ended && (idle ? turn() : true)) && b.z < END - .02, [bx, by, bk] = v.at(b.x, Math.min(b.z, END)), sink = b.gutter ? .05 : 0;
  $('krBall').style.display = $('krUnder').style.display = show ? '' : 'none';
  if (show) {
    at($('krBall'), bx, by - bk * (BR - sink), bk * BR / 100); $('krUnder').setAttribute('cx', bx + bk * .02); $('krUnder').setAttribute('cy', by + bk * .005); $('krUnder').setAttribute('rx', bk * BR * .95); $('krUnder').setAttribute('ry', bk * BR * .3);
    const [base, dark] = $('krBall').querySelectorAll('circle,g path'); base.setAttribute('fill', BALL[who]); dark.setAttribute('fill', DARK[who]);
    [...$('krDots').children].forEach((d, i) => { const a = i * 1.047 + (calm ? .4 : b.z / BR), c = Math.cos(a); d.style.display = c > 0 ? '' : 'none'; d.setAttribute('cx', [-52, 4, 50][i % 3]); d.setAttribute('cy', -Math.sin(a) * 88); d.setAttribute('rx', 15); d.setAttribute('ry', Math.max(1, 15 * c)); });
    // kula mija kręgle: rysuję ją przed tymi, które stoją dalej, a za tymi, które są bliżej
    const cam = $('krCam'), front = b.z < D - .2 || b.gutter; if (front !== ($('krBall').nextElementSibling === null)) front ? cam.append($('krUnder'), $('krBall')) : cam.insertBefore($('krBall'), $('krPins')) && cam.insertBefore($('krUnder'), $('krBall'));
  }

  // wskaźnik siły rzutu i smuga za szybką kulą, widoczne na obu telefonach
  const roll = !home && !ended && cur, pw = roll ? power(cur.r.v) : 0; $('krPower').style.display = roll ? '' : 'none';
  if (roll) {
    const n = $('krPower').querySelector('text'), txt = `${POWER[pw][1]}  ${Math.round(cur.r.v * 5)} km/h`; if (n.textContent !== txt) n.textContent = txt;
    const up = calm ? 1 : Math.min(1, s.t / .35); $('krNeedle').setAttribute('transform', `translate(${-96 + 192 * (cur.r.v - K.V0) / (K.V1 - K.V0) * (1 - (1 - up) ** 2)} 0)`);
  }
  const hot = show && !idle && !b.gutter && b.vz > POWER[2][0] && b.z > .1, tail = $('krTail'); tail.style.display = hot ? '' : 'none';
  if (hot) { const len = Math.min(b.z, (b.vz - 3.6) * .42), back = b.x - b.vx / b.vz * len; tail.setAttribute('d', poly(v, [[b.x - BR * .9, b.z], [back, b.z - len], [b.x + BR * .9, b.z]])); tail.setAttribute('fill', b.vz > POWER[3][0] ? '#ff9d1c' : '#fff'); tail.setAttribute('opacity', .75); }

  // widzowie po bokach: pingwin i mors, podskakują przy strike i spare oraz po wygranej
  const [, cy, ck] = v.at(0, D + .2), mePenguin = home || G.penguin;
  for (const [id, sx, owner] of [['krL', -1, mePenguin ? 0 : 1], ['krR', 1, mePenguin ? 1 : 0]]) {
    const k = ck / 100 * .29 * 1.02, glad = ended ? (owner === 0) === G.won : now - cheer[owner] < 1600, hop = calm || !glad && !(home && s.over) ? 0 : Math.abs(Math.sin(now / 150 + sx)) * 16;
    const x = W / 2 + sx * Math.min(W / 2 - 46 * k - 3, ck * 1.04); at($(id), x, cy - 50 * k - hop * k * 2 + 12, k * 1.05);
  }
  board(home, now);
  const small = phase === 'play' || ended;
  G.big(home ? '' : phase === 'count' ? G.countdown(now) : ended ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : now - wordAt < 1200 ? word : '', W / 2, H * (phase === 'count' ? .55 : .5), phase === 'count' || /^\d+$/.test(word) && small && !ended, ended ? 0 : 58);
}

/* Tabela wyników: u góry ja, niżej rywal. W dogrywce kolumny przesuwają się o tyle, ile doszło kolejek. */
function board(home, now) {
  $('krBoard').style.display = home ? 'none' : ''; if (home) return;
  const a = mineCard(), b = hisCard(), w = G.phase === 'end' ? 0 : cur ? cur.who + 1 : turn(), name = G.foe(), key = [a.score, b.score, seen, w, name, G.W].join('|');
  if (key === boardKey) return; boardKey = key;
  const x = 10, y = 12, wide = Math.min(G.W - 102, 400), rh = 35, nw = 88, tw = 44, cw = (wide - nw - tw) / FRAMES, from = Math.max(0, Math.max(a.frames.length, b.frames.length) - FRAMES);
  const row = (c, i) => { const ry = y + i * (rh + 3), my = ry + rh / 2;
    return `<rect x="${x}" y="${ry}" width="${wide}" height="${rh}" rx="11" fill="var(--sheet)" stroke="${w === i + 1 ? '#ffc21a' : 'var(--shade)'}" stroke-width="${w === i + 1 ? 4 : 1}"/><circle cx="${x + 13}" cy="${my}" r="5" fill="${BALL[i]}" stroke="#0b2545" stroke-width="1.2"/><text class="krN" x="${x + 22}" y="${my + 5}" style="text-anchor:start"></text>`
      + Array.from({ length: FRAMES }, (_, k) => { const f = c.frames[k + from], cx = x + nw + cw * k; return `<path d="M${cx} ${ry + 6}v${rh - 12}" stroke="var(--soft)" stroke-opacity=".35" stroke-width="1.5"/>` + (f ? `<text x="${cx + cw / 2}" y="${my + 5.5}" font-size="${f.pins.length > 2 ? 13 : 16}">${marks(f)}</text>` : ''); }).join('')
      + `<text x="${x + wide - tw / 2}" y="${my + 8}" font-size="23">${c.score}</text>`; };
  $('krBoard').innerHTML = row(a, 0) + row(b, 1);
  ['Ty', name].forEach((s, i) => { const n = $('krBoard').querySelectorAll('.krN')[i]; n.textContent = s; n.setAttribute('font-size', Math.min(15, 106 / s.length)); });
}
G.games.kregle.test = { K, FRAMES, ALL, outcome, launch, tick, standing, shape, wild, power, POWER, card, marks, whose, aim, level, bits, turn, bowl, get mine() { return mine; }, get his() { return his; }, get seen() { return seen; }, get cur() { return cur; }, get x() { return ballX; } };
}
