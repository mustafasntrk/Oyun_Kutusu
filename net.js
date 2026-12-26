/* İki telefon arasındaki bağlantı.
   Sunucu yok: herkese açık üç MQTT aracısı üzerinden konuşuyoruz (biri düşerse diğerleri taşır).
   Mesajlar oda kodundan türetilen anahtarla şifrelenir. */
'use strict';
const BROKERS = window.__BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder();

/* Küçük MQTT 3.1.1 istemcisi (yalnızca QoS 0). */
class Mqtt {
  constructor(url, topic, onMsg, onState) {
    Object.assign(this, { url, topic, onMsg, onState, up: false, closed: false, wait: 1000 });
    this.open();
    this.timer = setInterval(() => {
      if (!this.up) return;
      if (Date.now() - this.heard > 35000) return this.drop();
      this.send(0xC0, []);
    }, 12000);
  }
  open() {
    if (this.closed) return;
    clearTimeout(this.retry);
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.later(); }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    let buf = new Uint8Array(0);
    const guard = setTimeout(() => { if (this.ws === ws && !this.up) this.drop(); }, 9000);
    ws.onopen = () => {
      const id = 'is' + Math.random().toString(36).slice(2, 14);
      this.send(0x10, [...Mqtt.str('MQTT'), 4, 2, 0, 30, ...Mqtt.str(id)]);
    };
    ws.onmessage = e => {
      if (this.ws !== ws) return;
      this.heard = Date.now();
      const n = new Uint8Array(e.data), j = new Uint8Array(buf.length + n.length);
      j.set(buf); j.set(n, buf.length); buf = j;
      for (;;) {
        let len = 0, mul = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) {
          if (body[1] !== 0) return this.drop();
          clearTimeout(guard);
          this.up = true; this.wait = 1000;
          this.send(0x82, [0, 1, ...Mqtt.str(this.topic), 0]);
        } else if (type === 9) this.onState();
        else if (type === 3) this.onMsg(body.slice(2 + (body[0] << 8) + body[1]));
      }
    };
    ws.onclose = () => { clearTimeout(guard); if (this.ws === ws) this.drop(); };
  }
  drop() {
    const ws = this.ws; this.ws = null; this.up = false;
    try { ws && ws.close(); } catch {}
    this.onState(); this.later();
  }
  later() {
    clearTimeout(this.retry);
    if (!this.closed) this.retry = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(this.wait * 1.7, 10000);
  }
  wake() {
    if (this.up) { if (Date.now() - this.heard > 15000) { this.wait = 50; this.drop(); } }
    else if (!this.ws) { this.wait = 1000; this.open(); }
  }
  static str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  send(head, body) {
    if (!this.ws || this.ws.readyState !== 1) return;
    const len = []; let n = body.length;
    do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
    this.ws.send(new Uint8Array([head, ...len, ...body]));
  }
  publish(topic, bytes) { if (this.up) this.send(0x30, [...Mqtt.str(topic), ...bytes]); }
  close() { this.closed = true; clearInterval(this.timer); clearTimeout(this.retry); const w = this.ws; this.ws = null; this.up = false; if (w) w.close(); }
}

/* Oda: aracıların hepsine birden yayınlar, tekrar ve eski mesajları eler. */
class Room {
  static async join(code, role, onMsg, onState) {
    const r = new Room();
    const raw = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('isim-sehir-v1'), iterations: 150000 }, raw, 384));
    r.key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const base = 'isim-sehir/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('') + '/';
    r.out = base + role; r.n = 0; r.last = {};
    const inp = base + (role === 'h' ? 'g' : 'h');
    const got = async bytes => {
      let m;
      try {
        m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, r.key, bytes.slice(12))));
      } catch { return; }
      if (r.closed || !m || m.n <= (r.last[m.pid] || 0)) return;
      r.last[m.pid] = m.n;
      onMsg(m);
    };
    r.links = BROKERS.map(u => new Mqtt(u, inp, got, () => { if (!r.closed) onState(); }));
    return r;
  }
  get up() { return this.links.some(l => l.up); }
  async send(o) {
    this.n = Math.max(this.n + 1, Date.now());
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify({ ...o, n: this.n }))));
    const b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12);
    this.links.forEach(l => l.publish(this.out, b));
  }
  wake() { this.links.forEach(l => l.wake()); }
  close() { this.closed = true; this.links.forEach(l => l.close()); }
}
