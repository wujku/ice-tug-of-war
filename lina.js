/* Przeciąganie liny. Odległości są ułamkami wysokości planszy. Zwierzak stoi START od środka,
   każde stuknięcie przewagi przesuwa linę o PULL, a przerębel rośnie z R0 do R1 w GROW sekund.
   me.n to liczba moich stuknięć w rundzie. */
{
const { $, at, me } = G;
const START = .25, PULL = .0072, R0 = .1, R1 = .2, GROW = 25;
const radius = t => R0 + (R1 - R0) * Math.min(1, Math.max(0, t) / GROW);
const limit = t => (START - radius(t)) / PULL;
let botNext = 0, ahead = 0, shown = 0, kick = 0, oppKick = 0, lastN = 0, top = 0, low = 0, rad = R0, size = .26, first = true;
const gap = () => { const o = G.rival(); return me.n - (o && o.r === me.r ? o.n : 0); };

/* przerębel i krople */
const jag = [1, .9, 1.05, .93, 1.02, .88, 1, .95, 1.06, .9, 1.01, .94, 1.04, .89, 1, .92];
const ring = (k, dy = 0) => 'M' + jag.map((j, i) => { const a = i / jag.length * Math.PI * 2; return (Math.cos(a) * j * k).toFixed(3) + ' ' + (Math.sin(a) * j * k + dy).toFixed(3); }).join('L') + 'Z';
$('hole').innerHTML = `<path d="${ring(1.13)}" fill="var(--rim)"/><path d="${ring(1)}" fill="var(--shade)"/><path d="${ring(.97, .07)}" fill="var(--water)"/>
<path d="M-.5.2Q-.35.12-.2.2T.1.2M.15.5Q.27.43.4.5T.6.5M-.45-.35Q-.33-.42-.2-.35T0-.35" fill="none" stroke="#2f6d9c" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M1.05.1 1.35.02 1.5.16M-1.1-.2-1.33-.3-1.48-.18M.7-.86.86-1.12M-.72.86-.84 1.16-.7 1.3" fill="none" stroke="var(--rim)" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
$('splash').innerHTML = '<circle fill="#e6fbff"/>'.repeat(12);
const drops = [...$('splash').children], lines = $('rope').querySelectorAll('line');

G.games.lina = {
  name: 'Przeciąganie liny', head: 'Zepchnij rywala do wody', rule: 'Stukaj w ekran szybciej niż rywal.', lose: 'Wpadasz do wody!', hud: true,
  hint: () => 'Stukaj w ekran!',
  show(on) { $('lina').style.display = on ? '' : 'none'; },
  begin() { ahead = 0; botNext = .3; },
  tap(kind) { if (kind === 'down' && G.phase === 'play') { me.n++; kick = 1; G.push(); } },

  step(now, t, o) {
    if (G.mode === 'bot') while (t > botNext) { G.bot.n++; botNext += (.7 + Math.random() * .6) / Math.min(9, 5 + G.score.me * .5); }
    const lead = gap();
    if (-lead >= limit(t)) return G.finish(false);
    if (lead < limit(t)) ahead = 0;
    else if (G.mode === 'bot') G.finish(true);
    else { ahead ||= now; if (now - ahead > 1500) G.finish(true); }   // rywal zniknął w tle i nie odpowiada
  },

  render(now, t) {
    const { phase, W, H, calm, won, endAt } = G, inGame = phase === 'count' || phase === 'play', ended = phase === 'end';
    const ease = first || calm ? 1 : .16;
    top += ((phase === 'home' || phase === 'wait' ? 70 : ended ? 20 : 0) - top) * ease;
    size += ((inGame || !G.settled ? .185 : .26) - size) * ease;
    low += ((inGame ? 0 : G.sheetH) - low) * ease; first = false;
    const S = H - top - low, cx = W / 2, cy = top + S / 2, k = Math.max(.01, Math.min(S * size / 122, W * .34 / 100));

    const target = inGame || ended ? gap() : calm ? 0 : Math.sin(now / 700) * 2.2;
    shown += (target - shown) * (calm ? 1 : .28);
    const rTo = phase === 'play' ? radius(t) : ended ? rad : R0; rad += (rTo - rad) * .2;
    const pull = shown * PULL, fell = ended ? Math.min(1, (now - endAt) / 420) : 0;
    const o = inGame ? G.rival() : null, on = o && o.r === me.r ? o.n : 0;
    if (on > lastN) oppKick = 1; lastN = on; kick *= .8; oppKick *= .8;

    const far = ended ? .33 : .41;
    let dm = Math.min(far, START + pull), dq = Math.min(far, START - pull);
    if (ended) won ? dq *= 1 - fell : dm *= 1 - fell;
    const bob = ended && !calm ? Math.sin(now / 260) * 4 : 0;
    const ym = cy + dm * S + (ended && !won ? bob : 0), yo = cy - dq * S + (ended && won ? bob : 0);
    $('hole').setAttribute('transform', `translate(${cx} ${cy}) scale(${Math.min(rad * S * 1.55, W * .4)} ${rad * S})`);

    $('me').lastElementChild.setAttribute('href', G.penguin ? '#penguin' : '#walrus');
    $('opp').lastElementChild.setAttribute('href', G.penguin ? '#walrus' : '#penguin');
    const jump = ended && !calm ? Math.abs(Math.sin(now / 170)) * 14 : 0, wob = calm ? 0 : 1;
    const a = kick * wob, b = oppKick * wob;
    at($('me'), cx, ym - (ended && won ? jump : 0) + a * 6, k, a * (me.n % 2 ? 7 : -7), 1 + a * .06, 1 - a * .08);
    at($('opp'), cx, yo - (ended && !won ? jump : 0) - b * 6, k, b * (on % 2 ? 7 : -7), 1 + b * .06, 1 - b * .08);
    for (const [g, wet] of [[$('me'), ended && !won && fell === 1], [$('opp'), ended && won && fell === 1]]) {
      g.lastElementChild.setAttribute('clip-path', wet ? 'url(#dip)' : 'none'); g.firstElementChild.style.display = wet ? 'none' : '';
    }
    // lina: u rywala trzymana przy brzuchu, u gracza nad głową
    $('rope').style.display = ended && fell === 1 ? 'none' : '';
    const y1 = yo + 26 * k, y2 = ym - 56 * k;
    lines.forEach(l => { l.setAttribute('x1', cx); l.setAttribute('x2', cx); l.setAttribute('y1', y1); l.setAttribute('y2', Math.max(y1 + 1, y2)); });
    lines[2].setAttribute('stroke-dashoffset', -y1);
    at($('flag'), cx, cy + pull * S, Math.max(.7, k), 0);

    const s = ended ? (now - endAt - 330) / 800 : -1;
    $('splash').style.display = s > 0 && s < 1 && !calm ? '' : 'none';
    if (s > 0 && s < 1) drops.forEach((c, i) => { const x = (i - 5.5) / 5.5; c.setAttribute('cx', cx + x * 92 * s * k * 1.4); c.setAttribute('cy', cy - (150 - Math.abs(x) * 70) * k * 4 * s * (1 - s) + 24 * s); c.setAttribute('r', (4 + i % 3 * 3) * (1 - s * .6) * k); });

    const word = phase === 'count' ? G.countdown(now) : phase === 'play' && t < .8 ? 'Ciągnij!' : ended && !G.settled && fell === 1 ? won ? 'Wygrana!' : 'Plusk!' : '';
    G.big(word, cx, ended ? H * (won ? .2 : .78) : cy, phase === 'count');
  },
};
}
