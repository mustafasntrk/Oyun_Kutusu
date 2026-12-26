/* Sesli konuşma: WebRTC ile telefondan telefona. El sıkışma, odanın şifreli mesajlarıyla taşınır.
   Teklifi hep odayı kuran yapar; kopunca yeni anahtarla baştan dener. */
'use strict';
const Voice = {
  on: false, muted: false, id: null, status: 'off', err: '', peer: null, pc: null, key: null, sdp: null, fails: 0,
  ice: window.__ICE || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],

  async start() {
    if (this.on || this.asking) return;
    this.err = ''; this.asking = true; voiceBar();
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      this.asking = false;
      this.err = e.name === 'NotAllowedError' ? 'Mikrofon izni verilmedi. Tarayıcı ayarından izin verip tekrar dene.' : 'Mikrofon açılamadı.';
      return voiceBar();
    }
    this.asking = false;
    if (!room) return this.stop();
    this.audio ||= Object.assign(new Audio(), { autoplay: true });
    this.audio.setAttribute('playsinline', '');
    this.on = true; this.muted = false; this.fails = 0; this.status = 'wait';
    this.id = Math.random().toString(36).slice(2);
    push(); this.tick(); voiceBar();
  },
  stop() {
    this.hang();
    this.mic?.getTracks().forEach(t => t.stop());
    this.mic = null; this.on = false; this.id = null; this.status = 'off'; this.seen = null;
    push(); voiceBar();
  },
  mute() { this.muted = !this.muted; this.mic.getAudioTracks().forEach(t => { t.enabled = !this.muted; }); voiceBar(); },
  hang() {
    const pc = this.pc; this.pc = null; this.key = null; this.sdp = null;
    if (pc) { pc.onconnectionstatechange = pc.ontrack = null; pc.close(); }
    if (this.audio) this.audio.srcObject = null;
  },
  make(key) {
    this.hang();
    const pc = this.pc = new RTCPeerConnection({ iceServers: this.ice });
    this.key = key; this.since = Date.now(); this.lost = 0; this.status = 'link';
    this.mic.getTracks().forEach(t => pc.addTrack(t, this.mic));
    pc.ontrack = e => { this.audio.srcObject = e.streams[0]; this.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'connected') { this.status = 'talk'; this.fails = 0; this.lost = 0; }
      else if (['disconnected', 'failed'].includes(pc.connectionState)) { this.status = 'link'; this.lost ||= Date.now(); }
      voiceBar();
    };
    return pc;
  },
  /* Adresler toplandıktan sonra tek parça yolla */
  async publish(pc) {
    await pc.setLocalDescription();
    await new Promise(ok => {
      if (pc.iceGatheringState === 'complete') return ok();
      pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok());
      setTimeout(ok, 2500);
    });
    if (pc === this.pc) { this.sdp = pc.localDescription.sdp; push(); }
  },
  payload() { return { on: this.on, id: this.id, key: this.key, sdp: this.status === 'talk' && role === 'g' ? null : this.sdp }; },

  async got(p) {
    this.peer = p && typeof p === 'object' ? p : null;
    try {
      if (this.on && this.peer?.on && this.peer.sdp) {
        if (role === 'g' && this.peer.key !== this.seen) {
          this.seen = this.peer.key;
          const pc = this.make(this.peer.key);
          await pc.setRemoteDescription({ type: 'offer', sdp: this.peer.sdp });
          await this.publish(pc);
        } else if (role === 'h' && this.pc && this.peer.key === this.key && this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription({ type: 'answer', sdp: this.peer.sdp });
        }
      }
    } catch (e) { console.warn('ses', e); this.lost ||= Date.now() - 4000; }
    this.tick(); voiceBar();
  },
  tick() {
    if (!this.on) return;
    if (!this.peer?.on) { if (this.pc) this.hang(); this.status = 'wait'; return; }
    if (role !== 'h') { if (!this.pc) this.status = 'link'; return; }
    const now = Date.now();
    const dead = this.pc && ((this.lost && now - this.lost > 5000) || (this.status === 'link' && now - this.since > 20000));
    if (dead) this.fails++;
    if (!this.pc || dead || this.mate !== this.peer.id) {
      this.mate = this.peer.id;
      const pc = this.make(Math.random().toString(36).slice(2));
      this.publish(pc).catch(() => { this.lost = Date.now(); });
    }
  }
};

let voiceShown = '';
function voiceBar() {
  const el = document.querySelector('#voice'), V = Voice;
  const mate = view?.names[other(role)];
  if (!room || !mate || (role === 'g' && view.gp !== pid)) { el.hidden = true; voiceShown = ''; return; }
  const m = esc(mate);
  const slow = V.status === 'link' && (V.fails > 1 || (V.pc && Date.now() - V.since > 45000));
  const txt = V.err || (!V.on ? (V.peer?.on ? `${m} seni sesli konuşmaya çağırıyor` : '')
    : V.status === 'talk' ? (V.muted ? 'Mikrofonun kapalı' : `${m} ile konuşuyorsun`)
    : V.status === 'wait' ? `${m} sesi açınca bağlanacak`
    : slow ? 'Ses bağlanamıyor. İkiniz de Wi-Fi\'ye geçmeyi deneyin.' : 'Ses bağlanıyor…');
  const html = `<span>${txt}</span>` + (V.on
    ? `<button id="vm" aria-pressed="${V.muted}">${V.muted ? 'Mikrofonu aç' : 'Sustur'}</button><button id="vx">Sesi kapat</button>`
    : `<button id="vo" class="${V.peer?.on ? 'call' : ''}" ${V.asking ? 'disabled' : ''}>${V.peer?.on ? 'Katıl' : 'Sesli konuş'}</button>`);
  if (html !== voiceShown) {
    voiceShown = html; el.innerHTML = html; el.dataset.s = V.status;
    const b = (id, f) => { const x = el.querySelector(id); if (x) x.onclick = f; };
    b('#vo', () => V.start()); b('#vm', () => V.mute()); b('#vx', () => V.stop());
  }
  el.hidden = false;
}
