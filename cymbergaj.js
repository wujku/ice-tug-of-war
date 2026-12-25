/* Cymbergaj. Telefony leżą górnymi krawędziami do siebie, więc góra ekranu to środek boiska,
   a dół to moja bramka. Jednostką jest szerokość boiska: x od 0 do 1, y od 0 (środek) do L (moja linia).
   Krążek liczy zawsze tylko ten telefon, na którym leży. Gdy przejdzie za górną krawędź, telefon
   ogłasza przekazanie me.p = {k, x, vx, vy} z rosnącym numerem k, a drugi przejmuje go obróconego o 180°.
   me.n to liczba goli, które straciłem: przy GOALS ogłaszam porażkę.
   me.s = [pionek x, y, krążek u mnie 0/1, krążek x, y, L] służy tylko do mapki u rywala. */
{
const { $, at, me } = G;
const GOALS = 5, NET = 26;
/* Trudność: RP krążek, RM pionek, MOUTH pół bramki, limit prędkości rośnie od V0 o VUP z każdym
   przelotem w wymianie aż do VTOP, a po golu wraca do V0. */
const K = { RP: .06, RM: .098, MOUTH: .24, V0: 2.7, VUP: .14, VTOP: 4.4, BOOST: 1.05, WALL: .96, DRAG: .15 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), fold = x => { x = Math.abs(x % 2); return x > 1 ? 2 - x : x; };
const half = () => ({ own: false, x: .5, y: .5, vx: 0, vy: 0, mx: .5, my: 1, tx: .5, ty: 1, ux: 0, uy: 0, free: 0, ax: 0, ay: 0, held: 0 });
const c = half(), z = half();                // moja połowa i połowa komputera
let k = 0, got = 0, rally = 0, ghost = null, word = '', wordAt = -9e9, finger = null, prev = 0, mine = false;
let see = [], plan = { err: 0, aim: 0 }, map = null;
let U = 300, X = 0, L = 1.6;                 // szerokość boiska w px, lewy brzeg, długość połowy

const serve = (c, now) => { rally = 0; Object.assign(c, { own: true, x: .5, y: L * .5, vx: 0, vy: 0, free: now + 700, held: 0 }); };
const take = (c, p) => { rally++; Object.assign(c, { own: true, x: clamp(1 - p.x, K.RP, 1 - K.RP), y: -K.RP, vx: -p.vx * K.BOOST, vy: Math.max(.5, -p.vy * K.BOOST), free: 0, held: 0 }); };
const flash = (s, now) => { word = s; wordAt = now; };

/* Jeden mały krok krążka. Zwraca 'gol', 'dalej' (krążek przeszedł na drugą połowę) albo ''. */
function glide(c, h, hit) {
  const { RP, RM, MOUTH, WALL } = K, R = RP + RM;
  c.x += c.vx * h; c.y += c.vy * h;
  const drag = 1 - K.DRAG * h; c.vx *= drag; c.vy *= drag;
  const mouth = Math.abs(c.x - .5) < MOUTH - RP * .5;
  if (hit) {
    let dx = c.x - c.mx, dy = c.y - c.my, d = Math.hypot(dx, dy);
    if (d < R) {
      if (d < 1e-6) { dx = 0; dy = -1; d = 1; }
      dx /= d; dy /= d; c.x = c.mx + dx * R; c.y = c.my + dy * R;
      const rel = (c.vx - c.ux) * dx + (c.vy - c.uy) * dy;
      if (rel < 0) { c.vx -= 1.85 * rel * dx; c.vy -= 1.85 * rel * dy; }
    }
  }
  if (c.x < RP) { c.x = RP; c.vx = Math.abs(c.vx) * WALL; }
  if (c.x > 1 - RP) { c.x = 1 - RP; c.vx = -Math.abs(c.vx) * WALL; }
  if (c.y > L - RP) {
    if (!mouth) { c.y = L - RP; c.vy = -Math.abs(c.vy) * WALL; }
    else { c.x = clamp(c.x, .5 - MOUTH + RP * .5, .5 + MOUTH - RP * .5); c.vy += 2 * h; if (c.y > L + RP * .4) return 'gol'; }
  }
  const v = Math.hypot(c.vx, c.vy), top = Math.min(K.VTOP, K.V0 + K.VUP * rally); if (v > top) { c.vx *= top / v; c.vy *= top / v; }
  return c.y < 0 && c.vy < 0 ? 'dalej' : '';
}

/* Ruch pionka w stronę celu (z limitem prędkości, żeby nie przeskoczył krążka) i krążka na jednej połowie. */
function advance(c, now, dt, speed) {
  const { RP, RM } = K, R = RP + RM, dx = c.tx - c.mx, dy = c.ty - c.my, d = Math.hypot(dx, dy), go = Math.min(d, speed * dt), n = Math.ceil(dt * 240), h = dt / n;
  const ux = d ? dx / d * go / dt : 0, uy = d ? dy / d * go / dt : 0; let end = '';
  c.ux = c.ux * .4 + ux * .6; c.uy = c.uy * .4 + uy * .6;
  for (let i = 0; i < n; i++) {
    c.mx += ux * h; c.my += uy * h;
    if (c.own && (end = glide(c, h, now > c.free))) c.own = false;
  }
  if (c.own && now > c.free) {                // krążek przyciśnięty do bandy odpycha pionek zamiast w nim tkwić
    const ex = c.mx - c.x, ey = c.my - c.y, e = Math.hypot(ex, ey) || 1, touch = e < R + .02;
    if (e < R) { c.mx = clamp(c.x + ex / e * R, RM, 1 - RM); c.my = clamp(c.y + ey / e * R, RM, L - RM); }
    // krążek w miejscu sam rusza dalej: po 1,5 s pod pionkiem albo przy dolnej bandzie (stamtąd nie da się
    // go wybić), a po 5 s gdziekolwiek indziej, żeby nikt nie wstrzymywał gry
    const stuck = touch || c.y > L - RP - .05;
    if (Math.hypot(c.x - c.ax, c.y - c.ay) > .08) { c.ax = c.x; c.ay = c.y; c.held = 0; }
    else if ((c.held += dt) > (stuck ? 1.5 : 5)) { c.held = 0; c.vx = c.x < .5 ? .9 : -.9; c.vy = -1.2; c.free = now + 400; }
  }
  return end;
}

/* Komputer: widzi krążek z opóźnieniem, broni z błędem, a przy wolnym krążku podjeżdża od tyłu i strzela. */
function think() {
  const s = Math.min(6, G.score.me), lag = 13 - s * .5, sp = 2.3 + s * .12;
  see.push([z.x, z.y, z.vx, z.vy]); if (see.length > 30) see.shift();
  const [x, y, vx, vy] = see[Math.max(0, see.length - 1 - Math.round(lag))], base = L - .3; let speed = sp;
  if (!z.own) { z.tx = .5; z.ty = base; }
  else if (vy > .5 && y < base - .12) { z.tx = fold(x + vx * (base - y) / vy) + plan.err; z.ty = base; }
  else if (z.my < y + .06) { z.tx = x + (x < .5 ? .24 : -.24); z.ty = y + .3; }                          // objazd za krążek
  else if (z.my < y + .2 || Math.abs(z.mx - x) < .06) { z.tx = x - plan.aim * .05; z.ty = y - .15; speed = sp * 1.7; }
  else { z.tx = x + plan.aim * .05; z.ty = y + .26; }
  z.tx = clamp(z.tx, K.RM, 1 - K.RM); z.ty = clamp(z.ty, K.RM, L - K.RM);
  return speed;
}
const replan = () => { see = []; plan = { err: (Math.random() - .5) * (.36 - .02 * Math.min(6, G.score.me)), aim: Math.random() * 2 - 1 }; };

G.games.cymbergaj = {
  name: 'Cymbergaj', head: 'Telefony górą do siebie', lose: 'Przegrana', exit: true,
  rule: 'Odbijaj krążek palcem na ekran rywala. Mapka pokazuje jego połowę. Gra do 5 goli, a w długiej wymianie krążek przyspiesza.',
  hint: () => G.phase === 'count' ? G.mode === 'bot' ? 'Broń dolnej bramki' : 'Telefony górą do siebie' : '',
  result: () => (G.won && (got = GOALS), `Gole ${got} : ${me.n}. Mecze: `),
  show(on) { const rink = on && ['count', 'play', 'end'].includes(G.phase); $('rink').style.display = rink ? '' : 'none'; $('duo').style.display = on && !rink ? '' : 'none'; },

  begin(first) {
    k = got = prev = 0; ghost = finger = map = null; word = ''; wordAt = -9e9; mine = first;
    for (const s of [c, z]) Object.assign(s, half(), { my: L - .3, ty: L - .3 });
    replan(); serve(first ? c : z, G.t0 - 700); if (!first && G.mode === 'net') z.own = false;
  },
  tap(kind, e) {
    if (e.pointerId === undefined) return;
    if (kind === 'down' && finger === null) finger = e.pointerId;
    if (e.pointerId !== finger) return;
    if (kind === 'up') { finger = null; return; }
    c.tx = clamp((e.clientX - X) / U, K.RM, 1 - K.RM); c.ty = clamp((e.clientY - 34) / U, K.RM, L - K.RM);   // pionek tuż nad palcem
  },

  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05); prev = now;
    if (o.n > got) { got = o.n; rally = 0; flash('Gol!', now); }
    if (o.p && !c.own && o.p.k > k) { k = o.p.k; ghost = null; take(c, o.p); }
    if (!dt) return;
    const mineEnd = advance(c, now, dt, 8), bot = G.mode === 'bot';
    if (mineEnd === 'dalej') {
      ghost = { x: c.x, y: c.y, vx: c.vx, vy: Math.min(c.vy, -.3) };
      if (bot) { replan(); take(z, c); }
      else { rally++; me.p = { k: ++k, x: +c.x.toFixed(4), vx: +c.vx.toFixed(4), vy: +c.vy.toFixed(4) }; }
    }
    if (mineEnd === 'gol') { me.n++; if (me.n >= GOALS) return G.finish(false); flash('Gol rywala', now); serve(c, now); }
    if (bot) {
      const e = advance(z, now, dt, think());
      if (e === 'dalej') { ghost = null; take(c, z); }
      if (e === 'gol') { G.bot.n++; got++; flash('Gol!', now); if (G.bot.n >= GOALS) return G.finish(true); replan(); serve(z, now); }
    } else { me.s = [c.mx, c.my, c.own ? 1 : 0, c.x, c.y, L].map(v => +v.toFixed(3)); G.push(); }
  },

  resize() {
    const { W, H } = G; U = Math.min(W - 16, H * .64); X = (W - U) / 2; L = (H - NET) / U;
    const { MOUTH, RP, RM } = K, B = H - NET, a = X + U * (.5 - MOUTH), b = X + U * (.5 + MOUTH), cx = W / 2;
    const mw = U * .27, mh = mw * L, my = 46, sy = my + mh * .5, l = cx - mw / 2, ma = cx - mw * MOUTH, mb = cx + mw * MOUTH;
    c.ty = clamp(c.ty, RM, L - RM); c.my = clamp(c.my, RM, L - RM);
    const num = (id, x, s) => `<text class="ice" id="${id}" x="${X + U * x}" y="${sy + U * .06}" font-size="${U * .27}" opacity=".75"></text><text class="ice" ${s} x="${X + U * x}" y="${sy + U * .06 + 25}" font-size="19"></text>`;
    $('rink').innerHTML = `<rect width="${W}" height="${H}" fill="var(--snow)"/><rect x="${X}" width="${U}" height="${B}" fill="var(--ice)"/>
<g fill="none" stroke="var(--streak)" stroke-width="5" stroke-linecap="round">${[[.08, .1], [.72, .6], [.12, .78]].map(([x, y]) => `<path d="M${X + U * x} ${B * y}l52-36m-20 34 l22-15"/>`).join('')}</g>
<g fill="none" stroke="var(--rim)" stroke-width="5"><circle cx="${cx}" cy="0" r="${U * .095}"/><path d="M${a - 10} ${B}A${U * MOUTH + 10} ${U * MOUTH + 10} 0 0 1 ${b + 10} ${B}"/></g>
<rect x="${X}" width="${U}" height="7" fill="var(--red)"/><path d="M${X} 0V${B}H${a}M${b} ${B}H${X + U}V0" fill="none" stroke="var(--shade)" stroke-width="4"/>
<rect x="${a}" y="${B - 2}" width="${b - a}" height="${NET + 4}" fill="var(--water)"/><path d="M${a} ${H}V${B}M${b} ${H}V${B}" stroke="var(--red)" stroke-width="8" stroke-linecap="round"/>
${num('gMe', .19, 'id="nMe"')}${num('gOpp', .81, 'id="gName"')}
<g id="map"><rect x="${l - 5}" y="${my - 5}" width="${mw + 10}" height="${mh + 10}" rx="13" fill="var(--water)"/><rect x="${l}" y="${my}" width="${mw}" height="${mh}" rx="8" fill="#c9f4f5"/>
<rect x="${ma}" y="${my - 5}" width="${mb - ma}" height="8" fill="var(--red)"/><path d="M${l} ${my + mh}h${mw}" stroke="var(--red)" stroke-width="4"/>
<use id="mPad"/><use id="mPuck" href="#puck"/></g>
<ellipse id="ps" fill="var(--shade)" rx="${RP * U}" ry="${RP * U}"/><use id="pk" href="#puck"/><ellipse id="ms" fill="var(--shade)" rx="${RM * U}" ry="${RM * U}"/><use id="pad"/>`;
    $('nMe').textContent = 'Ty'; this.box = { l, my, mw, mh };
  },

  render(now, t) {
    const { phase, W, H } = G, { RP, RM } = K, txt = (id, s) => { if ($(id).textContent !== String(s)) $(id).textContent = s; };
    if (phase === 'home' || phase === 'wait') {                       // dwa telefony i krążek, który między nimi lata
      const free = H - 74 - G.sheetH, k = Math.max(.01, Math.min((W - 24) / 306, (free - 24) / 84, 1.7)), s = G.calm ? .15 : Math.sin(now / 900), sway = G.calm ? 0 : 14;
      at($('duo'), W / 2, 74 + free / 2, k); const [, , a, b, p] = $('duo').children;
      at(a, -112 + 10 * Math.max(0, -s), sway * Math.sin(now / 900 + 2.2), .27, 90); at(b, 112 - 10 * Math.max(0, s), sway * Math.sin(now / 900 + .6), .27, -90);
      at(p, 84 * s, 16 * Math.sin(now / 900 + 1), .15);
      return G.big('', 0, 0);
    }
    let x = c.x, y = c.y, seen = c.own; const g = ghost;
    if (!c.own && g) { const dt = 1 / 60; g.x = clamp(g.x + g.vx * dt, RP, 1 - RP); g.y += g.vy * dt; x = g.x; y = g.y; seen = true; if (y < -RP * 1.4) ghost = null; }
    $('pk').style.display = $('ps').style.display = seen ? '' : 'none';
    at($('pk'), X + x * U, y * U, RP * U / 60); $('ps').setAttribute('transform', `translate(${X + x * U + 3} ${y * U + 6})`);
    $('pad').setAttribute('href', G.penguin ? '#padPenguin' : '#padWalrus');
    at($('pad'), X + c.mx * U, c.my * U, RM * U / 60); $('ms').setAttribute('transform', `translate(${X + c.mx * U + 3} ${c.my * U + 7})`);

    // mapka: połowa rywala widziana z mojej strony, czyli obrócona, z jego bramką u góry
    const o = G.rival(), s = G.mode === 'bot' ? [z.mx, z.my, z.own ? 1 : 0, z.x, z.y, L] : o && o.r === me.r && o.s?.length === 6 && [...o.s.slice(0, 5), Math.max(.5, o.s[5])];
    const { l, my, mw, mh } = this.box, px = v => l + (1 - v) * mw, py = (v, L) => my + (1 - clamp(v / L, 0, 1)) * mh;
    const to = s ? [px(s[0]), py(s[1], s[5]), s[2], px(s[3]), py(s[4], s[5])] : [px(.5), my + mh * .18, 0, 0, 0];
    const q = G.mode === 'bot' ? 1 : .45;                             // stan rywala przychodzi ok. 30 razy na sekundę, więc go wygładzam
    if (!map) map = to; else { const fresh = to[2] && !map[2]; map = to.map((v, i) => i === 2 || (fresh && i > 2) ? v : map[i] + (v - map[i]) * q); }
    $('mPad').setAttribute('href', G.penguin ? '#padWalrus' : '#padPenguin'); at($('mPad'), map[0], map[1], RM * mw / 60);
    $('mPuck').style.display = map[2] ? '' : 'none'; at($('mPuck'), map[3], map[4], RP * mw / 52);
    $('map').setAttribute('opacity', phase === 'play' && c.own ? .55 : 1);

    if (phase === 'end' && G.won) got = GOALS;
    txt('gMe', got); txt('gOpp', me.n); txt('gName', G.foe()); $('gName').setAttribute('font-size', Math.min(19, 190 / G.foe().length));
    const since = now - wordAt;
    G.big(phase === 'count' ? G.countdown(now) : phase === 'end' ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana'
      : since < 950 ? word : t < 1 ? mine ? 'Zaczynasz!' : 'Uwaga, leci!' : '', W / 2, H * (phase === 'count' ? .64 : .56), phase === 'count');
  },
};
Object.assign(G.games.cymbergaj, { K, test: { c, z, get k() { return k; }, get got() { return got; } } });
}
