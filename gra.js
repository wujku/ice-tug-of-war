/* Część wspólna wszystkich gier: menu, parowanie dwóch telefonów, rundy, rewanż i teksty.
   Gra dopisuje się do G.games i dostarcza: name, head, rule, lose, begin, step, render
   oraz opcjonalnie tap, hint, result, hud, exit, botBegin.
   Telefony widzą nawzajem tylko swój stan (me): każdy ogłasza wyłącznie to, co dotyczy jego
   samego, a porażkę ogłasza ten, kto przegrał, więc obaj nigdy nie wygrają naraz. */
{
const $ = id => document.getElementById(id);
/* Postacie do wyboru: body to cała figurka (ok. -60..60), face to okrągła buzia o promieniu 60. */
const HEROES = [['penguin', 'Pingwin', '#penguin', '#padPenguin'], ['snow', 'Bałwan', '#chSnow', '#padSnow'], ['deer', 'Renifer', '#chDeer', '#padDeer'],
  ['walrus', 'Mors', '#walrus', '#padWalrus'], ['santa', 'Mikołaj', '#chSanta', '#padSanta'], ['elf', 'Elf', '#chElf', '#padElf']].map(([id, name, body, face]) => ({ id, name, body, face }));
const heroOf = id => HEROES.find(h => h.id === id);
const G = window.G = {
  heroes: HEROES, skin: { me: HEROES[0], opp: HEROES[3] },   // skin: kim gram ja, a kim rywal
  games: {}, game: null, $, calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
  phase: 'menu',                            // menu | home | wait | count | play | end
  mode: 'net',                              // net | bot
  t0: 0, endAt: 0, won: false, settled: true, penguin: true, W: 0, H: 0, sheetH: 0,
  score: { me: 0, opp: 0 },
  seed: 1,                                  // los tego meczu, taki sam na obu telefonach
  me: { name: '', c: '', on: false, g: null, vs: null, r: 0, n: 0, lost: 0, won: 0, p: null, s: null },
  bot: { r: 0, n: 0 },
};
const me = G.me;
let room = null, net = 'łączę';             // łączę | ok | brak
let note = '', gone = 0, last = null, lastGame = null, seen = 0;
let touched = 0, safe = 0, layout = '';     // ochrona przed stuknięciami z rozpędu

/* ---------- Sieć: tylko obecność w pokoju ---------- */
const int = v => Number.isFinite(v) ? Math.max(0, Math.min(1e6, Math.floor(v))) : 0;
const num = (v, a, b) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0;
// nick: bez znaków sterujących i niewidocznych, najwyżej 12 znaków; na ekran trafia tylko przez textContent
const tidy = v => typeof v !== 'string' ? '' : [...v.slice(0, 200).replace(/\p{C}/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, 12).join('').trim();
const read = p => {
  const q = p.presence || {}, d = q.p;
  return { peer: p.peer, name: tidy(q.name), c: heroOf(q.c)?.id || '', on: q.on === true, g: typeof q.g === 'string' ? q.g : 'lina', vs: typeof q.vs === 'string' ? q.vs : null,
    r: int(q.r), n: int(q.n), lost: int(q.lost), won: int(q.won), v: int(q.v),
    p: d && typeof d === 'object' ? { k: int(d.k), x: num(d.x, 0, 1), vx: num(d.vx, -9, 9), vy: num(d.vy, -9, 9) } : null,
    s: Array.isArray(q.s) && q.s.length <= 160 ? q.s.map(v => num(v, -9, 9999)) : null };
};
G.push = () => { if (G.mode === 'net' && room) room.presence({ ...me }).catch(() => {}); };
const everyone = () => room ? room.peers() : [];
const self = () => everyone().find(p => p.sameTab)?.peer || null;
const others = () => everyone().filter(p => !p.sameTab && p.kind === 'viewer').map(read);
G.rival = () => {
  if (G.mode === 'bot') return { ...G.bot, on: true, g: me.g, lost: 0, won: 0, p: null };
  const p = everyone().find(p => p.peer === me.vs);
  return p ? read(p) : null;
};

let foeName = '', foeHero = '';             // ostatni znany nick i postać rywala, także gdy połączenie na chwilę zniknie
const foe = () => {
  const o = others(), p = o.find(p => p.peer === (me.vs || last)) || o[0];
  if (p) { foeName = p.name; foeHero = p.c; }
  return foeName;
};
G.foe = () => G.mode === 'bot' ? 'Komputer' : foe() || 'Rywal';

function pair() {                           // szukanie rywala, dopóki oboje nie wskażą siebie
  const id = self(); if (!id) return;
  const free = others().filter(p => p.on && p.g === me.g && (!p.vs || p.vs === id)).sort((a, b) => a.peer < b.peer ? -1 : 1);
  const o = free.find(p => p.peer === me.vs) || free[0];
  if ((o?.peer || null) !== me.vs) { me.vs = o?.peer || null; G.push(); }
  if (!o || o.vs !== id) return;
  if (o.r > me.r) { me.r = o.r; me.n = 0; me.p = me.s = null; G.push(); }
  if (o.r === me.r) begin();
}

/* ---------- Nowa wersja ----------
   Numerem wersji jest ?v= przy skryptach w index.html. Po powrocie do gry i w menu pytam serwer o aktualny numer.
   Gdy jest wyższy, strona sama się przeładowuje: w menu, a po dłuższej przerwie także na innych ekranach, ale nigdy w trakcie meczu. */
const VERSION = me.v = int(Number(/[?&]v=(\d+)/.exec(document.currentScript?.src || '')?.[1])), TRY = 'gry-na-dwa-telefony.wersja';
let newest = VERSION, asked = 0, hid = 0, leaving = false;
const calmNow = back => G.phase === 'menu' ? $('nick').hidden : !!back && G.phase !== 'count' && G.phase !== 'play';
async function look(back) {
  if (!VERSION || Date.now() - asked < (back ? 3000 : 20000)) return;
  asked = Date.now();
  try {                                     // cache: reload omija pamięć przeglądarki i od razu wpisuje do niej świeżą stronę
    const r = await fetch(location.pathname + location.search, { cache: 'reload', signal: AbortSignal.timeout?.(8000) }), v = r.ok && /gra\.js\?v=(\d+)/.exec(await r.text());
    if (v) newest = Math.max(newest, int(Number(v[1])));
  } catch { /* bez sieci zostaje ta wersja */ }
  update(back);
}
function update(back) {
  if (newest <= VERSION || leaving || !calmNow(back)) return;
  try { const [v, at] = JSON.parse(sessionStorage.getItem(TRY)) || []; if (v === newest && Date.now() - at < 3e5) return; } catch { return; }   // jedna próba na 5 minut, żeby nie wpaść w pętlę
  leaving = true; draw();
  setTimeout(() => {
    if (!calmNow(back)) { leaving = false; return draw(); }   // ktoś zdążył wejść do gry, więc odświeżę po powrocie do menu
    try { sessionStorage.setItem(TRY, JSON.stringify([newest, Date.now()])); location.reload(); } catch { leaving = false; }
  }, 900);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hid = Date.now(); else look(hid > 0 && Date.now() - hid > 30000); });
addEventListener('pageshow', e => { if (e.persisted) look(true); });

/* ---------- Przebieg rundy ---------- */
// los z obu identyfikatorów (nowe po każdym otwarciu strony) i numeru rundy: oba telefony liczą to samo
const lot = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); return 1 + ((h ^ h >>> 13) >>> 0) % 1e6; };
function begin() {
  if (lastGame !== me.g || (G.mode === 'net' && me.vs !== last)) G.score = { me: 0, opp: 0 };
  lastGame = me.g; if (G.mode === 'net') last = me.vs;
  G.phase = 'count'; me.n = 0; me.p = me.s = null; G.t0 = performance.now() + 3000; gone = 0; note = '';
  G.seed = G.mode === 'bot' ? 1 + Math.floor(Math.random() * 1e6) : lot([self(), me.vs].sort().join() + me.r);
  skins(); G.game.begin(G.mode === 'bot' ? me.r % 2 === 1 : (self() < me.vs) === (me.r % 2 === 1));   // kto zaczyna: na zmianę
  G.push(); draw();
}
G.finish = win => {
  G.phase = 'end'; G.settled = false; G.won = win; G.endAt = performance.now();
  me[win ? 'won' : 'lost'] = me.r; G.score[win ? 'me' : 'opp']++;
  G.push(); draw();
};
// licznik odwiedzin zapisuje rozpoczęty mecz: nazwę gry i to, czy we dwoje, czy z komputerem; z dwóch telefonów zgłasza go tylko jeden
function tally() {
  if (!G.penguin) return;
  const bot = G.mode === 'bot';
  try { window.goatcounter?.count?.({ path: (bot ? 'komputer-' : 'dwoje-') + me.g, title: (bot ? 'Z komputerem: ' : 'We dwoje: ') + G.game.name, referrer: '', event: true, no_session: true }); } catch { /* bez licznika gra się tak samo */ }
}
function abandon(text) { note = text; me.vs = null; me.r++; me.n = 0; me.p = me.s = null; G.phase = 'wait'; G.push(); draw(); }

function step(now) {
  if (G.phase === 'menu' || G.phase === 'home') return;
  if (G.mode === 'net') {
    if (G.phase === 'wait') return pair();
    const o = G.rival();
    if (!o || !o.on || o.g !== me.g) {
      gone ||= now;
      if (G.phase !== 'end' && now - gone > (o ? 300 : 4000)) abandon(G.foe() + ' już nie gra. ');
      return;
    }
    gone = 0;
    if (G.phase === 'end') return;
    if (o.lost === me.r) return G.finish(true);
    if (o.won === me.r) return G.finish(false);
    if (o.vs !== self() || o.r > me.r) { G.phase = 'wait'; return draw(); }
  }
  if (G.phase === 'count' && now >= G.t0) { G.phase = 'play'; tally(); draw(); }
  if (G.phase === 'play') { const o = G.rival(); G.game.step(now, (now - G.t0) / 1000, o.r === me.r ? o : { ...o, n: 0, p: null, s: null }); }
}

/* ---------- Przyciski ----------
   Po rundzie gracze dotykają ekranu jeszcze z rozpędu. Arkusz z przyciskami pojawia się dopiero,
   gdy przez pół sekundy nikt nie dotknie ekranu, a po zmianie układu przycisków
   przez chwilę działa tylko Gram / Rewanż. */
for (const e of ['pointerdown', 'pointermove']) document.addEventListener(e, () => { touched = performance.now(); }, true);
$('sheet').addEventListener('click', e => { if (performance.now() < safe && e.target.id !== 'go') { e.stopPropagation(); e.preventDefault(); } }, true);
function settle(now) { if (G.phase === 'end' && !G.settled && now - G.endAt > 1400 && now - touched > 500) { G.settled = true; draw(); } }

function pick(id) { G.game = G.games[id]; me.g = id; G.phase = 'home'; }
function leave() { me.on = false; me.vs = null; me.p = me.s = null; note = ''; if (G.mode === 'bot') lastGame = null; G.mode = 'net'; G.push(); }
function ready() {
  if (G.mode === 'bot') { G.mode = 'net'; lastGame = null; }
  me.on = true; me.r++; me.n = 0; me.p = me.s = null; note = ''; G.phase = 'wait'; G.push(); draw();
}
function practice() {
  if (G.mode !== 'bot') { lastGame = null; last = null; }
  G.mode = 'bot'; me.r++; G.bot.r = me.r; G.bot.n = 0; begin();
}
function menu() { leave(); G.phase = 'menu'; me.g = null; G.push(); draw(); look(); }
$('go').onclick = () => G.phase === 'end' && G.mode === 'bot' ? practice() : ready();
$('bot').onclick = () => { leave(); practice(); };
$('quit').onclick = () => { if (G.phase === 'end') return menu(); leave(); G.phase = 'home'; draw(); };
$('back').onclick = menu;
$('join').onclick = () => { const c = caller(); if (!c) return; leave(); pick(c.g); ready(); };
let sureNew = -1e9, freshAt = -1e9;            // nowy link rozłącza rywala, więc przy nim też dwa stuknięcia
$('fresh').onclick = () => {
  const now = performance.now();
  if (others().length && now - sureNew > 2500) sureNew = now;
  else { sureNew = -1e9; freshAt = now; last = null; foeName = foeHero = ''; room.renew(); }
  draw();
};
let sure = -1e9;                           // wyjście w trakcie meczu wymaga dwóch stuknięć
$('exit').onclick = () => { if (performance.now() - sure < 2500) { sure = -1e9; menu(); } else { sure = performance.now(); draw(); } };

/* nick i postać zapisane w tej przeglądarce */
const KEY = 'gry-na-dwa-telefony.nick', KEY2 = 'gry-na-dwa-telefony.postac';
try { me.name = tidy(localStorage.getItem(KEY)); me.c = heroOf(localStorage.getItem(KEY2))?.id || ''; } catch { /* bez pamięci wybór działa do zamknięcia strony */ }
$('cast').insertAdjacentHTML('beforeend', HEROES.map(h => `<label><input type="radio" name="hero" value="${h.id}"><svg viewBox="-68 -76 136 140" aria-hidden="true"><use href="${h.body}"/></svg>${h.name}<i hidden></i></label>`).join(''));
const casting = () => {                      // podpis przy postaci, którą gra już druga osoba
  const o = others()[0];
  for (const r of document.querySelectorAll('#cast input')) { const i = r.parentNode.lastElementChild, on = !!o && G.skin.opp.id === r.value, s = o?.name || 'Rywal'; i.hidden = !on; if (on && i.textContent !== s) i.textContent = s; }
};
const closeNick = () => { $('name').blur(); $('nick').hidden = true; scrollTo(0, 0); draw(); };
$('rename').onclick = () => {                // fokus na postaci, a nie na nicku, żeby klawiatura nic nie zasłoniła
  skins(); casting(); $('nick').hidden = false; $('nick').scrollTop = 0; $('name').value = me.name;
  const r = document.querySelector(`#cast input[value="${G.skin.me.id}"]`); r.checked = true; r.focus({ preventScroll: true });
};
$('nickNo').onclick = closeNick;
$('nick').onclick = e => { if (e.target === $('nick')) closeNick(); };
$('nick').onsubmit = e => {
  e.preventDefault(); me.name = tidy($('name').value); me.c = heroOf(new FormData($('nick')).get('hero'))?.id || me.c; skins();
  try { me.name ? localStorage.setItem(KEY, me.name) : localStorage.removeItem(KEY); if (me.c) localStorage.setItem(KEY2, me.c); } catch { /* jak wyżej */ }
  G.push(); closeNick();
};

const stage = $('stage');
stage.addEventListener('pointerdown', e => { e.preventDefault(); G.game?.tap?.('down', e); });
for (const [ev, k] of [['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'up']]) addEventListener(ev, e => G.game?.tap?.(k, e));
stage.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
addEventListener('gesturestart', e => e.preventDefault());
addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && G.phase === 'play') { e.preventDefault(); G.game.tap?.('down', e); } });

/* ---------- Teksty ---------- */
const put = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; };
const show = (id, on) => { $(id).hidden = !on; };
// ktoś czeka w innej grze albo czeka, gdy ja ćwiczę z komputerem
const caller = () => others().find(p => p.on && G.games[p.g] && (p.g !== me.g || (G.phase === 'end' && G.mode === 'bot')));

function draw() {
  const { phase, game, mode, score } = G, playing = phase === 'count' || phase === 'play', inGame = playing || (phase === 'end' && !G.settled);
  const o = others(), now = performance.now(), call = caller(), foe = G.foe(), who = foe === 'Rywal' ? 'rywal' : foe, nick = o[0]?.name;
  if (o.length) seen = now;
  const relink = last && !o.length && net !== 'brak' && now - seen < 15000;   // rywal był przed chwilą, room.js łączy ponownie
  document.body.classList.toggle('menu', phase === 'menu');
  show('sheet', !inGame); show('title', !inGame && phase !== 'end'); show('menu', phase === 'menu'); show('back', phase === 'home');
  put('title', phase === 'menu' ? 'Zimowe Gry' : game.name);
  const hud = inGame && game.hud, hint = playing && game.hint?.() || '';
  show('sOpp', hud); show('sMe', hud); show('hint', !!hint); put('hint', hint);
  show('exit', playing && !!game.exit); put('exit', now - sure < 2500 ? 'Na pewno?' : 'Wyjdź');
  $('sOpp').firstChild.textContent = foe; $('sOpp').lastChild.textContent = score.opp; $('sMe').firstChild.textContent = score.me;
  if (inGame) return;
  document.querySelector('claude-share').style.display = phase === 'end' || o.length || relink ? 'none' : '';
  show('go', (phase === 'home' && net !== 'brak') || phase === 'end'); show('bot', phase === 'home'); show('quit', phase === 'wait' || phase === 'end');
  show('join', !!call && phase !== 'menu'); if (call) put('join', call.g === me.g ? 'Graj we dwoje' : 'Dołącz: ' + G.games[call.g].name);
  for (const id in G.games) {
    const i = document.querySelector('#card-' + id + ' i'), p = o.find(p => p.on && p.g === id);
    i.hidden = !p; if (p) { const s = (p.name || 'Rywal') + ' czeka'; if (i.textContent !== s) i.textContent = s; }
  }
  show('room', !!room?.code && net !== 'brak' && (phase === 'menu' || phase === 'wait')); for (const id of ['fresh', 'rename', 'nickRow']) show(id, phase === 'menu'); show('head', phase !== 'menu');
  put('myName', me.name || 'bez nicku'); put('myHero', 'Postać: ' + G.skin.me.name); G.wear($('myFace'), G.skin.me.face); if (!$('nick').hidden) casting();
  show('version', phase === 'menu' && !!VERSION); put('version', 'Wersja ' + VERSION + (o[0]?.v && o[0].v !== VERSION ? `, ${nick || 'drugi telefon'} ma ${o[0].v}` : ''));
  if (room?.code) { put('code', room.code); put('count', room.full ? 'pełny, grają tu już dwa telefony' : net === 'łączę' ? 'łączę…' : o.length ? nick ? `2 z 2: Ty i ${nick}` : '2 z 2 telefonów' : '1 z 2 telefonów'); }
  put('fresh', now - sureNew < 2500 ? 'Rozłączyć?' : 'Nowy link');
  const shape = phase + ':' + [...document.querySelectorAll('#sheet button')].map(b => b.offsetParent ? 1 : 0).join('');
  if (shape !== layout) { if (phase === 'end' || phase === 'wait' || !layout.startsWith(phase + ':')) safe = now + 350; layout = shape; }
  const off = 'Tutaj nie ma połączenia z drugim telefonem. Otwórz link w Safari albo poćwicz z komputerem.';
  const busy = 'W tym pokoju są już dwie osoby. Wróć do menu i stuknij Nowy link, aby założyć własny.';
  const calling = call && (call.name || 'Rywal') + ' czeka w grze ' + G.games[call.g].name + '.';
  if (phase === 'menu') {
    put('info', net === 'brak' ? off : room?.full ? 'W tym pokoju są już dwie osoby. Stuknij Nowy link, aby założyć własny.' : call ? (nick || 'Drugi gracz') + ' już czeka. Wybierz tę samą grę.'
      : o.length ? (nick || 'Drugi telefon') + ' już tu jest. Wybierzcie tę samą grę.' : now - freshAt < 8000 ? 'Nowy pokój gotowy. Wyślij link drugiej osobie.' : 'Wyślij link drugiej osobie. Konto nie jest potrzebne.');
  } else if (phase === 'home') {
    put('go', 'Gram'); put('head', game.head);
    put('info', net === 'brak' ? off : calling || (o.some(p => p.on && p.g === me.g) ? (nick || 'Drugi gracz') + ' już czeka. Stuknij Gram!' : game.rule + ' Oboje stuknijcie Gram.'));
  } else if (phase === 'wait') {
    const pal = o.find(p => p.peer === last);
    put('quit', 'Anuluj'); put('head', 'Czekam na rywala');
    put('info', net === 'brak' ? off : room?.full ? busy : net === 'łączę' ? 'Łączę się z drugim telefonem…'
      : relink ? 'Połączenie się zerwało. Łączę ponownie…' : calling
      || (pal?.on && pal.vs === self() ? `Czekam, aż ${who} stuknie Rewanż.`
      : pal && !pal.on ? foe + ' jest w menu. Niech wybierze tę grę i stuknie Gram.'
      : note + (o.length ? (nick || 'Drugi telefon') + ' już tu jest. Niech wybierze tę grę i stuknie Gram.' : last ? 'Otwórzcie oboje ten sam link albo wyślij go jeszcze raz.' : 'Wyślij link drugiej osobie. Gra ruszy, gdy wybierze tę grę i stuknie Gram.')));
  } else {
    const r = mode === 'net' ? G.rival() : null;
    put('go', 'Rewanż'); put('quit', 'Koniec'); put('head', G.won ? 'Wygrana!' : game.lose);
    put('info', (game.result?.() || '') + `Ty ${score.me} : ${score.opp} ${foe}` + (call ? '. ' + calling
      : mode === 'bot' ? '' : relink ? '. Łączę ponownie…' : !r || !r.on ? `. ${foe} już nie gra.` : r.r > me.r ? `. ${foe} chce rewanżu!` : ''));
  }
  if (leaving) put('info', 'Jest nowa wersja gry. Odświeżam, to potrwa tylko chwilę.');
  // na końcu, po wpisaniu tekstów: kafelki w menu kończą się nad arkuszem, więc pomiar ze starymi tekstami przesuwałby je dwa razy
  document.documentElement.style.setProperty('--sh', $('sheet').offsetHeight + 'px');
}

/* ---------- Tło i wspólne rysowanie ---------- */
G.at = (el, x, y, k = 1, rot = 0, sx = 1, sy = 1) => el.setAttribute('transform', `translate(${x} ${y}) rotate(${rot}) scale(${k * sx} ${k * sy})`);
G.big = (word, x, y, digits, size) => {
  const b = $('big'); if (b.textContent !== word) b.textContent = word;
  b.setAttribute('x', x); b.setAttribute('y', y); b.setAttribute('font-size', digits ? 130 : size || Math.min(76, G.W * 1.5 / Math.max(1, word.length)));
};
G.wear = (el, href) => { if (el.getAttribute('href') !== href) el.setAttribute('href', href); };
/* Buzia gracza w kółku koloru, którym gra; do tabel wyników. */
G.badge = (q, x, y, color) => `<g transform="translate(${x} ${y})"><circle r="11.5" fill="${color}" stroke="#0b2545" stroke-width="1"/><use href="${G.skin[q ? 'opp' : 'me'].face}" transform="scale(.155)"/></g>`;
/* Naciąganie jak w procy: palec można położyć gdziekolwiek, liczy się przesunięcie od tego miejsca (dx, dy).
   tap zwraca prawdę, gdy palec został puszczony. */
G.sling = () => {
  const s = { on: false, id: 0, x: 0, y: 0, dx: 0, dy: 0, clear() { s.on = false; s.dx = s.dy = 0; } };
  s.tap = (kind, e, ready) => {
    if (e.pointerId === undefined) return false;
    if (kind === 'down') { if (ready && !s.on) Object.assign(s, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); return false; }
    if (!s.on || e.pointerId !== s.id) return false;
    if (!ready || e.type === 'pointercancel') { s.clear(); return false; }
    s.dx = s.x - e.clientX; s.dy = s.y - e.clientY; if (kind === 'up') s.on = false; return kind === 'up';
  };
  return s;
};
/* Tabela u góry ekranu, wiersz na gracza: { name, color, cells, total, on }. Rysuje się tylko po zmianie. */
G.table = (box, rows) => {
  const key = JSON.stringify([rows, G.W, G.skin.me.id, G.skin.opp.id]); if (box.dataset.k === key) return; box.dataset.k = key;
  const x = 10, wide = Math.min(G.W - 102, 400), rh = 35, nw = 98, tw = 44, cw = (wide - nw - tw) / rows[0].cells.length;
  box.innerHTML = rows.map((r, i) => { const y = 12 + i * (rh + 3), my = y + rh / 2;
    return `<rect x="${x}" y="${y}" width="${wide}" height="${rh}" rx="11" fill="var(--sheet)" stroke="${r.on ? '#ffc21a' : 'var(--shade)'}" stroke-width="${r.on ? 4 : 1}"/>${G.badge(i, x + 17, my, r.color)}<text class="who" x="${x + 32}" y="${my + 5}" style="text-anchor:start"></text>`
      + r.cells.map((c, k) => `<path d="M${x + nw + cw * k} ${y + 6}v${rh - 12}" stroke="var(--soft)" stroke-opacity=".35" stroke-width="1.5"/><text x="${x + nw + cw * (k + .5)}" y="${my + 5.5}" font-size="16">${c}</text>`).join('') + `<text x="${x + wide - tw / 2}" y="${my + 8}" font-size="23">${r.total}</text>`; }).join('');
  box.querySelectorAll('.who').forEach((t, i) => { t.textContent = rows[i].name; t.setAttribute('font-size', Math.min(15, 104 / rows[i].name.length)); });
};
G.countdown = now => String(Math.min(3, Math.max(1, Math.ceil((G.t0 - now) / 1000))));

function land() {
  const W = G.W = innerWidth, H = G.H = innerHeight;
  const e = Math.max(26, W * .09), bank = s => { let d = `M${s < 0 ? -20 : W + 20} -20`; for (let y = -20, i = 0; y < H + 60; y += 74, i++) { const x = e * (i % 2 ? 1.05 : .5); d += `Q${s < 0 ? x + 16 : W - x - 16} ${y + 37} ${s < 0 ? x : W - x} ${y + 74}`; } return d + `L${s < 0 ? -20 : W + 20} ${H + 80}Z`; };
  const streak = [[.2, .2], [.62, .12], [.72, .62], [.22, .7], [.5, .86], [.68, .34]].map(([x, y], i) => `<path d="M${W * x} ${H * y}l${46 + i * 7}-${30 + i * 4}m-22 34 l24-16" stroke="var(--streak)" stroke-width="5" stroke-linecap="round"/>`).join('');
  const pines = [[.03, .3, 1], [.97, .2, .9], [.98, .56, 1.15], [.02, .62, .85], [.96, .93, 1]].map(([x, y, s]) => `<use href="#pine" transform="translate(${W * x} ${H * y}) scale(${s})"/>`).join('');
  $('land').innerHTML = streak + `<g fill="var(--shade)" opacity=".55" transform="translate(0 9)"><path d="${bank(-1)}"/><path d="${bank(1)}"/></g><g fill="var(--snow)"><path d="${bank(-1)}"/><path d="${bank(1)}"/></g>` + pines;
  for (const id in G.games) G.games[id].resize?.();
}

function skins() {                          // G.penguin: mój identyfikator jest mniejszy; rozstrzyga remisy tak samo na obu telefonach
  const id = self(), pal = me.vs || others()[0]?.peer, first = !id || !pal || id < pal; G.penguin = G.mode === 'bot' || !me.vs || !id || id < me.vs; foe();
  // kto nie wybrał postaci, jest pingwinem albo morsem, zawsze innym niż rywal; oba telefony liczą to samo
  const wear = (a, b, first) => heroOf(a || (b ? b === 'penguin' ? 'walrus' : 'penguin' : first ? 'penguin' : 'walrus'));
  G.skin.me = wear(me.c, foeHero, first); G.skin.opp = G.mode === 'bot' ? wear('', G.skin.me.id) : wear(foeHero, me.c, !first);
}
// pas za tytułem na ekranie startowym gry; górę i boki chowam poza ekranem, żeby biała krawędź została tylko na falce
G.ribbon = id => { const W = G.W; return `<path id="${id}" d="M-9-9H${W + 9}V72H${W}Q${W * .92} 88 ${W * .8} 74T${W * .6} 76T${W * .4} 74T${W * .2} 77T0 74H-9Z" fill="var(--ice)" stroke="var(--snow)" stroke-width="6"/>`; };
function frame(now) {
  step(now); settle(now);
  G.sheetH = $('sheet').offsetHeight;
  for (const id in G.games) G.games[id].show(G.phase !== 'menu' && G.game === G.games[id]);
  if (G.phase === 'menu') G.big('', 0, 0); else G.game.render(now, (now - G.t0) / 1000);
  requestAnimationFrame(frame);
}

G.start = async () => {
  for (const id in G.games) $('card-' + id).onclick = () => { pick(id); G.push(); draw(); };
  addEventListener('resize', land); land(); skins(); draw(); requestAnimationFrame(frame);
  setInterval(() => {
    skins(); draw(); if (document.hidden || G.phase !== 'menu') return;
    update(); if (Date.now() - asked > 120000 || others()[0]?.v > VERSION) look();   // rywal z nowszą wersją to znak, że już jest
  }, 200);
  try { room = await window.claude?.use('room') || null; } catch { room = null; }   // pokój z pliku room.js
  if (!room) { net = 'brak'; return draw(); }
  const dead = () => { net = 'brak'; if (G.mode === 'net' && G.phase !== 'menu') { G.phase = 'home'; me.on = false; me.vs = null; } draw(); };
  room.onConnection(c => { if (c) { net = 'ok'; G.push(); draw(); } }, dead);
  room.onPeers(() => {}, dead);
};
}
