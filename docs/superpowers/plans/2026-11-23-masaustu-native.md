# Shorts Stüdyo native macOS uygulaması: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** React istemcisinin yerine, Node sunucusunu kendi alt süreci olarak açıp kapatan, siyah/gümüş temalı tamamen native bir SwiftUI macOS uygulaması (`Shorts Stüdyo.app`); sahte ajanla oyun adından bitmiş videoya kadar bütün akış uygulamada yürür.

**Architecture:** Yeni `masaustu/` Swift paketi: `StudyoCekirdek` (UI'sız: API türleri, HTTP istemcisi, SSE, sunucu süreci, gözlemlenebilir durum, bütün kapı/etiket kuralları; `swift test` ile sınanır) ve `ShortsStudyo` (ince SwiftUI görünümleri; karar vermez, çekirdeğe bağlanır). Sunucuda yalnız küçük değişiklikler: `POST /api/oturum`, statik istemcinin kaldırılması, `masaustu/` korunan kök. React istemcisi, native ekranlar bütünleşme testini geçtikten sonra silinir.

**Tech Stack:** Swift 6.2.1 / SwiftPM (tools 6.0), SwiftUI + AppKit + AVKit, Swift Testing; Node 22, TypeScript, Hono, zod, vitest (sunucu); bash 3.2 (`/bin/bash`).

**Spec:** `docs/superpowers/specs/2026-11-23-masaustu-native-design.md` (bağlayıcı). Davranış kaynağı: `docs/superpowers/specs/2026-11-22-plan-2c-ekranlar-design.md` (durum → ekran tablosu aynen) ve bugünkü React kodu (`arayuz/istemci/src/*`, silinene dek başvuru). Önceki kararlar: `docs/superpowers/plans/plan-2a-kararlar.md`, `plan-2c-kararlar.md`. Ajan modelleri sözleşmesi: 2b spec'i (`.claude/worktrees/plan-2b-9ef509/docs/superpowers/specs/2026-11-23-plan-2b-gercek-ajan-design.md` §"Model seçimi ve HTTP").

**Plan kararları (spec boşlukları; kullanıcı aksini söyleyebilir):**
- **Duman kipi:** uygulama varsayılan olarak `<depo>/motor.sh arayuz`'u çalıştırır (gerçek motor). Ortamda `STUDYO_SUNUCU=duman` **ve** `ARAYUZ_TEST=1` **ve** `UV_OFFLINE=1` varsa onun yerine `npm --prefix <depo>/arayuz run duman:sunucu` (sahte `tara/topla/seslendir/…`, `karmaCalistirici`); başka değer ya da eksik koşul → açılamadı ekranı. Başka komut verilemez.
- **Sahipsiz süreç:** alt süreç `masaustu/sunucu-bekcisi.sh` üzerinden, kendi süreç grubunda başlar; uygulama çökerse bekçi stdin'in kapanmasını görüp gruba SIGTERM yollar. Normal çıkış: gruba SIGINT → 8 sn → SIGTERM → 3 sn → SIGKILL.
- **Çerez:** `URLSession` çerez deposu kapalı; istemci `Set-Cookie`'deki değeri yalnız kendi belleğinde tutar ve `Cookie` başlığını kendisi ekler. Video için aynı değerden bellek içi `HTTPCookie` (`AVURLAssetHTTPCookiesKey`); görseller `Istemci.medya` ile `Data` olarak.
- **Metin onayı kapısı:** iki onay kutusu. "Metni okudum" her zaman gerekli (bilinmiyor iddia varsa etiket sayıyı söyler; 2c'deki "bilinmiyor" ara onayının yerini alır). "Uyarıyı gördüm" yalnız `metin_uyarilari` dolu **ve** metin uyarıların üretildiği son gönderilen metinle aynıyken görünür ve gerekir; `uyarilari_kabul: true` yalnız o zaman gider. Metin, taslak sha'sı ya da `guncelleme` değişince iki kutu da sıfırlanır.
- **Tür seçimi:** tür kartı tek seçim yapar, POST'u "Taramayı başlat" (birincil) gönderir. **Konu:** kart tıklaması yalnız seçer; tek "Bu konuyla devam" düğmesi seçili, tıklanabilir konuyu gönderir.
- **Çıkış sorusu:** `durum.sira.calisan != nil` ya da `bekleyenler` içinde `yaz:` ile başlamayan bir giriş varsa sorulur (`yaz:` girişleri sunucu kapanışında düşürülmez). Durum hiç okunmadıysa sorulmaz.
- **CSP (statik kaldırılınca):** `default-src 'none'; frame-ancestors 'none'`; `?b` no-store koşulu kalkar, `/api/*` no-store kalır.
- **Ajan modelleri:** fikstür ve kod `asama_adlari`'nı `{aşama: görünen ad}` nesnesi, `gecerli`'yi `{aşama: model kimliği}` sayar (`gecerli` çözülemezse yok sayılır). Aşama listesi yalnız `asama_adlari`'ndan; sıra = görünen ada göre `tr` yerel ayarlı karşılaştırma (JSON nesne sırası Swift'te korunmaz). 404 → bölüm gizli.
- **Çocuk ortamı:** PATH sabit `<HOME>/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin` (Finder'dan açılan uygulamanın PATH'i `npm`'i bulmaz; `motorOrtami` listesiyle uyumlu). Geçirilenler: spec listesi + `HOME USER LOGNAME LANG LC_ALL TMPDIR UV_CACHE_DIR GTA6_TRANSKRIPT GTA6_WHISPER_MODEL GTA6_WHISPER_CPU`; yalnız duman kipinde ayrıca `DUMAN_KILITLE_SN`. Başka hiçbir değişken geçmez.
- **Ayar önceliği:** ortam (`ARAYUZ_AJAN`, `ARAYUZ_SENARYO`, `ARAYUZ_PORT`) > `UserDefaults` > varsayılan (`sahte`, `<depo>/arayuz/test/kayitlar`, `4317`). Ayar değişikliği bir sonraki açılışta geçerli (Ayarlar bunu yazar; sunucuyu yeniden başlatmak süren işi iptal ederdi).
- **Depo yolu:** `Info.plist > StudyoDepo` (paketlenirken yazılır); yoksa `STUDYO_DEPO`; ikisi de yoksa açılamadı ekranı.
- **Derleme çıktısı:** `${STUDYO_CIKTI:-$HOME/Library/Caches/shorts-studyo/<depo yolunun sha1'inin ilk 12 hanesi>}`; içinde `build/` (SwiftPM `--scratch-path`) ve `Shorts Stüdyo.app`. Her çalışma ağacı kendi dizinini alır.
- **Bayatlık:** `paketle.sh` `masaustu/` altındaki izlenen kaynakların (`Package.swift`, `Sources/**`, `*.sh`, `Ornekler/**`) sıralı sha256 özetini `.app/Contents/Resources/kaynak-ozeti`'ne yazar; `--guncel-mi` bunu karşılaştırır.
- **Önizleme aracı:** `ShortsStudyo --onizleme <ekran> <cikti.png>` fikstürle bir ekranı `ImageRenderer` ile PNG'ye çizer (alt ajan denetçileri görünümü böyle görür). Sunucu başlatmaz.
- **Üretim ilerlemesi:** "adım n / N" — N görünen adım sayısı (hazırlıkta 3, üretimde 12); n ilk `suruyor`, yoksa ilk `hata`, yoksa ilk `bekliyor` adımın sırası; bitti işte N/N.
- **Sunucu açılamadı sınıflandırması:** stderr `.arayuz.kilitli` içeriyorsa kilit (yeniden deneme yok); `zaten çalışıyor` / `zaten açık` → "başka bir Shorts Stüdyo ya da `./motor.sh arayuz` açık; onu kapat"; `kullanımda` → "Ayarlar'dan başka port seç"; diğerleri genel. Belirteç satırı 60 sn içinde gelmezse "sunucu 60 sn içinde açılmadı".
- **`motor.sh arayuz` açıkken iletisi:** derleme adımı kalkınca "arayuz zaten açık (pid N)" olur (Python testi uyarlanır); aynı denetim `motor.sh masaustu`'da derlemeyi engeller, yalnız açar.

**Bu planda bilerek olmayanlar:** gerçek ajan seçeneği (2b birleşince), galeri/todolar (soluk satır), açık tema, imzalama, otomatik güncelleme, Xcode projesi.

## Global Constraints

- AGENTS.md: yükleme yok, mesaj yok, zamanlayıcı yok, push yok. `./motor.sh onayla` yalnız geçici köklerde (testler, duman). `bin/kontrol.py` değişmez. Commit'e `kuyruk/ONAY.md`, `isler/`, `inceleme/`, `kesif/`, `.superpowers/` girmez (`git add` her zaman açık yollarla).
- Testler gerçek `isler/ kuyruk/ inceleme/ kesif/ islenen.jsonl`'a dokunmaz; ağ ve ücretli çağrı yok (`ARAYUZ_TEST=1`, `UV_OFFLINE=1`).
- Swift: `// swift-tools-version: 6.0`, `platforms: [.macOS(.v14)]`, `swiftLanguageModes: [.v5]`; test çerçevesi **Swift Testing** (`import Testing`, `@Test`, `#expect`); dış bağımlılık yok.
- Swift derleme/test **her zaman** `--scratch-path "$(masaustu/paketle.sh --derleme-yolu)"` ile (bu toolchain'de `--build-path` yok; `masaustu/.build` asla oluşmamalı). Testler tek giriş noktasıyla: `masaustu/paketle.sh --test [swift test argümanları…]` (= `swift test --package-path masaustu --scratch-path <derleme yolu> "$@"`); planda `$ST` bu komut demektir.
- Çekirdek dikişleri (bütün görevler aynı): HTTP → `URLSessionConfiguration` enjeksiyonu (testte `protocolClasses = [SahteProtokol.self]`); saat → `uyu: @Sendable (Duration) async -> Void` ve gerekirse `simdi: @Sendable () -> ContinuousClock.Instant`; süreç → `SunucuKomutu`; API → `StudyoAPI` protokolü (testte `SahteAPI`).
- Gözlemlenebilir modeller `@MainActor @Observable final class`; görünümler karar vermez (kapı etkinliği, etiket, ekran seçimi çekirdekten gelir).
- JSON: `JSONDecoder()`/`JSONEncoder()` varsayılan anahtar stratejisiyle; snake_case alanlar açık `CodingKeys` ile (`convertFromSnakeCase` sözlük anahtarlarını da bozar: `metin_denetle`).
- Belirteç ve çerez değeri asla diske, `UserDefaults`'a, Anahtarlık'a, günlüğe, `print`'e, hata iletisine ya da ekrana girmez; belirteç satırı hiçbir halkada tutulmaz.
- Ajan metni yalnız düz `Text(verbatim:)` / `TextEditor`; `AttributedString(markdown:)`, `Text(LocalizedStringKey)` ile ajan metni, HTML yok.
- Her POST: `X-Arayuz: 1`, `Content-Type: application/json`, gövde JSON (boşsa `{}`). Sunucu hatası her zaman görünür iletidir (sunucunun `hata` metni); 2xx olmayan ya da çözülemeyen yanıt asla başarı sayılmaz.
- Kapılar: ⌘K, menü ve klavye kısayolları konu onayı / metin onayı / üretim başlatamaz; yalnız gezinir.
- Renk yalnız `Tema.swift`'ten: zemin `#0A0A0B`, kenar `#060607` (+ `.sidebar` görsel efekt), yüzey `#111113`, çizgi `#202023`, gümüş geçiş `#F4F4F5 → #C4C4C9`, metin `#E4E4E7` / ikincil `#7C7C84` / soluk `#5C5C63`, seçili çerçeve `#A1A1AA`, hata `#E5484D` (yalnız hata, kilit, uyarı işareti). Yalnız koyu görünüm.
- İşaretler: ● kanıt var / bitti-iyi, ◌ bilinmiyor / bekliyor, ◐ sürüyor, ✓ tamam, ○ henüz değil, ✕ hata (kırmızı); her işaretin metin erişilebilirlik etiketi var.
- Adım adları (2c): onay "Konu onayı", topla "İndirme ve döküm", metin "Metin", seslendir "Seslendirme", sik "Sessizlik kırpma", zaman "Zamanlama", muzik "Geçici müzik", kurgu "Kurgu", kur "Render", kontrol "Kontrol", paket "Paket", temizlik "Temizlik".
- Kilit perdesi iletisi: `isler/.arayuz.kilitli dosyasını incele, sil, sonra aç`; hiçbir ileti "yeniden başlat" demez. Disk eşiği `disk_bos_gb < 2`.
- Yoklama: `GET /api/durum` 3 sn'de bir, aynı anda tek istek, 10 sn zaman aşımı. SSE: ham bayttan ayrıştırma, `?sonra=<son sira>` ile sürdürme, geri çekilme 1→2→4…≤30 sn, en çok 500 olay, seçili kayıt başına tek akış.
- Sunucu çalışırken (duman dahil) depo içinde dosya düzenleme ya da derleme yok (bütünlük kapısı kalıcı kilitler).
- Çalışma ağacı önkoşulu (ana oturum bir kez): `npm --prefix arayuz ci` (bu ağaçta `node_modules` yok). Python testleri: `UV_OFFLINE=1 uv run --with pytest --with pillow --with numpy pytest tests/ -q`. Bigfoot: `MOTOR_ISLER=/Users/berkay/Developer/gta6-easteregg-shorts/isler ./motor.sh kontrol bigfoot` (bu ağaçta `isler/` yok).
- Commit iletileri Türkçe, son satır: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Uygulama çöker ya da zorla kapatılır** (Etkinlik Monitörü, `kill -9`) → arkada Node kalmamalı, bir sonraki açılış "zaten çalışıyor" dememeli. *(Görev 5: `cokme_bekci_grubu_sonlandirir`)*
2. **Sunucu açıkken ikinci kez açma / `./motor.sh masaustu` yeniden** → ikinci örnek açılmaz, mevcut pencere öne gelir; derleme yapılmaz. *(Görev 11: `test_masaustu_acikken_derlemez`; tek örnek LaunchServices'ten)*
3. **Metin onayında yazarken sunucu taslağı değişir ya da 409 döner** → düzenleme kaybolmaz, iki sürüm yan yana, eski sha gönderilmez, kutular sıfırlanır. *(Görev 8: `cakisma_eski_sha_gondermez`, `sha_degisince_kutular_sifirlanir`)*
4. **Ajan kaynaklı bağlantı/kimlik bozuk** (`javascript:`, boşluklu, 11 karakter olmayan video kimliği) → düz metin, küçük resim yok, tıklanmaz. *(Görev 6: `guvenli_baglanti_yalniz_https`, `kucuk_resim_yalniz_11_karakter`)*
5. **Sunucu çalışırken düşer** (node çöker, port alınır) → "sunucuya ulaşılamıyor" değil, stderr kuyruğuyla "Sunucu durdu" + Yeniden dene; hiçbir POST başarı göstermez. *(Görev 5: `erken_cikis_stderr_kuyrugu`; Görev 10: `hazirken_cikti_durdu`)*

## Davranış eşlemesi (React testi → Swift)

| React test dosyası | Swift karşılığı |
|---|---|
| `api.test.tsx` | Görev 3 `IstemciTestleri` |
| `olaylar.test.ts` | Görev 4 `OlayAkisiTestleri` (3. akışın eskiyi kapatması düştü: tek akış tasarımı) |
| `kabuk.test.tsx` | Görev 6 `EtiketTestleri`, Görev 7 `StudyoModeliTestleri`; rota testleri düştü (hash yönlendirme yok, `Rota` enum) |
| `kayitlar.test.tsx` | Görev 7 `KayitYukleyiciTestleri` |
| `ekran-sec`, `uretim-durumu`, `guvenli`, `metin-araclari` | Görev 6 `KuralTestleri`, `MetinAraclariTestleri` |
| `yeni-kesif`, `konu-kartlari` | Görev 6 `YeniKesifGorunumuTestleri`, `KonuSecimiTestleri` |
| `metin-onayi.test.tsx` | Görev 8 `MetinOnayiDurumuTestleri` |
| `uretim.test.tsx`, `bitti.test.tsx` | Görev 6 `KuralTestleri` (şerit, ilerleme), Görev 14 pano/Finder (elle) |
| `kaynak.test.ts` (dangerouslySetInnerHTML araması) | Görev 16 `test_kaynakta_markdown_yorumu_yok` (Swift kaynağında `AttributedString(markdown` ve `LocalizedStringKey(` araması) |

---

### Task 1: Sunucu — `POST /api/oturum`

**Files:**
- Modify: `arayuz/src/sunucu.ts` (`/api/*` ara katmanı, yeni uç), `arayuz/test/sunucu.test.ts`, `arayuz/test/uctan-uca.test.ts:59-70` (`oturumAc` POST'a geçer), `arayuz/README.md` (Güvenlik modeli: native oturum satırı)

**Interfaces:**
- Produces: `POST /api/oturum` gövde `{"belirtec": string}` (`z.strictObject`) → 200 `{"oturum": true}` + `Set-Cookie: arayuz_oturum=<c>; HttpOnly; SameSite=Strict; Path=/`; yanlış/kullanılmış belirteç 403 `{"hata":"geçersiz ya da kullanılmış belirteç"}` (Set-Cookie yok). Çerez istemez, kilitliyken 423 vermez; Host/Origin/Sec-Fetch-Site, `X-Arayuz: 1` (yoksa 403), `application/json` (yoksa 400), 64 KB sınırı aynen. İstisna yalnız `POST` + yol tam `/api/oturum`; başka yöntem normal kurala düşer (çerezsiz 403, HEAD 405). `GET /?b=` bu görevde kalır (React hâlâ kullanıyor); ikisi aynı tek kullanımlık belirteci paylaşır.

- [ ] **Step 1: Düşen testler** (`sunucu.test.ts`, yeni `describe("native oturum")`, taze `Oturum` ile):
  - `oturum_post_cerez_verir`: `post("/api/oturum", {belirtec: TOKEN}, {cerez: null})` → 200, gövde `{oturum: true}`, `set-cookie` = `arayuz_oturum=${CEREZ}; HttpOnly; SameSite=Strict; Path=/`, `cache-control` = `no-store`; sonra o çerezle `/api/durum` 200.
  - `oturum_ikinci_kullanim_403`: ikinci POST 403, `set-cookie` null; `/?b=TOKEN` de 403 (paylaşılan belirteç).
  - `oturum_yanlis_host_origin_harcamaz`: `host: "evil.example"` → 403, `Origin: http://evil.example` → 403, `Sec-Fetch-Site: cross-site` → 403; ardından doğru istek 200.
  - `oturum_xarayuz_ve_json_sart`: `xarayuz: false` → 403; `tur: "text/plain"` → 400; `{belirtec: TOKEN, fazla: 1}` → 400; hiçbiri belirteci harcamaz (sonra 200).
  - `oturum_kilitliyken_acilir`: `kilitli = true` → 200 ve çerez; aynı çerezle `POST /api/kesif` 423.
  - `oturum_get_ve_head_istisna_degil`: `GET /api/oturum` çerezsiz 403; `HEAD /api/oturum` çerezle 405.
  - `sirlar` testine ekle: oturum yanıt gövdesi belirteci ve çerezi içermez.
- [ ] **Step 2:** `npm --prefix arayuz test -- --project sunucu test/sunucu.test.ts` → yeni testler FAIL.
- [ ] **Step 3:** `/api/*` ara katmanında çerez denetiminden önce istisna; `app.post("/api/oturum")` `govdeOku(c, OturumGirdisi)` + `b.oturum.degistir`. `uctan-uca.test.ts` `oturumAc`'ı `POST /api/oturum`'a çevir (200 ve aynı `Set-Cookie` deseni).
- [ ] **Step 4:** `npm --prefix arayuz test` ve `npm --prefix arayuz run denetle` → PASS.
- [ ] **Step 5: Commit** `feat(arayuz): native oturum için POST /api/oturum`

### Task 2: Swift paket iskeleti, API modelleri, fikstürler, korunan kök

**Files:**
- Create: `masaustu/Package.swift`, `masaustu/paketle.sh` (bu görevde yalnız `--derleme-yolu` ve `--uygulama-yolu`), `masaustu/Sources/StudyoCekirdek/Modeller.swift`, `masaustu/Sources/ShortsStudyo/ShortsStudyoUygulamasi.swift` (boş pencereli `@main`), `masaustu/Ornekler/{durum,turler,kesif-tur-bekliyor,kesif-konu-bekliyor,is-metin-onayi,is-uretim,is-bitti,ajan-modeller,hata-423}.json`, `masaustu/Ornekler/olaylar.sse`, `masaustu/Tests/StudyoCekirdekTests/{Yardimci,ModelTestleri}.swift`
- Modify: `arayuz/src/butunluk.ts:48` (`DEPO_GORELI`'ye `"masaustu"`), `arayuz/test/butunluk.test.ts` (korunan yol listeleri), `.gitignore` (`masaustu/.build/`, `masaustu/.swiftpm/`)

**Interfaces:**
- Produces (`StudyoCekirdek`, hepsi `public struct …: Codable, Equatable, Sendable`, alan adları camelCase, JSON adları `arayuz/src/tipler.ts` ve `sunucu.ts` ile birebir):
  - `Oyun{ad, kisaAd, takmaAdlar:[String], yayinci:String?}`; `Video{id, url, baslik, kanal, kanalKimligi:String?, sure:Double?}`
  - `enum KesifDurumu: String { calisiyor, oyunBekliyor="oyun_bekliyor", turBekliyor="tur_bekliyor", taraniyor, konuBekliyor="konu_bekliyor", hata }`
  - `Konu{aday, baslik, aciklama, videolar, ekKaynaklar, videoKaynak:Int, tiklanabilir, nedenTiklanamaz:String?, surprizbozan, onerilen}`
  - `Kesif{kimlik, girdi, durum, oyun:Oyun?, belirsiz:[Belirsiz{ad,aciklama}], turler:[KesifTuru{anahtar,ad,aciklama,kilitli}], secilenTur:String?, konular, reddedilen:[Reddedilen{baslik,neden}], oturum:String?, hata:String?, olusturma}`
  - `enum Asama: String { hazirlik, metinOnayi="metin_onayi", uretim, bitti }`; `enum IsDurumu: String { sirada, calisiyor, bekliyor, bitti, hata, goruntuYetersiz="goruntu_yetersiz", durduruldu, yarida }`; `enum Adim: String, CaseIterable, CodingKeyRepresentable` (12 adım, `ADIMLAR` sırası); `enum AdimDurumu: String { bekliyor, suruyor, bitti, hata }`
  - `IsKaydi{aday, oyun, tur, baslik, kartVideolari:[String]?, kesif, asama, durum, adimlar:[Adim:AdimDurumu], onayliMetinSha, cekimlerSha:String?, metinUyarilari:[MetinUyarisi{cumle,neden}], geriDonusNedeni:String?, kareUyarilari:[KareUyarisi{zaman:Double,neden}], oturum:String?, kontrolTuru:Int, tukendi:Bool?, sonRed:String?, hata:IsHatasi{adim:Adim?, ileti}?, olusturma, guncelleme, paket:String?, kurcalandi:Bool?}`
  - `MetinCiktisi{goruntuYetersiz:Neden{neden}?, metin, iddialar:[Iddia{iddia, kaynak:String?, zaman:Double?, durum:IddiaDurumu(kanit|bilinmiyor)}], kancaVaryantlari:[String]}`; `Taslak{cikti:MetinCiktisi, sha}`; `Yayin{basliklar, aciklama, sabitYorum}`
  - `IsYaniti{kayit, taslak:Taslak?, taslakOkunamadi:Bool?, onayliMetin:String?, kontrolRaporu:String?, ekranYazilari:[String], yayin:Yayin?}`
  - `DurumYaniti{kesifler:[KesifOzeti{kimlik,girdi,durum,oyun:Oyun?,olusturma}], isler:[IsOzeti{ad,aday,baslik,tur,oyun,kesif,asama,durum,guncelleme}], sira:Sira{calisan:String?, bekleyenler:[String]}, diskBosGb:Double, ajan:String, kilitli:Bool, kilitNedeni:String?}`
  - `enum OlayTuru: String { adim, ajan, motor, durum, kapi, hata }`; `Olay{sira:Int, zaman, tur, adim:Adim?, ileti}`; `TurBilgisi{anahtar, ad, aciklama, uretilebilir}`; `HataGovdesi{hata}`
  - `AjanModelleri{modeller:[ModelSecenegi{kimlik,ad}], genel:String, asamalar:[String:String?], asamaAdlari:[String:String], gecerli:[String:String]?}` (`gecerli` özel `init(from:)` ile hoşgörülü: çözülemezse nil)
  - `enum StudyoJSON { static func coz<T: Decodable>(_: T.Type, _ veri: Data) throws -> T; static func kodla<T: Encodable>(_: T) throws -> Data }` (kodlayıcı `.sortedKeys`)
  - Test yardımcısı: `func ornek(_ ad: String) -> Data` (`#filePath`'ten `masaustu/Ornekler/<ad>`).
- Produces (betik): `masaustu/paketle.sh --derleme-yolu` → `<cikti>/build`, `--uygulama-yolu` → `<cikti>/Shorts Stüdyo.app`, `--test [arg…]` → `swift test --package-path <depo>/masaustu --scratch-path <cikti>/build "$@"` (Plan kararları: çıktı dizini); depo yolu = betiğin iki üstü (`cd "$(dirname "$0")/.." && pwd -P`).

- [ ] **Step 1: Fikstürleri yaz.** `tipler.ts`/`sunucu.ts` biçiminde, RDR2 "gizem" örneği: `kesif-konu-bekliyor` 3 konu (biri tıklanabilir, biri `neden_tiklanamaz` dolu, biri `videolar[0].id = "kötü id"` ve `ek_kaynaklar` içinde `javascript:alert(1)`), 1 `reddedilen`; `is-metin-onayi` `taslak` (3 kanca, 1 `bilinmiyor` iddia), 1 `metin_uyarilari`, `geri_donus_nedeni` dolu; `is-uretim` `calisiyor`+`uretim`, `kur` `suruyor`; `is-bitti` `paket`, `yayin`, 2 `ekran_yazilari`, `kontrol_raporu`; `ajan-modeller` 3 model (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`), `genel: "claude-opus-5-5"`, 8 aşama `tur, konu, metin, metin_duzelt, metin_denetle, kurgu, kurgu_duzelt, kurgu_bak` (`kurgu_bak` → "Son bakış"), `asamalar` içinde biri model, diğerleri `null`; `olaylar.sse`: `: kalp atışı` yorumu, 3 `id/event: olay/data` bloğu, biri `\r\n` satır sonlu.
- [ ] **Step 2: Düşen testler** (`ModelTestleri`): her JSON fikstürü kendi türüne çözülür (`durum.json` → `DurumYaniti` vb.) ve seçili alanlar eşit (`kesif.konular[1].nedenTiklanamaz != nil`, `is.kayit.adimlar[.kur] == .suruyor`, `ajan.asamaAdlari["kurgu_bak"] == "Son bakış"`, `ajan.asamalar["metin"] == .some(nil)`); `asamalar_null_kodlanir`: `StudyoJSON.kodla(["metin": String?.none])` → `{"metin":null}`; `bilinmeyen_alan_yok_sayilir`; `gecerli_bozuksa_nil`. TS tarafı: `butunluk.test.ts` "depoKorunanlari…" testine `masaustu` (var olunca listede) ekle.
- [ ] **Step 3:** `masaustu/paketle.sh --test` → derleme hatası/FAIL; `npm --prefix arayuz test -- test/butunluk.test.ts` → FAIL.
- [ ] **Step 4:** Modelleri, `Package.swift`'i, boş `@main` uygulamasını, `paketle.sh` yollarını, `DEPO_GORELI` ve `.gitignore`'u yaz.
- [ ] **Step 5:** İki komut PASS; `ls masaustu/.build` → yok; `swift build --package-path masaustu --scratch-path "$(masaustu/paketle.sh --derleme-yolu)"` → 0.
- [ ] **Step 6: Commit** `feat(masaustu): Swift paketi, API modelleri, fikstürler; masaustu korunan kök`

### Task 3: HTTP istemcisi

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/Istemci.swift`, `masaustu/Tests/StudyoCekirdekTests/{SahteProtokol,IstemciTestleri}.swift`

**Interfaces:**
- Consumes: Görev 2 modelleri, `StudyoJSON`.
- Produces:
  - `public enum ApiSonuc<T: Sendable>: Sendable { case tamam(durum: Int, veri: T); case hata(durum: Int, ileti: String) }` + `var veri: T?`, `var hataIletisi: String?`
  - `public enum MedyaAnahtari: String { video, paylas, kareler, kanca }`; `public struct Bos: Decodable, Sendable {}` (`{"oturum":true}` gövdesi içeriği okunmaz); `public struct IptalYaniti: Codable, Equatable, Sendable { iptal: Bool }`
  - `public protocol StudyoAPI: Sendable` — aşağıdaki yöntemlerin tamamı (modeller ve testler bu protokole bağlanır).
  - `public final class Istemci: StudyoAPI, @unchecked Sendable` — `init(taban: URL, yapilandirma: URLSessionConfiguration = .ephemeral)`; yöntemler (hepsi `async -> ApiSonuc<…>`): `oturumAc(belirtec:) -> Bos`, `durum() -> DurumYaniti`, `turler() -> [TurBilgisi]`, `kesifBaslat(oyunAdi:) -> Kesif`, `kesifOku(kimlik:) -> Kesif`, `oyunSec(kimlik:ad:) -> Kesif`, `turSec(kimlik:anahtar:) -> Kesif`, `konuSec(kimlik:aday:) -> IsKaydi`, `kesifIptal(kimlik:) -> IptalYaniti{iptal}`, `isOku(ad:) -> IsYaniti`, `metinDuzelt(ad:not:) -> IsKaydi`, `metinOnayla(ad:metin:taslakSha:uyarilariKabul:) -> IsKaydi`, `durdur(ad:) -> IsKaydi`, `surdur(ad:) -> IsKaydi`, `medya(ad:anahtar:) -> Data`, `ajanModelleri() -> AjanModelleri`, `ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) -> AjanModelleri`; ayrıca `olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest`, `medyaURL(ad:anahtar:) -> URL`, `medyaCerezi() -> HTTPCookie?`, `public enum OlayYolu { case kesif(String), isKaydi(String) }`.
  - Sabit iletiler: `Istemci.ULASILAMIYOR = "sunucuya ulaşılamıyor"`, `OTURUM_YOK = "oturum yok: uygulamayı kapatıp yeniden aç"`, `COZULEMEDI = "sunucu yanıtı çözülemedi"`, `GECERSIZ_AD = "geçersiz ad"`.

- [ ] **Step 1: Düşen testler** (`SahteProtokol`: kayıtlı yanıtlar + gelen istekleri saklayan `URLProtocol`):
  - `post_basliklari`: `metinOnayla(ad:"x-1", metin:"m", taslakSha:"s", uyarilariKabul:false)` → yöntem POST, yol `/api/is/x-1/metin-onayla`, `X-Arayuz: 1`, `Content-Type: application/json`, gövde tam `{"metin":"m","taslak_sha":"s"}`; `uyarilariKabul:true` → gövdeye `"uyarilari_kabul":true`.
  - `bos_post_govdesi`: `durdur` gövdesi `{}`.
  - `oturum_cerezi_bellekte`: `oturumAc` yanıtındaki `Set-Cookie: arayuz_oturum=<64 hex>; HttpOnly…` sonrası `durum()` isteği `Cookie: arayuz_oturum=<aynı>` taşır; `HTTPCookieStorage.shared.cookies` içinde 127.0.0.1 çerezi yok; `oturumAc` gövdesi `{"belirtec":"…"}`.
  - `hata_govdesi_gorunur`: 423 `hata-423.json` → `.hata(423, <metin>)`; `json_olmayan_hata` 500 düz metin → `.hata(500, "sunucu hatası (500)")`; `ag_hatasi` → `.hata(0, ULASILAMIYOR)`; `oturum_gerekli_403` → `.hata(403, OTURUM_YOK)`; başka 403 metni aynen geçer.
  - `cozulemeyen_2xx_basari_degil`: 200 `{"x":1}` → `.hata(200, COZULEMEDI)`.
  - `gecersiz_ad_istek_atmaz`: `isOku(ad:"../x")` → `.hata(400, GECERSIZ_AD)`, istek sayısı 0 (desen `^[a-z0-9][a-z0-9-]{0,63}$`).
  - `ajan_modelleri_kismi_govde`: `ajanModelleriKaydet(genel:nil, asamalar:["metin": nil])` → gövde `{"asamalar":{"metin":null}}`.
  - `olay_istegi`: `olayIstegi(.isKaydi("x"), sonra: 7)` URL'si `/api/is/x/olaylar?sonra=7`, `Cookie` başlığı var, `timeoutInterval == 45`; normal isteklerde 10.
- [ ] **Step 2:** `$ST --filter IstemciTestleri` → FAIL.
- [ ] **Step 3:** Uygula. Yapılandırma: `httpCookieAcceptPolicy = .never`, `httpShouldSetCookies = false`, `httpCookieStorage = nil`, `urlCache = nil`, `requestCachePolicy = .reloadIgnoringLocalCacheData`. `medyaCerezi()`: domain `127.0.0.1`, path `/`, yalnız bellek.
- [ ] **Step 4:** PASS. **Step 5: Commit** `feat(masaustu): HTTP istemcisi, bellek içi oturum çerezi`

### Task 4: SSE ayrıştırıcı ve sürdürülen olay akışı

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/OlayAkisi.swift`, `masaustu/Tests/StudyoCekirdekTests/{SSETestleri,OlayAkisiTestleri}.swift`

**Interfaces:**
- Consumes: `Olay`, `Istemci.olayIstegi`, `OlayYolu`.
- Produces:
  - `public struct SSEOlayi: Equatable { id: String?; olay: String; veri: String }`
  - `public struct SSEAyristirici { public init(); public mutating func besle(_ baytlar: some Sequence<UInt8>) -> [SSEOlayi] }` — satır sonu `\n`, `\r\n`, `\r` (parçalar arasında bölünmüş `\r\n` dahil); boş satır olayı yollar (veri boşsa yollamaz); `:` yorum; `alan: değer` tek baştaki boşluk atılır; çok satırlı `data` `\n` ile birleşir; `event` yoksa `"message"`; bölünmüş çok baytlı UTF-8 satır sonuna dek tamponda.
  - `public protocol OlayKaynagi: Sendable { func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> }` + `public struct URLOlayKaynagi: OlayKaynagi` (`Istemci` + `OlayYolu`; `URLSession.bytes(for:)`, 200 değilse hata fırlatır; **`.lines` kullanılmaz**, baytlar parça parça verilir).
  - `@MainActor @Observable public final class OlayAkisi { init(kaynak: OlayKaynagi, uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }); private(set) var olaylar: [Olay]; private(set) var bagli: Bool; var yeniOlay: ((Olay) -> Void)?; func baslat(); func durdur() }` — yalnız `olay == "olay"` blokları `Olay`'a çözülür; `sira` yinelenirse atılır; son 500 tutulur; yeniden bağlanmada `sonra = en büyük sira`; geri çekilme 1, 2, 4, 8, 16, 30, 30… sn, başarılı açılışta 1'e döner; `durdur` sonrası olay yok.

- [ ] **Step 1: Düşen testler:**
  - `SSETestleri`: `olaylar.sse` tek parça ve 1'er bayt beslemede aynı 3 olay; `crlf_parca_siniri` (`"data: a\r"` + `"\n\r\n"` → tek olay `a`); `yorum_ve_bos_veri_olay_degil`; `cok_satirli_data` (`data: a\ndata: b\n\n` → `"a\nb"`); `utf8_bolunmus` ("ğ" baytları iki parçada).
  - `OlayAkisiTestleri` (sahte kaynak: parçaları verip hata fırlatır, `ac` çağrılarının `sonra` değerlerini kaydeder; `uyu` süreleri kaydeder, beklemez): `yeniden_baglanir_sonra_ile` (ilk `sonra: 0`, ikinci `sonra: 3`); `geri_cekilme_30_ustu_olmaz` (`[1,2,4,8,16,30,30]` sn); `basarili_acilis_geri_cekilmeyi_sifirlar`; `yinelenen_sira_ayiklanir`; `en_cok_500_olay`; `durdur_sonrasi_olay_yok`; `bagli_durumu` (açılışta true, hatada false).
- [ ] **Step 2:** `$ST --filter "SSETestleri|OlayAkisiTestleri"` → FAIL. **Step 3:** Uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(masaustu): SSE ayrıştırıcı ve sürdürülen olay akışı`

### Task 5: Sunucu süreci, bekçi, belirteç satırı, çocuk ortamı, ayarlar

**Files:**
- Create: `masaustu/sunucu-bekcisi.sh`, `masaustu/Sources/StudyoCekirdek/{SunucuSureci,BelirtecSatiri,CocukOrtami,StudyoAyarlari}.swift`, `masaustu/Tests/StudyoCekirdekTests/{BelirtecSatiriTestleri,CocukOrtamiTestleri,SunucuSureciTestleri}.swift`, `masaustu/Tests/StudyoCekirdekTests/Sahte/{sahte-sunucu.sh,torun-tutan-sunucu.sh}`

**Interfaces:**
- Produces:
  - `public func belirtecSatiriCoz(_ satir: String) -> (port: Int, belirtec: String)?` — desen tam satır `^http://127\.0\.0\.1:(\d{1,5})/\?b=([0-9a-f]{64})$`, port 1–65535.
  - `public struct StudyoAyarlari { var ajanKipi: String; var senaryoDizini: String?; var port: Int?; static func oku(_ d: UserDefaults) -> Self; func yaz(_ d: UserDefaults) }` — anahtarlar `studyo.ajanKipi`, `studyo.senaryoDizini`, `studyo.port`.
  - `public enum SunucuKipi { case motor, duman }` ve `public func sunucuKipiCoz(_ ortam: [String: String]) -> Result<SunucuKipi, AcilisHatasi>` (Plan kararları: duman koşulları).
  - `public func cocukOrtami(surec: [String: String], ayarlar: StudyoAyarlari, depo: URL, ev: String, kip: SunucuKipi) -> [String: String]` (Plan kararları: liste, PATH, öncelik; `ARAYUZ_AJAN` varsayılan `sahte`, `ARAYUZ_SENARYO` varsayılan `<depo>/arayuz/test/kayitlar`, `ARAYUZ_PORT` varsayılan `4317`).
  - `public struct SunucuKomutu: Sendable { calistirilabilir: URL; argumanlar: [String]; ortam: [String: String]; dizin: URL; static func motor(depo:ortam:) -> Self; static func duman(depo:ortam:) -> Self }` — ikisi de `/bin/bash <depo>/masaustu/sunucu-bekcisi.sh <komut…>`; motor: `<depo>/motor.sh arayuz`; duman: `npm --prefix <depo>/arayuz run duman:sunucu`.
  - `public enum SunucuOlayi: Sendable { case hazir(port: Int, belirtec: String); case cikti(kod: Int32, stderrKuyrugu: [String]) }`
  - `public final class SunucuSureci: @unchecked Sendable { init(komut: SunucuKomutu, acilisSiniri: Duration = .seconds(60)); func baslat() -> AsyncStream<SunucuOlayi>; func durdur() async; var pgid: pid_t? }`
  - `public struct AcilisHatasi: Equatable, Error { enum Tur { kilit, zatenAcik, portKullanimda, zamanAsimi, depoYok, dumanKosulu, diger }; tur; ileti: String; satirlar: [String]; var yenidenDenenebilir: Bool { tur != .kilit } }` ve `public func acilisHatasiSiniflandir(kod: Int32, stderr: [String]) -> AcilisHatasi` (Plan kararları: sınıflandırma).
  - Bekçi sözleşmesi (`/bin/bash` 3.2; `wait -n` yok): `sunucu-bekcisi.sh <komut> [arg…]` komutu arka planda stdin'i `/dev/null` olarak çalıştırır; kendi stdin'ini (uygulamanın borusu) açık tanımlayıcıyla (`exec 3<&0`; arka plan işlerinin varsayılan stdin'i `/dev/null`dır) okuyan bir izleyici başlatır; stdin EOF → `kill -TERM -- -$$` (bekçi grup lideridir); çocuk kendiliğinden biterse izleyiciyi temizler ve çocuğun çıkış koduyla çıkar. Arka plan işlerinde SIGINT kalıtımla yok sayılır (denendi: `&` ile başlatılan bash çocuğu `trap … INT`'i hiç almaz, TERM'i alır); Node açılışta sinyal düzenlerini sıfırladığı için gerçek sunucu SIGINT'i yine işler, ama sözleşme ve sahte betikler SIGTERM'e dayanır.
- Süreç kuralları: `posix_spawn` + `POSIX_SPAWN_SETPGROUP` (pgid 0) + `POSIX_SPAWN_CLOEXEC_DEFAULT` + `POSIX_SPAWN_SETSIGDEF` (INT, TERM, PIPE varsayılana) + `POSIX_SPAWN_SETSIGMASK` (boş maske) — uygulama bu sinyalleri kendi için yok saydığından çocuğa kalıtılmamalı; stdin/stdout/stderr boruları; stdout ve stderr belirteç satırından **sonra da** sonuna dek boşaltılır. stdout satırları yalnız belirteç için taranır ve hiç tutulmaz; stderr son 50 satırı halkada (bekçi/npm/node iletileri). `durdur`: `kill(-pgid, SIGINT)` → grup boşalana dek (`kill(-pgid, 0) == ESRCH`, 100 ms yoklama) en çok 8 sn → `SIGTERM` 3 sn → `SIGKILL`; sonra stdin borusu kapanır. Uygulamanın kendisi `SIGPIPE`'ı yok sayar.

- [ ] **Step 1: Düşen testler:**
  - `BelirtecSatiriTestleri`: geçerli satır → `(4317, 64 hex)`; `"> arayuz@ basla"`, `"açılış: 0 iş…"`, `"geçici dizin: /tmp/x"`, sonda boşluk, 63/65 hex, büyük harf hex, `localhost`, port `0`/`70000` → nil.
  - `CocukOrtamiTestleri`: `surec`'te `GIZLI=1`, `CARTESIA_API_KEY=x`, `PATH=/tuhaf` varken çıktıda yoklar, `PATH` sabit dizedir; `MOTOR_ISLER` ve `UV_OFFLINE` aynen geçer; `DUMAN_KILITLE_SN` yalnız duman kipinde geçer; ortam `ARAYUZ_PORT=5000` ayardaki `4400`'ü yener; ikisi de yoksa `4317`, `ARAYUZ_AJAN=sahte`, senaryo `<depo>/arayuz/test/kayitlar`; `sunucuKipiCoz`: `STUDYO_SUNUCU=duman` + `ARAYUZ_TEST=1` + `UV_OFFLINE=1` → `.duman`; biri eksik → `.failure(.dumanKosulu)`; `STUDYO_SUNUCU=baska` → failure; yoksa `.motor`.
  - `acilis_siniflandirma`: stderr `["arayuz kilitli: /x/.arayuz.kilitli dosyasını incele, sil, sonra aç"]` → `.kilit`, `yenidenDenenebilir == false`; `"sunucu zaten çalışıyor (pid 9): …"` → `.zatenAcik`; `"port 4317 kullanımda; …"` → `.portKullanimda`; başka → `.diger`; hiçbir `ileti` "yeniden başlat" içermez.
  - `SunucuSureciTestleri` (sahte sunucu betikleri `SunucuKomutu` ile bekçi üstünden; gerçek Node yok):
    - `hazir_olayi_ve_belirtec_tutulmaz`: `sahte-sunucu.sh` npm başlığı + "açılış" + belirteç satırı yazar, sonra uyur → `.hazir(port:belirtec:)`; stderr halkası belirteci içermez.
    - `durdur_temiz_kapanis`: sahte sunucu `trap` ile SIGTERM'de bir işaret dosyası yazıp çıkar (bash arka plan işi SIGINT'i alamaz) → `durdur()` sonrası işaret var, `kill(-pgid,0)` ESRCH, ≤ 12 sn. Gerçek Node'un SIGINT'le temiz kapandığını (kilit dosyası silinir) Görev 15 doğrular.
    - `durdur_inatciyi_oldurur`: SIGINT/SIGTERM'i yok sayan sahte → `durdur()` en çok ~12 sn'de döner, grup boş.
    - `cokme_bekci_grubu_sonlandirir`: başlat, sonra yalnız stdin borusunu kapat (uygulama ölümü benzetimi) → 5 sn içinde grup boş.
    - `torun_grupta_olur`: `torun-tutan-sunucu.sh` aynı grupta bir `sleep` torunu bırakır → `durdur()` sonrası torun pid ölü.
    - `erken_cikis_stderr_kuyrugu`: stderr'e 60 satır yazıp `exit 1` → `.cikti(kod: 1, stderrKuyrugu.count == 50)` ve son satır aynen.
    - `acilis_zaman_asimi`: belirteç yazmayan sahte, `acilisSiniri: .seconds(1)` → `.cikti` ve süreç durdurulmuş.
- [ ] **Step 2:** `$ST --filter "BelirtecSatiri|CocukOrtami|SunucuSureci"` → FAIL. **Step 3:** Uygula (`chmod +x` betikler). **Step 4:** PASS; aynı filtreyi 3 kez yinele → kararlı.
- [ ] **Step 5: Commit** `feat(masaustu): sunucu süreci, bekçi, belirteç satırı, çocuk ortamı`

### Task 6: Etiketler, işaretler ve saf kurallar

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/{Etiketler,Kurallar,MetinAraclari,Guvenli}.swift`, `masaustu/Tests/StudyoCekirdekTests/{EtiketTestleri,KuralTestleri,YeniKesifGorunumuTestleri,KonuSecimiTestleri,MetinAraclariTestleri}.swift`

**Interfaces:**
- Consumes: Görev 2 modelleri, `AcilisHatasi` (Görev 5).
- Produces:
  - `public let ADIM_SIRASI: [Adim]`, `public func adimAdi(_: Adim) -> String`, `public let DISK_ESIGI_GB = 2.0`, `public let KILIT_PERDESI_ILETISI`, `public let CIKIS_SORUSU = "Üretim sürüyor; çıkarsan iş yarıda kalır. Yine de çık?"`
  - `public enum DurumIsareti: Equatable { kanit, bilinmiyor, suruyor, tamam, henuzDegil, hata; var sembol: String; var erisilebilirlik: String; var kirmizi: Bool }` (sembol ●◌◐✓○✕; etiketler "kanıt var", "bilinmiyor", "sürüyor", "tamam", "henüz değil", "hata"; `kirmizi` yalnız `hata`).
  - `kesifEtiketi(_: KesifDurumu) -> String`, `isEtiketi(durum: IsDurumu, asama: Asama) -> String` (React `metinler.ts` metinleri aynen), `kesifIsareti(_:) -> DurumIsareti` (calisiyor/taraniyor ◐, *_bekliyor ◌, hata ✕), `isIsareti(_: IsDurumu) -> DurumIsareti` (calisiyor ◐, sirada/bekliyor/durduruldu/yarida ◌, bitti ●, hata/goruntu_yetersiz ✕), `adimIsareti(_: AdimDurumu, hatali: Bool) -> DurumIsareti` (bitti ✓, suruyor ◐, bekliyor ○, hata ✕), `iddiaIsareti(_: IddiaDurumu)` (kanit ●, bilinmiyor ◌), `tarihBicimi(_ iso: String) -> String` (`tr_TR`, yerel saat; çözülemezse aynen).
  - `public enum Rota: Hashable { case yeni(oyun: String?), kesif(String), isKaydi(String) }`; `public enum EkranAdi { yeni, kesif, konu, metin, uretim, bitti }`; `ekranSec(rota:kesif:is:) -> EkranAdi` (React `ekran-sec.ts` aynen).
  - `public struct Serit: Equatable { enum Tur { hata, uyari, bilgi }; tur; metin; eylem: SeritEylemi? (.surdur | .yeniKesif); rapor: Bool }`; `uretimSeridi(_: IsKaydi) -> Serit?` (React `uretim-durumu.ts` aynen; kirmizi→hata, sari→uyari, gri→bilgi; kurcalandi önce); `gorunenAdimlar(_:) -> [Adim]`; `durdurulabilir(_:) -> Bool`; `uretimIlerlemesi(_: IsKaydi) -> (adim: Adim?, sira: Int, toplam: Int, oran: Double)` (Plan kararları).
  - `adimSeridiKonumu(rota:kesif:is:) -> Int` (0 Oyun · 1 Tür · 2 Konu · 3 Metin · 4 Üretim · 5 Video): yeni 0; keşif calisiyor/oyun_bekliyor 0, tur_bekliyor/taraniyor 1, konu_bekliyor 2, hata → oyun nil 0 / secilen_tur nil 1 / değilse 2; iş hazirlik/metin_onayi 3, uretim 4, bitti 5.
  - `public enum YeniKesifGorunumu: Equatable { giris, calisiyor(sirada: Bool), oyunSecimi([Belirsiz]), turSecimi(Oyun, [KesifTuru]), taraniyor(turAdi: String, sirada: Bool), iptalEdildi, hata(String) }` ve `yeniKesifGorunumu(kesif: Kesif?, sira: Sira?) -> YeniKesifGorunumu` (sırada = `bekleyenler` içinde `kesif:<kimlik>`; hata metni "iptal edildi" içeriyorsa `.iptalEdildi`; `konu_bekliyor` buraya düşmez); `araEtkin(metin:diskAz:kilitli:bekliyor:) -> Bool` (kırpılmış boş değil); `taramaEtkin(secilenTur: String?, turler:, kilitli:, bekliyor:) -> Bool` (seçili tür var ve kilitli değil).
  - `public struct KonuSecimi: Equatable { secili: String?; mutating func sec(_ konu: Konu); mutating func kesifGuncellendi(_ k: Kesif); func devamEtkin(kesif: Kesif, kilitli: Bool, diskAz: Bool, bekliyor: Bool) -> Bool }` — tıklanamayan konu seçilemez; seçili aday yeni listede yoksa ya da artık tıklanamazsa seçim düşer.
  - `isAdiBul(durum: DurumYaniti, kesif: String, aday: String) -> String?` (aynı kesif+aday, `guncelleme` en yeni); `IS_YOK = "iş başlatıldı ama listede görünmedi: kenar listesine bak"`.
  - `cikisOnayiGerekli(_ durum: DurumYaniti?) -> Bool` (Plan kararları).
  - `public enum PaletEylemi: Hashable { git(Rota), yeniKesif, finderdaGoster(String) }`; `paletKomutlari(durum: DurumYaniti?, isPaketi: (ad: String, paket: String)?) -> [(baslik: String, eylem: PaletEylemi)]` — keşif/iş başlığı + etiket, "Yeni keşif", bitmiş seçili işte "Finder'da göster".
  - `MetinAraclari`: `ilkCumle`, `ilkCumleyiDegistir`, `vurgula(_:_:) -> [MetinParcasi{metin, uyari}]`, `kelimeSayisi`, `tahminiSaniye` (`metin-araclari.ts` aynen; 2,8 kelime/sn, yuvarlama).
  - `Guvenli`: `guvenliBaglanti(_ url: String) -> URL?` (yalnız ayrıştırılabilen `https`), `kucukResim(_ id: String) -> URL?` (`^[A-Za-z0-9_-]{11}$` → `https://i.ytimg.com/vi/<id>/mqdefault.jpg`), `toplamSure(_ videolar: [Video]) -> String` (`sure` toplamı `d:ss`; hiçbiri yoksa `"süre bilinmiyor"`).

- [ ] **Step 1: Düşen testler** — React testlerinin karşılıkları, değerler aynen:
  - `EtiketTestleri`: her `KesifDurumu`/`IsDurumu`(+aşama) etiketi (`bekliyor`+`metin_onayi` → "metin onayı", `calisiyor`+`uretim` → "üretimde", `calisiyor`+`hazirlik` → "hazırlıkta", `bitti` → "paketlendi"); işaret eşlemeleri ve `kirmizi` yalnız `.hata`; `adim_adlari_2c`; `kilit_iletisi_yeniden_baslat_demez`.
  - `KuralTestleri`: `ekran_sec` (yeni; keşif konu_bekliyor → konu, diğer → kesif; iş yok → uretim; metin_onayi+bekliyor → metin; bitti → bitti; metin_onayi+sirada → uretim); `serit_kurcalandi_once` (kurcalandi + durduruldu → hata, eylem yeniKesif); `serit_goruntu_yetersiz`; `serit_tukendi_kontrol` (rapor true); `serit_tukendi_kurgu_son_red`; `serit_durduruldu_yarida`; `serit_adim_hatasi`; `gorunen_adimlar` (hazirlik 3, uretim 12); `uretim_ilerlemesi` (`is-uretim.json` → kur, 9/12); `adim_seridi_konumu` her dal; `is_adi_en_yeni`; `cikis_onayi` (calisan dolu → true; yalnız `yaz:x` bekleyen → false; `kesif:k` bekleyen → true; nil → false); `palet_kapi_komutu_yok` (bütün eylemler `git`/`yeniKesif`/`finderdaGoster`; hiçbir başlıkta "Onayla", "devam", "üret" yok); `guvenli_baglanti_yalniz_https` (`javascript:alert(1)`, `http://x`, `"htps//"` → nil); `kucuk_resim_yalniz_11_karakter`; `toplam_sure`.
  - `YeniKesifGorunumuTestleri`: `kesif_calisiyor_sirada`, `kesif_calisiyor_donen`, `oyun_bekliyor`, `tur_bekliyor`, `taraniyor`, `taraniyor_sirada`, `kesif_hata`, `kesif_iptal_gri`, `bos_metinde_ara_kapali`, `disk_az_ara_kapali`, `kilitliyken_kapali`, `tarama_tur_secilmeden_kapali`.
  - `KonuSecimiTestleri`: `tiklanamayan_secilemez`, `devam_disk_az_kilitli_bekliyor_kapali`, `secim_kesif_degisince_duser`, `tiklanabilir_konu_yok_devam_kapali`.
  - `MetinAraclariTestleri`: `ilk_cumle`, `ilk_cumleyi_degistir_bas_bosluk_korunur`, `vurgula_cakismasiz`, `kelime_ve_saniye`.
- [ ] **Step 2:** `$ST --filter "Etiket|Kural|YeniKesifGorunumu|KonuSecimi|MetinAraclari"` → FAIL. **Step 3:** Uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(masaustu): etiketler, işaretler ve ekran kuralları`

### Task 7: Gözlemlenebilir modeller (durum yoklama, kayıt yükleyici, tek istek, taslak deposu)

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/{StudyoModeli,KayitYukleyici,TekIstek,TaslakDeposu}.swift`, `masaustu/Tests/StudyoCekirdekTests/{SahteAPI,StudyoModeliTestleri,KayitYukleyiciTestleri,TekIstekTestleri}.swift`

**Interfaces:**
- Consumes: `StudyoAPI`, `ApiSonuc`, `OlayAkisi`/`OlayKaynagi`, `Rota`, `DISK_ESIGI_GB`, `cikisOnayiGerekli`.
- Produces:
  - `@MainActor @Observable public final class StudyoModeli { init(api: StudyoAPI, aralik: Duration = .seconds(3), zamanAsimi: Duration = .seconds(10), uyu: …); private(set) var durum: DurumYaniti?; private(set) var ulasilamiyor: Bool; private(set) var hata: String?; var kilitli: Bool; var diskAz: Bool; var rota: Rota = .yeni(oyun: nil); private(set) var turler: [TurBilgisi]; func turAdi(_ anahtar: String) -> String; func baslat(); func durdur(); func yenile(); var cikisSorulmali: Bool; let taslaklar: TaslakDeposu }` — aynı anda tek istek; sürerken gelen elle `yenile()` bitince bir kez daha okur; zaman aşımında `ulasilamiyor = true`; `ulasilamiyor` ve `hata` aynı anda dolu olmaz; `turler` bir kez okunur, ad yoksa anahtar.
  - `@MainActor @Observable public final class KayitYukleyici<T: Decodable & Sendable> { init(oku: @escaping @Sendable () async -> ApiSonuc<T>, kaynak: OlayKaynagi?, enAz: Duration = .milliseconds(500), uyu:, simdi:); private(set) var veri: T?; private(set) var hata: String?; var olaylar: [Olay]; func baslat(); func durdur(); func imzaDegisti(_ imza: String); func yenile() }` — ilk okuma; yeni olay ya da imza değişimi en çok 500 ms'de bir yeniden okur (sondaki tetik kaybolmaz); eski yanıt (sıra sayacı) yok sayılır. Kullanım: keşif imzası `durum`, iş imzası `"\(durum)|\(asama)|\(guncelleme)"` (`/api/durum` satırından).
  - `@MainActor @Observable public final class TekIstek { init(); private(set) var bekliyor: Bool; private(set) var hata: String?; private(set) var hataDurumu: Int?; func gonder<T>(_ is: @escaping () async -> ApiSonuc<T>, basari: @escaping (T) -> Void); func anahtarDegisti(_ anahtar: String) }` — bir tıklama yığını en çok bir istek; hata → kapı açılır ve ileti görünür; başarı → kapı anahtar değişene dek kapalı.
  - `@MainActor public final class TaslakDeposu { struct Giris: Equatable { sha, metin: String; gonderilen: String? }; func al(_ ad: String) -> Giris?; func yaz(_ ad: String, sha: String, metin: String, gonderilen: String?? = nil); func sil(_ ad: String) }` — yalnız bellek (uygulama ömrü); diske/`UserDefaults`'a yazmaz.

- [ ] **Step 1: Düşen testler** (`SahteAPI`: yöntem başına sıralı yanıt kuyruğu + çağrı sayacı + isteğe bağlı askıda tutma):
  - `StudyoModeliTestleri`: `durum_3sn_yoklanir` (kaydedilen `uyu` süreleri 3 sn); `yavas_sunucuda_istek_yigilmaz` (askıdaki istek varken 3 tetik → 1 çağrı); `elle_yenileme_sonra_bir_kez`; `takili_sunucu_zaman_asimi` (10 sn → `ulasilamiyor`); `hata_ve_ulasilamiyor_ayni_anda_yok`; `kilitli_ve_disk_az` (`disk_bos_gb: 1.5` → true); `tur_adi_katalogdan_yoksa_anahtar`; `cikis_sorulmali_durumdan`.
  - `KayitYukleyiciTestleri`: `ilk_okuma`, `olay_gelince_yeniden_okur`, `imza_degisince_yeniden_okur`, `500ms_icinde_tek_okuma_sondaki_tetik_kaybolmaz`, `eski_yanit_yok_sayilir`, `bulunamadi_gorunur` (404 metni `hata`).
  - `TekIstekTestleri`: `cift_tik_tek_istek`, `hata_kapiyi_acar_ve_ileti_gorunur`, `basari_anahtar_degisene_dek_kapali`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(masaustu): durum yoklama, kayıt yükleyici, tek istek kapısı`

### Task 8: Metin onayı durumu (insan kapısı 2)

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/MetinOnayiDurumu.swift`, `masaustu/Tests/StudyoCekirdekTests/MetinOnayiDurumuTestleri.swift`

**Interfaces:**
- Consumes: `IsYaniti`, `TaslakDeposu.Giris`, `MetinAraclari`.
- Produces: `public struct MetinOnayiDurumu: Equatable` —
  - `init(yanit: IsYaniti, kayitli: TaslakDeposu.Giris?)`: `temel = kayitli?.sha ?? taslak.sha`, `metin = kayitli?.metin ?? taslak.cikti.metin`, `uyariMetni = kayitli?.gonderilen`.
  - `private(set) var metin, temel: String; private(set) var uyariMetni: String?; var okudum = false; var uyariyiGordum = false; private(set) var yanit: IsYaniti`
  - `mutating func yaz(_ yeni: String, bekliyor: Bool)` (bekliyorken yok sayılır; iki kutu sıfırlanır); `mutating func yanitGuncellendi(_ y: IsYaniti)` (taslak sha ya da `guncelleme` değişirse kutular sıfırlanır; düzenleme korunur); `mutating func yeniTaslagiAl()`; `mutating func kancaKullan(_ varyant: String, bekliyor: Bool)`; `mutating func onayBasarili()` (`uyariMetni = metin`).
  - `var cakisma: Bool` (`taslak.sha != temel`), `var bilinmiyorSayisi: Int`, `var uyariKutusuGerekli: Bool` (uyarılar dolu ve `metin == uyariMetni`), `var okudumEtiketi: String` ("Metni okudum" + bilinmiyor varsa " (N iddia kanıtsız: 'bilinmiyor')"), `var uyariEtiketi: String` ("Uyarıyı gördüm: denetim N cümleyi dayanaksız buldu"), `var mevcutKancaIndeksi: Int?`, `var parcalar: [MetinParcasi]`, `var kelimeSayisi: Int`, `var tahminiSaniye: Int`.
  - `func onaylaEtkin(kilitli: Bool, bekliyor: Bool) -> Bool` = taslak var ∧ ¬kilitli ∧ ¬bekliyor ∧ ¬cakisma ∧ okudum ∧ (¬uyariKutusuGerekli ∨ uyariyiGordum).
  - `func onayIstegi() -> (metin: String, taslakSha: String, uyarilariKabul: Bool)` (`uyarilariKabul` = uyariKutusuGerekli ∧ uyariyiGordum).
  - `func duzeltEtkin(not: String, kilitli: Bool, bekliyor: Bool) -> Bool` (kırpılmış not boş değil); not en çok 500 karakter (görünüm sınırlar).
  - `func depoGirisi() -> TaslakDeposu.Giris` (her yazımda depoya yazılır; düzelt başarısında depo silinir; onay başarısında `gonderilen = metin`).
  - Taslak `nil` (okunamadı) → `onaylaEtkin` false; görünüm "Taslak okunamadı; işi yeniden oku." gösterir.

- [ ] **Step 1: Düşen testler** (`is-metin-onayi.json` tabanlı): `okudum_isaretlenmeden_onay_kapali`; `bilinmiyor_etiketi_sayiyi_soyler`; `uyari_kutusu_yalniz_gonderilen_metinde` (kayıtlı `gonderilen == taslak metni` → gerekli; metin düzenlenince gerekmez ve `uyarilariKabul` false); `kayit_yokken_uyari_kabul_sayilmaz`; `uyarilara_ragmen_onay_istegi` (iki kutu → `uyarilariKabul: true`, `taslakSha == temel`); `yazinca_kutular_sifirlanir`; `sha_degisince_kutular_sifirlanir` (`yanitGuncellendi` yeni sha); `cakisma_eski_sha_gondermez` (düzenleme varken yeni sha → `cakisma`, `onaylaEtkin` false; `yeniTaslagiAl` sonrası `temel` yeni sha, metin yeni taslak); `farkli_sha_kayitli_duzenleme_kaybolmaz` (kayıtlı sha ≠ sunucu → `cakisma`, metin kayıtlı metin); `cakisma_ayni_sha` (aynı sha → çakışma yok); `kanca_isareti_ve_kullan` (ilk cümle değişir, `mevcutKancaIndeksi` yeni indeks); `bekliyorken_yazim_yok_sayilir`; `kilitliyken_kapali`; `duzelt_bos_notta_kapali`; `taslak_yokken_onay_kapali`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(masaustu): metin onayı kapısı ve bayat taslak koruması`

### Task 9: Ajan modelleri modeli

**Files:**
- Create: `masaustu/Sources/StudyoCekirdek/AjanModelleriModeli.swift`, `masaustu/Tests/StudyoCekirdekTests/AjanModelleriModeliTestleri.swift`

**Interfaces:**
- Consumes: `StudyoAPI.ajanModelleri()`, `ajanModelleriKaydet(genel:asamalar:)`, `TekIstek`, `AjanModelleri`.
- Produces: `@MainActor @Observable public final class AjanModelleriModeli { init(api: StudyoAPI); enum Gorunum { yukleniyor, gizli, hazir(AjanModelleri), hata(String) }; private(set) var gorunum: Gorunum; let kayit: TekIstek; func yukle() async; func genelSec(_ kimlik: String); func asamaSec(_ asama: String, _ kimlik: String?); var asamaSirasi: [(anahtar: String, ad: String)]; static let NOT = "Değişiklik sonraki ajan koşularından itibaren geçerli" }` — 404 → `.gizli`; başka hata → `.hata(ileti)`; seçim yalnız değişen alanı kısmi POST'lar (`genel` ya da `asamalar: [asama: kimlik|nil]`); 200 → `.hazir(yeni durum)`; 400/423 → `kayit.hata` görünür, önceki durum kalır; aşama listesi yalnız `asamaAdlari`'ndan, görünen ada göre `tr` sıralı (Plan kararları); `nil` = "Genel modeli kullan".

- [ ] **Step 1: Düşen testler:** `uc_yoksa_gizli` (404); `sekiz_asama_dinamik` (fikstür → 8 satır, "Son bakış" var, kod sabit liste içermez); `asama_sirasi_ada_gore`; `genel_secimi_kismi_post` (`genel: "claude-sonnet-5-5"`, `asamalar: nil`); `asama_genele_donus_null` (`asamaSec("metin", nil)` → `["metin": nil]`); `basari_yeni_durumu_gosterir`; `hata_400_423_gorunur_durum_kalir`; `kilitli_cift_tik_tek_istek`.
- [ ] **Step 2:** FAIL. **Step 3:** Uygula. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(masaustu): ajan modelleri ayar modeli`

### Task 10: Uygulama kabuğu, tema, açılış akışı, perde, palet, ayarlar penceresi

**Files:**
- Create: `masaustu/Sources/ShortsStudyo/Tema.swift`, `Kabuk/{UygulamaTemsilcisi,AcilisModeli,AnaPencere,KenarListe,UstCubuk,AdimSeridi,KilitPerdesi,SunucuAcilamadi,KomutPaleti,Ortak}.swift`, `Ekranlar/{AyarlarEkrani,AjanModelleriBolumu}.swift`, `Onizleme.swift`, `Simge.swift`; Modify: `ShortsStudyoUygulamasi.swift`; Create (çekirdek): `masaustu/Sources/StudyoCekirdek/AcilisAkisi.swift`, test `AcilisAkisiTestleri.swift`

**Interfaces:**
- Consumes: Görev 3–9'un tamamı.
- Produces:
  - Çekirdek: `@MainActor @Observable public final class AcilisAkisi { enum Asama: Equatable { basliyor, hazir, acilamadi(AcilisHatasi), durdu(AcilisHatasi) }; init(depo: URL?, ortam: [String:String], ayarlar: StudyoAyarlari, surecUret: (SunucuKomutu) -> SunucuSureciArayuzu, istemciUret: (URL) -> StudyoAPI); private(set) var asama: Asama; private(set) var model: StudyoModeli?; private(set) var istemci: StudyoAPI?; func baslat() async; func yenidenDene() async; func kapat() async }` — sıra: depo → kip → ortam → süreç → `.hazir` olayı → `oturumAc` (başarısızsa sunucuyu durdurup `.acilamadi(.diger, sunucunun iletisi)`) → `StudyoModeli.baslat()`; hazırken `.cikti` → `.durdu`. (`SunucuSureciArayuzu`: `baslat()`/`durdur()` protokolü; `SunucuSureci` uyar.)
  - `Tema`: belirteçler `zemin, kenar, yuzey, cizgi, gumusAcik (LinearGradient), metin, ikincil, soluk, seciliCerceve, hata` + `Font` sabitleri (SF Pro; metin gövdesi `.system(size: 15, design: .serif)`; günlük `.system(.body, design: .monospaced)`); `BirincilDugmeStili`, `IkincilDugmeStili`, `KartStili(secili:)`. Ekranlar ham renk yazmaz.
  - `UygulamaTemsilcisi: NSApplicationDelegate`: `applicationShouldTerminateAfterLastWindowClosed → false`; `applicationShouldHandleReopen` pencereyi yeniden açar; `applicationShouldTerminate`: `cikisSorulmali` ise `NSAlert` (`CIKIS_SORUSU`; ilk düğme "Vazgeç" = varsayılan/Return, ikinci "Çık") → Vazgeç `.terminateCancel`; aksi `.terminateLater` + `await kapat()` + `reply(toApplicationShouldTerminate: true)`. `SIGTERM`/`SIGINT` → `DispatchSource` ile sormadan aynı kapanış. `signal(SIGPIPE, SIG_IGN)`.
  - Pencere: `NavigationSplitView` (kenar `KenarListe` + içerik), `.windowStyle(.hiddenTitleBar)`, `.preferredColorScheme(.dark)`; üstte konum adı + ortada ⌘K çubuğu; altında `AdimSeridi(konum:)`; "sahte ajan" rozeti; disk uyarısı satırı; `ulasilamiyor`/`hata` satırı (kırmızı yalnız işaret). Kilitliyken `KilitPerdesi` bütün pencereyi kaplar (kırmızı ✕, "Sunucu kilitli", `kilitNedeni ?? "korunan dosyalar değişti"`, `KILIT_PERDESI_ILETISI`; altındaki içerik `.disabled(true)` + `.allowsHitTesting(false)`; ⌘N ve ⌘K kapalı). `SunucuAcilamadi`: başlık, `ileti`, son stderr satırları (SF Mono, seçilebilir), "Yeniden dene" yalnız `yenidenDenenebilir`.
  - `KenarListe`: "＋ Yeni keşif ⌘N", "Keşifler", "İşler" bölümleri (satır: işaret + ad (`oyun.kisaAd ?? girdi` / `baslik`) + kısa etiket), soluk "Galeri · Plan 3"; seçim `model.rota`.
  - Menü: ⌘N yeni keşif, ⌘K palet, ⌘, ayarlar (`Settings` sahnesi). `KomutPaleti` yalnız `paletKomutlari`'nı listeler.
  - `AyarlarEkrani`: ajan kipi (yalnız "sahte"), senaryo dizini (metin alanı + "Seç…" `NSOpenPanel`), port; "Değişiklik uygulamanın bir sonraki açılışında geçerli"; ortamdan gelen değer varsa alan salt okunur ve "ortamdan: …" notu. `AjanModelleriBolumu`: `.gizli`'de hiç görünmez; "Genel model" seçicisi + her aşama için "Genel modeli kullan" varsayılanlı seçici + `NOT`.
  - Ekran yer tutucuları: `EkranYonlendirici(rota:)` `ekranSec` ile Görev 12–14'ün görünümlerine bağlanır; bu görevde her biri `Text("yakında: …")`.
  - `Onizleme`: `ShortsStudyo --onizleme <ad> <png>` (`ad` ∈ `kabuk, kilit, acilamadi, ayarlar`; sonraki görevler kendi ekranını ekler); fikstürleri `<depo>/masaustu/Ornekler`'den okur (depo: `STUDYO_DEPO` ya da çalışma dizini); ekran dışı `NSWindow` (1200×800) içinde `NSHostingView` + `layoutSubtreeIfNeeded` + `bitmapImageRepForCachingDisplay`/`cacheDisplay` (AppKit tabanlı `NavigationSplitView`/`TextEditor`/`ScrollView`'ı `ImageRenderer` çizmez); PNG yazar, çıkış 0. `--simge-iconset <dizin>`: `Simge` (siyah zemin, gümüş "S" işareti) 16…1024 PNG'leri.

- [ ] **Step 1: Düşen testler** (`AcilisAkisiTestleri`, sahte süreç ve `SahteAPI`): `depo_yoksa_acilamadi`; `duman_kosulu_eksik_acilamadi`; `hazir_oturum_ve_model` (`oturumAc` belirteçle bir kez çağrılır; `asama == .hazir`); `oturum_403_sunucuyu_durdurur`; `kilit_cikisi_yeniden_denenemez`; `hazirken_cikti_durdu`; `kapat_sureci_durdurur`.
- [ ] **Step 2:** `$ST --filter AcilisAkisi` → FAIL. **Step 3:** Çekirdeği ve görünümleri yaz.
- [ ] **Step 4:** `$ST` → hepsi PASS; `swift build … --scratch-path …` 0; `for e in kabuk kilit acilamadi ayarlar; do "$(masaustu/paketle.sh --derleme-yolu)/debug/ShortsStudyo" --onizleme $e /tmp/studyo-$e.png; done` → dört PNG; PNG'ler yer tutucu değil gerçek denetimleri (kenar listesi, metin alanları, düğmeler) gösterir (denetçi Read ile bakar); `grep -rnE '#[0-9A-Fa-f]{6}|Color\(red' masaustu/Sources/ShortsStudyo | grep -v Tema.swift` → boş.
- [ ] **Step 5: Commit** `feat(masaustu): uygulama kabuğu, tema, açılış akışı, kilit perdesi, palet, ayarlar`

### Task 11: Paketleme, `./motor.sh masaustu`, duman uyarlaması

**Files:**
- Modify: `masaustu/paketle.sh` (tam), `motor.sh` (yeni `masaustu)` dalı + kullanım satırı), `arayuz/test/duman/sunucu.ts`, `arayuz/package.json` (betikler), `tests/test_motor_kokleri.py`, `docs/REFERANS.md`, `README.md`
- Create: `arayuz/test/duman/uygulama.ts`, `masaustu/README.md` (kısa: derleme, çalıştırma, duman, yollar)

**Interfaces:**
- Consumes: Görev 2 `paketle.sh` yolları, Görev 5 `STUDYO_SUNUCU`, Görev 10 `--simge-iconset`.
- Produces:
  - `masaustu/paketle.sh` (bayraksız): sunucu kilidi canlıysa (`$ISLER/.arayuz.kilit` pid'i yaşıyor; `ISLER=${MOTOR_ISLER:-<depo>/isler}`) "arayuz açık (pid N); derleme yapılmadı" ile çıkış 1; değilse `swift build -c release --package-path masaustu --scratch-path <build>` → `.app` (`Contents/MacOS/ShortsStudyo`, `Contents/Info.plist`, `Contents/Resources/{Simge.icns,kaynak-ozeti}`) geçici dizinde kurulur, sonra `mv` ile yerine. `Info.plist`: `CFBundleName`/`CFBundleDisplayName` "Shorts Stüdyo", `CFBundleIdentifier` `local.shorts-studyo.ShortsStudyo`, `CFBundleExecutable` `ShortsStudyo`, `CFBundlePackageType` `APPL`, `CFBundleIconFile` `Simge`, `LSMinimumSystemVersion` `14.0`, `NSHighResolutionCapable` true, `NSAppTransportSecurity > NSAllowsLocalNetworking` true, `StudyoDepo` = depo mutlak yolu (`plutil` ile yazılır, elle XML birleştirme yok). `--guncel-mi`: özet eşitse 0, değilse 1.
  - `motor.sh masaustu`: kalıcı kilit işareti varsa arayuz dalıyla aynı ileti, çıkış 1; sunucu kilidi canlıysa derleme denenmez ve mevcut `.app` (bayat olsa da) açılır (`.app` hiç yoksa "arayuz açık (pid N); önce kapat" ile çıkış 1); değilse `paketle.sh --guncel-mi || paketle.sh || exit 1`; sonra `open` + ortamdaki `ARAYUZ_* MOTOR_* UV_OFFLINE STUDYO_SUNUCU` değişkenleri için `--env AD=değer`; `open "<uygulama yolu>"`.
  - `test/duman/sunucu.ts`: `istemciDenetle` kalkar; port `ARAYUZ_PORT` (yoksa 4390); `DUMAN_KILITLE_SN=N` verilirse N sn sonra `u.butunluk.kilitle("duman: elle tetiklenen kilit")` (kilit perdesi denemesi); geri kalanı aynen (geçici dizin, karma çalıştırıcı, belirteç satırı, sinyalde temizlik).
  - `package.json`: `"duman:sunucu": "ARAYUZ_TEST=1 UV_OFFLINE=1 tsx test/duman/sunucu.ts"`, `"duman": "ARAYUZ_TEST=1 UV_OFFLINE=1 tsx test/duman/uygulama.ts"`.
  - `test/duman/uygulama.ts`: `paketle.sh --guncel-mi || paketle.sh`; `port = process.env.ARAYUZ_PORT ?? "4390"`; `.app/Contents/MacOS/ShortsStudyo`'yu çocuk olarak `{...process.env, ARAYUZ_TEST: "1", UV_OFFLINE: "1", ARAYUZ_PORT: port, STUDYO_SUNUCU: "duman", STUDYO_DEPO: <depo>}` ile başlatır (stdio miras); uygulama çıkınca `pgrep -f test/duman/sunucu.ts` boş değilse çıkış 1. `--dene`: `127.0.0.1:<port>/api/durum` 403 `oturum gerekli` dönene dek (≤ 90 sn) bekler, 3 sn daha bekler (oturum açılsın), uygulamaya SIGTERM, ≤ 15 sn'de çıkmalı; sonra `pgrep` boş ve port kapalı → "duman: tamam", çıkış 0.

- [ ] **Step 1: Düşen testler** (`tests/test_motor_kokleri.py`; ikisi de `STUDYO_CIKTI=<tmp>` ve `<tmp>/Shorts Stüdyo.app/` boş dizini ile, gerçek önbelleğe dokunmaz): `test_masaustu_kilitliyken_acilmaz` (işaret → çıkış 1, ileti, `swift` çalışmaz: sahte `swift`/`open` PATH'te iz bırakır, iz yok); `test_masaustu_acikken_derlemez` (canlı pid kilidi → sahte `swift` izi yok, sahte `open` izi var, açılan yol `.app` ile biter). `paketle.sh` için: `masaustu/Tests/…` değil, Step 4 komutları.
- [ ] **Step 2:** `UV_OFFLINE=1 uv run --with pytest --with pillow --with numpy pytest tests/test_motor_kokleri.py -q` → yeni testler FAIL.
- [ ] **Step 3:** Uygula.
- [ ] **Step 4:** pytest PASS; `masaustu/paketle.sh` → 0 ve `plutil -extract StudyoDepo raw "$(masaustu/paketle.sh --uygulama-yolu)/Contents/Info.plist"` = depo yolu, `NSAppTransportSecurity.NSAllowsLocalNetworking` true; `masaustu/paketle.sh --guncel-mi; echo $?` → 0; `Sources`'taki bir dosyaya boş satır ekle → `--guncel-mi` 1 (geri al); `npm --prefix arayuz run duman -- --dene` → "duman: tamam"; `npm --prefix arayuz test` → PASS; `git status --porcelain` yalnız bu görevin dosyaları.
- [ ] **Step 5: Commit** `feat(masaustu): paketle.sh, motor.sh masaustu, uygulamalı duman`

### Task 12: Ekranlar — Yeni keşif + tür, Konu kartları

**Files:**
- Create: `masaustu/Sources/ShortsStudyo/Ekranlar/{YeniKesifEkrani,KonuKartlariEkrani,KonuKarti}.swift`, `masaustu/Sources/ShortsStudyo/Kabuk/KayitEkrani.swift` (keşif/iş `KayitYukleyici` bağlama + `EkranYonlendirici` dalları); Modify: `Onizleme.swift`

**Interfaces:**
- Consumes: `yeniKesifGorunumu`, `araEtkin`, `taramaEtkin`, `KonuSecimi`, `isAdiBul`, `IS_YOK`, `kucukResim`, `guvenliBaglanti`, `toplamSure`, `TekIstek`, `KayitYukleyici`, `StudyoModeli`, `Tema`.
- Produces (görünüm davranışı, 2c tablosu): tek sütun; üstte "Oyun" seçili + "Film / dizi · yakında" kilitli satır; oyun alanı (en çok 200 karakter, Return/"Ara" → `kesifBaslat`; başarıda `rota = .kesif(kimlik)`); `calisiyor` → "sırada — üretim bitince başlar" ya da `ProgressView` "Oyun aranıyor…" + "İptal"; `oyun_bekliyor` → "Hangisini kastettin?" kartları → `oyunSec`; `tur_bekliyor` → "✓ Tanındı: <ad> (<kisa_ad>) · <yayıncı>" (yayıncı yoksa ayraç yok) + tek seçimli tür kartları (kilitli tür soluk "yakında") + birincil "Taramayı başlat" → `turSec`; `taraniyor` → "<tür> · konular aranıyor…" ya da sırada metni + olay satırları + "İptal"; `hata` → kırmızı kutu ya da gri "iptal edildi" + "Yeni keşif"; disk azsa uyarı. Konu: başlık "<kısa ad> · <tür> — bir konu seç"; iki sütunlu `LazyVGrid`; kart: küçük resim (`AsyncImage(url: kucukResim)`, yalnız `i.ytimg.com`), başlık, açıklama, "N video", "<video_kaynak> kanal" + "+N kaynak", klip süresi, "önerilen"/"sürprizbozan" rozetleri, tıklanamazsa soluk + `nedenTiklanamaz ?? "seçilemez"`; kaynak listesi açılır (https → `Link`, değilse düz metin); seçili kart gümüş çerçeve; tek birincil "Bu konuyla devam" (`devamEtkin`) → `konuSec` → 202 → `model.yenile()` + `durum()` + `isAdiBul` → `rota = .isKaydi(ad)` ya da `IS_YOK`/sunucu iletisi; tıklanabilir yoksa "İki kaynaklı konu bulunamadı." + "Aynı oyunla yeni keşif" (`rota = .yeni(oyun: oyun?.ad ?? girdi)`); "Reddedilen (N)" `DisclosureGroup`. Bütün POST'lar `TekIstek` ile; hata `HataKutusu`.

- [ ] **Step 1:** Görünümleri yaz; `Onizleme`'ye `yeni-kesif` (giriş), `tur` (`kesif-tur-bekliyor.json`, bir tür seçili), `konu` (`kesif-konu-bekliyor.json`, tıklanabilir seçili) ekle.
- [ ] **Step 2:** `$ST` → PASS (kurallar Görev 6'da; regresyon yok); `swift build` 0; üç önizleme PNG'si üretilir — denetçi PNG'leri okuyup 2c tablosu ve tema kurallarıyla karşılaştırır (bozuk kimlikli kartta küçük resim yok, `javascript:` düz metin).
- [ ] **Step 3:** `grep -rn "AttributedString(markdown\|LocalizedStringKey(" masaustu/Sources` → boş; ajan metni `Text(verbatim:)`.
- [ ] **Step 4: Commit** `feat(masaustu): yeni keşif, tür ve konu kartları ekranları`

### Task 13: Ekran — Metin onayı

**Files:**
- Create: `masaustu/Sources/ShortsStudyo/Ekranlar/MetinOnayiEkrani.swift`; Modify: `KayitEkrani.swift`, `Onizleme.swift`

**Interfaces:**
- Consumes: `MetinOnayiDurumu`, `TaslakDeposu`, `TekIstek` (iki ayrı: onay ve düzelt; anahtar `"\(ad)|\(durum)|\(guncelleme)|\(sha)"`), `StudyoModeli.turAdi`, `iddiaIsareti`.
- Produces (görünüm): üstte "<başlık> · <kısa ad> · <tür adı>" ve "N sn tahmini · M kelime"; `geriDonusNedeni` → "Üretim metni geri gönderdi: …" satırı; `goruntuYetersiz` → "Görüntü yetersiz: …"; solda `TextEditor` (New York 15 pt; `bekliyor`'ken salt okunur), altında vurgulu önizleme (uyarı parçaları çerçeveli/altı çizili, renk değil) ve uyarı listesi; çakışmada "metin bu arada değişti" + yan yana "Senin düzenlemen" / "Yeni taslak" (salt okunur) + "Yeni taslağı al"; sağda "İddia → kanıt" (işaret + iddia + kaynak · `m:ss`) ve "Kanca seçenekleri" (mevcut olana ✓, "Bunu kullan"); altta düzeltme notu (≤ 500) + ikincil "Notla yeniden yaz" (`duzeltEtkin`; başarıda depo silinir) + iki onay kutusu (`okudumEtiketi`, gerekirse `uyariEtiketi`) + birincil "Onayla ve üret" (`onaylaEtkin`; başarıda `onayBasarili` + depo). 409 → `kayit.yenile()`. Her yazım `TaslakDeposu`'na. Yeni yanıt → `yanitGuncellendi`.

- [ ] **Step 1:** Görünümü yaz; `Onizleme`'ye `metin` (`is-metin-onayi.json`; kutular boş) ve `metin-cakisma` (kayıtlı farklı sha) ekle.
- [ ] **Step 2:** `$ST` PASS; `swift build` 0; iki PNG üretilir (denetçi: "Onayla ve üret" pasif görünür, iki kutu ve etiketleri doğru, çakışmada iki sürüm).
- [ ] **Step 3: Commit** `feat(masaustu): metin onayı ekranı`

### Task 14: Ekranlar — Üretim, Bitmiş video

**Files:**
- Create: `masaustu/Sources/ShortsStudyo/Ekranlar/{UretimEkrani,BittiEkrani,MedyaGorseli,KontrolRaporu}.swift`; Modify: `KayitEkrani.swift`, `Onizleme.swift`

**Interfaces:**
- Consumes: `uretimIlerlemesi`, `gorunenAdimlar`, `adimIsareti`, `uretimSeridi`, `durdurulabilir`, `TekIstek` (durdur/sürdür, anahtar `"\(ad)|\(durum)|\(guncelleme)"`), `Istemci.medya`, `medyaURL`, `medyaCerezi`, `paletKomutlari` (Finder).
- Produces (görünüm): Üretim — solda adım adı, "adım n / N", `ProgressView(value:)`, "Şu an: <son olay>" yalnız `calisiyor`'da, motor günlüğü (SF Mono, `ScrollViewReader` ile sona kayar, `tarihBicimi` saatli satırlar); sağda adım listesi (işaret + ad + hatalıysa `hata.ileti`); ikincil "Durdur" (`durdurulabilir`) ve şerit eylemine göre ikincil "Sürdür" ya da "Yeni keşif" (`rota = .yeni(oyun: nil)`); şerit türü `hata` → kırmızı işaret; `rapor` → "Raporu aç" (`KontrolRaporu` sayfası: `kontrolRaporu ?? "rapor bilinmiyor"`, SF Mono, seçilebilir) + kare sayfası görseli. Bitti — solda dikey `VideoPlayer` (`AVURLAsset(url: medyaURL(.video), options: [AVURLAssetHTTPCookiesKey: [medyaCerezi()]])`); sağda birincil "Finder'da göster" (`NSWorkspace.activateFileViewerSelecting([paket URL])`), ikincil "Yolu kopyala" (`NSPasteboard`; sonuç "Kopyalandı" ya da "Kopyalanamadı: …" görünür), "Kontrol raporu"; "Ajanın yazdığı, onaydan geçmeyen metinler" başlığı altında Başlıklar / Açıklama / Sabit yorum / Ekran yazıları (yoksa "yayın metni bilinmiyor"); "Kanca karesi" ve "Kare sayfası" (`MedyaGorseli`: `Istemci.medya` → `NSImage`; hata → "görsel yüklenemedi"). `paket` nil ise Finder/kopyala yok.

- [ ] **Step 1:** Görünümleri yaz; `Onizleme`'ye `uretim` (`is-uretim.json`, 3 sahte olay) ve `bitti` (`is-bitti.json`; video/görsel yer tutucu) ekle.
- [ ] **Step 2:** `$ST` PASS; `swift build` 0; iki PNG üretilir.
- [ ] **Step 3: Commit** `feat(masaustu): üretim ve bitmiş video ekranları`

### Task 15: API düzeyinde bütünleşme testi (silme kapısı)

**Files:**
- Create: `masaustu/Tests/StudyoCekirdekTests/BirlesimTestleri.swift`

**Interfaces:**
- Consumes: `SunucuSureci`, `SunucuKomutu.duman`, `cocukOrtami`, `Istemci`, `URLOlayKaynagi`, `isAdiBul`, `MetinOnayiDurumu`, `duman:sunucu` (Görev 11).
- Produces: `@Suite(.enabled(if: ProcessInfo.processInfo.environment["STUDYO_BIRLESIM"] == "1"), .serialized) struct BirlesimTestleri`.

- [ ] **Step 1: Test** `duman_sunucusunda_oyundan_videoya` (zaman sınırı 300 sn): boş bir port seç (bind 0); `SunucuKomutu.duman(depo:, ortam: cocukOrtami(surec: ["ARAYUZ_TEST":"1","UV_OFFLINE":"1","ARAYUZ_PORT":"<p>", "HOME": …, "TMPDIR": …], …))`; `.hazir` → `oturumAc` 200; ikinci `oturumAc` aynı belirteçle 403; `durum()`/`turler()` çözülür; `kesifBaslat("Red Dead Redemption 2")` → `tur_bekliyor`'a dek yokla; `turSec(anahtar:"gizem")` → `konu_bekliyor`; tıklanabilir başlıklar `["The Ghost Train"]`; `URLOlayKaynagi` ile keşif akışından ≥ 1 olay; `konuSec` 202 → `isAdiBul` → `metin_onayi`+`bekliyor`; `MetinOnayiDurumu` ile `okudum = true`, `onayIstegi()` → `metinOnayla` 202; `bitti`'ye dek yokla (hata ya da `kilitli` → düş); `medya(.video)` 200 ve boş değil; `medyaURL(.video)` + `medyaCerezi()` ile `Range: bytes=0-99` → 206; `ajanModelleri()` → `.hata(404, …)`; sonunda `durdur()` → grup boş ve sunucunun yazdığı `geçici dizin` artık yok (stderr/stdout'tan değil: test kendi `TMPDIR`'ını verip altında `duman-*` kalmadığını denetler).
- [ ] **Step 2:** `STUDYO_BIRLESIM=1 $ST --filter BirlesimTestleri` → PASS; `$ST` (bayraksız) bu takımı atlar.
- [ ] **Step 3: Commit** `test(masaustu): duman sunucusunda API düzeyinde uçtan uca`
- [ ] **Step 4: Ana oturum kontrol noktası (alt ajan yapmaz):** `npm --prefix arayuz run duman` ile uygulamada elle tam akış (oyun adı → tür → konu → metin onayı → üretim → video oynar, görseller yüklenir), `DUMAN_KILITLE_SN=20` ile kilit perdesi bir kez görülür, ⌘Q iş sürerken sorar (varsayılan Vazgeç), son pencere kapanınca uygulama sürer, Dock'tan yeniden açılır; çıkışta `pgrep -f "arayuz/src/ana.ts|test/duman/sunucu.ts"` boş. Ancak bu geçince Görev 16 başlar.

### Task 16: React istemcisini ve statik sunumu sil

**Files:**
- Delete: `arayuz/istemci/` (tamamı), `arayuz/src/statik.ts`
- Modify: `arayuz/src/sunucu.ts` (`GET /`, `GET /assets/:dosya`, `istemciDizini`, `statikYanit` içe alımı, `?b` no-store koşulu, CSP), `arayuz/src/ana.ts` (`ISTEMCI_DIZINI`/`istemciDenetle` içe alımı ve `main()` çağrısı, `UygulamaOrtami.istemciDizini`, `sunucuyuKur`'a geçiş), `arayuz/test/sunucu.test.ts` ("başlıklar ve oturum"daki `/?b=` ve `/` testleri, "yanıt başlıkları" örnekleri, `CSP` sabiti, `istemciDenetle` içe alımı, `describe("istemci statik")` tamamı), `arayuz/test/duman/sunucu.ts` (kalan `statik` içe alımı varsa), `arayuz/vitest.config.ts` (`istemci` projesi ve `@vitejs/plugin-react` içe alımı), `arayuz/package.json` + `package-lock.json`, `motor.sh` (`arayuz` dalında derleme satırı; açıkken ileti "arayuz zaten açık (pid N)"; kullanım dizesine `masaustu`), `tests/test_motor_kokleri.py` (`test_arayuz_acikken_derlemez` → yeni ileti; sahte `node` artık gerekmez ama npm izi yok kalır), `.gitignore` (`arayuz/istemci/dist/` satırı), `arayuz/README.md` (istemci bölümü → native uygulama ve `POST /api/oturum`; duman bölümü), `README.md:97`, `docs/REFERANS.md:42`
- Create: `masaustu/Tests/StudyoCekirdekTests/KaynakTestleri.swift`

**Interfaces:**
- Consumes: Görev 1 (`POST /api/oturum` tek değişim yolu), Görev 15 kapısı geçmiş olmalı.
- Produces: CSP `default-src 'none'; frame-ancestors 'none'`; `GET /`, `GET /?b=<doğru belirteç>`, `GET /assets/a.js` → 404 JSON ve belirteç harcanmaz; stdout belirteç satırı biçimi **değişmez**. `package.json`: bağımlılıklar `@hono/node-server`, `hono`, `zod`; geliştirme `@types/node`, `tsx`, `typescript`, `vitest`; betikler `basla`, `duman`, `duman:sunucu`, `test`, `denetle` (= `tsc --noEmit`); `istemci:derle` yok.

- [ ] **Step 1: Düşen testler:** `sunucu.test.ts` — `kok_ve_b_artik_404_belirtec_harcanmaz` (`/`, `/?b=TOKEN`, `/assets/a-1.js` çerezsiz 404; sonra `POST /api/oturum` TOKEN ile 200); `her_yanitta_csp` yeni değerle (`/api/durum`, çerezsiz, `/yok`); "yanıt başlıkları" testi `/` örneği olmadan; `KaynakTestleri.kaynakta_markdown_yorumu_yok` (`masaustu/Sources` altındaki `.swift` dosyalarında `AttributedString(markdown` ve `LocalizedStringKey(` yok; `UserDefaults` geçen tek dosya `StudyoAyarlari.swift`); `test_arayuz_acikken_derlemez` yeni iletiyle.
- [ ] **Step 2:** FAIL. **Step 3:** Sil ve uyarla; `npm --prefix arayuz uninstall react react-dom @types/react @types/react-dom @vitejs/plugin-react @testing-library/dom @testing-library/react @testing-library/user-event jsdom vite` (ağ gerekirse ana oturuma bildir; `--force` yok).
- [ ] **Step 4:** `npm --prefix arayuz test` (yalnız `sunucu` projesi) PASS; `npm --prefix arayuz run denetle` 0; `grep -rn "istemci\|statik\|ISTEMCI_DIZINI\|istemciDenetle" arayuz/src arayuz/test motor.sh` → yalnız ilgisiz eşleşmeler (yorumlar düzeltilir); `$ST` PASS; pytest PASS; `npm --prefix arayuz run duman -- --dene` → tamam.
- [ ] **Step 5: Commit** `refactor(arayuz): React istemcisi ve statik sunum kaldırıldı; native uygulama tek arayüz`

### Task 17: Son doğrulama (uçtan uca)

**Files:** yok (yalnız doğrulama; bulgu çıkarsa ilgili göreve düzeltme commit'i).

- [ ] **Step 1:** Gerçek depo özeti: `git status --porcelain` ve `find /Users/berkay/Developer/gta6-easteregg-shorts/{isler,kuyruk,inceleme,kesif} -newer docs/superpowers/plans/2026-11-23-masaustu-native.md -not -path '*/isler/bigfoot/*' | wc -l` → not et (`kontrol bigfoot` `isler/bigfoot/KONTROL.md`'yi bilerek yeniden yazar).
- [ ] **Step 2:** `npm --prefix arayuz test` → 0 düşen; `npm --prefix arayuz run denetle` → 0.
- [ ] **Step 3:** `masaustu/paketle.sh --test` → 0 düşen; `STUDYO_BIRLESIM=1` ile `BirlesimTestleri` → PASS; `ls masaustu/.build masaustu/.swiftpm` → yok.
- [ ] **Step 4:** `UV_OFFLINE=1 uv run --with pytest --with pillow --with numpy pytest tests/ -q` → 0 düşen (≥ 131); `MOTOR_ISLER=/Users/berkay/Developer/gta6-easteregg-shorts/isler ./motor.sh kontrol bigfoot; echo $?` → 0.
- [ ] **Step 5:** `masaustu/paketle.sh --guncel-mi || masaustu/paketle.sh`; `npm --prefix arayuz run duman -- --dene` → "duman: tamam"; ardından `pgrep -fl "arayuz/src/ana.ts|test/duman/sunucu.ts"` boş ve `$TMPDIR/duman-*` kalmamış.
- [ ] **Step 6:** Step 1 özeti aynı (yalnız önceden kirli `kuyruk/ONAY.md`); `git log --stat <taban>..HEAD` içinde `isler/ inceleme/ kesif/ kuyruk/ONAY.md .superpowers/` yok; push yok.
- [ ] **Step 7:** Ana oturum: Görev 15 Step 4'teki elle denetimi silme sonrası bir kez daha (yalnız açılış, bir ekran, ⌘Q) ve sonucu `docs/superpowers/plans/` altında bir kararlar notuna yazar (Plan kararlarının hangileri kullanıcıya sorulmalı).
