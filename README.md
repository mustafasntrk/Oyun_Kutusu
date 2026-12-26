# Oyun Kutusu

İki kişilik, eşzamanlı ve sesli oyunlar. Hesap ya da sunucu gerekmez; GitHub Pages'te çalışır, telefona uygulama gibi kurulabilir.

## Oyunlar

- **isiM şehiR**: İkinize aynı harf gelir. Farklı cevap 10, aynı cevap 5, yalnızca biriniz bulduysa 20 puan.
- **Hangi Ülke?**: Haritada boyanan ülkeyi üç şıktan ilk bilen 1 puan alır.

## Yeni oyun ekleme

1. `games/` içinde yeni bir dosya aç ve `Games.anahtar = { ... }` tanımla. Örnek: `games/harita.js`.
2. `index.html` içine dosyanın `<script>` satırını ekle. Oyun menüde kendiliğinden görünür.

Tanım alanları: `title`, `desc`, `color`, `icon`, `cfg` (varsayılan ayarlar), `setup` (ayar seçenekleri), `rules`,
`start(S)` ve `tick(S, a, b, now)` (yalnızca hakemde; bitince `S.phase = 'over'`), `pub(S, a, b)` (iki tarafa giden durum, `tot` içermeli),
`live` ve `fresh(v)` (yeni turda oyuncunun boş durumu), `render(v, o)`, `clock(v, left)`, `table(v, o)`.

## Teknik

- `app.js` oda, menü ve ortak ekranlar; `net.js` bağlantı; `voice.js` sesli konuşma; `sw.js` uygulama önbelleği.
- Mesajlar herkese açık MQTT aracılarından (EMQX, HiveMQ) geçer ve oda kodundan türetilen anahtarla (AES-GCM) şifrelenir. Kodu bilen odaya girebilir.
- Ses WebRTC ile cihazdan cihaza gider. TURN sunucusu olmadığından bazı mobil ağlarda bağlanmayabilir.
- Harita verisi: Natural Earth (kamu malı), `world-atlas` paketinden sadeleştirildi.
