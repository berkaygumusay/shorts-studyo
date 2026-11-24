# Önceki videolar (kısa tasarım + uygulama görevi)

**Durum:** kullanıcı sohbette onayladı ("Evet, ekle", 2026-11-24). Küçük iş; tasarım ve görev aynı dosyada.

**İstek ve neden:** Kullanıcı, arayüzden önce komut satırıyla üretilmiş bigfoot videosunu uygulamada diğer bitmiş videolar gibi görmek istiyor. Uygulama yalnız kendi işlerini (durum kaydı olanları) listeliyor; bigfoot'un paketi `inceleme/2026-11-21-bigfoot/` içinde, durum kaydı yok.

**Hedef dışı:** filtre, arama, karşılaştırma, todolar, müzik değiştirme (Plan 3). **Olmaması gereken:** gerçek klasörlere yazma; uydurma durum kaydı; onay, sürdürme, yeniden üretme düğmesi.

**Yaklaşımlar:** (A) `inceleme/`'yi salt okuyan sunucu ucu + bitmiş video ekranı — **seçildi**. (B) bigfoot için sonradan durum kaydı yazmak — elendi: yapılmamış onayları yapılmış gösterir. (C) tam galeri — Plan 3.

**Kısıt:** `constraints.md` aynen geçerli (onay yalnız insanın, yükleme yok, testler gerçek klasörlere dokunmaz, 127.0.0.1/oturum denetimleri değişmez).

## Görev 18

**Sunucu** (`arayuz/src/paketler.ts`, `sunucu.ts`, `tipler.ts`, test `arayuz/test/paketler.test.ts`)
- `GET /api/paketler` → `{ paketler: [{ kimlik, ad, tarih }] }`. `inceleme` kökünün doğrudan alt dizinlerinden adı `^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,63}$` olanlar (geçerli takvim günü); dizinin kendisi bağ (symlink) değil; içinde `<ad>.mp4` düz dosya (bağ değil, nlink 1). Uygulamanın bir işinin `paket` alanı aynı gerçek yolu gösteriyorsa listede yok. Tarihe göre yeniden eskiye, sonra ad. En çok 200. Kök yoksa boş liste. Okuma hatası olan tek paket atlanır; liste düşmez.
- `GET /api/paket/:kimlik` → `{ kimlik, ad, tarih, dizin, yayin: {basliklar, aciklama, sabit_yorum} | null, kontrol_raporu: string | null, medya: { video: true, paylas: bool, kareler: bool, kanca: bool } }`. Kimlik deseni + listeleme kuralları aynen; değilse 404. `yayin`: paketteki `YAYIN.md`'nin `paket.py`'nin yazdığı bölümleri (`## Başlık önerileri` numaralı liste, `## Açıklama taslağı` ve `## Sabit yorum önerisi` çitli blok). Çit kapanışı yalnız bir sonraki `## ` başlığından (ya da dosya sonundan) önceki son çittir; bölüm eksikse `yayin: null` (uydurma yok). `KONTROL.md` ≤ 64 KB kesilir. Bütün okumalar `duzDosyaOku`/`O_NOFOLLOW` yolu ile.
- `GET /api/paket/:kimlik/medya/:anahtar` (`video|paylas|kareler|kanca`): `medyaYolu`'nun paketli kuralları (gerçek yol `inceleme` içinde, ona eşit değil; üst dizin gerçek yolu; bağ reddi) ve `medyaYaniti` (Range). Ortak kod paylaşılır, kopyalanmaz; iş medyasının davranışı ve testleri değişmez.
- Hepsi GET, mevcut oturum/Host/Origin denetimi ve `no-store` altında. Yazma yok. Kilitliyken diğer GET'ler gibi okunur.
- Testler (geçici kökler): liste sırası ve eleme (desen dışı, bağ dizin, bağ video, nlink 2, video yok, geçersiz tarih, uygulamanın kendi işi); kök yok; kimlikte `..`, `%2e%2e`, `%2f` → 404; medya bağ/kaçış reddi, Range 206, eksik 404; YAYIN ayrıştırma (gerçek biçim, açıklama içinde ``` geçen, eksik bölüm, bozuk); çerezsiz 403; hiçbir istek dosya yazmaz (dizin özeti önce/sonra aynı).

**Çekirdek (Swift)** (`Modeller`, `Istemci`/`StudyoAPI`, `PaketModeli.swift`, `Rota`, `Kurallar`, testler)
- `paketler()`, `paketOku(kimlik:)`, `paketMedyaURL(kimlik:anahtar:)`, paket medyası için var olan `medya` yoluyla aynı akış (tavan, iptal, yönlendirme reddi).
- `Rota.paket(kimlik)`. Liste sunucu hazır olunca, bir iş `bitti`'ye geçince ve pencere öne gelince yenilenir (3 sn'lik yoklamaya eklenmez); sayaçlı, geç yanıt yenisini ezmez. **404 → bölüm gizli** (eski sunucu). Hata → bölüm başlığı altında tek satır "önceki videolar okunamadı: …"; eldeki liste kalır.
- Var olan `BittiOturumu` ile ortak bir salt okunur kaynak protokolü/değeri paylaşılır (Finder, yol kopyala, rapor, görseller, video); durdur/sürdür/onay hiçbir yerden çağrılamaz. Paletteki "Finder'da göster" paket ekranında da çalışır; palete paket kayıtları gezinme komutu olarak eklenir.
- Adım şeridi paket ekranında gizli (adım bilgisi yok); konum adı `<ad>`.

**Ekran:** `KenarListe`'de "İşler"in altında "Önceki videolar" (satır: ● + ad + `21.11.2026`); boşsa bölüm yok. Ekran: var olan bitmiş video düzeni; üstte `<ad>` · 21.11.2026 · **uygulama kaydı yok**. Yayın metni yoksa "yayın metni bilinmiyor", rapor yoksa "rapor bilinmiyor", görsel yoksa "görsel bilinmiyor" (hata değil). Ekran yazıları bölümü gösterilmez. Başlık "Ajanın yazdığı, onaydan geçmeyen metinler" aynen.
- `--onizleme paket` (fikstür `masaustu/Ornekler/paket.json`, `paketler.json`).

**Doğrulama:** `npm --prefix arayuz test`, `run denetle`, `masaustu/paketle.sh --test`, Birleşim testi (paketler ucu 200 ve biten iş listede **yok**), `duman -- --dene`. Gerçek klasörlere karşı ajan çalıştırmaz; ana oturum salt okunur dener.
**Commit:** `feat: önceki videolar (salt okunur inceleme paketleri)`
