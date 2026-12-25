/* Bitwa na śnieżki. Telefony leżą górnymi krawędziami do siebie, jak w cymbergaju. Jednostką jest szerokość pola:
   x od 0 do 1, y = 0 to środek (góra ekranu), PY to linia, po której chodzi moja postać, DY to linia zasp.
   Rzut ogłasza ten, kto rzuca, a cały lot, zaspy i trafienie liczy telefon tego, do kogo śnieżka leci.
   me.n to liczba trafień, które dostałem: przy HITS przegrywam.
   me.s = [x, 1 gdy nietykalny, siła zaspy 0 i 1, czas ostatniego trafienia, a potem ostatnie rzuty: numer, x, vx, vy]. */
{
const { $, at, me } = G;
/* Trudność: AMMO i LOAD zapas śnieżek i czas lepienia jednej, V0-V1 prędkość lotu, MOVE prędkość postaci, R jak blisko
   musi przelecieć śnieżka, SAFE nietykalność po trafieniu, HP i GROW siła zaspy i czas odrastania, GAIN czułość celowania. */
const K = { HITS: 5, AMMO: 3, LOAD: 1.1, V0: 1.7, V1: 2.7, MOVE: 1.7, R: .125, SAFE: 1.1, HP: 4, GROW: 6, GAIN: .6 };
const PY = 1.2, DY = .85, DX = [.24, .76], DW = .13, BALL = .036, FAR = 1.45;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), gauss = () => Math.random() + Math.random() + Math.random() + Math.random() - 2;
const side = () => ({ x: .5, tx: .5, n: 0, hp: [K.HP, K.HP], grow: [0, 0], ammo: K.AMMO, load: 0, cool: 0, safe: 0, out: 0, balls: [], k: 0, sent: [], mind: null });
const a = side(), z = side();                // moja połowa i połowa komputera
let mine = [], puffs = [], got = 0, seen = 0, prev = 0, word = '', wordAt = -9e9, outAt = 0, tried = false, hop = -9e9, hurt = -9e9, slide = 0, U = 374, X = 8, box = null;
const fingers = new Map();

const inDrift = (hp, x) => DX.findIndex((d, i) => hp[i] > 0 && Math.abs(x - d) < DW + BALL * .5);
/* Rzut w górę. Własna zaspa też zatrzymuje śnieżkę, więc zza niej trzeba się wychylić. */
function toss(s, vx, v, t) {
  if (!s.ammo || t < s.cool || s.n >= K.HITS) return null;
  s.ammo--; s.cool = t + .16; vx = clamp(vx, -.6 * v, .6 * v);
  const free = inDrift(s.hp, s.x + vx * (PY - DY) / v) < 0;
  if (free) { s.sent.push([++s.k, s.x, vx, v]); if (s.sent.length > 6) s.sent.shift(); }
  return { x: s.x, y: PY, vx, vy: -v, free };
}
// ta sama śnieżka widziana z drugiego telefonu
const coming = (x, vx, v) => ({ x: 1 - x, y: -PY, vx: -vx, vy: v });

/* Jeden krok połowy: ruch postaci, lepienie śnieżek, odrastanie zasp i śnieżki lecące na mnie. */
function advance(s, t, dt, puff) {
  let hit = false; if (s.n >= K.HITS) return hit;
  s.x = clamp(s.x + clamp(s.tx - s.x, -K.MOVE * dt, K.MOVE * dt), .07, .93);
  if (s.ammo < K.AMMO && (s.load += dt) >= K.LOAD) { s.ammo++; s.load = 0; }
  s.hp.forEach((h, i) => { if (h < K.HP && (s.grow[i] += dt) >= K.GROW) { s.hp[i]++; s.grow[i] = 0; } });
  s.balls = s.balls.filter(b => {
    const y = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
    if (y < DY && b.y >= DY) { const i = inDrift(s.hp, b.x); if (i >= 0) { s.hp[i]--; s.grow[i] = 0; puff?.(b.x, DY - .06); return false; } }
    if (t > s.safe && s.n < K.HITS && Math.hypot(b.x - s.x, b.y - PY) < K.R) { s.n++; s.safe = t + K.SAFE; s.out = t; hit = true; puff?.(b.x, b.y, true); return false; }
    return b.x > -.1 && b.x < 1.1 && b.y < 1.7;
  });
  return hit;
}

/* Komputer: p.look ile sekund przed uderzeniem reaguje, p.judge jak źle ocenia tor, p.blind jak często się zagapi,
   p.err rozrzut celowania, p.pace przerwa między rzutami. */
function think(s, foeX, t, p) {
  const m = s.mind ||= { go: .5, at: 0, shot: t + .5 + Math.random() }; let near = null;
  for (const b of s.balls) {
    b.off ??= gauss() * p.judge; b.blind ??= Math.random() < p.blind;
    const left = (PY - b.y) / b.vy, x = b.x + b.vx * left + b.off;
    if (!b.blind && left > -.03 && left < p.look && Math.abs(x - s.x) < K.R + .035 && (b.y > DY || inDrift(s.hp, b.x + b.vx * (DY - b.y) / b.vy) < 0) && (!near || left < near.left)) near = { left, x };
  }
  if (near) { let d = near.x < s.x ? 1 : -1; if (near.x + d * .19 > .95 || near.x + d * .19 < .05) d = -d; s.tx = near.x + d * .19; }
  else { if (t > m.at) { m.at = t + .5 + Math.random() * .9; const r = Math.random(); m.go = r < .5 ? .4 + Math.random() * .2 : r < .75 ? DX[+(Math.random() < .5)] : Math.random() < .5 ? .08 : .92; } s.tx = m.go; }
  if (t < m.shot || !s.ammo) return null;
  const v = K.V0 + .2 + Math.random() * (K.V1 - K.V0 - .3), vx = (1 - foeX + gauss() * 1.7 * p.err - s.x) * v / (2 * PY);
  if (inDrift(s.hp, s.x + vx * (PY - DY) / v) >= 0) { m.go = .42 + Math.random() * .16; m.at = t + .5; m.shot = t + .12; return null; }
  m.shot = t + p.pace * (.4 + 1.2 * Math.random());
  return toss(s, vx, v, t);
}
const brain = () => { const l = Math.min(6, G.score.me); return { look: .36 + .02 * l, judge: .09 - .006 * l, blind: .3 - .03 * l, err: .19 - .012 * l, pace: 1.25 - .07 * l }; };

const flash = (s, now) => { word = s; wordAt = now; };
const puff = (x, y, big) => { puffs.push({ x, y, big, at: performance.now() }); if (puffs.length > 8) puffs.shift(); };
function throwIt(vx, v) {
  const b = toss(a, vx, v, (performance.now() - G.t0) / 1000); if (!b) return;
  tried = true; hop = performance.now(); mine.push(b); if (b.free && G.mode === 'bot') z.balls.push(coming(b.x, b.vx, v));
}

G.games.sniezki = {
  name: 'Bitwa na śnieżki', head: 'Telefony górą do siebie', lose: 'Przegrana', exit: true,
  rule: 'Machnij palcem w górę, żeby rzucić. Przesuwaj palec na boki, żeby robić uniki i kryć się za zaspą. Wygrywa 5 trafień.',
  hint: () => tried ? '' : 'W górę: rzut. Na boki: unik.',
  result: () => `Trafienia ${got} : ${me.n}. Mecze: `,
  show(on) { $('sniezki').style.display = on ? '' : 'none'; },

  begin() { for (const s of [a, z]) Object.assign(s, side()); mine = []; puffs = []; got = seen = prev = outAt = slide = 0; tried = false; hop = hurt = wordAt = -9e9; word = ''; fingers.clear(); },
  /* Każdy palec osobno: można jednym się ruszać, a drugim rzucać. Szybki ruch w górę to rzut, reszta przesuwa postać. */
  tap(kind, e) {
    if (e.pointerId === undefined || G.phase !== 'play' && G.phase !== 'count') return;
    const now = performance.now(), p = kind === 'down' ? { log: [], done: false } : fingers.get(e.pointerId); if (!p) return;
    if (kind === 'down') fingers.set(e.pointerId, p); if (kind === 'up') fingers.delete(e.pointerId);
    const was = p.log[p.log.length - 1], x = e.clientX, y = e.clientY;
    if (e.type !== 'pointercancel') p.log.push({ t: now, x, y });
    while (p.log.length > 2 && now - p.log[0].t > 90) p.log.shift();
    const f = p.log[0], up = f.y - y, dx = x - f.x, speed = up / Math.max(8, now - f.t), flick = speed > .45 && up > Math.abs(dx) * .7;
    if (p.done && up < 6) p.done = false;
    if (flick && !p.done && G.phase === 'play' && up > (kind === 'up' ? 22 : 42)) { p.done = true; const v = clamp(1.45 + .55 * speed, K.V0, K.V1); throwIt(dx / up * K.GAIN * v, v); }
    else if (was && !flick && !p.done) a.tx = clamp(a.tx + (x - was.x) / U * 1.35, .07, .93);
  },

  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot', s = !bot && o.s && o.s.length >= 5 ? o.s : null; prev = now;
    if (s) for (let i = 5; i + 3 < s.length; i += 4) if (s[i] > seen) { seen = s[i]; if (a.balls.length < 12) a.balls.push(coming(clamp(s[i + 1], 0, 1), clamp(s[i + 2], -2, 2), clamp(s[i + 3], 1, 3))); }
    if (advance(a, t, dt, puff)) { me.n = a.n; hurt = now; flash('Ała!', now); }
    if (bot) {
      const b = z.n < K.HITS && think(z, a.x, t, brain()); if (b?.free) a.balls.push(coming(b.x, b.vx, -b.vy));
      advance(z, t, dt); G.bot.n = z.n;
    }
    const n = bot ? z.n : o.n, foe = other(o); if (n > got) { got = n; flash('Trafienie!', now); }
    mine = mine.filter(b => {                 // moje rzuty: tylko obraz, o trafieniu decyduje telefon rywala
      const y = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
      if (!b.free && b.y <= DY) { puff(b.x, DY - .06); return false; }
      if (y > -DY && b.y <= -DY && inDrift(foe.hp, 1 - b.x) >= 0) { puff(b.x, b.y); return false; }
      if (y > -PY && b.y <= -PY && !foe.safe && Math.abs(1 - b.x - foe.x) < K.R) { puff(b.x, b.y); return false; }
      return b.x > -.1 && b.x < 1.1 && b.y > -FAR;
    });
    if (!bot) { me.s = [a.x, t < a.safe ? 1 : 0, ...a.hp, a.out, ...a.sent.flat()].map(v => +v.toFixed(3)); G.push(); }
    /* Oboje mogą dostać ostatnią śnieżkę w tej samej chwili, więc czekam ułamek sekundy na wieści od rywala.
       Przegrywa ten, kto dostał wcześniej. */
    if (a.n < K.HITS) { if (bot && z.n >= K.HITS) G.finish(true); return; }
    outAt ||= now;
    const theirs = bot ? z.out : s ? s[4] : 0, my = +a.out.toFixed(3);
    if (n >= K.HITS) { if (bot ? my <= theirs : my < theirs || (my === theirs && !G.penguin)) G.finish(false); else if (bot) G.finish(true); else if (now - outAt > 3000) G.finish(false); }
    else if (now - outAt > 400) G.finish(false);
  },
  resize() { const { W, H } = G; U = Math.min(W - 16, H * .64); X = (W - U) / 2; scene(); },
  render,
};
function other(o) {
  if (G.mode === 'bot') return { x: z.x, hp: z.hp, safe: (performance.now() - G.t0) / 1000 < z.safe };
  const s = o && o.r === me.r && o.s; return s && s.length >= 5 ? { x: clamp(s[0], 0, 1), safe: s[1] > 0, hp: [clamp(s[2], 0, K.HP), clamp(s[3], 0, K.HP)] } : { x: .5, safe: false, hp: [K.HP, K.HP] };
}

/* ---------- Rysowanie ---------- */
const mound = 'M-.16 .035Q-.18-.03-.11-.05-.09-.12-.01-.115 .06-.135 .1-.06 .18-.05 .16 .035 .1 .06 0 .06-.1 .06-.16 .035Z';
const drift = id => `<g id="${id}"><ellipse cx=".02" cy=".04" rx=".18" ry=".045" fill="var(--shade)"/><g><path d="M.045-.09V-.19q0-.04.036-.04t.036.04v.02" fill="none" stroke="#fff" stroke-width=".026" stroke-linecap="round"/><path d="M.045-.09V-.19q0-.04.036-.04t.036.04v.02" fill="none" stroke="#e5243b" stroke-width=".026" stroke-dasharray=".026 .026"/><path d="${mound}" fill="var(--snow)"/><path d="M.02.058Q.1.03.1-.055.18-.05.16.035.1.06.02.058Z" fill="#0b2545" opacity=".09"/></g></g>`;
const ball = (id, r) => `<g id="${id}"><circle r="${r}" fill="#fff" stroke="#0b2545" stroke-width="${r * .16}"/><path d="M${r * .75} ${-r * .1}A${r * .76} ${r * .76} 0 0 1 ${-r * .3} ${r * .7}" fill="none" stroke="#a9cbd8" stroke-width="${r * .24}" stroke-linecap="round"/></g>`;
const N = 14, idx = [...Array(N).keys()], burst = [...Array(8).keys()].map(i => [Math.cos(i * .785 + .3), Math.sin(i * .785 + .3)]);

function scene() {
  const { W, H } = G, mw = U * .27, mh = mw * FAR, my = 46, l = W / 2 - mw / 2, sy = my + mh * .5; box = { l, my, mw, mh };
  const num = (id, x, s) => `<text class="ice" id="${id}" x="${X + U * x}" y="${sy + U * .06}" font-size="${U * .27}" opacity=".8"></text><text class="ice" ${s} x="${X + U * x}" y="${sy + U * .06 + 25}" font-size="19"></text>`;
  $('sniezki').innerHTML = `<rect width="${W}" height="${H}" fill="var(--ice)"/>
<g id="snField"><g fill="none" stroke="var(--streak)" stroke-width="5" stroke-linecap="round">${[[.06, .24], [.76, .4], [.4, .66], [.1, .8], [.74, .88]].map(([x, y]) => `<path d="M${W * x} ${H * y}l52-36m-20 34 l22-15"/>`).join('')}</g>
<rect width="${W}" height="10" fill="#fff"/><path d="M-6 5H${W + 20}" stroke="#e5243b" stroke-width="10" stroke-dasharray="16 16"/>
<path d="M-20 ${H - 46}Q${W * .25} ${H - 74} ${W * .5} ${H - 40}T${W + 20} ${H - 52}V${H + 700}H-20Z" fill="var(--snow)"/><use href="#pine" transform="translate(${W * .07} ${H - 34}) scale(.8)"/><use href="#pine" transform="translate(${W * .93} ${H - 40}) scale(.95)"/>
${drift('snD0')}${drift('snD1')}<g fill="var(--shade)">${idx.map(i => `<ellipse id="snS${i}" rx="${BALL * U}" ry="${BALL * U * .6}"/>`).join('')}</g>
<ellipse id="snShade" rx="${.1 * U}" ry="${.024 * U}" fill="var(--shade)"/><use id="snMe"/><path id="snHeap" d="${mound}" fill="var(--snow)" stroke="var(--shade)" stroke-width=".006"/>
<g id="snAmmo">${[0, 1, 2].map(i => ball('snA' + i, .021 * U)).join('')}</g></g>
<g id="snHud">${num('snN', .19, 'id="snTy"')}${num('snF', .81, 'id="snName"')}
<g id="snMap"><rect x="${l - 5}" y="${my - 5}" width="${mw + 10}" height="${mh + 10}" rx="13" fill="var(--water)"/><rect x="${l}" y="${my}" width="${mw}" height="${mh}" rx="8" fill="#8fdde2"/>
<g fill="#fff" stroke="#0b2545" stroke-opacity=".3" stroke-width=".01"><path id="snM0" d="${mound}"/><path id="snM1" d="${mound}"/></g><use id="snFoe"/>${idx.map(i => `<circle id="snB${i}" r="${BALL * mw * 1.35}" stroke="#0b2545" stroke-width="1.5"/>`).join('')}</g></g>
<g id="snBalls">${idx.map(i => ball('snK' + i, BALL * U)).join('')}</g><g id="snPuffs" fill="#fff" stroke="#0b2545" stroke-opacity=".18">${[...Array(8)].map(() => `<g>${burst.map(() => '<circle/>').join('')}</g>`).join('')}</g>
<g id="snDemo">${drift('snE0')}${drift('snE1')}<use id="snP" href="#penguin"/><use id="snW" href="#walrus"/>${[0, 1, 2].map(i => ball('snQ' + i, 11)).join('')}</g>`;
  $('snTy').textContent = 'Ty';
}
const vis = (id, on) => { $(id).style.display = on ? '' : 'none'; };

function render(now, t) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', ended = phase === 'end', done = ended && G.settled;
  vis('snDemo', home); vis('snField', !home); vis('snHud', !home && !done); vis('snBalls', !home); vis('snPuffs', !home);
  if (home) {                                 // obrazek nad panelem: dwie postacie za zaspami i śnieżki w łuku
    const low = H - G.sheetH - 26, k = clamp((low - 90) / 190, .45, 1.25), w = Math.min(W * .32, 150 * k), c = W / 2;
    for (const [id, s, r] of [['snP', -1, 0], ['snW', 1, 1.6]]) at($(id), c + s * w, low - 56 * k - (calm ? 0 : Math.max(0, Math.sin(now / 260 + r)) * 9), k * .95);
    at($('snE0'), c - w + 46 * k, low - 4, 300 * k); at($('snE1'), c + w - 46 * k, low - 4, 300 * k);
    [0, 1, 2].forEach(i => { const q = calm ? .3 + i * .2 : (now / 1500 + i * .37) % 1, p = i === 1 ? 1 - q : q; at($('snQ' + i), c + (p * 2 - 1) * w * .86, low - 62 * k - Math.sin(p * Math.PI) * (74 + i * 14) * k, k, q * 300); });
    return G.big('', 0, 0);
  }
  // po meczu pole podjeżdża do góry, żeby panel nie zasłonił postaci
  const to = done ? Math.min(0, H - G.sheetH - 70 - PY * U) : 0; slide += (to - slide) * (calm ? 1 : .12);
  $('snField').setAttribute('transform', `translate(0 ${slide})`);
  a.hp.forEach((h, i) => { const g = $('snD' + i); at(g, X + DX[i] * U, DY * U, U); g.lastElementChild.setAttribute('transform', `scale(${h ? .8 + .2 * h / K.HP : .6} ${h ? .4 + .6 * h / K.HP : .16})`); });
  const jump = calm ? 0 : ended && G.won ? Math.abs(Math.sin(now / 170)) * 20 : Math.max(0, 1 - Math.abs((now - hop) / 90 - 1)) * 9, px = X + a.x * U, py = PY * U, ks = .19 * U / 100, shake = !calm && now - hurt < 380 ? Math.sin(now / 22) * 6 : 0;
  $('snMe').setAttribute('href', G.penguin ? '#penguin' : '#walrus'); at($('snMe'), px + shake, py - jump, ks, shake);
  $('snMe').setAttribute('opacity', phase === 'play' && t < a.safe && a.n < K.HITS && Math.sin(now / 45) > 0 ? .45 : 1);
  at($('snShade'), px + 3, py + 58 * ks); vis('snHeap', a.n >= K.HITS); at($('snHeap'), px, py + 34 * ks, U * .8, 0, .85, 1.1);
  vis('snAmmo', !ended); [0, 1, 2].forEach(i => { const full = i < a.ammo, next = i === a.ammo; at($('snA' + i), px + (i - 1) * .055 * U, py + .185 * U, full ? 1 : next ? clamp(a.load / K.LOAD, .15, .9) : .15); $('snA' + i).setAttribute('opacity', full ? 1 : .55); });

  // śnieżki: nad moją połową duże i z cieniem, nad połową rywala tylko na mapce
  const all = ended ? [] : [...a.balls, ...mine], { l, my, mw, mh } = box, mx = x => l + x * mw, mv = y => my + (1 + y / FAR) * mh;
  idx.forEach(i => {
    const b = all[i], here = b && b.y > -.06, there = b && b.y < 0; vis('snK' + i, here); vis('snS' + i, here); vis('snB' + i, there);
    if (here) { const h = Math.cos(clamp(b.y / PY, -1, 1) * Math.PI / 2); at($('snK' + i), X + b.x * U, b.y * U - h * 16, 1 + h * .35, calm ? 0 : b.y * 300); at($('snS' + i), X + b.x * U + 4 + h * 8, b.y * U + 10 + h * 16); }
    if (there) { $('snB' + i).setAttribute('cx', mx(clamp(b.x, 0, 1))); $('snB' + i).setAttribute('cy', mv(Math.max(b.y, -FAR + .03))); $('snB' + i).setAttribute('fill', b.vy < 0 ? '#fff' : '#ffc21a'); }
  });
  const foe = other(G.rival());
  foe.hp.forEach((h, i) => at($('snM' + i), mx(1 - DX[i]), mv(-DY), mw, 0, h ? 1 : .7, h ? .4 + .6 * h / K.HP : .16));
  $('snFoe').setAttribute('href', G.penguin ? '#padWalrus' : '#padPenguin'); at($('snFoe'), mx(1 - foe.x), mv(-PY), .095 * mw / 60 * 1.1); $('snFoe').setAttribute('opacity', foe.safe && Math.sin(now / 45) > 0 ? .4 : 1);

  [...$('snPuffs').children].forEach((g, i) => {
    const p = puffs[i], e = p ? (now - p.at) / 420 : 1; g.style.display = e < 1 && !done ? '' : 'none'; if (e >= 1) return;
    const map = p.y < 0, s = map ? mw : U, cx = map ? mx(p.x) : X + p.x * U, cy = map ? mv(p.y) : p.y * U, d = s * (p.big ? .15 : .09) * (1 - (1 - e) ** 2);
    [...g.children].forEach((c, j) => { c.setAttribute('cx', cx + burst[j][0] * d); c.setAttribute('cy', cy + burst[j][1] * d); c.setAttribute('r', s * (p.big ? .03 : .022) * (1 - e)); });
  });
  const txt = (id, s) => { if ($(id).textContent !== String(s)) $(id).textContent = s; }, name = G.foe();
  txt('snN', got); txt('snF', me.n); txt('snName', name); $('snName').setAttribute('font-size', Math.min(19, 190 / name.length));
  G.big(phase === 'count' ? G.countdown(now) : ended ? done ? '' : G.won ? 'Wygrana!' : 'Przegrana' : now - wordAt < 750 ? word : t < .9 ? 'Rzucaj!' : '', W / 2, U * (phase === 'count' ? .82 : .66), phase === 'count', ended ? 0 : 44);
}
G.games.sniezki.test = { a, z, K, PY, DX, side, advance, think, toss, coming, brain, inDrift, get got() { return got; }, get mine() { return mine; } };
}
