/* Birlikte İzle: aynı YouTube videosu iki telefonda eş zamanlı.
   Ortak durum S.W: { k: yükleme no, id, on: oynuyor mu, pos: saniye, at: hakem saati, q: sıra, emo }.
   Her ekran kendi oynatıcısını bu duruma yaklaştırır; kullanıcının dokunuşları komut olarak hakeme gider. */
'use strict';
(() => {
  const EMO = ['❤️', '😂', '😮', '😢', '👏', '🔥'];
  const okId = s => typeof s === 'string' && /^[\w-]{11}$/.test(s);
  const secs = n => Number.isFinite(+n) ? Math.max(0, Math.min(1e6, +n)) : 0;
  const fmt = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  /* Linkten video kimliği ve başlangıç saniyesi */
  const parse = text => {
    const s = String(text || '').trim(); if (okId(s)) return { id: s, t: 0 };
    const m = s.match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\/\S+/i); if (!m) return null;
    let u; try { u = new URL(/^http/i.test(m[0]) ? m[0] : 'https://' + m[0]); } catch { return null; }
    const id = u.searchParams.get('v') || (/youtu\.be$/i.test(u.hostname) ? u.pathname.split('/')[1] : (u.pathname.match(/\/(?:shorts|live|embed|v)\/([^/]+)/) || [])[1]);
    if (!okId(id)) return null;
    const t = (u.searchParams.get('t') || u.searchParams.get('start') || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    return { id, t: t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0 };
  };
  const api = once(() => new Promise((ok, no) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/iframe_api' });
    s.onerror = () => { s.remove(); no(Error('youtube')); }; document.head.append(s);
  }));

  /* ---------- Bu ekranın oynatıcısı ---------- */
  let P = null, up = false, k = -1, ranAt = 0, cmdAt = 0, hold = 0, seekAt = 0, blocked = false, dragging = false, seen = -1, pausedAt = 0, comp = .15, check = 0, tune = 0, ds = [], gap = null, lastEmo = 0, making = false, fail = '';
  const now = () => Date.now();
  const where = v => v.W.pos + (v.W.on ? Math.max(0, hostNow() - v.W.at) / 1000 : 0); // olması gereken saniye
  const say = m => { hold = now() + 1500; act('move', m); };
  const drop = () => { try { P?.destroy(); } catch {} P = null; up = false; ds = []; gap = null; clearTimeout(tune); tune = 0; k = seen = -1; making = false; };

  async function make(v) {
    if (making || P) return; making = true; fail = '';
    try { await api(); } catch { making = false; fail = 'YouTube açılamadı. İnternetini kontrol edip tekrar dene.'; return info(); }
    const box = $('#yt'); making = false; if (!box || P) return;
    const el = document.createElement('div'); box.replaceChildren(el);
    P = new YT.Player(el, { width: 1920, height: 1080, playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { up = true; sync(view, true); },
        onStateChange: e => state(e.data),
        onAutoplayBlocked: () => { blocked = true; info(); },
        onError: e => {
          fail = { 2: 'Bu video linki geçersiz.', 100: 'Video bulunamadı ya da gizli.', 101: 'Bu video YouTube dışında oynatılamıyor. Başka bir video deneyin.' }[e.data === 150 ? 101 : e.data] || 'Video bu sayfada açılamadı. Başka bir video deneyin.';
          info();
        }
      } });
  }
  function state(s) {
    const v = view; if (v?.game !== 'izle' || !v.W?.id || k !== v.W.k) return;
    if (s === 1) {
      blocked = false; fail = ''; ranAt ||= now(); info();
      if (!v.W.on && now() - cmdAt > 1200 && now() > hold) say({ on: true, t: P.getCurrentTime() }); // videoya dokunup başlattı
      else sync(v, true);
    } else if (s === 2) {
      pausedAt = now();
      // Yalnızca kullanıcı durdurduysa ötekini de durdur; sekme gizlenince tarayıcının durdurması sayılmaz
      setTimeout(() => {
        const w = view; if (!P || !up || w?.game !== 'izle' || k !== w.W.k || !w.W.on || document.hidden) return;
        if (P.getPlayerState() === 2 && ranAt && now() - ranAt > 1500 && now() - cmdAt > 1200 && now() > hold) say({ on: false, t: P.getCurrentTime() });
      }, 450);
    } else if (s === 0) say({ end: k });
  }
  function sync(v, force) {
    if (!P || !up || !v?.W?.id) return;
    const W = v.W, t = where(v);
    if (k !== W.k) { // yeni video
      k = W.k; seen = W.v; hold = 0; ranAt = 0; fail = ''; blocked = false; cmdAt = now();
      ds = []; gap = null; steady(); check = 1; seekAt = now();
      W.on ? P.loadVideoById(W.id, t + comp) : P.cueVideoById(W.id, t);
      return info();
    }
    if (W.v !== seen) { seen = W.v; hold = cmdAt = seekAt = 0; } // yeni komut geldi: beklemeden uygula
    if (now() < hold && !force) return;
    const s = P.getPlayerState(), d = t - P.getCurrentTime();
    if (W.on) {
      if (s === 1) align(t, d);
      else if ((s === 2 || s === 5 || s === -1) && now() - cmdAt > 2500 && now() - pausedAt > 900) { cmdAt = now(); P.playVideo(); }
    } else if (s === 1 || s === 3) { if (now() - cmdAt > 300) { cmdAt = now(); P.pauseVideo(); } }
    else if (s === 2 && Math.abs(d) > .25 && now() - seekAt > 1000) { seekAt = cmdAt = now(); P.seekTo(t, true); }
    if (!W.on) { ds = []; gap = null; if (tune) steady(); }
  }
  /* İnce ayar: büyük fark sarma ile, küçük fark kısa süreli hız değişimiyle kapanır */
  const steady = () => { clearTimeout(tune); tune = 0; try { P.setPlaybackRate(1); } catch {} };
  function align(t, d) {
    if (tune || now() - seekAt < 1200 || now() - ranAt < 800) { ds = []; return; }
    ds.push(d); if (ds.length < 6) return;
    const m = [...ds].sort((a, b) => a - b)[ds.length >> 1]; ds = []; gap = m;
    if (check) { check = 0; if (Math.abs(m) < 2) comp = Math.max(0, Math.min(1.5, comp + m * .7)); } // sarmanın ne kadar geciktirdiğini öğren
    if (Math.abs(m) > .6) { seekAt = cmdAt = now(); check = 1; P.seekTo(t + comp, true); }
    else if (Math.abs(m) > .04) { P.setPlaybackRate(m > 0 ? 1.25 : .75); tune = setTimeout(() => { steady(); seekAt = now() - 700; }, Math.abs(m) / .25 * 1000); }
  }
  /* YouTube kaliteyi oynatıcının boyutuna göre seçer: oynatıcı 1920×1080 kurulur, ekrana küçültülerek sığdırılır */
  function fit() {
    const c = $('#cin'), y = $('#yt'); if (!c || !y || !c.clientWidth) return;
    const z = Math.min(c.clientWidth / 1920, c.clientHeight / 1080);
    y.style.transform = `translate(${(c.clientWidth - 1920 * z) / 2}px, ${(c.clientHeight - 1080 * z) / 2}px) scale(${z})`;
  }

  /* ---------- Ekran ---------- */
  function info() {
    const el = $('#ymsg'), v = view; if (!el || !v?.W) return;
    const st = up && P ? P.getPlayerState() : -1;
    const need = v.W.id && v.W.on && !fail && (blocked || (up && k === v.W.k && [-1, 2, 5].includes(st) && now() - cmdAt > 2000 && !document.hidden));
    const h = fail ? `<p class="err">${esc(fail)}</p>${v.W.id ? `<a class="btn" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${v.W.id}">YouTube'da aç</a>` : '<button id="again">Tekrar dene</button>'}`
      : need ? '<button class="main" id="tap">Videoyu başlatmak için dokun</button>' : '';
    if (el.innerHTML !== h && el.dataset.h !== h) {
      el.dataset.h = h; el.innerHTML = h;
      const a = $('#tap'), b = $('#again');
      if (a) a.onclick = () => { blocked = false; cmdAt = now(); P.seekTo(where(view), true); P.playVideo(); info(); };
      if (b) b.onclick = () => make(view);
    }
  }
  function add(now_) {
    const f = $('#yl'), p = parse(f.value), e = $('#yerr');
    if (!p) { e.textContent = f.value.trim() ? 'Bu bir YouTube linkine benzemiyor.' : 'Önce bir YouTube linki yapıştır.'; return; }
    e.textContent = ''; f.value = ''; f.blur(); say(now_ ? { load: p.id, t: p.t } : { add: p.id });
  }
  function screen(v, o) {
    if (paint('izle|', `<div id="inv"></div>
      <div class="cinema" id="cin"><div id="yt"></div><div id="emo" aria-hidden="true"></div></div>
      <div id="ymsg"></div>
      <div id="ctl"><div class="seek"><span id="cur">0:00</span><input type="range" id="sk" min="0" max="1" step="1" value="0" aria-label="Videoda ilerle"><span id="dur">0:00</span></div>
        <div class="row ctl"><button data-j="-10" aria-label="10 saniye geri">−10</button><button class="main" id="pp">Oynat</button><button data-j="10" aria-label="10 saniye ileri">+10</button>${document.fullscreenEnabled ? '<button id="fs">Tam ekran</button>' : ''}</div>
        <p class="soft" id="stat"></p>
        <div class="emos">${EMO.map((e, i) => `<button data-e="${i}" aria-label="Tepki ${e}">${e}</button>`).join('')}</div></div>
      <form class="sheet" id="yf"><label for="yl">YouTube linki</label><input id="yl" inputmode="url" autocomplete="off" placeholder="Linki buraya yapıştır">
        <p class="err" id="yerr" role="alert"></p>
        <div class="row"><button class="main" type="submit">Şimdi izle</button><button type="button" id="ya">Sıraya ekle</button></div>
        <p class="soft" style="margin:12px 0 0"><a href="https://www.youtube.com/" target="_blank" rel="noopener">YouTube'u aç</a>, videoda Paylaş'a dokunup linki kopyala, sonra buraya yapıştır.</p></form>
      <div id="yq"></div>
      <p class="soft">Sesli konuşurken kulaklık takın, yoksa videonun sesi karşıya da gider.</p>`)) {
      drop(); fail = ''; new ResizeObserver(fit).observe($('#cin')); lastEmo = v.W.emo?.n || 0;
      $('#yf').onsubmit = e => { e.preventDefault(); add(true); };
      on('#ya', () => add(false));
      on('#pp', () => {
        const W = view.W, t = up && P && k === W.k && ranAt && !fail ? P.getCurrentTime() : where(view);
        // dokunuş sırasında çağır ki telefon oynatmaya izin versin
        if (up && P && k === W.k) { cmdAt = now(); W.on ? P.pauseVideo() : P.playVideo(); }
        say({ on: !W.on, t: W.on ? t : where(view) });
      });
      on('[data-j]', e => say({ seek: Math.max(0, where(view) + +e.dataset.j) }));
      on('#fs', () => document.fullscreenElement ? document.exitFullscreen() : $('#cin').requestFullscreen().catch(() => {}));
      on('[data-e]', e => act('move', { emo: +e.dataset.e }));
      const sk = $('#sk');
      sk.oninput = () => { dragging = true; $('#cur').textContent = fmt(sk.value); };
      sk.onchange = () => { dragging = false; say({ seek: +sk.value }); };
    }
    const inv = invite(v), W = v.W;
    if ($('#inv').dataset.h !== inv) { $('#inv').dataset.h = inv; $('#inv').innerHTML = inv; bindInvite(); }
    $('#cin').hidden = $('#ctl').hidden = !W.id; fit();
    const pp = W.on ? 'Durdur' : 'Oynat'; if ($('#pp').textContent !== pp) $('#pp').textContent = pp;
    const q = W.q.length ? `<h3>Sırada</h3>${W.q.map((x, i) => `<div class="next"><img src="https://i.ytimg.com/vi/${x.id}/mqdefault.jpg" alt="${i + 1}. video"><span>${x.by === role ? 'Sen ekledin' : esc(v.names[x.by]) + ' ekledi'}</span><button data-p="${x.n}">İzle</button><button data-r="${x.n}" aria-label="Sıradan çıkar">Sil</button></div>`).join('')}` : '';
    if ($('#yq').dataset.h !== q) { $('#yq').dataset.h = q; $('#yq').innerHTML = q; on('[data-p]', e => say({ play: +e.dataset.p })); on('[data-r]', e => act('move', { rm: +e.dataset.r })); }
    if (W.emo && W.emo.n > lastEmo) {
      lastEmo = W.emo.n; const s = document.createElement('span'); s.textContent = EMO[W.emo.i]; s.style.left = 10 + Math.random() * 75 + '%';
      $('#emo').append(s); setTimeout(() => s.remove(), 2600);
    }
    if (W.id && !P) make(v);
  }

  const cur = W => W.on ? W.pos + (Date.now() - W.at) / 1000 : W.pos;
  const play = (W, id, t = 0) => { W.k++; W.id = id; W.pos = t; W.at = Date.now(); W.on = true; W.v++; };
  Games.izle = {
    title: 'Birlikte İzle', desc: 'YouTube videosunu aynı anda izleyin', color: '#c4161c', direct: true,
    icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>',
    cfg: {}, setup: [], rules: '', live: [], fresh: () => ({}), parse, fmt, table: () => '',
    start(S) { S.rid++; S.phase = 'watch'; S.end = 0; S.W ||= { k: 0, v: 0, id: null, on: false, pos: 0, at: 0, q: [], n: 0, emo: null }; S.W.pos = cur(S.W); S.W.on = false; S.W.v++; },
    tick() {},
    move(S, who, m) {
      const W = S.W; if (S.phase !== 'watch' || !m || typeof m !== 'object') return false;
      if ('load' in m) { if (!okId(m.load)) return false; play(W, m.load, secs(m.t)); }
      else if ('add' in m) {
        if (!okId(m.add) || W.q.length >= 30) return false;
        if (!W.id) play(W, m.add); else W.q.push({ id: m.add, by: who, n: ++W.n });
      } else if ('play' in m) { const i = W.q.findIndex(x => x.n === m.play); if (i < 0) return false; play(W, W.q.splice(i, 1)[0].id); }
      else if ('rm' in m) W.q = W.q.filter(x => x.n !== m.rm);
      else if ('end' in m) { if (m.end !== W.k) return false; if (W.q.length) play(W, W.q.shift().id); else { W.on = false; W.pos = 0; W.v++; } }
      else if (typeof m.on === 'boolean') { if (!W.id) return false; W.pos = secs(m.t); W.at = Date.now(); W.on = m.on; W.v++; }
      else if ('seek' in m) { if (!W.id) return false; W.pos = secs(m.seek); W.at = Date.now(); W.v++; }
      else if (int(m.emo, EMO.length)) W.emo = { i: m.emo, n: (W.emo?.n || 0) + 1 };
      else return false;
      return true;
    },
    pub: S => ({ W: { ...S.W }, tot: { h: 0, g: 0 } }),
    render: screen,
    clock(v) {
      if (!v.W || !$('#sk')) return;
      const t = where(v), n = now();
      ping(); sync(v);
      if (n - (this.last || 0) < 400) return; this.last = n; info();
      const ql = { hd2160: '4K', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p', tiny: '144p' }[up && P?.getPlaybackQuality?.()] || '';
      const st = v.W.on && ranAt ? [gap === null ? 'Eşitleniyor…' : Math.abs(gap) <= .08 ? 'Eş zamanlı' : 'İnce ayar yapılıyor', ql].filter(Boolean).join(', ') : '';
      if ($('#stat').textContent !== st) $('#stat').textContent = st;
      const D = up && P?.getDuration?.() || 0, sk = $('#sk');
      if (D && +sk.max !== Math.floor(D)) { sk.max = Math.floor(D); $('#dur').textContent = fmt(D); }
      if (!dragging) { const x = D ? Math.min(t, D) : t; sk.value = x; $('#cur').textContent = fmt(x); }
    },
    leave: drop
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cmdAt = 0; });
})();
