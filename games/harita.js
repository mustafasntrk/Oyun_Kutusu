/* Haritada Neresi?: dünya ülkeleri ya da Türkiye illeri */
'use strict';
(() => {
  let world = null, tr = null;
  const NS = 'http://www.w3.org/2000/svg', svgs = {};
  const index = m => { m.by = Object.fromEntries(m.c.map(c => [c.id, c])); return m; };
  const ready = once(() => Promise.all([getJson('games/harita.json'), getJson('games/turkiye.json')]).then(([w, t]) => { world = index(w); tr = index(t); }));
  const set = q => q.tr ? tr : world;

  function draw(q) {
    const m = set(q), k = q.tr ? 'tr' : 'w';
    const svg = svgs[k] ||= Object.assign(document.createElementNS(NS, 'svg'), {
      innerHTML: `${m.bg ? `<path d="${m.bg}"/>` : ''}${m.c.map(c => `<path data-c="${c.id}" d="${c.d}"/>`).join('')}<circle/>` });
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', q.tr ? 'Türkiye haritası, sorulan il boyalı' : 'Dünya haritası, sorulan ülke boyalı');
    const c = m.by[q.c], [x0, y0, x1, y1] = c.b, A = 4 / 3, w = x1 - x0, h = y1 - y0;
    const [bx0, by0, bx1, by1] = m.box ? [m.box[0] - 12, m.box[1] - 90, m.box[2] + 12, m.box[3] + 90] : [0, 0, m.w, m.h];
    const least = q.tr ? 600 : c.r === 'Oceania' && Math.max(w, h) < 60 ? 1100 : 330; // çevresi de görünsün
    const vw = Math.min(Math.max(w * 2.6, h * 2.6 * A, least), (by1 - by0) * A), vh = vw / A;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    svg.setAttribute('viewBox', [clamp(cx - vw / 2, bx0, bx1 - vw), clamp(cy - vh / 2, by0, by1 - vh), vw, vh].map(n => n.toFixed(1)).join(' '));
    svg.querySelectorAll('.hit').forEach(p => p.classList.remove('hit'));
    const p = svg.querySelector(`[data-c="${q.c}"]`), ring = svg.querySelector('circle');
    p.classList.add('hit'); svg.insertBefore(p, ring);
    ring.setAttribute('cx', cx); ring.setAttribute('cy', cy);
    ring.setAttribute('r', Math.max(w, h) < vw * .07 ? vw * .06 : 0); // küçük yeri halkayla göster
    const box = document.createElement('div'); box.className = 'map'; box.append(svg); return box;
  }

  const mid = c => [(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2];
  quiz('harita', {
    title: 'Haritada Neresi?', desc: 'Ülkeleri ya da Türkiye\'nin illerini bil', color: '#0f7a5c',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/></svg>',
    cfg: { level: 'kolay' },
    setup: [{ k: 'level', label: 'Harita', opts: [['tr', 'Türkiye illeri'], ['kolay', 'Bilinen ülkeler'], ['hepsi', 'Bütün dünya']] }],
    ready, loaded: () => !!tr,
    make(S, cfg) {
      if (cfg.level === 'tr') {
        const c = pickFresh(S, 'il', tr.c), [x, y] = mid(c);
        const near = tr.c.filter(a => a !== c).sort((a, b) => Math.hypot(mid(a)[0] - x, mid(a)[1] - y) - Math.hypot(mid(b)[0] - x, mid(b)[1] - y)).slice(0, 14);
        return { tr: 1, c: c.id, opts: mix([c, ...mix(near).slice(0, 2)]).map(a => a.id) };
      }
      const pool = world.c.filter(c => cfg.level === 'hepsi' || c.e), c = pickFresh(S, 'ulke', pool);
      const near = [x => x.s === c.s, x => x.r === c.r, () => true].flatMap(f => mix(pool.filter(x => x !== c && f(x))));
      return { c: c.id, opts: mix([c, ...[...new Set(near)].slice(0, 2)]).map(x => x.id) };
    },
    ask: q => q.tr ? 'Boyalı il hangisi?' : 'Boyalı ülke hangisi?',
    media: draw, label: (id, q) => set(q).by[id].n, keep: q => ({ tr: q.tr, c: q.c }), item: q => set(q).by[q.c].n
  });

  /* Bayrak oyunu aynı ülke listesini kullanır */
  let flags = null;
  const twins = [['RO', 'TD'], ['ID', 'PL'], ['NL', 'LU'], ['IE', 'CI'], ['AU', 'NZ']];
  quiz('bayrak', {
    title: 'Bayrak Bil', desc: 'Bu bayrak kimin? İlk bilen alır', color: '#b3261e',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M5 21V4m0 0c5-3 9 3 14 0v10c-5 3-9-3-14 0"/></svg>',
    cfg: { level: 'kolay' },
    setup: [{ k: 'level', label: 'Bayraklar', opts: [['kolay', 'Bilinen ülkeler'], ['hepsi', 'Bütün dünya']] }],
    ready: once(() => Promise.all([ready(), getJson('games/bayrak.json')]).then(([, f]) => { flags = f; })), loaded: () => !!flags,
    make(S, cfg) {
      const pool = world.c.filter(c => cfg.level === 'hepsi' || c.e), c = pickFresh(S, 'bayrak', pool);
      const ok = pool.filter(x => x !== c && !twins.some(t => t.includes(x.id) && t.includes(c.id)));
      const near = [x => x.s === c.s, x => x.r === c.r, () => true].flatMap(f => mix(ok.filter(f)));
      return { c: c.id, opts: mix([c, ...[...new Set(near)].slice(0, 2)]).map(x => x.id) };
    },
    ask: () => 'Bu hangi ülkenin bayrağı?',
    media: q => Object.assign(new Image(), { className: 'flag', alt: 'Sorulan bayrak', src: 'data:image/webp;base64,' + flags[q.c] }),
    label: id => world.by[id].n, item: id => world.by[id].n
  });

  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  quiz('islem', {
    title: 'Hızlı İşlem', desc: 'Kafadan hesapla, önce sen bas', color: '#7a3b2e', icon: '7×8',
    cfg: { level: 'kolay' },
    setup: [{ k: 'level', label: 'Zorluk', opts: [['kolay', 'Kolay'], ['zor', 'Zor']] }],
    ready: async () => {}, loaded: () => true,
    make(S, cfg) {
      const zor = cfg.level === 'zor', t = R(0, 2); let a, b, c, op;
      if (t === 0) { a = zor ? R(35, 480) : R(8, 60); b = zor ? R(35, 480) : R(6, 40); c = a + b; op = '+'; }
      else if (t === 1) { b = zor ? R(27, 280) : R(4, 35); c = zor ? R(18, 300) : R(3, 45); a = b + c; op = '−'; }
      else { a = zor ? R(11, 29) : R(3, 9); b = zor ? R(4, 15) : R(3, 9); c = a * b; op = '×'; }
      const off = t === 2 ? [a, -a, b, -b, 10, -10, a + b] : [1, -1, 2, -2, 10, -10, 9, 11];
      const wrong = [...new Set(mix(off).map(x => c + x))].filter(x => x > 0 && x !== c).slice(0, 2);
      return { t: `${a} ${op} ${b}`, c, opts: mix([c, ...wrong]) };
    },
    ask: () => 'Sonuç kaç?', media: q => Object.assign(document.createElement('div'), { className: 'sum', textContent: q.t }),
    label: n => String(n), keep: q => `${q.t} = ${q.c}`, item: s => s
  });
})();
