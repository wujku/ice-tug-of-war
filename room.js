/* Łączy dwa telefony bezpośrednio (WebRTC przez PeerJS), bez kont i bez własnego serwera.
   Kod gry jest w adresie po #. Kto pierwszy zajmie kod, czeka; drugi łączy się z nim.
   Wystawia to samo, z czego gra korzysta w Claude: peers, presence, onPeers, onConnection. */
{
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const keep = (k, v) => { try { return sessionStorage[k] ||= v; } catch { return v; } };
/* Gra uruchomiona z ikony na ekranie głównym nie ma paska adresu. Ikona zwykle pamięta adres razem z kodem,
   a gdyby go zgubiła, wracam do ostatniego pokoju, żeby nie zakładać za każdym razem nowego. */
const app = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches, ROOM = 'gry-na-dwa-telefony.pokoj', isCode = c => /^[a-z0-9]{8,20}$/.test(c || '');
const recall = () => { try { return app ? localStorage.getItem(ROOM) : ''; } catch { return ''; } };
const save = () => { try { if (app) localStorage.setItem(ROOM, code); } catch { /* bez pamięci zostaje kod z adresu */ } };
let code = location.hash.slice(1);
if (!isCode(code)) { code = recall(); if (!isCode(code)) code = rnd(8); history.replaceState(null, '', '#' + code); }
save();
addEventListener('hashchange', () => location.reload());

const me = rnd(12), guest = keep('lina-gosc', rnd(12)), token = keep('lina-token', rnd(12));
const opts = { token, ...window.linaPeer };          // linaPeer: własny serwer parowania, np. w testach
const view = (id, p, same) => ({ peer: id, by: null, isMe: same, sameTab: same, kind: 'viewer', guest: false, presence: p });
let met = false, alone = 0, mine = {}, other = null, conn = null, peer = null, heard = 0, full = false, up = false, run = 0, retry = 0, sending = 0;
const listeners = [];
const online = v => { if (v !== up) { up = v; listeners.forEach(f => f(v)); } };

function send() {                                    // najwyżej ok. 30 razy na sekundę, zawsze cały stan
  if (sending) return;
  sending = setTimeout(() => { sending = 0; if (conn?.open) conn.send({ id: me, p: mine }); }, 30);
}
function drop() { const c = conn; conn = other = null; c?.close(); }
function again(ms) { clearTimeout(retry); retry = setTimeout(start, ms); }

function adopt(c) {
  conn = c; heard = Date.now(); full = false;
  const hello = () => { if (c !== conn) return; clearTimeout(retry); online(true); send(); };
  c.open ? hello() : c.on('open', hello);
  c.on('data', d => {
    if (c !== conn || !d || typeof d !== 'object') return;
    heard = Date.now();
    if (d.full) { full = true; drop(); return again(4000); }
    if (typeof d.id === 'string' && d.id !== me && d.p && typeof d.p === 'object') met = true, other = view(d.id, d.p, false);
  });
  const lost = () => { if (c === conn) { drop(); if (!peer?.isHost) again(800); } };
  c.on('close', lost); c.on('error', lost);
}

function start() {
  clearTimeout(retry); drop(); const n = ++run; peer?.destroy();
  const p = peer = new Peer('lina-' + code, opts); p.isHost = true;
  p.on('open', () => n === run && online(true));
  p.on('connection', c => {
    if (n !== run) return;
    if (conn && conn.metadata?.guest !== c.metadata?.guest && Date.now() - heard < 5000)
      return c.on('open', () => { c.send({ full: 1 }); setTimeout(() => c.close(), 500); });
    drop(); adopt(c);
  });
  p.on('disconnected', () => n === run && setTimeout(() => n === run && p.disconnected && !p.destroyed && p.reconnect(), 2000));
  p.on('error', e => { if (n !== run || conn?.open) return; e.type === 'unavailable-id' ? join() : again(3000); });
}

function join() {
  const n = ++run; peer?.destroy();
  const p = peer = new Peer(opts);
  p.on('open', () => { if (n === run) { online(true); adopt(p.connect('lina-' + code, { serialization: 'json', reliable: true, metadata: { guest } })); } });
  p.on('error', () => n === run && !conn?.open && again(2500));
}

setInterval(() => {                                  // puls; cisza przez 5 s oznacza, że drugi telefon zniknął
  send();
  // gospodarz, który stracił rywala, co 12 s zgłasza się na nowo: uśpiony telefon mógł zgubić serwer parowania
  if (conn || !peer?.isHost || !met) alone = 0; else if (++alone >= 12) { alone = 0; again(0); }
  if (conn && Date.now() - heard > (conn.open ? 5000 : 9000)) { drop(); if (!peer?.isHost) again(0); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !conn?.open) again(100); });
addEventListener('pagehide', () => { conn?.close(); peer?.destroy(); });
addEventListener('pageshow', e => { if (e.persisted) start(); });

const room = {
  get full() { return full; },
  get code() { return code; },
  renew() {                                          // nowy pokój, czyli nowy adres; stary rywal zostaje w starym
    code = rnd(8); history.replaceState(null, '', '#' + code); save(); met = full = false; start();
  },
  peers: () => other ? [view(me, mine, true), other] : [view(me, mine, true)],
  presence: async p => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; send(); },
  onPeers() {},
  onConnection(f) { listeners.push(f); setTimeout(() => f(up)); },
};
window.claude = { use: async name => {
  if (name !== 'room' || !window.Peer || !window.RTCPeerConnection) return null;
  start(); return room;
} };

addEventListener('DOMContentLoaded', () => {         // przycisk zaproszenia: arkusz udostępniania albo schowek
  document.querySelector('claude-share').hidden = false;
  const b = document.getElementById('invite'), label = b.textContent;
  b.onclick = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: document.title, url: location.href });
      await navigator.clipboard.writeText(location.href); b.textContent = 'Skopiowano link';
    } catch (e) { if (e.name !== 'AbortError') b.textContent = 'Skopiuj adres strony z paska'; }
    setTimeout(() => b.textContent = label, 2500);
  };
});
}
