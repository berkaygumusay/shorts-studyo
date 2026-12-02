# Seri: Şarkıların Hikâyeleri — seri kuralları ve senkron notları (güncel özet: `VIDEO-URETIM-KILAVUZU.md`)

Adım adım akış: `workflow/sarki-bolumu.md`.

## Kurallar 
- Şarkıdaki yerler, nesneler ve adlar videoda birebir gösterilebilir (örn. otelin tabelası "HOTEL CALIFORNIA"). Yayın sorumluluğu kullanıcıda.
- Şarkı sözleri ekrana uzun alıntı olarak yazılmaz. Gerekirse kullanıcı Instagram'ın kendi söz özelliğini ekler.
- Videoda müzik üretilmez. `publish/final.mp4` sessizdir. Şarkıyı kullanıcı Instagram'da müzik kütüphanesinden ekler.
- Şarkılı önizleme sadece yerelde, `preview/` altında tutulur. `publish/` klasörüne girmez.

## Senkron akışı
1. Kullanıcı, Instagram'da kullanılacak sürümle aynı kaydın ses dosyasını verir. Bu dosya sadece analiz için kullanılır.
2. Kayıt analiz edilir: vuruşlar, ölçü başları ve bölüm sınırları `timeline.json`'a yazılır. Grup kayıtlarında tempo kayar, bu yüzden sabit BPM kullanılmaz.
3. Videonun 0. saniyesi belirgin bir ölçü başına (örn. nakarat girişi) denk gelir. Kullanıcı Instagram'da şarkıyı tam bu saniyeden başlatır.
4. Hareketler vuruş haritasına oturur. Kontrol için `beatcheck.py`'nin vuruş haritası modu kullanılır (henüz yazılmadı). Instagram'da başlangıç noktası hassasiyeti ölçülene kadar tek karelik sert kesimler yerine ±0,1 sn toleranslı hareketler tercih edilir.
5. İlk bölümden önce 10 sn'lik bir kalibrasyon klibi yapılır. Klipte bilinen vuruşlarda flaşlar var. Kullanıcı şarkıyı Reels editöründe ekler (yayınlamadan) ve kaymayı bildirir.

## Doğrulanmamış (uygulamada kontrol edilecek)
- Şarkının kullanıcının hesabında seçilebilir olup olmadığı. İşletme hesaplarında kütüphane kısıtlı; bölgeye göre de değişiyor.
- Başlangıç noktası seçicisinin hassasiyeti.
- Reels'te müzik klibinin en fazla kaç saniye olabildiği.

## Kimlik
A/B/C sabit-şablon yönleri denendi ve bırakıldı (2026-11-15): her şarkı kendi stilini alır. Güncel kimlik: `brand/BRAND.md`, giriş afişleri: `brand/kimlik/giris/`.

## Video senaryosu (anlatım metni) — zorunlu adım (2026-11-15)
Hikâyenin nasıl kurulacağı: **`brand/kimlik/ANLATI-SABLONU.md`** (tek omurga, 6 bölümlük yay). Aşağıdaki kurallar biçimle ilgilidir.
Her bölümün bir **anlatım senaryosu** vardır: bir ses modelinin okuyacağı cümleler. TTS şimdilik kapalı olduğu için bu cümleler ekranda **kinetik altyazı** olarak gösterilir; ileride TTS açılırsa aynı metin seslendirilir.
- Dosya: `script/narration.json` → `{"lines":[{"id","text","facts":[...],"bar","beat","bars_hold"}]}`. Zaman saniye değil, `timeline.json`'daki ölçü/vuruş ile verilir. `script/lines.json` buradan üretilir (kind: "narration").
- Her cümle `research/facts.json`'daki kaynaklı bir bilgiye dayanır (factlint). Şarkı sözü alıntılanmaz; anlatı kendi cümlelerimizle anlatılır.
- Ses: konuşma dili, hikâye anlatır gibi, sıcak; tam cümleler (≤ 16 kelime), manşet/etiket dili yok. 1. cümle kanca (hook) olur.
- Yoğunluk: okuma süresi ≥ karakter/12 + 1 sn (readcheck). Yaklaşık 2,5 kelime/sn üstüne çıkılmaz.
- Yerleşim: anlatım tercihen şarkının **enstrümantal** bölümlerine konur (sözlü kısımla yarışmasın). Cümle girişleri ölçü başlarına oturur.
- Ekranda: altta sabit yazı bloğu (y 1400–1680), güvenli alanda ve 3:4 kırpmanın (y 240–1680) içinde; satır satır vuruşa göre basılır.
- Akış: Araştırma → facts.json → **senaryo (narration.json)** → konsept (her cümle için görsel) → stil kareleri → film → kontroller.
