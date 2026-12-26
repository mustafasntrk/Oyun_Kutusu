/* Hangi Ülke: haritada boyanan ülkeyi üç şıktan ilk bilen puanı alır.
   Süre her telefonun kendi ekranında ölçülür, böylece yavaş bağlantı haksızlık yaratmaz. */
'use strict';
(() => {
  const COUNT_MS = 3500, SHOW_MS = 3200, WAIT_MS = 800;
  let map = null, loading = null, svg = null;
  const ready = () => loading ||= fetch('games/harita.json').then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(m => { m.by = Object.fromEntries(m.c.map(c => [c.id, c])); map = m; }).catch(e => { loading = null; throw e; });
  const name = id => map?.by[id]?.n || '…';
  const mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function question(S) {
    const pool = map.c.filter(c => S.cfg.harita.level === 'hepsi' || c.e);
    S.seen ||= [];
    let left = pool.filter(c => !S.seen.includes(c.id));
    if (!left.length) { S.seen = []; left = pool; }
    const c = mix(left)[0]; S.seen.push(c.id);
    // yanlış şıklar önce komşu bölgeden gelsin
    const near = [x => x.s === c.s, x => x.r === c.r, () => true].flatMap(f => mix(pool.filter(x => x !== c && f(x))));
    const wrong = [...new Set(near)].slice(0, 2);
    S.q = { c: c.id, opts: mix([c, ...wrong]).map(x => x.id) };
    S.res = null; S.hit = 0; S.rid++; S.no++; S.phase = 'ask'; S.end = Date.now() + S.cfg.harita.secs * 1000;
  }
  function settle(S, a, b, now) {
    const ok = p => p && S.q.opts[p.i] === S.q.c;
    const h = ok(a.pick), g = ok(b.pick);
    const win = h && g ? (a.pick.ms <= b.pick.ms ? 'h' : 'g') : h ? 'h' : g ? 'g' : null;
    S.res = { win, h: a.pick, g: b.pick };
    S.hist.push({ c: S.q.c, win, ms: win ? (win === 'h' ? a : b).pick.ms : 0 });
    S.phase = 'show'; S.end = now + SHOW_MS;
  }

  function draw(id) {
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Dünya haritası, sorulan ülke boyalı');
      svg.innerHTML = `<path d="${map.bg}"/>${map.c.map(c => `<path data-c="${c.id}" d="${c.d}"/>`).join('')}<circle/>`;
    }
    const [x0, y0, x1, y1] = map.by[id].b, A = 4 / 3, w = x1 - x0, h = y1 - y0;
    const least = map.by[id].r === 'Oceania' && Math.max(w, h) < 60 ? 1100 : 330; // ıssız adada çevre de görünsün
    const vw = Math.min(Math.max(w * 2.6, h * 2.6 * A, least), map.h * A), vh = vw / A;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    svg.setAttribute('viewBox', [clamp(cx - vw / 2, 0, map.w - vw), clamp(cy - vh / 2, 0, map.h - vh), vw, vh].map(n => n.toFixed(1)).join(' '));
    svg.querySelectorAll('.hit').forEach(p => p.classList.remove('hit'));
    const p = svg.querySelector(`[data-c="${id}"]`); p.classList.add('hit');
    const ring = svg.querySelector('circle'); svg.insertBefore(p, ring);
    ring.setAttribute('cx', cx); ring.setAttribute('cy', cy);
    ring.setAttribute('r', Math.max(w, h) < vw * .07 ? vw * .06 : 0); // küçük ülkeyi halkayla göster
    return svg;
  }

  let at = 0, atRid = -1;
  function ask(v, o) {
    if (!map) { ready().then(render, () => {}); paint('hl', '<h2>Harita yükleniyor…</h2>'); return; }
    const show = v.phase === 'show', pick = v.rid === me.rid ? me.pick : null, q = v.q;
    if (atRid !== v.rid) { atRid = v.rid; at = performance.now(); }
    const chosen = pick ? q.opts[pick.i] : null, right = chosen === q.c;
    const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' sn';
    let msg = 'Boyalı ülke hangisi?', cls = '';
    if (show) {
      const r = v.res;
      if (r.win === role) { msg = `Puan senin! ${sec(r[role].ms)}`; cls = 'me'; }
      else if (r.win) { msg = right ? `${v.names[o]} ${sec(Math.max(100, pick.ms - r[o].ms))} daha hızlıydı` : `${v.names[o]} bildi: ${sec(r[o].ms)}`; cls = 'you'; }
      else msg = `Kimse bilemedi, doğrusu ${name(q.c)}`;
    } else if (pick) { msg = right ? 'Doğru!' : `Yanlış! Şimdi ${v.names[o]} bilebilir`; cls = right ? 'me' : 'you'; }
    if (!paint('harita|' + JSON.stringify([v.rid, show, pick, v.tot]), `
      <div class="bar"><div class="mini"><b class="me">${v.tot[role]}</b> – <b class="you">${v.tot[o]}</b></div><div id="inf">Soru ${v.no}/${v.cfg.count}</div><div class="time" aria-hidden="true"></div></div>
      <div class="map"></div>
      <p class="msg ${cls}" role="status">${esc(msg)}</p>
      <div class="opts">${q.opts.map((id, i) => {
        const c = (show || right) && id === q.c ? 'ok' : id === chosen ? 'no' : '';
        return `<button class="opt ${c}" data-i="${i}" ${show || pick ? 'disabled' : ''}>${esc(name(id))}</button>`; }).join('')}</div>`)) return;
    $('.map').append(draw(q.c));
    on('.opt', e => {
      if (me.rid !== v.rid || me.pick) return;
      me.pick = { i: +e.dataset.i, ms: Math.round(performance.now() - at) }; changed();
    });
  }

  Games.harita = {
    title: 'Hangi Ülke?', desc: 'Haritada boyalı ülkeyi ilk bilen kazanır', color: '#0f7a5c',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>',
    cfg: { count: 10, secs: 10, level: 'kolay' },
    setup: [
      { k: 'level', label: 'Ülkeler', opts: [['kolay', 'Bilinen ülkeler'], ['hepsi', 'Bütün dünya']] },
      { k: 'count', label: 'Soru sayısı', opts: [10, 20, 30].map(n => [n, n + ' soru']) },
      { k: 'secs', label: 'Soru süresi', opts: [5, 10, 15].map(n => [n, n + ' saniye']) }
    ],
    rules: 'Üç şıktan doğruyu ilk seçen 1 puan alır. Tek hakkın var: yanlış seçersen o soruyu diğeri bilebilir.',
    ready, live: ['count', 'ask'],
    fresh: () => ({ pick: null }),
    start(S) { S.rid++; S.phase = 'count'; S.end = Date.now() + COUNT_MS; S.q = S.res = null; },
    tick(S, a, b, now) {
      if (!map) { ready().catch(() => {}); return; }
      if (S.phase === 'count' && now >= S.end) question(S);
      else if (S.phase === 'ask') {
        const ok = p => p && S.q.opts[p.i] === S.q.c;
        if ((ok(a.pick) || ok(b.pick)) && !S.hit) S.hit = now;
        if ((a.pick && b.pick) || (S.hit && now - S.hit > WAIT_MS) || now >= S.end + WAIT_MS) settle(S, a, b, now);
      } else if (S.phase === 'show' && now >= S.end) {
        if (S.no >= S.cfg.harita.count) S.phase = 'over'; else question(S);
      }
    },
    pub: S => ({ q: S.q, res: S.res, hist: S.phase === 'final' ? S.hist : null,
      tot: { h: S.hist.filter(x => x.win === 'h').length, g: S.hist.filter(x => x.win === 'g').length } }),
    render(v, o) {
      if (v.phase === 'count') { ready().catch(() => {}); paint('count' + v.rid, '<div class="count"><h2>Hazır ol</h2><div class="big" aria-hidden="true">3</div><p class="soft">Boyalı ülkeyi ilk bilen puanı alır.</p></div>'); }
      else ask(v, o);
    },
    clock(v, left) {
      if (v.phase === 'count') { const b = $('.count .big'), t = String(Math.max(1, Math.min(3, Math.ceil(left / 1000)))); if (b && b.textContent !== t) b.textContent = t; return; }
      const t = $('.time'); if (!t) return;
      const s = Math.ceil(left / 1000); t.textContent = v.phase === 'show' ? '' : s;
      $('.bar').classList.toggle('hurry', v.phase === 'ask' && s <= 3);
    },
    table: (v, o) => { if (!map) { ready().then(() => { shown = null; render(); }, () => {}); return ''; }
      return `<div class="sheet"><table class="wide"><thead><tr><th>Ülke</th><th>İlk bilen</th></tr></thead><tbody>${v.hist.map(x =>
        `<tr><td>${esc(name(x.c))}</td><td class="${x.win ? x.win === role ? 'me' : 'you' : 'soft'}">${x.win ? esc(v.names[x.win]) + ', ' + (x.ms / 1000).toFixed(1).replace('.', ',') + ' sn' : 'kimse'}</td></tr>`).join('')}</tbody></table></div>`; }
  };
})();
