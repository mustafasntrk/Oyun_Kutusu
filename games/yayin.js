/* Ekran Paylaş: biri bilgisayarındaki sekmeyi ya da ekranı görüntü ve sesiyle diğerine aktarır.
   WebRTC ile cihazdan cihaza gider. Teklifi yayını yapan verir, el sıkışma odanın şifreli mesajlarıyla taşınır. */
'use strict';
const stereo = sdp => { // Opus sesi stereo ve yüksek bit hızında olsun
  const pt = (sdp.match(/a=rtpmap:(\d+) opus\/48000/i) || [])[1]; if (!pt) return sdp;
  return sdp.replace(new RegExp(`(a=fmtp:${pt} )([^\\r\\n]*)`), (_, a, b) => a + b.split(';').filter(x => !/^(stereo|sprop-stereo|maxaveragebitrate)=/.test(x.trim())).concat('stereo=1', 'sprop-stereo=1', 'maxaveragebitrate=192000').join(';'));
};
const Cast = {
  me: Math.random().toString(36).slice(2), stream: null, remote: null, peer: null, pc: null, key: null, sdp: null, live: false, lost: 0, since: 0, fails: 0, err: '', open: false, stat: '', win: null, yt: null, cn: 0,
  get can() { return !!navigator.mediaDevices?.getDisplayMedia; },
  async start() {
    if (this.stream || this.asking) return; this.err = ''; this.asking = true;
    let st;
    try {
      st = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 60 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include' });
    } catch (e) { this.err = e.name === 'NotAllowedError' ? 'Paylaşım başlatılmadı. Tekrar deneyip bir sekme seç.' : 'Bu tarayıcı ekran paylaşamadı. Chrome ile dene.'; }
    this.asking = false; if (!st) return;
    this.adopt(st);
  },
  adopt(st) {
    if (!this.open || !room) { st.getTracks().forEach(t => t.stop()); return false; }
    this.hang(); this.stream = st; this.fails = 0; this.cn = view?.Y?.n || 0;
    const v = st.getVideoTracks()[0]; v.contentHint = 'motion'; v.addEventListener('ended', () => this.stop());
    if (this.win && !this.win.closed && view?.Y?.id) this.win.ctl.load(view.Y.id, view.Y.c.filter(c => c.id).at(-1)?.t || 0);
    push(); this.tick(); return true;
  },
  /* Oynatıcı penceresinden gelen durum */
  fromPlayer(s, end) {
    const o = this.yt; this.yt = { ...s, at: Date.now() };
    if (!o || o.on !== s.on || o.id !== s.id || o.d !== s.d || o.bad !== s.bad || Math.abs(this.pos(o) - s.t) > 1.5) push();
    if (end && s.id) act('move', { end: s.id });
  },
  pos: y => Math.min(y.d || 1e9, y.t + (y.on ? (Date.now() - y.at) / 1000 : 0)),
  /* Ortak kumandadan gelen yeni komutları oynatıcıya uygula */
  apply(Y) {
    if (!this.stream || !this.win || this.win.closed || !Y) return;
    for (const c of Y.c) if (c.n > this.cn) { this.cn = c.n; if (c.id) this.win.ctl.load(c.id, c.t); else if ('on' in c) this.win.ctl.on(c.on); else this.win.ctl.seek(c.seek); }
  },
  stop() { const s = this.stream; this.stream = null; s?.getTracks().forEach(t => t.stop()); try { this.win?.close(); } catch {} this.win = this.yt = null; this.hang(); push(); },
  hang() {
    const pc = this.pc; this.pc = null; this.key = this.sdp = null; this.live = false; this.lost = 0; this.remote = null; this.stat = '';
    if (pc) { pc.onconnectionstatechange = pc.ontrack = null; pc.close(); }
  },
  make(key) {
    this.hang(); const pc = this.pc = new RTCPeerConnection({ iceServers: Voice.ice }); this.key = key; this.since = Date.now();
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return; const s = pc.connectionState;
      if (s === 'connected') { this.live = true; this.lost = 0; this.fails = 0; }
      else if (s === 'failed' || s === 'disconnected') { this.live = false; this.lost ||= Date.now(); }
    };
    return pc;
  },
  async publish(pc, d) {
    await pc.setLocalDescription({ type: d.type, sdp: stereo(d.sdp) });
    await new Promise(ok => {
      if (pc.iceGatheringState === 'complete') return ok();
      pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok()); setTimeout(ok, 2500);
    });
    if (pc === this.pc) { this.sdp = pc.localDescription.sdp; push(); }
  },
  payload() { return this.open || this.stream ? { id: this.me, open: this.open, on: !!this.stream, key: this.key, sdp: this.live ? null : this.sdp, yt: this.stream && this.win && this.yt ? { ...this.yt, t: this.pos(this.yt), at: 0 } : null } : null; },
  async offer() {
    const pc = this.make(Math.random().toString(36).slice(2));
    for (const t of this.stream.getTracks()) {
      const s = pc.addTrack(t, this.stream); if (t.kind !== 'video') continue;
      const p = s.getParameters(); p.degradationPreference = 'maintain-resolution'; p.encodings = p.encodings?.length ? p.encodings : [{}]; p.encodings[0].maxBitrate = 8e6;
      s.setParameters(p).catch(() => {});
    }
    await this.publish(pc, await pc.createOffer());
  },
  async got(p) {
    this.peer = p && typeof p === 'object' ? p : null; if (p?.yt) p.yt.at = Date.now();
    try {
      if (this.stream) {
        if (this.pc && p?.sdp && p.key === this.key && this.pc.signalingState === 'have-local-offer') await this.pc.setRemoteDescription({ type: 'answer', sdp: stereo(p.sdp) });
      } else if (this.open && p?.on && p.sdp && p.key !== this.seen) {
        this.seen = p.key; const pc = this.make(p.key);
        pc.ontrack = e => { this.remote = e.streams[0]; e.receiver.playoutDelayHint = .15; };
        await pc.setRemoteDescription({ type: 'offer', sdp: p.sdp });
        await this.publish(pc, await pc.createAnswer());
      } else if (!p?.on && this.pc) this.hang();
    } catch (e) { console.warn('yayın', e); this.lost ||= Date.now() - 4000; }
    this.tick();
  },
  tick() {
    if (!this.stream) return;
    const n = Date.now(), dead = this.pc && ((this.lost && n - this.lost > 5000) || (!this.live && n - this.since > 20000));
    if (!this.peer?.open || (this.peer.on && this.peer.id < this.me)) { if (this.peer?.on) return this.stop(); if (this.pc && !this.peer?.open) this.hang(); return; }
    if (dead) this.fails++;
    if (!this.pc || dead || this.mate !== this.peer.id) { this.mate = this.peer.id; this.offer().catch(() => { this.lost = Date.now(); }); }
  },
  async stats() {
    if (!this.pc || !this.live) { this.stat = ''; return; }
    let h = 0, f = 0; (await this.pc.getStats()).forEach(s => { if ((s.type === 'inbound-rtp' || s.type === 'outbound-rtp') && s.kind === 'video') { h = s.frameHeight || 0; f = s.framesPerSecond || 0; } });
    this.stat = h ? `${h}p, saniyede ${Math.round(f)} kare` : '';
  }
};
window.Cast = Cast; // oynatıcı penceresi buradan ulaşır
setInterval(() => { Cast.tick(); Cast.stats().catch(() => {}); }, 1000);

Games.yayin = {
  title: 'Ekran Paylaş', desc: 'Bir bilgisayardan aç, ikiniz izleyin', color: '#5b1f8a', direct: true,
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 7v6M9.500 9.500L12 7l2.500 2.500"/></svg>',
  cfg: {}, setup: [], rules: '', live: [], fresh: () => ({}), table: () => '',
  start(S) { S.rid++; S.phase = 'watch'; S.end = 0; S.Y = { n: 0, c: [], id: null, q: [] }; }, tick() {},
  move(S, who, m) {
    const Y = S.Y, id = s => typeof s === 'string' && /^[\w-]{11}$/.test(s), num = n => Number.isFinite(n) && n >= 0 && n < 1e6;
    if (!Y || !m || typeof m !== 'object') return false;
    const cmd = c => { Y.c = [...Y.c, { n: ++Y.n, ...c }].slice(-8); return true; }, go = (x, t = 0) => { Y.id = x; return cmd({ id: x, t }); };
    if ('load' in m) return id(m.load) && go(m.load, num(m.t) ? m.t : 0);
    if ('add' in m) { if (!id(m.add) || Y.q.length > 29) return false; if (!Y.id) return go(m.add); Y.q.push(m.add); return true; }
    if ('end' in m) return m.end === Y.id && Y.q.length ? go(Y.q.shift()) : false;
    if (typeof m.on === 'boolean') return cmd({ on: m.on });
    return num(m.seek) && cmd({ seek: m.seek });
  },
  pub: S => ({ Y: S.Y, tot: { h: 0, g: 0 } }),
  leave() { Cast.open = false; if (Cast.stream) Cast.stop(); else { Cast.hang(); push(); } },
  render(v) {
    if (!paint('yayin|', '<div id="inv"></div><div id="ybox"></div><div id="yctl"></div>')) return this.clock(v);
    Cast.open = true; Cast.err = ''; Cast.seen = null; this.k = this.ck = ''; push(); this.clock(v);
  },
  clock(v) {
    const box = $('#ybox'); if (!box) return; Cast.apply(v.Y); const o = esc(v.names[other(role)]) || 'Diğer oyuncu';
    const inv = invite(v); if ($('#inv').dataset.h !== inv) { $('#inv').dataset.h = inv; $('#inv').innerHTML = inv; bindInvite(); }
    const mode = Cast.stream ? 'send' : Cast.peer?.on && Cast.peer.open ? Cast.remote ? 'see' : 'wait' : 'idle', slow = Cast.fails > 1 || (mode === 'wait' && Cast.since && Date.now() - Cast.since > 30000);
    const k = JSON.stringify([mode, o, Cast.err]);
    if (this.k !== k) {
      this.k = k;
      box.innerHTML = mode === 'send' ? `<div class="sheet"><h2>Yayındasın</h2><p id="yst"></p><p class="soft" id="ysnd"></p><button class="main" id="yx">Yayını bitir</button></div>
          <p class="soft">Bu sayfayı kapatma. ${Cast.win ? 'Videoyu açılan oynatıcı penceresinde izle.' : 'Paylaştığın sekmeye geçip videoyu tam ekran izleyebilirsin.'}</p>`
        : mode === 'see' ? `<div class="cinema cast"><video id="yv" playsinline autoplay></video></div><div id="yplay"></div><div class="row"><button class="main" id="yf">Tam ekran</button></div><p class="soft" id="yst"></p>`
        : mode === 'wait' ? `<div class="sheet"><h2>${o} yayın açtı</h2><p id="yst"></p></div>`
        : `<div class="sheet"><h2>YouTube'u birlikte izleyin</h2>${Cast.can ? `<p>Video senin bilgisayarında, senin hesabınla açılır ve ${o} kişisine aktarılır. Oynatıp durdurmayı ikiniz de yapabilirsiniz.</p>
            <form id="yo"><label for="yol">YouTube linki</label><input id="yol" inputmode="url" autocomplete="off" placeholder="Linki buraya yapıştır"><p></p><button class="main" type="submit">Oynatıcıyı aç</button></form>`
          : '<p>Telefon tarayıcıları ekran paylaşamıyor. Yayını bilgisayardan giren kişi açar. Sen buradan izler, oynatıp durdurabilirsin.</p>'}<p class="err" id="yoe" role="alert">${esc(Cast.err)}</p></div>
          ${Cast.can ? '<div class="sheet"><h2>Başka bir şey paylaş</h2><p>YouTube dışındaki bir sekmeyi ya da ekranını göster. Oynatıp durdurmayı yalnızca sen yaparsın. Ses için bir sekme seç ve <b>Sekme sesini de paylaş</b>ı aç.</p><button id="ys">Ekranımı paylaş</button></div>' : ''}
          <p class="soft">Sesli konuşurken kulaklık takın, yoksa ses yankı yapar.</p>`;
      if ($('#yo')) $('#yo').onsubmit = e => {
        e.preventDefault(); const p = Games.izle.parse($('#yol').value);
        if (!p) { $('#yoe').textContent = 'Önce bir YouTube linki yapıştır.'; return; }
        Cast.win = window.open('oynatici.html', 'oynatici', `popup,width=${screen.availWidth},height=${screen.availHeight}`);
        if (!Cast.win) { $('#yoe').textContent = 'Tarayıcı pencereyi engelledi. Bu site için açılır pencerelere izin ver.'; return; }
        act('move', { load: p.id, t: p.t }); $('#yoe').textContent = 'Açılan pencerede "Yayını başlat"a bas.';
      };
      on('#ys', () => Cast.start().then(() => this.clock(view))); on('#yx', () => { Cast.stop(); this.clock(view); });
      if (mode === 'send') $('#ysnd').textContent = Cast.stream.getAudioTracks().length ? 'Ses de gidiyor.' : 'Ses gitmiyor! Yayını bitirip bu kez sekme seç ve "Sekme sesini de paylaş"ı aç.';
      if (mode === 'see') on('#yf', () => { const e = $('#yv'); (e.requestFullscreen ? e.requestFullscreen() : Promise.resolve(e.webkitEnterFullscreen?.()))?.catch?.(() => {}); });
    }
    const e = $('#yv');
    if (e && e.srcObject !== Cast.remote) {
      e.srcObject = Cast.remote; e.muted = false;
      e.play().catch(() => { // telefon sesli başlatmaya izin vermedi
        e.muted = true; e.play().catch(() => {}); $('#yplay').innerHTML = '<button class="main" id="yu" style="margin-bottom:10px">Sesi açmak için dokun</button>';
        on('#yu', b => { e.muted = false; e.play().catch(() => {}); b.remove(); });
      });
    }
    const t = slow ? 'Bağlanamıyor. İkiniz de Wi-Fi\'ye geçip tekrar deneyin.' : mode === 'send' ? Cast.live ? `${v.names[other(role)]} izliyor. ${Cast.stat}` : v.names[other(role)] ? `${v.names[other(role)]} bağlanıyor…` : 'Diğer oyuncunun katılması bekleniyor.'
      : mode === 'see' ? Cast.live ? Cast.stat : 'Bağlantı zayıf, yeniden bağlanıyor…' : 'Bağlanıyor…';
    this.control(v, mode, o);
    const s = $('#yst'); if (s && s.textContent !== t) s.textContent = t;
  },
  /* Ortak kumanda: yalnızca YouTube oynatıcısı yayınlanırken */
  control(v, mode, o) {
    const y = mode === 'send' ? Cast.win && Cast.yt : mode === 'see' ? Cast.peer.yt : null, el = $('#yctl');
    if (this.ck !== !!y) {
      this.ck = !!y; this.drag = false;
      el.innerHTML = y ? `<div class="seek"><span id="cur">0:00</span><input type="range" id="sk" min="0" max="1" step="1" value="0" aria-label="Videoda ilerle"><span id="dur">0:00</span></div>
        <div class="row ctl"><button data-j="-10" aria-label="10 saniye geri">−10</button><button class="main" id="pp">Oynat</button><button data-j="10" aria-label="10 saniye ileri">+10</button></div>
        <form class="sheet" id="yf2" style="margin-top:14px"><label for="yl">Başka video</label><input id="yl" inputmode="url" autocomplete="off" placeholder="YouTube linkini yapıştır">
        <p class="err" id="yerr" role="alert"></p><div class="row"><button class="main" type="submit">Şimdi izle</button><button type="button" id="ya">Sıraya ekle</button></div><p class="soft" id="yqn" style="margin:10px 0 0"></p></form>` : '';
      if (y) {
        const now_ = () => Cast.stream ? Cast.yt : Cast.peer?.yt, go = m => act('move', m);
        on('#pp', () => { const s = now_(); if (!s) return; go({ on: !s.on }); s.t = Cast.pos(s); s.at = Date.now(); s.on = !s.on; this.clock(view); });
        const seek = t => { const s = now_(); if (!s) return; t = Math.max(0, Math.min(t, s.d || t)); go({ seek: t }); s.t = t; s.at = Date.now(); this.clock(view); };
        on('[data-j]', e => { const s = now_(); if (s) seek(Cast.pos(s) + +e.dataset.j); });
        const sk = $('#sk'); sk.oninput = () => { this.drag = true; $('#cur').textContent = Games.izle.fmt(sk.value); }; sk.onchange = () => { this.drag = false; seek(+sk.value); };
        const add = first => { const p = Games.izle.parse($('#yl').value); $('#yerr').textContent = p ? '' : 'Bu bir YouTube linkine benzemiyor.'; if (!p) return; $('#yl').value = ''; go(first ? { load: p.id, t: p.t } : { add: p.id }); };
        $('#yf2').onsubmit = e => { e.preventDefault(); add(true); }; on('#ya', () => add(false));
      }
    }
    if (!y) return;
    const t = Cast.pos(y), put = (id, x) => { const e = $(id); if (e.textContent !== x) e.textContent = x; };
    put('#pp', y.on ? 'Durdur' : 'Oynat'); put('#dur', Games.izle.fmt(y.d)); $('#sk').max = Math.max(1, Math.floor(y.d));
    if (!this.drag) { $('#sk').value = t; put('#cur', Games.izle.fmt(t)); }
    put('#yqn', y.bad || (v.Y.q.length ? `Sırada ${v.Y.q.length} video var.` : 'Sırada video yok.'));
  }
};
