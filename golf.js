/* Mini golf na lodzie. Oboje gracie jednocześnie na tych samych dołkach i widzicie piłkę rywala na żywo, ale piłki
   się nie zderzają. Każdy telefon liczy tylko swoją piłkę. Dołki zależą od losu meczu (G.seed), a ruchome przeszkody
   od czasu od startu. Jednostką jest szerokość pola: x od 0 do 1, y od 0 (góra) do TALL.
   me.s = [dołek, uderzenia, 0 celuje / 1 toczy się / 2 skończył, x, y, naciąg dx, dy, mój czas gry, potem wynik każdego dołka].
   Wygrywa mniej uderzeń, a przy remisie krótszy czas. */
{
const { $, at, me } = G;
const HOLES = 5, LIMIT = 7;                  // dołki w meczu i najwyższy wynik na jednym dołku
/* MU tarcie na lodzie, w śniegu i na szklance, FAR najdłuższe uderzenie, E sprężystość band, IN największa prędkość,
   przy której piłka wpada do dołka, RUSH ile sekund ma drugi gracz, gdy pierwszy już skończył */
const K = { MU: .5, SNOW: 2.6, GLAZE: .12, FAR: 2.7, E: .74, IN: 1, RUSH: 25 };
const TALL = 1.3, BR = .027, CUP = .05, WALL = .02, STEP = 1 / 200, INK = ['#e5243b', '#ffc21a'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r4 = v => Math.round(v * 1e4) / 1e4;
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;

/* ---------- Dołki ----------
   walls: [x1, y1, x2, y2]  balls: odbijające bombki [x, y, r]  water, snow, glaze: elipsy [x, y, rx, ry]
   mills: laski na środku [x, y, długość ramienia, prędkość]  gifts: jeżdżące prezenty [x1, y1, x2, y2, okres, faza]
   slopes: pochylnie [x, y, szer., wys., przyspieszenie w dół ekranu]  igloos: tunele [wejście x, y, wyjście x, y] */
const COURSE = [[
  { name: 'Rozgrzewka', tee: [.5, 1.14], cup: [.5, .18], balls: [[.5, .62, .075]], walls: [[0, .4, .26, .4], [.74, .4, 1, .4]] },
  { name: 'Zakręt', tee: [.22, 1.12], cup: [.22, .24], walls: [[0, .72, .62, .72]], snow: [[.82, .3, .13, .12]] },
  { name: 'Staw', tee: [.5, 1.14], cup: [.5, .2], water: [[.5, .66, .28, .15]] },
  { name: 'Brama', tee: [.24, 1.14], cup: [.78, .2], walls: [[0, .7, .38, .7], [.64, .7, 1, .7]] },
], [
  { name: 'Wiatrak', tee: [.5, 1.14], cup: [.5, .2], walls: [[0, .66, .26, .66], [.74, .66, 1, .66]], mills: [[.5, .66, .13, 1.4]] },
  { name: 'Zygzak', tee: [.2, 1.14], cup: [.8, .2], walls: [[0, .9, .66, .9], [.34, .5, 1, .5]] },
  { name: 'Prezenty', tee: [.5, 1.14], cup: [.5, .18], gifts: [[.16, .8, .84, .8, 3.4, 0], [.84, .46, .16, .46, 2.9, .2]], walls: [[0, .63, .2, .63], [.8, .63, 1, .63]] },
  { name: 'Pod górkę', tee: [.5, 1.14], cup: [.5, .2], slopes: [[0, .5, 1, .26, .95]], balls: [[.24, .36, .055], [.76, .36, .055]] },
  { name: 'Igloo', tee: [.5, 1.14], cup: [.78, .18], walls: [[0, .66, 1, .66]], igloos: [[.24, .82, .72, .5], [.78, .9, .2, .46]], balls: [[.5, .3, .055]] },
], [
  { name: 'Fliper', tee: [.5, 1.16], cup: [.5, .16], balls: [[.3, .5, .055], [.7, .5, .055], [.5, .72, .06], [.18, .82, .05], [.82, .82, .05], [.5, .32, .05]] },
  { name: 'Dwa wiatraki', tee: [.72, 1.14], cup: [.28, .18], walls: [[0, .84, .08, .84], [.62, .84, 1, .84], [0, .46, .38, .46], [.92, .46, 1, .46]], mills: [[.35, .84, .11, 1.2], [.65, .46, .11, -1.4]] },
  { name: 'Wysepka', tee: [.5, 1.14], cup: [.5, .22], water: [[.17, .28, .16, .2], [.83, .28, .16, .2]], gifts: [[.2, .62, .8, .62, 2.7, .1]], snow: [[.5, .07, .16, .05]] },
  { name: 'Szklanka', tee: [.5, 1.16], cup: [.5, .17], glaze: [[.5, .66, .44, .27]], walls: [[.3, .98, .7, .98], [0, .72, .24, .72], [.76, .72, 1, .72], [.32, .4, .68, .4]] },
]];
const rnd = (seed, k) => { let s = (seed * 73856093 ^ (k + 1) * 19349663) >>> 0; s = s + 0x6D2B79F5 >>> 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
/* Pole gotowe do gry, w połowie przypadków odbite w lustrze. */
function field(d, flip) {
  const fx = x => flip ? 1 - x : x, pts = (l, ix) => (l || []).map(q => q.map((v, i) => ix.includes(i) ? fx(v) : v));
  return { name: d.name, tee: [fx(d.tee[0]), d.tee[1]], cup: [fx(d.cup[0]), d.cup[1]], walls: pts(d.walls, [0, 2]), balls: pts(d.balls, [0]), water: pts(d.water, [0]), snow: pts(d.snow, [0]), glaze: pts(d.glaze, [0]),
    mills: pts(d.mills, [0]).map(m => [m[0], m[1], m[2], flip ? -m[3] : m[3]]), gifts: pts(d.gifts, [0, 2]), slopes: (d.slopes || []).map(s => [flip ? 1 - s[0] - s[2] : s[0], s[1], s[2], s[3], s[4]]), igloos: pts(d.igloos, [0, 2]) };
}
/* Jeden łatwy dołek, dwa średnie i dwa trudne, bez powtórek. */
function course(seed) {
  const out = []; let k = 0;
  [1, 2, 2].forEach((n, tier) => { const left = COURSE[tier].slice(); for (let i = 0; i < n; i++) out.push(field(left.splice(Math.floor(rnd(seed, k++) * left.length), 1)[0], rnd(seed, k++) < .5)); });
  return out;
}

/* ---------- Fizyka ---------- */
const GIFT = .062, IGLOO = .062, inside = (e, x, y, m = 1) => { const a = (x - e[0]) / e[2], b = (y - e[1]) / e[3]; return a * a + b * b < m; };
const giftAt = (g, t) => { const a = (t / g[4] + g[5]) * 2 * Math.PI, s = (1 - Math.cos(a)) / 2, ds = Math.sin(a) * Math.PI / g[4]; return [g[0] + (g[2] - g[0]) * s, g[1] + (g[3] - g[1]) * s, (g[2] - g[0]) * ds, (g[3] - g[1]) * ds]; };
const force = p => Math.sqrt(2 * K.MU * K.FAR * Math.pow(clamp(p, 0, 1), 1.3));
const ball = f => ({ x: f.tee[0], y: f.tee[1], vx: 0, vy: 0, safe: f.tee.slice(), roll: false, strokes: 0, done: false, tun: -1 });
// odbicie od punktu (px, py) w odległości r, który sam porusza się z prędkością (ux, uy)
function bounce(b, px, py, r, e, ux = 0, uy = 0, kick = 0) {
  const dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy; if (d2 >= r * r || !d2) return false;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, vn = (b.vx - ux) * nx + (b.vy - uy) * ny; b.x = px + nx * r; b.y = py + ny * r;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; } if (kick) { b.vx += nx * kick; b.vy += ny * kick; } return true;
}
function bar(b, x1, y1, x2, y2, r, e, spin) {
  const dx = x2 - x1, dy = y2 - y1, u = clamp(((b.x - x1) * dx + (b.y - y1) * dy) / (dx * dx + dy * dy), 0, 1), px = x1 + dx * u, py = y1 + dy * u;
  return spin ? bounce(b, px, py, r, e, -(py - spin[1]) * spin[2], (px - spin[0]) * spin[2]) : bounce(b, px, py, r, e);
}
/* Jeden krok piłki. Zwraca '' albo: dołek | woda | stop. ev zbiera odbicia do animacji. */
function tick(b, f, t, ev) {
  let ax = 0, ay = 0, mu = K.MU; const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  for (const s of f.slopes) if (b.x > s[0] && b.x < s[0] + s[2] && b.y > s[1] && b.y < s[1] + s[3]) ay += s[4];
  for (const e of f.glaze) if (inside(e, b.x, b.y)) mu = K.GLAZE; for (const e of f.snow) if (inside(e, b.x, b.y)) mu = K.SNOW;
  const cx = f.cup[0] - b.x, cy = f.cup[1] - b.y, cd = Math.sqrt(cx * cx + cy * cy);
  if (cd < CUP) { if (cd < CUP * .7 && sp < K.IN) return 'dołek'; if (cd > .001) { ax += cx / cd * 7; ay += cy / cd * 7; } }      // za szybka piłka tylko zahacza o brzeg
  if (sp <= mu * STEP && !ax && !ay) { b.vx = b.vy = 0; } else { const k = sp > 0 ? Math.max(0, sp - mu * STEP) / sp : 0; b.vx = b.vx * k + ax * STEP; b.vy = b.vy * k + ay * STEP; }
  b.x += b.vx * STEP; b.y += b.vy * STEP;
  for (const w of f.walls) bar(b, w[0], w[1], w[2], w[3], WALL + BR, K.E);
  f.balls.forEach((q, i) => { if (bounce(b, q[0], q[1], q[2] + BR, .9, 0, 0, .12)) ev?.('ball', i); });
  for (const m of f.mills) { const a = m[3] * t, c = Math.cos(a) * m[2], s = Math.sin(a) * m[2]; bar(b, m[0] - c, m[1] - s, m[0] + c, m[1] + s, .017 + BR, .6, [m[0], m[1], m[3]]); }
  for (const g of f.gifts) { const [x, y, ux, uy] = giftAt(g, t); bounce(b, x, y, GIFT + BR, .6, ux, uy); }
  let near = -1; f.igloos.forEach((g, i) => { const x = b.x - g[0], y = b.y - g[1]; if (x * x + y * y < IGLOO * IGLOO) near = i; });
  if (near >= 0) { const g = f.igloos[near], v = clamp(Math.sqrt(b.vx * b.vx + b.vy * b.vy), .35, .8); b.x = g[2]; b.y = g[3] - .055; b.vx = 0; b.vy = -v; ev?.('tun', near); }
  const lo = BR + .012; if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * K.E; } if (b.x > 1 - lo) { b.x = 1 - lo; b.vx = -Math.abs(b.vx) * K.E; } if (b.y < lo) { b.y = lo; b.vy = Math.abs(b.vy) * K.E; } if (b.y > TALL - lo) { b.y = TALL - lo; b.vy = -Math.abs(b.vy) * K.E; }
  for (const e of f.water) if (inside(e, b.x, b.y, .94)) return 'woda';
  const v2 = b.vx * b.vx + b.vy * b.vy, top = 2.6; if (v2 > top * top) { const k = top / Math.sqrt(v2); b.vx *= k; b.vy *= k; }
  return v2 || ax || ay ? '' : 'stop';
}
const hit = (b, dx, dy, p) => { const l = Math.sqrt(dx * dx + dy * dy) || 1, v = force(p); b.safe = [b.x, b.y]; b.vx = dx / l * v; b.vy = dy / l * v; b.roll = true; b.strokes++; b.since = 0; };
/* Krok gry gracza: dba o wodę (kara +1), limit uderzeń i koniec dołka. Zwraca, co się stało. */
function live(b, f, t, dt, ev) {
  if (b.done) return ''; let out = '';
  for (b.acc = (b.acc || 0) + dt; b.acc >= STEP && !b.done; b.acc -= STEP) {
    const r = tick(b, f, t - b.acc, ev); if (b.roll) b.since += STEP;
    if (r === 'dołek') { b.done = b.holed = true; b.roll = false; out = r; }
    else if (r === 'woda') { b.x = b.safe[0]; b.y = b.safe[1]; b.vx = b.vy = 0; b.roll = false; b.strokes++; out = r; }
    else if (b.roll && (r === 'stop' || b.since > 9)) { b.vx = b.vy = 0; b.roll = false; out = 'stop'; }
    if (!b.done && !b.roll && out && b.strokes >= LIMIT - 1) { b.done = true; b.strokes = LIMIT; out = 'limit'; }
  }
  return out;
}

/* ---------- Komputer ----------
   Mapa odległości od dołka z omijaniem band i wody, a potem próbne uderzenia i wybór najlepszego. */
const GR = .05, GW = 20, GH = 26;
function chart(f) {
  const free = (x, y) => { const b = { x, y, vx: 0, vy: 0 }; for (const w of f.walls) if (bar({ ...b }, ...w, WALL + BR * .8, 0)) return false; for (const e of f.water) if (inside(e, x, y, 1.15)) return false; for (const q of f.balls) if (Math.hypot(x - q[0], y - q[1]) < q[2] + BR * .6) return false; return true; };
  const d = new Float32Array(GW * GH).fill(1e3), ok = [], cell = (x, y) => clamp(Math.floor(y / GR), 0, GH - 1) * GW + clamp(Math.floor(x / GR), 0, GW - 1);
  for (let i = 0; i < GW * GH; i++) ok[i] = free((i % GW + .5) * GR, (Math.floor(i / GW) + .5) * GR);
  d[cell(...f.cup)] = 0; for (let go = true, n = 0; go && n < 200; n++) { go = false;
    for (let i = 0; i < GW * GH; i++) { if (!ok[i] && d[i]) continue; const x = i % GW, y = Math.floor(i / GW); let m = d[i];
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = x + a, v = y + b; if (u < 0 || v < 0 || u >= GW || v >= GH) continue; m = Math.min(m, d[v * GW + u] + (a && b ? 1.41 : 1) * GR); }
      if (m < d[i] - 1e-6) { d[i] = m; go = true; } }
    for (const g of f.igloos) { const e = d[cell(g[2], g[3] - .08)] + .1, i = cell(g[0], g[1]); if (e < d[i] - 1e-6) { d[i] = e; go = true; } } }
  return (x, y) => { let m = 1e3; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const i = cell(x + a * GR, y + b * GR); m = Math.min(m, d[i] + Math.hypot(a, b) * GR); } return m; };
}
function aim(b, f, t, dist, err, tries = 60) {
  let best = 1e9, out = null;
  for (let i = 0; i < tries; i++) {
    const near = i % 3 === 0, a = near ? Math.atan2(f.cup[1] - b.y, f.cup[0] - b.x) + (Math.random() - .5) * .3 : Math.random() * 6.283, p = .1 + Math.random() * .85, c = { ...b, safe: b.safe.slice() }; hit(c, Math.cos(a), Math.sin(a), p);
    let r = '', n = 0; while (!r && n < 1500) r = tick(c, f, t + n++ * STEP); const w = r === 'dołek' ? -.2 : r === 'woda' ? 3 : dist(c.x, c.y) + .1; if (w < best) { best = w; out = [a, p]; }
  }
  const a = out[0] + gauss() * err, p = clamp(out[1] * (1 + gauss() * err * 1.6), .08, 1); return [Math.cos(a), Math.sin(a), p];
}
const level = () => .115 - .009 * Math.min(6, G.score.me);

/* ---------- Przebieg ---------- */
let F = [], h = 0, a = null, z = null, mine = [], his = [], time = 0, zTime = 0, T0 = 0, both = 0, late = 0, word = '', wordAt = -9e9, prev = 0, shots = 0, map = null, think = 0, idea = null, ghost = null, demo = null, view = null, marks = {};
const sling = G.sling(), flash = (w, now) => { word = w; wordAt = now; }, sum = l => l.reduce((n, v) => n + v, 0);
const pull = () => { const q = Math.min(170, G.H * .27), l = Math.hypot(sling.dx, sling.dy); return { p: clamp(l / q, 0, 1), dx: sling.dx / (l || 1), dy: sling.dy / (l || 1), ok: l > 14 }; };
const ready = () => G.phase === 'play' && a && !a.done && !a.roll;
function open(i, now) { h = i; a = ball(F[i]); z = ball(F[i]); both = late = 0; T0 = now; ghost = null; idea = null; map = G.mode === 'bot' ? chart(F[i]) : null; think = now + 1500 + Math.random() * 900; sling.clear(); marks = {}; }
function tell() {
  const p = sling.on ? pull() : null; me.n = sum(mine) + (a.done ? 0 : a.strokes);
  me.s = [h, a.strokes, a.done ? 2 : a.roll ? 1 : 0, r4(a.x), r4(a.y), p?.ok ? r4(p.dx * p.p) : 0, p?.ok ? r4(p.dy * p.p) : 0, r4(time), ...mine]; G.push();
}
/* Co wiem o rywalu: ten sam kształt dla telefonu i komputera. */
function foe(o) {
  if (G.mode === 'bot') return { h, strokes: z.strokes, st: z.done ? 2 : z.roll ? 1 : 0, x: z.x, y: z.y, dx: 0, dy: 0, time: zTime, card: his };
  const s = o && o.s; if (!s || s.length < 8) return null;
  return { h: Math.round(clamp(s[0], 0, HOLES - 1)), strokes: Math.round(clamp(s[1], 0, LIMIT)), st: Math.round(clamp(s[2], 0, 2)), x: clamp(s[3], 0, 1), y: clamp(s[4], 0, TALL), dx: clamp(s[5], -1, 1), dy: clamp(s[6], -1, 1), time: clamp(s[7], 0, 9999), card: s.slice(8, 8 + HOLES).map(v => Math.round(clamp(v, 1, LIMIT))) };
}
const cheer = b => !b.holed ? 'Limit!' : b.strokes === 1 ? 'Za pierwszym!' : 'W dołku!';

G.games.golf = {
  name: 'Mini golf', head: 'Mniej uderzeń wygrywa!', lose: 'Przegrana', exit: true,
  rule: `Odciągnij palec jak w procy i puść. Gracie jednocześnie, ${HOLES} dołków. Przy remisie liczy się czas. Woda to +1 uderzenie.`,
  hint() {
    if (G.phase === 'count' || !a) return 'Dołek 1 z ' + HOLES; if (both) return '';
    if (a.done) return 'Teraz gra ' + (G.foe() === 'Rywal' ? 'rywal' : G.foe());
    if (late) { const s = Math.ceil(K.RUSH - (performance.now() - late) / 1000); if (s <= 15) return `Szybko! Zostało ${Math.max(0, s)} s`; }
    return shots < 2 && !a.roll ? 'Odciągnij palec i puść' : `${h + 1} z ${HOLES}: ${F[h].name}`;
  },
  result: () => `Uderzenia ${sum(mine)} : ${sum(his)}${sum(mine) === sum(his) ? ', zdecydował czas' : ''}. Mecze: `,
  show(on) { $('golf').style.display = on ? '' : 'none'; if (!on) demo = null; },
  resize() { view = null; },
  begin() { F = course(G.seed); mine = []; his = []; time = zTime = prev = shots = 0; word = ''; wordAt = -9e9; open(0, G.t0); tell(); },
  tap(kind, e) { if (sling.tap(kind, e, ready())) { const p = pull(); if (p.ok) { hit(a, p.dx, p.dy, p.p); shots++; } tell(); } },
  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot', f = F[h]; prev = now;
    if (!a.done) time += dt;
    const out = live(a, f, t, dt, (k, i) => { marks[k + i] = now; });
    if (a.done && mine.length === h) { mine.push(a.strokes); flash(cheer(a), now); sling.clear(); } else if (out === 'woda') flash('Plusk! +1', now);
    if (bot) {
      if (!z.done) { zTime += dt; const was = z.roll; live(z, f, t, dt); if (was && !z.roll) think = now + 700 + Math.random() * 900; if (!z.roll && !z.done && now > think) { const [x, y, p] = aim(z, f, t, map, level()); hit(z, x, y, p); } if (z.done) his.push(z.strokes); }
      G.bot.n = sum(his);
    }
    const r = foe(o); if (r && !bot) his = r.card;
    // drugi gracz ma ograniczony czas, żeby nikt nie czekał bez końca
    if (his.length > h && !a.done) { late ||= now; if (now - late > K.RUSH * 1000) { a.done = true; a.strokes = LIMIT; a.roll = false; mine.push(LIMIT); flash('Koniec czasu!', now); } }
    if (bot && mine.length > h && !z.done) { late ||= now; if (now - late > K.RUSH * 1000) { z.done = true; z.strokes = LIMIT; his.push(LIMIT); } }
    tell(); if (mine.length <= h || his.length <= h || !r) return;
    both ||= now; if (now - both < 1900) return;
    if (h < HOLES - 1) return open(h + 1, now);
    const x = sum(mine), y = sum(his), mt = r4(time), ht = r4(r.time); G.finish(x !== y ? x < y : mt !== ht ? mt < ht : G.penguin);
  },
  render,
};

/* ---------- Rysowanie ---------- */
const star = r => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return `M0 0L${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join('');
const candy = (x1, y1, x2, y2, w, u) => { const d = `M${x1 * u} ${y1 * u}L${x2 * u} ${y2 * u}`, k = w * u; return `<g fill="none" stroke-linecap="round"><path d="${d}" stroke="#0b2545" stroke-opacity=".2" stroke-width="${k * 2 + 2}" transform="translate(3 5)"/><path d="${d}" stroke="#fff" stroke-width="${k * 2}"/><path d="${d}" stroke="#e5243b" stroke-width="${k * 2}" stroke-linecap="butt" stroke-dasharray="${k * 1.1} ${k * 1.3}"/><path d="${d}" stroke="#fff" stroke-opacity=".45" stroke-width="${k * .5}" transform="translate(${-k * .35} ${-k * .4})"/></g>`; };
/* Nieruchome części dołka w jednostkach ekranu (u pikseli na szerokość pola). */
function paint(f, u) {
  const el = (e, c, x = '') => `<ellipse cx="${e[0] * u}" cy="${e[1] * u}" rx="${e[2] * u}" ry="${e[3] * u}" fill="${c}" ${x}/>`, W = u, H = TALL * u, tint = ['#1f9a6e', '#8a5bc7', '#ffc21a', '#1f7fae', '#ff7a86', '#e5243b'];
  return `<rect x="-9" y="-5" width="${W + 18}" height="${H + 18}" rx="24" fill="var(--shade)"/><rect x="-9" y="-9" width="${W + 18}" height="${H + 18}" rx="24" fill="var(--snow)"/><rect width="${W}" height="${H}" rx="15" fill="light-dark(#c9f4f5,#3fa5b5)"/>
<g clip-path="url(#goClip)"><g stroke="light-dark(#fff,#7fd0da)" stroke-width="5" stroke-linecap="round" opacity=".65">${[[.1, .3], [.7, .12], [.62, .98], [.14, 1.06], [.8, .58]].map(([x, y]) => `<path d="M${x * u} ${y * u}l${u * .11}-${u * .08}m-${u * .04} ${u * .085}l${u * .06}-${u * .045}"/>`).join('')}</g>
${f.glaze.map(e => el(e, 'light-dark(#8fe0f2,#7fd8ea)') + `<path d="M${(e[0] - e[2] * .5) * u} ${e[1] * u}l${u * .16}-${u * .12}m${u * .1} ${u * .16}l${u * .12}-${u * .09}m-${u * .3} ${u * .1}l${u * .08}-${u * .06}" stroke="#fff" stroke-width="6" stroke-linecap="round"/>`).join('')}
${f.snow.map(e => el(e, 'light-dark(#b9dbe6,#8db6c3)', 'transform="translate(0 4)"') + el(e, 'light-dark(#fff,#e6f3f7)')).join('')}
${f.slopes.map(s => `<rect x="${s[0] * u}" y="${s[1] * u}" width="${s[2] * u}" height="${s[3] * u}" fill="light-dark(#7cc7e0,#2b7f95)"/>` + Array.from({ length: 10 }, (_, i) => `<path d="M${(s[0] + s[2] * (i % 5 + .5) / 5) * u - 13} ${(s[1] + s[3] * (.24 + .42 * Math.floor(i / 5))) * u}l13 12 13-12" stroke="#fff" stroke-opacity=".8" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('')).join('')}
${f.water.map(e => el([e[0], e[1], e[2] + .018, e[3] + .018], 'light-dark(#fff,#e6f3f7)') + el(e, 'light-dark(#1f7fae,#0c3a5e)') + `<path d="M${(e[0] - e[2] * .5) * u} ${(e[1] - e[3] * .2) * u}q8-6 16 0t16 0M${(e[0] + e[2] * .05) * u} ${(e[1] + e[3] * .35) * u}q8-6 16 0t16 0" stroke="#8fd3ee" stroke-width="3" fill="none" stroke-linecap="round"/>`).join('')}</g>
<circle cx="${f.tee[0] * u}" cy="${f.tee[1] * u}" r="${u * .045}" fill="none" stroke="#1f7fae" stroke-width="3" stroke-dasharray="5 6"/>
<circle cx="${f.cup[0] * u}" cy="${f.cup[1] * u}" r="${CUP * u}" fill="#0b2545" stroke="light-dark(#fff,#e6f3f7)" stroke-width="3.5"/>
${f.igloos.map((g, i) => `<g transform="translate(${g[2] * u} ${g[3] * u}) scale(${u / 366})"><circle r="21" fill="light-dark(#fff,#e6f3f7)" stroke="${tint[i * 2]}" stroke-width="5"/><circle r="12" fill="#0b2545"/><path d="M-9-28 0-38 9-28" stroke="${tint[i * 2]}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g><g transform="translate(${g[0] * u} ${g[1] * u}) scale(${u / 366})"><ellipse cx="3" cy="16" rx="30" ry="10" fill="#0b2545" opacity=".18"/><path d="M-28 16C-30-32 30-32 28 16Z" fill="light-dark(#fff,#e6f3f7)" stroke="${tint[i * 2]}" stroke-width="5"/><path d="M-22-4H22M-10-18V-4M10-18V-4M-18 6V-4M18 6V-4" stroke="light-dark(#b9dbe6,#8db6c3)" stroke-width="3"/><path d="M-11 18C-12-6 12-6 11 18Z" fill="#0b2545"/></g>`).join('')}
${f.walls.map(w => candy(...w, WALL, u)).join('')}
${f.balls.map((q, i) => `<g class="ornament" data-x="${q[0] * u}" data-y="${q[1] * u}"><circle cx="4" cy="6" r="${q[2] * u}" fill="#0b2545" opacity=".18"/><circle r="${q[2] * u}" fill="${tint[i % 6]}"/><path d="M0 ${-q[2] * u}A${q[2] * u} ${q[2] * u} 0 0 1 0 ${q[2] * u} ${q[2] * u * 1.3} ${q[2] * u * 1.3} 0 0 0 0 ${-q[2] * u}Z" fill="#0b2545" opacity=".16"/><g stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"><path d="${star(q[2] * u * .55)}"/></g></g>`).join('')}
${f.gifts.map((g, i) => `<g class="gift"><rect x="${-GIFT * u + 3}" y="${-GIFT * u + 5}" width="${GIFT * 2 * u}" height="${GIFT * 2 * u}" rx="7" fill="#0b2545" opacity=".18"/><rect x="${-GIFT * u}" y="${-GIFT * u}" width="${GIFT * 2 * u}" height="${GIFT * 2 * u}" rx="7" fill="${i ? '#14735a' : '#e5243b'}"/><path d="M0 ${-GIFT * u}V${GIFT * u}M${-GIFT * u} 0H${GIFT * u}" stroke="#ffc21a" stroke-width="8"/><path d="M0 0Q-18-18-17-3T0 0Q18-18 17-3T0 0Z" fill="#fff"/></g>`).join('')}
${f.mills.map(m => `<g class="mill" data-x="${m[0] * u}" data-y="${m[1] * u}">${candy(-m[2], 0, m[2], 0, .017, u)}<circle r="${u * .03}" fill="#ffc21a" stroke="#0b2545" stroke-width="2.5"/></g>`).join('')}
<g id="goFlag" transform="translate(${f.cup[0] * u} ${f.cup[1] * u}) scale(${u / 366})"><ellipse cx="14" cy="4" rx="16" ry="4" fill="#0b2545" opacity=".15"/><path d="M0 2V-56" stroke="#7d4a1e" stroke-width="4.5" stroke-linecap="round"/><path d="M2-56 34-46 2-34Z" fill="#e5243b"/></g>`;
}
// piłka to buzia gracza w obręczy jego koloru
const coin = (q, u) => `<circle r="${BR * u + 1}" fill="${INK[q]}" stroke="#0b2545" stroke-width="1.5"/><g class="spin"><use transform="scale(${(BR * u - 1.5) / 60})"/></g>`;
function frame(f, u) {                       // nowy dołek albo inny rozmiar ekranu
  if (view && view.f === f && view.u === u) return; view = { f, u };
  $('golf').innerHTML = `<defs><clipPath id="goClip"><rect width="${u}" height="${TALL * u}" rx="15"/></clipPath></defs><g id="goAll"><g id="goField">${paint(f, u)}</g><g id="goFoe" opacity=".62"><ellipse cx="2" cy="4" rx="${BR * u}" ry="${BR * u}" fill="#0b2545" opacity=".25"/>${coin(1, u)}<text class="ice" y="${-BR * u - 6}" font-size="13" stroke="#0b2545" stroke-width="4" paint-order="stroke" stroke-linejoin="round"></text></g>
<path id="goLine" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 12"/><path id="goHis" fill="none" stroke="#d99400" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11" opacity=".6"/><g id="goMe"><ellipse cx="2" cy="4" rx="${BR * u}" ry="${BR * u}" fill="#0b2545" opacity=".3"/>${coin(0, u)}</g><circle id="goRing" fill="none" stroke="#ffc21a" stroke-width="4"/></g><g id="goBoard" class="tale"></g>`;
}
function render(now, t) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', over = phase === 'end', T = over ? (G.endAt - G.t0) / 1000 : phase === 'count' ? 0 : t;
  const u = Math.min(W - 26, (H - 100 - 50) / TALL, 520), low = H - G.sheetH;
  let f = F[h], b = a, clock = T;
  if (home || !f) {                           // pokaz nad panelem: komputer gra losowy dołek
    if (!demo) { const l = COURSE.flat(), q = field(l[Math.floor(Math.random() * l.length)], Math.random() < .5); demo = { f: q, b: ball(q), map: chart(q), at: now + 900, prev: now, t0: now }; }
    const d = demo; clock = calm ? 0 : (now - d.t0) / 1000; const dt = Math.min(.05, (now - d.prev) / 1000); d.prev = now;
    if (!calm) { const was = d.b.roll; live(d.b, d.f, clock, dt); if (was && !d.b.roll) d.at = now + (d.b.done ? 1300 : 800); if (!d.b.roll && now > d.at) { if (d.b.done) demo = null; else hit(d.b, ...aim(d.b, d.f, clock, d.map, .03, 40)); } }
    f = d.f; b = d.b;
  }
  frame(f, u); const all = $('goAll'), top = 100 + Math.max(0, (H - 100 - 50 - TALL * u) / 2), x0 = (W - u) / 2;
  if (home || over && G.settled) { const p = home ? 78 : 14, k = Math.min(1, (low - 12 - p) / (TALL * u + 14)); all.setAttribute('transform', `translate(${W / 2 - u * k / 2} ${p + (low - 12 - p - TALL * u * k) / 2}) scale(${k})`); } else all.setAttribute('transform', `translate(${x0} ${top})`);

  const kids = $('goField'); kids.querySelectorAll('.mill').forEach((g, i) => g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) rotate(${f.mills[i][3] * clock * 57.2958})`));
  kids.querySelectorAll('.gift').forEach((g, i) => { const [x, y] = giftAt(f.gifts[i], clock); g.setAttribute('transform', `translate(${x * u} ${y * u})`); });
  kids.querySelectorAll('.ornament').forEach((g, i) => { const e = calm || home ? 1 : Math.min(1, (now - (marks['ball' + i] || -9e9)) / 260); g.setAttribute('transform', `translate(${g.dataset.x} ${g.dataset.y}) scale(${1 + Math.sin(e * Math.PI) * .16})`); });

  // moja piłka; po trafieniu znika w dołku
  const m = $('goMe'), k = b.done ? b.holed ? Math.max(0, 1 - (now - (b.end ||= now)) / 260) : 1 : 1; m.style.display = k > 0 ? '' : 'none';
  m.setAttribute('transform', `translate(${(b.done && b.holed ? f.cup[0] : b.x) * u} ${(b.done && b.holed ? f.cup[1] : b.y) * u}) scale(${k})`); b.rot ||= 0; if (b.roll && !calm) b.rot += Math.hypot(b.vx, b.vy) * 9; else b.rot += (Math.round(b.rot / 360) * 360 - b.rot) * .2;   // po zatrzymaniu buzia się prostuje
  G.wear(m.querySelector('use'), G.skin.me.face); G.wear($('goFoe').querySelector('use'), G.skin.opp.face); m.querySelector('.spin').setAttribute('transform', `rotate(${b.rot || 0})`);
  const turn = !home && (phase === 'count' || ready()), ring = $('goRing'), p = turn && sling.on ? pull() : null; ring.style.display = turn && !p?.ok ? '' : 'none';
  if (turn) { ring.setAttribute('cx', b.x * u); ring.setAttribute('cy', b.y * u); ring.setAttribute('r', BR * u + 7 + (calm ? 0 : Math.sin(now / 260) * 2.5)); }
  const line = $('goLine'); line.style.display = p?.ok ? '' : 'none';
  if (p?.ok) { const l = (.07 + p.p * .5) * u, s = BR * u + 9; line.setAttribute('d', `M${b.x * u + p.dx * s} ${b.y * u + p.dy * s}l${p.dx * l} ${p.dy * l}`); line.setAttribute('stroke', p.p < .4 ? '#1f7fae' : p.p < .72 ? '#14735a' : '#e5243b'); }

  // rywal na tym samym dołku
  const r = home ? null : foe(G.rival()), g = $('goFoe'), aimHis = $('goHis'), same = r && r.h === h && r.st < 2 && !over; g.style.display = same ? '' : 'none'; aimHis.style.display = same && (r.dx || r.dy) ? '' : 'none';
  if (same) {
    if (!ghost || Math.hypot(r.x - ghost.x, r.y - ghost.y) > .3) ghost = { x: r.x, y: r.y }; ghost.x += (r.x - ghost.x) * .45; ghost.y += (r.y - ghost.y) * .45; g.setAttribute('transform', `translate(${ghost.x * u} ${ghost.y * u})`);
    const n = g.querySelector('text'), name = G.foe(); if (n.textContent !== name) n.textContent = name; if (r.dx || r.dy) aimHis.setAttribute('d', `M${ghost.x * u} ${ghost.y * u}l${r.dx * .5 * u} ${r.dy * .5 * u}`);
  }
  $('goBoard').style.display = home || over && G.settled ? 'none' : '';
  if (!home) {
    const c = (l, now2, on) => Array.from({ length: HOLES }, (_, i) => l[i] || (i === h && on && now2 ? now2 : '')), my = sum(mine) + (mine.length > h ? 0 : a.strokes), hs = r ? sum(his) + (his.length > h || r.h !== h ? 0 : r.strokes) : 0, fair = mine.length === his.length && mine.length, d = fair ? sum(mine) - sum(his) : 0;
    G.table($('goBoard'), [{ name: 'Ty', color: INK[0], cells: c(mine, a.strokes, true), total: my, on: d < 0 }, { name: G.foe(), color: INK[1], cells: c(his, r && r.strokes, r && r.h === h), total: hs, on: d > 0 }]);
  }
  const intro = phase === 'play' && now - T0 < 1100 ? 'Dołek ' + (h + 1) : '', say = now - wordAt < 1300 ? word : intro;
  G.big(home ? '' : phase === 'count' ? G.countdown(now) : over ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : say, W / 2, H * (phase === 'count' ? .5 : .47), phase === 'count', over ? 0 : Math.min(54, W * 1.45 / Math.max(6, say.length)));
}
G.games.golf.test = { K, HOLES, LIMIT, COURSE, TALL, BR, course, field, ball, tick, live, hit, chart, aim, level, pull, ready, sling, get F() { return F; }, get h() { return h; }, get a() { return a; }, get z() { return z; }, get mine() { return mine; }, get his() { return his; }, get time() { return time; }, get ghost() { return ghost; } };
}
