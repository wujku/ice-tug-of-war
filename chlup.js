/* Chlup! Ruletka dla dzieci. Foka losuje kruche kry, a gracze na zmianę wybierają, na którą skoczy ich bohater.
   W pierwszej rundzie krucha jest jedna kra, w każdej następnej o jedną więcej.
   Kto trafi na kruchą, wpada do wody i wypływa w kole ratunkowym. Przegrywa ten, komu zmokną wszyscy bohaterowie.
   me.s = [0, a potem każdy mój ruch: numer kry 0-8 albo 9, czyli oddanie skoku].
   Los meczu (G.seed) i kolejność są wspólne, więc z obu list ruchów każdy telefon sam odtwarza ten sam przebieg. */
{
const { $, at, me } = G;
/* SLABS ile kier (najwyżej 9), THIN ile kruchych w pierwszej rundzie, MORE ile dochodzi co rundę, TEAM ilu bohaterów, PASS ile razy w meczu można oddać skok.
   Czasy w sekundach: DRAW losowanie, HOP skok, WAIT trzeszczenie (najkrócej, ile dokłada los), SAFE i FALL co było dalej, SWAP oddanie. */
const K = { SLABS: 9, THIN: 1, MORE: 1, TEAM: 3, PASS: 1, DRAW: 2, HOP: .5, WAIT: [1.1, 1.2], SAFE: 1, FALL: 2.4, SWAP: 1.1 };
const GIVE = 9, INK = ['#e5243b', '#ffc21a'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = p => p * p * (3 - 2 * p);

/* ---------- Zasady ---------- */
const rnd = (seed, k) => { let s = (seed * 73856093 ^ (k + 1) * 19349663) >>> 0; s = s + 0x6D2B79F5 >>> 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
const thinIn = round => Math.min(K.SLABS - 1, K.THIN + K.MORE * round);
/* Numery kruchych kier w danej rundzie, bez powtórek. */
function thinOf(seed, round) {
  const all = Array.from({ length: K.SLABS }, (_, i) => i);
  return Array.from({ length: thinIn(round) }, (_, j) => all.splice(Math.floor(rnd(seed, 3000 + round * 16 + j) * all.length), 1)[0]);
}
/* Odtwarza mecz z obu list ruchów (0 = ja, 1 = rywal). Zwraca stan końcowy i listę zdarzeń, każde ze stanem tuż przed nim. */
function replay(seed, starts, lists) {
  let turn = starts, round = 0, hops = 0, over = -1, used = Array(K.SLABS).fill(-1), down = [[], []], give = [K.PASS, K.PASS]; const next = [0, 0], log = [];
  const hero = () => { const dry = [0, 1, 2].filter(h => !down[turn].includes(h)); return dry.length ? dry[Math.floor(rnd(seed, 1000 + hops) * dry.length)] : 0; };
  const now = () => ({ turn, round, used: used.slice(), down: down.map(d => d.slice()), give: give.slice(), hero: hero(), over });
  log.push({ kind: 'draw', dur: K.DRAW, was: now() });
  while (over < 0 && next[turn] < lists[turn].length) {
    let m = lists[turn][next[turn]++]; const was = now();
    if (m === GIVE && give[turn]) { give[turn]--; log.push({ kind: 'give', who: turn, dur: K.SWAP, was }); turn ^= 1; continue; }
    m = m % K.SLABS; while (used[m] >= 0) m = (m + 1) % K.SLABS;               // zajęta kra: najbliższa wolna
    const fall = thinOf(seed, round).includes(m), wait = K.WAIT[0] + K.WAIT[1] * rnd(seed, 2000 + hops);
    log.push({ kind: 'hop', who: turn, hero: was.hero, slab: m, fall, wait, dur: K.HOP + wait + (fall ? K.FALL : K.SAFE), was }); hops++;
    if (!fall) { used[m] = turn; turn ^= 1; continue; }
    down[turn].push(was.hero); if (down[turn].length === K.TEAM) { over = turn; break; }
    round++; used = Array(K.SLABS).fill(-1); log.push({ kind: 'draw', dur: K.DRAW, was: now() });   // kto wpadł, zaczyna następną rundę
  }
  return { ...now(), log };
}
/* Komputer nie zna wyniku losowania, tylko liczbę kruchych. Skok oddaje, gdy zostały same kruche, a czasem już przy szansie pół na pół. */
function choose(s) {
  const free = s.used.flatMap((u, i) => u < 0 ? [i] : []), risk = thinIn(s.round) / free.length;
  return s.give[s.turn] && (risk === 1 || risk >= .5 && Math.random() < .35) ? GIVE : free[Math.floor(Math.random() * free.length)];
}

/* ---------- Przebieg ---------- */
const match = (seed, starts) => ({ seed, starts, lists: [[], []], s: replay(seed, starts, [[], []]), shown: 0, cur: null, at: 0, idle: 0, think: 0 });
let M = match(1, 0), demo = null;
function move(m, who, v) { m.lists[who].push(v); m.s = replay(m.seed, m.starts, m.lists); }
/* Pokazuje zdarzenia po kolei. Zwraca prawdę, gdy wszystko już widać i ktoś może wybierać. */
function flow(m, now) {
  if (m.cur && now - m.at >= m.cur.dur * 1000) { m.cur = null; m.shown++; m.idle = now; }
  if (!m.cur && m.shown < m.s.log.length) { m.cur = m.s.log[m.shown]; m.at = now; m.think = 0; }
  return !m.cur;
}
function tell() { me.n = M.lists[0].length; me.s = [0, ...M.lists[0]]; G.push(); }
const mine = () => G.phase === 'play' && !M.cur && M.shown === M.s.log.length && M.s.over < 0 && M.s.turn === 0;
function decide(v) { if (!mine()) return; move(M, 0, v); tell(); }

let press = null;
G.games.chlup = {
  name: 'Chlup!', head: 'Kto wpadnie do wody?', lose: 'Przegrana', exit: true,
  rule: 'Foka ukrywa kruchą krę, a co rundę o jedną więcej. Skaczecie na zmianę. Kto pierwszy zamoczy trójkę bohaterów, przegrywa.',
  hint() {
    const who = G.foe() === 'Rywal' ? 'rywal' : G.foe(), my = M.s.turn === 0;
    if (G.phase === 'count') return my ? 'Zaczynasz' : 'Zaczyna ' + who;
    const free = M.s.used.filter(u => u < 0).length;
    if (M.cur) return M.cur.kind === 'draw' ? 'Foka losuje' : ''; if (M.shown < M.s.log.length || M.s.over >= 0) return '';
    return !my ? 'Wybiera ' + who : free === 1 ? 'Została jedna kra!' : free === thinIn(M.s.round) ? 'Same kruche kry!' : 'Wybierz krę';
  },
  result: () => `Suche postacie ${K.TEAM - M.s.down[0].length} : ${K.TEAM - M.s.down[1].length}. Mecze: `,
  show(on) { $('chlup').style.display = on ? '' : 'none'; if (!on) demo = null; },
  resize() { scene(); },
  begin(starts) { M = match(G.seed, starts ? 0 : 1); press = null; tell(); },
  /* Liczy się tylko stuknięcie zaczęte i skończone, gdy można wybierać, więc nic nie wybierze się z rozpędu. */
  tap(kind, e) {
    if (e.pointerId === undefined) return;
    if (kind === 'down') { press = mine() && performance.now() - M.idle > 150 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; return; }
    if (kind !== 'up' || !press || press.id !== e.pointerId) return;
    const p = press; press = null; if (e.type === 'pointercancel' || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 24) return;
    const b = P.btn; if (M.s.give[0] && p.x > b[0] - 6 && p.x < b[0] + b[2] + 6 && p.y > b[1] - 6 && p.y < b[1] + b[3] + 10) return decide(GIVE);
    let best = -1, d = 1.35; for (let i = 0; i < K.SLABS; i++) { if (M.s.used[i] >= 0) continue; const [x, y] = spot(i, 0), q = Math.hypot((p.x - x) / P.r, (p.y - y + P.r * .25) / (P.r * .95)); if (q < d) { d = q; best = i; } }
    if (best >= 0) decide(best);
  },
  step(now, t, o) {
    const bot = G.mode === 'bot';
    if (!bot && o.s) for (let i = M.lists[1].length + 1; i < o.s.length && i <= 60; i++) move(M, 1, Math.round(clamp(o.s[i], 0, GIVE)));
    if (!flow(M, now) || M.shown < M.s.log.length) return;
    if (M.s.over >= 0) return G.finish(M.s.over === 1);
    if (bot && M.s.turn === 1) { M.think ||= now + 800 + Math.random() * 1100; if (now > M.think) { M.think = 0; move(M, 1, choose(M.s)); } }
    G.bot.n = M.lists[1].length;
  },
  render,
};

/* ---------- Rysowanie ---------- */
let P = null;                                // wymiary: brzegi, środek i promienie kręgu, rozmiar kry i postaci
const SLAB = [[-.95, -.15], [-.55, -.62], [.2, -.7], [.85, -.4], [.98, .15], [.5, .62], [-.3, .7], [-.85, .4]], ZIG = [[-.05, -.25], [.15, .1]];
const HALF = [[SLAB[0], SLAB[1], SLAB[2], ...ZIG, SLAB[6], SLAB[7]], [SLAB[2], SLAB[3], SLAB[4], SLAB[5], SLAB[6], ZIG[1], ZIG[0]]];
const poly = (pts, r, dy = 0) => 'M' + pts.map(([x, y]) => `${(x * r).toFixed(1)} ${(y * r + dy).toFixed(1)}`).join('L') + 'Z';
const spot = (i, turn) => { const a = (i / K.SLABS * 2 + turn * 2 - .5) * Math.PI; return [P.cx + Math.cos(a) * P.rx, P.cy + Math.sin(a) * P.ry]; };
const slot = (who, h) => [P.cx + (h - 1) * P.gap - (who ? 12 : 0), who ? P.top - 16 : P.H - 64];
const SWAP = 'M-9-4H6M2-9 7-4 2 1M9 5H-6M-2 0-7 5-2 10';

function scene() {
  const { W, H } = G, top = clamp(H * .2, 112, 142), low = H - clamp(H * .205, 118, 150), r = Math.min(46, W * .118), cy = (top + low) / 2 + 2;
  P = { W, H, top, low, cx: W / 2, cy, r, rx: Math.min(W / 2 - r - 8, 175), ry: Math.min((low - top) / 2 - r * .8, 165), k: clamp(H / 1180, .45, .58), gap: Math.min(86, W * .2), btn: [14, H - 56, 134, 42] };
  const wave = (y, up) => { let d = `M${-W * 2} ${up ? -H : H * 2}V${y}`; for (let x = -W * 2, i = 0; x < W * 3; x += 65, i++) d += `Q${x + 32} ${y + (i % 2 ? 9 : -5)} ${x + 65} ${y + (i % 2 ? -2 : 3)}`; return d + `V${up ? -H : H * 2}Z`; };
  const rip = [[.14, .3], [.84, .34], [.5, .24], [.1, .62], [.9, .66], [.46, .73]].map(([x, y]) => `<path d="M${W * x - 16} ${H * y}q8-6 16 0t16 0" stroke="#8fd3ee" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>`).join('');
  const hero = (w, h) => `<g id="chH${w}${h}"><ellipse class="s" cy="58" rx="42" ry="9" fill="#0b2545" opacity=".2"/><ellipse class="w" cy="22" rx="62" ry="21" fill="light-dark(#1f7fae,#0c3a5e)" stroke="light-dark(#b9dbe6,#8db6c3)" stroke-width="5"/><path class="r" d="M-46 16A46 15 0 0 1 46 16" fill="none" stroke="#a51226" stroke-width="15"/><g class="c"><use/></g><g class="r"><path d="M-46 16A46 15 0 0 0 46 16" fill="none" stroke="#e5243b" stroke-width="15" stroke-linecap="round"/><path d="M-46 16A46 15 0 0 0 46 16" fill="none" stroke="#fff" stroke-width="15" stroke-dasharray="17 23" stroke-dashoffset="-12"/></g></g>`;
  $('chlup').innerHTML = `<defs><clipPath id="chDip"><rect x="-90" y="-130" width="180" height="150"/></clipPath></defs><rect x="${-W}" y="${-H}" width="${W * 3}" height="${H * 3}" fill="light-dark(#1f7fae,#0c3a5e)"/><g id="chAll">${rip}
<path d="${wave(top + 9, 1)}" fill="light-dark(#8fc9dd,#4f93a8)"/><path d="${wave(top, 1)}" fill="var(--snow)"/><path d="${wave(low, 0)}" fill="light-dark(#8fc9dd,#4f93a8)"/><path d="${wave(low + 8, 0)}" fill="var(--snow)"/>
<use href="#pine" transform="translate(${W * .05} ${top - 14}) scale(.62)"/><use href="#pine" transform="translate(${W * .95} ${low + 46}) scale(.7)"/>
<ellipse id="chShade" rx="${r * .62}" ry="${r * .34}" fill="#0b2545" opacity=".38"/>
${Array.from({ length: K.SLABS }, () => `<g class="slab"><g class="one"><path d="${poly(SLAB, r, r * .2)}" fill="light-dark(#8fc9dd,#4f93a8)"/><path class="t" d="${poly(SLAB, r)}" fill="light-dark(#fff,#dcf0f5)" stroke-linejoin="round"/><path d="M${-r * .6} ${-r * .3}l${r * .35}-${r * .16}M${r * .3} ${r * .42}l${r * .3}-${r * .16}" stroke="light-dark(#d3ecf3,#b3d9e3)" stroke-width="4" stroke-linecap="round"/>
<g class="crack" fill="none" stroke="#1f7fae" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${[[[.15, .1], [-.05, -.25], [.2, -.7]], [[.15, .1], [-.12, .36], [-.3, .7]], [[.15, .1], [.52, .02], [.98, .15]], [[-.05, -.25], [-.45, -.12], [-.95, -.15]], [[-.12, .36], [-.5, .24], [-.85, .4]]].map(l => `<path pathLength="1" stroke-dasharray="1 1" d="${poly(l, r).slice(0, -1)}"/>`).join('')}</g></g>
${HALF.map(h => `<g class="half"><path d="${poly(h, r, r * .2)}" fill="light-dark(#8fc9dd,#4f93a8)"/><path d="${poly(h, r)}" fill="light-dark(#fff,#dcf0f5)"/></g>`).join('')}
<g class="flag"><ellipse cy="2" rx="13" ry="4" fill="light-dark(#d3ecf3,#b3d9e3)"/><path d="M0 2V-34" stroke="#7d4a1e" stroke-width="4" stroke-linecap="round"/><path d="M1-34 24-26 1-17Z"/></g></g>`).join('')}
<g id="chHost"><ellipse cy="20" rx="46" ry="15" fill="#0b2545" opacity=".35"/><g clip-path="url(#chDip)"><g id="chBob"><use href="#chSeal"/><g id="chEyes"><circle cx="-13" cy="-18" r="2.4" fill="#fff"/><circle cx="17" cy="-18" r="2.4" fill="#fff"/></g></g></g><path d="M-44 21Q-30 29-14 24T16 25 44 20" fill="none" stroke="#8fd3ee" stroke-width="4" stroke-linecap="round"/></g>
<g id="chSign" class="tale" transform="translate(${W / 2} ${cy + r * .86})"><rect x="-58" y="-14" width="116" height="28" rx="14" fill="var(--sheet)" stroke="var(--shade)"/><text y="6" font-size="17"></text></g>
${[1, 0].map(w => [0, 1, 2].map(h => hero(w, h)).join('')).join('')}<g id="chSplash">${'<ellipse fill="none" stroke="#fff" stroke-width="4"/>'.repeat(2)}${'<circle fill="#d9f3fb"/>'.repeat(10)}</g></g>
<path id="chTop" d="M0 0H${W}V72Q${W * .92} 88 ${W * .8} 74T${W * .6} 76T${W * .4} 74T${W * .2} 77T0 74Z" fill="var(--ice)" stroke="var(--snow)" stroke-width="6"/>
<g id="chTale" class="tale"><g class="foe"><rect x="12" y="12" height="30" rx="15" fill="var(--sheet)" stroke="var(--shade)"/><text y="33" x="26" font-size="17" style="text-anchor:start"></text><path d="${SWAP}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>
<g class="mine"><rect x="12" y="${H - 104}" width="40" height="28" rx="14" fill="var(--sheet)" stroke="var(--shade)"/><text x="32" y="${H - 84}" font-size="17">Ty</text></g>
<g class="btn" transform="translate(${P.btn[0]} ${P.btn[1]})"><rect y="4" width="${P.btn[2]}" height="${P.btn[3]}" rx="15" fill="#d99400"/><rect width="${P.btn[2]}" height="${P.btn[3]}" rx="15" fill="#ffc21a"/><path transform="translate(20 20.5)" d="${SWAP}" fill="none" stroke="#0b2545" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="80" y="27" font-size="17" style="fill:#0b2545">Oddaj skok</text></g></g>`;
}
/* Drużyny: w środku wybrana postać, a po bokach te, których nikt nie wybrał. Dobiera zawsze ten sam gracz pierwszy, więc oba telefony widzą to samo. */
function teams() {
  const lead = [G.skin.me, G.skin.opp], rest = G.heroes.filter(h => !lead.includes(h)), k = G.penguin ? 0 : 2;
  return lead.map((h, w) => { const i = w ? 2 - k : k; return [rest[i].body, h.body, rest[i + 1].body]; });
}
const arc = (a, b, p, h) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p - Math.sin(p * Math.PI) * h];

/* Zdarzenie skoku w czasie e: gdzie jest bohater, jak mocno pękła kra i co było dalej. */
function leap(c, e) {
  const from = slot(c.who, c.hero), to = spot(c.slab, 0), on = [to[0], to[1] + P.r * .1], T = K.HOP + c.wait, q = e - T, o = { pos: on, crack: 0, broke: 0, wet: 0, seen: 1, up: 0, shake: 0 };
  if (e < K.HOP) { o.pos = arc(from, on, ease(e / K.HOP), P.k * 90); return o; }
  if (q < 0) { const p = (e - K.HOP) / c.wait, n = Math.floor(p * 3), f = p * 3 - n; o.crack = (n + Math.min(1, f * 5)) / 3 * .8; o.shake = f < .3 ? (1 - f / .3) * (1 + n) : 0; return o; }   // trzeszczy trzy razy, za każdym razem mocniej
  if (!c.fall) { o.crack = .8 * (1 - clamp(q / .4, 0, 1)); const p = clamp((q - .35) / .5, 0, 1); o.pos = p ? arc(on, from, ease(p), P.k * 90) : [on[0], on[1] - Math.abs(Math.sin(q / .35 * Math.PI)) * P.k * 22]; o.planted = q > .3; return o; }
  o.crack = 1; o.broke = clamp(q / .45, 0, 1); o.splash = q; o.wet = 1;
  if (q < .45) { o.sink = q / .45; o.wet = 0; } else if (q < .8) o.seen = 0;                     // przez chwilę nikogo nie widać
  else if (q < 1.45) o.rise = clamp((q - .8) / .3, 0, 1); else o.pos = arc(on, from, ease(clamp((q - 1.45) / .7, 0, 1)), P.k * 60);
  return o;
}

function render(now) {
  const { phase, W, H, calm } = G, home = phase === 'home' || phase === 'wait', ended = phase === 'end';
  let m = M;
  if (home) {                                 // pokaz nad panelem: dwie drużyny losują i skaczą same
    demo ||= match(1 + Math.floor(Math.random() * 1e6), 0); m = demo;
    if (!calm && flow(m, now)) { if (m.s.over >= 0) { if (now - m.idle > 1500) demo = m = match(m.seed + 1, 0); } else if (now - m.idle > 700) move(m, m.s.turn, choose(m.s)); }
  }
  const c = ended || phase === 'count' ? null : m.cur, e = c ? (now - m.at) / 1000 : 0, s = c ? c.was : !ended && m.shown < m.s.log.length ? m.s.log[m.shown].was : m.s;
  const jump = c && c.kind === 'hop' ? leap(c, e) : null, draw = c && c.kind === 'draw' ? clamp(e / K.DRAW, 0, 1) : -1;

  // kadr: pokaz mieści się między tytułem a panelem, a po meczu widać całą planszę nad panelem
  const low = H - G.sheetH, seen = home ? [74, low + 14] : ended && G.settled ? [0, low] : null, all = $('chAll');
  if (seen) { const from = home ? P.cy - P.ry - P.r * .95 : 0, to = home ? P.cy + P.ry + P.r * .8 : H - 36, k = clamp((seen[1] - seen[0]) / (to - from), .3, 1); all.setAttribute('transform', `translate(${P.cx * (1 - k)} ${(seen[0] + seen[1]) / 2 - (from + to) / 2 * k}) scale(${k})`); }
  else all.removeAttribute('transform');
  $('chTop').style.display = home ? '' : 'none'; $('chTale').style.display = home || ended && G.settled ? 'none' : '';

  // kry: przy losowaniu krążą i zwalniają, potem są nie do odróżnienia
  const thin = thinOf(m.seed, s.round), show = jump && c.fall ? clamp((jump.splash - .7) / .5, 0, 1) : s.over >= 0 ? 1 : 0;   // po wpadnięciu widać też pozostałe kruche kry
  const spin = draw >= 0 && !calm ? (1 - (1 - draw) ** 2.4) * 2 : 0, pick = !home && !ended && mine(), slabs = $('chAll').querySelectorAll('.slab');
  slabs.forEach((g, i) => {
    const [x, y] = spot(i, spin), mineHop = jump && c.slab === i, bob = calm ? 0 : Math.sin(now / 600 + i * 1.3) * 2.5, shake = mineHop && jump.shake && !calm ? Math.sin(now / 14) * 2.2 * jump.shake : 0, born = draw >= 0 ? clamp(draw * 6 - i * .3, 0, 1) : 1;
    g.setAttribute('transform', `translate(${x + shake} ${y + bob}) scale(${.6 + .4 * born})`); g.setAttribute('opacity', born);
    const broke = mineHop && jump.broke > 0, [one, h1, h2, flag] = g.children, top = one.querySelector('.t'); one.style.display = broke ? 'none' : '';
    [h1, h2].forEach((h, n) => { h.style.display = broke ? '' : 'none'; if (broke) { const d = n ? 1 : -1, f = Math.max(0, jump.splash - 1) / 1.2; h.setAttribute('transform', `translate(${d * P.r * .34 * jump.broke} ${P.r * .16 * jump.broke}) rotate(${d * 16 * jump.broke})`); h.setAttribute('opacity', 1 - clamp(f, 0, 1)); } });
    const free = s.used[i] < 0, glow = pick && free; top.setAttribute('stroke', glow ? '#ffc21a' : 'none'); top.setAttribute('stroke-width', glow ? 5 + (calm ? 0 : Math.sin(now / 220) * 1.6) : 0);
    const cr = mineHop ? jump.crack : free && thin.includes(i) ? show : 0; top.setAttribute('fill-opacity', mineHop ? 1 : 1 - cr * .45); one.querySelector('.crack').style.display = cr > 0 ? '' : 'none'; if (cr > 0) [...one.querySelector('.crack').children].forEach((p, n) => p.setAttribute('stroke-dashoffset', 1 - clamp(cr * 1.7 - n * .17, 0, 1)));
    const owner = free ? mineHop && jump.planted ? c.who : -1 : s.used[i]; flag.style.display = owner >= 0 && draw < 0 ? '' : 'none'; if (owner >= 0) flag.lastElementChild.setAttribute('fill', INK[owner]);
  });

  // foka: przy losowaniu nurkuje i krąży pod krami, potem obserwuje skaczącego
  const dive = draw < 0 ? 0 : clamp(Math.min(draw * 7, (1 - draw) * 7), 0, 1), look = jump ? jump.pos : null, a = draw * 19;
  $('chHost').setAttribute('transform', `translate(${P.cx} ${P.cy - P.r * .3}) scale(${P.r / 50})`); $('chBob').setAttribute('transform', `translate(0 ${dive * 90 + (calm ? 0 : Math.sin(now / 500) * 2.5) - (jump && c.fall && jump.splash > .1 && !calm ? Math.abs(Math.sin(now / 110)) * 9 : 0)})`);
  if (look) { const dx = look[0] - P.cx, dy = look[1] - P.cy, d = Math.hypot(dx, dy) || 1; $('chEyes').setAttribute('transform', `translate(${dx / d * 3 - 1} ${dy / d * 3 + 2})`); } else $('chEyes').setAttribute('transform', '');
  $('chShade').style.display = dive > .3 && !calm ? '' : 'none'; $('chShade').setAttribute('transform', `translate(${P.cx + Math.cos(a) * P.rx} ${P.cy + Math.sin(a) * P.ry + 8}) rotate(${Math.cos(a) * 20})`);

  const sign = $('chSign'), left = `Kruche: ${thin.length} z ${s.used.filter(u => u < 0).length}`; sign.style.display = ended ? 'none' : ''; if (sign.lastElementChild.textContent !== left) sign.lastElementChild.textContent = left;

  // bohaterowie: suchy stoi na brzegu, mokry pływa w przeręblu w kole ratunkowym
  const squad = teams();
  for (const w of [0, 1]) for (const h of [0, 1, 2]) {
    const g = $('chH' + w + h), act = jump && c.who === w && c.hero === h, wet = s.down[w].includes(h) || act && jump.wet, next = !home && !ended && !c && s.turn === w && s.hero === h && m.shown === m.s.log.length, glad = ended && !wet && (w === 0) === G.won;
    let [x, y] = act ? jump.pos : slot(w, h), k = P.k, up = calm ? 0 : next ? Math.abs(Math.sin(now / 190)) * 9 : glad ? Math.abs(Math.sin(now / 150 + h)) * 17 : 0;
    const float = wet && !calm ? Math.sin(now / 420 + h * 2 + w) * 2.5 : 0, sink = act && jump.sink || 0, rise = act && jump.rise !== undefined ? jump.rise : 1; if (act && jump.wet && jump.rise !== undefined) y += 8;
    g.style.display = act && !jump.seen ? 'none' : ''; g.setAttribute('opacity', sink ? 1 - sink ** 2 : Math.min(1, rise * 2));
    g.setAttribute('transform', `translate(${x} ${y - 58 * k - up + (wet ? 14 * k : 0) + float + sink * 34 * P.k * 1.6}) scale(${k * (1 - sink * .45) * (.5 + rise * .5)})`);
    const parts = g.children, u = g.querySelector('use'); G.wear(u, squad[w][h]);
    parts[0].style.display = wet || sink ? 'none' : ''; parts[1].style.display = wet && !(act && jump.pos !== null && jump.splash < 2.1) ? '' : 'none'; for (const r of g.querySelectorAll('.r')) r.style.display = wet ? '' : 'none';
    wet ? parts[3].setAttribute('clip-path', 'url(#chDip)') : parts[3].removeAttribute('clip-path');
  }
  const sp = $('chSplash'), q = jump && jump.splash !== undefined ? jump.splash : 9; sp.style.display = q < 1 ? '' : 'none';
  if (q < 1) { const [x, y] = spot(c.slab, 0); sp.setAttribute('transform', `translate(${x} ${y})`); [...sp.children].forEach((d, n) => { if (n < 2) { const f = clamp(q * 1.3 - n * .2, 0, 1); d.setAttribute('rx', P.r * (.3 + f * .9)); d.setAttribute('ry', P.r * (.2 + f * .55)); d.setAttribute('opacity', 1 - f); return; } const v = (n - 6.5) / 4.5, f = clamp(q / .75, 0, 1); d.setAttribute('cx', v * P.r * 1.3 * f); d.setAttribute('cy', -Math.sin(f * Math.PI) * P.r * (1.75 - Math.abs(v) * .8) + f * 6); d.setAttribute('r', (n % 3 + 3.4) * (1 - f * .5)); d.setAttribute('opacity', f < 1 ? 1 : 0); }); }

  // podpisy i przycisk oddania skoku
  if (!home) {
    const T = $('chTale'), foe = T.querySelector('.foe'), n = foe.querySelector('text'), name = G.foe(), can = s.give[1] > 0; if (n.textContent !== name) { n.textContent = name; n.w = 0; } if (!n.w) n.w = n.getComputedTextLength();
    foe.firstElementChild.setAttribute('width', n.w + (can ? 58 : 28)); foe.lastElementChild.style.display = can ? '' : 'none'; foe.lastElementChild.setAttribute('transform', `translate(${n.w + 48} 26.5)`); foe.firstElementChild.setAttribute('stroke-width', s.turn === 1 && !ended ? 4 : 1); foe.firstElementChild.setAttribute('stroke', s.turn === 1 && !ended ? '#ffc21a' : 'var(--shade)');
    const my = T.querySelector('.mine rect'); my.setAttribute('stroke-width', s.turn === 0 && !ended ? 4 : 1); my.setAttribute('stroke', s.turn === 0 && !ended ? '#ffc21a' : 'var(--shade)');
    const btn = T.querySelector('.btn'); btn.style.display = s.give[0] && !ended ? '' : 'none'; btn.setAttribute('opacity', pick ? 1 : .35);
  }
  const r = jump ? e - K.HOP - c.wait : -1, word = !c ? '' : c.kind === 'draw' ? e < 1.5 ? thin.length + (thin.length === 1 ? ' krucha kra' : thin.length < 5 ? ' kruche kry' : ' kruchych kier') : '' : c.kind === 'give' ? c.who ? 'Teraz Ty!' : 'Oddane!' : r >= 0 && r < .95 ? c.fall ? 'Chlup!' : 'Uff!' : '';
  G.big(home ? '' : phase === 'count' ? G.countdown(now) : ended ? G.settled ? '' : G.won ? 'Wygrana!' : 'Przegrana' : word, W / 2, phase === 'count' ? P.cy : P.cy - 14, phase === 'count', ended ? 0 : Math.min(54, W * 1.5 / Math.max(6, word.length)));
}
G.games.chlup.test = { K, GIVE, replay, thinOf, thinIn, choose, match, move, decide, mine, spot, get M() { return M; }, get P() { return P; } };
}
