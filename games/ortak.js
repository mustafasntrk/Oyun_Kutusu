/* Oyunların ortak iskeletleri: quiz (ilk bilen kazanır) ve turnGame (tahta / sıra oyunları). */
'use strict';
const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' sn';
/* Dosyayı bir kez indir, hata olursa sonra yeniden dene */
const once = f => { let p; return () => p ||= f().catch(e => { p = null; throw e; }); };
const getJson = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json(); });

/* ---------- Bilgi yarışı ----------
   d: ready, loaded(), make(S) -> { c, opts }, ask, media(q) -> element, label(opt, q), item(kayıt)
   Süre her telefonun kendi ekranında ölçülür, böylece yavaş bağlantı haksızlık yaratmaz. */
const quiz = (key, d) => {
  const COUNT_MS = 3500, SHOW_MS = 3000, WAIT_MS = 800;
  const right = (S, p) => !!p && S.q.opts[p.i] === S.q.c;
  let at = 0, atRid = -1;
  function next(S) {
    S.q = d.make(S, S.cfg[key]);
    S.res = null; S.hit = 0; S.rid++; S.no++; S.phase = 'ask'; S.end = Date.now() + S.cfg[key].secs * 1000;
  }
  function settle(S, a, b, now) {
    const h = right(S, a.pick), g = right(S, b.pick);
    const win = h && g ? (a.pick.ms <= b.pick.ms ? 'h' : 'g') : h ? 'h' : g ? 'g' : null;
    S.res = { win, h: a.pick, g: b.pick };
    S.hist.push({ q: d.keep ? d.keep(S.q) : S.q.c, win, ms: win ? (win === 'h' ? a : b).pick.ms : 0 });
    S.phase = 'show'; S.end = now + SHOW_MS;
  }
  function ask(v, o) {
    if (!d.loaded()) { d.ready().then(render, () => {}); paint('hl', '<h2>Yükleniyor…</h2>'); return; }
    const show = v.phase === 'show', pick = v.rid === me.rid ? me.pick : null, q = v.q;
    if (atRid !== v.rid) { atRid = v.rid; at = performance.now(); }
    const chosen = pick ? q.opts[pick.i] : null, good = chosen === q.c;
    let msg = d.ask(q), cls = '';
    if (show) {
      const r = v.res;
      if (r.win === role) { msg = `Puan senin! ${sec(r[role].ms)}`; cls = 'me'; }
      else if (r.win) { msg = good ? `${v.names[o]} ${sec(Math.max(100, pick.ms - r[o].ms))} daha hızlıydı` : `${v.names[o]} bildi: ${sec(r[o].ms)}`; cls = 'you'; }
      else msg = `Kimse bilemedi, doğrusu ${d.label(q.c, q)}`;
    } else if (pick) { msg = good ? 'Doğru!' : `Yanlış! Şimdi ${v.names[o]} bilebilir`; cls = good ? 'me' : 'you'; }
    if (!paint(key + '|' + JSON.stringify([v.rid, show, pick, v.tot]), `
      <div class="bar"><div class="mini"><b class="me">${v.tot[role]}</b> – <b class="you">${v.tot[o]}</b></div><div id="inf">Soru ${v.no}/${v.cfg.count}</div><div class="time" aria-hidden="true"></div></div>
      <div class="media"></div>
      <p class="msg ${cls}" role="status">${esc(msg)}</p>
      <div class="opts">${q.opts.map((id, i) => {
        const c = (show || good) && id === q.c ? 'ok' : id === chosen ? 'no' : '';
        return `<button class="opt ${c}" data-i="${i}" ${show || pick ? 'disabled' : ''}>${esc(d.label(id, q))}</button>`; }).join('')}</div>`)) return;
    $('.media').append(d.media(q));
    on('.opt', e => {
      if (me.rid !== v.rid || me.pick) return;
      me.pick = { i: +e.dataset.i, ms: Math.round(performance.now() - at) }; changed();
    });
  }
  Games[key] = {
    title: d.title, desc: d.desc, color: d.color, icon: d.icon,
    cfg: { count: 10, secs: 10, ...d.cfg },
    setup: [...d.setup,
      { k: 'count', label: 'Soru sayısı', opts: [10, 20, 30].map(n => [n, n + ' soru']) },
      { k: 'secs', label: 'Soru süresi', opts: [5, 10, 15].map(n => [n, n + ' saniye']) }],
    rules: 'Üç şıktan doğruyu ilk seçen 1 puan alır. Tek hakkın var: yanlış seçersen o soruyu diğeri bilebilir.',
    ready: d.ready, live: ['count', 'ask'], fresh: () => ({ pick: null }),
    start(S) { S.rid++; S.phase = 'count'; S.end = Date.now() + COUNT_MS; S.q = S.res = null; },
    tick(S, a, b, now) {
      if (!d.loaded()) { d.ready().catch(() => {}); return; }
      if (S.phase === 'count' && now >= S.end) next(S);
      else if (S.phase === 'ask') {
        if ((right(S, a.pick) || right(S, b.pick)) && !S.hit) S.hit = now;
        if ((a.pick && b.pick) || (S.hit && now - S.hit > WAIT_MS) || now >= S.end + WAIT_MS) settle(S, a, b, now);
      } else if (S.phase === 'show' && now >= S.end) {
        if (S.no >= S.cfg[key].count) S.phase = 'over'; else next(S);
      }
    },
    pub: S => ({ q: S.q, res: S.res, hist: S.phase === 'final' ? S.hist : null,
      tot: { h: S.hist.filter(x => x.win === 'h').length, g: S.hist.filter(x => x.win === 'g').length } }),
    render(v, o) {
      if (v.phase === 'count') { d.ready().catch(() => {}); paint('count' + v.rid, '<div class="count"><h2>Hazır ol</h2><div class="big" aria-hidden="true">3</div><p class="soft">İlk bilen puanı alır.</p></div>'); }
      else ask(v, o);
    },
    clock(v, left) {
      if (v.phase === 'count') { const b = $('.count .big'), t = String(Math.max(1, Math.min(3, Math.ceil(left / 1000)))); if (b && b.textContent !== t) b.textContent = t; return; }
      const t = $('.time'); if (!t) return;
      const s = Math.ceil(left / 1000); t.textContent = v.phase === 'show' ? '' : s;
      $('.bar').classList.toggle('hurry', v.phase === 'ask' && s <= 3);
    },
    table(v) {
      if (!d.loaded()) { d.ready().then(() => { shown = null; render(); }, () => {}); return ''; }
      return `<div class="sheet"><table class="wide"><thead><tr><th>Soru</th><th>İlk bilen</th></tr></thead><tbody>${v.hist.map(x =>
        `<tr><td>${esc(d.item(x.q))}</td><td class="${x.win ? x.win === role ? 'me' : 'you' : 'soft'}">${x.win ? esc(v.names[x.win]) + ', ' + sec(x.ms) : 'kimse'}</td></tr>`).join('')}</tbody></table></div>`;
    }
  };
};
/* Yakındaki seçeneklerden iki yanlış şık; aynı soru havuz bitmeden gelmez */
const pickFresh = (S, bag, pool) => {
  S.seen ||= {}; const seen = S.seen[bag] ||= [];
  let left = pool.filter(c => !seen.includes(c.id));
  if (!left.length) { seen.length = 0; left = pool; }
  const c = mix(left)[0]; seen.push(c.id); return c;
};

/* ---------- Tahta oyunları ----------
   d.init(S, cfg) -> tahta; d.move(B, kim, hamle, S) -> false | { again } | { wait: ms } | { end: { h, g } }
   d.later(B) bekleme bitince; d.hide(B, faz) karşıya gösterilmeyecekleri siler; d.free(B) sıra beklemeden oynanabilir mi;
   d.over(S) oyun bitti mi; d.draw(v, o, benimSıram, B) -> html ([data-m] düğmeleri hamledir); d.bind(v) ek olaylar. */
const turnGame = (key, d) => {
  const begin = S => {
    S.first = other(S.first || 'g'); S.no++; S.rid++; S.phase = 'play'; S.end = 0;
    S.B = { turn: S.first, ...d.init(S, S.cfg[key]) };
  };
  const over = S => d.over ? d.over(S, S.cfg[key]) : S.no >= (S.cfg[key].rounds || 1);
  const send = m => { if (view?.phase === 'play') act('move', { rid: view.rid, m }); };
  Games[key] = {
    title: d.title, desc: d.desc, color: d.color, icon: d.icon, cfg: d.cfg || {}, setup: d.setup || [], rules: d.rules,
    live: ['play'], fresh: d.fresh || (() => ({})), start: begin,
    tick(S, a, b, now) {
      if (!S.end || now < S.end) return;
      if (S.phase === 'show') { if (over(S)) S.phase = 'over'; else begin(S); }
      else { S.end = 0; d.later(S.B); }
    },
    move(S, who, arg) {
      if (S.phase !== 'play' || S.end || !arg || arg.rid !== S.rid) return false;
      if (S.B.turn !== who && !d.free?.(S.B)) return false;
      const r = d.move(S.B, who, arg.m, S);
      if (!r) return false;
      if (r.end) { S.hist.push(r.end); S.phase = 'show'; S.end = Date.now() + (d.pause || 3500); }
      else if (r.wait) S.end = Date.now() + r.wait;
      else if (!r.again) S.B.turn = other(who);
      return true;
    },
    pub(S) {
      const t = r => sum(S.hist.map(x => x[r])) + (S.phase === 'play' && S.B.sc ? S.B.sc[r] : 0);
      return { B: S.phase === 'final' ? null : d.hide ? d.hide(S.B, S.phase) : S.B, last: S.hist.at(-1) || null, tot: { h: t('h'), g: t('g') } };
    },
    render(v, o) {
      const my = v.phase === 'play' && (v.B.turn === role || !!d.free?.(v.B)) && !v.left, L = v.last;
      if (!paint(key + '|' + JSON.stringify([v.rid, v.phase, v.B, v.tot, my, ui.key(key), me.fleet]), '')) return;
      const [msg, cls] = v.phase === 'show'
        ? d.result?.(v, o) || (L[role] === L[o] ? ['Berabere', ''] : L[role] > L[o] ? [d.setup?.some(f => f.k === 'rounds') ? 'Bu tur senin!' : 'Kazandın!', 'me'] : [`${v.names[o]} kazandı`, 'you'])
        : d.say?.(v, o, my) || (my ? ['Sıra sende', 'me'] : v.B.turn === role ? ['', ''] : [`Sıra: ${v.names[o]}`, 'you']);
      app.innerHTML = `<div class="bar"><div class="mini"><b class="me">${v.tot[role]}</b> – <b class="you">${v.tot[o]}</b></div>
        <div id="inf" class="${cls}" role="status">${esc(msg)}</div><div>${v.cfg.rounds ? `${v.no}/${v.cfg.rounds}` : ''}</div></div>${d.draw(v, o, my, v.B)}`;
      app.querySelectorAll('[data-m]').forEach(b => { if (!my) b.disabled = true; else b.onclick = () => { b.disabled = true; send(JSON.parse(b.dataset.m)); }; });
      d.bind?.(v, send);
    },
    table: () => ''
  };
};
/* Yalnızca bu ekranda duran küçük seçimler (ör. SOS'ta S mi O mu) */
const ui = { d: {}, key: k => ui.d[k], set(k, v) { ui.d[k] = v; render(); } };
const cls = r => r === role ? 'me' : 'you';
const roundsField = (a = [3, 5, 7]) => ({ k: 'rounds', label: 'Tur sayısı', opts: a.map(n => [n, n + ' tur']) });
/* Tahtada dizi arama: (x, y) noktasından d yönünde n aynı taş */
const lineOf = (c, W, H, n) => {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
    const t = c[y * W + x]; if (!t) continue;
    const ex = x + dx * (n - 1), ey = y + dy * (n - 1); if (ex < 0 || ex >= W || ey >= H) continue;
    const cells = Array.from({ length: n }, (_, i) => (y + dy * i) * W + x + dx * i);
    if (cells.every(i => c[i] === t)) return cells;
  }
  return null;
};
