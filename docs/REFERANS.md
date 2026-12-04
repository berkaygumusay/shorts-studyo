# Başvuru (Türkçe) — komutlar, kurallar, cekimler.json, stil

[README](../README.md) · [Türkçe README](../README.tr.md)

## Kalıcı kurallar (kontrol.py düşürür = paket çıkmaz)

| Kural | Ölçüm |
|---|---|
| Kanca B: ilk cümle "There's a/an ... in <OYUN>, ..."; ilk cümle oyunun adını, `kisa_ad`'ını ya da bir takma adı içerir, büyük/küçük harf duyarlı (`ayar.oyun`; yoksa GTA 6) | `metin.txt` ilk cümlesi |
| Üst başlık bandı baştan sona "<KONU> IN <KISA AD>?" (`ayar.konu`) | ayar |
| Süre <= 59 sn | ffprobe |
| Kaynak klip sesi tamamen kapalı (`kaynak_ses_db: null`) | tablo |
| Tek kaynaktan art arda <= 4 sn; en az 2 kaynak; hiçbiri > %55 | tablo |
| Ekranda `clip: @kanal`; açıklamada kanal + link + "Not affiliated with <yayıncı>" (`ayar.oyun` yoksa Rockstar Games; `ayar.oyun` + `yayinci` varsa o; `yayinci` yoksa "the game's developer or publisher") | tablo + paket |
| Çekim <= 4 sn, müzik baştan sona, -14 LUFS, donma yok, altyazı <= 3 kelime | ölçüm |
| Uyarı (düşürmez): özgün analiz katmanı >= %50; kara liste sözcüğü; süre 25-45 sn | tablo/döküm |

Kara liste (`ayar.json > kara_liste`): başlıkta spoiler/çıplaklık sözcüğü geçen video taramaya girmez; şüpheli sözcük "elle bak" olur.
Kareleri ayrıca gözle kontrol et.

## Komutlar

```sh
./motor.sh tara                 # yeni keşifler  -> kanallar/easter-egg-lab/kuyruk/TARAMA-*.md (varsayılan oyun GTA 6)
./motor.sh tara --oyun "<ad>" [--kisa-ad X] [--takma X ...] [--yayinci X] --tur <anahtar>   # başka oyun: --tur zorunlu -> kanallar/easter-egg-lab/kuyruk/<oyun-slug>/ (--oyun adının küçük harfli ASCII sluğu, ör. red-dead-redemption-2; --kisa-ad yalnız bandı etkiler), kimlik <oyun-slug>--<konu>
./motor.sh dogrula [--oyun "<ad>"]   # kural kontrolü -> kuyruğun ONAY.md'si (kayıtta video_kaynak)
./motor.sh onayla <aday_id>     # İNSAN KAPISI (kuyruk kimlikten bulunur)
./motor.sh topla <iş> <aday_id> # indir + künye + döküm + kareler -> kanallar/easter-egg-lab/isler/<iş>/ (bilinmeyen aday hatadır)
./motor.sh seslendir <iş>       # Cartesia TTS -> ses/anlatim/ham.mp3 (anahtar Anahtar Zinciri'nden; yazdırma)
./motor.sh sik <iş>             # TTS -> ses/anlatim.wav (3,5 kelime/sn)
./motor.sh zaman <iş>           # kelime zamanları (paketteki faster-whisper betiği)
./motor.sh transkript <dosya> <dizin> [dil]   # herhangi bir ses/videonun kelime zamanlı dökümü
./motor.sh kare <iş> 0.1,5,12   # kadraj denemesi (PNG)
./motor.sh kur <iş>             # render (ana video + kanca/ varyantları); en küçük boyda bile sığmayan bant (ayar.oyun varsa) render hatasıdır
./motor.sh kontrol <iş>         # kural kontrolü; düşen madde varsa 1 döner
./motor.sh muzik-gecici <iş>    # geçici müzik yatağı (ses/muzik.json gecici:true); geçici olmayanı --uzerine-yaz olmadan ezmez
./motor.sh paket <iş>           # -> kanallar/easter-egg-lab/inceleme/<tarih>-<iş>/ (YÜKLEMEZ; paket-bilgi.json + ses/anlatim.wav)
./motor.sh bitir <iş>           # kur + kontrol + paket (kontrol düşerse paket çıkmaz)
./motor.sh izin <iş>            # klip sahiplerine izin metni; GÖNDERMEZ
./motor.sh durum                # onay kuyruğu + inceleme klasörleri
./motor.sh sunucu <iş> [dil]    # sunucu kipi tek komut
./motor.sh arayuz             # native uygulamanın başlattığı yerel sunucu, web arayüzü yok (yalnız 127.0.0.1; port ARAYUZ_PORT, varsayılan 4317); ayrıntı arayuz/README.md
./motor.sh masaustu           # yerli macOS uygulaması "Shorts Stüdyo": gerekirse derler (masaustu/paketle.sh), açar; arayuz sunucusunu kendisi başlatır; ARAYUZ_* MOTOR_* UV_OFFLINE STUDYO_SUNUCU ortamı `open --env` ile geçer
./motor.sh kimlik --oyun "<ad>" [--konu "<metin>"]   # tek satır JSON: oyun_slug, varsayilan, kuyruk_dizini, aday (motorun slug/kimlik kuralı)
./motor.sh oto                  # zamanlayıcı koşusunun aynısı, elle
```
`tara`, `topla` ve `oto` ağ kullanır (yt-dlp); `./motor.sh` argümansız yalnız kullanımı basar.

`STUDYO_*` değişkenleri (masaüstü uygulaması): `STUDYO_CIKTI` derleme çıktı dizini (varsayılan `~/Library/Caches/shorts-studyo/<depo yolu özeti>`; içinde `build/` ve `Shorts Stüdyo.app`), `STUDYO_SUNUCU=duman` sahte duman sunucusu (yalnız `ARAYUZ_TEST=1 UV_OFFLINE=1` ile; yoksa uygulama açılamadı ekranı gösterir), `STUDYO_DEPO` depo yolu (yalnız paketsiz çalıştırmada; pakette `Info.plist > StudyoDepo`), `DUMAN_KILITLE_SN=N` duman sunucusunda N sn sonra bütünlük kilidini elle tetikler. `masaustu/paketle.sh` doğrudan çağrılıyorsa EEL kilit kökünü `MOTOR_ISLER="$(python3 bin/oyun.py yol isler)"` ile ver. Canlı sunucu kilidi derlemeyi durdurur.

## İnsan kapıları
1. Aday onayı (`motor.sh onayla`). 2. Son izleme + ses (müzik/ton/miks senin kulağınla). 3. İzin mesajlarını sen gönderirsin;
cevap `bin/izin.py cevap ...` ile `kanallar/easter-egg-lab/izin/izinler.jsonl`'a kaydedilir. 4. Başlık seçimi ve yükleme elle. 5. Zamanlayıcıyı açmak.

## Montaj stili (tek yer: `ayar.json > stil`)

- Font: **Montserrat** (değişken; Black / ExtraBold / Bold / SemiBold), `montaj/font/Montserrat.ttf`, lisans
  `montaj/font/Montserrat-OFL.txt` (SIL OFL 1.1, Google Fonts deposundan).
- Renkler: vurgu **#FFD400** (255,212,0), beyaz, gri (198,204,214) alt satırlar, siyah kontur.
- Altyazı: BÜYÜK HARF, Montserrat Black 92 px, 11 px siyah kontur + yumuşak gölge, 1–3 kelime (en çok 16 harf),
  konuşulan kelime sarı, girişte 0,1 sn "pop" (0,85 → 1,0), orta y = 1320 (alt üçte bir, Shorts başlık alanının üstünde).
  Özne altyazının altında kalıyorsa çekime `altyazi_y`.
- Üst bant: "<KONU> IN <KISA AD>?", Black 84 px (sığmazsa küçülür), "<KISA AD>?" sarı, yumuşak kenarlı yarı saydam koyu şerit,
  ilk 0,4 sn'de yukarıdan kayarak + belirerek girer (y 205).
- Künye: küçük yarı saydam kapsül, gri "clip:" + beyaz "@kanal", 28 px (x 44, y 392). Adım sayacı: sarı kapsül "STEP 1/4" (sağ, y 412).
- Kartlar: aynı font, köşe yarıçapı 26, koyu %86 zemin, sol sarı şerit, sarı ikon; ana satır BÜYÜK HARF ExtraBold,
  "gri" satırlar SemiBold alt satır. Alt konum 1030 (altyazının üstü); harita çekimlerinde 640 (iğneyi örtmesin).
İş başına değiştirmek için tabloya `ayar.stil` (aynı anahtarlar) yazılır.

## Sunucu kipi (harici sunuculu Shorts)

Harici bir araçta (ör. Shorts Studio) üretilen konuşan sunucu (dede / AI influencer) videosu oyun klipleriyle birleşir:

- Düzen: üst %58 oyun klibi (kesitler, künye, daire/ok, kartlar, adım sayacı; kartlar bu bölmeye sıkıştırılır),
  alt %42 sunucu (yalnız kırpma, yeşil ekran yok; `ayar.sunucu` x/y/z ile yüz kadrajda), sınırda sarı ayraç,
  altyazı iki bölmenin sınırında, üstte "<KONU> IN <KISA AD>?" bandı. Oran: `ayar.json > stil.sunucu.ust_oran`.
- Ses: sunucunun kendi sesi anlatımdır (TTS yok); kelime zamanları o sesten whisper ile çıkar; müzik + SFX
  aynı kurallarla altında (konuşmada kısılır), kaynak klip sesi kapalı.
- Kullanım:
  1. Sunucu videosunu `kanallar/easter-egg-lab/isler/<iş>/sunucu/sunucu.mp4` olarak koy (9:16, kendi sesiyle, **ekrana gömülü yazı/altyazı olmadan**).
  2. `metin.txt` = sunucunun söylediği metin (kanca kuralı buna bakar: ilk cümlede oyun adı).
  3. `cekimler.json`: `ayar.kip: "sunucu"`, `ayar.sunucu: {"dosya": "sunucu/sunucu.mp4", "x": 0.5, "y": 0.40, "z": 1.25}`,
     `ayar.anlatim: "sunucu/sunucu.mp4"`, `ayar.sure` = sunucu videosu süresi; çekimler sunucunun cümlelerine göre.
  4. **Tek komut:** `./motor.sh sunucu <iş> [dil]` → whisper (varsayılan en) → `zaman/anlatim.json` → kur → kontrol
     (→ `paket.json` varsa paket).

## cekimler.json özet (montaj/kur.py)

`ayar`: `oyun` {ad, kisa_ad, takma_adlar, yayinci} (yoksa GTA 6), `konu` (üst bant), `ust_baslik` {boyut, ust_y, bant}, `kunye` {y: 462}, `sayac` [{t, metin}], `flas` [{t}],
`altyazi` {orta_y 1180, birlestir [[sözcükler..., yeni]]}, `muzik` {dosya, ofset, db, konusmada_kis_db}, `kaynak_ses_db: null`.
`kaynaklar`: harf → {dosya, kanal, etiket, url, tarih}. `cekimler`: {bas, son, kaynak, kt, hiz (0.02 = donmuş kare),
kadraj [{u|t, x, y, z}], vurus, parlaklik, gama, bulanik, karart, altyazi (false), altyazi_y, isaret [{sx, sy, r, oran, bas}],
kart {x0, y0, x1, y1, genislik, orta_y, karart}, katman [{tur: panel|pin|ok, ...}]}. `sfx`: [{t, dosya, db, kirp_*}].

## Klasörler

| Yol | Ne |
|---|---|
| `install.sh` | araç kontrolü + Python bağımlılıkları (uv) + isteğe bağlı skill kurulumu |
| `motor.sh`, `ayar.json` | giriş noktası; sorgular, kara liste, ses kimlikleri, kurgu sınırları, stil |
| `bin/` | oyun (oyun kimliği), tara, dogrula, topla, kare_sayfasi, tts_cartesia, gecici_muzik, sesi_sik, kontrol, paket, izin, transkript (faster-whisper) |
| `montaj/kur.py`, `montaj/font/` | render; Montserrat + OFL lisansı |
| `istemler/*.md` | LLM adımlarının talimatları |
| `AGENTS.md`, `CLAUDE.md` | ajan yönergesi (Codex/Antigravity `AGENTS.md`, Claude Code `CLAUDE.md` üzerinden) |
| `.agents/skills/gta6-easteregg-shorts/` | ortak skill (Codex, Antigravity); `.claude/skills/` buna bağlantı |
| `ajan-kur.sh` | skill'i global klasörlere kurar/kaldırır (isteğe bağlı) |
| `kanallar/easter-egg-lab/izin/SABLON.md` | izin metni şablonu (`izinler.jsonl` çalışırken oluşur) |
| `kanallar/easter-egg-lab/kuyruk/` | tarama çıktıları, ONAY.md (şablon); GTA 6 dışındaki oyunlar `kanallar/easter-egg-lab/kuyruk/<oyun-slug>/` altında |
| `zamanlayici/` | systemd şablonları + `calistir.sh` (KAPALI) |
| `kanallar/easter-egg-lab/isler/`, `kanallar/easter-egg-lab/inceleme/`, `kanallar/easter-egg-lab/islenen.jsonl` | çalışırken oluşur |

EEL veri kökleri varsayılan olarak `kanallar/easter-egg-lab/` altındadır. `MOTOR_KUYRUK`, `MOTOR_ISLER`, `MOTOR_INCELEME`, `MOTOR_KESIF`, `MOTOR_ISLENEN` (dosya yolu), `MOTOR_IZIN` ve `MOTOR_MARKA` ilgili kökü değiştirir. Boş değer tanımsız sayılır. Etkin yolu `python3 bin/oyun.py yol <kök>` ile göster.

Tarama çıktıları saniyelidir (`tarama-YYYYMMDD-HHMMSS.jsonl`); her videoda `kanal_kimligi` (YouTube `channel_id`, yoksa `null`) bulunur. `video_kaynak` farklı kanal kimliklerini sayar (kimliksiz eski taramalarda kanal adlarını); `topla` da aynı kaynaktan ikinci videoyu kimlikle eler.

`kanallar/easter-egg-lab/isler/<iş>/is.json` (`topla --aday` yazar; işin oyunu için tek yetkili kayıt, `ayar.oyun`'dan üstündür): `{"aday": <id>, "oyun": {ad, kisa_ad, takma_adlar, yayinci}, "tur": <anahtar|null>}`.

`kanallar/easter-egg-lab/islenen.jsonl` satırı (JSON Lines; ajan üretim bitince ekler, `tara.py` eler): `{"video_idler": [<YouTube id>...], "anahtar": [<konu sözcükleri>...], "oyun": {"ad": ...} | "<oyun adı>" (yoksa GTA 6), "durum": "inceleme"|...}`. Oyunlar `oyun.ad`'ın kısa adına (`kisa()`) göre ayrılır: "GTA 6", "GTA VI", "Grand Theft Auto VI" aynı oyundur.

## Zamanlayıcı (varsayılan KAPALI)
`zamanlayici/gta6-motor-tara.timer` günde 3 kez tara + dogrula çalıştırır. Üretim aşaması yalnız ajan seçiliyse çalışır.
Ajanı `GTA6_AJAN=claude|codex|antigravity` ile seç (hazır komutlar `zamanlayici/calistir.sh` içinde; ağ izni açık) ya da
kendi komutunu `GTA6_OTO_KOMUT` ile ver (istem son argüman olarak eklenir). Elle deneme: `GTA6_AJAN=codex ./motor.sh oto`.
Servis dosyasında `#Environment=GTA6_AJAN=codex` satırını aç. Açmak istersen kendi kararınla:
```sh
mkdir -p ~/.config/systemd/user
sed "s#@MOTOR_DIR@#$PWD#g" zamanlayici/gta6-motor-tara.service > ~/.config/systemd/user/gta6-motor-tara.service
cp zamanlayici/gta6-motor-tara.timer ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now gta6-motor-tara.timer
```
Durdurma: `systemctl --user disable --now gta6-motor-tara.timer`.

## Bilinen sınırlar
- Ses dinlenmedi, yalnız ölçülür; müzik/ton kararı insanındır.
- Kadraj, ok/daire koordinatları otomatik değil; kamera hareketli kaynakta `hiz: 0.02` ile kare dondur.
- Zamanlayıcı koşusu (`oto`) yalnız varsayılan oyunu (GTA 6) tarar.
- Tarama yalnız YouTube; haber doğrulaması ajan adımındadır. Kümeler sözcük benzerliğiyle kurulur, yanlış bölünebilir.
- Kara liste taraması kaba; çıplaklık için tek güvence kareye bakmaktır.
- Telif kuralları genel iyi uygulama tahminidir; hukuki güvence değildir.
