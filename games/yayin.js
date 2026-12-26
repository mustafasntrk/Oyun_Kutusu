/* Ekran Paylaş: biri bilgisayarındaki sekmeyi ya da ekranı görüntü ve sesiyle diğerine aktarır.
   WebRTC ile cihazdan cihaza gider. Teklifi yayını yapan verir, el sıkışma odanın şifreli mesajlarıyla taşınır. */
'use strict';
const stereo = sdp => { // Opus sesi stereo ve yüksek bit hızında olsun
  const pt = (sdp.match(/a=rtpmap:(\d+) opus\/48000/i) || [])[1]; if (!pt) return sdp;
  return sdp.replace(new RegExp(`(a=fmtp:${pt} )([^\\r\\n]*)`), (_, a, b) => a + b.split(';').filter(x => !/^(stereo|sprop-stereo|maxaveragebitrate)=/.test(x.trim())).concat('stereo=1', 'sprop-stereo=1', 'maxaveragebitrate=192000').join(';'));
};
const Cast = {
  me: Math.random().toString(36).slice(2), stream: null, remote: null, peer: null, pc: null, key: null, sdp: null, live: false, lost: 0, since: 0, fails: 0, err: '', open: false, stat: '',
  get can() { return !!navigator.mediaDevices?.getDisplayMedia; },
  async start() {
    if (this.stream || this.asking) return; this.err = ''; this.asking = true;
    let st;
    try {
      st = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 60 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include' });
    } catch (e) { this.err = e.name === 'NotAllowedError' ? 'Paylaşım başlatılmadı. Tekrar deneyip bir sekme seç.' : 'Bu tarayıcı ekran paylaşamadı. Chrome ile dene.'; }
    this.asking = false; if (!st) return;
    if (!this.open || !room) return st.getTracks().forEach(t => t.stop());
    this.hang(); this.stream = st; this.fails = 0;
    const v = st.getVideoTracks()[0]; v.contentHint = 'motion'; v.addEventListener('ended', () => this.stop());
    push(); this.tick();
  },
  stop() { const s = this.stream; this.stream = null; s?.getTracks().forEach(t => t.stop()); this.hang(); push(); },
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
  payload() { return this.open || this.stream ? { id: this.me, open: this.open, on: !!this.stream, key: this.key, sdp: this.live ? null : this.sdp } : null; },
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
    this.peer = p && typeof p === 'object' ? p : null;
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
setInterval(() => { Cast.tick(); Cast.stats().catch(() => {}); }, 1000);

Games.yayin = {
  title: 'Ekran Paylaş', desc: 'Bilgisayarındakini birlikte izleyin', color: '#5b1f8a', direct: true,
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 7v6M9.500 9.500L12 7l2.500 2.500"/></svg>',
  cfg: {}, setup: [], rules: '', live: [], fresh: () => ({}), table: () => '',
  start(S) { S.rid++; S.phase = 'watch'; S.end = 0; }, tick() {}, move: () => false, pub: () => ({ tot: { h: 0, g: 0 } }),
  leave() { Cast.open = false; if (Cast.stream) Cast.stop(); else { Cast.hang(); push(); } },
  render(v) {
    if (!paint('yayin|', '<div id="inv"></div><div id="ybox"></div>')) return this.clock(v);
    Cast.open = true; Cast.err = ''; Cast.seen = null; this.k = ''; push(); this.clock(v);
  },
  clock(v) {
    const box = $('#ybox'); if (!box) return; const o = esc(v.names[other(role)]) || 'Diğer oyuncu';
    const inv = invite(v); if ($('#inv').dataset.h !== inv) { $('#inv').dataset.h = inv; $('#inv').innerHTML = inv; bindInvite(); }
    const mode = Cast.stream ? 'send' : Cast.peer?.on && Cast.peer.open ? Cast.remote ? 'see' : 'wait' : 'idle', slow = Cast.fails > 1 || (mode === 'wait' && Cast.since && Date.now() - Cast.since > 30000);
    const k = JSON.stringify([mode, o, Cast.err]);
    if (this.k !== k) {
      this.k = k;
      box.innerHTML = mode === 'send' ? `<div class="sheet"><h2>Yayındasın</h2><p id="yst"></p><p class="soft" id="ysnd"></p><button class="main" id="yx">Yayını bitir</button></div>
          <p class="soft">Bu sayfayı kapatma. Paylaştığın sekmeye geçip videoyu tam ekran izleyebilirsin.</p>`
        : mode === 'see' ? `<div class="cinema cast"><video id="yv" playsinline autoplay></video></div><div id="yplay"></div><div class="row"><button class="main" id="yf">Tam ekran</button></div><p class="soft" id="yst"></p>`
        : mode === 'wait' ? `<div class="sheet"><h2>${o} yayın açtı</h2><p id="yst"></p></div>`
        : `<div class="sheet"><h2>Sen aç, birlikte izleyin</h2>${Cast.can ? `<ol class="steps"><li>Bu bilgisayarda videoyu başka bir sekmede aç.</li><li>Aşağıdaki düğmeye bas, o <b>sekmeyi</b> seç.</li><li><b>Sekme sesini de paylaş</b> seçeneği açık olsun.</li></ol><button class="main" id="ys">Ekranımı paylaş</button>`
          : '<p>Telefon tarayıcıları ekran paylaşamıyor. Yayını bilgisayardan giren kişi açar, telefondan izlenir.</p>'}<p class="err" role="alert">${esc(Cast.err)}</p></div>
          <p class="soft">Sesli konuşurken kulaklık takın, yoksa ses yankı yapar.</p>`;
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
    const s = $('#yst'); if (s && s.textContent !== t) s.textContent = t;
  }
};
