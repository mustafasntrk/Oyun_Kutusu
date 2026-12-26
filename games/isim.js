/* isiM şehiR */
'use strict';
(() => {
  const LETTERS = [...'ABCÇDEFGHİKLMNOPRSŞTUVYZ'];
  const CATS = ['İsim', 'Şehir', 'Ülke', 'Hayvan', 'Bitki', 'Eşya', 'Yemek', 'Meslek', 'Ünlü', 'Film veya dizi', 'Marka', 'Renk'];
  const COUNT_MS = 3500, GRACE_MS = 10000, COLLECT_MS = 6000;

  const up = s => s.trim().toLocaleUpperCase('tr');
  const dotless = c => c === 'I' ? 'İ' : c;
  const startsOk = (w, L) => !!w && !!w.trim() && dotless([...up(w)][0]) === dotless(L);
  const norm = w => up(w).replace(/[Iİ]/g, 'I').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
  /* Tek harf ya da aynı harfin tekrarı ("A", "aaa") kelime sayılmaz */
  const isWord = w => new Set([...norm(w || '')]).size > 1;
  const valid = (w, L) => startsOk(w, L) && isWord(w);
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
  const points = (S, a, b) => score(S.cfg.isim.cats, S.letter,
    { h: a.sub || a.done ? a.draft : [], g: b.sub || b.done ? b.draft : [] }, { h: a.dis, g: b.dis });

  function nextRound(S) {
    S.used ||= [];
    let pool = LETTERS.filter(l => !S.used.includes(l));
    if (!pool.length) { S.used = []; pool = LETTERS; }
    S.letter = pool[Math.floor(Math.random() * pool.length)]; S.used.push(S.letter);
    S.rid++; S.no++; S.phase = 'count'; S.end = Date.now() + COUNT_MS; S.grace = false;
  }

  function btn() {
    const b = $('#done'); if (!b) return;
    const all = me.draft?.length && me.draft.every(x => valid(x, view.letter));
    b.disabled = !!(me.done || me.sub || !all);
    b.textContent = me.done ? 'Bitirdin' : all ? 'Bitirdim' : 'Bitirmek için hepsine kelime yaz';
  }
  function play(v, o) {
    const n = v.cfg.cats.length;
    if (paint('play' + v.rid, `
      <div class="bar"><div class="letter pop" aria-label="Harf ${v.letter}">${v.letter}</div><div id="inf"></div><div class="time" aria-hidden="true"></div></div>
      <form class="sheet">${v.cfg.cats.map((c, i) => `<div class="field"><label for="f${i}">${esc(c)}</label>
        <input id="f${i}" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="${i < n - 1 ? 'next' : 'done'}" value="${esc(me.draft?.[i])}"><small hidden></small></div>`).join('')}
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
        x.oninput = () => { if (me.done || me.sub || !me.draft) return; me.draft[i] = x.value; persist(); check(); btn(); };
        x.onblur = x.onfocus = check;
        x.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ins[i + 1] ? ins[i + 1].focus() : x.blur(); } };
      });
      app.querySelector('form').onsubmit = e => e.preventDefault();
      on('#done', () => { me.done = true; changed(); });
      check(); if (!me.done) ins[0].focus({ preventScroll: true });
    }
    btn();
    const ended = v.phase === 'collect' || me.done || me.sub;
    app.querySelectorAll('input').forEach(x => { x.disabled = !!ended; });
    const inf = v.phase === 'collect' ? 'Süre doldu, cevaplar toplanıyor'
      : v.done[o] ? `${v.names[o]} bitirdi, acele et!` : me.done ? `${v.names[o]} hâlâ yazıyor` : `${v.no}. tur, ${v.cfg.rounds} turdan`;
    if ($('#inf').textContent !== inf) $('#inf').textContent = inf;
  }
  function review(v, o) {
    const same = v.rid === me.rid, dis = same ? me.dis : [], rdy = same && me.ready === v.rid;
    const cell = (r, i) => {
      const w = v.ans[r]?.[i]?.trim(), bad = v.dis[other(r)].includes(i) || (r === o && dis.includes(i));
      const note = !w ? 'boş' : bad ? 'itiraz edildi, 0' : !startsOk(w, v.letter) ? 'harf yanlış, 0' : !isWord(w) ? 'kelime değil, 0' : v.pts[r][i] + ' puan';
      const body = `<span class="w ${r === role ? 'me' : 'you'} ${bad ? 'struck' : ''}">${esc(w || '–')}</span><span class="p">${note}</span>`;
      return r === o && w && valid(w, v.letter) && !rdy ? `<button data-i="${i}" aria-pressed="${bad}">${body}</button>` : body;
    };
    if (!paint('review|' + JSON.stringify([v.rid, v.ans, v.dis, v.pts, v.ready, dis, rdy]), `
      <h2>${v.no}. tur: ${v.letter} harfi</h2>${scoreBox(v)}
      <div class="sheet"><table><thead><tr><th></th><th class="me">${esc(v.names[role])} +${sum(v.pts[role])}</th><th class="you">${esc(v.names[o])} +${sum(v.pts[o])}</th></tr></thead>
      <tbody>${v.cfg.cats.map((c, i) => `<tr><td>${esc(c)}</td><td>${cell(role, i)}</td><td>${cell(o, i)}</td></tr>`).join('')}</tbody></table></div>
      <p class="soft">${esc(v.names[o])} uydurmuşsa cevabına dokunup itiraz et. Geri almak için tekrar dokun.</p>
      <button class="main" id="nx">${rdy ? `${esc(v.names[o])} bekleniyor (vazgeç)` : v.no >= v.cfg.rounds ? 'Sonucu gör' : 'Sonraki tura hazırım'}</button>
      ${v.ready[o] && !rdy ? `<p class="soft" style="margin-top:8px">${esc(v.names[o])} hazır, seni bekliyor.</p>` : ''}`)) return;
    on('td button', e => { const i = +e.dataset.i; me.dis = me.dis.includes(i) ? me.dis.filter(x => x !== i) : [...me.dis, i]; changed(); });
    on('#nx', () => { me.ready = rdy ? 0 : v.rid; changed(); });
  }

  Games.isim = {
    title: 'isiM şehiR', desc: 'Aynı harf, önce bitiren sıkıştırır', color: '#2438a8', icon: 'A',
    cfg: { secs: 90, rounds: 5, cats: ['İsim', 'Şehir', 'Ülke', 'Hayvan', 'Bitki', 'Eşya'] },
    setup: [
      { k: 'secs', label: 'Süre', opts: [60, 90, 120, 180].map(s => [s, s + ' saniye']) },
      { k: 'rounds', label: 'Tur sayısı', opts: [3, 5, 8, 12].map(s => [s, s + ' tur']) },
      { k: 'cats', label: 'Kategoriler', multi: true, min: 3, opts: CATS.map(c => [c, c]) }
    ],
    rules: 'Farklı cevap 10, aynı cevap 5, yalnızca biriniz bulduysa 20 puan. Biri bitirince diğerine 10 saniye kalır.',
    live: ['count', 'play'],
    fresh: v => ({ draft: v.cfg.cats.map(() => ''), done: false, sub: false, dis: [], ready: 0 }),
    onView: v => { if (['collect', 'review'].includes(v.phase) && !me.sub) return me.sub = true; },
    start: nextRound,
    tick(S, a, b, now) {
      if (S.phase === 'count' && now >= S.end) { S.phase = 'play'; S.end = now + S.cfg.isim.secs * 1000; }
      else if (S.phase === 'play') {
        if ((a.done || b.done) && !S.grace) { S.grace = true; S.end = Math.min(S.end, now + GRACE_MS); }
        if ((a.done && b.done) || now >= S.end) { S.phase = 'collect'; S.end = now + COLLECT_MS; }
      } else if (S.phase === 'collect') {
        if (((a.sub || a.done) && (b.sub || b.done)) || now >= S.end) { S.phase = 'review'; S.end = 0; }
      } else if (S.phase === 'review' && a.ready === S.rid && b.ready === S.rid) {
        const p = points(S, a, b);
        S.hist.push({ letter: S.letter, h: sum(p.h), g: sum(p.g) });
        if (S.no >= S.cfg.isim.rounds) S.phase = 'over'; else nextRound(S);
      }
    },
    pub(S, a, b) {
      const show = S.phase === 'review', pts = show ? points(S, a, b) : null;
      const tot = r => sum(S.hist.map(x => x[r])) + (pts ? sum(pts[r]) : 0);
      return {
        letter: S.phase === 'count' ? null : S.letter, done: { h: !!a.done, g: !!b.done }, ready: { h: a.ready === S.rid, g: b.ready === S.rid },
        ans: show ? { h: a.draft, g: b.sub || b.done ? b.draft : [] } : null, dis: { h: a.dis, g: b.dis }, pts, tot: { h: tot('h'), g: tot('g') }, hist: S.hist
      };
    },
    render(v, o) {
      if (v.phase === 'count') paint('count' + v.rid, `<div class="count"><h2>${v.no}. tur</h2><div class="big" aria-hidden="true">?</div><p class="soft">Harf geliyor…</p></div>`);
      else if (v.phase === 'review') review(v, o); else play(v, o);
    },
    clock(v, left) {
      if (v.phase === 'count') { const b = $('.count .big'), t = String(Math.min(3, Math.ceil(left / 1000)) || '?'); if (b && b.textContent !== t) b.textContent = t; }
      const t = $('.time'); if (!t) return;
      const s = v.phase === 'collect' ? 0 : Math.ceil(left / 1000);
      t.textContent = s; $('.bar').classList.toggle('hurry', s <= 10);
    },
    table: (v, o) => `<div class="sheet"><table><thead><tr><th>Harf</th><th class="me">${esc(v.names[role])}</th><th class="you">${esc(v.names[o])}</th></tr></thead>
      <tbody>${v.hist.map(x => `<tr><td>${esc(x.letter)}</td><td>${x[role]}</td><td>${x[o]}</td></tr>`).join('')}</tbody></table></div>`
  };
})();
