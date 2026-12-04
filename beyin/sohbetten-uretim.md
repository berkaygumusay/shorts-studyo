# Sohbetten üretim (uygulama donukken)

4 Aralık 2026 kullanıcı kararı: `masaustu/` ve `arayuz/` bir süre **donuk**. Bölümler bu sohbetten, motor ve kanal betikleriyle üretilir. Uygulama yalnız izleme, onay, sırlar ve yükleme için açılır. Donuk işler: [donuk-isler.md](donuk-isler.md).

**Ölçüt:** haftada çıkan video sayısı. Her bölüm bitince `gunluk.md`'ye bir satır: `- YYYY-AA-GG [KANAL] <bölüm> — <durum> (<yol>)`.

**Ortak kurallar**
- Onay yalnız kullanıcının. Kapı dosyalarını (`stil/secim.json`, `script/onay.json`, `onayla`) ajan yalnız kullanıcının sohbetteki açık sözüyle yazar; `onaylayan` alanına kullanıcının adı girer.
- Ücretli Cartesia çağrısından önce karakter sayısı ve tutar sohbette gösterilir, onay beklenir. Karakter ücreti `ayar.json > seslendir.cartesia_karakter_ucreti` alanında; boşsa tutar "bilinmiyor" yazılır.
- Ajan adımlarını (araştırma, metin, stil önerisi, sahne kodu) bu sohbetteki Claude yürütür. İstem dosyası yön verir, çıktı istemin JSON biçimindedir ve `arayuz/src/animasyon/semalar.ts` (BID) ile `pa-semalar.ts` (PA) şemalarına uyar. Kullanım bu sohbetin kotasından düşer. Ayrı ücretli ajan çağrısı yoktur.
- `kontrol.py` ve animasyon denetimleri gevşetilmez; düşen denetimde metin ya da kurgu düzeltilir.
- Sırlar yazdırılmaz. Cartesia anahtarı yalnız çağrının kendi ortamına verilir: `CARTESIA_API_KEY="$(security find-generic-password -s sliverstudio-cartesia -w)" <komut>`. Bu eski kayıt silinince başka yol gerekir (aşağıda "Sunucu gerektiren adımlar").
- `kanallar/easter-egg-lab/{isler,inceleme,kesif,kuyruk}`, `ONAY.md` ve bölüm medya dosyaları commit edilmez.
- Aynı işi sohbette 3 kez aynı biçimde yaptıysak ajan "bunu uygulamaya taşıyalım mı?" diye önerir; kendisi taşımaz.

Kısaltmalar: `PY=animasyon/lemo-opuscar/.venv/bin/python`, `A=animasyon/araclar`, `EP=kanallar/<kanal>/bolumler/<bölüm>` (mutlak yol).

## Easter Egg Lab (kesit)

Mevcut motor zaten sohbetten çalışır; beceri: `.agents/skills/gta6-easteregg-shorts/SKILL.md`.

| Adım | Komut / istem | Kim |
|---|---|---|
| Keşif | `./motor.sh tara` + `istemler/tara.md` | ajan |
| Kural kontrolü | `./motor.sh dogrula` → `kanallar/easter-egg-lab/kuyruk/ONAY.md` | ajan |
| **Aday seç** | `./motor.sh onayla <aday_id>` | **kullanıcı söyler** |
| Topla | `./motor.sh topla <iş> <aday_id>` | ajan |
| Metin | `istemler/yaz.md` | ajan → **kullanıcı metni onaylar** |
| Ses | `./motor.sh seslendir <iş>` (ücretli) → `sik` → `zaman` | **önce tutar onayı** |
| Kurgu | `istemler/kurgu.md`, `./motor.sh kare <iş> …` | ajan |
| Bitir | `./motor.sh bitir <iş>` (kur + kontrol + paket) | ajan |
| **Yayın kararı** | `kanallar/easter-egg-lab/inceleme/<tarih>-<iş>/` izlenir | **kullanıcı** |
| Yükleme | `.agents/skills/youtube-short-yukle/SKILL.md` (Chrome, Gizli) | yalnız açık istekle |

## Before It Drops (animasyon, İngilizce)

Seri hazırlığı (etkinlik başına bir kez):
1. **Öneri:** `istemler/sunucu/bid_oner.md` → `kanallar/before-it-drops/bolumler/.oner.json` (hazır: 10 öneri, 4 Ara). **Kullanıcı etkinliği seçer.**
2. **Kapsam ve seri planı:** `istemler/sunucu/bid_seri.md` (`adim: sorular`, sonra `plan`). **Kullanıcı 1–2 soruyu yanıtlar ve plandaki sırayı/karakterleri onaylar.** Plan `.seri-<kimlik>.json` olarak bölüm köküne yazılır.

Bölüm başına (anlatım ve çizim kuralları: [siniflar.md](kanallar/before-it-drops/siniflar.md#film-ve-dizi-anlatım-kalıbı); 55–60 sn, 14–17 cümle, geçmiş ağırlıklı, ayrıntılı figürler):

| # | Adım | Komut / istem | Kim |
|---|---|---|---|
| 1 | Bölüm aç | `"$PY" "$A/yeni_bolum.py" before-it-drops <bölüm> --sinif film-dizi` | ajan |
| 2 | Araştırma | `istemler/sunucu/bid_arastirma.md` → `research/facts.json` (iki bağımsız alan adı) | ajan (web) |
| 3 | Stil önerisi | `istemler/sunucu/bid_stil.md` → `stil/oneriler.json`; `"$PY" "$A/stil_oner.py" "$EP"` → `review/stil/karsilastirma.jpg` | ajan |
| 4 | **Stil seç** | `"$PY" "$A/stil_sec.py" "$EP" <id> --secen <ad>` | **kullanıcı seçer** |
| 5 | Metin | `istemler/sunucu/bid_metin.md` → `script/narration.json`; `"$PY" "$A/factlint.py" "$EP"` | ajan |
| 6 | Ücret tahmini | `"$PY" "$A/tts_cartesia.py" tahmin "$EP" --voice <ses> --lang en` | ajan |
| 7 | **Metin + ücret onayı** | `script/onay.json` (`metin_sha256` = narration + NUL + say) | **kullanıcı onaylar** |
| 8 | Ses | `"$PY" "$A/tts_cartesia.py" "$EP" --voice <ses> --lang en --speed 1.2` (ücretli), ardından `python3 "$A/sessizlik_kirp.py" "$EP"` ve `node "$EP/tools/gen_lines.mjs"` | ajan, onaydan sonra |
| 9 | Sahne kodu | `istemler/sunucu/bid_sahne.md` → `src/sahne.js`, `src/kapak.js`; `.ajan-kodu` işareti kafesi zorunlu kılar | ajan |
| 10 | Ön izleme | `sh "$EP/build.sh" check`, `kare <t…>`, `cover`, `proxy` | ajan |
| 11 | Müzik | `"$PY" "$A/muzik_sec.py" "$EP" <kimlik>` (yerel lisanslı katalog) | ajan; tekrar izni **kullanıcıdan** |
| 12 | Yapım | `sh "$EP/build.sh"` → `sh "$A/karistir.sh" "$EP"` | ajan |
| 13 | Teslim denetimi | `teslimcheck.py`, `sescheck.py` (bkz. [animasyon hattı](hatlar/animasyon.md)) | ajan |
| 14 | Paket | `publish/` + başlık/açıklama/etiket metni elle (`paket.json` şeması sunucuda) | ajan |
| 15 | **Yayın kararı** | `publish/*.mp4` ve `review/contact.jpg` izlenir | **kullanıcı** |
| 16 | Yükleme | YouTube: beceri ile Gizli (yalnız açık istekle). Instagram: kullanıcı paylaşır. | kullanıcı |

**Eksik (4 Ara):** BID'in anlatıcı sesi seçilmedi (`kanal.json > ses.cartesia_ses` yok). Müzik kataloğunda tek parça var.

## Plak Arkası (animasyon, Türkçe)

Kılavuz: [uretim-kilavuzu.md](kanallar/plak-arkasi/uretim-kilavuzu.md) (G1–G15). Ses: Taylan (`kanal.json > ses.cartesia_ses`).

| # | Adım | Komut / istem | Kim |
|---|---|---|---|
| 1 | **Şarkı seç ve dosyayı ver** | dosya `audio/song.<uzantı>` | **kullanıcı** |
| 2 | Bölüm aç | `animasyon/araclar/pa_sablon.py` içindeki `sablon_kopyala(ep)` + `bindirme_kur` (SHA-256 listesiyle); `bolum.json` ve `script/kanal.json` (profil `reels-tr.json`) ajan yazar. Render ortamı: `PA_DEPO=<depo> LIB=animasyon/lemo-opuscar` | ajan |
| 3 | Vuruş haritası | `uv run --with librosa python "$A/pa/songsync.py" …` → `timeline.json` | ajan |
| 4 | Araştırma | `istemler/sunucu/pa_arastirma.md` → `research/facts.json` | ajan (web) |
| 5 | Stil önerisi | `istemler/sunucu/pa_stil.md` → `stil/oneriler.json` + örnek kareler | ajan |
| 6 | **Stil seç** | `stil_sec.py` | **kullanıcı** |
| 7 | Metin | `istemler/sunucu/pa_metin.md` → `script/narration.json` (okuma bütçesi) | ajan |
| 8 | Bağımsız doğrulama | `istemler/sunucu/pa_dogrula.md` → `research/factcheck.json` | ajan (web) |
| 9 | **Yayın no** | `PLAK ARKASI · No. 00X` | **kullanıcı** |
| 10 | Ücret tahmini → **metin + ücret onayı** | `tts_cartesia.py tahmin … --lang tr` → `script/onay.json` | **kullanıcı onaylar** |
| 11 | Ses | `tts_cartesia.py "$EP" --voice <Taylan> --lang tr` (ücretli) | ajan |
| 12 | Sahne kodu | `istemler/sunucu/pa_sahne.md` (kafesli) | ajan |
| 13 | Zamanlama + denetim | `sh build.sh check`, `beatcheck.py`, `voice_track.py` | ajan |
| 14 | Yapım | `sh build.sh` → `publish/final.mp4` (yalnız anlatım), `preview/sync_preview.mp4` (şarkılı, yerel) | ajan |
| 15 | Paket | `istemler/sunucu/pa_yayin.md` → açıklama, "Biliyor muydunuz?" (≥2 kaynaklı), alt metin | ajan |
| 16 | **Yayın kararı ve paylaşım** | Instagram'da şarkıyı kullanıcı ekler | **kullanıcı** |

## Sunucu gerektiren adımlar

- **Yükleme (uygulamadan):** uygulamanın Gizli yükleme düğmesi bölümün sunucu kaydını (`.arayuz-uretim.json`, paket) ister; sohbetten üretilen bölümde bu kayıt yoktur. Sunucusuz yol: YouTube'a Chrome becerisiyle Gizli yükleme (AGENTS.md). Instagram zaten elle.
- **Cartesia anahtarı:** yeni Anahtar Zinciri kayıtlarını yalnız imzalı uygulama okur. Sohbetten ses için eski `sliverstudio-cartesia` kaydı kullanılır (yukarıdaki komut). Eski kayıtlar silinmeden önce sohbet için ayrı bir yol kararlaştırılmalı (ör. eski Cartesia kaydını tutmak).
- **Paket şeması** (`paket.json`) sunucu kodunda; sohbetten paket aynı alanları elle yazar.
- **Elle yapılan sunucu işleri:** `script/onay.json` (kullanıcının sohbetteki onayıyla), PA'da ses zamanlarının `script/lines.json`'a yazılması, PA adım durumu (`.arayuz-uretim.json`), `pa_dogrula` özet kayıtları ve `review/kontroller.json`. Bunları ajan aynı biçimde yazar.
- **Mevcut elle yollar:** PA için `/video` becerisi ve [Plak Arkası üretim kılavuzu](kanallar/plak-arkasi/uretim-kilavuzu.md); EEL için `motor.sh`.
- Öteki adımların hepsinin komut satırı karşılığı var.
