/* Cymbergaj. Telefony leżą górnymi krawędziami do siebie, więc góra ekranu to środek boiska,
   a dół to moja bramka. Jednostką jest szerokość boiska: x od 0 do 1, y od 0 (środek) do L (moja linia).
   Krążek liczy zawsze tylko ten telefon, na którym leży. Gdy przejdzie za górną krawędź, telefon
   ogłasza przekazanie me.p = {k, x, vx, vy} z rosnącym numerem k, a drugi przejmuje go obróconego o 180°.
   me.n to liczba goli, które straciłem: przy GOALS ogłaszam porażkę. */
{
const { $, at, me } = G;
const RP = .068, RM = .125, MOUTH = .2, GOALS = 5, VMAX = 2.5, NET = 26;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const c = { own: false, k: 0, x: .5, y: .5, vx: 0, vy: 0, mx: .5, my: 1, tx: .5, ty: 1, ux: 0, uy: 0, got: 0, ghost: null, free: 0, ax: 0, ay: 0, held: 0, flash: '', flashAt: -9, finger: null, botAt: 0, botGoal: false, prev: 0, serve: false };
let U = 300, X = 0, L = 1.6;                 // szerokość boiska w px, lewy brzeg, długość połowy

function serve(now) { Object.assign(c, { own: true, x: .5, y: L * .5, vx: 0, vy: 0, free: now + 700, held: 0 }); }

/* Jeden mały krok fizyki. Zwraca 'gol', 'dalej' (krążek przeszedł do rywala) albo ''. */
function glide(h, hit) {
  c.x += c.vx * h; c.y += c.vy * h;
  const drag = 1 - .3 * h; c.vx *= drag; c.vy *= drag;
  const mouth = Math.abs(c.x - .5) < MOUTH - RP * .5;
  if (hit) {
    let dx = c.x - c.mx, dy = c.y - c.my, d = Math.hypot(dx, dy);
    if (d < RP + RM) {
      if (d < 1e-6) { dx = 0; dy = -1; d = 1; }
      dx /= d; dy /= d; c.x = c.mx + dx * (RP + RM); c.y = c.my + dy * (RP + RM);
      const rel = (c.vx - c.ux) * dx + (c.vy - c.uy) * dy;
      if (rel < 0) { c.vx -= 1.8 * rel * dx; c.vy -= 1.8 * rel * dy; }
    }
  }
  if (c.x < RP) { c.x = RP; c.vx = Math.abs(c.vx) * .92; }
  if (c.x > 1 - RP) { c.x = 1 - RP; c.vx = -Math.abs(c.vx) * .92; }
  if (c.y > L - RP) {
    if (!mouth) { c.y = L - RP; c.vy = -Math.abs(c.vy) * .92; }
    else { c.x = clamp(c.x, .5 - MOUTH + RP * .5, .5 + MOUTH - RP * .5); c.vy += 2 * h; if (c.y > L + RP * .4) return 'gol'; }
  }
  const v = Math.hypot(c.vx, c.vy); if (v > VMAX) { c.vx *= VMAX / v; c.vy *= VMAX / v; }
  return c.y < 0 && c.vy < 0 ? 'dalej' : '';
}

function take(p) {                           // przejęcie krążka od rywala
  Object.assign(c, { own: true, k: p.k, x: clamp(1 - p.x, RP, 1 - RP), y: -RP, vx: -p.vx, vy: Math.max(.45, -p.vy), free: 0, held: 0, ghost: null });
}
function pass() {
  c.own = false; c.k++; c.ghost = { x: c.x, y: c.y, vx: c.vx, vy: Math.min(c.vy, -.3) };
  me.p = { k: c.k, x: +c.x.toFixed(4), vx: +c.vx.toFixed(4), vy: +c.vy.toFixed(4) }; G.push();
}
const flash = (s, now) => { c.flash = s; c.flashAt = now; };

/* Komputer: nie widać jego połowy, więc wystarczy policzyć, czy strzał trafia w bramkę i czy go obroni. */
function botPlan(now) {
  const T = L / Math.max(.4, -c.vy); let x = c.x + c.vx * T; x = Math.abs(x % 2); if (x > 1) x = 2 - x;
  const save = clamp(1.1 - .2 * Math.hypot(c.vx, c.vy), .5, .9);
  c.botGoal = Math.abs(x - .5) < MOUTH - .03 && Math.random() > save;
  c.botAt = now + Math.min(1500, T * 1000) + 150;
}
function botShot() {
  const x = .2 + Math.random() * .6, vy = 1.35 + Math.random() * .8 + G.score.me * .12;
  let to = .5 + (Math.random() - .5) * .42; if (Math.random() < .45) to = Math.random() < .5 ? -to : 2 - to;
  take({ k: c.k + 1, x: 1 - x, vx: -clamp((to - x) / L * vy, -2, 2), vy: -vy });
}

G.games.cymbergaj = {
  name: 'Cymbergaj', head: 'Telefony górą do siebie', lose: 'Przegrana', exit: true,
  rule: 'Krążek przelatuje z ekranu na ekran. Odbijaj go palcem, a wygra ten, kto pierwszy strzeli 5 goli.',
  hint: () => G.phase === 'count' ? G.mode === 'bot' ? 'Broń dolnej bramki' : 'Telefony górą do siebie' : '',
  result: () => (G.won && (c.got = GOALS), `Gole ${c.got} : ${me.n}. Mecze: `),
  show(on) { const rink = on && ['count', 'play', 'end'].includes(G.phase); $('rink').style.display = rink ? '' : 'none'; $('duo').style.display = on && !rink ? '' : 'none'; },

  begin(mine) {
    Object.assign(c, { own: false, k: 0, got: 0, ghost: null, flash: '', flashAt: -9, mx: .5, my: L - .28, tx: .5, ty: L - .28, ux: 0, uy: 0, prev: 0, serve: mine, finger: null, botGoal: false });
    if (mine) { serve(0); c.free = 0; } else c.botAt = G.t0 + 700;
  },
  tap(kind, e) {
    if (e.pointerId === undefined) return;
    if (kind === 'down' && c.finger === null) c.finger = e.pointerId;
    if (e.pointerId !== c.finger) return;
    if (kind === 'up') { c.finger = null; return; }
    c.tx = clamp((e.clientX - X) / U, RM, 1 - RM); c.ty = clamp((e.clientY - 34) / U, RM, L - RM);   // pionek tuż nad palcem
  },

  step(now, t, o) {
    const dt = clamp((now - (c.prev || now)) / 1000, 0, .05); c.prev = now;
    if (o.n > c.got) { c.got = o.n; flash('Gol!', now); }
    if (G.mode === 'bot' && !c.own && now > c.botAt) {
      if (c.botGoal) { c.botGoal = false; G.bot.n++; c.got++; flash('Gol!', now); c.botAt = now + 1500; if (G.bot.n >= GOALS) return G.finish(true); }
      else botShot();
    }
    if (!c.own && o.p && o.p.k > c.k) take(o.p);
    if (!dt) return;
    // pionek dogania palec, z ograniczoną prędkością, żeby nie przeskoczył przez krążek
    const dx = c.tx - c.mx, dy = c.ty - c.my, d = Math.hypot(dx, dy), go = Math.min(d, 8 * dt), n = Math.ceil(dt * 240), h = dt / n;
    const ux = d ? dx / d * go / dt : 0, uy = d ? dy / d * go / dt : 0;
    c.ux = c.ux * .4 + ux * .6; c.uy = c.uy * .4 + uy * .6;
    for (let i = 0; i < n; i++) {
      c.mx += ux * h; c.my += uy * h;
      if (!c.own) continue;
      const r = glide(h, now > c.free);
      if (r === 'dalej') { pass(); if (G.mode === 'bot') botPlan(now); }
      if (r === 'gol') { me.n++; if (me.n >= GOALS) return G.finish(false); G.push(); flash('Gol rywala', now); serve(now); }
    }
    if (c.own && now > c.free) {              // krążek przyciśnięty do bandy odpycha pionek zamiast w nim tkwić
      const ex = c.mx - c.x, ey = c.my - c.y, e = Math.hypot(ex, ey) || 1;
      const touch = e < RP + RM + .02;
      if (e < RP + RM) { c.mx = clamp(c.x + ex / e * (RP + RM), RM, 1 - RM); c.my = clamp(c.y + ey / e * (RP + RM), RM, L - RM); }
      const corner = (c.x < RP + .05 || c.x > 1 - RP - .05) && c.y > L - RP - .05;
      // bez przytrzymywania: krążek, który 1,5 s stoi pod pionkiem albo w rogu, sam się uwalnia
      if (Math.hypot(c.x - c.ax, c.y - c.ay) > .08 || !(touch || corner)) { c.ax = c.x; c.ay = c.y; c.held = 0; }
      else if ((c.held += dt) > 1.5) { c.held = 0; c.vx = c.x < .5 ? .9 : -.9; c.vy = -1.2; c.free = now + 400; }
    }
  },

  resize() {
    const { W, H } = G; U = Math.min(W - 16, H * .64); X = (W - U) / 2; L = (H - NET) / U;
    const B = H - NET, a = X + U * (.5 - MOUTH), b = X + U * (.5 + MOUTH), cx = W / 2;
    c.ty = clamp(c.ty, RM, L - RM); c.my = clamp(c.my, RM, L - RM);
    $('rink').innerHTML = `<rect width="${W}" height="${H}" fill="var(--snow)"/><rect x="${X}" width="${U}" height="${B}" fill="var(--ice)"/>
<g fill="none" stroke="var(--streak)" stroke-width="5" stroke-linecap="round">${[[.12, .3], [.7, .22], [.62, .72], [.14, .82]].map(([x, y]) => `<path d="M${X + U * x} ${B * y}l52-36m-20 34 l22-15"/>`).join('')}</g>
<g fill="none" stroke="var(--rim)" stroke-width="5"><circle cx="${cx}" cy="0" r="${U * .2}"/><path d="M${a - 14} ${B}A${U * MOUTH + 14} ${U * MOUTH + 14} 0 0 1 ${b + 14} ${B}"/></g>
<rect x="${X}" width="${U}" height="7" fill="var(--red)"/><path d="M${X} 0V${B}H${a}M${b} ${B}H${X + U}V0" fill="none" stroke="var(--shade)" stroke-width="4"/>
<rect x="${a}" y="${B - 2}" width="${b - a}" height="${NET + 4}" fill="var(--water)"/><path d="M${a} ${H}V${B}M${b} ${H}V${B}" stroke="var(--red)" stroke-width="8" stroke-linecap="round"/>
<text class="ice" id="gMe" x="${X + U * .27}" y="${B * .5}" font-size="${U * .34}" opacity=".6"></text><text class="ice" id="gOpp" x="${X + U * .73}" y="${B * .5}" font-size="${U * .34}" opacity=".6"></text>
<text class="ice" x="${X + U * .27}" y="${B * .5 + 26}" font-size="20">Ty</text><text class="ice" id="gName" x="${X + U * .73}" y="${B * .5 + 26}" font-size="20"></text>
<text class="ice" id="away" x="${cx}" y="34" font-size="17"></text>
<ellipse id="ps" fill="var(--shade)" rx="${RP * U}" ry="${RP * U}"/><use id="pk" href="#puck"/><ellipse id="ms" fill="var(--shade)" rx="${RM * U}" ry="${RM * U}"/><use id="pad"/>`;
  },

  render(now, t) {
    const { phase, W, H } = G, txt = (id, s) => { if ($(id).textContent !== String(s)) $(id).textContent = s; };
    if (phase === 'home' || phase === 'wait') {                       // dwa telefony i krążek, który między nimi lata
      const free = H - 74 - G.sheetH, k = Math.max(.01, Math.min((W - 24) / 306, (free - 24) / 84, 1.7)), s = G.calm ? .15 : Math.sin(now / 900);
      at($('duo'), W / 2, 74 + free / 2, k); const [, , a, b, p] = $('duo').children;
      at(a, -112 + 10 * Math.max(0, -s) , 14 * Math.sin(now / 900 * 1.0 + 2.2) * (G.calm ? 0 : 1), .27, 90); at(b, 112 - 10 * Math.max(0, s), 14 * Math.sin(now / 900 + .6) * (G.calm ? 0 : 1), .27, -90);
      at(p, 84 * s, 16 * Math.sin(now / 900 * 1.0 + 1), .15);
      return G.big('', 0, 0);
    }
    const g = c.ghost; let x = c.x, y = c.y, seen = c.own;
    if (!c.own && g) { const dt = 1 / 60; g.x = clamp(g.x + g.vx * dt, RP, 1 - RP); g.y += g.vy * dt; x = g.x; y = g.y; seen = true; if (y < -RP * 1.4) c.ghost = null; }
    $('pk').style.display = $('ps').style.display = seen ? '' : 'none';
    at($('pk'), X + x * U, y * U, RP * U / 60); $('ps').setAttribute('transform', `translate(${X + x * U + 3} ${y * U + 6})`);
    $('pad').setAttribute('href', G.penguin ? '#padPenguin' : '#padWalrus');
    at($('pad'), X + c.mx * U, c.my * U, RM * U / 60); $('ms').setAttribute('transform', `translate(${X + c.mx * U + 3} ${c.my * U + 7})`);
    if (phase === 'end' && G.won) c.got = GOALS;
    txt('gMe', c.got); txt('gOpp', me.n); txt('gName', G.mode === 'bot' ? 'Komputer' : 'Rywal');
    txt('away', phase === 'play' && !c.own && !g ? 'Krążek u rywala' : '');
    const since = now - c.flashAt;
    G.big(phase === 'count' ? G.countdown(now) : phase === 'end' ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana'
      : since < 950 ? c.flash : t < 1 ? c.serve ? 'Zaczynasz!' : 'Uwaga, leci!' : '', W / 2, H * (phase === 'count' ? .3 : .26), phase === 'count');
  },
};
G.games.cymbergaj.glide = glide; G.games.cymbergaj.c = c;              // do testów
}
