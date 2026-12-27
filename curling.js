/* Foczy curling. Zamiast kamieni po lodzie suną foki. Gracze rzucają na zmianę, po TEAM fok w rundzie.
   Jednostką jest szerokość toru: x od -0,5 do 0,5, z to odległość od miejsca startu, środek tarczy leży w D.
   Podczas ślizgu rzucający pociera ekran: foka jedzie dalej i mniej skręca. Siła pocierania jest zapisywana
   co SLOT kroków, a rywal odtwarza ten sam rzut z tych samych liczb. Fizyka ma stały krok i używa tylko + - * /
   i pierwiastka, więc na obu telefonach foki stają w tych samych miejscach.
   me.s = [celowanie: kierunek i siła, ile rzutów już oddałem, a potem do 3 ostatnich: kierunek, prędkość,
   ile zapisów pocierania, 1 gdy foka stanęła, 12 liczb po 4 zapisy]. */
{
const { $, at, me } = G;
const ENDS = 3, TEAM = 3;                    // rundy (przy remisie dogrywka) i foki każdego gracza w rundzie
/* MU tarcie, CURL jak mocno foka skręca, SWEEP o ile pocieranie zmniejsza tarcie, E sprężystość zderzeń, FAR najdłuższy rzut */
const K = { MU: .36, CURL: .055, SWEEP: .3, E: .86, FAR: 3.6 };
const D = 1.6, R = .088, HOUSE = .4, HOG = .95, BACK = D + HOUSE + R, STEP = 1 / 120, SLOT = 18, SLOTS = 48, INK = ['#e5243b', '#ffc21a'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r4 = v => Math.round(v * 1e4) / 1e4;
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.73;
const rnd = (seed, k) => { let s = (seed * 73856093 ^ (k + 1) * 19349663) >>> 0; s = s + 0x6D2B79F5 >>> 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };

/* ---------- Fizyka ---------- */
const speed = p => Math.sqrt(2 * K.MU * K.FAR * Math.pow(clamp(p, 0, 1), 1.3));       // droga rośnie prawie równo z naciągiem
const shape = (dir, v) => ({ dir: r4(clamp(dir, -.7, .7)), v: r4(clamp(v, .3, speed(1))), slots: [], done: 0 });
function launch(seals, r, who, spin) {
  const vz = r.v / Math.sqrt(1 + r.dir * r.dir);
  return { n: 0, over: false, hit: false, spin, s: [...seals.map(q => ({ ...q, vx: 0, vz: 0, w: 0 })), { who, x: 0, z: 0, vx: r.dir * vz, vz, a: 0, w: spin * 1.1, gone: 0 }] };
}
function tick(m, lvl) {
  const { s } = m, k = lvl / 9; m.n++; let live = false;
  for (let i = 0; i < s.length; i++) {
    const q = s[i], v = Math.sqrt(q.vx * q.vx + q.vz * q.vz); if (q.gone || !v) continue;
    const mine = i === s.length - 1, mu = K.MU * (mine ? 1 - K.SWEEP * k : 1) * STEP;
    if (v <= mu) { q.vx = q.vz = 0; continue; }
    if (mine && !m.hit) { const c = m.spin * K.CURL * (1 - .5 * k) * STEP / v, vx = q.vx; q.vx += q.vz * c; q.vz -= vx * c; }
    const f = (v - mu) / v; q.vx *= f; q.vz *= f; q.x += q.vx * STEP; q.z += q.vz * STEP; q.a += q.w * v * STEP; live = true;
    if (q.x > .5 || q.x < -.5 || q.z > BACK || q.z < -.2) q.gone = m.n;
  }
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) {
    const p = s[i], q = s[j]; if (p.gone || q.gone || !p.vx && !p.vz && !q.vx && !q.vz) continue;
    const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz; if (d2 >= 4 * R * R || !d2) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rel = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz, push = (2 * R - d) / 2;
    p.x -= nx * push; p.z -= nz * push; q.x += nx * push; q.z += nz * push;
    if (rel > 0) { const h = (1 + K.E) * rel / 2, side = nx > 0 ? 1 : -1; p.vx -= h * nx; p.vz -= h * nz; q.vx += h * nx; q.vz += h * nz; p.w = side * 2.5; q.w = -side * 2.5; m.hit = true; m.bump = m.n; }
  }
  if (!live || m.n > 1800) m.over = true;
}
/* Co zostaje na lodzie. Foka, która nie minęła niebieskiej linii i w nic nie trafiła, znika. */
const remains = m => { const l = m.s[m.s.length - 1]; m.short = !l.gone && !m.hit && l.z < HOG; return m.s.filter(q => !q.gone && !(m.short && q === l)).map(({ who, x, z, a }) => ({ who, x, z, a, gone: 0 })); };
const run = (seals, r, who, spin, sweep = () => 0) => { const m = launch(seals, r, who, spin); while (!m.over) tick(m, sweep(Math.floor(m.n / SLOT))); return remains(m); };

/* ---------- Punkty ---------- */
const far = q => Math.sqrt(q.x * q.x + (q.z - D) * (q.z - D));
// punkty dostaje tylko ten, czyja foka leży najbliżej środka: po jednym za każdą swoją bliższą niż najlepsza rywala
function count(seals) {
  const l = seals.filter(q => far(q) < HOUSE + R).sort((p, q) => far(p) - far(q)); if (!l.length) return { who: -1, pts: 0, best: [] };
  const who = l[0].who; let n = 0; while (n < l.length && l[n].who === who) n++; return { who, pts: n, best: l.slice(0, n) };
}
const table = first => ({ seals: [], score: [0, 0], ends: [], first, n: 0, all: 0 });
const turnOf = s => s.n >= 2 * TEAM ? -1 : s.n % 2 ? 1 - s.first : s.first;
function settle(s) {                         // koniec rundy: kto zdobył punkty, zaczyna następną
  const c = count(s.seals); if (c.pts) { s.score[c.who] += c.pts; s.first = c.who; }
  s.ends.push([c.who === 0 ? c.pts : 0, c.who === 1 ? c.pts : 0]); s.last = s.seals; s.seals = []; s.n = 0; return c;
}
const ended = s => { const left = ENDS - s.ends.length, gap = Math.abs(s.score[0] - s.score[1]); return s.n === 0 && (left <= 0 ? gap > 0 : gap > left * TEAM); };
const spinOf = (seed, s) => rnd(seed, s.all) < .5 ? -1 : 1;

/* Komputer próbuje wielu rzutów, wybiera najlepszy, trochę chybia i ewentualnie poprawia pocieraniem. */
function plan(s, who, spin, err, tries = 46) {
  let best = -1e9, out = null; const last = 2 * TEAM - s.n;
  const worth = seals => { const c = count(seals), near = seals.filter(q => q.who === who).reduce((m, q) => Math.min(m, far(q)), 1.2); return (c.who === who ? c.pts : -c.pts) - near * (last > 2 ? .8 : .4); };
  for (let i = 0; i < tries; i++) {
    const hard = s.seals.length && i % 3 === 0, r = shape((Math.random() - .5) * .5 - spin * .06, hard ? speed(.75 + Math.random() * .25) : Math.sqrt(2 * K.MU * (D + (Math.random() - .55) * .5))), w = worth(run(s.seals, r, who, spin)); if (w > best) { best = w; out = r; }
  }
  const r = shape(out.dir + gauss() * err, out.v * (1 + gauss() * err)), rub = i => i > 6 ? 8 : 0;
  return { r, rub: worth(run(s.seals, r, who, spin, rub)) > worth(run(s.seals, r, who, spin)) + .05 ? rub : () => 0 };
}
const level = () => .062 - .005 * Math.min(6, G.score.me);

/* ---------- Przebieg ---------- */
let S = table(0), mine = [], his = [], cur = null, tally = null, idea = null, word = '', wordAt = -9e9, prev = 0, rub = 0, rubs = 0, foeAim = null, thrown = 0, demo = null, cam = 0, sweepX = 0, crew = [];
const sling = G.sling(), flash = (w, now) => { word = String(w); wordAt = now; };
const turn = () => cur || tally ? -1 : turnOf(S);
const pull = () => { const q = Math.min(200, G.H * .3), l = Math.hypot(sling.dx, sling.dy); return { p: clamp(l / q, 0, 1), dir: sling.dy < -4 ? clamp(sling.dx / -sling.dy, -.7, .7) : 0, ok: l > 16 && sling.dy < -8 }; };
function tell() {
  const a = sling.on && turn() === 0 ? pull() : null, l = mine.slice(-3);
  me.n = mine.length; me.s = [a?.ok ? r4(a.dir) : 0, a?.ok ? r4(a.p) : 0, mine.length, ...l.flatMap(r => { const o = [r.dir, r.v, r.slots.length, r.done]; for (let i = 0; i < SLOTS; i += 4) o.push([0, 1, 2, 3].reduce((n, k) => n * 10 + (r.slots[i + k] || 0), 0)); return o; })]; G.push();
}
function hear(s) {
  if (s.length < 3) return; foeAim = s[1] > .02 ? { dir: clamp(s[0], -.7, .7), p: clamp(s[1], 0, 1) } : null;
  const n = Math.round(clamp(s[2], 0, 999)), k = Math.floor((s.length - 3) / 16);
  for (let j = 0; j < k; j++) {
    const i = n - k + j, o = s.slice(3 + j * 16, 19 + j * 16); if (i < 0 || i > his.length || i === his.length && his.length > S.all) continue;
    if (i === his.length) his.push(shape(o[0], o[1])); const r = his[i], len = Math.round(clamp(o[2], 0, SLOTS));
    for (let q = r.slots.length; q < len; q++) r.slots.push(Math.floor(clamp(Math.round(o[4 + (q >> 2)]), 0, 9999) / 10 ** (3 - q % 4)) % 10);
    if (o[3] > .5) r.done = 1;
  }
}
function play(who, r, now, wait = 0) { cur = { who, r, m: launch(S.seals, r, who, spinOf(G.seed, S)), acc: 0, from: now + wait, end: 0 }; rub = 0; }
/* Siła pocierania na najbliższe 0,15 s. U rywala czekam, aż przyjdzie. */
function feed(c, i) {
  if (i >= SLOTS) return true;
  if (c.who === 0) { c.r.slots.push(Math.min(9, Math.floor(rub / 16))); if (rub > 40) rubs++; rub = 0; tell(); return true; }
  if (c.rub) { c.r.slots.push(c.rub(i)); return true; }
  return !!c.r.done;
}
function slide(now, dt) {
  const c = cur, m = c.m; if (now < c.from) return;
  if (!m.over) {
    c.acc = Math.min(c.acc + dt, .12);
    while (c.acc >= STEP && !m.over) { const i = Math.floor(m.n / SLOT); if (i >= c.r.slots.length && !feed(c, i)) { c.acc = 0; break; } tick(m, c.r.slots[i] || 0); c.acc -= STEP; }
    if (!m.over) return;
    if (c.who === 0) { c.r.done = 1; tell(); }
    const l = m.s[m.s.length - 1], was = count(S.seals); S.seals = remains(m); S.n++; S.all++; c.end = now;
    const is = count(S.seals); flash(m.short ? 'Za krótko!' : l.gone && !m.hit ? 'Za daleko!' : !l.gone && far(l) < .07 ? 'Idealnie!' : is.who === c.who && was.who === 1 - c.who ? 'Wybita!' : '', now);
  }
  if (now < c.end + 1000) return;
  cur = null; if (S.n < 2 * TEAM) return;
  const k = count(S.seals); tally = { ...k, at: now }; flash(!k.pts ? 'Bez punktów' : (k.who ? G.foe() : 'Ty') + ' +' + k.pts, now + 200);
}
/* Rywal mógł zamknąć mecz ułamek sekundy wcześniej: dokańczam ostatni rzut i doliczam punkty rundy. */
function wrap() {
  if (cur) { const m = cur.m; if (!cur.end) { while (!m.over) tick(m, cur.r.slots[Math.floor(m.n / SLOT)] || 0); S.seals = remains(m); S.n++; S.all++; } cur = null; if (S.n >= 2 * TEAM) tally = {}; }
  if (tally) { settle(S); tally = null; }
}
G.games.curling = {
  name: 'Foczy curling', head: 'Czyja foka bliżej środka?', lose: 'Przegrana', exit: true,
  rule: `Odciągnij palec i puść, a foka pojedzie. Strzałka pokazuje, w którą stronę skręci. Pocieraj ekran, żeby jechała dalej. ${ENDS} rundy po ${TEAM} foki.`,
  hint() {
    const w = G.phase === 'play' ? turn() : turnOf(S), who = G.foe() === 'Rywal' ? 'rywal' : G.foe();
    if (cur) return cur.who === 0 && !cur.end && rubs < 14 ? 'Pocieraj ekran, pojedzie dalej' : ''; if (tally || w < 0) return '';
    if (G.phase === 'count') return w ? 'Zaczyna ' + who : 'Zaczynasz';
    return (S.ends.length >= ENDS ? 'Dogrywka! ' : '') + (w ? 'Rzuca ' + who : thrown < 2 ? 'Odciągnij palec i puść' : 'Twoja foka');
  },
  result() { wrap(); return `Punkty ${S.score[0]} : ${S.score[1]}. Mecze: `; },
  show(on) { $('curling').style.display = on ? '' : 'none'; if (!on) demo = null; },
  resize() { scene(); },
  begin(starts) { S = table(starts ? 0 : 1); mine = []; his = []; cur = tally = idea = foeAim = null; word = ''; wordAt = -9e9; prev = rub = rubs = thrown = 0; cam = 0; crew = []; sling.clear(); tell(); },
  tap(kind, e) {
    if (kind === 'move' && cur && cur.who === 0 && !cur.end) { const l = cur.at; if (l && l.id === e.pointerId) rub += Math.hypot(e.clientX - l.x, e.clientY - l.y); cur.at = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    if (sling.tap(kind, e, G.phase === 'play' && turn() === 0)) { const a = pull(); if (a.ok && a.p > .08) { const r = shape(a.dir, speed(a.p)); mine.push(r); thrown++; play(0, r, performance.now()); } tell(); }
  },
  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot'; prev = now;
    if (!bot && o.s) hear(o.s); if (sling.on) tell();
    if (cur) return slide(now, dt);
    if (tally) { if (now > tally.at + 2500) { settle(S); tally = null; } return; }
    if (ended(S)) return G.finish(S.score[0] > S.score[1]);
    if (turn() !== 1) return;
    if (bot) {
      idea ||= { ...plan(S, 1, spinOf(G.seed, S), level()), at: now + 1100 + Math.random() * 600, from: now };
      const p = clamp((now - idea.from) / 800, 0, 1); foeAim = { dir: idea.r.dir * p, p: Math.pow(idea.r.v * idea.r.v / (2 * K.MU * K.FAR), 1 / 1.3) * p };
      if (now > idea.at) { play(1, idea.r, now); cur.rub = idea.rub; his.push(idea.r); idea = foeAim = null; G.bot.n = his.length; }
      return;
    }
    const k = S.all - mine.length; if (his.length > k) { play(1, his[k], now, 220); foeAim = null; }   // chwila zapasu na opóźnienia sieci
  },
  render,
};

/* ---------- Rysowanie ---------- */
let V = null;                                // skala toru i położenie miejsca startu na ekranie
const X = x => V.cx + x * V.S, Y = z => V.y0 - z * V.S;
function scene() {
  const { W, H } = G, y0 = H - 104, S0 = Math.min(W * .8, (y0 - 92) / (BACK + .02)); V = { S: S0, cx: W / 2, y0 };
  const top = Y(BACK + .03), low = Y(-.27), L = X(-.5), w = S0, ring = [[HOUSE, '#1f7fae'], [.27, '#fff'], [.15, '#e5243b'], [.05, '#fff']];
  const bank = s => { const x0 = X(s * .5); let d = `M${s < 0 ? -W : W * 2} ${top - H}H${x0}V${top - 30}`; for (let y = top - 30, i = 0; y < low + 40; y += 58, i++) d += `Q${x0 + s * (i % 2 ? 9 : -5)} ${y + 29} ${x0 + s * (i % 2 ? 0 : 3)} ${y + 58}`; return d + `V${H * 2}H${s < 0 ? -W : W * 2}Z`; };
  const pine = (x, y, k) => `<use href="#pine" transform="translate(${x} ${y}) scale(${k})"/>`, sx = Math.max(16, L * .42);
  $('curling').innerHTML = `<rect width="${W}" height="${H}" fill="var(--ice)"/><g id="cuAll"><rect x="${L - 14}" y="${top - H}" width="${w + 28}" height="${H * 3}" fill="light-dark(#d9f6f8,#4aa9b9)"/>
<g stroke="light-dark(#fff,#8fd3dc)" stroke-width="6" stroke-linecap="round" opacity=".8">${[[.12, .5], [.72, .32], [.3, 1.02], [.66, .84]].map(([x, z]) => `<path d="M${X(x - .5)} ${Y(z)}l${w * .13}-${w * .1}m-${w * .05} ${w * .1}l${w * .07}-${w * .055}"/>`).join('')}</g>
${ring.map(([r, c]) => `<circle cx="${V.cx}" cy="${Y(D)}" r="${r * w}" fill="${c}"/>`).join('')}
<path d="M${V.cx} ${Y(BACK)}V${Y(0)}M${L} ${Y(D)}H${X(.5)}" stroke="#0b2545" stroke-width="1.6" opacity=".35"/><path d="M${L} ${Y(HOG)}H${X(.5)}" stroke="#1f7fae" stroke-width="5"/><path d="M${L} ${Y(BACK)}H${X(.5)}" stroke="#1f7fae" stroke-width="2.5"/>
<ellipse cx="${V.cx}" cy="${Y(0)}" rx="${w * .16}" ry="${w * .15}" fill="none" stroke="#1f7fae" stroke-width="3" stroke-dasharray="7 7"/>
<g fill="var(--shade)" opacity=".5" transform="translate(0 5)"><path d="${bank(-1)}"/><path d="${bank(1)}"/></g><g fill="var(--snow)"><path d="${bank(-1)}"/><path d="${bank(1)}"/></g>
${pine(sx, Y(1.32), .62)}${pine(W - sx, Y(1.56), .7)}${pine(sx * .8, Y(.84), .75)}${pine(W - sx * .9, Y(.86), .6)}
<g id="cuWait"></g><g id="cuCrew">${'<g><ellipse cy="58" rx="42" ry="9" fill="#0b2545" opacity=".16"/><use/></g>'.repeat(2)}</g><path id="cuAim" fill="none" stroke-width="7" stroke-linecap="round"/><path id="cuTip"/>
<g id="cuSeals"></g><g id="cuBroom"><path d="M0 0 26-58" stroke="#7d4a1e" stroke-width="6" stroke-linecap="round"/><path d="M-20 10-8-12 14-3 6 19Z" fill="#ffc21a" stroke="#0b2545" stroke-width="2.5" stroke-linejoin="round"/><path d="M-13 9-5-6M-5 13 3-3M2 15 9-2" stroke="#d99400" stroke-width="2.5"/></g><g id="cuPlus" class="tale"></g></g>
<path id="cuTop" d="M0 0H${W}V72Q${W * .92} 88 ${W * .8} 74T${W * .6} 76T${W * .4} 74T${W * .2} 77T0 74Z" fill="var(--ice)" stroke="var(--snow)" stroke-width="6"/><g id="cuBoard" class="tale"></g>`;
}
const NS = 'http://www.w3.org/2000/svg';
function seals(list) {                       // tyle elementów, ile fok; kolor szalika pokazuje właściciela
  const box = $('cuSeals'); while (box.children.length < list.length) { const g = document.createElementNS(NS, 'g'); g.innerHTML = '<ellipse cx="4" cy="8" rx="50" ry="50" fill="#0b2545" opacity=".16"/><use href="#cuSeal"/>'; box.append(g); }
  [...box.children].forEach((g, i) => {
    const q = list[i]; g.style.display = q ? '' : 'none'; if (!q) return; const k = V.S * R / 52 * (q.k || 1);
    g.setAttribute('transform', `translate(${X(q.x)} ${Y(q.z)}) rotate(${(q.a || 0) * 57.3}) scale(${k})`); g.setAttribute('opacity', q.o === undefined ? 1 : q.o); g.style.color = INK[q.who]; g.style.filter = q.glow ? 'drop-shadow(0 0 5px #ffc21a) drop-shadow(0 0 3px #ffc21a)' : '';
  });
}
function render(now) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', over = phase === 'end';
  let s = S, c = cur, t = tally;
  if (home) {                                 // pokaz nad panelem: dwie foki komputera na zmianę
    demo ||= { s: table(0), seed: 1 + Math.floor(Math.random() * 1e6), c: null, at: now, prev: now }; const d = demo, dt = Math.min(.05, (now - d.prev) / 1000); d.prev = now;
    if (!calm) {
      if (!d.c && now > d.at) { if (d.s.n >= 2 * TEAM) d.s = table(0); const who = turnOf(d.s), spin = spinOf(d.seed, d.s), p = plan(d.s, who, spin, .05, 14); d.c = { who, r: p.r, rub: p.rub, m: launch(d.s.seals, p.r, who, spin), acc: 0, end: 0 }; }
      if (d.c) { const q = d.c; if (!q.m.over) { q.acc += dt; while (q.acc >= STEP && !q.m.over) { tick(q.m, q.rub(Math.floor(q.m.n / SLOT))); q.acc -= STEP; } } else if (!q.end) { q.end = now; d.s.seals = remains(q.m); d.s.n++; d.s.all++; } else if (now > q.end + 500) { d.c = null; d.at = now + (d.s.n >= 2 * TEAM ? 1600 : 200); } }
    } else if (!d.s.seals.length) d.s.seals = [{ who: 0, x: .05, z: D - .06, a: .4 }, { who: 1, x: -.2, z: D - .2, a: -.5 }, { who: 1, x: .22, z: D + .1, a: 2 }];
    s = d.s; c = d.c; t = null;
  }
  // kadr: podczas ślizgu zbliżenie na tarczę, w pokazie i po meczu tarcza nad panelem
  const m = c && c.m, run = m && !c.end, lead = m ? m.s[m.s.length - 1] : null, want = home || over ? 0 : t ? 1 : run ? clamp((lead.z - .35) / .7, 0, 1) : c ? 1 : 0; cam += (want - cam) * (calm ? 1 : .07);
  const low = H - G.sheetH, all = $('cuAll');
  if (home || over && G.settled) { const a = home ? 86 : 8, b = low + 6, k = clamp((b - a) / (V.S * (BACK - HOG + .12)), .45, 1.5); all.setAttribute('transform', `translate(${V.cx * (1 - k)} ${(a + b) / 2 - Y((BACK + HOG) / 2 + .02) * k}) scale(${k})`); }
  else { const k = 1 + cam * (Math.min(W * .98 / V.S, 1.42) - 1), fy = Y(BACK + .02); all.setAttribute('transform', `translate(${V.cx * (1 - k)} ${fy * (1 - k)}) scale(${k})`); }
  $('cuTop').style.display = home ? '' : 'none';

  // foki: leżące, jadąca, a przed rzutem także ta na starcie
  const w = home || over || c || t ? -1 : turnOf(s), list = m && !c.end ? m.s.map(q => q.gone ? { ...q, o: Math.max(0, 1 - (m.n - q.gone) / 40), k: 1 - Math.min(.4, (m.n - q.gone) / 90) } : q) : (over && !s.seals.length && s.last || s.seals).slice(), sum = count(over ? list : s.seals);
  if (!home && !run) for (const q of sum.best) { const i = list.indexOf(q); if (i >= 0) list[i] = { ...q, glow: true }; }
  const aim = w === 0 ? sling.on && phase === 'play' && pull().ok ? pull() : null : w === 1 ? foeAim : null, spin = w >= 0 ? spinOf(G.seed, s) : 0;
  if (w >= 0) list.push({ who: w, x: 0, z: aim ? -.09 * aim.p : 0, a: aim ? Math.atan(aim.dir) : 0 });
  seals(list);
  const A = $('cuAim'), T = $('cuTip'); A.style.display = T.style.display = w >= 0 && (phase === 'play' || phase === 'count') ? '' : 'none';
  if (w >= 0) {
    const p = aim ? aim.p : .2, dir = aim ? aim.dir : 0, l = (.14 + p * .5) * V.S, n = Math.sqrt(1 + dir * dir), ux = dir / n, uy = -1 / n, x0 = V.cx + ux * V.S * .13, y0 = V.y0 + uy * V.S * .13, bend = spin * (6 + l * .16), x1 = x0 + ux * l - uy * bend, y1 = y0 + uy * l + ux * bend, col = p < .45 ? '#1f7fae' : p < .75 ? '#14735a' : '#e5243b';
    // strzałka wygięta w tę stronę, w którą foka będzie skręcać
    A.setAttribute('d', `M${x0} ${y0}Q${x0 + ux * l * .6} ${y0 + uy * l * .6} ${x1} ${y1}`); A.setAttribute('stroke', aim ? col : '#1f7fae'); A.setAttribute('stroke-dasharray', '1 13'); A.setAttribute('opacity', aim ? w ? .55 : 1 : .5);
    const tx = x1 - (x0 + ux * l * .6), ty = y1 - (y0 + uy * l * .6); T.setAttribute('d', 'M-11 9 0-13 11 9Z'); T.setAttribute('transform', `translate(${x1} ${y1}) rotate(${Math.atan2(tx, -ty) * 57.3})`); T.setAttribute('fill', aim ? col : '#1f7fae'); T.setAttribute('opacity', aim ? w ? .55 : 1 : .5);
  }
  // miotła przed jadącą foką macha tym szybciej, im mocniej ktoś pociera
  const lvl = run && !home ? c.r.slots[Math.floor(m.n / SLOT)] || 0 : 0, br = $('cuBroom'); br.style.display = lvl > 0 && lead && !lead.gone ? '' : 'none';
  if (lvl > 0 && lead) { sweepX = calm ? 0 : Math.sin(now / 45) * (8 + lvl * 1.4); br.setAttribute('transform', `translate(${X(lead.x) + sweepX} ${Y(lead.z + R + .07)}) scale(${V.S / 330})`); }
  // foki czekające obok toru: moje po lewej, rywala po prawej
  if (!home) { const left = [0, 1].map(q => Math.max(0, TEAM - Math.floor((s.n + (q === s.first ? 1 : 0)) / 2) - (w === q || run && c.who === q ? 1 : 0))), key = left.join() + V.S, box = $('cuWait'); if (box.dataset.k !== key) { box.dataset.k = key; const k = V.S * R / 62; box.innerHTML = left.map((n, q) => Array.from({ length: Math.min(n, TEAM) }, (_, i) => `<use href="#cuSeal" style="color:${INK[q]}" transform="translate(${q ? W - Math.max(20, X(-.5) / 2) : Math.max(20, X(-.5) / 2)} ${V.y0 - 10 - i * 98 * k}) scale(${k * .92})"/>`).join('')).join(''); } $('cuWait').style.display = over ? 'none' : ''; } else $('cuWait').style.display = 'none';
  // wybrane postacie: kto rzuca, podchodzi do foki, a kto czeka, stoi przy swojej kolejce fok
  $('cuCrew').style.display = home || over && G.settled ? 'none' : '';
  if (!home) [...$('cuCrew').children].forEach((g, q) => {
    const bank = Math.max(22, X(-.5) / 2), to = !t && (c ? c.who : w) === q ? [V.cx + (q ? .31 : -.31) * V.S, V.y0 - 4] : [q ? W - bank : bank, V.y0 - 24 - 294 * V.S * R / 62], p = crew[q] ||= to.slice(), far = Math.hypot(to[0] - p[0], to[1] - p[1]);
    p[0] += (to[0] - p[0]) * (calm ? 1 : .1); p[1] += (to[1] - p[1]) * (calm ? 1 : .1);
    const up = calm ? 0 : over ? (q === 0) === G.won ? Math.abs(Math.sin(now / 150)) * 14 : 0 : Math.abs(Math.sin(now / 80)) * Math.min(7, far * .15), k = Math.min(V.S * .0021, .5); G.wear(g.lastElementChild, G.skin[q ? 'opp' : 'me'].body);
    g.setAttribute('transform', `translate(${p[0]} ${p[1]}) scale(${k})`); g.lastElementChild.setAttribute('transform', `translate(0 ${-up / k})`);
  });
  const plus = $('cuPlus'), show = t && !home; plus.style.display = show ? '' : 'none';
  if (show && plus.dataset.k !== String(t.at)) { plus.dataset.k = t.at; plus.innerHTML = t.best.map((q, i) => `<circle cx="${X(q.x)}" cy="${Y(q.z)}" r="${V.S * .065}" fill="#fff" stroke="#0b2545" stroke-width="2"/><text x="${X(q.x)}" y="${Y(q.z) + V.S * .03}" font-size="${V.S * .085}" style="fill:#0b2545">+1</text>`).join(''); }

  $('cuBoard').style.display = home || over && G.settled ? 'none' : '';
  if (!home) { const from = Math.max(0, s.ends.length + (over ? 0 : 1) - ENDS), cells = q => Array.from({ length: ENDS }, (_, i) => s.ends[i + from] ? s.ends[i + from][q] || '–' : ''); G.table($('cuBoard'), [0, 1].map(q => ({ name: q ? G.foe() : 'Ty', color: INK[q], cells: cells(q), total: s.score[q], on: !over && (c ? c.who : w) === q }))); }
  G.big(home ? '' : phase === 'count' ? G.countdown(now) : over ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : now > wordAt && now - wordAt < (tally ? 2100 : 950) ? word : '', W / 2, H * (phase === 'count' ? .5 : .62), phase === 'count', over ? 0 : Math.min(54, W * 1.45 / Math.max(6, word.length)));
}
G.games.curling.test = { K, ENDS, TEAM, D, R, HOG, speed, shape, launch, tick, run, count, table, turnOf, settle, ended, spinOf, plan, level, far, turn, get S() { return S; }, get mine() { return mine; }, get his() { return his; }, get cur() { return cur; }, get tally() { return tally; }, sling };
}
