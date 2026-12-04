[English](README.md) · [Türkçe](README.tr.md)

# GTA 6 Easter Egg Shorts Motoru

**Yeni bir GTA 6 easter egg'i mi bulundu? Motor onu iki kaynakla doğrular, künyeli dikey bir Shorts kurar ve senin incelemene bırakır. Hiçbir şey yüklemez.**

Bir kabuk + Python hattı ve **Claude Code, Codex ve Antigravity**'de aynı şekilde çalışan bir ajan skill'i. Kesme, render ve kural kontrolünü betikler yapar. Metni ve kurgu planını kodlama ajanın yazar.

[![Checks](https://github.com/berkaygumusay/shorts-studyo/actions/workflows/checks.yml/badge.svg)](https://github.com/berkaygumusay/shorts-studyo/actions/workflows/checks.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue) ![Agents](https://img.shields.io/badge/agents-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Antigravity-6f42c1) ![Status](https://img.shields.io/badge/status-beta-orange)

## Nasıl çalışır

```mermaid
flowchart LR
  T["Tara<br/>YouTube araması<br/>(motor.sh tara)"] --> V["Doğrula<br/>≥ 2 bağımsız kaynak<br/>(motor.sh dogrula)"]
  V --> H{"Sen onaylarsın<br/>(motor.sh onayla)"}
  H --> C["Topla<br/>kısa kesitler · künye<br/>döküm · kare sayfaları"]
  C --> W["Ajan yazar<br/>metin + kurgu planı"]
  W --> R["9:16 render<br/>altyazı · kartlar · müzik"]
  R --> K{"Kural kontrolü<br/>(kontrol.py)"}
  K -- geçti --> P["İnceleme paketi<br/>kanallar/easter-egg-lab/inceleme/"]
  K -- düştü --> W
```

Her paket iki kez **insan kapısından** geçer: aday onayında ve sonucu izleyip kendin yüklerken.

## Elle kesmekten farkı

| | Elle kesme | Motorla |
|---|---|---|
| Easter egg gerçek mi? | Tek video, ya inanırsın ya inanmazsın | ≥ 2 bağımsız kaynak şart; mod, eski oyun, sahte işaretlenir |
| Künye | Kolayca unutulur | Ekranda `clip: @kanal` ve açıklamada link; kontrol edilir |
| Kesit uzunluğu | Göze ne hoş gelirse | Tek kaynaktan art arda ≤ 4 sn, hiçbir kaynak > %55, ≥ 2 kaynak |
| Kaynak sesi | Çoğu zaman kalır | Her zaman kapalı; kendi anlatımın ve müziğin |
| Sürprizbozan / çıplaklık | Geç fark edilir | Başlıklarda kara liste, ayrıca senin bakacağın kare sayfaları |
| Yükleme | Anında | Asla otomatik değil; önce sen incelersin |

## Kurulum (yaklaşık bir dakika)

```sh
git clone https://github.com/berkaygumusay/shorts-studyo && cd shorts-studyo
./install.sh
```

`install.sh` şunları kontrol eder: `python3` (3.10+), `ffmpeg`, `yt-dlp` ve [`uv`](https://docs.astral.sh/uv/). Eksik olanın kurulum komutunu yazar (`sudo` kullanmaz) ve Python bağımlılıklarını `uv` ile önbelleğe alır. Seçenekler:

```sh
./install.sh --whisper        # faster-whisper'ı şimdi indir (yoksa ilk transkriptte iner)
./install.sh --agent all      # skill'i claude, codex ve antigravity için global olarak da kur
```

Transkript paketin içinde gelir (`bin/transkript.py`, faster-whisper). NVIDIA GPU varsa onu kullanır, yoksa CPU'da çalışır.

## Mevcut Easter Egg Lab verisi

Varsayılan veri kökleri `kanallar/easter-egg-lab/` altındadır. Mevcut veriyi taşımadan önce Shorts Stüdyo’yu kapat ve zamanlayıcıyı durdur. Depo kökünden `python3 bin/eel_tasi.py --kuru` çıktısını incele, ardından `python3 bin/eel_tasi.py --uygula` komutunu kullan. Taşınan veri değişmediyse bildirimle `python3 bin/eel_tasi.py --geri` çalışır. Etkin kökü `python3 bin/oyun.py yol <kök>` ile bul.

## Ajanınla kullan

Klasörü ajanında aç ve **"GTA 6 easter egg Shorts motorunu çalıştır"** de (ya da "yeni GTA 6 easter egg bul"). Üçü de skill'i depodan yükler:

| Ajan | Başlat | Okuduğu |
|---|---|---|
| Claude Code | bu klasörde `claude` | `CLAUDE.md` → `AGENTS.md`, `.claude/skills/` |
| Codex | bu klasörde `codex` | `AGENTS.md`, `.agents/skills/` |
| Antigravity | çalışma alanı olarak aç ya da bu klasörde `agy` | `AGENTS.md`, `.agents/skills/` |

Her klasörden çağırmak istersen `./ajan-kur.sh hepsi` skill'i `~/.claude/skills`, `~/.codex/skills` ve `~/.gemini/config/skills` altına kopyalar. `./ajan-kur.sh hepsi --kaldir` yalnız kendi kurduğunu siler.

Seslendirme: `./motor.sh seslendir <iş>` Cartesia kullanır, anahtarı yalnız `CARTESIA_API_KEY` ortam değişkeninden okur. Shorts Stüdyo'da anahtar yalnız ücretli sentez gerektiğinde uygulamanın sır aracısından alınır; önbellek anahtar istemez. `kanallar/easter-egg-lab/isler/<iş>/ses/anlatim/ham.mp3` üreten başka her şey de olur. Kendi TTS'ini `claude mcp add`, `codex mcp add` ya da `agy mcp add` ile ekleyebilirsin.

## Elle çalıştır

```sh
./motor.sh tara                    # yeni easter egg'ler           -> kanallar/easter-egg-lab/kuyruk/TARAMA-*.md
./motor.sh dogrula                 # iki kaynak kuralı             -> kanallar/easter-egg-lab/kuyruk/ONAY.md
./motor.sh onayla <aday_id>        # SEN onaylarsın
./motor.sh topla <iş> <aday_id>    # indir, künye, döküm, kare sayfaları
#   ajan: istemler/yaz.md (metin) -> TTS -> istemler/kurgu.md (cekimler.json)
./motor.sh sik <iş>                # anlatımı ~3,5 kelime/sn'ye sıkıştır
./motor.sh zaman <iş>              # kelime zamanları
./motor.sh bitir <iş>              # render + kural kontrolü + paket -> kanallar/easter-egg-lab/inceleme/<tarih>-<iş>/
./motor.sh muzik-gecici <iş>       # geçici müzik yatağı, "geçici" işaretli (yayından önce lisanslı müzikle değiştir)
```

### Başka oyunlar

Varsayılan oyun GTA 6'dır. Başka bir oyun için oyun adı ve içerik türüyle tara (türler `ayar.json > turler` içinde; bazıları henüz üretilemez):

```sh
./motor.sh tara --oyun "<oyun>" [--kisa-ad X] [--takma X] [--yayinci X] --tur easter-egg
./motor.sh dogrula --oyun "<oyun>"    # kuyruk: kanallar/easter-egg-lab/kuyruk/<oyun-slug>/, kimlik: <oyun-slug>--<konu>
```

İşin `cekimler.json` dosyasına `ayar.oyun` ({ad, kisa_ad, takma_adlar, yayinci}) yaz: kanca ilk cümlede oyunun adını geçirmeli, üst bant `<KONU> IN <KISA AD>?` olur (`--kisa-ad` yalnız bandı etkiler; `<oyun-slug>` = `--oyun` adının küçük harfli ASCII sluğu, ör. `red-dead-redemption-2`), "Not affiliated with …" satırı yayıncıya göre değişir. `ayar.oyun` yoksa her şey GTA 6 gibi çalışır.

Tam liste için `./motor.sh`'ı argümansız çalıştır. Her komut, kural ve stil anahtarı [başvuru belgesinde](docs/REFERANS.md) anlatılıyor.

## Yerel sunucu (native uygulamanın arka ucu)

Tek arayüz native macOS uygulamasıdır; web arayüzü yoktur. `./motor.sh arayuz`, uygulamanın kendisinin başlattığı ve izlediği yerel HTTP/JSON sunucusudur ve yalnız `127.0.0.1` üzerinde dinler (varsayılan port 4317, değiştirmek için `ARAYUZ_PORT`). Aynı hattı iki insan kapısıyla sürer: önce konuyu seçersin (bu tıklama motorun onayıdır), sonra metni onaylarsın (bu tıklama ücretli ses ve render'ı başlatır). Ajan her zaman kum havuzunda çalışan gerçek Claude ajanıdır (yalnız macOS, Anahtar Zinciri'nde jeton ister, bkz. [arayuz/README.md](arayuz/README.md)); sahte ajan kipi yoktur, her koşu Claude aboneliğinden harcar. Sunucu sayfa sunmaz: `GET /` 404 verir, stdout'taki tek kullanımlık belirteç satırını tarayıcı değil uygulama okur. Hiçbir şey yüklenmez ya da gönderilmez. Kurulum, giriş ve güvenlik modeli: [arayuz/README.md](arayuz/README.md).

## Native macOS uygulaması (Shorts Stüdyo)

`./motor.sh masaustu`, "Shorts Stüdyo" adlı native macOS uygulamasını (yalnız kaynaklar değiştiyse) derler ve açar; uygulama `./motor.sh arayuz`'u kendisi başlatır ve izler. Uygulama depoya değil `~/Library/Caches/shorts-studyo/<depo yolunun özeti>/` altına derlenir (`STUDYO_CIKTI` ile değişir). `./motor.sh arayuz` ya da uygulama zaten açıksa yeniden derlenmez, var olan uygulama açılır. Kabuğundaki `ARAYUZ_*`, `MOTOR_*`, `UV_OFFLINE` ve `STUDYO_SUNUCU` uygulamaya aktarılır (`open --env`). `STUDYO_SUNUCU=duman` (`ARAYUZ_TEST=1 UV_OFFLINE=1` ile) gerçek motor yerine sahte tanıtım sunucusunu çalıştırır; paketlenmiş `Info.plist` olmadan çalıştırırsan `STUDYO_DEPO` depoyu belirtir. Hiçbir şey yüklenmez ya da gönderilmez. Ayrıntılar: [masaustu/README.md](masaustu/README.md).

## Zamanlayıcı (varsayılan kapalı)

Bir systemd zamanlayıcı şablonu günde üç kez tarama yapar. Video üretimine yalnız sen bir ajan seçersen geçer:

```sh
GTA6_AJAN=codex ./motor.sh oto        # ya da claude / antigravity; tek elle koşu
```

Zamanlayıcının kurulumu [başvuru belgesinde](docs/REFERANS.md#zamanlayıcı-varsayılan-kapalı). Aday onaylamaz, yükleme yapmaz.

## Telif alışkanlıkları (oku)

- Keşfedeni an: ekranda `clip: @kanal`, açıklamada ve sabit yorumda kanal ile link.
- Yalnız kısa kesitler kullan. Kaynak sesini kapat, oyun içi radyo müziği kullanma. Kendi anlatımını, altyazını ve analiz katmanlarını ekle.
- Klip sahiplerinden izin iste: `./motor.sh izin <iş>` mesajları yazar. **Motor göndermez; sen gönderirsin.**
- **Künye lisans değildir.** Content ID talebi ya da strike yine gelebilir. Bu kurallar genel iyi uygulamadır, hukuki tavsiye değildir. Yayınladığından sen sorumlusun.
- Sürprizbozan, ara sahne ve çıplaklık olmasın. Karelere kendin bak.

## Sınırlar

> **Beta.** Linux'ta (Arch) NVIDIA GPU ile geliştirildi ve kullanıldı. macOS'ta çalışması beklenir ama denenmedi. Windows'ta WSL gerekir.

- Tarama yalnız YouTube'u kapsar. Haber doğrulaması ajan adımında yapılır.
- Kadraj ve ok/daire konumlarını ajan kare sayfalarından belirler; otomatik algılanmaz.
- Ses ölçülür (LUFS, donma) ama senden başka dinleyen yoktur.

## Belgeler

| Belge | Dil |
|---|---|
| [Başvuru: komutlar, kurallar, cekimler.json, stil, sunucu kipi](docs/REFERANS.md) | Türkçe |
| [Ajan skill'i](.agents/skills/gta6-easteregg-shorts/SKILL.md) | Türkçe |
| [Adım talimatları](istemler/) | Türkçe |
| [İzin isteme şablonu](kanallar/easter-egg-lab/izin/SABLON.md) | İngilizce mesajlar, Türkçe notlar |

## Lisans ve sorunlar

[MIT](LICENSE). fornhere'in MIT lisanslı çalışmasına dayanır (bkz. LICENSE). Pakete dahil Montserrat fontu [SIL OFL 1.1](montaj/font/Montserrat-OFL.txt) lisanslıdır. Rockstar Games ile bağlantısı yoktur. Sorun mu buldun? [Issue aç](https://github.com/berkaygumusay/shorts-studyo/issues).
