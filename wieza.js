/* Wieża z prezentów. Jednostką jest szerokość pola: x od 0 do 1. Każdy telefon liczy tylko swoją wieżę.
   me.n to liczba prezentów, które teraz stoją. me.s = [serca, wysłane podmuchy, 1 gdy koniec, czas ostatniego
   prezentu, a potem x, w, h, kolor każdego prezentu od góry] służy do rysowania wieży u rywala.
   Kto stracił serca, ten czeka, aż rywal go przebije albo też skończy. Porażkę ogłasza niższy. */
{
const { $, at, me } = G;
/* Trudność: SWING zasięg wahania, W0 prędkość na starcie, WUP o ile rośnie z każdym prezentem, WTOP limit,
   SWAY kołysanie wieży, PERFECT jak blisko środka jest „idealnie”, WAIT po ilu sekundach prezent sam spada. */
const K = { SWING: .36, W0: 2.1, WUP: .1, WTOP: 4.4, SWAY: .035, PERFECT: .016, WAIT: 7, HEARTS: 3, BASE: .44, FALL: .36, GUST: 3.5 };
const COLORS = ['#e5243b', '#14735a', '#ffc21a', '#1d3a6d', '#ff7a86', '#fff'], RIBBON = ['#ffc21a', '#fff', '#e5243b', '#ffc21a', '#fff', '#e5243b'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tower = () => ({ boxes: [], hearts: K.HEARTS, ph: 0, hang: 0, cur: null, next: 0, drop: null, wind: -9, out: false, last: 0, gusts: 0, made: 0, imb: 0, x: .5, aim: 0 });
const a = tower(), z = tower();              // moja wieża i wieża komputera
let prev = 0, seen = 0, word = '', wordAt = -9e9, want = false, ends = null, debris = [], cam = 0, low = null, zoom = 0, U = 390, X = 0, mapKey = '';

/* Prezenty są takie same dla obu graczy: zależą tylko od losu meczu (G.seed) i kolejności. */
function gift(i) {
  let s = (G.seed * 73856093 ^ (i + 1) * 19349663) >>> 0;
  const r = () => { s = s + 0x6D2B79F5 >>> 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
  return { w: clamp(.3 - .006 * i, .18, .3) * (.86 + .28 * r()), h: .085 + .045 * r(), c: i % 2 * 3 + Math.floor(r() * 3) };
}
const windy = (s, t) => t - s.wind < K.GUST;
const sway = (s, i, t) => (K.SWAY + .07 * s.imb) * (windy(s, t) ? 1.7 : 1) * Math.min(1.5, i / 10) ** 1.4 * Math.sin(t * 1.7);
const base = { x: .5, w: K.BASE };

/* Równowaga: na każdym styku środek ciężkości wszystkiego powyżej musi leżeć nad wspólną częścią obu prezentów.
   Zwraca najniższy styk, który nie trzyma, albo -1. Przy okazji liczy, jak bardzo wieża jest przechylona (imb). */
function balance(s) {
  let m = 0, mx = 0, bad = -1; s.imb = 0;
  for (let i = s.boxes.length - 1; i >= 0; i--) {
    const b = s.boxes[i], u = i ? s.boxes[i - 1] : base, k = b.w * b.h; m += k; mx += k * b.x;
    const l = Math.max(b.x - b.w / 2, u.x - u.w / 2), r = Math.min(b.x + b.w / 2, u.x + u.w / 2), com = mx / m;
    if (com <= l || com >= r) bad = i; else s.imb = Math.max(s.imb, Math.abs(com - (l + r) / 2) / ((r - l) / 2));
  }
  return bad;
}

/* Jeden krok wieży. Zwraca '' | 'stoi' | 'idealnie' | 'spadek'. */
function advance(s, t, dt, tap) {
  if (s.out) return '';
  const n = s.boxes.length;
  s.ph += Math.min(K.WTOP, K.W0 + K.WUP * n) * (windy(s, t) ? 1.45 : 1) * dt;
  s.x = .5 + K.SWING * Math.sin(s.ph);
  if (!s.cur && !s.drop && t >= s.next) { s.cur = gift(s.made++); s.hang = 0; }
  if (s.cur) { s.hang += dt; if (tap || s.hang > K.WAIT) { s.drop = { ...s.cur, x: s.x, t0: t }; s.cur = null; } return ''; }
  if (!s.drop || t - s.drop.t0 < K.FALL) return '';
  const d = s.drop, u = n ? s.boxes[n - 1] : base; s.drop = null; s.next = t + .28;
  const off = d.x - sway(s, n, t) - u.x, perfect = n > 0 && Math.abs(off) < K.PERFECT;
  s.boxes.push({ x: perfect ? u.x : u.x + off, w: d.w, h: d.h, c: d.c });
  const bad = balance(s);
  if (bad < 0) { s.last = t; if (perfect) s.gusts++; return perfect ? 'idealnie' : 'stoi'; }
  s.fallen = s.boxes.splice(bad); s.fallenAt = bad; balance(s); s.last = t; s.next = t + .8;
  if (--s.hearts <= 0) s.out = true;
  return 'spadek';
}

/* Komputer: puszcza prezent, gdy mija cel. Celuje w środek z poprawką na przechył i z błędem, który maleje z moimi wygranymi. */
function think(s, t) {
  if (!s.cur) { s.aim = null; return false; }
  const n = s.boxes.length, lvl = Math.min(6, G.score.me);
  if (s.aim === null) s.aim = (Math.random() + Math.random() + Math.random() - 1.5) * (.125 - .01 * lvl) * (1 + n * .035);
  let mx = 0, m = 0; for (const b of s.boxes) { mx += b.x * b.w * b.h; m += b.w * b.h; }
  const u = n ? s.boxes[n - 1] : base, to = u.x + (m ? clamp((.5 - mx / m) * .6 + (.5 - u.x) * .25, -.04, .04) : 0) + sway(s, n, t + K.FALL) + s.aim;
  const was = s.side; s.side = Math.sign(s.x - to);
  return s.hang > .7 && was && s.side !== was;
}

const num = v => +v.toFixed(3);
function tell() {
  me.n = a.boxes.length;
  me.s = [a.hearts, a.gusts, a.out ? 1 : 0, num(a.last), ...a.boxes.slice(-34).reverse().flatMap(b => [num(b.x), num(b.w), num(b.h), b.c])];
  G.push();
}
const flash = (s, now) => { word = s; wordAt = now; };
// czy ta wieża przegrała: skończona i niższa, a przy remisie ułożona później
const beaten = (n, out, last, n2, out2, last2, tie) => out && (n2 > n || (out2 && n2 === n && (last2 < last || (last2 === last && tie))));

G.games.wieza = {
  name: 'Wieża z prezentów', head: 'Kto zbuduje wyższą?', lose: 'Przegrana', exit: true,
  rule: 'Stuknij, aby upuścić prezent. Gdy wieża runie, tracisz serce. Idealny rzut wysyła rywalowi wiatr.',
  hint: () => G.phase === 'play' && a.out ? `Koniec! Teraz gra ${G.foe() === 'Rywal' ? 'rywal' : G.foe()}` : '',
  result: () => ends ? `Prezenty ${ends[0]} : ${ends[1]}. Mecze: ` : 'Mecze: ',
  show(on) { $('wieza').style.display = on ? '' : 'none'; },
  resize() { const { W, H } = G; U = Math.min(W, H * .62); X = (W - U) / 2; scene(); },

  begin() { for (const s of [a, z]) Object.assign(s, tower()); z.ph = 2; prev = seen = 0; want = false; ends = null; debris = []; word = ''; wordAt = -9e9; mapKey = ''; build(); },
  tap(kind) { if (kind === 'down' && G.phase === 'play' && a.cur && a.hang > .12) want = true; },

  step(now, t, o) {
    const dt = clamp((now - (prev || now)) / 1000, 0, .05), bot = G.mode === 'bot'; prev = now;
    const s = o.s && o.s.length >= 4 ? o.s : null, sent = bot ? z.gusts : s ? s[1] : 0;
    if (sent > seen) { seen = sent; if (!a.out) { a.wind = t; flash('Wieje!', now); } }
    const e = advance(a, t, dt, want); want = false;
    if (e) {
      if (e === 'idealnie') { flash('Idealnie!', now); if (bot) z.wind = t; }
      if (e === 'spadek') { flash(a.out ? 'Koniec!' : 'Ups!', now); drop(now); }
      build(); tell();
    }
    if (bot) { advance(z, t, dt, think(z, t)); G.bot.n = z.boxes.length; }
    const r = bot ? [z.boxes.length, z.out, z.last] : [o.n, !!(s && s[2]), s ? s[3] : 0];
    ends = [a.boxes.length, r[0]];
    if (beaten(a.boxes.length, a.out, num(a.last), ...r, !G.penguin)) return G.finish(false);
    if (bot && beaten(...r, a.boxes.length, a.out, num(a.last), false)) G.finish(true);
  },
  render,
};

/* ---------- Rysowanie ---------- */
const box = (b, bow = true) => `<rect x="${-b.w / 2}" y="${-b.h}" width="${b.w}" height="${b.h}" rx=".009" fill="${COLORS[b.c]}"/><path d="M${b.w * .2} ${-b.h}H${b.w / 2 - .009}Q${b.w / 2} ${-b.h} ${b.w / 2} ${.009 - b.h}V-.009Q${b.w / 2} 0 ${b.w / 2 - .009} 0H${b.w * .2}Z" fill="#0b2545" opacity=".14"/>
<path d="M0 0V${-b.h}M${-b.w / 2} ${-b.h * .5}H${b.w / 2}" stroke="${RIBBON[b.c]}" stroke-width=".026"/>${bow ? `<g class="bow" fill="${RIBBON[b.c]}" stroke="#0b2545" stroke-opacity=".25" stroke-width=".004" transform="translate(0 ${-b.h})"><path d="M0 0Q-.06-.055-.062-.018-.062.006 0 0ZM0 0Q.06-.055.062-.018.062.006 0 0Z"/><circle r=".011"/></g>` : ''}`;
const heart = (x, y, on) => `<path transform="translate(${x} ${y})" d="M0 6C-13-3-7-12 0-6 7-12 13-3 0 6Z" fill="${on ? '#e5243b' : '#0b2545'}" opacity="${on ? 1 : .22}"/>`;
const hearts = n => [0, 1, 2].map(i => heart(i * 20 - 20, 0, i < n)).join('');
const flakes = Array.from({ length: 26 }, (_, i) => [(i * 73 % 97) / 97, (i * 41 % 89) / 89, 2 + i % 3]);
const demo = [[.5, .3, .12, 1], [.47, .26, .1, 0], [.52, .24, .11, 2], [.5, .2, .09, 3]].map(([x, w, h, c]) => ({ x, w, h, c }));

function scene() {
  const { W, H } = G, bulbs = ['#e5243b', '#ffc21a', '#14735a', '#ff7a86'], n = Math.ceil(W / 34), sag = i => 30 + 9 * Math.sin((i % 4) / 4 * Math.PI);
  $('wieza').innerHTML = `<rect width="${W}" height="${H}" fill="var(--ice)"/><g id="flakes" fill="var(--snow)">${flakes.map(f => `<circle r="${f[2]}"/>`).join('')}</g>
<g id="hills"><path d="M-20 0Q${W * .2}-90 ${W * .5}-34T${W + 20}-60V900H-20Z" fill="var(--streak)"/>${[[.08, -34, 1.1], [.9, -46, 1.3], [.76, -30, .8], [.22, -44, .75]].map(([x, y, s]) => `<use href="#pine" transform="translate(${W * x} ${y}) scale(${s})"/>`).join('')}</g>
<g id="ground"><path d="M-20 6Q${W * .5}-22 ${W + 20} 6V900H-20Z" fill="var(--snow)"/><g id="sleigh"><path d="M-.25-.012H.25M-.17-.012V.035M.17-.012V.035" stroke="#a51226" stroke-width=".016"/><rect x="-.23" y="-.024" width=".46" height=".024" rx=".01" fill="#e5243b"/><path d="M-.27.04H.24Q.31.04.3-.025" fill="none" stroke="#7d4a1e" stroke-width=".016" stroke-linecap="round"/></g></g>
<g id="stack"></g><g id="debris"></g>
<g id="gust" stroke="var(--snow)" stroke-width="5" stroke-linecap="round" fill="none"><path d="M0 0h90q24 0 24-18t-18-16M-60 34h130M20 66h110q22 0 22 17t-16 15"/></g>
<path id="wire" stroke="#0b2545" stroke-width="4" fill="none"/><g id="lights">${Array.from({ length: n + 1 }, (_, i) => `<circle cx="${i * 34}" r="6" fill="${bulbs[i % 4]}" stroke="#0b2545" stroke-opacity=".25" stroke-width="2"/>`).join('')}</g>
<path id="cord" stroke="#0b2545" stroke-width="3"/><g id="load"></g><use id="driver"/>
<g id="mine" class="tale"><text id="tMe" font-size="58"></text><text y="24" font-size="19">Ty</text><g id="hMe" transform="translate(0 44)"></g></g>
<g id="theirs" class="tale"><use id="wiFoe" transform="translate(39 -23) scale(.44)"/><rect id="pane" rx="14" fill="var(--sheet)" opacity=".82"/><g id="mini"></g><text id="tOpp" font-size="36"></text><text id="nOpp"></text><g id="hOpp"></g></g>`;
  build(); mapKey = '';
}
let shownBoxes = null;
function build() { shownBoxes = null; }
function drop(now) {
  let y = 0; for (let i = 0; i < a.fallenAt; i++) y += a.boxes[i].h;
  const top = a.fallen[a.fallen.length - 1], from = a.fallenAt ? a.boxes[a.fallenAt - 1].x : .5, side = Math.sign(top.x - from) || 1;
  debris = a.fallen.map((b, i) => { const d = { b, x: b.x, y, vx: side * (.35 + i * .1), vy: .25 + i * .04, spin: side * (90 + i * 35), at: now }; y += b.h; return d; });
  $('debris').innerHTML = debris.map(d => `<g>${box(d.b, false)}</g>`).join('');
}

function render(now, t) {
  const { phase, W, H, calm } = G, show = phase === 'home' || phase === 'wait', ended = phase === 'end';
  // na końcu widok oddala się tak, żeby nad panelem zmieściła się cała wieża
  const list = show ? demo : a.boxes, tm = show ? now / 1000 : t, tall = list.reduce((s, b) => s + b.h, 0), far = ended && G.settled, ease = calm || show || low === null ? 1 : .1;
  const ground = show || far ? H - G.sheetH - 14 : H * .88, tight = show && ground < 290;
  low = low === null ? ground : low + (ground - low) * ease;
  const fit = show ? Math.max(60, (ground - (tight ? 96 : 190)) / .52) : far ? Math.max(60, (ground - 150) / (tall + .16)) : U;
  zoom = zoom ? zoom + (Math.min(U, fit) - zoom) * ease : Math.min(U, fit);
  const floor = low, k = zoom, X = W / 2 - k / 2, to = show || far ? 0 : Math.max(0, tall * k - (floor - H * .56));
  cam += (to - cam) * ease;
  $('sleigh').setAttribute('transform', `translate(${W / 2} 0) scale(${k})`);
  $('ground').setAttribute('transform', `translate(0 ${floor + cam})`); $('hills').setAttribute('transform', `translate(0 ${floor + 6 + cam * .5})`);
  [...$('flakes').children].forEach((c, i) => { const [x, y, r] = flakes[i], fall = calm ? 0 : now / 1000 * (9 + r * 5); c.setAttribute('cx', x * W); c.setAttribute('cy', (y * H + fall + cam * .7) % (H + 10)); });

  // wieża
  const key = show ? 'demo' : a.boxes.length + ':' + a.made + ':' + a.hearts;
  if (shownBoxes !== key) { shownBoxes = key; $('stack').innerHTML = list.map(b => `<g>${box(b)}</g>`).join('') + '<path id="star" d="M0-.075 .02-.026 .072-.022 .032.012 .044.062 0 .034-.044.062-.032.012-.072-.022-.02-.026Z" fill="#ffc21a" stroke="#fff" stroke-width=".008" stroke-linejoin="round"/>'; }
  const s = show ? { imb: .1, wind: -99 } : a, kids = $('stack').children; let y = 0;
  list.forEach((b, i) => { const g = kids[i]; g.setAttribute('transform', `translate(${X + (b.x + (calm && show ? 0 : sway(s, i + 1, tm))) * k} ${floor + cam - 9 - y * k}) scale(${k})`); g.lastElementChild.style.display = i === list.length - 1 ? '' : 'none'; y += b.h; });
  const star = $('star'), top = list[list.length - 1]; star.style.display = ended && G.won && top ? '' : 'none';
  if (top) star.setAttribute('transform', `translate(${X + (top.x + sway(s, list.length, tm)) * k} ${floor + cam - 9 - (y + .075) * k}) scale(${k})`);
  debris.forEach((d, i) => { const e = (now - d.at) / 1000, g = $('debris').children[i]; g.style.display = e < 1.6 ? '' : 'none'; g.setAttribute('transform', `translate(${X + (d.x + d.vx * e) * k} ${floor + cam - 9 - (d.y + d.vy * e - 1.9 * e * e) * k}) scale(${k}) rotate(${calm ? 0 : d.spin * e} 0 ${-d.b.h / 2})`); });

  // moja postać na lince i prezent, który wisi albo spada
  const lineY = show ? 78 : 74, cx = X + (show ? .5 + K.SWING * Math.sin(now / 700) * (calm ? 0 : 1) : a.x) * k, away = !show && (a.out || ended || phase === 'count');
  $('wire').setAttribute('d', `M0 ${lineY - 8}Q${cx} ${lineY + 10} ${W} ${lineY - 8}`);
  [...$('lights').children].forEach((c, i) => { const x = i * 34 / W, q = cx / W; c.setAttribute('cy', lineY - 8 + 36 * x * (1 - x) * (1 - Math.abs(x - q) * .3)); });
  const ds = Math.max(.34, U / 900); $('driver').style.display = tight ? 'none' : ''; at($('driver'), cx, lineY + 26 * ds + 22, ds); G.wear($('driver'), G.skin.me.body); G.wear($('wiFoe'), G.skin.opp.body);
  const load = show ? { ...demo[0], w: .22, h: .1, c: 4 } : a.cur || a.drop, hy = lineY + 86 * ds + 34, L = $('load');
  const held = load && !tight && !(ended || (away && phase !== 'count'));
  L.style.display = held ? '' : 'none';
  if (held) {
    const lk = load.w + ':' + load.c; if (L.dataset.k !== lk) { L.dataset.k = lk; L.innerHTML = box(load); }
    const p = !show && a.drop ? Math.min(1, (t - a.drop.t0) / K.FALL) ** 2 : 0, y0 = hy + load.h * k, y1 = floor + cam - 9 - tall * k;
    const late = !show && a.cur && a.hang > K.WAIT - 1.6 && !calm ? Math.sin(now / 28) * 3 : 0;
    L.setAttribute('transform', `translate(${(a.drop && !show ? X + a.drop.x * k : cx) + late} ${y0 + (y1 - y0) * p}) scale(${k})`);
    $('cord').setAttribute('d', p || (a.drop && !show) ? '' : `M${cx} ${hy - 20}V${hy}`);
  } else $('cord').setAttribute('d', '');
  const blow = !show && phase === 'play' && windy(a, t); $('gust').style.display = blow && !calm ? '' : 'none';
  if (blow) $('gust').setAttribute('transform', `translate(${((now / 1000 * 1.5) % 1) * (W + 260) - 180} ${H * .3})`);

  // liczniki: po lewej ja, po prawej wieża rywala w pomniejszeniu
  $('mine').style.display = $('theirs').style.display = show || (ended && G.settled) ? 'none' : '';
  if (!show) {
    const txt = (id, v) => { if ($(id).textContent !== String(v)) $(id).textContent = v; }, o = G.rival();
    const v = G.mode === 'bot' ? { n: z.boxes.length, hearts: z.hearts, boxes: z.boxes.slice().reverse() }
      : o && o.r === me.r && o.s ? { n: o.n, hearts: o.s[0], boxes: Array.from({ length: Math.floor((o.s.length - 4) / 4) }, (_, i) => ({ x: o.s[4 + i * 4], w: o.s[5 + i * 4], h: o.s[6 + i * 4], c: Math.floor(o.s[7 + i * 4]) })) }
      : ends && ended ? null : { n: 0, hearts: K.HEARTS, boxes: [] };
    $('mine').setAttribute('transform', `translate(46 ${H * .5})`); txt('tMe', a.boxes.length);
    const pw = 78, ph = H * .4, px = W - pw - 8, py = H * .47, name = G.foe();
    if (v) {
      const mk = [v.n, v.hearts, a.hearts, name, W, H].join('|');
      if (mk !== mapKey) {
        mapKey = mk; $('hMe').innerHTML = hearts(a.hearts); $('theirs').setAttribute('transform', `translate(${px} ${py})`);
        $('pane').setAttribute('width', pw); $('pane').setAttribute('height', ph);
        $('hOpp').innerHTML = hearts(v.hearts); $('hOpp').setAttribute('transform', `translate(${pw / 2} ${64})`);
        for (const [id, yy, fs] of [['tOpp', 34, 36], ['nOpp', 50, Math.min(15, 118 / name.length)]]) { $(id).setAttribute('x', pw / 2); $(id).setAttribute('y', yy); $(id).setAttribute('font-size', fs); }
        txt('tOpp', v.n); txt('nOpp', name);
        const room = ph - 84, all = v.boxes.filter(b => b.w > 0 && b.w < .6 && b.h > 0 && b.h < .3 && COLORS[b.c]), m = pw * 1.5, fit = []; let sum = 0;
        for (const b of all) { if ((sum + b.h) * m > room) break; sum += b.h; fit.push(b); }
        let yy = ph - 8 - sum * m; $('mini').innerHTML = (fit.length === all.length ? `<rect x="${pw / 2 - .23 * m}" y="${ph - 8}" width="${.46 * m}" height="4" rx="2" fill="#e5243b"/>` : '') + fit.map(b => { const r = `<rect x="${pw / 2 + (clamp(b.x, .02 + b.w / 2 + .15, .83 - b.w / 2) - .5 - b.w / 2) * m}" y="${yy}" width="${b.w * m}" height="${b.h * m - .8}" rx="1.5" fill="${COLORS[b.c]}" stroke="#0b2545" stroke-opacity=".3"/>`; yy += b.h * m; return r; }).join('');
      }
    }
  }
  const since = now - wordAt, small = phase === 'play';
  G.big(phase === 'count' ? G.countdown(now) : ended ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : show ? '' : since < 800 ? word : t < .9 ? 'Stukaj!' : '', W / 2, H * (small ? .36 : .4), phase === 'count', small ? 46 : 0);
}
G.games.wieza.test = { a, z, K, advance, think, tower };
}
