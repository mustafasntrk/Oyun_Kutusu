/* Dedektiflik oyunları */
'use strict';
/* Bir ele ait, yalnızca bu ekrandaki seçimler; yeni elde sıfırlanır */
const local = (key, v, init) => ui.d[key]?.rid === v.rid ? ui.d[key] : ui.d[key] = { rid: v.rid, ...init };
const myTurn = v => v.phase === 'play' && !v.left && v.B.turn === role;

const CARDS = [
  ['Aşçı Nuri', '👨‍🍳'], ['Bahçıvan Selim', '🧑‍🌾'], ['Ressam Lale', '👩‍🎨'], ['Doktor Cem', '👨‍⚕️'], ['Piyanist Defne', '👩‍🎤'], ['Kaptan Rıza', '👨‍✈️'],
  ['Kütüphane', '📚'], ['Mutfak', '🍲'], ['Sera', '🌿'], ['Çatı katı', '🕸️'], ['Garaj', '🚗'], ['Müzik odası', '🎹'],
  ['Maymuncuk', '🗝️'], ['Halat', '🪢'], ['El feneri', '🔦'], ['Merdiven', '🪜'], ['Eldiven', '🧤'], ['Tornavida', '🪛']
];
const ASKS = ['Kim çaldı?', 'Nereye sakladı?', 'Ne kullandı?'];
const LOOT = ['Elmas kolye', 'Altın saat', 'Eski tablo', 'Gizli tarif defteri', 'Antika vazo', 'Hazine haritası'];
const trio = a => Array.isArray(a) && a.length === 3 && a.every((c, i) => int(c, 18) && Math.floor(c / 6) === i);
turnGame('dedektif', {
  title: 'Dedektif', desc: 'Sorgula, ele, suçluyu bul', color: '#3b2f63',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/></svg>',
  cfg: { rounds: 1 }, setup: [{ k: 'rounds', label: 'Vaka sayısı', opts: [1, 3, 5].map(n => [n, n + ' vaka']) }],
  rules: 'Konakta hırsızlık var: kim çaldı, nereye sakladı, ne kullandı? Üç kart gizli çözümdür. Kalanların 6\'sı sende, 6\'sı karşında, 3\'ü açıkta. Sıran gelince üç kart sor; karşında biri varsa oyun birini sana gösterir. Emin olunca suçla: doğruysa vaka senin, yanlışsa karşının.',
  pause: 7000,
  init() {
    const sol = [0, 6, 12].map(b => b + Math.floor(Math.random() * 6)), rest = mix(CARDS.map((_, i) => i).filter(i => !sol.includes(i)));
    return { loot: mix(LOOT)[0], sol, hand: { h: rest.slice(0, 6), g: rest.slice(6, 12) }, open: rest.slice(12), log: [], acc: null };
  },
  hide: (B, ph) => ph === 'show' ? B : { ...B, sol: null },
  move(B, who, m) {
    if (trio(m?.acc)) { const ok = m.acc.every((c, i) => c === B.sol[i]); B.acc = { who, c: m.acc, ok }; return { end: point(ok ? who : other(who)) }; }
    if (!trio(m?.ask)) return false;
    const has = m.ask.filter(c => B.hand[other(who)].includes(c)), seen = B.log.filter(l => l.who === who).map(l => l.card);
    const fresh = has.filter(c => !seen.includes(c));
    B.log.push({ who, q: m.ask, card: mix(fresh.length ? fresh : has)[0] ?? null });
    return {};
  },
  say: (v, o, my) => my ? ['Sıra sende: sor ya da suçla', 'me'] : null,
  result: (v, o) => v.B.acc.ok ? v.B.acc.who === role ? ['Vakayı çözdün!', 'me'] : [`${v.names[o]} vakayı çözdü`, 'you']
    : v.B.acc.who === role ? [`Yanlış suçladın, vaka: ${v.names[o]}`, 'you'] : [`${v.names[o]} yanlış suçladı, vaka senin!`, 'me'],
  draw(v, o, my, B) {
    const L = local('dedektif', v, { sel: [null, null, null], sure: false }), nm = c => CARDS[c][1] + ' ' + CARDS[c][0];
    if (v.phase === 'show') return `<div class="sheet"><h2>Çözüm</h2>${B.sol.map((c, i) => `<p><span class="soft">${ASKS[i]}</span><br><b style="font-size:21px">${nm(c)}</b></p>`).join('')}
      ${B.acc.ok ? '' : `<p class="soft" style="margin:0">Suçlama: ${B.acc.c.map(c => esc(CARDS[c][0])).join(', ')}</p>`}</div>`;
    const mineL = B.log.filter(l => l.who === role), out = new Set([...B.hand[role], ...B.open, ...mineL.map(l => l.card).filter(c => c !== null)]);
    // karşıda çıkmayan ve bende ya da açıkta olmayan kart çözümdür
    const star = new Set(mineL.filter(l => l.card === null).flatMap(l => l.q).filter(c => !out.has(c)));
    const last = B.log.slice(-6).reverse().map(l => `<li class="${cls(l.who)}"><b>${l.who === role ? 'Sen sordun' : esc(v.names[o]) + ' sordu'}:</b> ${l.q.map(c => CARDS[c][0]).join(', ')}. ${
      l.who === role ? l.card === null ? 'Hiçbiri karşında yok!' : `Sana <b>${CARDS[l.card][0]}</b> gösterildi.` : l.card === null ? 'Sende hiçbiri yoktu.' : `Senden <b>${CARDS[l.card][0]}</b> gösterildi.`}</li>`).join('');
    const full = L.sel.every(c => c !== null);
    return `<p class="case"><b>${esc(B.loot)}</b> çalındı!</p>
      ${ASKS.map((t, g) => `<div class="label">${t}</div><div class="clues">${[0, 1, 2, 3, 4, 5].map(i => { const c = g * 6 + i, k = B.hand[role].includes(c) ? 'sende' : B.open.includes(c) ? 'açıkta' : out.has(c) ? 'karşında' : star.has(c) ? 'çözüm!' : '';
        return `<button data-c="${c}" class="${out.has(c) ? 'out' : star.has(c) ? 'star' : ''}" aria-pressed="${L.sel[g] === c}"><span>${CARDS[c][1]}</span>${CARDS[c][0]}<small>${k}</small></button>`; }).join('')}</div>`).join('')}
      <div class="row"><button class="main" id="ask" ${my && full ? '' : 'disabled'}>${my ? full ? 'Sor' : 'Üç kart seç' : 'Sıranı bekle'}</button><button id="acc" ${my && full ? '' : 'disabled'}>${L.sure ? 'Emin misin? Suçla' : 'Suçla'}</button></div>
      ${last ? `<ul class="log">${last}</ul>` : '<p class="soft" style="margin-top:14px">Kendi kartlarını ve açıktaki kartları eledik. Kalanlardan birer tane seçip sor.</p>'}`;
  },
  bind(v, send) {
    const L = local('dedektif', v, { sel: [null, null, null], sure: false });
    on('[data-c]', e => { const c = +e.dataset.c, sel = [...L.sel], g = Math.floor(c / 6); sel[g] = sel[g] === c ? null : c; ui.set('dedektif', { ...L, sel, sure: false }); });
    on('#ask', () => { if (myTurn(v)) { send({ ask: L.sel }); ui.set('dedektif', { rid: v.rid, sel: [null, null, null], sure: false }); } });
    on('#acc', () => { if (!myTurn(v)) return; if (!L.sure) return ui.set('dedektif', { ...L, sure: true }); send({ acc: L.sel }); });
  }
});

/* Görgü Tanığı: ipuçları sırayla açılır, hırsızı ilk bulan kazanır */
const HAIR = { siyah: '#23202b', sarı: '#f2c230', kızıl: '#c2491d', beyaz: '#d5d8e2' }, WEAR = { kırmızı: '#d43a3a', mavi: '#2f62d9', yeşil: '#23905a', mor: '#8345b5' };
const PEOPLE = 'Ada Baran Ceren Deniz Ege Feride Güneş Hakan İpek Kaan Melis Onur Pelin Rüzgar Seda Tuna'.split(' ');
const CASES = ['Pastaneden doğum günü pastası çalındı', 'Müzeden altın taç kayboldu', 'Parktan kırmızı bisiklet çalındı', 'Kütüphaneden tek nüsha kitap kayboldu', 'Sahaftan imzalı plak çalındı', 'Köşkün bahçesinden gümüş heykel kayboldu', 'Çarşıdan antika saat çalındı', 'Komşunun meşhur turşu kavanozu kayboldu'];
const face = p => `<svg viewBox="0 0 80 84" aria-hidden="true"><path d="M8 84c0-20 14-26 32-26s32 6 32 26z" fill="${WEAR[p.w]}"/><path d="M17 40c0-20 9-30 23-30s23 10 23 30v14H17z" fill="${HAIR[p.h]}"/><path d="M33 50h14v14H33z" fill="#e3ae86"/><ellipse cx="40" cy="38" rx="17" ry="20" fill="#f3c6a1"/><path d="M22 33c2-13 9-17 18-17s16 4 18 17c-9-1-13-5-18-9-5 5-10 8-18 9z" fill="${HAIR[p.h]}"/><circle cx="33" cy="39" r="2.3" fill="#23202b"/><circle cx="47" cy="39" r="2.3" fill="#23202b"/><path d="M34 49q6 4 12 0" stroke="#8d4a3a" stroke-width="2" fill="none" stroke-linecap="round"/>${
  p.g ? '<g fill="#fff6" stroke="#23202b" stroke-width="2.4"><circle cx="32" cy="39" r="6.5"/><circle cx="48" cy="39" r="6.5"/><path d="M38.500 39h3"/></g>' : ''}${p.a ? '<path d="M24 57q16 9 32 0l2 9q-18 8-36 0z" fill="#f08a24"/><path d="M46 63l10-1 2 18-10 1z" fill="#d9720f"/>' : ''}${p.s ? '<path d="M22 24c0-14 8-20 18-20s18 6 18 20z" fill="#3d5a4c"/><path d="M14 23h52v6H14z" fill="#2b4337"/>' : ''}</svg>`;
const CLUE = { h: p => `Hırsızın saçı ${p.h}`, w: p => `Üstünde ${p.w} bir kıyafet vardı`, g: p => p.g ? 'Gözlük takıyordu' : 'Gözlüğü yoktu', s: p => p.s ? 'Şapkası vardı' : 'Şapkası yoktu', a: p => p.a ? 'Atkı takıyordu' : 'Atkısı yoktu' };
const CLUE_MS = 5000;
let tanikRid = -1, tanikAt = 0;
turnGame('tanik', {
  title: 'Görgü Tanığı', desc: 'İpuçlarını dinle, hırsızı yakala', color: '#8a3324',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  cfg: { rounds: 5 }, setup: [roundsField([3, 5, 10])],
  rules: '12 şüpheli var. Beş saniyede bir yeni ipucu gelir. Hırsızı ilk yakalayan puanı alır; erken davranabilirsin ama yanlış suçlarsan o turda hakkın biter.',
  free: () => true, pause: 4500,
  init() {
    const all = []; for (const h in HAIR) for (const w in WEAR) for (let b = 0; b < 8; b++) all.push({ h, w, g: b & 1, s: b >> 1 & 1, a: b >> 2 & 1 });
    const c = mix(all)[0], ks = mix(Object.keys(CLUE)), rest = all.filter(p => p !== c);
    // ipuçlarını tek tek eleyecek benzerler ve rastgele kişiler
    const near = ks.map(k => mix(rest.filter(p => p[k] !== c[k] && ks.every(j => j === k || p[j] === c[j])))[0]);
    const names = mix(PEOPLE), who = mix([c, ...near, ...mix(rest.filter(p => !near.includes(p))).slice(0, 6)]);
    return { who: who.map((p, i) => ({ ...p, n: names[i] })), t: who.indexOf(c), clues: ks.map(k => CLUE[k](c)), story: mix(CASES)[0], p: { h: null, g: null } };
  },
  hide: (B, ph) => ph === 'show' ? B : { ...B, t: null },
  move(B, who, i) {
    if (!int(i, 12) || B.p[who] !== null) return false;
    B.p[who] = i;
    return i === B.t ? { end: point(who) } : B.p[other(who)] !== null ? { end: point(null) } : { again: true };
  },
  say: (v, o) => v.B.p[role] !== null ? [`Yanlış kişi! Sıra ${v.names[o]} oyuncusunda`, 'you'] : v.B.p[o] !== null ? [`${v.names[o]} yanıldı, acele etme`, 'me'] : ['Hırsız kim?', ''],
  result: (v, o) => v.last[role] ? ['Hırsızı yakaladın!', 'me'] : v.last[o] ? [`${v.names[o]} yakaladı`, 'you'] : ['Hırsız kaçtı', ''],
  draw(v, o, my, B) {
    if (tanikRid !== v.rid) { tanikRid = v.rid; tanikAt = performance.now(); ui.d.tanik = null; }
    const L = local('tanik', v, { n: 1, sel: null }), show = v.phase === 'show', n = show ? 5 : L.n, off = B.p[role] !== null || show;
    return `<p class="case">${esc(B.story)}!</p><ol class="hints">${B.clues.map((c, i) => i < n ? `<li>${c}</li>` : '<li class="soft">…</li>').join('')}</ol>
      <div class="faces">${B.who.map((p, i) => `<button data-f="${i}" ${off ? 'disabled' : ''} aria-pressed="${L.sel === i}" class="${show && B.t === i ? 'thief' : B.p[role] === i ? 'miss' : ''}" aria-label="${p.n}: ${p.h} saç, ${p.w} kıyafet${p.g ? ', gözlük' : ''}${p.s ? ', şapka' : ''}${p.a ? ', atkı' : ''}">${face(p)}<small>${p.n}</small></button>`).join('')}</div>
      <button class="main" id="cat" ${off || L.sel === null ? 'disabled' : ''}>${!off && L.sel !== null ? `Hırsız ${B.who[L.sel].n}!` : show ? `Hırsız: ${B.who[B.t].n}` : off ? 'Bu turda hakkın bitti' : 'Bir şüpheli seç'}</button>`;
  },
  bind(v, send) {
    on('[data-f]', e => ui.set('tanik', { ...ui.d.tanik, sel: +e.dataset.f }));
    on('#cat', e => { if (v.phase !== 'play' || v.left) return; e.disabled = true; send(ui.d.tanik.sel); });
  }
});
Games.tanik.clock = v => {
  const L = ui.d.tanik; if (v.phase !== 'play' || L?.rid !== v.rid) return;
  const n = Math.min(5, 1 + Math.floor((performance.now() - tanikAt) / CLUE_MS));
  if (n > L.n) ui.set('tanik', { ...L, n });
};
