/* Oyun Kutusu çekirdeği: oda, iki tarafın durumu, menü, ayar ve sonuç ekranları.
   Odayı kuran ("h") hakemdir. İki taraf da durumunun tamamını düzenli yollar; kaybolan mesaj oyunu bozmaz.
   Yeni oyun eklemek için README'deki "Yeni oyun ekleme" bölümüne bak. */
'use strict';
const Games = {}; // games/*.js burayı doldurur
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} };
const pid = load('pid') || Math.random().toString(36).slice(2, 12); save('pid', pid);
const sum = a => a.reduce((x, y) => x + y, 0);
const other = r => r === 'h' ? 'g' : 'h';
const cleanHash = () => history.replaceState(null, '', location.pathname + location.search);

let room, role, code, view = null, viewAt = 0, peerAt = 0, G = null, joinedAt = 0;
let me = { name: '', cmds: [], rid: 0 };
let S = null; // yalnızca kuran tarafta
try { me.name = localStorage.getItem('isim') || ''; } catch {}

/* Saat eşitleme: misafir, hakemin saatine göre farkını en kısa gidiş-dönüşlü ölçümden bulur */
let clockOff = 0, pings = [], pingAt = 0;
const hostNow = () => Date.now() + (role === 'g' ? clockOff : 0);
function ping() {
  if (role !== 'g' || !room?.up || !view || view.gp !== pid || Date.now() - pingAt < (pings.length < 10 ? 500 : 4000)) return;
  pingAt = Date.now(); room.send({ pid, ping: pingAt });
}
function pong(m) {
  const t = Date.now(), rtt = t - m.pong - (m.hs - m.hr);
  if (!(rtt >= 0 && rtt < 5000)) return;
  pings = [...pings, { rtt, off: (m.hr - m.pong + m.hs - t) / 2 }].slice(-15);
  const best = [...pings].sort((a, b) => a.rtt - b.rtt).slice(0, 3);
  clockOff = sum(best.map(x => x.off)) / best.length;
}
const persist = () => { if (code) save('kutu', { code, role, me, S }); };
const IDLE = ['menu', 'setup', 'final'];
const blank = { draft: [], dis: [], ready: 0, pick: null };
const mine = () => ({ ...blank, ...(me.rid === S.rid ? me : {}) });
const theirs = () => ({ ...blank, ...(G && G.rid === S.rid ? G : {}) });

function publicState() {
  const base = {
    phase: S.phase, game: S.game, rid: S.rid, no: S.no, cfg: S.game ? S.cfg[S.game] : null, wins: S.wins,
    left: S.end ? Math.max(0, S.end - Date.now()) : 0, names: { h: me.name, g: S.g?.name || '' }, gp: S.g?.pid || null, now: Date.now()
  };
  return S.game && !['menu', 'setup'].includes(S.phase) ? { ...base, ...Games[S.game].pub(S, mine(), theirs()) } : base;
}

/* ---------- İki tarafın da verebildiği komutlar ---------- */
function act(type, arg) {
  if (role === 'h') return doAct(type, arg, 'h');
  me.cmds = [...me.cmds, { n: Math.max(Date.now(), (me.cmds.at(-1)?.n || 0) + 1), type, arg }].slice(-8);
  persist(); push();
}
async function doAct(type, arg, who) {
  if (type === 'move') { if (IDLE.includes(S.phase) || !Games[S.game].move?.(S, who, arg)) return; return hostTick(true); }
  if (type === 'game' && Object.hasOwn(Games, arg) && IDLE.includes(S.phase)) { S.game = arg; S.phase = 'setup'; S.end = 0; if (Games[arg].direct) Games[arg].start(S); }
  else if (type === 'menu') { S.phase = 'menu'; S.end = 0; }
  else if (type === 'setup' && S.phase === 'final') S.phase = 'setup';
  else if (type === 'cfg' && S.phase === 'setup' && arg) {
    const f = Games[S.game].setup.find(x => x.k === arg.k), cfg = S.cfg[S.game];
    if (!f || !f.opts.some(o => o[0] === arg.v)) return;
    if (f.multi) {
      const has = cfg[f.k].includes(arg.v);
      if (has && cfg[f.k].length <= f.min) return;
      cfg[f.k] = f.opts.map(o => o[0]).filter(v => v === arg.v ? !has : cfg[f.k].includes(v));
    } else cfg[f.k] = arg.v;
  } else if (type === 'start' && S.g && ['setup', 'final'].includes(S.phase)) {
    const g = Games[S.game], s = S;
    if (g.ready) { try { await g.ready(); } catch { return; } }
    if (S !== s || !['setup', 'final'].includes(S.phase)) return;
    S.no = 0; S.hist = []; g.start(S);
  } else return;
  hostTick(true);
}

/* ---------- Hakemin saati ---------- */
const mark = () => [S.phase, S.rid, S.end].join();
function hostTick(force) {
  const before = mark();
  if (!IDLE.includes(S.phase)) Games[S.game].tick(S, mine(), theirs(), Date.now());
  if (S.phase === 'over') { // oyun bitti
    const t = Games[S.game].pub(S, mine(), theirs()).tot;
    if (t.h !== t.g) S.wins[t.h > t.g ? 'h' : 'g']++;
    S.phase = 'final'; S.end = 0;
  }
  setView(publicState());
  if (force || before !== mark()) { persist(); push(); }
}
function setView(v) {
  view = v; viewAt = Date.now();
  if (!IDLE.includes(v.phase)) {
    const g = Games[v.game]; let ch = false;
    if (v.rid !== me.rid && g.live.includes(v.phase)) {
      me = { name: me.name, cmds: me.cmds, rid: v.rid, ...g.fresh(v) }; ch = true;
    }
    if (v.rid === me.rid && g.onView?.(v)) ch = true;
    if (ch) { persist(); push(); if (role === 'h') view = publicState(); }
  }
  render(); clock();
}
const changed = () => { persist(); push(); role === 'h' ? hostTick(true) : render(); };
let pushing = false;
function push() { // art arda değişiklikleri tek mesajda topla
  if (pushing) return; pushing = true;
  setTimeout(() => {
    pushing = false; if (!room) return;
    if (role === 'h') return room.send({ pid, v: publicState(), vo: Voice.payload(), ca: Cast.payload() });
    const m = { ...me }; if (m.draft && !m.done && !m.sub) m.draft = [];
    room.send({ pid, m, vo: Voice.payload(), ca: Cast.payload() });
  }, 30);
}
const list = (a, f) => Array.isArray(a) ? a.slice(0, 20).filter(f) : [];
function onMsg(msg) {
  if (role === 'h' && msg.ping) { const hr = Date.now(); if (S.g?.pid === msg.pid) room.send({ pid, pong: msg.ping, hr, hs: Date.now() }); return; }
  if (role === 'g' && msg.pong) return pong(msg);
  if (role === 'h') {
    const m = msg.m; if (!m) return;
    if (S.g && S.g.pid !== msg.pid && Date.now() - peerAt < 12000) return push(); // oda dolu
    const fresh = !S.g || S.g.pid !== msg.pid || S.g.name !== m.name;
    S.g = { pid: msg.pid, name: String(m.name || 'Misafir').slice(0, 16) };
    G = { rid: m.rid, done: !!m.done, sub: !!m.sub, ready: m.ready,
      draft: list(m.draft, () => true).map(x => String(x).slice(0, 40)), dis: list(m.dis, Number.isInteger),
      pick: m.pick && Number.isInteger(m.pick.i) ? { i: m.pick.i, ms: Math.max(0, +m.pick.ms || 0) } : null };
    peerAt = Date.now();
    for (const c of list(m.cmds, c => c && c.n > (S.cmd[msg.pid] || 0))) { S.cmd[msg.pid] = c.n; doAct(c.type, c.arg, 'g'); }
    const sig = JSON.stringify(G), diff = sig !== S.gsig; S.gsig = sig;
    hostTick(fresh || diff);
    Voice.got(msg.vo); Cast.got(msg.ca);
  } else if (msg.v) { peerAt = Date.now(); if (!pings.length && msg.v.now) clockOff = msg.v.now - Date.now(); setView(msg.v); if (msg.v.gp === pid) { Voice.got(msg.vo); Cast.got(msg.ca); } }
}

async function enter(c, r) {
  code = c; role = r; pings = []; clockOff = 0; joinedAt = Date.now(); peerAt = 0;
  history.replaceState(null, '', '#' + c); persist();
  app.innerHTML = '<h2>Odaya bağlanılıyor…</h2>'; shown = null;
  room = await Room.join(c, r, onMsg, () => { push(); netBar(); });
  if (r === 'h') hostTick(true); else render();
}
function leave() {
  Voice.stop(); Voice.peer = null; Games.yayin.leave(); Cast.peer = null;
  if (room) room.close();
  room = null; code = null; view = null; S = null; G = null;
  try { sessionStorage.removeItem('kutu'); } catch {}
  cleanHash(); home(); voiceBar(); topBar();
}
setInterval(() => {
  if (room && role === 'h') hostTick();
  netBar(); clock();
}, 100);
function clock() {
  if (room && view && !IDLE.includes(view.phase)) Games[view.game].clock?.(view, Math.max(0, view.left - (Date.now() - viewAt)));
}
setInterval(() => { Voice.tick(); voiceBar(); }, 1000);
setInterval(() => { if (room) push(); }, 2000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) { room.wake(); push(); lock(); } });
addEventListener('online', () => room && room.wake());
async function lock() { try { await navigator.wakeLock.request('screen'); } catch {} }

function netBar() {
  const el = $('#net'); let t = '';
  if (room && !room.up && Date.now() - joinedAt > 3000) t = 'Bağlantı koptu, yeniden bağlanılıyor…';
  else if (room && peerAt && Date.now() - peerAt > 8000) t = `${view?.names[other(role)] || 'Diğer oyuncu'} şu an çevrimdışı, dönmesi bekleniyor…`;
  if (el.textContent !== t) el.textContent = t;
  el.hidden = !t;
}

/* ---------- Ekranlar ---------- */
let shown = null, topShown = null, sure = 0;
function paint(key, html) { if (shown === key) return false; const same = shown?.split('|')[0] === key.split('|')[0]; const was = shown?.split('|')[0]; if (was && Object.hasOwn(Games, was)) Games[was].leave?.(); shown = key; app.innerHTML = html; if (!same) scrollTo(0, 0); return true; }
const on = (sel, fn) => app.querySelectorAll(sel).forEach(e => e.addEventListener('click', () => fn(e)));
const scoreBox = v => { const o = other(role); return `<div class="score">
  <div class="me">${esc(v.names[role])}<b>${v.tot[role]}</b></div><div class="you">${esc(v.names[o])}<b>${v.tot[o]}</b></div></div>`; };
const GROUPS = [['İkinize özel', ['izle', 'yayin', 'tani', 'isim']], ['Dedektiflik', ['dedektif', 'tanik']], ['Bilgi yarışı', ['harita', 'bayrak', 'islem']],
  ['Tahta oyunları', ['mangala', 'dama', 'reversi', 'dortlu', 'xox', 'sos', 'nokta']], ['Tahmin ve hafıza', ['amiral', 'kelime', 'sayi', 'hafiza', 'tkm']]];
const cards = () => {
  const rest = Object.keys(Games).filter(k => !GROUPS.some(g => g[1].includes(k)));
  return [...GROUPS, ['Diğer', rest]].filter(g => g[1].length).map(([t, ks]) => `<h3>${t}</h3><div class="games">${ks.map(k => { const g = Games[k];
    return `<button class="game" data-g="${k}" style="--c:${g.color}"><span class="ico">${g.icon}</span><span><b>${esc(g.title)}</b><small>${esc(g.desc)}</small></span></button>`; }).join('')}</div>`).join('');
};

function topBar() {
  const el = $('#top'), v = view;
  const full = role === 'g' && v?.gp !== pid;
  const key = !room || !v || full ? '' : JSON.stringify([v.phase === 'menu', v.game, Date.now() < sure]);
  if (key === topShown) return; topShown = key; el.hidden = !key; if (!key) return;
  const menu = v.phase === 'menu', asking = Date.now() < sure;
  el.innerHTML = `<button>${asking ? Games[v.game].direct ? 'Kapatılsın mı?' : 'Oyundan çıkılsın mı?' : menu ? 'Odadan çık' : '‹ Oyunlar'}</button><span>${menu ? 'Oyun Kutusu' : esc(Games[v.game].title)}</span>`;
  el.firstChild.onclick = () => {
    if (view.phase === 'menu') return leave();
    if (IDLE.includes(view.phase) || Date.now() < sure) { sure = 0; act('menu'); }
    else { sure = Date.now() + 3000; topBar(); setTimeout(topBar, 3100); }
  };
}

function home() {
  const inv = /^#[A-Z0-9]{6}$/.test(location.hash.toUpperCase()) ? location.hash.slice(1).toUpperCase() : '';
  shown = null;
  paint('home', `
    <h1>Oyun<br>Kutusu</h1>
    <p class="soft">${inv ? 'Oyuna davet edildin. Adını yaz, başlayalım.' : 'İki kişi, iki telefon. Bir oyun seç, linki gönder.'}</p>
    <form class="sheet" id="nf"><label for="nm">Adın</label>
      <input id="nm" maxlength="16" autocomplete="off" enterkeyhint="done" value="${esc(me.name)}"><p class="err" role="alert"></p>
      ${inv ? '<button class="main" type="submit">Oyuna katıl</button>' : ''}</form>
    ${inv ? '<button id="own">Kendi odamı kur</button>' : `${cards()}
    <form class="sheet" id="jf"><label for="cd">Oda kodun varsa</label>
      <input id="cd" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="6 haneli kod">
      <p></p><button type="submit">Koda katıl</button></form>
    <div id="inst"></div>`}`);
  const name = () => {
    const n = $('#nm').value.trim();
    if (!n) { $('.err').textContent = 'Önce adını yaz.'; $('#nm').focus(); return false; }
    me = { name: n, cmds: [], rid: 0 };
    try { localStorage.setItem('isim', n); } catch {}
    lock(); return true;
  };
  $('#nf').onsubmit = e => { e.preventDefault(); if (!inv) return $('#nm').blur(); if (name()) enter(inv, 'g'); };
  if (inv) { $('#own').onclick = () => { cleanHash(); home(); }; return; }
  on('.game', e => {
    if (!name()) return;
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const c = [...crypto.getRandomValues(new Uint32Array(6))].map(x => abc[x % abc.length]).join('');
    S = { phase: 'setup', game: e.dataset.g, rid: 0, no: 0, end: 0, hist: [], g: null, cmd: {}, wins: { h: 0, g: 0 },
      cfg: Object.fromEntries(Object.entries(Games).map(([k, g]) => [k, structuredClone(g.cfg)])) };
    if (Games[S.game].direct) Games[S.game].start(S);
    G = null; enter(c, 'h');
  });
  $('#jf').onsubmit = e => {
    e.preventDefault(); if (!name()) return;
    const c = $('#cd').value.trim().toLocaleUpperCase('en');
    if (!/^[A-Z0-9]{6}$/.test(c)) { $('.err').textContent = 'Kod 6 harf veya rakamdan oluşur.'; return; }
    enter(c, 'g');
  };
  install();
}

function render() {
  if (!room) return;
  topBar();
  const v = view, o = other(role);
  if (!v) {
    if (paint('wait', `<h2>Oda aranıyor…</h2><p class="soft">Kod: ${esc(code)}. Odayı kuran kişinin sayfası açık olmalı.</p><button id="x">Vazgeç</button>`)) on('#x', leave);
    return;
  }
  if (role === 'g' && v.gp && v.gp !== pid) {
    if (paint('full', '<h2>Bu oda dolu</h2><p>Odada zaten iki kişi var.</p><button id="x">Kendi odamı kur</button>')) on('#x', leave);
    return;
  }
  if (v.phase === 'menu') menu(v, o);
  else if (v.phase === 'setup') setup(v, o);
  else if (v.phase === 'final') final(v, o);
  else Games[v.game].render(v, o);
}

const link = () => location.href.split('#')[0] + '#' + code;
const invite = v => v.names[other(role)] ? '' : `<div class="sheet"><h2>Linki gönder, katılsın</h2><div class="code">${code}</div>
  <div class="row"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Oyun oynayalım mı? ' + link())}">WhatsApp'tan gönder</a><button id="cp">Linki kopyala</button></div></div>`;
const bindInvite = () => on('#cp', async e => { try { await navigator.clipboard.writeText(link()); e.textContent = 'Kopyalandı'; } catch { prompt('Linki kopyala:', link()); } });

function menu(v, o) {
  if (!paint('menu|' + JSON.stringify([v.names, v.wins]), `${invite(v)}
    ${v.names[o] ? `<div class="vs"><span class="me">${esc(v.names[role])} <b>${v.wins[role]}</b></span><span class="you"><b>${v.wins[o]}</b> ${esc(v.names[o])}</span></div>` : ''}
    <h2>Ne oynayalım?</h2>${cards()}`)) return;
  bindInvite(); on('.game', e => act('game', e.dataset.g));
}
function setup(v, o) {
  const g = Games[v.game];
  g.ready?.().catch(() => {});
  if (!paint('setup|' + JSON.stringify([v.game, v.cfg, v.names]), `${invite(v)}
    <div class="sheet">${g.setup.map(f => `<div class="label">${f.label}</div><div class="chips">${f.opts.map(([val, t]) =>
      `<button data-k="${f.k}" data-v="${esc(JSON.stringify(val))}" aria-pressed="${f.multi ? v.cfg[f.k].includes(val) : v.cfg[f.k] === val}">${esc(t)}</button>`).join('')}</div>`).join('')}
      <p class="soft" style="margin:0">${g.rules}</p></div>
    <button class="main" id="go" ${v.names[o] ? '' : 'disabled'}>${v.names[o] ? 'Oyunu başlat' : 'Diğer oyuncu bekleniyor'}</button>`)) return;
  bindInvite();
  on('.chips button', e => act('cfg', { k: e.dataset.k, v: JSON.parse(e.dataset.v) }));
  on('#go', () => act('start'));
}
function final(v, o) {
  const a = v.tot[role], b = v.tot[o];
  if (!paint('final|' + v.rid + JSON.stringify(v.names), `
    <h1 class="pop ${a >= b ? 'me' : 'you'}">${a === b ? 'Berabere!' : a > b ? 'Kazandın!' : `${esc(v.names[o])} kazandı`}</h1>${scoreBox(v)}
    <div class="row" style="margin-bottom:10px"><button class="main" id="ag">Tekrar oyna</button></div>
    <div class="row" style="margin-bottom:16px"><button id="ot">Başka oyun seç</button><button id="set">Ayarlar</button></div>
    ${Games[v.game].table(v, o)}`)) return;
  on('#ag', () => act('start')); on('#ot', () => act('menu')); on('#set', () => act('setup'));
}

/* ---------- Telefona kurma ---------- */
let prompter = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompter = e; install(); });
addEventListener('appinstalled', () => { prompter = null; install(); });
function install() {
  const el = $('#inst'); if (!el) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), inApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  el.innerHTML = inApp ? '' : prompter ? '<button class="main" type="button">Telefona uygulama olarak kur</button>'
    : ios ? '<p class="soft">Uygulama olarak kurmak için Safari\'de Paylaş düğmesine, sonra "Ana Ekrana Ekle"ye dokun.</p>' : '';
  const b = el.querySelector('button'); if (b) b.onclick = () => { prompter.prompt(); prompter = null; };
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

/* Oyun dosyaları yüklendikten sonra: sayfa yenilendiyse kaldığı yerden */
addEventListener('DOMContentLoaded', () => {
  const old = load('kutu');
  if (old && location.hash.slice(1).toUpperCase() === old.code) {
    me = old.me; S = old.S;
    if (S) for (const k in Games) S.cfg[k] ||= structuredClone(Games[k].cfg);
    enter(old.code, old.role);
  }
  else home();
});
addEventListener('hashchange', () => { if (location.hash.slice(1).toUpperCase() !== code) location.reload(); });
