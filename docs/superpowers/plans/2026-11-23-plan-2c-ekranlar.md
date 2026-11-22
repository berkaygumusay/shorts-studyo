# Plan 2c — Ekranlar (sahte ajanla tıklanarak uçtan uca): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `./motor.sh arayuz` açılınca tarayıcıda koyu "stüdyo" görünümlü tek sayfalık bir uygulama; kullanıcı oyun adından paket videosuna kadar akışı sohbet yazmadan, tıklayarak yürütür (bu planda sahte ajanla).

**Architecture:** Önce Plan 2a sunucusuna küçük, salt okuma ağırlıklı ekler (medya, keşif iptali, iş ekleri, motor satırları, kilit nedeni, CSP, statik istemci). Sonra `arayuz/istemci/` altında React 19 + Vite + TypeScript istemcisi: derlenmiş çıktı `arayuz/istemci/dist/` (git dışı), Hono bunu sunar; derleme yalnız sunucu açılmadan önce yapılır (bütünlük kapısı `arayuz/`'u korur). İstemci sunucu türlerini yalnız `import type` ile alır; durum `useState`/`useReducer`, yönlendirme `location.hash`, stil düz CSS.

**Tech Stack:** Node 22, TypeScript 7 (`tsc`), Hono 4, zod 4, vitest 5 (iki proje: `sunucu` node, `istemci` jsdom), React 19, Vite 8, `@vitejs/plugin-react`, Testing Library, jsdom.

**Spec:** `docs/superpowers/specs/2026-11-22-plan-2c-ekranlar-design.md` (bağlayıcı). Üst belge: `docs/superpowers/specs/2026-11-22-shorts-studyo-arayuz-design.md` ("Ekranlar", "Kısıtlar"). Önceki kararlar: `docs/superpowers/plans/plan-2a-kararlar.md`. Taslaklar (görünüm ve metin): `.superpowers/brainstorm/28732-1795376720/content/stil-metin-onayi.html`, `ekranlar.html` (yerel, git dışı).

**Plan kararları (spec boşlukları; insan aksini söyleyebilir):**
- Kilit iletisi spec'in tablo biçimi: "`isler/.arayuz.kilitli` dosyasını incele, sil, sonra aç" (spec'te ikinci bir biçim de var).
- `motor.sh`'ta bugün kilit iletisi yok; `motor.sh arayuz` derlemeden önce işaret dosyasını denetler (Görev 5).
- Denetleyici kararı: `bilinmiyor` iddia varsa "Onayla ve üret" istemcide ayrıca onay ister (sunucu yalnız düzenlenmiş metinde uyarı üretir; Görev 11).
- `metin_onayi` + `sirada`/`calisiyor` (yeniden yazım/denetim sürüyor) → Üretim ekranı (3 adım); kullanıcının düzenlemesi taslak deposunda korunur.
- Konu POST'u iş adı döndürmez; istemci işi `/api/durum`'da `kesif` + `aday` ile bulur (sunucu değişmez).
- `yayin` `isler/<ad>/paket.json`'dan okunur (paket dizininde yalnız `paket-bilgi.json` var).
- Dinlenen (süren/sıradaki olmayan) keşifte iptal → 409.
- "Önce derle" reddi `main()`'de; `uygulamaKur` denetlemez (dist git dışı, mevcut testler taze klonda geçer).
- Kenar listesinde tüm keşifler ve işler gösterilir (hangi keşfin listeden düşeceği spec'te yok).
- Motor satır sınırlayıcısı zamanlayıcısızdır: bir patlamanın son "… N satır atlandı" satırı o işin sonraki satırıyla yazılır (geç yazım başka ajan koşusunun kapısında ihlal olurdu).
- Duman testi gerçek `./motor.sh arayuz`'u değil, sahte çalıştırıcılı (`karmaCalistirici`) bir tsx başlatıcıyı kullanır; ağ/ücretli adım yok, `onayla` yalnız geçici kökte.

**Bu planda bilerek olmayanlar:** galeri, karşılaştırma, todolar, müzik değiştirme (Plan 3); gerçek ajan ve kum havuzu (2b); açık tema; telefon düzeni; film/dizi (kilitli sekme); ayrı keşif kilidi (üretim sürerken keşif sıraya girer).

## Global Constraints

- Yükleme yok, mesaj gönderme yok, zamanlayıcı yok, push yok; dal `arayuz`. `./motor.sh onayla` yalnız geçici köklerde (testler, Görev 13) çalışır. Commit'e `kuyruk/ONAY.md`, `isler/`, `inceleme/`, `kesif/`, `.superpowers/` girmez.
- Testler gerçek `isler/`, `kuyruk/`, `inceleme/`, `kesif/`, `islenen.jsonl`'a dokunmaz; ağ ve ücretli çağrı yok (2a kuralı aynen; `ARAYUZ_TEST=1` kök koruması geçerli).
- 2a testleri (467 TS, 127 Python) ve `./motor.sh kontrol bigfoot` (çıkış 0) her görevden sonra geçer. `bin/kontrol.py` değişmez.
- Her POST: `X-Arayuz: 1` başlığı, `Content-Type: application/json`, `credentials: "same-origin"`.
- CSP (her yanıt, genel ara katman): `default-src 'self'; img-src 'self' https://i.ytimg.com; media-src 'self'; frame-ancestors 'none'`. İstemci satır içi `<script>`/`<style>` kullanmaz; stil `.css` dosyasında.
- Kenar listesi `GET /api/durum` ile 3 sn'de bir yenilenir. Aynı anda en çok 2 SSE akışı açık (sunucu sınırı 20).
- Motor satırı olayı: `tur: "motor"`, satır ≤ 500 karakter, iş başına saniyede en çok 20 satır; fazlası `… N satır atlandı`.
- `GET /api/is/:ad` ekleri (`kontrol_raporu`, `ekran_yazilari`, `yayin`) salt okuma, her alan ≤ 64 KB.
- Disk eşiği 2 GB (`disk_bos_gb < 2` → uyarı; "Ara" ve "Bu konuyla devam" kapalı).
- Renkler: zemin `#12151b`, kenar `#0b0d11`, kutu `#1a1e26`, vurgu `#e9b53c`, kanıt yeşili `#5fd69a`, bilinmiyor sarısı `#f2b84b`, hata `#f27b7b`. Tek koyu tema; hedef genişlik ≥ 1100 px (daha darda sol liste daralır).
- Adım adları: onay "Konu onayı", topla "İndirme ve döküm", metin "Metin", seslendir "Seslendirme", sik "Sessizlik kırpma", zaman "Zamanlama", muzik "Geçici müzik", kurgu "Kurgu", kur "Render", kontrol "Kontrol", paket "Paket", temizlik "Temizlik".
- Kilit iletisi (HTTP 423 ve `Kilitli` hataları, tek sabit): `sunucu kilitli: korunan dosyalar değişti; isler/.arayuz.kilitli dosyasını incele, sil, sonra aç`. Hiçbir ileti "yeniden başlat" demez.
- Ajanın yazdığı hiçbir metin HTML olarak işlenmez: yalnız metin düğümü; `dangerouslySetInnerHTML`, `innerHTML` yok (bir test kaynakta bunu arar, Görev 7).
- Ajan kaynaklı bağlantı yalnız `https:` ise `<a target="_blank" rel="noopener noreferrer">` olur; küçük resim yalnız `^[A-Za-z0-9_-]{11}$` kimlikten `https://i.ytimg.com/vi/<id>/mqdefault.jpg`.
- Her sunucu hata yanıtı ekranda görünür ileti olur (sunucunun `hata` metni); hiçbir 4xx/5xx "başarılı" gösterilmez.
- Tarih/saat yerel saat diliminde, `tr-TR` biçiminde. Arayüz dili Türkçe; kod adları deponun Türkçe adlandırmasını izler.
- Yeni npm paketleri `arayuz/package.json`'a **tam sürümle** (`npm install --save-exact`); `--force`/`--legacy-peer-deps` yok. Tek `node_modules` (`arayuz/`).
- Sunucu çalışırken derleme, Vite geliştirme sunucusu ya da depo içinde dosya düzenleme yok (bütünlük kapısı kalıcı kilitler).

## Review Focus

1. Metin onayı → sunucu `sirada`/`calisiyor` → uyarılarla `bekliyor`'a dönüş: ekran bu arada Üretim görünümüne geçip geri gelir; kullanıcının düzenlediği metin kaybolmamalı ve uyarılar o metnin üstünde gösterilmeli. *(Görev 11: `duzenleme_yeniden_yuklemede_korunur`)*
2. Ajanın yazdığı bağlantı/kimlik (`videolar[].url`, `ek_kaynaklar`, video `id`) `javascript:` ya da bozuk değer taşırsa → bağlantı değil düz metin; küçük resim yok. *(Görev 10: `guvenilmez_baglanti_duz_metin`)*
3. SSE koparsa (sunucu kapandı, 429) → üstel geri çekilme, `?sonra=<son sira>` ile kaldığı yerden; olaylar yinelenmez; "sunucuya ulaşılamıyor" görünür, bağlantı gelince kalkar. *(Görev 8: `yeniden_baglanir_sonra_ile`)*
4. Hızlı çift tıklama "Bu konuyla devam" / "Onayla ve üret" / "Sürdür" → yalnız bir POST; istek sürerken düğme kapalı. *(Görev 10, 11, 12: `cift_tik_tek_istek`)*
5. Medya yolunda iş kökü ya da paket dizini sembolik bağ / `kayit.paket` inceleme dışını gösterirse → reddedilir, dosya sunulmaz. *(Görev 1: `paket_inceleme_disinda_reddedilir`, `ara_dizin_bag_reddedilir`)*

---

### Task 1: Medya uç noktası

**Files:**
- Create: `arayuz/src/medya.ts`
- Modify: `arayuz/src/sunucu.ts` (yeni yol)
- Test: `arayuz/test/sunucu.test.ts` (yeni `describe("medya")`; dosyadaki `beforeEach` geçici kökü, `sunucu()`, `ist()` ve `is.oku` taklidi yeniden kullanılır — yardımcılar dışa aktarılmadığı için ayrı dosya açılmaz)

**Interfaces:**
- Consumes: `Kokler`, `isYolu`, `gercekYol`, `icinde`, `adGecerli` (`arayuz/src/yollar.ts`); `IsKaydi` (`arayuz/src/tipler.ts`; `paket: string | null`, `durum`); `IsArayuzu.oku` (`arayuz/src/sunucu.ts:14`); `Bulunamadi`, `Reddedildi` (`arayuz/src/hatalar.ts`).
- Produces:
  - `type MedyaAnahtari = "video" | "paylas" | "kareler" | "kanca"`
  - `medyaYolu(k: Kokler, ad: string, kayit: IsKaydi, anahtar: string): { yol: string; tur: "video/mp4" | "image/jpeg" }` — eşleme: `video` → `<paket>/<ad>.mp4`, `paylas` → `<paket>/<ad>-paylas.mp4`, `kareler` → `<kok>/kontrol/kareler.jpg`, `kanca` → `<kok>/kontrol/kanca-3sn.jpg`. `video`/`paylas` yalnız `kayit.durum === "bitti" && kayit.paket !== null`; `<kok>` = bu durumda `kayit.paket`, aksi halde `isYolu(k, ad)`. Bilinmeyen anahtar ya da uygun olmayan durum → `Bulunamadi("medya bulunamadı")`. Paket kökünün gerçek yolu `gercekYol(k.inceleme)` içinde ve ona eşit değil olmalı; iş kökünün gerçek yolu `path.join(gercekYol(k.isler), ad)` olmalı; dosyanın üst dizininin gerçek yolu `path.join(<kökün gerçek yolu>, "kontrol")` (ya da kökün kendisi) olmalı — değilse `Reddedildi("medya reddedildi")`.
  - `medyaYaniti(yol: string, tur: string, range: string | undefined): Response` — `fs.openSync(yol, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)`, `fstatSync`: düz dosya ve `nlink === 1` değilse `Reddedildi`; `ENOENT` → `Bulunamadi`. Gövde `Readable.toWeb(fs.createReadStream("", { fd, start, end }))`. Her yanıtta `Accept-Ranges: bytes`. Range: yalnız tek aralık `bytes=a-b`, `bytes=a-`, `bytes=-n` → 206 + `Content-Range: bytes a-b/boyut` + `Content-Length`; `a >= boyut` → 416 + `Content-Range: bytes */boyut`; sözdizimi bozuk ya da çok aralık → 200 tüm dosya.
  - Yol: `GET /api/is/:ad/medya/:ad_anahtari` (çerez ve HEAD→405 mevcut `/api/*` ara katmanından). `Reddedildi` mevcut eşlemeyle 422 döner.

- [ ] **Step 1: Düşen testler** (`is.oku` taklidi her testte istenen `IsKaydi`'yi döner; dosyalar `k.isler`/`k.inceleme` altında):
  - `anahtar_dosya_eslemesi`: bitti iş + `<inceleme>/2026-01-01-x/x.mp4` → `video` 200, `content-type: video/mp4`, gövde baytları dosyayla aynı; `paylas`, `kareler`, `kanca` aynı biçimde.
  - `serbest_yol_yok`: anahtar `../is.json`, `KONTROL.md`, `video.mp4` → 404; iş adı `..%2Fx` → 400.
  - `paketten_once_kareler_is_dizininden`: `durum: "hata"`, `paket: null` → `kareler` `isler/<ad>/kontrol/kareler.jpg`'den 200; `video` 404.
  - `sembolik_bag_reddedilir` (son bileşen bağ) → 422, gövde dosya içeriğini taşımaz; `sert_bag_reddedilir` (`fs.linkSync`, nlink 2) → 422.
  - `ara_dizin_bag_reddedilir`: `isler/<ad>/kontrol` başka dizine bağ → 422.
  - `paket_inceleme_disinda_reddedilir`: `kayit.paket` = `/tmp/...` ya da `k.inceleme`'nin kendisi → 422.
  - `range`: `bytes=0-9` → 206, 10 bayt, `content-range: bytes 0-9/<boyut>`; `bytes=-5` son 5 bayt; `bytes=<boyut>-` → 416 + `bytes */<boyut>`; `bytes=0-1,4-5` → 200 tümü; her yanıtta `accept-ranges: bytes`.
  - `cerezsiz_403_head_405`.
- [ ] **Step 2:** `npm --prefix arayuz test -- sunucu` → yeni testler FAIL.
- [ ] **Step 3:** `medya.ts`'i ve yolu yukarıdaki imzalarla yaz.
- [ ] **Step 4:** `npm --prefix arayuz test` ve `npm --prefix arayuz run denetle` → PASS.
- [ ] **Step 5: Commit** `feat(arayuz): iş medyası uç noktası (anahtar eşlemesi, bağ reddi, Range)`.

### Task 2: Keşif iptali

**Files:**
- Modify: `arayuz/src/sunucu.ts`
- Test: `arayuz/test/sunucu.test.ts` (yeni `describe("keşif iptali")`)

**Interfaces:**
- Consumes: `Sira.iptal(etiket): boolean` (`arayuz/src/sira.ts:43`; çalışanı abort eder, bekleyenleri `Cakisma("iptal edildi")` ile düşürür); keşif sıra etiketi `"kesif:" + kimlik` (`arayuz/src/kesif-akisi.ts:279`); sonuç kaydı `durum: "hata"`, `hata` metni "iptal edildi" içerir (`kesif-akisi.ts:279-302`, `:316`).
- Produces: `POST /api/kesif/:kimlik/iptal` → kimlik geçersiz 400; kayıt yok 404; `b.sira.iptal("kesif:" + kimlik)` false → 409 `{ hata: "iptal edilecek süren ya da sıradaki keşif yok" }`; true → 200 + `b.kesif.oku(kimlik)` (henüz güncellenmemiş olabilir; istemci yeniden okur). Gövde beklenmez.

- [ ] **Step 1: Düşen testler:** `sirada_kesif_iptal_200`: `sira.ekle("kesif:k-abcdefghij", ...)` sonsuz bekleyen iş + ikinci giriş → iptal 200, ikinci girişin sözü "iptal edildi" ile reddedilir, `sira.bekleyenler()` boş; `calisan_kesif_abort`: çalışan işin sinyali `aborted`; `dinlenen_kesif_409`; `olmayan_404_gecersiz_400`; `xarayuz_yok_403`; `kilitliyken_423`.
- [ ] **Step 2:** FAIL. **Step 3:** yolu ekle. **Step 4:** tüm testler PASS.
- [ ] **Step 5: Commit** `feat(arayuz): keşif iptal uç noktası`.

### Task 3: `GET /api/is/:ad` ekleri

**Files:**
- Create: `arayuz/src/is-ekleri.ts`
- Modify: `arayuz/src/sunucu.ts:264-276`, `arayuz/src/tipler.ts` (yalnız iki tür)
- Test: `arayuz/test/is-ekleri.test.ts`, `arayuz/test/sunucu.test.ts` (`GET /api/is/:ad` testine yeni alanlar)

**Interfaces:**
- Consumes: `duzDosyaOku(yol): DuzOkuma` (`arayuz/src/duz-dosya.ts:11`; bağ/sert bağ/FIFO → `baska`); `isYolu`; `IsKaydi.adimlar.kontrol`, `IsKaydi.cekimler_sha` (`tipler.ts:76-104`); çekim tablosu biçimi `{ ayar, cekimler, kaynaklar }`, panel katmanı `{ tur: "panel", satirlar: [metin, boyut, renk][] }`, `ayar.sayac[].metin: string | null` (`arayuz/src/dondur.ts:206-235`, `:396-412`, `:500-520`); `isler/<ad>/paket.json` alanları `basliklar`, `aciklama`, `sabit_yorum` (`dondur.ts:545-574`).
- Produces:
  - `tipler.ts`'te (istemci `node:fs` çeken dosyayı içe almasın diye): `export type Yayin = { basliklar: string[]; aciklama: string; sabit_yorum: string }`, `export type IsEkleri = { kontrol_raporu: string | null; ekran_yazilari: string[]; yayin: Yayin | null }`
  - `isEkleriOku(k: Kokler, ad: string, kayit: IsKaydi): IsEkleri` — `kontrol_raporu`: yalnız `adimlar.kontrol` `bitti`/`hata` iken `isler/<ad>/KONTROL.md`; yok/okunamaz → null. `ekran_yazilari`: yalnız `cekimler_sha !== null` ve `isler/<ad>/cekimler.json` baytlarının sha256'sı ona eşitse; sıra: çekim sırasıyla panel satırlarının `[0]`'ı, sonra null olmayan `ayar.sayac[].metin`; aksi halde `[]`. `yayin`: `isler/<ad>/paket.json` zod ile (fazla alanlar yok sayılır) ayrıştırılırsa o üç alan, yoksa null. Hiçbir okuma hatası fırlatmaz. Sınır `EK_AZAMI = 64 * 1024`: metin alanları ilk 64 KB'ta kesilir; `ekran_yazilari` toplam uzunluk 64 KB'ı aşacaksa liste orada biter.
  - `GET /api/is/:ad` yanıtı: `{ kayit, taslak, taslak_okunamadi?, onayli_metin, ...isEkleriOku(...) }`.

- [ ] **Step 1: Düşen testler** (`is-ekleri.test.ts`, geçici kök):
  - `rapor_yalniz_kontrol_bitti_ya_da_hata`: `kontrol: "suruyor"` iken dosya var ama null; `hata` iken içerik döner; `KONTROL.md` sembolik bağ → null.
  - `ekran_yazilari_paneller_ve_sayac`: iki çekimde panel `[["GECE",60,"#fff"],["TREN",40,"#fff"]]` + `sayac: [{t:1,metin:"3"},{t:2,metin:null}]` → `["GECE","TREN","3"]`; `cekimler_sha` null → `[]`; sha uyuşmazsa `[]`; bozuk JSON → `[]`.
  - `yayin_paketten`: geçerli `paket.json` → üç alan; `hashtag`, `notlar` yanıtta yok; dosya yok → null.
  - `alanlar_64kb_ile_sinirli`: 100 KB `KONTROL.md` → `length <= 65536`.
  - `sunucu.test.ts`: `GET /api/is/iyi` yanıtında `kontrol_raporu`, `ekran_yazilari`, `yayin` anahtarları var. Dosyadaki `isKaydi()` taslağına `adimlar` (12 adım `bekliyor`) ve `cekimler_sha: null` eklenir (bugün eksik; `isEkleriOku` tam kayıt bekler).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS (+ `denetle`).
- [ ] **Step 5: Commit** `feat(arayuz): iş yanıtına kontrol raporu, ekran yazıları ve yayın metni`.

### Task 4: Motor satırları olaylara

**Files:**
- Create: `arayuz/src/motor-gunlugu.ts`
- Modify: `arayuz/src/ana.ts:282` (`new Motor(...)`), `ana.ts:42-63,346` (`Uygulama.motor`)
- Test: `arayuz/test/motor-gunlugu.test.ts`, `arayuz/test/sunucu.test.ts` (`uygulamaKur` describe'ına bir test)

**Interfaces:**
- Consumes: `Motor` yapıcısının 4. parametresi `satir?: (ad: string | null, akis: "out" | "err", metin: string) => void` (`arayuz/src/motor.ts:160-170`; metin zaten `maske`lenmiş; `ad` yalnız `{ is }` verilen komutlarda dolu: topla, seslendir, sik, zaman, muzik-gecici, kur, kontrol, paket); `kaydetVeYayinla(k, yayin, ad, { tur, ileti })` (`arayuz/src/sira.ts:161`).
- Produces: `motorSatirlari(yaz: (ad: string, ileti: string) => void, saat: () => number = Date.now): (ad: string | null, akis: "out" | "err", metin: string) => void`. Kurallar: `ad === null` → atılır; denetim/biçim karakterleri (`\p{Cc}\p{Cf}`) boşluk olur, kırpılır, boş satır atılır (sayılmaz); 500 karakterden uzunsa ilk 499 + `…`; pencere `Math.floor(saat()/1000)`, iş başına pencere başına ilk 20 satır yazılır, gerisi sayılır; yeni penceredeki ilk satırdan **önce** `… N satır atlandı` yazılır. Zamanlayıcı yok (bilinçli: geç yazım başka bir ajan koşusunun kapısında ihlal olurdu); bir patlamanın son sayımı yalnız o işin sonraki satırıyla yazılır. `yaz` hatası yutulur. `ana.ts`: `new Motor(k, calistirici, env, motorSatirlari((ad, ileti) => kaydetVeYayinla(k, yayin, ad, { tur: "motor", ileti })))`; `Uygulama`'ya `motor: Motor` eklenir (bağlantı testi için).

- [ ] **Step 1: Düşen testler:** `null_ad_atilir`; `uzun_satir_500`: 800 karakter → tek olay, `length === 500`, `…` ile biter; `denetim_karakteri_bosluk`; `saniyede_20`: aynı saatte 25 satır → 20 yazılır; saat +1000 sonra 1 satır → önce `… 5 satır atlandı`, sonra satır; `isler_ayri_sayilir`; `yaz_hatasi_yutulur`. `sunucu.test.ts` (`describe("uygulamaKur")`, `kokKur()`/`ortam()` ile): `calistirici` iki kez `s.satir?.("out", ...)` çağırıp `{kod:0}` döner; `isler/x` oluşturulur; `await u.motor.muzikGecici("x")` → `olaylariOku(u.k, "x")` içinde `tur: "motor"` iki olay; `u.motor.onayla(<aday>)` satırları olay üretmez. (Doğrulandı: `is-akisi-*.test.ts` kendi `Motor`'unu satır geri çağrısız kurar; `uctan-uca.test.ts`'te olay listesinin tamamını bekleyen bir assertion yok — etkilenmezler.)
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(arayuz): motor çıktısı satır satır olay günlüğüne (sınırlı)`.

### Task 5: Kilit nedeni ve kilit iletileri

**Files:**
- Modify: `arayuz/src/butunluk.ts` (alıcı, sabitler, `:387`), `arayuz/src/sunucu.ts:28,139,205-212`, `arayuz/src/is-akisi.ts:336,564`, `arayuz/src/ana.ts:234-248`, `motor.sh:60`
- Test: `arayuz/test/butunluk.test.ts`, `arayuz/test/sunucu.test.ts` (yardımcı `sunucu()`'daki `butunluk` taslağı, `:788` beklenen ileti), `tests/test_motor_kokleri.py`

**Interfaces:**
- Consumes: `Butunluk.#bekleyenNeden`, `get kilitli` (`butunluk.ts:277-385`); `KILIT_ISARETI_ADI` (`butunluk.ts:261`); `kaliciKilitDenetle` (`ana.ts:235`).
- Produces:
  - `butunluk.ts`: `export const KILIT_ILETISI = "sunucu kilitli: korunan dosyalar değişti; isler/.arayuz.kilitli dosyasını incele, sil, sonra aç"`; `export function nedenTemizle(n: string): string` (bugün `ana.ts:243`'teki temizleme: denetim/biçim karakteri → boşluk, boşluk sıkıştırma, 200 karakter); `get kilitNedeni(): string | null` (kilitli değilse null, aksi halde temizlenmiş neden).
  - `SunucuBagimliliklari.butunluk: Pick<Butunluk, "kilitli" | "kilitNedeni">`; `/api/durum` yanıtına `kilit_nedeni: string | null`.
  - 423 ve `Kilitli(...)` iletileri (`sunucu.ts:139`, `is-akisi.ts:336`, `is-akisi.ts:564`, `butunluk.ts:387`) `KILIT_ILETISI` olur.
  - Açılış iletisi (`ana.ts`): `sunucu kilitliydi: <neden> — <tam işaret yolu> dosyasını incele, sil, sonra aç`.
  - `motor.sh arayuz`: npm'den önce `"$ISLER/.arayuz.kilitli"` varsa stderr'e `arayuz kilitli: <yol> dosyasını incele, sil, sonra aç`, çıkış 1.

- [ ] **Step 1: Düşen testler:** `butunluk.test.ts::kilit_nedeni_alicisi` (önce null; `kilitle("a‮b")` → `"a b"`); `sunucu.test.ts::durum_kilit_nedeni` (taslak `get kilitNedeni()` ekle; kilitliyken `kilit_nedeni` dolu, değilken null); `kilitliyken_post_iletisi` → 423 `hata === KILIT_ILETISI`; `:788` testi yeni açılış iletisini bekler. Step 4'te elle: `grep -rn "yeniden başlat" arayuz/src` yalnız `durum.ts:179,244` ve `butunluk.ts:375` yorumunu bulur. `test_motor_kokleri.py::test_arayuz_kilitliyken_acilmaz`: `MOTOR_ISLER=<tmp>` + işaret dosyası → çıkış 1, stderr'de `.arayuz.kilitli dosyasını incele, sil, sonra aç`, npm çalışmaz (stdout boş).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** `npm --prefix arayuz test`, `denetle`, `uv run --with pytest --with pillow --with numpy pytest tests/ -q` → PASS.
- [ ] **Step 5: Commit** `feat(arayuz): kilit nedeni durumda; kilit iletileri işaret dosyasını söyler`.

### Task 6: CSP ve statik istemci sunumu

**Files:**
- Modify: `arayuz/src/sunucu.ts:48-51,87-104,117-128`, `arayuz/src/ana.ts` (`UygulamaOrtami`, `uygulamaKur`, `main`)
- Create: `arayuz/src/statik.ts`
- Test: `arayuz/test/sunucu.test.ts` (yeni `describe("istemci statik")`; `sunucu(ek)` türü `istemciDizini?: string` alır; `:234-256` yer tutucu ve CSP beklentileri güncellenir)

**Interfaces:**
- Consumes: genel güvenlik ara katmanı (`sunucu.ts:87`); `/?b=` belirteç değişimi (`sunucu.ts:117-126`, aynen kalır).
- Produces:
  - `sunucu.ts`: `const CSP = "default-src 'self'; img-src 'self' https://i.ytimg.com; media-src 'self'; frame-ancestors 'none'"` ara katmanda; `YER_TUTUCU` kalkar. `SunucuBagimliliklari.istemciDizini?: string`.
  - `statik.ts`: `export const ISTEMCI_DIZINI: string` (`import.meta.url`'den `arayuz/istemci/dist`; `MOTOR_DEPO`'dan bağımsız); `istemciDenetle(dizin: string): void` (`<dizin>/index.html` düz dosya değilse `Error("istemci derlenmemiş: önce derle — npm --prefix arayuz run istemci:derle")`); `statikYanit(dizin: string | undefined, goreli: "index.html" | \`assets/${string}\`): Response` — `GET /` (b yok) `index.html`; `GET /assets/:dosya` yalnız `^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$`, uzantı eşlemesi `.js` `text/javascript`, `.css` `text/css`, `.svg` `image/svg+xml`, `.png` `image/png`, `.woff2` `font/woff2` (başka uzantı 404); `lstat` düz dosya + `nlink === 1` + üst dizinin gerçek yolu `gercekYol(dizin)/assets` değilse 404; `dizin` undefined ya da `index.html` yoksa `/` → 503 `text/html` "İstemci derlenmemiş: önce derle" sayfası. Kimliksizdir (bugünkü `/` gibi).
  - `UygulamaOrtami.istemciDizini?: string` (varsayılan `ISTEMCI_DIZINI`), `sunucuyuKur`'a geçer. `main()` `uygulamaKur`'dan önce `istemciDenetle(ISTEMCI_DIZINI)` çağırır, hata → iletiyi yaz, çıkış 1. `uygulamaKur` denetlemez (dist git dışı; mevcut testler taze klonda da geçer).

- [ ] **Step 1: Düşen testler** (geçici `dist/index.html` + `dist/assets/a-1.js` ile `sunucu({ istemciDizini })`):
  - `kok_index_html_cerezsiz_200`; `assets_js_200_turu_dogru`; `assets_kacis_404` (`/assets/..%2Findex.html`, `/assets/.gizli`, `/assets/a.map`, `/assets/alt/b.js`); `assets_bag_404` (sembolik ve sert bağ); `dist_yoksa_503_once_derle`; `belirtec_akisi_degismedi` (`/?b=` → 302 + çerez).
  - `her_yanitta_csp`: `/`, `/assets/a-1.js`, `/api/durum`, çerezsiz `/api/durum`, `/yok` → `content-security-policy` tam olarak Global Constraints'teki dizge. `sunucu.test.ts:234-256` beklentileri buna göre güncellenir (yer tutucu testi → istemci dizini yokken 503).
  - `istemciDenetle_mesaji`.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS (+ `denetle`).
- [ ] **Step 5: Commit** `feat(arayuz): istemci statik sunumu ve YouTube küçük resmine izin veren CSP`.

### Task 7: İstemci iskeleti, derleme ve test düzeni

**Files:**
- Modify: `arayuz/package.json`, `arayuz/package-lock.json`, `arayuz/vitest.config.ts`, `motor.sh:60`, `arayuz/README.md` (başlatma, "önce derle", sunucu çalışırken derleme yok), kök `README.md:97` (bir cümle)
- Create: `arayuz/istemci/index.html`, `arayuz/istemci/vite.config.ts`, `arayuz/istemci/tsconfig.json`, `arayuz/istemci/guncel-mi.mjs`, `arayuz/istemci/src/ana.tsx`, `arayuz/istemci/src/uygulama.tsx`, `arayuz/istemci/src/api.ts`, `arayuz/istemci/src/tipler.ts`, `arayuz/istemci/src/stil.css`, `arayuz/istemci/test/kurulum.ts`, `arayuz/istemci/test/yardimci.tsx`, `arayuz/istemci/test/api.test.tsx`, `arayuz/istemci/test/kaynak.test.ts`

**Interfaces:**
- Consumes: Görev 3 `IsEkleri`, `Yayin` (`arayuz/src/tipler.ts`); `Kesif`, `IsKaydi`, `Olay`, `Adim`, `AdimDurumu` (`arayuz/src/tipler.ts`); `MetinCiktisi` (`arayuz/src/semalar.ts:46`) — hepsi yalnız `import type` (zod istemci paketine girmez).
- Produces:
  - Paketler (bugün `node_modules`'ta yalnız `vite` 8.3.8 dolaylı olarak var): `dependencies`: `react`, `react-dom` (19.x); `devDependencies`: `vite`, `@vitejs/plugin-react` (Vite 8 ile eş bağımlılığı çözülen sürüm), `@types/react`, `@types/react-dom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `jsdom` — hepsi `--save-exact`.
  - Betikler: `istemci:derle` = `vite build --config istemci/vite.config.ts && node istemci/guncel-mi.mjs --yaz`; `denetle` = `tsc --noEmit && tsc --noEmit -p istemci/tsconfig.json`; `test` değişmez (`vitest run`).
  - `vite.config.ts`: `root: "istemci"`, `build.outDir: "dist"`, `emptyOutDir: true`, `publicDir: false`, `base: "/"`, `plugins: [react()]`. `index.html` dış kaynak ve satır içi betik/stil içermez.
  - `istemci/tsconfig.json`: `jsx: "react-jsx"`, `lib: ["ES2022","DOM","DOM.Iterable"]`, `moduleResolution: "bundler"`, `module: "ESNext"`, `types: ["node"]` (`vite.config.ts` ve `kaynak.test.ts` Node API'si kullanır), `strict`, `noUncheckedIndexedAccess`, `noEmit`, `include: ["src","test","vite.config.ts"]`; `src/` `../../src/` altından yalnız `tipler.ts` ve `semalar.ts`'i `import type` ile alır.
  - `vitest.config.ts`: `test.projects` iki satır içi proje — `sunucu` (bugünkü `include`/`env`, `environment: "node"`) ve `istemci` (`plugins: [react()]`, `include: ["istemci/test/**/*.test.{ts,tsx}"]`, `environment: "jsdom"`, `setupFiles: ["istemci/test/kurulum.ts"]`). Mekanizma vitest 5.1.1 türlerinde var (`test.projects`, `node_modules/vitest/dist/chunks/plugin.d.*.d.ts`).
  - `guncel-mi.mjs`: `istemci/src/**`, `istemci/index.html`, `istemci/vite.config.ts`, `istemci/tsconfig.json`, `package-lock.json` yol+içeriklerinin sıralı sha256'sı; `--yaz` ile `dist/.kaynak-ozeti`'ne yazar; argümansız: `dist/index.html` var ve özet eşitse çıkış 0, değilse 1.
  - `motor.sh arayuz`: (Görev 5'teki kilit denetimi) → `node "$M/arayuz/istemci/guncel-mi.mjs" || npm --prefix "$M/arayuz" run istemci:derle` → `exec npm ... run basla`.
  - `api.ts`: `type ApiSonuc<T> = { tamam: true; durum: number; veri: T } | { tamam: false; durum: number; hata: string }`; `apiGet<T>(yol: string): Promise<ApiSonuc<T>>`; `apiPost<T>(yol: string, govde?: unknown): Promise<ApiSonuc<T>>` (gövde yoksa `{}`); hiç fırlatmaz: ağ hatası `{ tamam: false, durum: 0, hata: "sunucuya ulaşılamıyor" }`, JSON olmayan hata gövdesi `hata: "sunucu hatası (<durum>)"`, 403 `"oturum gerekli"` → `"oturum yok: terminaldeki giriş adresini aç"`.
  - `istemci/src/tipler.ts`: `DurumYaniti = { kesifler: { kimlik; girdi; durum: Kesif["durum"]; oyun: Kesif["oyun"]; olusturma }[]; isler: { ad; aday; baslik; tur; oyun; kesif; asama; durum; guncelleme }[]; sira: { calisan: string | null; bekleyenler: string[] }; disk_bos_gb: number; ajan: "sahte" | "gercek"; kilitli: boolean; kilit_nedeni: string | null }`; `IsYaniti = { kayit: IsKaydi; taslak: { cikti: MetinCiktisi; sha: string } | null; taslak_okunamadi?: true; onayli_metin: string | null } & IsEkleri`; `TurBilgisi = { anahtar; ad; aciklama; uretilebilir }`.
  - `test/yardimci.tsx`: `sahteFetch(yollar: Record<string, (istek: Request) => { durum: number; govde: unknown }>)` (çağrıları kaydeder), `SahteEventSource` (jsdom'da yok; `globalThis.EventSource`'a takılır; `ac()`, `olay(o: Olay)`, `kopar()`), örnek kurucular `kesifOrnegi(p?: Partial<Kesif>)`, `isOrnegi(p?: Partial<IsKaydi>)`, `durumOrnegi(p?: Partial<DurumYaniti>)`, `isYanitiOrnegi(p?)`.
  - `uygulama.tsx` bu görevde yalnız kabuk: "Shorts Stüdyo" başlığı.

- [ ] **Step 1:** `npm --prefix arayuz install --save-exact react react-dom` ve `npm --prefix arayuz install --save-exact -D vite @vitejs/plugin-react @types/react @types/react-dom @testing-library/react @testing-library/dom @testing-library/user-event jsdom`; peer uyarısı/hata yok.
- [ ] **Step 2: Düşen testler:** `api.test.tsx`: `post_basliklari` (`x-arayuz: 1`, `content-type: application/json`, `credentials: "same-origin"`, gövde `{}`), `hata_govdesi_gorunur` (409 `{hata:"x"}` → `{tamam:false, durum:409, hata:"x"}`), `ag_hatasi_firlatmaz`, `oturum_403_iletisi`; `kaynak.test.ts::html_olarak_islenmez`: `istemci/src/**` içinde `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML` geçmez; `uygulama_baslik` render.
- [ ] **Step 3:** FAIL. **Step 4:** iskeleti yaz. **Step 5:** `npm --prefix arayuz test` (iki proje) + `denetle` + `npm --prefix arayuz run istemci:derle` (çıkış 0, `arayuz/istemci/dist/index.html` ve `assets/*.js` var, `git status` dist göstermez); `node arayuz/istemci/guncel-mi.mjs; echo $?` → 0; `istemci/src/ana.tsx`'e boşluk ekle → 1 (geri al).
- [ ] **Step 6: Commit** `feat(istemci): React+Vite iskeleti, api sarmalayıcısı, derleme ve test düzeni`.

### Task 8: Kabuk — yönlendirme, durum yoklaması, olay akışı, kenar listesi, üst şerit, kilit perdesi

**Files:**
- Create: `arayuz/istemci/src/yonlendirme.ts`, `arayuz/istemci/src/durum.ts`, `arayuz/istemci/src/olaylar.ts`, `arayuz/istemci/src/kayitlar.ts`, `arayuz/istemci/src/ekran-sec.ts`, `arayuz/istemci/src/metinler.ts`, `arayuz/istemci/src/bilesenler/KenarListe.tsx`, `UstSerit.tsx`, `KilitPerdesi.tsx`, `HataKutusu.tsx`, `KayitEkrani.tsx`
- Modify: `arayuz/istemci/src/uygulama.tsx`, `stil.css`, `arayuz/istemci/test/yardimci.tsx`
- Test: `arayuz/istemci/test/kabuk.test.tsx`, `arayuz/istemci/test/olaylar.test.ts`, `arayuz/istemci/test/kayitlar.test.tsx`, `arayuz/istemci/test/ekran-sec.test.ts`

**Interfaces:**
- Consumes: Görev 7 `apiGet`, `DurumYaniti`, test yardımcıları.
- Produces:
  - `type Rota = { tur: "yeni"; oyun?: string } | { tur: "kesif"; kimlik: string } | { tur: "is"; ad: string }`; `rotaCoz(hash: string): Rota` (`#/kesif/<kimlik>`, `#/is/<ad>`, `#/yeni?oyun=<kodlu>`; ad deseni `^[a-z0-9][a-z0-9-]{0,63}$` değilse `yeni`); `rotaYaz(r: Rota): string`; `useRota(): [Rota, (r: Rota) => void]`.
  - `useDurum(aralikMs = 3000): { durum: DurumYaniti | null; ulasilamiyor: boolean; yenile: () => void }`.
  - `useOlaylar(yol: string | null, gorulen?: (o: Olay) => void): { olaylar: Olay[]; bagli: boolean }` — `EventSource`, `addEventListener("olay", ...)` (sunucu `event: olay` gönderir), en çok son 500 olay tutulur, `sira` ile tekrar ayıklanır; hata → kapat, geri çekilme 1, 2, 4 … en çok 30 sn, yeniden açılış `?sonra=<son sira>`; açılınca geri çekilme sıfırlanır. Modül sınırı `AZAMI_AKIS = 2`: üçüncü akış açılırsa en eskisi kapanır.
  - `metinler.ts`: `ADIM_SIRASI: readonly Adim[]`, `ADIM_ADLARI: Record<Adim, string>` (Global Constraints), `DISK_ESIGI_GB = 2`, `KILIT_PERDESI_ILETISI = "isler/.arayuz.kilitli dosyasını incele, sil, sonra aç"`, `kesifEtiketi(k)`, `isEtiketi(i)` (ör. `bitti` → "paketlendi", `bekliyor`+`metin_onayi` → "metin onayı", `calisiyor`+`uretim` → "üretimde", `sirada` → "sırada"), `tarihBicimi(iso: string): string` (`tr-TR`, yerel saat).
  - `UygulamaSaglayici` + `useUygulama(): { durum: DurumYaniti | null; kilitli: boolean; diskAz: boolean; yenile: () => void }` (bağlam); her ekranın POST düğmeleri `kilitli` iken `disabled`.
  - `kayitlar.ts`: `useKesif(kimlik: string | null): { veri: Kesif | null; hata: string | null; olaylar: Olay[]; yenile: () => void }` ve `useIs(ad: string | null): { veri: IsYaniti | null; hata; olaylar; yenile }` — ilk `GET /api/kesif/:kimlik` / `GET /api/is/:ad`; seçili kaydın SSE akışını (`/olaylar`) açar; olay gelince yeniden okur (en çok 500 ms'de bir); kenar listesindeki aynı öğenin `durum`/`asama`/`guncelleme`'si değişince yeniden okur; hata (404 dahil) `hata` metni olur.
  - `ekranSec(r: Rota, kesif: Kesif | null, is: IsYaniti | null): "yeni" | "kesif" | "konu" | "metin" | "uretim" | "bitti"` — keşif `konu_bekliyor` → `konu`, diğer keşif → `kesif`; iş `asama === "metin_onayi" && durum === "bekliyor"` → `metin`; `durum === "bitti"` → `bitti`; diğer iş → `uretim`.
  - `KayitEkrani({ rota })`: kancaları çağırır, `ekranSec`'e göre ekranı seçer; bu görevde ekranlar yer tutucudur (`<p>yakında: <ad></p>`), Görev 9–12 kendi bileşenini buraya bağlar. Ekran bileşenlerinin ortak prop'ları: keşif ekranları `{ kesif: Kesif; olaylar: Olay[]; yenile: () => void }`, iş ekranları `{ is: IsYaniti; olaylar: Olay[]; yenile: () => void }`; her başarılı POST'tan sonra `yenile()`.
  - `test/yardimci.tsx`'e: `ekranCiz(oge: ReactNode, s?: { durum?: Partial<DurumYaniti>; hash?: string })` — `UygulamaSaglayici` ile sarar (Görev 9–12 testleri bunu kullanır).
  - Kenar listesi: "＋ Yeni keşif", "Sürenler" başlığı altında `durum.kesifler` ve `durum.isler` (yeniden eskiye), seçili öğe vurgulu; `durum: "hata"` kırmızı nokta, `durduruldu`/`yarida` sarı nokta; altta soluk, tıklanamaz "Galeri" ve "Todolar · Plan 3". Kayıt ekranları kendi kaydını SSE olayı gelince (en çok 500 ms'de bir) ve kenar listesindeki `durum/asama/guncelleme` değişince yeniden okur.

- [ ] **Step 1: Düşen testler** (`kabuk.test.tsx`, sahte zamanlayıcılarla):
  - `durum_3sn_yoklanir` (0, 3000, 6000 ms'de `/api/durum`); `liste_kesif_ve_isler` (etiketler, seçili vurgu, `#/is/<ad>`'e tıklama); `galeri_todolar_soluk`.
  - `kilit_perdesi` (satır **sunucu `kilitli`**): `kilitli: true, kilit_nedeni: "ajan ayar.json'a dokundu"` → `role="alertdialog"` perde, neden metni, `KILIT_PERDESI_ILETISI`; "yeniden başlat" metni yok; `useUygulama().kilitli === true`. (Düğmelerin kapalı olduğu Görev 9–12'de sınanır.)
  - `disk_uyarisi` (satır **disk < 2 GB**): `disk_bos_gb: 1.5` → üst şeritte uyarı; `1.9`/`2.0` sınırı (`2.0` uyarısız).
  - `sahte_ajan_rozeti` (satır **ajan `sahte`**): rozet "sahte ajan"; `gercek` → rozet yok.
  - `ulasilamiyor_seridi`: fetch reddedilince "sunucuya ulaşılamıyor", sonraki başarılı yoklamada kalkar.
  - `rota_cozumu`: `#/is/../x` → `yeni`; `#/yeni?oyun=Red%20Dead` → `oyun: "Red Dead"`.
  - `kayitlar.test.tsx`: `ilk_okuma_ve_sse_ile_yenileme` (olay gelince GET yinelenir; 10 olay/100 ms → en çok 1 ek GET); `liste_degisince_yenileme`; `bulunamadi_gorunur` (404 `{hata:"iş bulunamadı: x"}` ekranda); `ekran-sec.test.ts`: altı dönüşün her biri + `metin_onayi`+`calisiyor` → `uretim`.
  - `olaylar.test.ts`: `olay_adli_olay_dinlenir`; `yeniden_baglanir_sonra_ile` (`kopar()` → 1 sn sonra URL `?sonra=7`; ikinci kopuş 2 sn); `yinelenen_sira_ayiklanir`; `ucuncu_akis_eskisini_kapatir` (aynı anda açık `SahteEventSource` sayısı ≤ 2).
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS (+ `denetle`).
- [ ] **Step 5: Commit** `feat(istemci): kabuk, kenar listesi, yoklama, canlı olaylar, kilit perdesi`.

### Task 9: Yeni keşif ve tür ekranı

**Files:**
- Create: `arayuz/istemci/src/ekranlar/YeniKesif.tsx`
- Modify: `arayuz/istemci/src/bilesenler/KayitEkrani.tsx`, `arayuz/istemci/src/uygulama.tsx` (`yeni` rotası)
- Test: `arayuz/istemci/test/yeni-kesif.test.tsx`

**Interfaces:**
- Consumes: Görev 2 `POST /api/kesif/:kimlik/iptal`; mevcut `POST /api/kesif` (202, `Kesif`), `POST /api/kesif/:kimlik/oyun` `{ad}`, `POST /api/kesif/:kimlik/tur` `{anahtar}`, `GET /api/kesif/:kimlik`, `GET /api/kesif/:kimlik/olaylar` (`arayuz/src/sunucu.ts:223-254`); `Kesif.belirsiz`, `Kesif.turler[].kilitli`, `Kesif.secilen_tur`, `Kesif.hata` (`tipler.ts:130-144`).
- Consumes (Görev 8): `useKesif`, `KayitEkrani`, `ekranCiz`, ortak prop'lar.
- Produces:
  - `YeniKesif({ kesif?: Kesif; olaylar?: Olay[]; yenile?: () => void; onekOyun?: string })` (`yeni` ve `kesif` ekranı): sekmeler "Oyun" (açık), "🔒 Film", "🔒 Dizi" (kilitli, tıklanamaz); metin kutusu + "Ara" (boşken ve disk azken kapalı) → `POST /api/kesif` → `#/kesif/<kimlik>`.

- [ ] **Step 1: Düşen testler** (`yeni-kesif.test.tsx`; her biri bir tablo satırı):
  - `kesif_calisiyor_sirada`: `durum: "calisiyor"`, `sira.bekleyenler` `kesif:<kimlik>` içerir → "sırada — üretim bitince başlar" + "İptal" → `POST /api/kesif/<kimlik>/iptal`.
  - `kesif_calisiyor_donen`: bekleyenlerde yok → dönen gösterge (`role="status"`) + "İptal".
  - `oyun_bekliyor`: "Hangisini kastettin?" + `belirsiz` kartları; tıklama → `/oyun` gövdesi `{ad}`.
  - `tur_bekliyor`: "✓ Tanındı" satırında oyun adı, `kisa_ad`, yayıncı; kilitli tür soluk + "yakında" ve tıklanınca POST yok; açık türe tıklama → `/tur` `{anahtar}`.
  - `taraniyor`: seçili tür adı, "konular aranıyor", SSE olay satırları metin olarak (ileti `<b>x</b>` düz metin görünür), "İptal".
  - `kesif_hata`: kırmızı kutu + `hata` metni + "Yeni keşif"; `hata: "tarama aşaması iptal edildi"` → gri "iptal edildi" kutusu, kırmızı yok.
  - `ara_hata_gorunur`: `/api/kesif` 400 `{hata:"oyun adı boş"}` → ileti ekranda, yönlenme yok.
  - `onek_oyun_dolu`: `onekOyun: "Red Dead Redemption 2"` → kutu dolu.
  - `disk_az_ara_kapali` (disk satırı): `disk_bos_gb: 1` → "Ara" `disabled`, metin dolu olsa da POST yok.
  - `kilitliyken_dugmeler_kapali` (kilitli satırı): "Ara", tür kartları, "İptal" `disabled`.
  - `kayit_ekrani_baglar`: `#/kesif/<kimlik>` + `tur_bekliyor` kaydı → `KayitEkrani` `YeniKesif`'i gösterir.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(istemci): yeni keşif ve tür ekranı`.

### Task 10: Konu kartları

**Files:**
- Create: `arayuz/istemci/src/ekranlar/KonuKartlari.tsx`, `arayuz/istemci/src/guvenli.ts`
- Modify: `arayuz/istemci/src/bilesenler/KayitEkrani.tsx`
- Test: `arayuz/istemci/test/konu-kartlari.test.tsx`, `arayuz/istemci/test/guvenli.test.ts`

**Interfaces:**
- Consumes: `Konu` (`tipler.ts:116-128`: `baslik`, `aciklama`, `videolar[].id/url/baslik/kanal`, `ek_kaynaklar`, `video_kaynak`, `tiklanabilir`, `neden_tiklanamaz`, `surprizbozan`, `onerilen`); `Kesif.reddedilen`; `POST /api/kesif/:kimlik/konu` `{aday}` → 202 `IsKaydi` (**iş adı içermez**, `arayuz/src/is-akisi.ts:142-211`).
- Produces:
  - `guvenli.ts`: `guvenliBaglanti(url: string): string | null` (yalnız `https:` ve `new URL` ayrıştırılabilen), `kucukResim(id: string): string | null`.
  - `KonuKartlari({ kesif, olaylar, yenile })` (Görev 8 ortak prop'ları): başlık `<kisa_ad> · <tür adı> — bir konu seç`; kart: küçük resim (ilk geçerli video kimliği), başlık, açıklama, rozetler `N kanal` (`video_kaynak`), `+N kaynak` (`ek_kaynaklar`), "önerilen", "sürprizbozan"; rozete tıklayınca video başlık/kanal listesi (bağlantılar `guvenliBaglanti`'dan). Tıklanabilir kartta ayrı "Bu konuyla devam" düğmesi (kartın kendisine tıklamak hiçbir şey göndermez); tıklanamaz kart soluk + `neden_tiklanamaz`, düğmesiz. `reddedilen` katlanır listede (`<details>`). 202 sonrası `/api/durum`'da `kesif === kimlik && aday === aday` olan, `guncelleme`'si en yeni iş bulunur → `#/is/<ad>`.

- [ ] **Step 1: Düşen testler:**
  - `konu_bekliyor` (satır): iki tıklanabilir + bir tıklanamaz kart; tıklanamazda neden metni ve düğme yok; `reddedilen` `<details>` içinde.
  - `kart_tiklamasi_onaylamaz`: kart gövdesine tıklama → POST yok; "Bu konuyla devam" → `/konu` `{aday}`, sonra `#/is/<ad>`.
  - `cift_tik_tek_istek`: iki hızlı tıklama → bir POST; istek sürerken düğme `disabled`.
  - `tiklanabilir_konu_yok` (satır): "İki kaynaklı konu bulunamadı" + soluk kartlar + "Aynı oyunla yeni keşif" → `#/yeni?oyun=<oyun.ad>`; hiçbir "Bu konuyla devam" yok.
  - `disk_az_devam_kapali` (disk satırının bu ekrandaki etkisi); `kilitliyken_dugmeler_kapali`; `kayit_ekrani_baglar` (`konu_bekliyor` kaydı → `KonuKartlari`); `konu_hatasi_gorunur` (422 `{hata:"tek kanal"}` → ileti, yönlenme yok).
  - `guvenilmez_baglanti_duz_metin`: `url: "javascript:alert(1)"`, `ek_kaynaklar: ["http://x"]`, `id: "kötü"` → `<a>` yok, `<img>` yok, metin görünür.
  - `guvenli.test.ts`: `https://www.youtube.com/watch?v=KdiQCp0mqqk` ✓; `javascript:`, `data:`, `http:`, `//x`, bozuk → null; `kucukResim("KdiQCp0mqqk")` → `https://i.ytimg.com/vi/KdiQCp0mqqk/mqdefault.jpg`, `"../x"` → null.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(istemci): konu kartları ve ayrı onay düğmesi`.

### Task 11: Metin onayı

**Files:**
- Create: `arayuz/istemci/src/ekranlar/MetinOnayi.tsx`, `arayuz/istemci/src/metin-araclari.ts`, `arayuz/istemci/src/taslak-deposu.ts`
- Modify: `arayuz/istemci/src/bilesenler/KayitEkrani.tsx`
- Test: `arayuz/istemci/test/metin-onayi.test.tsx`, `arayuz/istemci/test/metin-araclari.test.ts`

**Interfaces:**
- Consumes: `GET /api/is/:ad` (`IsYaniti`); `POST /api/is/:ad/metin-duzelt` `{not}` (kırpılmış 1–500 karakter, `is-akisi.ts:35,215`); onaylanan metin ≤ 3000 karakter (`is-akisi.ts:36`); `POST /api/is/:ad/metin-onayla` `{metin, taslak_sha, uyarilari_kabul?}` → 202; 409 üç nedenle gelir ("taslak değişti; yeniden oku", "bu iş için metin onayı zaten sürüyor", "iş metin onayı beklemiyor") (`is-akisi.ts:235-262`); `MetinCiktisi.iddialar[].kaynak/zaman/durum`, `kanca_varyantlari` (`semalar.ts:39-60`); `IsKaydi.metin_uyarilari`, `geri_donus_nedeni`.
- Produces:
  - `metin-araclari.ts`: `ilkCumle(metin: string): string` (baştaki boşluk atılır; ilk `.`, `!`, `?`, `…` + boşluk/son'a kadar, işaret dahil; yoksa tüm metin); `ilkCumleyiDegistir(metin: string, yeni: string): string`; `vurgula(metin: string, cumleler: string[]): { metin: string; uyari: boolean }[]` (her cümlenin ilk geçtiği yer, çakışmasız, sıralı); `kelimeSayisi(m)`, `tahminiSaniye(m) = Math.round(kelimeSayisi(m) / 2.8)` (taslaktaki 132 kelime → 47 sn).
  - `taslak-deposu.ts`: `duzenlemeAl(ad: string, sha: string): string | null`, `duzenlemeYaz(ad, sha, metin)`, `duzenlemeSil(ad)` — bellekte `Map` + `sessionStorage` (her erişim `try/catch`); ekran bileşeni yeniden kurulsa da (iş `sirada` → `bekliyor`) düzenleme kalır.
  - `MetinOnayi({ is, olaylar, yenile })`: başlık `<baslik> · <kisa_ad> · <tür>`, `N sn tahmini · M kelime`; solda düzenlenebilir `<textarea>` ve altında `vurgula` önizlemesi (uyarı cümleleri sarı altı çizili, `#f2b84b`); sağda iddia → kanıt (kanıt yeşil rozet `<kaynak> · m:ss`, `bilinmiyor` sarı rozet); kanca seçenekleri (✓ şu anki `ilkCumle`'ye eşit varyantta; "Bunu kullan" yalnız istemcide değiştirir); düzeltme notu kutusu + "Yeniden yaz" (not boşken kapalı); "Onayla ve üret". Onay kapıları sırayla: (a) taslakta `durum: "bilinmiyor"` iddia varsa (N adet) ilk tıklama POST göndermez, `N iddia kanıtsız ('bilinmiyor'). Yine de onayla?` onay kutusunu açar (yalnız istemci; sunucuya alan gitmez, `uyarilari_kabul`'dan bağımsız); (b) `metin_uyarilari` doluysa POST göndermez, "Uyarılara rağmen onayla" onay kutusunu açar → `uyarilari_kabul: true`. Her ikisi de varsa iki onay da istenir; vazgeçmek POST göndermez. `geri_donus_nedeni` doluysa metnin üstünde sarı şerit `Üretim metni geri gönderdi: <neden>`. 409 → iş yeniden okunur; `taslak.sha` gönderilenden farklıysa "metin bu arada değişti" + yan yana "Senin düzenlemen" (textarea, korunur) / "Yeni taslak" (salt okuma) + "Yeni taslağı al"; sonraki onay yeni `sha` ile gider. sha aynıysa yalnız sunucu iletisi gösterilir.

- [ ] **Step 1: Düşen testler:**
  - `metin_onayi_bekliyor` (satır): textarea'da `taslak.cikti.metin`; iddialar (biri `bilinmiyor` sarı rozetli); "Onayla ve üret" → gövde `{ metin, taslak_sha: <sha> }`, `uyarilari_kabul` yok; 202 sonrası düğme kapalı + iş yeniden okunur.
  - `bilinmiyor_iddia_onay_ister`: bir iddia `bilinmiyor` → "Onayla ve üret" tıklanınca POST yok, `1 iddia kanıtsız ('bilinmiyor'). Yine de onayla?` görünür; "Vazgeç" → POST yok; yeniden tıkla + onayla → tek POST, gövdede `uyarilari_kabul` yok. Hiç `bilinmiyor` yoksa onay kutusu çıkmaz.
  - `duzenleme_gider`: metni değiştir → gövdedeki `metin` düzenlenmiş hâl.
  - `uyarilara_ragmen_onayla` (satır **`metin_uyarilari` dolu**): uyarı cümlesi önizlemede `mark` (sarı) + listede neden; ilk tıklama POST yok, "Uyarılara rağmen onayla" görünür; ona tıklama → `uyarilari_kabul: true`.
  - `geri_donus_seridi` (satır): şerit metni `Üretim metni geri gönderdi: taslak değişti`.
  - `duzenleme_yeniden_yuklemede_korunur`: düzenle → onayla → bileşen kaldırılır (iş `sirada`) → uyarılarla yeniden kurulur → textarea düzenlenmiş metni gösterir.
  - `cakisma_yan_yana`: 409 + yeni GET'te farklı sha → "metin bu arada değişti", iki sütun, düzenleme korunur; "Yeni taslağı al" sonrası onay yeni sha ile. `cakisma_ayni_sha`: 409 `{hata:"bu iş için metin onayı zaten sürüyor"}` → ileti görünür, yan yana yok.
  - `kanca_isareti_ve_kullan`: ✓ ilk cümleyle eşleşen varyantta; ikinci varyantta "Bunu kullan" → textarea'nın ilk cümlesi değişir, kalan metin aynı; POST yok.
  - `yeniden_yaz`: not boşken kapalı; not ile → `/metin-duzelt` `{not}`.
  - `cift_tik_tek_istek`; `kilitliyken_dugmeler_kapali` ("Onayla ve üret", "Yeniden yaz"); `kayit_ekrani_baglar`; `ajan_metni_duz_metin` (metinde `<img src=x onerror=1>` → DOM'da `img` yok).
  - `metin-araclari.test.ts`: `ilkCumle("Bu tren. Kimse bilmiyor.")` → `"Bu tren."`; `"Ne? Evet."` → `"Ne?"`; nokta yok → tüm metin; `ilkCumleyiDegistir` kalanı korur; `vurgula` çakışmayan iki cümle, bulunmayan cümle yok sayılır; `tahminiSaniye` 132 kelime → 47.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(istemci): metin onayı ekranı`.

### Task 12: Üretim ekranı ve bitmiş iş görünümü

**Files:**
- Create: `arayuz/istemci/src/ekranlar/Uretim.tsx`, `arayuz/istemci/src/ekranlar/Bitti.tsx`, `arayuz/istemci/src/uretim-durumu.ts`
- Modify: `arayuz/istemci/src/bilesenler/KayitEkrani.tsx`
- Test: `arayuz/istemci/test/uretim.test.tsx`, `arayuz/istemci/test/bitti.test.tsx`, `arayuz/istemci/test/uretim-durumu.test.ts`

**Interfaces:**
- Consumes: `IsKaydi` (`adimlar`, `asama`, `durum`, `hata: {adim, ileti} | null`, `tukendi`, `son_red`, `kurcalandi`, `paket`; `goruntu_yetersiz`'de neden `hata.ileti`'dedir, `is-akisi.ts:606-612,776,802`); `POST /api/is/:ad/durdur`, `/surdur` (`sunucu.ts:300-301`); Görev 1 medya yolları; Görev 3 `kontrol_raporu`, `ekran_yazilari`, `yayin`; Görev 4 `tur: "motor"` olayları.
- Produces:
  - `uretim-durumu.ts`: `gorunenAdimlar(k: IsKaydi): readonly Adim[]` (`asama` `hazirlik`/`metin_onayi` → `onay, topla, metin`; aksi 12 adım); `type Serit = { renk: "kirmizi" | "sari" | "gri"; metin: string; eylem: "surdur" | "yeni_kesif" | null; rapor: boolean }`; `uretimSeridi(k: IsKaydi): Serit | null` — öncelik sırası: (1) `kurcalandi` → kırmızı "Ajan bu işin dosyalarına dokundu; konu yeniden seçilmeli", `yeni_kesif`; (2) `goruntu_yetersiz` → gri + `hata.ileti`, `yeni_kesif`; (3) `tukendi && adimlar.kontrol === "hata"` → kırmızı "Kontrol 3 turda geçmedi", `surdur`, `rapor: true`; (4) `tukendi` → kırmızı `Kurgu taslağı 3 kez reddedildi` + `: <son_red>` (varsa), `surdur`; (5) `durduruldu`/`yarida` → sarı ("Durduruldu" / "Yarıda kaldı"), `surdur`; (6) `hata` → kırmızı `hata.ileti`, `surdur`; değilse null. `durdurulabilir(k) = durum ∈ {sirada, calisiyor}`.
  - `Uretim({ is, olaylar, yenile })`: başlık, adım listesi (✓ bitti / ● sürüyor / ○ bekliyor / kırmızı hata adımı + `hata.ileti`), "Şu an:" son olayın iletisi (yalnız `calisiyor` iken), günlük (`HH:MM:SS ileti`, tüm türler, motor satırları dahil), "⏸ Durdur" (`durdurulabilir`), şerit + eylem düğmesi ("Sürdür" → `/surdur`; "Yeni keşif" → `#/yeni`); `rapor` ise "Raporu aç" (`kontrol_raporu` `<pre>` içinde metin) + kare sayfası `<img src="/api/is/<ad>/medya/kareler">`.
  - `Bitti({ is, olaylar, yenile })`: `<video controls src="/api/is/<ad>/medya/video">`, kanca karesi (`medya/kanca`), kare sayfası (`medya/kareler`), "Ajanın yazdığı, onaydan geçmeyen metinler" kutusu (`ekran_yazilari` + `yayin.basliklar`, `aciklama`, `sabit_yorum`), paket yolu `<code>` + "Kopyala" (`navigator.clipboard.writeText`).

- [ ] **Step 1: Düşen testler** (`uretim.test.tsx`, `bitti.test.tsx`; her biri bir tablo satırı):
  - `hazirlik_uc_adim` (satır **`sirada`/`calisiyor`, `hazirlik`**): yalnız "Konu onayı", "İndirme ve döküm", "Metin"; "⏸ Durdur" → `/durdur`.
  - `uretim_on_iki_adim`: 12 adım Türkçe adlarıyla ve sırayla; "Şu an:" son olay iletisi; motor olayı günlükte; günlük saati `tr-TR`.
  - `durduruldu_yarida_surdur`: sarı şerit + "Sürdür" → `/surdur`; Durdur yok.
  - `kurcalandi_once` (`durum: "hata"`, `hata` da dolu): yalnız kurcalandı şeridi, "Sürdür" yok, "Yeni keşif" var.
  - `adim_hatasi`: `hata: {adim:"kur", ileti:"render başarısız"}` → "Render" adımı kırmızı + ileti + "Sürdür".
  - `tukendi_kontrol`: "Kontrol 3 turda geçmedi", "Raporu aç" → rapor metni (`<script>` düz metin), kare sayfası `img` `src` `/api/is/<ad>/medya/kareler`, "Sürdür".
  - `tukendi_kurgu` (kontrole gelmeden): `adimlar.kontrol: "bekliyor"`, `son_red: "kesim 2 kısa"` → "Kurgu taslağı 3 kez reddedildi: kesim 2 kısa".
  - `goruntu_yetersiz`: gri şerit + neden + "Yeni keşif"; "Sürdür" yok.
  - `surdur_hatasi_gorunur` (409 → ileti); `cift_tik_tek_istek`; `kilitliyken_dugmeler_kapali` ("Durdur", "Sürdür"); `kayit_ekrani_baglar` (`uretim` ve `bitti` kayıtları doğru bileşene).
  - `bitti_gorunumu` (`bitti.test.tsx`): `video` `src` `/api/is/<ad>/medya/video`; kanca ve kare `img`'leri; kutu başlığı "Ajanın yazdığı, onaydan geçmeyen metinler", ekran yazıları ve üç başlık/açıklama/sabit yorum düz metin; paket yolu görünür, "Kopyala" `writeText(<paket>)`.
  - `uretim-durumu.test.ts`: öncelik — `kurcalandi` + `tukendi` + `hata` birlikteyken kurcalandı; `tukendi` + kontrol hata, kurgudan önce; her kolun `eylem`'i.
- [ ] **Step 2:** FAIL. **Step 3:** uygula. **Step 4:** PASS; `npm --prefix arayuz run istemci:derle` çıkış 0.
- [ ] **Step 5: Commit** `feat(istemci): üretim ekranı, şeritler ve bitmiş iş görünümü`.

### Task 13: Uçtan uca duman (geçici kökler, sahte ajan, tarayıcı)

**Files:**
- Create: `arayuz/test/yardimci/karma.ts`, `arayuz/test/duman/sunucu.ts`
- Modify: `arayuz/test/uctan-uca.test.ts` (yardımcıları `karma.ts`'ten alır), `arayuz/package.json` (`"duman": "tsx test/duman/sunucu.ts"`), `arayuz/README.md` (duman komutu, bir paragraf)

**Interfaces:**
- Consumes: `uctan-uca.test.ts`'teki `karmaCalistirici(medya, argvler)`, `videoBilgisi`, `VIDEOLAR`, `kur()` içindeki kök/ortam kurulumu (`:136-195`); `sentetikIs` (`test/yardimci/sentetik.ts:36`); `uygulamaKur({ env, calistirici, diskBosGb, istemciDizini? })`, `Uygulama.kapat`, `Uygulama.oturum.tekKullanimlik` (`arayuz/src/ana.ts`); `istemciDenetle`, `ISTEMCI_DIZINI` (Görev 6); `serve` (`@hono/node-server`).
- Produces:
  - `karma.ts`: `export function karmaCalistirici(medya: SentetikIs, argvler: string[][]): Calistirici`; `export function geciciKurulum(t: string, port: number): { env: Record<string, string>; medya: SentetikIs }` (kökler `t` altında, `MOTOR_DEPO` gerçek depo, `ARAYUZ_TEST=1`, `ARAYUZ_AJAN=sahte`, `ARAYUZ_SENARYO=<arayuz/test/kayitlar>`, `UV_OFFLINE=1`). `uctan-uca.test.ts` davranışı değişmez.
  - `duman/sunucu.ts`: `mkdtemp(os.tmpdir()/duman-)` → `istemciDenetle` → `uygulamaKur({ env, calistirici: karmaCalistirici(...), diskBosGb: () => 50 })` → `serve` `127.0.0.1:4390` → giriş adresini yazar; SIGINT/SIGTERM'de `kapat()` + geçici dizini siler. Gerçek `tara`/`topla`/`seslendir` (ağ, ücret) çağrılmaz; `onayla`, `kur`, `kontrol`, `paket` gerçek motorla yalnız geçici köklerde çalışır.

- [ ] **Step 1:** `karma.ts`'e taşı; `npm --prefix arayuz test -- uctan-uca` → PASS (davranış aynı).
- [ ] **Step 2:** Gerçek depo özeti al: `git status --porcelain` ve `find isler kuyruk inceleme kesif -newer arayuz/package.json | wc -l` çıktısını not et.
- [ ] **Step 3:** `npm --prefix arayuz run istemci:derle`; `npm --prefix arayuz run duman` (arka planda). Bundan sonra duman sunucusu kapanana kadar depoda dosya düzenleme yok.
- [ ] **Step 4: Tarayıcı** (`anthropic-skills:built-in-browser` yönergesiyle, `preview_start` url = yazılan giriş adresi): "Red Dead Redemption 2" yaz → "Ara" → "✓ Tanındı" → "Gizem" → konu kartları → "The Ghost Train" kartında "Bu konuyla devam" → Üretim (hazırlık) → Metin onayı → "Onayla ve üret" → üretim adımları ilerler, günlükte motor satırları → bitti görünümü. Doğrula: `document.querySelector("video")` oynatılınca `readyState >= 2` ve `currentTime > 0`; kare ve kanca `img`'leri `naturalWidth > 0`; konsolda CSP ihlali yok; kenar listesi 3 sn'de bir güncelleniyor; "Ajanın yazdığı, onaydan geçmeyen metinler" kutusu dolu.
- [ ] **Step 5:** Sunucuyu durdur (SIGINT); geçici dizin silinmiş; Step 2 özeti aynı (yalnız önceden kirli `kuyruk/ONAY.md`); `npm --prefix arayuz test`, `denetle`, `uv run --with pytest --with pillow --with numpy pytest tests/ -q`, `./motor.sh kontrol bigfoot; echo $?` → 0.
- [ ] **Step 6: Commit** `test(arayuz): geçici köklerde sahte ajanla tarayıcı duman sunucusu`.

---

## Durum → ekran satırı → test

| Satır | Görev | Test |
|---|---|---|
| keşif `calisiyor` (sırada / dönen) | 9 | `kesif_calisiyor_sirada`, `kesif_calisiyor_donen` |
| keşif `oyun_bekliyor` | 9 | `oyun_bekliyor` |
| keşif `tur_bekliyor` | 9 | `tur_bekliyor` |
| keşif `taraniyor` | 9 | `taraniyor` |
| keşif `konu_bekliyor` | 10 | `konu_bekliyor` |
| tıklanabilir konu yok | 10 | `tiklanabilir_konu_yok` |
| keşif `hata` / iptal edildi | 9 | `kesif_hata` |
| iş `sirada`/`calisiyor`, `hazirlik` | 12 | `hazirlik_uc_adim` |
| iş `bekliyor`, `metin_onayi` | 11 | `metin_onayi_bekliyor` |
| `metin_uyarilari` dolu | 11 | `uyarilara_ragmen_onayla` |
| `geri_donus_nedeni` dolu | 11 | `geri_donus_seridi` |
| iş `calisiyor`, `uretim` | 12 | `uretim_on_iki_adim` |
| `durduruldu` / `yarida` | 12 | `durduruldu_yarida_surdur` |
| `kurcalandi: true` | 12 | `kurcalandi_once` |
| iş `hata` (adım) | 12 | `adim_hatasi` |
| `tukendi`, kontrol `hata` | 12 | `tukendi_kontrol` |
| `tukendi`, kurgu | 12 | `tukendi_kurgu` |
| `goruntu_yetersiz` | 12 | `goruntu_yetersiz` |
| iş `bitti` | 12 | `bitti_gorunumu` |
| sunucu `kilitli` | 8, 9–12 | `kilit_perdesi`, her ekranda `kilitliyken_dugmeler_kapali` |
| disk < 2 GB | 8, 9, 10 | `disk_uyarisi`, `disk_az_ara_kapali`, `disk_az_devam_kapali` |
| ajan `sahte` | 8 | `sahte_ajan_rozeti` |

Test adları görevlerdeki satır testlerinin `it(...)` adlarıdır; uygulayıcı bu adları aynen kullanır.
