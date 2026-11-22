# Plan 1 — Motorun oyuna göre genelleşmesi: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Motor (`motor.sh`, `bin/`, `montaj/kur.py`) "GTA 6" sabitinden kurtulur; oyun adı ve içerik türü parametre olur, mevcut GTA 6 davranışı varsayılan olarak aynen kalır.

**Architecture:** Oyun kimliği tek bir küçük modülde (`bin/oyun.py`) toplanır; `tara`, `dogrula`, `topla`, `kontrol`, `kur`, `paket`, `izin` onu kullanır. Oyun bilgisi iş başına `cekimler.json > ayar.oyun`'da durur; yoksa GTA 6 kabul edilir. Kuyruk dosyaları oyun başına ayrı dizine yazılır ve aday kimlikleri oyunla öneklenir.

**Tech Stack:** Python 3.12 (stdlib; Pillow/numpy/opencv yalnız `uv run --script` betiklerinde), bash, ffmpeg/ffprobe, yt-dlp, pytest (`uv run --with pytest pytest tests/`).

**Spec:** `docs/superpowers/specs/2026-11-22-shorts-studyo-arayuz-design.md` ("Motorun genelleşmesi" ve "Akış" bölümleri). Bu plan üç plandan ilkidir; Plan 2 (sunucu + akış ekranları) ve Plan 3 (galeri, karşılaştırma, todolar, müzik değiştirme) bu planın arayüzleri kesinleşince yazılır.

## Global Constraints

- `bin/kontrol.py`'de yalnız iki değişiklik serbesttir: (a) "ilk cümlede GTA 6" ve bant kuralı oyun adına göre parametreli olur, (b) kare sayfaları `drawtext` yerine Pillow ile damgalanır. Başka hiçbir kural, eşik ya da madde metni değişmez.
- `cekimler.json > ayar.oyun` yoksa her betik GTA 6 gibi davranır; `isler/bigfoot` yeniden render edilmeden `./motor.sh kontrol bigfoot` 0 ile çıkmalıdır.
- Skill adı `gta6-easteregg-shorts` ve `.claude/skills` bağı değişmez (`tests/smoke.sh` buna bakar).
- Yükleme yok, mesaj gönderme yok, `./motor.sh onayla` çalıştırma yok, `origin`'e push yok. Yerel dal: `arayuz`.
- Bu Mac'teki ffmpeg'de `drawtext` filtresi yoktur; hiçbir yeni kod ona dayanmaz.
- Sırlar (Cartesia anahtarı) dosyaya, günlüğe, test çıktısına yazılmaz.
- Ağ ya da ücret gerektiren adım testlerde çalıştırılmaz (yt-dlp araması, indirme, Cartesia). Yalnız Görev 8'deki tek tarama ağ kullanır.
- `kuyruk/ONAY.md`, `isler/`, `inceleme/` commit edilmez.
- Diskte 7,9 GB boş: testler geçici dizinde küçük sentetik videolarla (`ffmpeg -f lavfi -i testsrc`) çalışır, depo kopyalanmaz.

## Review Focus

1. Oyun adında regex özel karakteri ya da noktalama ("S.T.A.L.K.E.R. 2", "Baldur's Gate 3", kıvrık kesme "Baldur’s") → ilk cümle kuralı adı yine bulmalı, hata vermemeli. *(Görev 1 testi)*
2. ASCII dışı ya da yalnız simgeden oluşan ad ("Pokémon Legends: Z-A", "!!!") → kısa ad üretimi boş dönmemeli; boşsa açık hata. *(Görev 1 testi)*
3. Uzun oyun adı üst bandı taşırır ("THE LEGEND OF ZELDA: TEARS OF THE KINGDOM") → bant `kisa_ad` ile yazılır; yine de `azami_genislik`'i aşarsa küçülür, taşmaz. *(Görev 5 testi)*
4. Aynı konu iki oyunda (`bigfoot` GTA 6'da onaylı, RDR2'de yeni) → biri diğerinin durumunu görmez/ezmez. *(Görev 3 testi)*
5. Tazelik süzgeci kapalıyken (`gun = null`) yıllar önce yüklenmiş ya da yükleme tarihi olmayan video → tarama çökmemeli, puan hesaplanmalı. *(Görev 2 testi)*

---

### Task 1: Oyun kimliği modülü

**Files:**
- Create: `bin/oyun.py`, `tests/test_oyun.py`, `tests/conftest.py` (yalnız `bin/`'i `sys.path`'e ekler)

**Interfaces:**
- Produces (hepsi `bin/oyun.py`, yalnız stdlib):
  - `VARSAYILAN = {"ad": "GTA 6", "kisa_ad": "GTA 6", "takma_adlar": ["GTA VI"], "yayinci": "Rockstar Games"}`
  - `oyun_bilgisi(ayar: dict | None) -> dict` — `ayar.get("oyun")` yoksa `VARSAYILAN`; varsa eksik alanları doldurur (`kisa_ad` ← `ad`, `takma_adlar` ← `[]`, `yayinci` ← `None`). `ad` boşsa `ValueError`.
  - `kisa(metin: str) -> str` — küçük harf, ASCII'ye indirgenmiş, `[a-z0-9]` dışı `-`; boş çıkarsa `ValueError`. `kisa("GTA 6") == "gta-6"`.
  - `ad_deseni(oyun: dict) -> re.Pattern` — `ad`, `kisa_ad` ve her takma adı kabul eder; sözcükler arası boşluk isteğe bağlı (`GTA6` geçer); düz ve kıvrık kesme işareti eşdeğer; büyük/küçük harf DUYARLI (bugünkü kural gevşemesin).
  - `ilk_cumle_gecer(metin: str, oyun: dict) -> tuple[bool, str]` — ilk cümleyi bugünkü ayırıcıyla (`(?<=[.!?])\s+`) alır; `(ad geçiyor mu, ilk cümle)`. Noktalı adlarda ("S.T.A.L.K.E.R. 2") ad bölünmeden değerlendirilir.
  - `ust_baslik(konu: str, oyun: dict) -> str` — `f"{konu.upper()} IN {kisa_ad.upper()}?"`.
  - `bant_gecer(bant: str | None, oyun: dict) -> bool` — bant var ve `kisa_ad.upper()` ya da `ad.upper()` içinde.
  - `uyari_notu(oyun: dict) -> str` — yayıncı varsa `"Not affiliated with {yayinci}. Gameplay clips belong to their creators and are used in short excerpts with credit."`; yoksa `"Not affiliated with the game's developer or publisher. Gameplay clips …"` (ikinci cümle aynı).
  - `aday_kimligi(oyun: dict, konu_anahtari: str) -> str` — varsayılan oyunda `konu_anahtari` aynen; diğerlerinde `f"{kisa(ad)}--{konu_anahtari}"`.
  - `kuyruk_dizini(aday_ya_da_oyun: str | dict, kok: Path) -> Path` — kimlikte `--` varsa ya da varsayılan dışı oyun verilmişse `kok / <kisa ad>`; aksi halde `kok`. `kok`, `MOTOR_KUYRUK` ortam değişkeni varsa odur, yoksa `<depo>/kuyruk` (bunu `kuyruk_koku() -> Path` verir).

- [ ] **Step 1: Başlangıç ölçümü ve dal.** `git checkout -b arayuz`. Şunları çalıştır, çıktılarını `docs/superpowers/plans/plan-1-baslangic.md`'ye yaz (commit edilir): `tests/smoke.sh` (hangi satırda duruyorsa o; `flock` yüzünden zamanlayıcı maddesinde düşmesi beklenir) ve `PATH="$PWD/.venv/bin:$HOME/.local/bin:$PATH" ./motor.sh kontrol bigfoot; echo $?` (beklenen 0). Ölçüt bundan sonra "bugün geçen madde geçmeye devam eder"dir.
- [ ] **Step 2: Bekleyen yerel değişiklikleri commit et** (`ayar.json`, `motor.sh`, `bin/tts_cartesia.py`; `kuyruk/ONAY.md` HARİÇ): `feat: Cartesia TTS adımı (seslendir)`.
- [ ] **Step 3: Düşen testleri yaz** (`tests/test_oyun.py`):

```python
import pytest, oyun
RDR = {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2", "takma_adlar": ["RDR 2"], "yayinci": "Rockstar Games"}

def test_varsayilan_gta():
    o = oyun.oyun_bilgisi({})
    assert o["ad"] == "GTA 6" and oyun.aday_kimligi(o, "bigfoot-sasquatch") == "bigfoot-sasquatch"
    assert oyun.ust_baslik("Bigfoot", o) == "BIGFOOT IN GTA 6?"
    assert oyun.uyari_notu(o).startswith("Not affiliated with Rockstar Games.")

@pytest.mark.parametrize("metin,beklenen", [
    ("There's a Bigfoot in GTA 6, but you pass out first. More.", True),
    ("There's a Bigfoot in GTA6. More.", True),
    ("There's a Bigfoot in GTA VI. More.", True),
    ("There's a Bigfoot in gta 6. More.", False),          # harf duyarlı: bugünkü kural
    ("There's a Bigfoot here. It is in GTA 6.", False),     # yalnız ilk cümle
])
def test_ilk_cumle_gta(metin, beklenen):
    assert oyun.ilk_cumle_gecer(metin, oyun.oyun_bilgisi({}))[0] is beklenen

def test_ilk_cumle_baska_oyun():
    assert oyun.ilk_cumle_gecer("There's a vampire in Red Dead Redemption 2, at night.", RDR)[0]
    assert oyun.ilk_cumle_gecer("There's a vampire in RDR2. Yes.", RDR)[0]
    assert not oyun.ilk_cumle_gecer("There's a vampire in GTA 6. Yes.", RDR)[0]

@pytest.mark.parametrize("ad,cumle", [
    ("S.T.A.L.K.E.R. 2", "There's a ghost in S.T.A.L.K.E.R. 2, near the swamp. More."),
    ("Baldur's Gate 3", "There's a cow in Baldur’s Gate 3, and it talks. More."),
    ("Pokémon Legends: Z-A", "There's a ghost girl in Pokémon Legends: Z-A, again. More."),
])
def test_ozel_karakterli_adlar(ad, cumle):
    o = oyun.oyun_bilgisi({"oyun": {"ad": ad}})
    assert oyun.ilk_cumle_gecer(cumle, o)[0]
    assert oyun.kisa(ad)                                    # boş değil

def test_kisa_ve_kimlik():
    assert oyun.kisa("Pokémon Legends: Z-A") == "pokemon-legends-z-a"
    with pytest.raises(ValueError): oyun.kisa("!!!")
    with pytest.raises(ValueError): oyun.oyun_bilgisi({"oyun": {"ad": " "}})
    assert oyun.aday_kimligi(RDR, "vampire") == "red-dead-redemption-2--vampire"

def test_bant_ve_not():
    assert oyun.ust_baslik("vampire", RDR) == "VAMPIRE IN RDR2?"
    assert oyun.bant_gecer("VAMPIRE IN RDR2?", RDR) and not oyun.bant_gecer("VAMPIRE IN GTA 6?", RDR)
    assert not oyun.bant_gecer(None, RDR)
    assert "developer or publisher" in oyun.uyari_notu({"ad": "X", "yayinci": None})

def test_kuyruk_dizini(tmp_path):
    assert oyun.kuyruk_dizini("bigfoot-sasquatch", tmp_path) == tmp_path
    assert oyun.kuyruk_dizini("red-dead-redemption-2--vampire", tmp_path) == tmp_path / "red-dead-redemption-2"
    assert oyun.kuyruk_dizini(RDR, tmp_path) == tmp_path / "red-dead-redemption-2"
```

- [ ] **Step 4:** `uv run --with pytest pytest tests/test_oyun.py -q` → FAIL (modül yok).
- [ ] **Step 5:** `bin/oyun.py`'yi yukarıdaki arayüzle yaz.
- [ ] **Step 6:** Aynı komut → PASS.
- [ ] **Step 7: Commit** `feat: oyun kimliği modülü (bin/oyun.py)`.

### Task 2: Tür kataloğu ve oyuna göre tarama

**Files:**
- Modify: `ayar.json` (yeni üst düzey `turler`), `bin/tara.py`
- Test: `tests/test_tara.py`

**Interfaces:**
- Consumes: `oyun.oyun_bilgisi`, `oyun.aday_kimligi`, `oyun.kuyruk_dizini`, `oyun.kuyruk_koku`, `oyun.kisa`.
- Produces:
  - `ayar.json > turler`: anahtar → `{"ad", "aciklama", "sorgular": ["{oyun} …"], "gun": int|null, "uretilebilir": bool}`. Girdiler: `gizem` ("{oyun} mystery", "{oyun} creepy secret", "{oyun} unexplained mystery"; gun null), `easter-egg` ("{oyun} easter egg", "{oyun} reference easter egg", "{oyun} hidden easter eggs"; null), `gizli-yer` ("{oyun} secret location", "{oyun} hidden details", "{oyun} hidden secret"; null), `yeni-kesif` ("{oyun} easter eggs new", "{oyun} secret found"; 4), `ipucu` ve `hikaye` (`uretilebilir: false`, sorgu yok). `ad`/`aciklama` Türkçe, tek cümle.
  - `tara.sorgulari_uret(ayar: dict, oyun: dict, tur: str | None) -> list[str]` — `tur` yoksa `ayar["tara"]["sorgular"]` (bugünkü liste); varsa kataloğun kalıpları `{oyun}` → `oyun["ad"]` ile. Bilinmeyen ya da `uretilebilir: false` tür → `SystemExit` açık mesajla.
  - `tara.dolgu(oyun: dict) -> set[str]` — modüldeki `DOLGU` + oyun adı, kısa adı ve takma adlarının sözcükleri (küçük harf).
  - `tara.gun_farki(tarih: str | None, bugun: date) -> int | None` — `upload_date` yoksa `None`.
  - CLI: `tara.py [--oyun AD] [--kisa-ad X] [--takma X ...] [--yayinci X] [--tur ANAHTAR] [--gun N]`. `--gun` verilmezse: tür varsa kataloğun `gun`'u, yoksa 4. Çıktı dizini `oyun.kuyruk_dizini(oyun, kuyruk_koku())`; her satıra `"oyun": {…}` ve `"tur"` eklenir; `id = oyun.aday_kimligi(oyun, <bugünkü id>)`. `islenen.jsonl` süzgeci yalnız aynı oyunun satırlarına bakar (satırda `oyun` yoksa GTA 6 sayılır).
  - Tazelik kapalıyken (`gun is None`): tarih süzgeci atlanır; yükleme tarihi olmayan video atılmaz, puan hesabında gün 3650 sayılır.

- [ ] **Step 1: Düşen testler** (`tests/test_tara.py`; `tara` modülü `bin/tara.py`'den içe aktarılır, ağ çağrısı yok):

```python
import datetime as dt, json, pathlib, pytest, tara, oyun
AYAR = json.loads((pathlib.Path(__file__).parents[1] / "ayar.json").read_text())
RDR = oyun.oyun_bilgisi({"oyun": {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2"}})

def test_tursuz_bugunku_sorgular():
    assert tara.sorgulari_uret(AYAR, oyun.oyun_bilgisi({}), None) == AYAR["tara"]["sorgular"]

def test_turlu_sorgular():
    s = tara.sorgulari_uret(AYAR, RDR, "gizem")
    assert s and all(x.startswith("Red Dead Redemption 2 ") for x in s)

@pytest.mark.parametrize("tur", ["ipucu", "hikaye", "yok-boyle-tur"])
def test_uretilemeyen_tur(tur):
    with pytest.raises(SystemExit): tara.sorgulari_uret(AYAR, RDR, tur)

def test_dolgu_oyun_adini_icerir():
    assert {"red", "dead", "redemption", "rdr2"} <= tara.dolgu(RDR)

def test_gun_farki_tarihsiz():
    assert tara.gun_farki(None, dt.date(2026, 11, 22)) is None
    assert tara.gun_farki("20181026", dt.date(2026, 11, 22)) > 2900

def test_katalog_bicimi():
    for k, t in AYAR["turler"].items():
        assert t["ad"] and t["aciklama"] and isinstance(t["uretilebilir"], bool)
        assert bool(t.get("sorgular")) == t["uretilebilir"]
```

- [ ] **Step 2:** `uv run --with pytest pytest tests/test_tara.py -q` → FAIL.
- [ ] **Step 3:** `ayar.json`'a `turler`'i ekle; `tara.py`'yi arayüzdeki gibi değiştir (kümeleme ve puan formülü aynen kalır; yalnız `DOLGU` yerine `dolgu(oyun)`, tarih yerine `gun_farki`).
- [ ] **Step 4:** Test → PASS. `./motor.sh tara --help` hata vermez.
- [ ] **Step 5: Commit** `feat: tür kataloğu ve oyuna göre tarama`.

### Task 3: Doğrulama ve toplama oyun başına ayrılır

**Files:**
- Modify: `bin/dogrula.py`, `bin/topla.py`
- Test: `tests/test_dogrula.py`

**Interfaces:**
- Consumes: `oyun.kuyruk_dizini`, `oyun.kuyruk_koku`, Task 2'nin tarama satırı biçimi.
- Produces:
  - `dogrula.py [--oyun AD] [--tarama dosya] [--ek-kaynak id=url …]`: çalışma dizini `kuyruk_dizini(oyun)`; `--onayla <id>`: dizin kimlikten çıkar (`--oyun` gerekmez). Her kayda `"video_kaynak": <farklı kanal sayısı>` eklenir (ek kaynaklar bu sayıya girmez). `durum` kuralları aynen kalır.
  - `topla.py <ad> --aday <id>`: `onaylanan.jsonl`'ı `kuyruk_dizini(id)`'den okur; dosya yoksa ya da aday yoksa açık hata ve çıkış kodu 1 (bugün sessizce boş geçiyor).
  - Arayüz (Plan 2) "tıklanabilir" kararını `durum == "hazir" and video_kaynak >= 2` ile verir.

- [ ] **Step 1: Düşen testler** (`MOTOR_KUYRUK=tmp_path` ile betikler alt süreç olarak çağrılır; sahte tarama dosyası elle yazılır):
  - `test_ayri_oyunlar_karismaz`: kökte `bigfoot` kimliği `onaylandi` iken `--oyun "Red Dead Redemption 2"` altında `red-dead-redemption-2--bigfoot` iki kanalla taranır → RDR2 kaydı `hazir`, kökteki `dogrulama.json` bayt bayt aynı.
  - `test_video_kaynak_ek_kaynagi_saymaz`: tek kanal + bir `--ek-kaynak` → `bagimsiz_kaynak == 2`, `durum == "hazir"`, `video_kaynak == 1`.
  - `test_onayla_dizini_kimlikten_bulur`: `--onayla red-dead-redemption-2--bigfoot` → `tmp/red-dead-redemption-2/onaylanan.jsonl`'a bir satır; kökte `onaylanan.jsonl` oluşmaz.
  - `test_kara_liste_onaylanamaz`: `kara_liste_isareti` dolu aday için `--onayla` çıkış kodu ≠ 0.
  - `test_topla_bilinmeyen_aday`: `topla.py x --aday yok--boyle` çıkış kodu 1, stderr'de kimlik geçer, ağ çağrısı yapılmaz.
- [ ] **Step 2:** `uv run --with pytest pytest tests/test_dogrula.py -q` → FAIL.
- [ ] **Step 3:** İki betiği değiştir.
- [ ] **Step 4:** Test → PASS; `./motor.sh durum` bugünkü GTA 6 kuyruğunu aynen gösterir.
- [ ] **Step 5: Commit** `feat: kuyruk oyun başına ayrıldı, video kaynak sayımı`.

### Task 4: Kare sayfaları drawtext'siz

**Files:**
- Create: `bin/kare_sayfasi.py` (`uv run --script`, bağımlılık: pillow), `tests/test_kare_sayfasi.py`
- Modify: `bin/topla.py:79-81`, `bin/kontrol.py:181-200` (yalnız kare üretimi)

**Interfaces:**
- Produces: `kare_sayfasi.py <video> --cikti <yol> (--aralik SN | --zamanlar t1,t2,… | --fps N --sure SN) --kare GxY --izgara SxR [--damga hms|sn]`
  - `--aralik 4 --kare 384x216 --izgara 6x6 --damga hms --cikti 'kare/<id>_%02d.jpg'` → 36 karelik sayfalar, birden çok dosya (`%02d` 1'den başlar).
  - `--zamanlar … --kare 270x480 --izgara Sx R --damga sn --cikti kontrol/kareler.jpg` → tek dosya; damga `"12.50"` biçiminde.
  - `--fps 4 --sure 3.0 --kare 270x480 --izgara 6x2 --damga sn --cikti kontrol/kanca-3sn.jpg`.
  - Damga: sol üstte sarı yazı, siyah kutu (bugünkü görünüm). Yükseklik `-1` verilirse en-boy oranı korunur. Kare çıkarma ffmpeg ile, damga ve döşeme Pillow ile.
  - Çıkış kodu: dosya üretilemezse ≠ 0 ve stderr'de neden. `topla` ve `kontrol` bu kodu yoksaymaz: `topla` uyarı basar, `kontrol` KONTROL.md'deki kare satırına "kare sayfası üretilemedi" yazar (madde durumlarını değiştirmez).

- [ ] **Step 1: Düşen testler** (sentetik girdi: `ffmpeg -f lavfi -i testsrc=duration=10:size=1080x1920:rate=30`):
  - `test_zamanlar_tek_sayfa`: 5 zaman, `--izgara 3x2 --kare 270x480` → dosya var, boyut 810×960.
  - `test_aralik_coklu_sayfa`: 10 sn video, `--aralik 1 --izgara 3x2` → `_01.jpg` ve `_02.jpg` var.
  - `test_kanca_sayfasi`: `--fps 4 --sure 3.0 --izgara 6x2` → 1620×960.
  - `test_damga_basilir`: aynı kare damgalı ve damgasız üretildiğinde sol üst 120×40 bölgesi farklı.
  - `test_olmayan_video`: çıkış kodu ≠ 0.
  - `test_drawtext_kullanilmiyor`: `bin/topla.py`, `bin/kontrol.py`, `bin/kare_sayfasi.py` metninde `drawtext` geçmez.
- [ ] **Step 2:** `uv run --with pytest --with pillow pytest tests/test_kare_sayfasi.py -q` → FAIL.
- [ ] **Step 3:** Betiği yaz; `topla.py` ve `kontrol.py`'deki `drawtext` çağrılarını ona çevir (kontrol'deki kare zamanı seçimi aynen kalır).
- [ ] **Step 4:** Test → PASS. `./motor.sh kontrol bigfoot` → çıkış 0 ve `isler/bigfoot/kontrol/kareler.jpg`, `kanca-3sn.jpg` var; ikisini aç, damgalar okunuyor mu bak.
- [ ] **Step 5: Commit** `fix: kare sayfaları drawtext yerine Pillow ile damgalanır`.

### Task 5: Kontrol ve render oyun adını kullanır

**Files:**
- Modify: `bin/kontrol.py:126-136`, `montaj/kur.py:424-440` ve `:955-956`
- Test: `tests/test_kontrol_oyun.py`

**Interfaces:**
- Consumes: `oyun.oyun_bilgisi`, `oyun.ilk_cumle_gecer`, `oyun.ust_baslik`, `oyun.bant_gecer` (iki betik `bin/oyun.py`'yi dosya yolundan yükler; `kontrol.kur_modul()` ile aynı yöntem).
- Produces:
  - `cekimler.json > ayar.oyun` = `{"ad", "kisa_ad"?, "takma_adlar"?, "yayinci"?}`.
  - Kontrol madde adları: `f"Kanca kuralı: ilk cümlede '{ad}' (B kalıbı)"` ve `f"Üst başlık bandı '<KONU> IN {KISA_AD}?'"`. GTA 6 için metinler bugünküyle birebir aynı çıkar.
  - `kur.py`: bant varsayılanı `ust_baslik(konu, oyun)`; vurgu sözcüğü `ayar.oyun` varsa `kisa_ad.upper()`, yoksa `stil.ust_baslik.vurgu_kelime`. Bant metni `azami_genislik`'i aşarsa yazı boyutu sığana kadar küçülür (alt sınır 48 px; yine sığmazsa açık hata).

- [ ] **Step 1: Düşen testler**:
  - `test_gta_madde_metinleri_degismedi`: `isler/bigfoot/KONTROL.md` yoksa atla; varsa `./motor.sh kontrol bigfoot` sonrası "ilk cümlede 'GTA 6'" ve "'<KONU> IN GTA 6?'" satırları `EVET`.
  - `test_baska_oyun_gecer_ve_duser` (geçici iş dizini: 6 sn'lik iki sentetik kaynak, `kur.py` ile gerçek render, `ayar.oyun = RDR2`): metin "There's a vampire in Red Dead Redemption 2, …" iken kanca maddesi `EVET` ve çıkış 0; aynı işte metin "…in GTA 6, …" yapılınca kanca maddesi `HAYIR` ve çıkış 1.
  - `test_uzun_ad_bandi_tasmaz`: `kisa_ad = "THE LEGEND OF ZELDA: TEARS OF THE KINGDOM"` ile `./motor.sh kare`-eşdeğeri tek kare üretilir; bant bölgesinde (y < 400) sütun 0–20 ve 1060–1080'de yazı pikseli (beyaz/vurgu rengi) yok.
- [ ] **Step 2:** `uv run --with pytest pytest tests/test_kontrol_oyun.py -q` → FAIL.
- [ ] **Step 3:** İki dosyayı değiştir. `kontrol.py`'de başka satıra dokunma.
- [ ] **Step 4:** Test → PASS; `git diff bin/kontrol.py` yalnız kanca/bant bloğunu ve Task 4'ün kare bloğunu gösterir.
- [ ] **Step 5: Commit** `feat: kanca ve bant kuralı oyun adına göre`.

### Task 6: Paket, izin şablonu, geçici müzik

**Files:**
- Modify: `bin/paket.py`, `bin/izin.py`, `izin/SABLON.md`, `motor.sh`
- Create: `bin/gecici_muzik.py`, `tests/test_paket.py`

**Interfaces:**
- Consumes: `oyun.oyun_bilgisi`, `oyun.uyari_notu`.
- Produces:
  - `paket.py`: açıklamadaki not `uyari_notu(oyun)`; pakete `ses/anlatim.wav` (müziksiz anlatım) kopyalanır; `paket-bilgi.json` yazılır: `{"ad", "tarih", "oyun": {…}, "tur": <is.json varsa oradan, yoksa null>, "konu", "sure", "kaynaklar": [{kanal, etiket, url}], "basliklar": […], "muzik_gecici": bool, "video", "paylas"}`. `muzik_gecici`, `isler/<iş>/ses/muzik.json` içindeki `{"gecici": true}`'dan gelir.
  - `gecici_muzik.py <iş klasörü>`: `ses/anlatim.wav` süresini okur, `ses/muzik.wav`'ı (süre + 2,5 sn; 48 kHz stereo; iki hafif akortsuz alçak sinüs + yavaş titreşim; tepe ≤ −12 dBFS; hiçbir 0,4 sn'lik aralık sessiz değil) ffmpeg `aevalsrc` ile üretir ve `ses/muzik.json`'a `{"gecici": true}` yazar. `motor.sh muzik-gecici <iş>`.
  - `izin/SABLON.md`: `GTA 6` → `{oyun}`; `izin.py` değeri `cekimler.json > ayar.oyun`'dan doldurur (yoksa GTA 6).

- [ ] **Step 1: Düşen testler**: `test_not_yayinciya_gore` (yayıncı "CD Projekt Red" → YAYIN.md'de o ad, "Rockstar" yok), `test_not_yayinci_yoksa_genel`, `test_gta_notu_ayni` (`ayar.oyun` yokken bugünkü `NOT` metni birebir), `test_paket_bilgi_ve_anlatim` (dosyalar var, `muzik_gecici` doğru), `test_gecici_muzik_suresi_ve_sessizlik` (süre ≥ anlatım + 2 sn; `silencedetect=n=-45dB:d=0.4` çıktı vermez), `test_izin_sablonu_oyun_adi`.
- [ ] **Step 2:** → FAIL. **Step 3:** uygula. **Step 4:** → PASS.
- [ ] **Step 5: Commit** `feat: paket oyun bilgisi taşır; geçici müzik ve izin şablonu oyuna göre`.

### Task 7: İstemler, skill ve belgeler

**Files:**
- Modify: `istemler/tara.md`, `dogrula.md`, `yaz.md`, `seslendir.md`, `kurgu.md`, `oto.md`; `.agents/skills/gta6-easteregg-shorts/SKILL.md`; `README.md`, `README.tr.md`, `docs/REFERANS.md` (komut listesi), `ayar.json > kanca`

- [ ] **Step 1:** Metinlerde oyuna bağlı her ifade `<OYUN>` (ve `ayar.oyun`'a gönderme) olur; örnekler GTA 6 olarak kalabilir ama "örnek" diye işaretlenir. Özel değişiklikler: `dogrula.md` "Eski oyun (GTA V/RDR2)…" → "başka oyunun, modun, fragmanın ya da yapay zekâ sahtesinin görüntüsünü ayıkla (HUD, karakterler, harita `<OYUN>`'a ait mi)"; `seslendir.md` Cartesia akışını anlatır (`./motor.sh seslendir <iş>`); `kurgu.md`'den `bitir` çalıştırma adımı çıkar, yerine "render ve paket sunucunun/insanın işidir; ajan `kare`, `kur`, `kontrol` çalıştırır" gelir; skill'e "tür kataloğu `ayar.json > turler`" ve yeni komutlar (`tara --oyun --tur`, `muzik-gecici`) eklenir. Skill `name:` satırı ve `<!-- MOTOR_KOKU -->` işareti değişmez.
- [ ] **Step 2:** `grep -rn "GTA 6" istemler .agents README*.md docs/REFERANS.md` → kalan her satır ya "örnek" bağlamında ya da varsayılanı anlatıyor; liste commit mesajına yazılır.
- [ ] **Step 3:** `tests/smoke.sh` başlangıç ölçümündeki aynı noktaya kadar geçer.
- [ ] **Step 4: Commit** `docs: istemler ve skill oyundan bağımsız`.

### Task 8: Uçtan uca doğrulama (ağ kullanan tek görev)

- [ ] **Step 1:** `uv run --with pytest --with pillow pytest tests/ -q` → hepsi PASS.
- [ ] **Step 2:** `./motor.sh kontrol bigfoot; echo $?` → 0; `git status` temiz (`kuyruk/ONAY.md` dışında).
- [ ] **Step 3:** `./motor.sh tara --oyun "Red Dead Redemption 2" --kisa-ad RDR2 --takma "RDR 2" --yayinci "Rockstar Games" --tur gizem --n 5 --detay 20` ve ardından `./motor.sh dogrula --oyun "Red Dead Redemption 2"`. Beklenen: `kuyruk/red-dead-redemption-2/` altında tarama, `dogrulama.json`, `ONAY.md`; kimlikler `red-dead-redemption-2--…`; kökteki GTA 6 `dogrulama.json` değişmemiş. **Onay verme, indirme yapma.**
- [ ] **Step 4:** Sonucu (aday sayısı, süre, tuhaflıklar) `docs/superpowers/plans/plan-1-sonuc.md`'ye yaz; commit `docs: plan 1 sonuç ölçümü`.

---

## Sonraki planlar (bu plan bitince yazılır)

- **Plan 2 — Sunucu ve akış ekranları:** `arayuz/` (Hono + React + Agent SDK), keşif ve iş durum dosyaları, beş aşama, SSE, kapıların sunucuda zorlanması, sahte ajan kipi, `./motor.sh arayuz`.
- **Plan 3 — Galeri, karşılaştırma, todolar, müzik değiştirme:** `inceleme/*/paket-bilgi.json` üzerinden galeri; filtre/arama; yan yana oynatma; `todolar.json`; `anlatim.wav` + yeni parça ile ses yeniden karıştırma.
