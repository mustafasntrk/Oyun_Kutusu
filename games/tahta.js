/* Sıra tabanlı oyunlar */
'use strict';
const B_ = m => `data-m='${JSON.stringify(m)}'`;
const int = (n, max) => Number.isInteger(n) && n >= 0 && n < max;
const point = (w, p = 1) => ({ h: w === 'h' ? p : 0, g: w === 'g' ? p : 0 });

turnGame('xox', {
  title: 'XOX', desc: 'Üçü yan yana getir', color: '#6a2c91', icon: 'X',
  cfg: { rounds: 5 }, setup: [roundsField()], rules: 'Üç işaretini yatay, dikey ya da çapraz dizen turu alır. Her tur başlayan değişir.',
  init: () => ({ c: Array(9).fill(0), win: null }),
  move(B, who, i) {
    if (!int(i, 9) || B.c[i]) return false;
    B.c[i] = who; B.win = lineOf(B.c, 3, 3, 3);
    return B.win ? { end: point(who) } : B.c.every(Boolean) ? { end: point(null) } : {};
  },
  draw: (v, o, my, B) => `<div class="grid xox" style="--n:3">${B.c.map((c, i) => `<button class="${c ? cls(c) : ''} ${B.win?.includes(i) ? 'win' : ''}" ${c ? 'disabled' : B_(i)} aria-label="${i + 1}. kare ${c ? c === 'h' ? 'X' : 'O' : 'boş'}">${c ? c === 'h' ? 'X' : 'O' : ''}</button>`).join('')}</div>`
});

turnGame('dortlu', {
  title: 'Dörtle', desc: 'Pulları düşür, dördü sırala', color: '#a8480a',
  icon: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="18" r="4"/><circle cx="18" cy="18" r="4" opacity=".35"/><circle cx="6" cy="7" r="4" opacity=".35"/><circle cx="18" cy="7" r="4"/></svg>',
  cfg: { rounds: 3 }, setup: [roundsField([1, 3, 5])], rules: 'Bir sütuna dokun, pulun en alta düşsün. Dört pulu yatay, dikey ya da çapraz dizen turu alır.',
  init: () => ({ c: Array(42).fill(0), win: null, at: null }),
  move(B, who, x) {
    if (!int(x, 7)) return false;
    let y = 5; while (y >= 0 && B.c[y * 7 + x]) y--;
    if (y < 0) return false;
    B.at = y * 7 + x; B.c[B.at] = who; B.win = lineOf(B.c, 7, 6, 4);
    return B.win ? { end: point(who) } : B.c.every(Boolean) ? { end: point(null) } : {};
  },
  draw: (v, o, my, B) => `<div class="four">${[0, 1, 2, 3, 4, 5, 6].map(x => `<button ${B.c[x] ? 'disabled' : B_(x)} aria-label="${x + 1}. sütun">${[0, 1, 2, 3, 4, 5].map(y => {
    const i = y * 7 + x, c = B.c[i]; return `<i class="${c ? cls(c) : ''} ${B.win?.includes(i) ? 'win' : ''} ${B.at === i ? 'at' : ''}"></i>`; }).join('')}</button>`).join('')}</div>`
});

/* SOS */
turnGame('sos', {
  title: 'SOS', desc: 'S ve O yaz, SOS yapanı say', color: '#00667a', icon: 'S',
  cfg: { n: 6 }, setup: [{ k: 'n', label: 'Tahta', opts: [5, 6, 7].map(n => [n, `${n} × ${n}`]) }],
  rules: 'Boş bir kareye S ya da O yaz. Her SOS 1 puandır ve sana bir hamle daha kazandırır. Tahta dolunca puanı çok olan kazanır.',
  init: (S, cfg) => ({ n: cfg.n, c: Array(cfg.n ** 2).fill(''), by: Array(cfg.n ** 2).fill(0), sc: { h: 0, g: 0 }, at: null }),
  move(B, who, m) {
    const N = B.n; if (!m || !int(m.i, N * N) || B.c[m.i] || !['S', 'O'].includes(m.l)) return false;
    B.c[m.i] = m.l; B.at = m.i;
    const X = m.i % N, Y = Math.floor(m.i / N), at = (x, y) => x >= 0 && y >= 0 && x < N && y < N ? B.c[y * N + x] : '';
    let got = 0;
    const take = (...p) => { got++; p.forEach(([x, y]) => { B.by[y * N + x] = who; }); };
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      if (m.l === 'O') { if (at(X - dx, Y - dy) === 'S' && at(X + dx, Y + dy) === 'S') take([X - dx, Y - dy], [X, Y], [X + dx, Y + dy]); }
      else for (const k of [1, -1]) if (at(X + k * dx, Y + k * dy) === 'O' && at(X + 2 * k * dx, Y + 2 * k * dy) === 'S') take([X, Y], [X + k * dx, Y + k * dy], [X + 2 * k * dx, Y + 2 * k * dy]);
    }
    B.sc[who] += got;
    return B.c.every(Boolean) ? { end: { ...B.sc } } : { again: got > 0 };
  },
  draw(v, o, my, B) {
    const l = ui.key('sos') || 'S';
    return `<div class="grid sos" style="--n:${B.n}">${B.c.map((c, i) => `<button class="${B.by[i] ? cls(B.by[i]) : ''} ${B.at === i ? 'at' : ''}" ${c ? 'disabled' : B_({ i, l })} aria-label="${i + 1}. kare ${c || 'boş'}">${c}</button>`).join('')}</div>
      <div class="row pickl">${['S', 'O'].map(x => `<button data-l="${x}" aria-pressed="${l === x}">${x}</button>`).join('')}</div>`;
  },
  bind: () => on('[data-l]', e => ui.set('sos', e.dataset.l))
});

/* Kare Kapmaca: kenar çiz, dördüncü kenarı çizen kareyi alır */
turnGame('nokta', {
  title: 'Kare Kapmaca', desc: 'Noktaları birleştir, kareyi kapat', color: '#4b4f9c',
  icon: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M5 5h14M5 5v14M5 19h14" fill="none"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg>',
  cfg: { n: 4 }, setup: [{ k: 'n', label: 'Tahta', opts: [3, 4, 5].map(n => [n, `${n} × ${n}`]) }],
  rules: 'İki noktanın arasına dokunup çizgi çek. Bir karenin son kenarını çizen kareyi alır ve bir daha oynar.',
  init: (S, cfg) => ({ n: cfg.n, e: Array((2 * cfg.n + 1) ** 2).fill(0), sc: { h: 0, g: 0 }, at: null }),
  move(B, who, i) {
    const W = 2 * B.n + 1; if (!int(i, W * W)) return false;
    const x = i % W, y = Math.floor(i / W); if ((x + y) % 2 === 0 || B.e[i]) return false;
    B.e[i] = who; B.at = i; let got = 0;
    for (const [cx, cy] of y % 2 ? [[x - 1, y], [x + 1, y]] : [[x, y - 1], [x, y + 1]]) {
      if (cx < 0 || cy < 0 || cx >= W || cy >= W) continue;
      const c = cy * W + cx; if (B.e[c - 1] && B.e[c + 1] && B.e[c - W] && B.e[c + W]) { B.e[c] = who; got++; }
    }
    B.sc[who] += got;
    return B.sc.h + B.sc.g === B.n ** 2 ? { end: { ...B.sc } } : { again: got > 0 };
  },
  draw(v, o, my, B) {
    const W = 2 * B.n + 1, t = Array.from({ length: W }, (_, i) => i % 2 ? '1fr' : '28px').join(' ');
    return `<div class="dots" style="grid-template:${t}/${t}">${B.e.map((e, i) => {
      const x = i % W, y = Math.floor(i / W);
      if (x % 2 === 0 && y % 2 === 0) return '<i class="dot"></i>';
      if (x % 2 && y % 2) return `<i class="box ${e ? cls(e) : ''}">${e ? esc([...v.names[e]][0].toLocaleUpperCase('tr')) : ''}</i>`;
      return `<button class="${y % 2 ? 'ver' : 'hor'} ${e ? cls(e) : ''} ${B.at === i ? 'at' : ''}" ${e ? 'disabled' : B_(i)} aria-label="çizgi ${i}"></button>`;
    }).join('')}</div>`;
  }
});

/* Hafıza */
turnGame('hafiza', {
  title: 'Hafıza', desc: 'Eş kartları aklında tut', color: '#a11d63',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="10" height="14" rx="1.5"/><path d="M16 7l5 1-2.4 13-8-1.5"/></svg>',
  cfg: { n: 20 }, setup: [{ k: 'n', label: 'Kart sayısı', opts: [12, 20, 28].map(n => [n, n + ' kart']) }],
  rules: 'Sırayla iki kart aç. Eşini bulan 1 puan alır ve bir daha açar. En çok eşi bulan kazanır.',
  init: (S, cfg) => { const p = mix([...'🐱🐶🦊🐻🐼🐸🦁🐵🦉🐝🐙🐬🍓🍋🍉🍒🍕🎈🚗🌻']).slice(0, cfg.n / 2); return { c: mix([...p, ...p]), by: Array(cfg.n).fill(0), open: [], sc: { h: 0, g: 0 } }; },
  hide: B => ({ ...B, c: B.c.map((x, i) => B.by[i] || B.open.includes(i) ? x : null) }),
  move(B, who, i) {
    if (!int(i, B.c.length) || B.by[i] || B.open.includes(i)) return false;
    B.open.push(i);
    if (B.open.length < 2) return { again: true };
    const [a, b] = B.open;
    if (B.c[a] !== B.c[b]) return { wait: 1400 };
    B.by[a] = B.by[b] = who; B.open = []; B.sc[who]++;
    return B.by.every(Boolean) ? { end: { ...B.sc } } : { again: true };
  },
  later: B => { B.open = []; B.turn = other(B.turn); },
  draw: (v, o, my, B) => `<div class="grid cards" style="--n:4">${B.c.map((x, i) => `<button class="${B.by[i] ? cls(B.by[i]) : ''} ${x ? 'up' : ''}" ${x ? 'disabled' : B_(i)} aria-label="${i + 1}. kart ${x || 'kapalı'}">${x || ''}</button>`).join('')}</div>`
});

/* Taş Kağıt Makas */
const TKM = [['✊', 'Taş'], ['✋', 'Kağıt'], ['✌️', 'Makas']];
turnGame('tkm', {
  title: 'Taş Kağıt Makas', desc: 'Aynı anda seç, aynı anda aç', color: '#7d5600', icon: '✌️',
  cfg: { to: 5 }, setup: [{ k: 'to', label: 'Kaça kadar', opts: [3, 5, 10].map(n => [n, `${n} olan kazanır`]) }],
  rules: 'İkiniz de gizlice seçersiniz, ikinci seçimle birlikte açılır. Beraberlikte puan yok.',
  init: () => ({ p: { h: null, g: null } }), free: () => true, pause: 2400,
  over: (S, cfg) => ['h', 'g'].some(r => sum(S.hist.map(x => x[r])) >= cfg.to),
  hide: (B, ph) => ph === 'show' ? B : { ...B, p: { h: B.p.h === null ? null : -1, g: B.p.g === null ? null : -1 } },
  move(B, who, i) {
    if (!int(i, 3) || B.p[who] !== null) return false;
    B.p[who] = i; const { h, g } = B.p;
    return h === null || g === null ? { again: true } : { end: point(h === g ? null : (h - g + 3) % 3 === 1 ? 'h' : 'g') };
  },
  say: (v, o) => v.B.p[role] !== null ? [`${v.names[o]} seçiyor…`, ''] : v.B.p[o] !== null ? [`${v.names[o]} seçti, seni bekliyor`, 'you'] : ['Seçimini yap', 'me'],
  result: (v, o) => v.last[role] ? ['Puan senin!', 'me'] : v.last[o] ? [`Puan: ${v.names[o]}`, 'you'] : ['Berabere, tekrar', ''],
  draw(v, o, my, B) {
    const f = r => { const p = B.p[r]; return `<div class="${cls(r)}"><span class="hand">${p === null ? '…' : p < 0 ? '🤫' : TKM[p][0]}</span>${esc(v.names[r])}${p >= 0 && p !== null ? ': ' + TKM[p][1] : ''}</div>`; };
    return `<div class="duel">${f(role)}${f(o)}</div><div class="row tkm">${TKM.map(([e, n], i) => `<button ${B.p[role] !== null ? 'disabled' : B_(i)}><span>${e}</span>${n}</button>`).join('')}</div>`;
  }
});

/* Amiral Battı: 8 × 8, gemiler birbirine değmez */
const SEA = 8, SHIPS = [4, 3, 3, 2, 2];
const newFleet = () => {
  for (;;) {
    const busy = new Set(), fleet = [];
    for (const len of SHIPS) for (let t = 0; t < 60; t++) {
      const v = Math.random() < .5, x = Math.floor(Math.random() * (v ? SEA : SEA - len + 1)), y = Math.floor(Math.random() * (v ? SEA - len + 1 : SEA));
      const s = Array.from({ length: len }, (_, i) => v ? (y + i) * SEA + x : y * SEA + x + i);
      if (s.some(c => busy.has(c))) continue;
      s.forEach(c => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const X = c % SEA + a, Y = Math.floor(c / SEA) + b; if (X >= 0 && Y >= 0 && X < SEA && Y < SEA) busy.add(Y * SEA + X); } });
      fleet.push(s); break;
    }
    if (fleet.length === SHIPS.length) return fleet;
  }
};
const goodFleet = f => Array.isArray(f) && f.length === SHIPS.length && f.every((s, i) => Array.isArray(s) && s.length === SHIPS[i] && s.every(c => int(c, SEA * SEA))) && new Set(f.flat()).size === sum(SHIPS);
turnGame('amiral', {
  title: 'Amiral Battı', desc: 'Gizli filoyu bul ve batır', color: '#1f3b57',
  icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 14h20l-3 6H5zM11 3h2v3h4v6H7V8h4z"/></svg>',
  rules: '8 × 8 denizde 5 gemi var. Vurursan bir atış daha yaparsın. Karşının bütün gemilerini batıran kazanır.', pause: 6000,
  fresh: () => ({ fleet: newFleet() }), free: B => !(B.fl.h && B.fl.g),
  init: () => ({ fl: { h: null, g: null }, shot: { h: [], g: [] }, hit: { h: [], g: [] }, sunk: { h: [], g: [] }, sc: { h: 0, g: 0 } }),
  hide: (B, ph) => ph === 'show' ? B : { ...B, fl: { h: !!B.fl.h, g: !!B.fl.g } },
  move(B, who, m) {
    if (!(B.fl.h && B.fl.g)) { if (B.fl[who] || !goodFleet(m?.fleet)) return false; B.fl[who] = m.fleet; return { again: true }; }
    if (!int(m, SEA * SEA) || B.shot[who].includes(m)) return false;
    B.shot[who].push(m);
    const ship = B.fl[other(who)].find(s => s.includes(m)); if (!ship) return {};
    B.hit[who].push(m);
    if (ship.every(c => B.hit[who].includes(c))) { B.sunk[who].push(ship); B.sc[who]++; }
    return B.sc[who] === SHIPS.length ? { end: { ...B.sc } } : { again: true };
  },
  say: (v, o) => v.B.fl.h && v.B.fl.g ? null : v.B.fl[role] ? [`${v.names[o]} filosunu diziyor…`, ''] : ['Filonu yerleştir', 'me'],
  draw(v, o, my, B) {
    const mine = (me.rid === v.rid && me.fleet || []).flat();
    const sea = (who, small, ships) => `<div class="grid sea ${small ? 'small' : ''}" style="--n:${SEA}">${Array.from({ length: SEA * SEA }, (_, i) => {
      const hit = B.hit[who].includes(i), shot = B.shot[who].includes(i), k = [ships.includes(i) && 'ship', hit && 'boom', B.sunk[who].flat().includes(i) && 'sunk'].filter(Boolean).join(' ');
      return small ? `<i class="${k}">${hit ? '×' : shot ? '·' : ''}</i>` : `<button class="${k}" ${shot ? 'disabled' : B_(i)} aria-label="${'ABCDEFGH'[i % SEA]}${Math.floor(i / SEA) + 1}${hit ? ' isabet' : shot ? ' ıska' : ''}">${hit ? '×' : shot ? '·' : ''}</button>`;
    }).join('')}</div>`;
    if (!(B.fl.h && B.fl.g)) return `<p class="soft">Gemilerin böyle dizildi. Beğenmezsen karıştır.</p>${sea(o, true, mine).replace(' small', ' mid')}
      <div class="row"><button id="shuf" ${B.fl[role] ? 'disabled' : ''}>Karıştır</button><button class="main" id="rdy" ${B.fl[role] ? 'disabled' : ''}>${B.fl[role] ? 'Bekleniyor' : 'Hazırım'}</button></div>`;
    return `<div class="label you">${esc(v.names[o])} denizi: ${B.sc[role]}/${SHIPS.length} battı</div>${sea(role, false, v.phase === 'show' ? B.fl[o].flat() : [])}
      <div class="label me" style="margin-top:14px">Senin denizin: ${B.sc[o]}/${SHIPS.length} battı</div>${sea(o, true, mine)}`;
  },
  bind(v, send) {
    on('#shuf', () => { me.fleet = newFleet(); changed(); });
    on('#rdy', e => { if (me.rid !== v.rid) return; e.disabled = true; send({ fleet: me.fleet }); });
  }
});

/* Harf Harf: sırayla harf söyleyerek gizli kelimeyi bulma */
const WORDS = {
  Hayvan: 'KAPLUMBAĞA ZÜRAFA TİMSAH KELEBEK PENGUEN KANGURU YUNUS SİNCAP LEYLEK KARINCA AHTAPOT BUKALEMUN KİRPİ DEVE GERGEDAN PAPAĞAN SALYANGOZ BAYKUŞ',
  Yiyecek: 'LAHMACUN MANTI BAKLAVA KARNIYARIK MERCİMEK MAKARNA PATLICAN ÇİLEK KARPUZ SİMİT KÜNEFE MENEMEN DONDURMA PORTAKAL ISPANAK PEYNİR ZEYTİN SUCUK',
  Eşya: 'BUZDOLABI ŞEMSİYE MAKAS GÖZLÜK YASTIK TELEFON ÇAYDANLIK SÜPÜRGE BİLGİSAYAR KUMANDA AYNA ÇEKİÇ MERDİVEN CÜZDAN BARDAK PERDE FIRÇA ANAHTAR',
  Meslek: 'ÖĞRETMEN İTFAİYECİ DOKTOR MARANGOZ BERBER AVUKAT GAZETECİ ECZACI AŞÇI TERZİ KUYUMCU HEMŞİRE ÇİFTÇİ POSTACI MİMAR FOTOĞRAFÇI',
  'Türkiye şehri': 'ESKİŞEHİR TRABZON DİYARBAKIR ÇANAKKALE ANTALYA GAZİANTEP KASTAMONU ERZURUM MARDİN NEVŞEHİR BALIKESİR MUĞLA SAMSUN KAYSERİ',
  'Doğa ve gökyüzü': 'GÖKKUŞAĞI ŞELALE YANARDAĞ YILDIRIM ORMAN DENİZ BULUT FIRTINA GÜNEŞ OKYANUS UÇURUM MAĞARA PAPATYA ÇINAR',
  Spor: 'BASKETBOL VOLEYBOL YÜZME GÜREŞ OKÇULUK ATLETİZM JİMNASTİK FUTBOL TENİS KÜREK KAYAK ESKRİM'
};
turnGame('kelime', {
  title: 'Harf Harf', desc: 'Gizli kelimeyi sırayla tahmin et', color: '#3f6212', icon: 'A_',
  cfg: { rounds: 5 }, setup: [roundsField([3, 5, 7])],
  rules: 'Sırayla harf seç. Kelimede geçen her harf 1 puandır ve bir daha seçersin, yoksa sıra geçer. Kelimeyi tamamlayan 3 puan daha alır.',
  init(S) { const all = Object.entries(WORDS).flatMap(([hint, w]) => w.split(' ').map(id => ({ id, hint }))), w = pickFresh(S, 'kelime', all); return { w: w.id, hint: w.hint, used: [], sc: { h: 0, g: 0 } }; },
  hide: (B, ph) => ({ ...B, w: [...B.w].map(c => ph === 'show' || B.used.includes(c) ? c : '_').join('') }),
  move(B, who, l) {
    if (typeof l !== 'string' || !'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'.includes(l) || l.length !== 1 || B.used.includes(l)) return false;
    B.used.push(l); const n = [...B.w].filter(c => c === l).length;
    B.sc[who] += n;
    if (n && [...B.w].every(c => B.used.includes(c))) { B.sc[who] += 3; B.fin = who; return { end: { ...B.sc } }; }
    return { again: n > 0 };
  },
  result: (v, o) => v.B.fin === role ? ['Kelimeyi sen tamamladın!', 'me'] : [`${v.names[o]} tamamladı`, 'you'],
  draw: (v, o, my, B) => `<p class="soft" style="margin:0">İpucu: ${esc(B.hint)}</p><div class="word">${[...B.w].map(c => `<b>${c === '_' ? '' : c}</b>`).join('')}</div>
    <div class="keys">${[...'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'].map(l => { const u = B.used.includes(l); return `<button class="${u ? B.w.includes(l) ? 'yes' : 'nope' : ''}" ${u ? 'disabled' : B_(l)}>${l}</button>`; }).join('')}</div>`
});
