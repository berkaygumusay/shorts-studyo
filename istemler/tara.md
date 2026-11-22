# Ajan adımı: TARA puanlama

`<OYUN>` = `cekimler.json > ayar.oyun.ad` (yoksa varsayılan GTA 6). Bu istem oyundan bağımsızdır.

Girdi: `<OYUN>`'un kuyruğundaki en yeni `TARAMA-<son>.md` ve `.jsonl` (makine kümeleri, kaba puan). Varsayılan oyun `kuyruk/` kökünü,
diğer oyunlar `kuyruk/<kısa ad>/` dizinini kullanır; aday kimliği `<kısa ad>--<konu>`'dur. Tarama `./motor.sh tara --oyun "<OYUN>" --tur <anahtar>`
ile yapılır (başka oyun için `--tur` zorunlu; türler `ayar.json > turler`, `uretilebilir: false` olanın sorgusu yoktur).
1. Her kümenin örnek başlığına ve açıklamasına bak; aynı easter egg'i anlatan kümeleri birleştir, alakasızları (liste
   videosu, söylenti, fragman analizi, mod, başka oyunun videosu) at.
2. ADAYLAR ölçütleriyle 1–5 puan ver (örnek ölçütler; tür başka bir şey istiyorsa `ayar.json > turler > <tür> > aciklama`'ya bak): G görsel tuhaflık (ilk karede gösterilebilir mi), M merak ("ne anlama geliyor"),
   K küresel anlaşılırlık (dil/kültür bağımsız), B görüntü bulunabilirliği (>= 2 kaynakta temiz kesit), T tazelik.
   Sürprizbozan (hikâye sonu, karakter ölümü) varsa işaretle; öne çıkarma.
3. Web aramasıyla (Claude Code: WebSearch; Codex ve Antigravity: yerleşik web araması) `ayar.json > tara.haber_siteleri` üzerinde konu adını ara; bulunan haber/wiki sayfasını
   `bin/dogrula.py [--oyun "<OYUN>"] --ek-kaynak <aday_id>=<url>` ile ekle (bu ikinci bağımsız kaynak sayılır).
4. Reddit RSS/JSON 403 verir (20 Kas); deneme. X gönderilerine erişim yok; X linkleri yalnız haberde geçiyorsa aktarılır.
5. Sonuç: `kuyruk/ADAYLAR-<tarih>.md` (tablo + en iyi 3 gerekçeli). Uydurma yok: bilinmeyen alan "bilinmiyor".
