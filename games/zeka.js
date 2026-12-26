/* Mangala, Dama, Reversi, Sayı Tut, Beni Tanı */
'use strict';
/* Mangala: 0-5 kuranın kuyuları, 6 hazinesi; 7-12 diğerinin, 13 hazinesi */
const base = w => w === 'h' ? 0 : 7;
turnGame('mangala', {
  title: 'Mangala', desc: 'Taşları dağıt, hazineni doldur', color: '#7a4a12',
  icon: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="7" cy="8" r="3"/><circle cx="15" cy="6" r="3"/><circle cx="17" cy="14" r="3"/><circle cx="9" cy="17" r="3"/></svg>',
  cfg: { rounds: 1 }, setup: [roundsField([1, 3])],
  rules: 'Kuyundaki taşları al; birini yerinde bırakıp kalanını sağa doğru birer birer dağıt. Son taş hazinene gelirse bir daha oynarsın. Son taş karşının kuyusunu çift yaparsa o taşlar senin. Son taş kendi boş kuyuna gelirse karşısındakilerle birlikte alırsın. Bir tarafın taşı bitince, karşıda kalan taşlar da onun olur.',
  init: () => ({ c: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], at: null, from: null }), pause: 5000,
  move(B, who, i) {
    const b = base(who), c = B.c; if (!int(i, 6) || !c[b + i]) return false;
    let p = b + i, n = c[p]; B.from = p;
    if (n > 1) { c[p] = 1; n--; } else c[p] = 0;
    const skip = base(other(who)) + 6;
    while (n--) { p = (p + 1) % 14; if (p === skip) p = (p + 1) % 14; c[p]++; }
    B.at = p; const mine = p >= b && p < b + 6, store = p === b + 6;
    if (!store && !mine && c[p] % 2 === 0) { c[b + 6] += c[p]; c[p] = 0; }
    else if (mine && c[p] === 1 && c[12 - p]) { c[b + 6] += c[12 - p] + 1; c[p] = c[12 - p] = 0; }
    for (const w of ['h', 'g']) {
      const x = base(w), y = base(other(w));
      if (sum(c.slice(x, x + 6)) === 0) {
        c[x + 6] += sum(c.slice(y, y + 6)); for (let k = 0; k < 6; k++) c[y + k] = 0;
        B.res = { h: c[6], g: c[13] };
        return { end: point(c[6] === c[13] ? null : c[6] > c[13] ? 'h' : 'g') };
      }
    }
    return { again: store };
  },
  draw(v, o, my, B) {
    const pit = (i, me_) => { const n = B.c[i]; return `<button class="${B.at === i ? 'at' : ''}" ${me_ && n ? B_(i - base(role)) : 'disabled'} aria-label="${n} taş">${`<span class="st">${'<i></i>'.repeat(Math.min(n, 12))}</span>`}<b>${n}</b></button>`; };
    const s = r => { const i = base(r) + 6; return `<div class="store ${cls(r)} ${B.at === i ? 'at' : ''}"><b>${B.c[i]}</b><small>${esc(v.names[r])}</small></div>`; };
    const x = base(role), y = base(o);
    return `<div class="mangala">${s(o)}<div class="pits">${[5, 4, 3, 2, 1, 0].map(k => pit(y + k)).join('')}${[0, 1, 2, 3, 4, 5].map(k => pit(x + k, true)).join('')}</div>${s(role)}</div>
      <p class="soft">Alt sıra senin. Hazinen sağda, taşlar sağa doğru dağılır.</p>`;
  }
});

/* Türk daması. Değerler: h/g taş, H/G dama. Kuran aşağıda (7. sıra) başlar, yukarı gider. */
const own = (x, w) => !!x && x.toLowerCase() === w;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const jumps = (c, p, w, last) => { // bir taşın tek adımlık yemeleri: { t, x, d }
  const out = [], X = p % 8, Y = p >> 3, king = c[p] === w.toUpperCase(), fw = w === 'h' ? -1 : 1;
  for (const [dx, dy] of DIRS) {
    if (!king && dy === -fw) continue;
    if (last && dx === -last[0] && dy === -last[1]) continue; // geri dönerek yemek yok
    let x = X + dx, y = Y + dy, hit = null;
    for (let s = 1; x >= 0 && y >= 0 && x < 8 && y < 8; s++, x += dx, y += dy) {
      const q = c[y * 8 + x];
      if (hit === null) { if (!q) { if (king) continue; break; } if (own(q, w)) break; if (!king && s > 1) break; hit = y * 8 + x; }
      else { if (q) break; out.push({ t: y * 8 + x, x: hit, d: [dx, dy] }); if (!king) break; }
    }
  }
  return out;
};
const deep = (c, p, w, last) => { // en uzun yeme zinciri
  let best = 0;
  for (const j of jumps(c, p, w, last)) { const n = [...c]; n[j.t] = n[p]; n[p] = 0; n[j.x] = 0; best = Math.max(best, 1 + deep(n, j.t, w, j.d)); }
  return best;
};
const damaMoves = (B, w) => {
  const from = B.cont ? [B.cont.p] : B.c.map((x, i) => own(x, w) ? i : -1).filter(i => i >= 0), last = B.cont?.d;
  let all = [], max = 0;
  for (const f of from) for (const j of jumps(B.c, f, w, last)) {
    const n = [...B.c]; n[j.t] = n[f]; n[f] = 0; n[j.x] = 0; const len = 1 + deep(n, j.t, w, j.d);
    if (len > max) { max = len; all = []; } if (len === max) all.push({ f, ...j, len });
  }
  if (max || B.cont) return all;
  for (const f of from) {
    const king = B.c[f] === w.toUpperCase(), fw = w === 'h' ? -1 : 1;
    for (const [dx, dy] of DIRS) {
      if (!king && dy === -fw) continue;
      for (let x = f % 8 + dx, y = (f >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8 && !B.c[y * 8 + x]; x += dx, y += dy) { all.push({ f, t: y * 8 + x }); if (!king) break; }
    }
  }
  return all;
};
turnGame('dama', {
  title: 'Dama', desc: 'Türk daması, 16 taşla', color: '#2e4a3a',
  icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="5" fill="none" stroke="#fff" stroke-width="1.6"/></svg>',
  cfg: { rounds: 1 }, setup: [roundsField([1, 3])],
  rules: 'Taşlar düz ileri ya da yana bir kare gider, çapraz gitmez. Yemek zorunludur ve en çok taş yiyen yol seçilir. Son sıraya ulaşan taş dama olur, düz çizgide istediği kadar gider. Taşı biten ya da hamlesi kalmayan kaybeder. Oynayabileceğin taşlar işaretlenir.',
  init: () => { const c = Array(64).fill(0); for (let i = 8; i < 24; i++) { c[i] = 'g'; c[i + 32] = 'h'; } return { c, cont: null, at: null, idle: 0 }; },
  move(B, who, m) {
    const j = damaMoves(B, who).find(x => x.f === m?.f && x.t === m?.t); if (!j) return false;
    const man = B.c[j.f] === who; B.c[j.t] = B.c[j.f]; B.c[j.f] = 0; B.at = j.t;
    if (j.x !== undefined) { B.c[j.x] = 0; if (j.len > 1) { B.cont = { p: j.t, d: j.d }; return { again: true }; } }
    B.cont = null; B.idle = man || j.x !== undefined ? 0 : B.idle + 1;
    if (B.c[j.t] === who && j.t >> 3 === (who === 'h' ? 0 : 7)) B.c[j.t] = who.toUpperCase();
    const o = other(who), next = damaMoves(B, o), n = w => B.c.filter(x => own(x, w)).length;
    if (!next.length) return { end: point(who) };
    if (B.idle >= 40 || (n('h') === 1 && n('g') === 1 && next[0].x === undefined && !damaMoves(B, who).some(x => x.x !== undefined))) return { end: point(null) };
    return {};
  },
  draw(v, o, my, B) {
    const L = local('dama', v, { sel: null }), mv = my ? damaMoves(B, role) : [], sel = B.cont ? B.cont.p : mv.some(m => m.f === L.sel) ? L.sel : null;
    const order = [...Array(64).keys()]; if (role === 'g') order.reverse();
    return `<div class="grid dama" style="--n:8">${order.map(i => { const x = B.c[i], w = x && x.toLowerCase(), to = sel !== null && mv.some(m => m.f === sel && m.t === i), can = mv.some(m => m.f === i);
      return `<button class="${B.at === i ? 'at' : ''} ${sel === i ? 'sel' : ''} ${can ? 'can' : ''} ${to ? 'to' : ''}" ${to ? B_({ f: sel, t: i }) : can ? `data-s="${i}"` : 'disabled'} aria-label="${'ABCDEFGH'[i % 8]}${8 - (i >> 3)} ${x ? (w === role ? 'senin' : 'karşının') + (x === w ? ' taşın' : ' daman') : 'boş'}">${x ? `<i class="${cls(w)}">${x !== w ? '★' : ''}</i>` : ''}</button>`; }).join('')}</div>
      ${mv[0]?.x !== undefined ? '<p class="msg you">Taş yemek zorundasın</p>' : ''}`;
  },
  bind: v => on('[data-s]', e => ui.set('dama', { rid: v.rid, sel: +e.dataset.s }))
});

/* Reversi */
const flips = (c, i, w) => {
  if (c[i]) return []; const out = [];
  for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
    if (!dx && !dy) continue; const run = []; let x = i % 8 + dx, y = (i >> 3) + dy;
    while (x >= 0 && y >= 0 && x < 8 && y < 8 && c[y * 8 + x] === other(w)) { run.push(y * 8 + x); x += dx; y += dy; }
    if (run.length && x >= 0 && y >= 0 && x < 8 && y < 8 && c[y * 8 + x] === w) out.push(...run);
  }
  return out;
};
const revCan = (c, w) => c.some((_, i) => flips(c, i, w).length);
turnGame('reversi', {
  title: 'Reversi', desc: 'Araya al, renklerini çevir', color: '#0d6b62',
  icon: '<svg viewBox="0 0 24 24"><circle cx="8.500" cy="12" r="6.500" fill="currentColor"/><circle cx="16" cy="12" r="6" fill="#fff" stroke="currentColor" stroke-width="2"/></svg>',
  rules: 'Karşının taşlarını kendi iki taşının arasına alınca hepsi senin rengine döner. Noktalı karelere oynayabilirsin. Tahta dolunca taşı çok olan kazanır.',
  init: () => { const c = Array(64).fill(0); c[27] = c[36] = 'g'; c[28] = c[35] = 'h'; return { c, at: null, sc: { h: 2, g: 2 }, pass: null }; },
  move(B, who, i) {
    if (!int(i, 64)) return false; const f = flips(B.c, i, who); if (!f.length) return false;
    [i, ...f].forEach(k => { B.c[k] = who; }); B.at = i; B.pass = null;
    for (const w of ['h', 'g']) B.sc[w] = B.c.filter(x => x === w).length;
    if (revCan(B.c, other(who))) return {};
    if (!revCan(B.c, who)) return { end: { ...B.sc } };
    B.pass = other(who); return { again: true };
  },
  say: (v, o, my) => v.B.pass ? v.B.pass === role ? ['Hamlen yok, sıra geçti', 'you'] : [`${v.names[o]} oynayamadı, yine sende`, 'me'] : null,
  draw: (v, o, my, B) => `<div class="grid rev" style="--n:8">${B.c.map((x, i) => { const ok = my && flips(B.c, i, role).length;
    return `<button class="${B.at === i ? 'at' : ''} ${ok ? 'to' : ''}" ${ok ? B_(i) : 'disabled'} aria-label="${'ABCDEFGH'[i % 8]}${(i >> 3) + 1} ${x ? x === role ? 'senin' : 'karşının' : 'boş'}">${x ? `<i class="${cls(x)}"></i>` : ''}</button>`; }).join('')}</div>`
});

/* Sayı Tut: 4 farklı rakam */
const num4 = s => typeof s === 'string' && /^\d{4}$/.test(s) && new Set(s).size === 4;
const rate = (g, s) => { const p = [...g].filter((d, i) => s[i] === d).length; return { p, m: [...g].filter(d => s.includes(d)).length - p }; };
turnGame('sayi', {
  title: 'Sayı Tut', desc: 'Dört haneli gizli sayıyı çöz', color: '#5a2a5e', icon: '42?',
  cfg: { rounds: 1 }, setup: [roundsField([1, 3, 5])],
  rules: 'İkiniz de rakamları farklı 4 haneli bir sayı tutarsınız. Sırayla tahmin edin: + doğru rakam doğru yerde, − doğru rakam yanlış yerde demektir. Karşının sayısını ilk bulan kazanır.',
  init: () => ({ s: { h: null, g: null }, t: { h: [], g: [] } }), free: B => !(B.s.h && B.s.g), pause: 6000,
  hide: (B, ph) => ph === 'show' ? B : { ...B, s: { h: !!B.s.h, g: !!B.s.g } },
  move(B, who, x) {
    if (!num4(x)) return false;
    if (!(B.s.h && B.s.g)) { if (B.s[who]) return false; B.s[who] = x; return { again: true }; }
    const r = rate(x, B.s[other(who)]); B.t[who].push({ x, ...r });
    return r.p === 4 ? { end: point(who) } : {};
  },
  say: (v, o, my) => v.B.s.h && v.B.s.g ? my ? ['Sıra sende, tahmin et', 'me'] : null : v.B.s[role] ? [`${v.names[o]} sayı tutuyor…`, ''] : ['Gizli sayını tut', 'me'],
  draw(v, o, my, B) {
    const L = local('sayi', v, { x: '', mine: '' }), ready = B.s.h && B.s.g, wait = !ready && B.s[role], act_ = my && !wait && v.phase === 'play';
    const col = r => `<div><div class="label ${cls(r)}">${r === role ? 'Senin tahminlerin' : esc(v.names[r])}</div><ol class="tries">${B.t[r].map(t => `<li><b>${t.x}</b><span>+${t.p} −${t.m}</span></li>`).join('')}</ol></div>`;
    return `${v.phase === 'show' ? `<p class="case">${esc(v.names[o])} şunu tutmuştu: <b>${esc(B.s[o])}</b></p>` : `<div class="word">${[0, 1, 2, 3].map(i => `<b>${esc(L.x[i] || '')}</b>`).join('')}</div>
      <div class="keys num">${[...'1234567890'].map(d => `<button data-d="${d}" ${act_ && L.x.length < 4 && !L.x.includes(d) ? '' : 'disabled'}>${d}</button>`).join('')}</div>
      <div class="row" style="margin:10px 0 16px"><button id="del" ${L.x ? '' : 'disabled'}>Sil</button><button class="main" id="okn" ${act_ && L.x.length === 4 ? '' : 'disabled'}>${ready ? 'Tahmin et' : wait ? 'Bekleniyor' : 'Bu sayıyı tut'}</button></div>`}
      ${L.mine && v.phase !== 'show' ? `<p class="soft">Senin gizli sayın: <b>${esc(L.mine)}</b></p>` : ''}${ready ? `<div class="two">${col(role)}${col(o)}</div>` : ''}`;
  },
  bind(v, send) {
    const L = ui.d.sayi;
    on('[data-d]', e => ui.set('sayi', { ...L, x: L.x + e.dataset.d }));
    on('#del', () => ui.set('sayi', { ...L, x: L.x.slice(0, -1) }));
    on('#okn', () => { const x = L.x; send(x); ui.set('sayi', { ...L, x: '', mine: L.mine || x }); });
  }
});

/* Beni Tanı: biri kendi cevabını seçer, diğeri tahmin eder */
const KNOW = `Tatilde ilk tercihi?|Deniz kenarı|Dağ evi|Şehir gezmek|Evde dinlenmek
Canı sıkkınken ne yapar?|Yalnız kalır|Birine anlatır|Yemek yer|Müzik dinler
Süper gücü olsa hangisini seçerdi?|Uçmak|Görünmezlik|Zihin okumak|Zamanı durdurmak
Hafta sonu sabahı?|Erken kalkar|Öğlene kadar uyur|Uzun kahvaltı yapar|Dışarı çıkar
Gece acıkınca ne yer?|Tatlı|Tost|Çerez ya da cips|Hiçbir şey
En sevdiği mevsim?|İlkbahar|Yaz|Sonbahar|Kış
Piyangodan para çıksa ilk ne yapardı?|Dünyayı gezerdi|Ev alırdı|Araba alırdı|Biriktirirdi
Film gecesinde ne açar?|Komedi|Korku|Romantik|Aksiyon
Issız adaya ne götürürdü?|Telefon|Kitap|Çakı|Sevdiği birini
Hangisine hayır diyemez?|Çikolata|Kahve|Pizza|Dondurma
Tartışınca ne yapar?|Hemen barışmak ister|Biraz susar|Uzun uzun konuşur|Şakaya vurur
Hangi hayvan olurdu?|Kedi|Köpek|Kartal|Panda
Telefonunda en çok ne var?|Fotoğraf|Oyun|Müzik|Ekran görüntüsü
Hediye olarak ne ister?|El yapımı bir şey|Teknolojik bir alet|Kıyafet|Sürpriz bir gezi
Bir işe nasıl başlar?|Plan yaparak|Son dakikada|Hemen dalarak|Önce kahve içerek
Partide nerededir?|Dans pistinde|Yemeklerin yanında|Bir köşede sohbette|Eve dönüş yolunda
Kayboldunuz, ne yapar?|Haritaya bakar|Birine sorar|Yürümeye devam eder|Panikler
Hangi yemekten asla bıkmaz?|Makarna|Et yemekleri|Hamur işi|Ev yemekleri
Sabah ilk ne yapar?|Telefona bakar|Yüzünü yıkar|Kahve içer|Beş dakika daha uyur
Ünlü olsa neyle ünlü olurdu?|Müzikle|Oyunculukla|Sporla|Bir icatla
En çok neye sinirlenir?|Geç kalınmasına|Yalana|Dağınıklığa|Sessiz kalınmasına
Zaman makinesiyle nereye gider?|Geçmişe|Geleceğe|Çocukluğuna|Hiçbir yere
İdeal buluşma?|Sinema|Uzun yürüyüş|Güzel bir yemek|Evde oyun gecesi
Yağmur yağınca?|Pencereden izler|Islanmayı sever|Söylenir|Uykusu gelir
Araba yolculuğunda ne yapar?|Müziği seçer|Uyur|Yolu tarif eder|Sürekli konuşur
Hangi konuda iddialıdır?|Yemek yapmak|Yön bulmak|Film bilgisi|Oyunlar
Alışverişte nasıldır?|Hızlıca alır çıkar|Her yeri gezer|Listeyle gider|Hiç sevmez
Dışarıda ne sipariş eder?|Hep aynı şeyi|Yeni bir şey|Karşısındakiyle aynısını|En doyurucu olanı
Hangi sosu seçer?|Ketçap|Mayonez|Acı sos|Hiçbiri
Bir gün yer değiştirseniz ilk ne yapardı?|Telefonuna bakardı|Uyurdu|Alışveriş yapardı|Arkadaşlarını şaşırtırdı
En çok ne biriktirir?|Anı eşyası|Kıyafet|Para|Dijital fotoğraf
Çay mı kahve mi?|Çay|Türk kahvesi|Filtre kahve ya da latte|İkisi de değil`.split('\n').map(l => { const [q, ...o] = l.split('|'); return { id: q, o }; });
turnGame('tani', {
  title: 'Beni Tanı', desc: 'Onu ne kadar iyi tanıyorsun?', color: '#b02a5b', icon: '♥',
  cfg: { rounds: 10 }, setup: [roundsField([6, 10, 20])],
  rules: 'Her soru sırayla birinizle ilgili. O kendi cevabını gizlice seçer, diğeri tahmin eder. Doğru tahmin 1 puan.',
  free: () => true, pause: 4000,
  init: S => ({ q: pickFresh(S, 'tani', KNOW), p: { h: null, g: null } }),
  hide: (B, ph) => ph === 'show' ? B : { ...B, p: { h: B.p.h !== null, g: B.p.g !== null } },
  move(B, who, i) {
    if (!int(i, 4) || B.p[who] !== null) return false; B.p[who] = i;
    return B.p.h === null || B.p.g === null ? { again: true } : { end: point(B.p.h === B.p.g ? other(B.turn) : null) };
  },
  say: (v, o) => v.B.p[role] ? [`${v.names[o]} seçiyor…`, ''] : v.B.turn === role ? ['Bu soru seninle ilgili', 'me'] : [`${v.names[o]} ne derdi?`, 'you'],
  result: (v, o) => { const mineQ = v.B.turn === role, ok = v.B.p.h === v.B.p.g; return mineQ ? ok ? [`${v.names[o]} seni tanıyor!`, 'you'] : [`${v.names[o]} bilemedi`, ''] : ok ? ['Doğru bildin!', 'me'] : ['Bu sefer olmadı', '']; },
  draw(v, o, my, B) {
    const show = v.phase === 'show', S_ = B.turn, L = local('tani', v, { x: null });
    return `<p class="soft" style="margin:8px 0 0">${esc(v.names[S_])} hakkında</p><h2 style="font-size:28px">${esc(B.q.id)}</h2><div class="opts">${B.q.o.map((t, i) => {
      const tag = show ? [B.p[S_] === i && `${esc(v.names[S_])} seçti`, B.p[other(S_)] === i && `${esc(v.names[other(S_)])} tahmin etti`].filter(Boolean).join(', ') : L.x === i ? 'Seçimin' : '';
      return `<button class="opt ${show && B.p[S_] === i ? 'ok' : ''}" data-x="${i}" ${show || B.p[role] ? 'disabled' : ''}><span>${esc(t)}${tag ? `<small>${tag}</small>` : ''}</span></button>`; }).join('')}</div>`;
  },
  bind: (v, send) => on('[data-x]', e => { if (v.phase !== 'play' || v.B.p[role]) return; send(+e.dataset.x); ui.set('tani', { rid: v.rid, x: +e.dataset.x }); })
});
