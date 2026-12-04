---
name: gta6-easteregg-shorts
description: GTA 6 easter egg Shorts motorunu çalıştırır - yeni keşfedilen easter egg'leri bulur, en az iki kaynakla doğrular, keşif kliplerinden kısa kesitlerle hızlı tempolu İngilizce anlatımlı dikey Shorts kurar ve inceleme paketine koyar (yüklemez). "GTA 6 easter egg Shorts üret", "motoru çalıştır", "yeni easter egg bul", "easter egg taraması yap", "GTA 6 Shorts kuyruğu", "UFO/easter egg videosunu yeniden üret", "sunuculu GTA 6 Shorts" dendiğinde kullan. Also use for "make GTA 6 easter egg Shorts", "run the Shorts engine", "find new GTA 6 easter eggs", "scan for easter eggs".
---

# Oyun easter egg / gizem Shorts motoru (varsayılan oyun: GTA 6)

<!-- MOTOR_KOKU -->Motor kökü: bu deponun kökü (`motor.sh`, `AGENTS.md`, `README.md` aynı dizinde). Komutları orada çalıştır.
Bu skill yalnız yön verir; komutların ve kuralların doğrusu motorun içindedir. Başlamadan `README.md`'yi oku.
EEL veri kökleri varsayılan olarak `kanallar/easter-egg-lab/` altındadır. Aşağıdaki `isler/`, `kuyruk/`, `inceleme/` ve `izin/` yolları bu köklere göre kısaltılmıştır. Etkin yolu `python3 bin/oyun.py yol <kök>` ile bul.
İnsan için tek arayüz native macOS uygulamasıdır: `./motor.sh masaustu` (sunucuyu kendisi başlatır; ajan bunu açmaz, insan kapılarını tıklamaz).

**Oyun:** işin oyunu `isler/<iş>/is.json > oyun`'dan gelir (`topla --aday` yazar); kurgu ajanı bunu `cekimler.json > ayar.oyun`'a {ad, kisa_ad, takma_adlar, yayinci} olarak kopyalar. İkisi farklıysa `is.json` kazanır (kontrol, render, paket, izin onu okur). İkisi de yoksa varsayılan GTA 6 (ad "GTA 6", takma ad "GTA VI", yayıncı Rockstar Games). `<OYUN>` = bu çözülmüş oyun. Metinlerdeki "GTA 6" geçen yerler örnek ya da varsayılandır.
**Tür kataloğu:** `ayar.json > turler` (gizem, easter-egg, gizli-yer, yeni-kesif; ipucu ve hikaye `uretilebilir: false`, otomatik üretilemez).

## Akış

| Adım | Komut / talimat |
|---|---|
| TARA | `./motor.sh tara` (varsayılan oyun) ya da `./motor.sh tara --oyun "<OYUN>" [--kisa-ad X] [--takma X ...] [--yayinci X] --tur <anahtar>` (başka oyunda `--tur` zorunlu) → kuyruk `kuyruk/` (GTA 6) ya da `kuyruk/<oyun-slug>/`, aday kimliği `<oyun-slug>--<konu>` (`<oyun-slug>` = `--oyun` adının küçük harfli ASCII sluğu, örnek: "Red Dead Redemption 2" → `red-dead-redemption-2`; `--kisa-ad` yalnız üst bandı etkiler); ajan puanı: `istemler/tara.md` |
| DOĞRULA | `./motor.sh dogrula [--oyun "<OYUN>"]` → o kuyruğun `ONAY.md` (>= 2 bağımsız kaynak, kayıtta `video_kaynak`; kara liste işaretli olan hazır olamaz; başka oyunun tarama dosyası reddedilir) |
| ONAY (insan) | `./motor.sh onayla <aday_id>` (kuyruğu kimlikten bulur) — test koşusunda ajan onayı ancak `--not "test için ajan onayı"` ile |
| TOPLA | `./motor.sh topla <iş> <aday_id>` (o oyunun kuyruğunu okur; bilinmeyen aday hatadır; indirme, künye, whisper dökümü, kare sayfaları — `bin/kare_sayfasi.py`) |
| YAZ | `istemler/yaz.md` → `isler/<iş>/metin.md` + `metin.txt` |
| SESLENDİR | `istemler/seslendir.md` → `./motor.sh seslendir <iş>` (Cartesia; anahtar Anahtar Zinciri'nden, asla yazdırma) → `./motor.sh sik <iş>` → `./motor.sh zaman <iş>` |
| MÜZİK (deneme) | `./motor.sh muzik-gecici <iş>` → `ses/muzik.wav` + `ses/muzik.json` (`gecici: true`); geçici olmayan parçayı `--uzerine-yaz` olmadan ezmez; yayın öncesi lisanslı müzik |
| KURGULA | `istemler/kurgu.md` → `cekimler.json`; deneme `./motor.sh kare <iş> 0.1,5,12`; ajan `kur` + `kontrol` çalıştırır |
| KONTROL + PAKET | ajan `kur` (render) + `kontrol` çalıştırır; paketleme (`./motor.sh paket <iş>` / `bitir`) sunucunun ya da insanın işidir (zamanlı koşuda `istemler/oto.md`: ajan `paket`'i kendisi çalıştırır, yalnız kontrol geçtiyse) → `inceleme/<tarih>-<iş>/` (kontrol düşerse paket çıkmaz; `paket-bilgi.json` + `ses/anlatim.wav`; "Not affiliated with …": `ayar.oyun` yoksa Rockstar Games, `yayinci` varsa o, yoksa "the game's developer or publisher") |

## Sunucu kipi

Harici bir araçta (ör. Shorts Studio) üretilen konuşan sunucu videosunu `isler/<iş>/sunucu/sunucu.mp4` olarak koy (9:16, kendi sesi, ekrana gömülü
yazısız); `cekimler.json`'da `ayar.kip: "sunucu"` + `ayar.sunucu` + `ayar.anlatim: "sunucu/sunucu.mp4"`; tek komut
`./motor.sh sunucu <iş> [dil]`. Düzen: üst %58 oyun klibi, alt %42 sunucu, altyazı sınırda, üst bant korunur. TTS gerekmez.

## Kalıcı kurallar (kontrol.py düşürür)

- **Kanca B:** ilk cümle "There's a/an <tuhaf şey> in <OYUN>, …"; ilk cümle oyunun adını, `kisa_ad`'ını ya da bir takma adı içermeli (büyük/küçük harf duyarlı).
- **Üst başlık bandı:** baştan sona "<KONU> IN <KISA AD>?" (`ayar.konu`); `ayar.oyun` varsa en küçük boyda bile sığmayan bant `kur.py` render hatasıdır, kontrol kuralı değil (`kisa_ad`'ı ya da konuyu kısalt); künye bandın altında, altyazı ortada.
- **Telif:** Shorts <= 59 sn; kaynak klip sesi tamamen kapalı (`kaynak_ses_db: null`);
  tek kaynaktan art arda <= 4 sn; en az 2 kaynak, hiçbiri > %55; ekranda `clip: @kanal` + açıklamada link;
  spoiler / ara sahne / çıplaklık yok; oyun içi radyo müziği yok. Özgün analiz katmanı (konum kartı, ok, daire,
  adım sayacı, kanıt/gönderme kartı) hedefi >= %50 (uyarı).
- **İzin:** şablon `izin/SABLON.md`, metin `bin/izin.py mesaj <iş>`, arşiv `izin/izinler.jsonl`. Motor mesaj GÖNDERMEZ.
- **Üretim inceleme paketiyle biter.** Açık YouTube yükleme isteği için [Gizli yükleme becerisini](../youtube-short-yukle/SKILL.md) kullan. Zamanlayıcıyı kullanıcı onaysız etkinleştirme.
- Yalnız doğrulanmış bilgi; `metin.md`'de iddia → dayanak tablosu.
- **Görünüm tek yerden:** `ayar.json > stil` (Montserrat, vurgu #FFD400, Shorts altyazısı, üst bant, künye kapsülü, kartlar).
  Görünümü kur.py'de sabit kodla değiştirme; stil bölümünü düzenle.

## İnsan kapıları

Aday onayı · kanca/son izleme (ajan sesi dinleyemez, yalnız ölçer) · izin mesajlarını gönderme · yükleme isteği ve herkese açık yayın kararı · zamanlayıcıyı açma.

## Sık hatalar

- Kaynak klipte çıplak NPC (ör. UFO'nun bıraktığı kadın): kareye bak; o çekimi bulanık zemin + alıntı kartıyla değiştir.
- Üst bant kaynağın üst kısmını örter: UFO / gökyüzü gibi önemli öğe kaynakta çok yukarıdaysa kadrajı aşağı al ya da başka kaynak seç.
- Kaynak kanalın kendi bindirmesi (PowerPyx "AFTER 2:00 AM", filigran, bitiş ekranı) ve oyun altyazısı kadraja girmesin.
- Whisper "2 a.m." / özel adları böler: `ayar.altyazi.birlestir` (ör. ["2","a",".m.","2AM"]).
- TTS hız ayarı pek değiştirmez; hız `sesi_sik.py` ile gelir.
- 4 sn kesit tavanı için kaynakları dönüşümlü diz; aynı kaynak sahnesini iki çekimde tekrar kullanma.
- `tara.py` kümeleri sözcük benzerliğiyle kurar: aynı konu iki kümeye bölünebilir, farklı konular birleşebilir — ajan birleştirir/ayırır.

## Ajan farkları (Claude Code · Codex · Antigravity)

Akış ve kurallar her ajanda aynıdır; yalnız araç adları değişir.

| İş | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Web araması (TARA/DOĞRULA) | WebSearch | yerleşik web araması | yerleşik web araması |
| Kareye bakma (PNG/JPG) | Read | görüntüyü aç | görüntüyü aç |
| TTS (isteğe bağlı) | `claude mcp add` | `codex mcp add` | `agy mcp add` |
| Başsız koşu (`motor.sh oto`) | `GTA6_AJAN=claude` | `GTA6_AJAN=codex` | `GTA6_AJAN=antigravity` |

Görsele bakamayan bir ajan kare kontrolünü atlamaz: "kareye bakılmadı" diye yazar ve insana bırakır.
