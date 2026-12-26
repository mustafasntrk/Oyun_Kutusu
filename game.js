/* Oyun. Odayı kuran ("h") hakemdir: harfi seçer, süreyi tutar, puanı hesaplar.
   Her iki taraf da kendi durumunun tamamını düzenli yollar; kaybolan mesaj oyunu bozmaz. */
'use strict';
const LETTERS = [...'ABCÇDEFGHİKLMNOPRSŞTUVYZ'];
const CATS = ['İsim', 'Şehir', 'Ülke', 'Hayvan', 'Bitki', 'Eşya', 'Yemek', 'Meslek', 'Ünlü', 'Film veya dizi', 'Marka', 'Renk'];
const COUNT_MS = 3500, GRACE_MS = 10000, COLLECT_MS = 6000;

const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} };
const pid = load('pid') || Math.random().toString(36).slice(2, 12); save('pid', pid);

/* ---------- Kurallar ---------- */
const up = s => s.trim().toLocaleUpperCase('tr');
const dotless = c => c === 'I' ? 'İ' : c;
const startsOk = (w, L) => !!w && !!w.trim() && dotless([...up(w)][0]) === dotless(L);
/* Tek harf ya da aynı harfin tekrarı ("A", "aaa") kelime sayılmaz */
const isWord = w => new Set([...norm(w || '')]).size > 1;
const valid = (w, L) => startsOk(w, L) && isWord(w);
const norm = w => up(w).replace(/[Iİ]/g, 'I').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
function score(cats, L, ans, dis) {
  const out = { h: [], g: [] };
  cats.forEach((_, i) => {
    const h = ans.h?.[i] || '', g = ans.g?.[i] || '';
    const okH = valid(h, L) && !dis.g.includes(i), okG = valid(g, L) && !dis.h.includes(i);
    const both = okH && okG ? (norm(h) === norm(g) ? 5 : 10) : 20;
    out.h.push(okH ? both : 0); out.g.push(okG ? both : 0);
  });
  return out;
}
const sum = a => a.reduce((x, y) => x + y, 0);

/* ---------- Durum ---------- */
let room, role, code, view = null, viewAt = 0, peerAt = 0, G = null, joinedAt = 0;
let me = { name: '', rid: 0, draft: [], done: false, sub: false, dis: [], ready: 0 };
let S = null; // yalnızca kuran tarafta
try { me.name = localStorage.getItem('isim') || ''; } catch {}
const other = r => r === 'h' ? 'g' : 'h';

const persist = () => { if (code) save('oda', { code, role, me, S }); };
const gm = () => G && G.rid === S.rid ? G : { draft: [], dis: [], ready: 0 };
const mm = () => me.rid === S.rid ? me : { draft: [], dis: [], ready: 0 };

function publicState() {
  const a = mm(), b = gm(), show = S.phase === 'review';
  const ans = show ? { h: a.sub || a.done ? a.draft : [], g: b.sub || b.done ? b.draft : [] } : null;
  const dis = { h: a.dis, g: b.dis };
  const pts = show ? score(S.cfg.cats, S.letter, ans, dis) : null;
  const tot = r => sum(S.hist.map(x => x[r])) + (pts ? sum(pts[r]) : 0);
  return {
    phase: S.phase, rid: S.rid, no: S.no, cfg: S.cfg, letter: S.phase === 'count' ? null : S.letter,
    left: S.end ? Math.max(0, S.end - Date.now()) : 0, names: { h: me.name, g: S.g?.name || '' }, gp: S.g?.pid || null,
    done: { h: !!a.done, g: !!b.done }, ready: { h: a.ready === S.rid, g: b.ready === S.rid },
    ans, dis, pts, tot: { h: tot('h'), g: tot('g') }, hist: S.hist
  };
}
function nextRound() {
  let pool = LETTERS.filter(l => !S.used.includes(l));
  if (!pool.length) { S.used = []; pool = LETTERS; }
  S.letter = pool[Math.floor(Math.random() * pool.length)]; S.used.push(S.letter);
  S.rid++; S.no++; S.phase = 'count'; S.end = Date.now() + COUNT_MS;
}
function newGame() { S.no = 0; S.hist = []; nextRound(); hostTick(true); }

/* Hakemin saati */
function hostTick(force) {
  const before = S.phase + S.rid + S.end, now = Date.now();
  const a = mm(), b = gm();
  if (S.phase === 'count' && now >= S.end) { S.phase = 'play'; S.end = now + S.cfg.secs * 1000; }
  else if (S.phase === 'play') {
    if ((a.done || b.done) && !S.grace) { S.grace = true; S.end = Math.min(S.end, now + GRACE_MS); }
    if ((a.done && b.done) || now >= S.end) { S.phase = 'collect'; S.end = now + COLLECT_MS; S.grace = false; }
  } else if (S.phase === 'collect') {
    if (((a.sub || a.done) && (b.sub || b.done)) || now >= S.end) { S.phase = 'review'; S.end = 0; }
  } else if (S.phase === 'review' && a.ready === S.rid && b.ready === S.rid) {
    const p = publicState().pts;
    S.hist.push({ letter: S.letter, h: sum(p.h), g: sum(p.g) });
    if (S.no >= S.cfg.rounds) { S.phase = 'final'; S.end = 0; } else nextRound();
  }
  const changed = force || before !== S.phase + S.rid + S.end;
  setView(publicState());
  if (changed) { persist(); push(); }
}

function setView(v) {
  view = v; viewAt = Date.now();
  if (v.rid !== me.rid && ['count', 'play'].includes(v.phase)) {
    me = { name: me.name, rid: v.rid, draft: v.cfg.cats.map(() => ''), done: false, sub: false, dis: [], ready: 0 };
    persist(); push();
  }
  if (['collect', 'review'].includes(v.phase) && v.rid === me.rid && !me.sub) {
    me.sub = true; persist(); push();
    if (role === 'h') view = publicState();
  }
  render();
}
let pushing = false;
function push() { // art arda değişiklikleri tek mesajda topla
  if (pushing) return; pushing = true;
  setTimeout(() => {
    pushing = false; if (!room) return;
    if (role === 'h') room.send({ pid, v: publicState(), vo: Voice.payload() });
    else {
      const m = { ...me }; if (!m.done && !m.sub) m.draft = [];
      room.send({ pid, m, vo: Voice.payload() });
    }
  }, 30);
}
const list = (a, f) => Array.isArray(a) ? a.slice(0, 20).filter(f) : [];
function onMsg(msg) {
  if (role === 'h') {
    const m = msg.m; if (!m) return;
    if (S.g && S.g.pid !== msg.pid && Date.now() - peerAt < 12000) return push(); // oda dolu
    const fresh = !S.g || S.g.pid !== msg.pid || S.g.name !== m.name;
    S.g = { pid: msg.pid, name: String(m.name || 'Misafir').slice(0, 16) };
    G = { rid: m.rid, done: !!m.done, sub: !!m.sub, ready: m.ready,
      draft: list(m.draft, () => true).map(x => String(x).slice(0, 40)), dis: list(m.dis, Number.isInteger) };
    peerAt = Date.now();
    const sig = JSON.stringify(G), diff = sig !== S.gsig; S.gsig = sig;
    hostTick(fresh || diff);
    Voice.got(msg.vo);
  } else if (msg.v) { peerAt = Date.now(); setView(msg.v); if (msg.v.gp === pid) Voice.got(msg.vo); }
}

async function enter(c, r) {
  code = c; role = r; joinedAt = Date.now(); peerAt = 0;
  history.replaceState(null, '', '#' + c); persist();
  app.innerHTML = '<h2>Odaya bağlanılıyor…</h2>'; shown = null;
  room = await Room.join(c, r, onMsg, () => { push(); netBar(); });
  if (r === 'h') hostTick(true); else render();
}
function leave() {
  Voice.stop(); Voice.peer = null;
  if (room) room.close();
  room = null; code = null; view = null; S = null; G = null;
  try { sessionStorage.removeItem('oda'); } catch {}
  history.replaceState(null, '', location.pathname + location.search);
  home(); voiceBar();
}
setInterval(() => { if (room && role === 'h') hostTick(); netBar(); clock(); }, 200);
setInterval(() => { Voice.tick(); voiceBar(); }, 1000);
setInterval(() => { if (room) push(); }, 2000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && room) { room.wake(); push(); lock(); } });
addEventListener('online', () => room && room.wake());
let wl; async function lock() { try { wl = await navigator.wakeLock.request('screen'); } catch {} }

function netBar() {
  const el = $('#net'); let t = '';
  if (room && !room.up && Date.now() - joinedAt > 3000) t = 'Bağlantı koptu, yeniden bağlanılıyor…';
  else if (room && peerAt && Date.now() - peerAt > 8000) t = `${view?.names[other(role)] || 'Diğer oyuncu'} şu an çevrimdışı, dönmesi bekleniyor…`;
  if (el.textContent !== t) el.textContent = t;
  el.hidden = !t;
}

/* ---------- Ekranlar ---------- */
let shown = null;
function paint(key, html) { if (shown === key) return false; shown = key; app.innerHTML = html; return true; }
const on = (sel, fn) => app.querySelectorAll(sel).forEach(e => e.addEventListener('click', () => fn(e)));

function home(msg = '') {
  const inv = /^#[A-Z0-9]{6}$/.test(location.hash.toUpperCase()) ? location.hash.slice(1).toUpperCase() : '';
  shown = null;
  paint('home', `
    <h1>isiM<br>şehiR</h1>
    <p class="soft">${inv ? 'Oyuna davet edildin. Adını yaz, başlayalım.' : 'İki kişi, iki telefon, aynı harf. Bir oda kur, linki gönder.'}</p>
    <form class="sheet">
      <label for="nm">Adın</label>
      <input id="nm" maxlength="16" autocomplete="off" value="${esc(me.name)}">
      <p></p>
      ${inv ? '<button class="main" type="submit">Oyuna katıl</button>' : '<button class="main" type="submit">Oda kur</button>'}
      <p class="err" role="alert">${esc(msg)}</p>
    </form>
    ${inv ? '<button id="own">Kendi odamı kur</button>' : `<form class="sheet" id="jf">
      <label for="cd">Oda kodun varsa</label>
      <input id="cd" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="6 haneli kod">
      <p></p><button type="submit">Koda katıl</button></form>`}`);
  const name = () => {
    const n = $('#nm').value.trim();
    if (!n) { $('.err').textContent = 'Önce adını yaz.'; $('#nm').focus(); return false; }
    me = { name: n, rid: 0, draft: [], done: false, sub: false, dis: [], ready: 0 };
    try { localStorage.setItem('isim', n); } catch {}
    lock(); return true;
  };
  app.querySelector('form').onsubmit = e => {
    e.preventDefault(); if (!name()) return;
    if (inv) return enter(inv, 'g');
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const c = [...crypto.getRandomValues(new Uint32Array(6))].map(x => abc[x % abc.length]).join('');
    S = { phase: 'lobby', rid: 0, no: 0, letter: null, used: [], end: 0, hist: [], g: null, cfg: { secs: 90, rounds: 8, cats: ['İsim', 'Şehir', 'Ülke', 'Hayvan', 'Bitki', 'Eşya'] } };
    G = null; enter(c, 'h');
  };
  if (inv) $('#own').onclick = () => { history.replaceState(null, '', location.pathname + location.search); home(); };
  else $('#jf').onsubmit = e => {
    e.preventDefault(); if (!name()) return;
    const c = $('#cd').value.trim().toLocaleUpperCase('en');
    if (!/^[A-Z0-9]{6}$/.test(c)) { $('.err').textContent = 'Kod 6 harf veya rakamdan oluşur.'; return; }
    enter(c, 'g');
  };
}

const scoreBox = v => { const o = other(role); return `<div class="score">
  <div class="me">${esc(v.names[role])}<b>${v.tot[role]}</b></div><div class="you">${esc(v.names[o])}<b>${v.tot[o]}</b></div></div>`; };

function render() {
  if (!room) return;
  const v = view, o = other(role);
  if (!v) {
    if (paint('wait', `<h2>Oda aranıyor…</h2><p class="soft">Kod: ${esc(code)}. Odayı kuran kişinin sayfası açık olmalı.</p><button id="x">Vazgeç</button>`)) on('#x', leave);
    return;
  }
  if (role === 'g' && v.gp && v.gp !== pid) {
    if (paint('full', '<h2>Bu oda dolu</h2><p>Odada zaten iki kişi var.</p><button id="x">Kendi odamı kur</button>')) on('#x', leave);
    return;
  }
  ({ lobby, count, play, collect: play, review, final })[v.phase]?.(v, o);
}

function lobby(v) {
  const host = role === 'h', dis = host ? '' : 'disabled';
  const chip = (k, val, txt, sel) => `<button ${dis} data-k="${k}" data-v="${esc(val)}" aria-pressed="${sel}">${esc(txt)}</button>`;
  const link = location.href.split('#')[0] + '#' + code;
  if (!paint('lobby' + JSON.stringify([v.cfg, v.names]), `
    ${host && !v.names.g ? `<div class="sheet"><h2>Linki gönder, katılsın</h2><div class="code">${code}</div>
      <div class="row"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('isiM şehiR oynayalım mı? ' + link)}">WhatsApp'tan gönder</a><button id="cp">Linki kopyala</button></div></div>`
      : `<h2><span class="me">${esc(v.names[role])}</span> ve <span class="you">${esc(v.names[other(role)])}</span> hazır</h2>`}
    <div class="sheet">
      <div class="label">Süre</div><div class="chips">${[60, 90, 120, 180].map(s => chip('secs', s, s + ' saniye', v.cfg.secs === s)).join('')}</div>
      <div class="label">Tur sayısı</div><div class="chips">${[3, 5, 8, 12].map(s => chip('rounds', s, s + ' tur', v.cfg.rounds === s)).join('')}</div>
      <div class="label">Kategoriler</div><div class="chips" style="margin-bottom:0">${CATS.map(c => chip('cats', c, c, v.cfg.cats.includes(c))).join('')}</div>
    </div>
    ${host ? `<button class="main" id="go" ${v.names.g ? '' : 'disabled'}>${v.names.g ? 'Oyunu başlat' : 'Diğer oyuncu bekleniyor'}</button>`
      : `<p class="soft">Oyunu ${esc(v.names.h)} başlatacak.</p>`}
    <p></p><button id="x">Odadan çık</button>`)) return;
  on('#x', leave); on('#go', newGame);
  on('#cp', async e => { try { await navigator.clipboard.writeText(link); e.textContent = 'Kopyalandı'; } catch { prompt('Linki kopyala:', link); } });
  on('.chips button', e => {
    const { k, v: val } = e.dataset;
    if (k === 'cats') {
      const has = S.cfg.cats.includes(val);
      if (has && S.cfg.cats.length <= 3) return;
      S.cfg.cats = CATS.filter(c => c === val ? !has : S.cfg.cats.includes(c));
    } else S.cfg[k] = +val;
    hostTick(true);
  });
}

function count(v) {
  paint('count' + v.rid, `<div class="count"><h2>${v.no}. tur</h2><div class="big" aria-hidden="true">?</div><p class="soft">Harf geliyor…</p></div>`);
}

function play(v, o) {
  if (paint('play' + v.rid, `
    <div class="bar"><div class="letter pop" aria-label="Harf ${v.letter}">${v.letter}</div><div id="inf"></div><div class="time" aria-hidden="true"></div></div>
    <form class="sheet">${v.cfg.cats.map((c, i) => `<div class="field"><label for="f${i}">${esc(c)}</label>
      <input id="f${i}" data-i="${i}" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="${i < v.cfg.cats.length - 1 ? 'next' : 'done'}" value="${esc(me.draft[i])}"><small hidden>${v.letter} ile başlamalı</small></div>`).join('')}
    </form><button class="main" id="done">Bitirdim</button>`)) {
    const ins = [...app.querySelectorAll('input')];
    const check = () => ins.forEach(x => {
      const t = x.value.trim(), first = !!t && !startsOk(t, v.letter);
      // yazmaya yeni başlamışken uyarma, kutudan çıkınca uyar
      const short = !!t && !first && !isWord(t) && document.activeElement !== x, bad = first || short;
      x.nextElementSibling.textContent = first ? `${v.letter} ile başlamalı` : 'Tek harf olmaz, bir kelime yaz';
      x.parentNode.classList.toggle('bad', bad); x.nextElementSibling.hidden = !bad;
    });
    ins.forEach((x, i) => {
      x.oninput = () => { if (me.done || me.sub) return; me.draft[i] = x.value; persist(); check(); btn(); };
      x.onblur = x.onfocus = check;
      x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ins[i + 1] ? ins[i + 1].focus() : x.blur(); } };
    });
    app.querySelector('form').onsubmit = e => e.preventDefault();
    on('#done', () => { me.done = true; persist(); push(); role === 'h' ? hostTick(true) : render(); });
    check(); if (!me.done) ins[0].focus({ preventScroll: true });
  }
  btn();
  const ended = v.phase === 'collect' || me.done || me.sub;
  app.querySelectorAll('input').forEach(x => { x.disabled = ended; });
  const inf = v.phase === 'collect' ? 'Süre doldu, cevaplar toplanıyor'
    : v.done[o] ? `${v.names[o]} bitirdi, acele et!` : me.done ? `${v.names[o]} hâlâ yazıyor` : `${v.no}. tur, ${v.cfg.rounds} turdan`;
  if ($('#inf').textContent !== inf) $('#inf').textContent = inf;
  clock();
}
function btn() {
  const b = $('#done'); if (!b) return;
  const all = me.draft.length && me.draft.every(x => valid(x, view.letter));
  b.disabled = me.done || me.sub || !all;
  b.textContent = me.done ? 'Bitirdin' : all ? 'Bitirdim' : 'Bitirmek için hepsine kelime yaz';
}
function clock() {
  if (!room || !view) return;
  const left = Math.max(0, view.left - (Date.now() - viewAt));
  if (view.phase === 'count') { const b = $('.count .big'), t = String(Math.min(3, Math.ceil(left / 1000)) || '?'); if (b && b.textContent !== t) b.textContent = t; }
  const t = $('.time'); if (!t) return;
  const s = view.phase === 'collect' ? 0 : Math.ceil(left / 1000);
  t.textContent = s; $('.bar').classList.toggle('hurry', s <= 10);
}

function review(v, o) {
  const mine = v.rid === me.rid ? me.dis : [], rdy = me.ready === v.rid;
  const cell = (r, i) => {
    const w = v.ans[r]?.[i]?.trim(), bad = v.dis[other(r)].includes(i) || (r === o && mine.includes(i));
    const pt = v.pts[r][i], note = !w ? 'boş' : bad ? 'itiraz edildi, 0' : !startsOk(w, v.letter) ? 'harf yanlış, 0' : !isWord(w) ? 'kelime değil, 0' : pt + ' puan';
    const body = `<span class="w ${r === role ? 'me' : 'you'} ${bad ? 'struck' : ''}">${esc(w || '–')}</span><span class="p">${note}</span>`;
    return r === o && w && valid(w, v.letter) && !rdy ? `<button data-i="${i}" aria-pressed="${bad}">${body}</button>` : body;
  };
  if (!paint('rev' + JSON.stringify([v.rid, v.ans, v.dis, v.pts, v.ready, mine, rdy]), `
    <h2>${v.no}. tur: ${v.letter} harfi</h2>${scoreBox(v)}
    <div class="sheet"><table><thead><tr><th></th><th class="me">${esc(v.names[role])} +${sum(v.pts[role])}</th><th class="you">${esc(v.names[o])} +${sum(v.pts[o])}</th></tr></thead>
    <tbody>${v.cfg.cats.map((c, i) => `<tr><td>${esc(c)}</td><td>${cell(role, i)}</td><td>${cell(o, i)}</td></tr>`).join('')}</tbody></table></div>
    <p class="soft">${esc(v.names[o])} uydurmuşsa cevabına dokunup itiraz et. Geri almak için tekrar dokun.</p>
    <button class="main" id="nx">${rdy ? `${esc(v.names[o])} bekleniyor (vazgeç)` : v.no >= v.cfg.rounds ? 'Sonucu gör' : 'Sonraki tura hazırım'}</button>
    ${v.ready[o] && !rdy ? `<p class="soft" style="margin-top:8px">${esc(v.names[o])} hazır, seni bekliyor.</p>` : ''}`)) return;
  const sync = () => { persist(); push(); role === 'h' ? hostTick(true) : render(); };
  on('td button', e => { const i = +e.dataset.i; me.dis = me.dis.includes(i) ? me.dis.filter(x => x !== i) : [...me.dis, i]; sync(); });
  on('#nx', () => { me.ready = rdy ? 0 : v.rid; sync(); });
}

function final(v, o) {
  const a = v.tot[role], b = v.tot[o];
  if (!paint('fin' + v.rid + JSON.stringify(v.names), `
    <h1 class="pop ${a >= b ? 'me' : 'you'}">${a === b ? 'Berabere!' : a > b ? 'Kazandın!' : `${esc(v.names[o])} kazandı`}</h1>${scoreBox(v)}
    <div class="sheet"><table><thead><tr><th>Harf</th><th class="me">${esc(v.names[role])}</th><th class="you">${esc(v.names[o])}</th></tr></thead>
    <tbody>${v.hist.map(x => `<tr><td>${x.letter}</td><td>${x[role]}</td><td>${x[o]}</td></tr>`).join('')}</tbody></table></div>
    ${role === 'h' ? '<div class="row"><button class="main" id="ag">Tekrar oyna</button><button id="set">Ayarları değiştir</button></div>' : `<p class="soft">Yeni oyunu ${esc(v.names.h)} başlatabilir.</p>`}
    <p></p><button id="x">Odadan çık</button>`)) return;
  on('#x', leave); on('#ag', newGame); on('#set', () => { S.phase = 'lobby'; S.hist = []; hostTick(true); });
}

/* ---------- Açılış: sayfa yenilendiyse kaldığı yerden ---------- */
const old = load('oda');
if (old && location.hash.slice(1).toUpperCase() === old.code) { me = old.me; S = old.S; enter(old.code, old.role); }
else home();
addEventListener('hashchange', () => { if (location.hash.slice(1).toUpperCase() !== code) location.reload(); });
