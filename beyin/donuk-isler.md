# Donuk işler (uygulama donukken bekleyenler)

4 Aralık 2026'dan beri `masaustu/` ve `arayuz/` donuk ([sohbetten-uretim.md](sohbetten-uretim.md)). Bu listedeki işlere dokunulmaz. Yalnız üretimi engelleyen bir hata, kullanıcıya sorulduktan sonra düzeltilir. Donukluk bitince buradan sırayla alınır.

## Uygulama (masaustu/)
- k16 (BID Öner bekleme, yeniden bağlanma, "Yeniden öner") 4 Ara'da main'e girdi. Küçük notlar: eski sunucunun 409 yolunda öneriler sınıfsız görünür ve "seri planla" pasif kalır (yeni sunucuda oluşmaz); "Öneri arka planda sürüyor." bilgisi sınıf adını söylemiyor.
- Sır aracısı: açılıştaki Anahtar Zinciri izni sırasında sayaç durdurma ve bekçi betiğinde fd 4 kapatma dfdb749'da yapıldı. "Sırları taşı" ve yeni kayıtların erişim listesi 4 Ara'da gerçek Anahtar Zinciri'nde doğrulandı. Uçtan uca okuma (uygulama → motor.sh → sunucu fd 4) canlı bir işte henüz görülmedi.
- Uygulamadan Gizli yükleme yalnız sunucunun ürettiği bölümlerde çalışır; sohbetten üretilen bölümleri tanımaz.

## Sunucu (arayuz/)
- Ücretli Cartesia ile ilk uçtan uca PA koşusu sunucu üzerinden hiç yapılmadı.
- `ayar.json`'u ortak ve EEL anahtarları olarak bölmek.
- Cartesia `kelime_zamani` bayrağının gerçek bir denemesi.
- Ertelenen Plan 3 B2 maddeleri: [plan-3-backend-kararlar.md](../docs/superpowers/plans/plan-3-backend-kararlar.md).
- Ajan sahne kodu için tam yalıtım (SES). Ayrıntısı yazılı değil; bilinmiyor.
- Uygulanmamış iki yama karar bekliyor: `~/Developer/eel-is-sil/.superpowers/codex/pa4-yarim.patch`, `ocr4-masaustu.patch` (ikisi de eski yarım işin yedeği; büyük olasılıkla gereksiz).

## Sırlar
- Eski Anahtar Zinciri kayıtları (`shorts-studyo.youtube`, `shorts-studyo-claude`, `sliverstudio-cartesia`) silinmedi. Bir hafta sorunsuz çalışırsa kullanıcı onayıyla silinecek. **Dikkat:** sohbetten ses üretimi şu an `sliverstudio-cartesia` kaydını kullanıyor; silmeden önce başka yol kararlaştırılmalı.
- Sunucunun sırları aracıdan gerçekten okuması, ilk gerçek ajan/Cartesia işinde doğrulanmadı.
