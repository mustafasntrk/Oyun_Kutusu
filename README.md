# isiM şehiR

İki kişilik, eşzamanlı ve sesli isim şehir oyunu. Kurulum, hesap ya da sunucu gerekmez; sayfa GitHub Pages'te çalışır.

## Nasıl oynanır

1. Adını yaz, **Oda kur**'a bas, linki gönder.
2. Karşı taraf linki açıp katılınca oyunu başlat.
3. İkinize aynı anda aynı harf gelir. Biri "Bitirdim" deyince diğerine 10 saniye kalır.
4. Puanlar: farklı cevap 10, aynı cevap 5, yalnızca sen bulduysan 20. Tek harf puan almaz. Uydurma cevaba dokunup itiraz edebilirsin.
5. Konuşmak için ikiniz de alttaki **Sesli konuş**'a basın.

## Teknik

- `game.js` oyun kuralları ve ekranlar, `net.js` bağlantı, `voice.js` sesli konuşma.
- Oyun mesajları herkese açık MQTT aracılarından (EMQX, HiveMQ) geçer ve oda kodundan türetilen anahtarla (AES-GCM) şifrelenir. Kodu bilen odaya girebilir.
- Ses WebRTC ile cihazdan cihaza gider. TURN sunucusu olmadığından bazı mobil ağlarda ses bağlanmayabilir; oyun yine çalışır.
