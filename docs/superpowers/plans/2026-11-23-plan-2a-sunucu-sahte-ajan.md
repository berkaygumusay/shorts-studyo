# Plan 2a — Ekransız sunucu (sahte ajanla uçtan uca): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Akışın tamamını (oyun adı → tür → konu → metin onayı → üretim → paket) HTTP üzerinden yürüten ve kapıları kendisi zorlayan yerel bir sunucu; ajan yerine kayıtlı yanıtlarla çalışan sahte ajan kullanılır, böylece abonelik/ücret harcamadan uçtan uca sınanır.

**Architecture:** `arayuz/` altında Node 22 + TypeScript + Hono. Sunucu motoru (`motor.sh`) alt süreç olarak çalıştırır; ajan bir arayüzün (`Ajan`) arkasındadır ve bu planda yalnız `SahteAjan` vardır. Durum dosyalardadır. **Ajanın yazdığı hiçbir dosya motora doğrudan girmez:** ajan yalnız `taslak/` altına yazar; render'a giren `cekimler.json` ve pakete giren `paket.json` dosyalarını ajanın taslağından **izin listesiyle sunucu kurar**, onaylı metni sunucu dondurur, ve her ajan koşusundan sonra korunan yolların bütünlüğü denetlenir. Sunucudaki her yazan işlem tek bir sıradan geçer.

**Tech Stack:** Node 22, TypeScript (strict), `hono` + `@hono/node-server`, `zod`, `vitest`, `tsx`; npm. Motor tarafı: Python 3.12, bash, pytest.

**Spec:** `docs/superpowers/specs/2026-11-22-shorts-studyo-arayuz-design.md`. Spec'i değiştiren kararlar: `docs/superpowers/plans/plan-1-kararlar.md` (işin oyununda yetki `is.json > ayar.oyun > varsayılan`; kuyruk dizini tam oyun adının kısaltmasından; bant tek satır, `kisa_ad` kısa).

**Konu aşaması ölçümü (`docs/superpowers/plans/konu-deneyi-rdr2.md`):** makine taramasından tek başına 0 üretilebilir konu, 12 hedefli aramayla 7 konu çıktı. Bu yüzden spec'in akış tablosundaki "sunucu tarar, ajan puanlar" satırı eskidi: makine taraması yalnız dizindir, konuları ajan hedefli aramayla bulur ve **yalnız video kimliklerini** döndürür; kanal sayımını sunucu yapar. Kanıt başlık düzeyindedir (video izlenmez), yani "tıklanabilir" = iki farklı kanal kimliği; görüntünün gerçekten gösterdiği indirmeden sonra anlaşılır ve iş onaydan önce "görüntü yetersiz" ile bitebilir.

**Bu planda bilerek olmayanlar:** gerçek ajan ve Agent SDK denemesi (Plan 2b; ajanın araç izinleri ve taslağı önizleme yolu orada); ekranlar (Plan 2c); galeri, todolar, müzik değiştirme (Plan 3 — `is.json > kare_uyarilari` orada todoya dönüşür). Sürerken keşif yapılamaz (tek sıra); v1 için kabul.

## Global Constraints

- Sunucu yalnız `127.0.0.1` dinler; varsayılan port 4317.
- Yükleme yok, mesaj gönderme yok, zamanlayıcı yok, `origin`'e push yok. Dal: `arayuz`.
- **İnsan kapıları yalnız kimliği doğrulanmış HTTP isteğiyle açılır:** `onayla` yalnız "konu seç" isteğinde, ses/render yalnız "metni onayla" isteğinde. Hiçbir ajan çıktısı bunları tetikleyemez.
- `bin/kontrol.py` bu planda DEĞİŞMEZ; hiçbir kural/eşik değişmez.
- Sırlar (Cartesia anahtarı, oturum çerezi, tek kullanımlık belirteç) dosyaya, olay günlüğüne, API yanıtına, test çıktısına yazılmaz.
- Testler ağ kullanmaz, ücretli hiçbir şey çağırmaz, gerçek `kuyruk/`, `isler/`, `inceleme/`, `kesif/`, `izin/`, `islenen.jsonl`'a yazmaz. `vitest.config.ts` `ARAYUZ_TEST=1` ve `UV_OFFLINE=1` ayarlar; `ARAYUZ_TEST=1` iken herhangi bir kök gerçek depo içinde çözülürse kod hata fırlatır.
- İş adı ve keşif kimliği yalnız `^[a-z0-9][a-z0-9-]{0,63}$`; başka değer 400.
- Hata sınıfları yalnız `arayuz/src/hatalar.ts`'te tanımlanır; başka dosya yeniden tanımlamaz.
- `ayar.oyun`/`is.json` olmayan işlerde motorun GTA 6 davranışı ve `./motor.sh kontrol bigfoot` (çıkış 0) aynen kalır.
- Hata iletileri ve arayüz metinleri Türkçe; kod adları deponun Türkçe adlandırmasını izler.
- `node_modules` yalnız `arayuz/` altında; testler küçük sentetik videolarla, geçici dizinde.

## Review Focus

1. Ajan izinli olmayan bir yola yazarsa (onaylı metin, `is.json`, `bin/kontrol.py`, `ayar.json`, kuyruk, başka iş, `kanca/`) → iş "kapı ihlali" ile durur; ses/render/paket çalışmaz. Depo düzeyinde ihlalde sunucu kilitlenir. *(Görev 6, 11, 12)*
2. Ajanın taslağı tehlikeli alan taşırsa (`stil`, `anlatim_zinciri`, `sfx`, `metin_dosyasi`, mutlak/`..` yol, bilinmeyen kaynak harfi, kendi `kaynaklar`/`oyun`'u) → render'a giren dosyada yoktur ya da taslak reddedilir. *(Görev 7)*
3. Sunucu üretim ortasında kapanıp açılırsa → iş "yarıda"; "Sürdür" biten ücretli adımı yeniden çalıştırmaz. Aynı istek eşzamanlı iki kez gelirse → biri 409; tek `onayla`, tek seslendirme. *(Görev 3, 11, 12, 13)*
4. Ajan şema dışı, katalog dışı tür ya da uydurma video kimliği döndürürse → açık hata ya da o video atılır; tarama dışından gelen gerçek videolar süre ve kara liste süzgecinden geçer. *(Görev 5, 8, 10)*
5. Çerezsiz istek, yanlış `Host`, yabancı `Origin` → 403; tek kullanımlık belirteç ikinci kez işe yaramaz. *(Görev 13)*
6. İkiden az kaynak indiyse ya da görüntü konuyu göstermiyorsa → iş metin onayından ÖNCE "görüntü yetersiz" ile biter. *(Görev 11)*

---

### Task 1: Motor ön hazırlığı (Python/bash)

**Files:**
- Modify: `motor.sh`, `bin/oyun.py`, `bin/tara.py`, `bin/dogrula.py`, `bin/topla.py`, `docs/REFERANS.md`
- Test: `tests/test_motor_kokleri.py`, `tests/test_oyun.py`, `tests/test_tara.py`, `tests/test_dogrula.py`

**Interfaces — Produces:**
- `motor.sh`: `ISLER="${MOTOR_ISLER:-$M/isler}"` (boş = ayarsız); `sik`, `zaman`, `kare`, `kur`, `kontrol`, `izin`, `muzik-gecici`, `paket`, `bitir`, `sunucu` bu kökü kullanır. Yeni komut `arayuz` → `exec npm --prefix "$M/arayuz" run basla -- "$@"`. Yeni komut `kimlik` → `"$B/oyun.py" kimlik "$@"`.
- `bin/oyun.py` komut satırı: `oyun.py kimlik --oyun AD [--konu METIN]` → tek satır JSON `{"oyun_slug", "varsayilan": bool, "kuyruk_dizini", "aday": <--konu verildiyse aday_kimligi(oyun, kisa(METIN))>}`. (TypeScript tarafı kısaltma kuralını yeniden yazmaz, bunu çağırır.)
- `bin/tara.py`: çıktı adı saniyeli (`tarama-%Y%m%d-%H%M%S.jsonl`, `TARAMA-…md`); her `videolar[]` öğesinde `"kanal_kimligi"` (ayrıntı JSON'ındaki `channel_id`; yoksa `null`). Son stdout satırı `-> <jsonl yolu>` olarak kalır.
- `bin/dogrula.py`: `video_kaynak` = farklı, null olmayan `kanal_kimligi` sayısı; kayıttaki hiçbir videoda kimlik yoksa (eski taramalar) bugünkü gibi farklı `kanal` adı sayısı; kimliği null olan video, kayıtta kimlikli video varken sayılmaz. `tiklanabilir` onay anında da yazılır ve `onaylandi` kayıtta korunur.
- `bin/topla.py`: aynı kaynaktan ikinci videoyu `channel_id` ile eler (yoksa kanal adıyla).

- [ ] **Step 1: Düşen testler.**
  - `test_motor_kokleri.py`: `MOTOR_ISLER=<tmp>` ile `./motor.sh muzik-gecici yok-is` → çıkış ≠ 0, hata iletisinde `<tmp>/yok-is`; gerçek `isler/yok-is` oluşmamış. `MOTOR_ISLER=""` ile ileti depo `isler/yok-is` yolunu anar.
  - `test_oyun.py::test_kimlik_komutu`: `--oyun "Red Dead Redemption 2" --konu "The Ghost Train"` → `oyun_slug == "red-dead-redemption-2"`, `aday == "red-dead-redemption-2--the-ghost-train"`, `varsayilan` false; `--oyun "Grand Theft Auto VI" --konu Bigfoot` → `aday == "bigfoot"`, `varsayilan` true; geçersiz ad (`"!!!"`) çıkış 1, traceback yok.
  - `test_tara.py::test_video_kanal_kimligi` (saf yardımcı `video_kaydi(v, d)`), `::test_cikti_adi_saniyeli`.
  - `test_dogrula.py`: aynı ad + farklı kimlik → 2; farklı ad + aynı kimlik → 1; bir kimlikli + bir kimliksiz → 1; hiç kimlik yok, iki farklı ad → 2 (eski davranış); `::test_onaylanan_kayitta_tiklanabilir`.
  - `test_dogrula.py::test_topla_kanal_kimligiyle_eler`: sahte `yt-dlp` iki URL için aynı `channel_id` ama farklı `channel` adı döndürür → ikinci indirilmez.
- [ ] **Step 2:** `uv run --with pytest --with pillow --with numpy pytest tests/ -q` → yeniler FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** Tümü PASS; `bash -n motor.sh`; `./motor.sh kontrol bigfoot; echo $?` → 0.
- [ ] **Step 5: Commit** `feat: motor iş kökü ortamdan; kanal kimliği; kimlik komutu`.

### Task 2: İskelet, kökler, ortam

**Files:**
- Create: `arayuz/package.json`, `arayuz/tsconfig.json`, `arayuz/vitest.config.ts`, `arayuz/.gitignore` (`node_modules/`, `dist/`), `arayuz/src/yollar.ts`, `arayuz/test/yollar.test.ts`
- Modify: depo `.gitignore` (`kesif/` eklenir)

**Interfaces — Produces (`yollar.ts`):**
- `type Kokler = { depo: string; isler: string; kuyruk: string; inceleme: string; kesif: string; islenen: string }`
- `kokleriCoz(env): Kokler` — `MOTOR_DEPO` (motorun kökü; ayarsızsa bu dosyanın iki üst dizini), `MOTOR_ISLER`, `MOTOR_KUYRUK`, `MOTOR_INCELEME`, `MOTOR_KESIF`, `MOTOR_ISLENEN`; boş değer = ayarsız. `env.ARAYUZ_TEST === "1"` iken `isler/kuyruk/inceleme/kesif/islenen`'den biri **gerçek depo** (bu dosyanın iki üst dizini) içinde çözülürse `Error("test kipinde kök depo içinde: <ad>")`.
- `motorOrtami(k, env): Record<string,string>` — `PATH` = (varsa `<k.depo>/.venv/bin`), `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, `/bin`; `HOME`, `USER`, `LOGNAME`, `LANG`, `LC_ALL`, `TMPDIR`, `UV_OFFLINE`, `UV_CACHE_DIR` (varsa aynen); `PYTHONDONTWRITEBYTECODE=1` (her zaman; korunan `bin/__pycache__` oluşmasın); beş `MOTOR_*` (`MOTOR_DEPO` hariç) mutlak yolla. Başka değişken taşınmaz: `CARTESIA_API_KEY`, `ANTHROPIC_*`, `CLAUDE_*` çıktıda yoktur.
- `adGecerli(ad): boolean`; `isYolu(k, ad): string` (geçersiz adda `GecersizGirdi`).
- `package.json` betikleri: `basla` (`tsx src/ana.ts`), `test` (`vitest run`), `denetle` (`tsc --noEmit`). `vitest.config.ts`: `test.env = { ARAYUZ_TEST: "1", UV_OFFLINE: "1" }`.

- [ ] **Step 1: Düşen testler:** varsayılan kökler; her `MOTOR_*` geçersiz kılar; boş değer ayarsız; test kipinde tek kök gerçek depo içindeyse fırlatır, `MOTOR_DEPO` geçici bir kopya ve diğer kökler onun dışında ama gerçek deponun da dışındaysa geçer; `adGecerli` (`"rdr2-vampir"` ✓; `"../x"`, `"A"`, `""`, 65 karakter, `"a b"`, `"a/b"` ✗); `motorOrtami`: girdide `CARTESIA_API_KEY`, `ANTHROPIC_API_KEY`, `CLAUDE_CODE_X` olsa da çıktıda yok, `PYTHONDONTWRITEBYTECODE === "1"`, `PATH` `/opt/homebrew/bin` ve `/usr/bin` içerir, `.venv` olmayan depoda `.venv/bin` PATH'te yok.
- [ ] **Step 2:** `npm --prefix arayuz install`; `npm --prefix arayuz test` → FAIL (hatalar.ts yok: bu görevde `GecersizGirdi` için `src/hatalar.ts`'i yalnız o sınıfla oluştur; Görev 3 genişletir). **Step 3:** uygula. **Step 4:** test + `denetle` PASS.
- [ ] **Step 5: Commit** `feat: arayüz iskeleti, kök ve ortam çözümleyici`.

### Task 3: Tipler, hatalar, durum deposu, durum makinesi

**Files:**
- Create: `arayuz/src/tipler.ts`, `arayuz/src/durum.ts`, `arayuz/test/durum.test.ts`
- Modify: `arayuz/src/hatalar.ts`

**Interfaces — Produces:**
- `hatalar.ts`: `GecersizGirdi` (400), `Bulunamadi` (404), `Cakisma` (409), `Reddedildi` (422), `DiskDolu` (507), `Kilitli` (423), `KapiIhlali { ihlaller: Ihlal[]; depoDuzeyi: boolean }`, `MotorHatasi { komut; kod; sonSatirlar }`, `AjanCiktiHatasi { asama; ayrinti }`; `Ihlal = { yol: string; tur: "degisti" | "silindi" | "eklendi" }`.
- `tipler.ts` (her biri zod şemasıyla):
  - `Oyun = { ad; kisa_ad /* ≤ 20 karakter */; takma_adlar: string[]; yayinci: string | null }`
  - `Video = { id; url; baslik; kanal; kanal_kimligi: string | null; sure: number | null }`
  - `TaramaSatiri = { id; ornek_baslik; videolar: Video[]; makine_puani: number; kara_liste_isareti: string[]; oyun: Oyun; tur: string }`
  - `DogrulamaKaydi = TaramaSatiri & { durum: string; ek_kaynak: string[]; bagimsiz_kaynak: number; video_kaynak: number; tiklanabilir: boolean }` (fazla anahtarlara izin verir)
  - `Asama = "hazirlik" | "metin_onayi" | "uretim" | "bitti"`; `IsDurumu = "sirada" | "calisiyor" | "bekliyor" | "bitti" | "hata" | "goruntu_yetersiz" | "durduruldu" | "yarida"`
  - `Adim = "onay" | "topla" | "metin" | "seslendir" | "sik" | "zaman" | "muzik" | "kurgu" | "kur" | "kontrol" | "paket" | "temizlik"`; `AdimDurumu = "bekliyor" | "suruyor" | "bitti" | "hata"`
  - `IsKaydi = { aday; oyun: Oyun; tur; baslik; kesif: string; asama; durum; adimlar: Record<Adim, AdimDurumu>; onayli_metin_sha: string | null; cekimler_sha: string | null; metin_uyarilari: { cumle; neden }[]; geri_donus_nedeni: string | null; kare_uyarilari: { zaman: number; neden }[]; oturum: string | null; kontrol_turu: number; hata: { adim: Adim | null; ileti: string } | null; olusturma; guncelleme; paket: string | null }`
  - `Olay = { sira: number; zaman: string; tur: "adim" | "ajan" | "motor" | "durum" | "kapi" | "hata"; adim?: Adim; ileti: string }`
  - `Konu = { aday; baslik; aciklama; videolar: Video[]; ek_kaynaklar: string[]; video_kaynak: number; tiklanabilir: boolean; neden_tiklanamaz: string | null; surprizbozan: boolean; onerilen: boolean }`
  - `Kesif = { kimlik; girdi; durum: "calisiyor" | "oyun_bekliyor" | "tur_bekliyor" | "taraniyor" | "konu_bekliyor" | "hata"; oyun: Oyun | null; belirsiz: { ad; aciklama }[]; turler: { anahtar; ad; aciklama; kilitli: boolean }[]; secilen_tur: string | null; konular: Konu[]; reddedilen: { baslik; neden }[]; oturum: string | null; hata: string | null; olusturma }`
- `durum.ts`:
  - `type Dosyalar = Pick<typeof import("node:fs"), "readFileSync" | "writeFileSync" | "renameSync" | "appendFileSync" | "existsSync" | "mkdirSync" | "readdirSync">` — her işlev son parametre olarak isteğe bağlı `fs: Dosyalar` alır (testler araya girer).
  - `isOku(k, ad): IsKaydi | null` (yoksa null; bozuksa `Error`); `isYaz(k, ad, kayit)` — atomik (aynı dizinde geçici dosya + `rename`); `is.json`'daki tanımadığı anahtarları korur.
  - `olayEkle(k, ad, olay: Omit<Olay,"sira"|"zaman">): Olay`; `olaylariOku(k, ad, sonra = 0): Olay[]`. Keşif için `ad` yerine `"kesif-<kimlik>"` günlüğü `kesif/<kimlik>.olaylar.jsonl`'dadır: `kesifOlayEkle/kesifOlaylariOku`.
  - `gecis(kayit, adim, yeni): IsKaydi` — yasak: `bitti → suruyor`; `seslendir → suruyor` iken `onayli_metin_sha` null; `kur`/`kontrol`/`paket → suruyor` iken `cekimler_sha` null; `paket → suruyor` iken `kontrol` `bitti` değil. Yasakta `Error`.
  - `sifirla(kayit, adimlar: Adim[]): IsKaydi` — verilen adımları `bekliyor` yapar (kontrol döngüsü ve metne geri dönüş bunu kullanır; `bitti → suruyor` ancak önce `sifirla` ile mümkündür).
  - `yaridaKalanlariIsaretle(k): { isler: string[]; kesifler: string[] }` — `calisiyor` işler `yarida`, `suruyor` adımları `bekliyor`, `bitti` adımlar korunur; `calisiyor`/`taraniyor` keşifler `hata: "yarıda kaldı"`.
  - `kesifOku/kesifYaz/kesifListele`, `isListele`; `taslakOku(k, ad, dosya)`/`taslakYaz` (`<iş>/taslak/<dosya>`).

- [ ] **Step 1: Düşen testler:** atomik yazma (araya giren `renameSync` fırlatırsa eski `is.json` bozulmamış, geçici dosya dışında yarım dosya yok); bilinmeyen anahtar korunur; olay sırası süreç yeniden başlasa da sürer; `gecis`'in dört yasağı; `sifirla` sonrası `suruyor` serbest; `yaridaKalanlariIsaretle` `seslendir: bitti`'yi korur ve `taraniyor` keşfi işaretler; bozuk `is.json` → `Error`.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS + `denetle`. **Step 5: Commit** `feat: tipler, hatalar, durum deposu`.

### Task 4: Motor bağdaştırıcısı

**Files:** Create `arayuz/src/motor.ts`, `arayuz/test/motor.test.ts`, `arayuz/test/sahte-motor/uyu.sh`

**Interfaces:**
- Consumes: `Kokler`, `motorOrtami`, `MotorHatasi`, `GecersizGirdi`, tipler.
- Produces:
  - `type Calistirici = (komut: string, arg: string[], s: { cwd: string; env: Record<string,string>; sinyal?: AbortSignal; satir?: (akis: "out" | "err", metin: string) => void }) => Promise<{ kod: number; out: string; err: string }>`
  - `gercekCalistirici` — `spawn`, `shell: false`, ayrı süreç grubu; `sinyal` iptalinde grubu öldürür.
  - `class Motor { constructor(k, c, env, satir?: (ad: string | null, akis, metin) => void) … }` — her yöntem `<k.depo>/motor.sh` çağırır, `satir`'a giden metinlerde `sk-[A-Za-z0-9_-]{20,}` ve `Bearer\s+\S+` maskelenir:
    - `kimlik(oyunAdi, konu?): Promise<{ oyun_slug; varsayilan; kuyruk_dizini; aday?: string }>` — `["kimlik","--oyun",ad,("--konu",konu)]`, stdout JSON.
    - `tara(oyun, tur, sinyal?): Promise<string>` — `["tara","--oyun",ad,"--kisa-ad",kisa_ad,…("--takma",t),("--yayinci",y),"--tur",tur]`; dönen değer stdout'taki son `-> ` satırının yolu; yoksa `MotorHatasi`.
    - `dogrula(oyun, taramaYolu, ekKaynak: Record<string,string[]>): Promise<DogrulamaKaydi[]>` — `["dogrula","--oyun",ad,"--tarama",yol,("--ek-kaynak","id=url"…)]`; sonra `dirname(yol)/dogrulama.json` okunur ve yalnız tarama dosyasındaki kimliklerin kayıtları döner.
    - `onayla(aday)`; `topla(is, aday, sinyal?)`; `seslendir(is, sinyal?)` (yalnız bu çağrıda sunucu ortamında `CARTESIA_API_KEY` varsa eklenir); `sik(is)`; `zaman(is)`; `muzikGecici(is)`; `kur(is, sinyal?)`.
    - `kontrol(is): Promise<{ gecti: boolean; rapor: string }>` — çıkış 0 → `gecti: true`; çıkış 1 **ve** `<iş>/KONTROL.md` çağrı başından sonra yazılmışsa → `gecti: false`; başka her durum (çıkış 1 ama rapor eski/yok, başka kod) → `MotorHatasi`.
    - `paket(is): Promise<string>` — stdout'un ilk satırı paket dizinidir; `k.inceleme` altında değilse `MotorHatasi`.
  - `kaynaklariSil(k, is): void` (motor.sh değil, doğrudan dosya sistemi) — yalnız `<iş>/kaynak/` altını siler; çözülen yol `k.isler/<iş>/kaynak` değilse fırlatır.

- [ ] **Step 1: Düşen testler** (sahte `Calistirici`): her yöntemin argv'si; `yayinci: null` iken bayrak yok; ortam yalnız `motorOrtami` anahtarları, `seslendir`'de ek olarak `CARTESIA_API_KEY`, diğerlerinde yok; `tara` son `->` satırını ayrıştırır; `dogrula` yalnız taramadaki kimlikleri döndürür (dosyada başka kimlikler varken); `kontrol` üç durumu (0; 1 + taze rapor; 1 + eski rapor → `MotorHatasi`); `paket` ilk satır ve kök denetimi; maske; gerçek `uyu.sh` (30 sn) iptal sinyaliyle 1 sn içinde biter; geçersiz iş adı süreç başlatmadan `GecersizGirdi`; `kaynaklariSil` yalnız `kaynak/`.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: motor bağdaştırıcısı`.

### Task 5: Ajan arayüzü, aşama şemaları, sahte ajan

**Files:** Create `arayuz/src/ajan.ts`, `arayuz/src/semalar.ts`, `arayuz/src/sahte-ajan.ts`, `arayuz/test/kayitlar/*.json`, `arayuz/test/ajan.test.ts`

**Interfaces — Produces:**
- `semalar.ts` (zod):
  - `TurCiktisi = { oyun: Oyun | null; belirsiz: { ad; aciklama }[]; turler: { anahtar; aciklama }[] }` — `oyun` null ise `belirsiz` boş olamaz.
  - `KonuCiktisi = { konular: { baslik; aciklama /* 20–400 karakter */; video_idler: string[] /* her biri ^[A-Za-z0-9_-]{11}$ */; ek_kaynaklar: string[] /* https URL */; surprizbozan: boolean; onerilen: boolean }[] }`
  - `MetinCiktisi = { goruntu_yetersiz: { neden } | null; metin: string; iddialar: { iddia; kaynak: string | null; zaman: number | null; durum: "kanit" | "bilinmiyor" }[]; kanca_varyantlari: string[] }` — `goruntu_yetersiz` null ise `metin` boş olamaz ve tam 3 varyant.
  - `MetinDenetimi = { dayanaksiz: { cumle; neden }[] }`
  - `KurguCiktisi = { metin_degismeli: { neden } | null; ozet: string; emin_olunmayan_kareler: { zaman: number; neden }[] }` (ajan ayrıca `taslak/kurgu.json` ve `taslak/paket.json` yazar).
- `ajan.ts`:
  - `type AjanAsamasi = "tur" | "konu" | "metin" | "metin_duzelt" | "metin_denetle" | "kurgu" | "kurgu_duzelt"`
  - `type AjanIstegi<T> = { asama; girdi: unknown; sema: z.ZodType<T>; calismaDizini: string; yazilabilir: string[]; oturum: string | null; sinyal: AbortSignal; olay: (ileti: string) => void }`
  - `type AjanSonucu<T> = { cikti: T; oturum: string | null }`
  - `interface Ajan { calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>> }`
  - `yazilabilirYollar(asama, isDizini | null): string[]` — `kurgu`/`kurgu_duzelt`: `[<iş>/taslak]`; diğer hepsi `[]`.
- `sahte-ajan.ts`: `class SahteAjan implements Ajan { constructor(senaryo: Senaryo); cagrilar: { asama; girdi }[] }`; `Senaryo = Partial<Record<AjanAsamasi, SahteAdim | SahteAdim[]>>`; `SahteAdim = { cikti: unknown; dosyalar?: Record<string /* mutlak ya da calismaDizini-göreli */, string>; gecikmeMs?: number; hata?: string }`. `dosyalar` gerçekten yazılır (kapı testleri kötü niyetli yazmayı böyle taklit eder); dizi sırayla tüketilir, biterse `Error`; çıktı `sema.parse` ile doğrulanır, uymazsa `AjanCiktiHatasi`; `sinyal` iptalinde beklemeden reddeder. `senaryoyuYukle(mutlakDizin): Senaryo`.

- [ ] **Step 1: Düşen testler:** her şema için bir geçerli, iki geçersiz örnek (10 karakterlik video kimliği; 2 varyant; `oyun: null` + boş `belirsiz`; 21 karakterlik `kisa_ad`; `http://` ek kaynak); sahte ajanın beş davranışı; `yazilabilirYollar("metin", d)` boş, `("kurgu", d)` yalnız `taslak`.
- [ ] **Step 2:** FAIL. **Step 3:** uygula; `test/kayitlar/`'a RDR2 "gizem" için tutarlı set (`tur`, `konu`, `metin`, `metin_denetle`, `kurgu`): `konu` kaydındaki video kimlikleri `docs/superpowers/plans/konu-deneyi-rdr2.md`'deki GERÇEK kimliklerdir (çoğu taramada yok); `kurgu` kaydının `dosyalar`'ı Görev 7'nin kabul edeceği biçimde bir `taslak/kurgu.json` ve `taslak/paket.json` yazar (iki kaynak A/B, 6 sn, dönüşümlü ≤ 4 sn çekimler). **Step 4:** PASS. **Step 5: Commit** `feat: ajan arayüzü, şemalar, sahte ajan`.

### Task 6: Bütünlük kapısı

**Files:** Create `arayuz/src/butunluk.ts`, `arayuz/test/butunluk.test.ts`

**Interfaces:**
- Consumes: `Kokler`, `KapiIhlali`, `Ihlal`.
- Produces:
  - `depoKorunanlari(k): string[]` — `bin`, `montaj`, `istemler`, `.agents`, `.claude`, `zamanlayici`, `izin`, `tests`, `arayuz/src`, `arayuz/test`, `arayuz/package.json`, `motor.sh`, `ayar.json`, `AGENTS.md`, `CLAUDE.md`, `.git/hooks`, `.venv/pyvenv.cfg` (hepsi `k.depo` altında; olmayan yol atlanır).
  - `kokKorunanlari(k): string[]` — `k.kuyruk`, `k.inceleme`, `k.kesif`, `k.islenen`, ve `k.isler` (tüm işler).
  - `anlikGoruntu(yollar, dosyaOku?): Goruntu` — dosya başına boyut + sha256; 20 MB üstü dosyada içerik okunmaz, boyut + mtime; `__pycache__`, `node_modules`, `.DS_Store` atlanır.
  - `karsilastir(once, sonra, izinli: string[]): Ihlal[]` — `izinli` yollar ve altları sayılmaz.
  - `class Butunluk { constructor(k); kilitli: boolean; korumali<T>(izinli: string[], is: () => Promise<T>): Promise<T> }` — `kilitli` ise `Kilitli` fırlatır; önce görüntü (depo + kök korunanları), sonra `is` (fırlatsa bile), sonra karşılaştırma. İhlal varsa `KapiIhlali` fırlatır (`is` başarıyla bitse de; `is`'in kendi hatası ihlal yoksa aynen yükselir). İhlallerden biri `depoKorunanlari` altındaysa `depoDuzeyi: true` ve `kilitli = true` (sunucu yeniden başlatılana dek hiçbir ajan/iş çalışmaz).

- [ ] **Step 1: Düşen testler** (geçici depo ağacı): `bin/kontrol.py`'ye bir bayt → `KapiIhlali`, `depoDuzeyi`, `kilitli`, sonraki `korumali` `Kilitli`; `ayar.json`; `kuyruk/x/onaylanan.jsonl`'a satır (kök düzeyi, kilitlemez); başka işin `metin.txt`'si; aynı işte `kanca/A/cekimler.json` eklenmesi "eklendi"; izinli `<iş>/taslak/kurgu.json` ihlal değil; `is` fırlatırsa VE ihlal varsa `KapiIhlali` kazanır; olmayan korunan yol hata vermez; 20 MB üstü dosya okunmaz (`dosyaOku` sayacı).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: bütünlük kapısı ve kilit`.

### Task 7: Dondurma: metin, çekimler, paket

**Files:** Create `arayuz/src/dondur.ts`, `arayuz/test/dondur.test.ts`

**Interfaces:**
- Consumes: `Kokler`, `IsKaydi`, `KapiIhlali`, `Reddedildi`, `MetinCiktisi`.
- Produces:
  - `metniDondur(k, is, metin, iddialar): string /* sha256 */` — `<iş>/onay/metin.txt` ve `<iş>/metin.txt` (tek satır sonu ile, baştaki/sondaki boşluk kırpılmış) ve `<iş>/metin.md` (metin + iddia → kanıt tablosu) yazılır.
  - `onayliMetniDogrula(k, is, sha): void` — `metin.txt` ya da `onay/metin.txt` sha ile uyuşmuyorsa: `onay/` kopyası sağlamsa `metin.txt` ondan geri yazılır; her iki durumda `KapiIhlali` fırlatılır.
  - `cekimleriKur(k, is, kayit: IsKaydi, taslak: unknown): string /* sha */` — `<iş>/cekimler.json`'ı **sıfırdan** kurar; taslaktan yalnız izin listesindekiler alınır:
    - `ayar`'dan: `konu` (string), `sayac`, `flas`, `altyazi.birlestir`, `kunye.y`, `muzik.ofset`, `muzik.db`, `muzik.konusmada_kis_db`, `ust_baslik.y` — başka her `ayar` anahtarı atılır (`stil`, `anlatim_zinciri`, `sfx`, `metin_dosyasi`, `ust_baslik.metin`, `kaynak_ses_db` dahil).
    - Sunucunun yazdıkları: `cikti: "cikti/<iş>.mp4"`, `sure` (= `ses/anlatim.wav` süresi, `ffprobe`), `anlatim: "ses/anlatim.wav"`, `kelimeler: "zaman/anlatim.json"`, `kaynak_ses_db: null`, `muzik.dosya: "ses/muzik.wav"`, `oyun: kayit.oyun` (varsayılan oyunsa `oyun` anahtarı YAZILMAZ), `altyazi` ve `kunye` boş olamaz (taslakta yoksa `{birlestir: []}` ve `{y: 392}`).
    - `kaynaklar`: `<iş>/kaynaklar.json`'dan aynen (taslaktaki yok sayılır).
    - `cekimler[]`: her çekimde yalnız `bas`, `son`, `kaynak`, `kt`, `hiz`, `kadraj`, `parlaklik`, `gama`, `bulanik`, `karart`, `altyazi`, `isaret`, `katman`; başka anahtar taşıyan çekim → `Reddedildi` (anahtarı adlandırır); `kaynak` `kaynaklar.json`'da yoksa `Reddedildi`; `katman`/`isaret` içinde `dosya` ya da mutlak/`..` yol içeren herhangi bir string → `Reddedildi`.
    - Taslak nesne değilse ya da `cekimler` boşsa `Reddedildi`.
  - `cekimleriDogrula(k, is, sha): void` — dosya sha ile uyuşmuyorsa `KapiIhlali`; `<iş>/kanca/` varsa `KapiIhlali`.
  - `paketiKur(k, is, taslak: unknown): void` — şema `{ basliklar: string[] /* tam 3, her biri ≤ 100 karakter */; aciklama: string; sabit_yorum: string; hashtag: string[]; notlar?: string[] }`; uymazsa `Reddedildi`; `<iş>/paket.json` yalnız bu alanlarla yazılır.

- [ ] **Step 1: Düşen testler:** `onayliMetniDogrula` değiştirilmiş `metin.txt`'yi geri yazar VE fırlatır; `onay/` da bozuksa geri yazmadan fırlatır; `metniDondur` sonrası `metin.md` onaylı metni içerir. `cekimleriKur`: taslaktaki `ayar.stil`, `anlatim_zinciri`, `sfx`, `metin_dosyasi`, `cikti: "/tmp/x.mp4"`, `oyun.takma_adlar: ["There"]`, `kaynaklar: {Z: …}`, `muzik.dosya: "kaynak/A.mp4"` çıktıda YOK ya da sunucu değeriyle değişmiş; bilinmeyen çekim anahtarı (`kaynak_ses_db`) `Reddedildi`; bilinmeyen kaynak harfi `Reddedildi`; `katman` içinde `"../../x.png"` `Reddedildi`; varsayılan oyunda `ayar.oyun` yok; `sure` anlatım süresine eşit; çıktı gerçek `montaj/kur.py … --kare 0.5` ile hatasız kare üretir (sentetik iki kaynak, `UV_OFFLINE=1`). `cekimleriDogrula`: bir bayt değişince fırlatır; `kanca/` varsa fırlatır. `paketiKur`: 2 başlık `Reddedildi`; fazladan anahtar yazılmaz.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: metin, çekim tablosu ve paket metni sunucuda dondurulur`.

### Task 8: Kaynak sayımı ve adaylar

**Files:** Create `arayuz/src/adaylar.ts`, `arayuz/test/adaylar.test.ts`

**Interfaces:**
- Consumes: `Motor.kimlik`, `Calistirici`, `KonuCiktisi`, tipler.
- Produces:
  - `type VideoKaynagi = (idler: string[]) => Promise<Record<string, Video>>`
  - `ytDlpKaynagi(c: Calistirici, env, taramaVideolari: Record<string, Video>): VideoKaynagi` — taramada kimlikli olarak bulunanları oradan verir; diğerleri için `yt-dlp -j --skip-download --no-warnings https://www.youtube.com/watch?v=<id>` (çıkış ≠ 0 → o kimlik sonuçta yok).
  - `adaylariKur(g: { oyun: Oyun; tur: string; cikti: KonuCiktisi; kaynak: VideoKaynagi; kimlik: (baslik: string) => Promise<string>; azamiSure: number; karaListe: Record<string,string[]> }): Promise<{ satirlar: TaramaSatiri[]; ekKaynak: Record<string,string[]>; reddedilen: { baslik; neden }[] }>` — kimlik `g.kimlik(baslik)` (= `Motor.kimlik(oyun.ad, baslik).aday`; iki konu aynı kimliğe düşerse ikincisi `-2`); `videolar` yalnız `kaynak`'ın döndürdükleri (dönmeyen = uydurma → atılır, neden kaydedilir); süresi `azamiSure` üstünde ya da bilinmeyen video atılır; başlığında kara liste sözcüğü (`\b` ile, küçük harf) geçen video konuya `kara_liste_isareti` ekler; `surprizbozan` → `"spoiler"`; hiç videosu kalmayan konu `reddedilen`'e düşer; `makine_puani` 0.
  - `kartlariKur(satirlar, dogrulama: DogrulamaKaydi[], cikti: KonuCiktisi): Konu[]` — `tiklanabilir` yalnız `dogrula`'nın değeridir; `neden_tiklanamaz`: `"tek kaynak"`, `"kara liste: <sözcükler>"`.

- [ ] **Step 1: Düşen testler:** uydurma kimlik atılır; 1628 sn'lik video atılır ("çok uzun"); başlıkta "nude" → konu tıklanamaz, neden kara liste; aynı kanal kimliğinden iki video → `video_kaynak` 1; iki farklı kimlik → 2 ve tıklanabilir; sürprizbozan tıklanamaz; aynı başlıklı iki konu → `-2`; `ytDlpKaynagi` taramadaki kimlik için süreç başlatmaz, olmayan için bir kez başlatır, hata dönerse kimlik sonuçta yok; bütünleşik: üretilen satırlar gerçek `bin/dogrula.py`'den (`MOTOR_KUYRUK=<tmp>`) çıkış 0 ile geçer ve `tiklanabilir` beklenen (bu testte `kimlik` gerçek `motor.sh kimlik`).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: kaynak sayımı ve konu kartları sunucuda`.

### Task 9: Tek sıra ve olay yayını

**Files:** Create `arayuz/src/sira.ts`, `arayuz/test/sira.test.ts`

**Interfaces — Produces:**
- `class Sira { ekle<T>(etiket: string, is: (sinyal: AbortSignal) => Promise<T>): Promise<T>; bekleyenler(): string[]; calisan(): string | null; iptal(etiket: string): boolean }` — aynı anda tek `is`; eklenme sırasıyla; `iptal` çalışanın sinyalini iptal eder ya da bekleyeni sıradan çıkarır (o zaman `ekle` `Cakisma("iptal edildi")` ile reddeder); bir `is` fırlatsa da sıra sürer.
- `class Rezervasyon { al(anahtar: string): boolean; birak(anahtar: string): void }` — **eşzamanlı** çift tıklamayı kesen bellek içi kilit: `al` zaten alınmışsa false (çağıran `Cakisma` fırlatır).
- `class OlayYayini { yayinla(kanal: string, olay: Olay): void; abone(kanal: string, f: (o: Olay) => void): () => void }` — `durum.olayEkle`'yi saran ince yardımcı `kaydetVeYayinla(k, yayin, ad, olay)` günlüğe yazar ve yayınlar.

- [ ] **Step 1: Düşen testler:** iki iş art arda çalışır, üst üste binmez (zaman damgalarıyla); ilki fırlatsa ikinci çalışır; `iptal` çalışanı 1 sn içinde bitirir, bekleyeni hiç başlatmaz; `Rezervasyon` `Promise.all` ile iki eşzamanlı `al`'da tam biri true; abone iptalinden sonra olay gelmez.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: tek sıra, rezervasyon, olay yayını`.

### Task 10: Keşif akışı (aşama 1–2)

**Files:** Create `arayuz/src/kesif-akisi.ts`, `arayuz/test/kesif-akisi.test.ts`

**Interfaces:**
- Consumes: `Ajan`, `Motor`, `Butunluk`, `Sira`, `Rezervasyon`, `adaylariKur`, `kartlariKur`, `ytDlpKaynagi`, durum deposu.
- Produces: `class KesifAkisi { constructor(b: { k; motor; ajan; butunluk; sira; rezervasyon; yayin; kaynakUret: (taramaVideolari) => VideoKaynagi; ayar: { turler; kara_liste } }); baslat(girdi: string): Kesif /* hemen döner, durum calisiyor */; oyunSec(kimlik, ad): Kesif; turSec(kimlik, anahtar): Kesif }` — üçü de işi `sira.ekle` ile sıraya koyar ve güncel kaydı hemen döndürür; ilerleme keşif olay günlüğüne düşer.
  - `baslat`: ajan `tur` (girdi: `{ ad, katalog }`), `butunluk.korumali([], …)` içinde. `oyun` null → `oyun_bekliyor` + `belirsiz`. Değilse: katalog dışı/üretilemeyen anahtarlar atılır; katalogdaki üretilemeyen türler `kilitli: true` eklenir; üretilebilir tür yoksa `hata`; yoksa `tur_bekliyor`.
  - `oyunSec`: durum `oyun_bekliyor` değilse `Cakisma`; seçilen adla `tur` aşaması yeniden çalışır (aynı `oturum`).
  - `turSec`: durum `tur_bekliyor` değilse ya da `rezervasyon.al("kesif:"+kimlik)` false ise `Cakisma`; kilitli/bilinmeyen anahtar `Reddedildi`. Sırada: `motor.tara` → ajan `konu` (girdi: `{ oyun, tur, tarama: TaramaSatiri[] }`, `korumali([])` içinde) → `adaylariKur` → satırlar `<kuyruk_dizini>/tarama-<zaman>-arayuz.jsonl`'a yazılır → `motor.dogrula` → `kartlariKur` → `konu_bekliyor` (hiç tıklanabilir olmasa da; kartlar nedenleriyle görünür, `reddedilen` kayda yazılır).
  - Her hata keşfi `hata` yapar (ileti aşamayı adlandırır); `KapiIhlali`'nde `dogrula` çağrılmaz.

- [ ] **Step 1: Düşen testler** (sahte ajan, sahte `Calistirici`, sahte kaynak; kökler geçici): katalog dışı `"glitch"` karta girmez; `ipucu` kilitli görünür; belirsiz ad → `oyun_bekliyor`, `oyunSec` sonrası `tur_bekliyor` (iki adımlı senaryo); `Promise.all` ile iki `turSec` → biri `Cakisma`, `tara` argv'si bir kez; kilitli tür `Reddedildi`; ajan `konu`'da `kuyruk/` altına yazarsa keşif `hata` ve `dogrula` çağrılmaz; şema dışı çıktı → `hata`; hiçbir yolda `onayla` argv'si yok; tarama dışı video kimlikli konu karta girer (kaynak sahtesi döndürdüğü için).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: keşif akışı`.

### Task 11: İş akışı A — konu seçimi, hazırlık, metin onayı

**Files:** Create `arayuz/src/is-akisi.ts`, `arayuz/test/is-akisi-hazirlik.test.ts`

**Interfaces:**
- Consumes: Görev 3–10'un ürettikleri.
- Produces: `class IsAkisi { constructor(b: { k; motor; ajan; butunluk; sira; rezervasyon; yayin; diskBosGb: () => number; saat: () => Date }); konuSec(kesifKimligi, aday): Promise<IsKaydi>; metniDuzelt(is, not): IsKaydi; metniOnayla(is, metin, uyarilariKabul: boolean): Promise<IsKaydi>; durdur(is): IsKaydi; surdur(is): IsKaydi }` (üretim adımları Görev 12'de aynı sınıfa eklenir).
  - `konuSec` (sırayla, hepsi eşzamanlı çağrıya dayanıklı): kart yok → `Bulunamadi`; `tiklanabilir` değil → `Reddedildi`; `rezervasyon.al("aday:"+aday)` false ya da bu aday için iş var → `Cakisma`; `diskBosGb() < 2` → `DiskDolu` (hiçbir şey yazılmadan); iş adı `(await motor.kimlik(oyun.kisa_ad, baslik))`'ten türetilen `<kisa_ad slug>-<konu slug>` 64 karaktere kırpılır, varsa `-2`; `isYaz` (`asama: hazirlik`, `durum: sirada`, tüm adımlar `bekliyor`); sonra `sira.ekle` ile hazırlık koşusu; kayıt hemen döner.
  - Hazırlık koşusu: (1) `onay`: `dogrulama.json`'da aday zaten `onaylandi` değilse `motor.onayla(aday)` — **`onayla`'nın çağrıldığı tek yer**; (2) `topla` → `is.json`'daki `oyun/tur/aday` kayıtla aynı değilse geri yazılır; `kaynaklar.json`'da < 2 kaynak → `durum: goruntu_yetersiz`, `kaynaklariSil`, bitti; (3) `metin`: ajan (`korumali([])`), çıktı `taslak/metin.json`'a; `goruntu_yetersiz` doluysa aynı son; değilse `asama: metin_onayi`, `durum: bekliyor`.
  - `metniDuzelt`: `asama` `metin_onayi` değilse `Cakisma`; sırada ajan `metin_duzelt` (girdi: `{ taslak, not }`) → `taslak/metin.json` güncellenir, `metin_uyarilari` temizlenir.
  - `metniOnayla`: `asama` `metin_onayi` değil ya da `rezervasyon.al("onay:"+is)` false → `Cakisma` (rezervasyon iş `uretim`'e geçince ya da uyarıyla dönünce bırakılır). Metin son taslaktan farklıysa ajan `metin_denetle`; `dayanaksiz` boş değil ve `uyarilariKabul` false → dondurulmaz, `metin_uyarilari` yazılır, kayıt aynı aşamada döner. Aksi halde `metniDondur` → `onayli_metin_sha`, `geri_donus_nedeni: null`, `asama: uretim`, `durum: sirada` → üretim koşusu sıraya (`Görev 12`; bu görevde üretim koşusu enjekte edilen boş bir işlevdir).
  - `KapiIhlali` → `durum: hata`, ileti ihlal yollarını listeler; `durdur` → `sira.iptal`, `durum: durduruldu`, süren adım `bekliyor`; `surdur` → `yarida`/`durduruldu`/`hata` iş ilk `bitti` olmayan adımdan sıraya girer.

- [ ] **Step 1: Düşen testler:** `Promise.all` ile iki `konuSec` → biri `Cakisma`, `onayla` argv'si tam bir kez; tıklanamayan konu `Reddedildi`, `onayla` 0; disk 1 GB → `DiskDolu`, iş dizini yok, `onayla` 0; tek kaynak indiyse `goruntu_yetersiz`, ajan `metin` çağrısı 0; ajan `goruntu_yetersiz` döndürürse aynı, `seslendir` 0; normal yolda `metin_onayi`'nda durur, `seslendir` 0; `Promise.all` ile iki `metniOnayla` → biri `Cakisma`, üretim işlevi bir kez; elle değiştirilmiş metin + dayanaksız cümle → dondurulmaz, `metin_uyarilari` dolu, `uyarilariKabul: true` ile dondurulur; taslakla aynı metinde `metin_denetle` çağrılmaz; ajan `metin` aşamasında `is.json`'a yazarsa `hata` (kapı ihlali); `surdur` `onay` ve `topla` `bitti` iken onları yeniden çağırmaz.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: iş akışı — konu seçimi, hazırlık, metin onayı`.

### Task 12: İş akışı B — üretim

**Files:** Modify `arayuz/src/is-akisi.ts`; Create `arayuz/test/is-akisi-uretim.test.ts`

**Interfaces — Produces (üretim koşusu, `IsAkisi` içinde):**
1. `seslendir` → `sik` → `zaman` → `muzik`: her birinden önce `onayliMetniDogrula`.
2. `kurgu`: ajan (`korumali([<iş>/taslak])`), sonra `taslak/kurgu.json` → `cekimleriKur` (→ `cekimler_sha`), `taslak/paket.json` → `paketiKur`; `kare_uyarilari` kayda. `Reddedildi` (taslak izin listesine uymadı) bir kontrol turu sayılır: ileti ajana `kurgu_duzelt` girdisi olarak verilir.
3. `kur`: önce `onayliMetniDogrula` + `cekimleriDogrula`; sonra `kontrol`: yine ikisi.
4. `kontrol` geçmediyse: `kontrol_turu < 3` → ajan `kurgu_duzelt` (girdi: rapor). `metin_degismeli` doluysa iş **metin onayına geri döner**: `asama: metin_onayi`, `durum: bekliyor`, `geri_donus_nedeni`, `onayli_metin_sha: null`, `cekimler_sha: null`, `sifirla([seslendir, sik, zaman, muzik, kurgu, kur, kontrol])`. Değilse `sifirla([kurgu, kur, kontrol])`, taslaktan yeniden `cekimleriKur`/`paketiKur`, 3'e dön. Tur dolduysa `durum: hata`, ileti "kontrol geçmedi", paket YOK.
5. `paket` (yalnız `kontrol` `bitti`; önce `onayliMetniDogrula` + `cekimleriDogrula`) → `paket` alanı → `islenen`'e satır eklenir: `{ video_idler, anahtar /* aday kimliğinin sözcükleri */, oyun: ad, aday, durum: "inceleme" }` → `temizlik` (`kaynaklariSil`) → `asama: bitti`, `durum: bitti`.
- `Kilitli` (sunucu kilidi) → iş `hata`, ileti: "korunan dosyalar değişti; düzeltip sunucuyu yeniden başlat".

- [ ] **Step 1: Düşen testler** (sahte ajan + argv kaydeden sahte `Calistirici`; kökler geçici):
  - `test_kurgu_ajani_metni_degistirirse`: sahte kurgu adımı `metin.txt`'ye yazar → `hata`, `kur`/`kontrol`/`paket` 0.
  - `…_kontrol_py_degistirirse` (geçici depo kopyasında): `hata` ve `butunluk.kilitli`; ardından `surdur` → iş yine `hata`, motor çağrısı 0.
  - `test_taslaktaki_tehlikeli_alanlar_rendera_girmez`: taslakta `stil`, `oyun.takma_adlar: ["There"]`, `cikti: "/tmp/x.mp4"` → `kur` çağrılmadan önceki `cekimler.json`'da yoklar.
  - `test_kurdan_once_cekimler_degisirse`: `kurgu` ile `kur` arasında dosya değişirse (sahte `kur` öncesi kanca) `hata`.
  - `test_kontrol_uc_tur`: hep düşerse `kurgu_duzelt` tam 2 kez, 3 kontrol, `hata`, `paket` 0.
  - `test_kontrol_ikinci_turda_gecer`: `paket` 1, `islenen`'de bir satır, `temizlik`, `asama: bitti`.
  - `test_kontrol_metin_degismeli`: `asama: metin_onayi`, sha'lar null, `seslendir` adımı `bekliyor`; yeni onaya kadar `seslendir` argv sayısı artmaz.
  - `test_reddedilen_taslak_tur_sayilir`: bilinmeyen çekim anahtarı → `kurgu_duzelt` çağrılır, girdisinde anahtarın adı var.
  - `test_surdur_sesi_yeniden_uretmez`: `seslendir: bitti` + `yarida` → `seslendir` 0, `sik`'ten devam.
  - `test_durdur`: 30 sn'lik sahte adım 1 sn içinde biter; `durduruldu`.
  - `test_kontrol_cokerse`: `Motor.kontrol` `MotorHatasi` fırlatırsa (eski raporlu çıkış 1) iş `hata`, `kurgu_duzelt` çağrılmaz, `paket` 0.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS. **Step 5: Commit** `feat: iş akışı — üretim`.

### Task 13: HTTP API ve güvenlik

**Files:** Create `arayuz/src/sunucu.ts`, `arayuz/src/oturum.ts`, `arayuz/src/ana.ts`, `arayuz/test/sunucu.test.ts`

**Interfaces — Produces:**
- `oturum.ts`: `class Oturum { constructor(rastgele?: () => string); tekKullanimlik: string /* süreç başında bir kez */; degistir(b: string): string | null /* doğruysa çerez değeri üretir ve tekKullanimlik'i geçersiz kılar; ikinci kez null */; gecerli(cerez: string | undefined): boolean /* sabit zamanlı */ }`.
- `sunucuyuKur(b: { k; kesif: KesifAkisi; is: IsAkisi; sira: Sira; yayin: OlayYayini; oturum: Oturum; port: number; diskBosGb: () => number; ajanTuru: "sahte" | "gercek"; turler }): Hono` — hata sınıfı → durum kodu eşlemesi `hatalar.ts`'teki gibi; gövde `{ hata: string }`.
  - `GET /?b=<tek kullanımlık>` → doğruysa `Set-Cookie: arayuz_oturum=<değer>; HttpOnly; SameSite=Strict; Path=/` ve `/`'e 302; `GET /` → yer tutucu sayfa (Plan 2c değiştirir).
  - Her istek: `Host` `127.0.0.1:<port>` ya da `localhost:<port>` değilse 403. `/api/*` altındaki **her** istek (GET dahil) geçerli çerez ister, yoksa 403; `POST`'ta `Origin` varsa aynı kökenden olmalı.
  - `GET /api/durum` → `{ kesifler, isler, sira: { calisan, bekleyenler }, disk_bos_gb, ajan, kilitli }`; `GET /api/turler`.
  - `POST /api/kesif` `{ oyun_adi }` → 202; `GET /api/kesif/:kimlik`; `GET /api/kesif/:kimlik/olaylar` (SSE); `POST /api/kesif/:kimlik/oyun` `{ ad }`; `POST …/tur` `{ anahtar }`; `POST …/konu` `{ aday }` → 202 `IsKaydi`.
  - `GET /api/is/:ad` → `{ kayit, taslak: MetinCiktisi | null, onayli_metin: string | null }`; `GET /api/is/:ad/olaylar` (SSE; `Last-Event-ID` ya da `?sonra=N`; önce günlük, sonra canlı; `id:` = `sira`).
  - `POST /api/is/:ad/metin-duzelt` `{ not }`; `POST …/metin-onayla` `{ metin, uyarilari_kabul?: boolean }` (uyarı varsa 200 + kayıt, aşama değişmez); `POST …/durdur`; `POST …/surdur`.
- `ana.ts`: kökleri çözer; `yaridaKalanlariIsaretle`; `ARAYUZ_AJAN` `sahte` değilse "gerçek ajan Plan 2b'de" diyerek çıkış 1; `ARAYUZ_SENARYO` mutlak yol değilse süreç çalışma dizinine göre değil, `INIT_CWD` (npm'in çağrıldığı dizin) temel alınarak çözülür; `127.0.0.1:<ARAYUZ_PORT || 4317>` dinler; terminale **yalnız** `http://127.0.0.1:<port>/?b=<tek kullanımlık>` adresini yazar (çerez değerini değil).

- [ ] **Step 1: Düşen testler** (`app.request`, soket yok): çerezsiz `GET /api/durum` 403; çerezsiz `POST` 403; yanlış `Host` 403; yabancı `Origin` 403; `/?b=` doğru → çerez + 302, aynı belirteçle ikinci kez → 403 ve çerez yok; çerezle 202; `../x` 400; olmayan iş 404; eşzamanlı çift `metin-onayla` → biri 409; tıklanamayan konu 422; disk < 2 GB 507; kilitli sunucuda `konu` 423; SSE `?sonra=3` 4. olaydan başlar ve canlı olayı iletir; hiçbir yanıt gövdesi/başlığı (Set-Cookie hariç) ve hiçbir olay çerez değerini ya da tek kullanımlık belirteci içermez; `ana.ts` başlangıcında `calisiyor` iş `yarida` olur (işlev olarak sınanır).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS + `denetle`. **Step 5: Commit** `feat: HTTP API, oturum çerezi, canlı olaylar`.

### Task 14: Uçtan uca (sahte ajan, gerçek render)

**Files:** Create `arayuz/test/uctan-uca.test.ts`, `arayuz/test/yardimci/sentetik.ts`, `arayuz/README.md`, `docs/superpowers/plans/plan-2a-sonuc.md`; Modify `docs/REFERANS.md`, `README.md`, `README.tr.md`

- [ ] **Step 1: Test — tam akış.** `MOTOR_DEPO` gerçek depo (yalnız okunur); diğer kökler geçici dizinde. `Calistirici` karma: `kimlik`, `dogrula`, `onayla`, `muzik-gecici`, `kur`, `kontrol`, `paket` **gerçek** `motor.sh` (`UV_OFFLINE=1`); `tara` sahte (hazır tarama dosyası yazar ve `-> yol` basar); `topla` sahte (iki sentetik 6 sn kaynak, `kaynaklar.json`, `is.json`'a `aday/oyun/tur`); `seslendir` sahte (ffmpeg ile `ses/anlatim/ham.mp3` + `ham.json`); `sik`/`zaman` sahte (`ses/anlatim.wav`, `zaman/anlatim.json`). `VideoKaynagi` sahte (ağ yok). Sahte ajan `test/kayitlar`. HTTP üzerinden: `/?b=` → çerez → `POST /api/kesif` → olaylar `tur_bekliyor` → `tur` → `konu_bekliyor` → `konu` → olaylar `metin_onayi` → `metin-onayla` → `asama: bitti`. Doğrula: paket dizininde `.mp4`; `paket-bilgi.json` (`oyun.ad == "Red Dead Redemption 2"`, `tur == "gizem"`, `muzik_gecici == true`); `KONTROL.md`'de kanca satırı `EVET`; `<iş>/kaynak/` yok; `islenen` bir satır; gerçek `isler/`, `kuyruk/`, `inceleme/`, `kesif/` ve `islenen.jsonl` öncesi/sonrası aynı (`ls -R` + `shasum`).
- [ ] **Step 2: Test — ihlal.** `MOTOR_DEPO` motorun geçici kopyası (`motor.sh`, `bin/`, `montaj/`, `ayar.json`, `istemler/`, `izin/`; `isler/` kopyalanmaz). Sahte kurgu adımı o kopyadaki `bin/kontrol.py`'ye yazar → iş `hata`, `/api/durum.kilitli == true`, paket yok, sonraki `konu` isteği 423.
- [ ] **Step 3: Elle duman testi** → `plan-2a-sonuc.md`'ye yaz: tüm `MOTOR_*` geçici dizinlerde ve `ARAYUZ_AJAN=sahte ARAYUZ_SENARYO=$PWD/arayuz/test/kayitlar` ile `./motor.sh arayuz` başlar ve tek kullanımlık adresi yazar; `curl http://127.0.0.1:4317/api/durum` 403; adresi `curl -c` ile açıp çerezle `/api/durum` 200; ikinci kez aynı adres 403; makinenin LAN adresinden bağlantı reddedilir.
- [ ] **Step 4:** Tümü: `npm --prefix arayuz test`, `npm --prefix arayuz run denetle`, `uv run --with pytest --with pillow --with numpy pytest tests/ -q`, `./motor.sh kontrol bigfoot; echo $?` → 0; `git status` yalnız beklenenleri gösterir.
- [ ] **Step 5: Commit** `feat: uçtan uca akış sahte ajanla; arayuz komutu belgelendi`.
