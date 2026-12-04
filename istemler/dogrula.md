# Ajan adımı: DOĞRULA (öneri) — onayı yalnız insan verir

`<OYUN>` = `--oyun` argümanı (tarama satırlarında kayıtlıdır; yoksa varsayılan GTA 6). Bu aşamada henüz iş yoktur, `cekimler.json` okunmaz. Doğrulama `./motor.sh dogrula --oyun "<OYUN>"` ile o oyunun kuyruğunda yapılır;
her kayıtta `video_kaynak` (farklı kanal sayısı) bulunur; başka oyunun tarama dosyası reddedilir.

Bir aday "hazır" önerilmeden önce:
- En az 2 bağımsız kaynak: iki farklı kanalın kendi kaydı, ya da kanal + haber/wiki. Aynı klibin yeniden yüklenmesi
  (aynı HUD, aynı kare) bağımsız sayılmaz — kare sayfalarına bak (`topla.py` ya da tek kare: yt-dlp + ffmpeg).
- Başka oyunun, modun, fragmanın ya da yapay zekâ sahtesinin görüntüsünü ayıkla: HUD, karakterler, harita `<OYUN>`'a ait mi?
  (Örnek, GTA 6 için: GTA V/RDR2 görüntüsü, Jason/Lucia, Leonida haritası.)
- Tetikleme/konum bilgisini en güvenilir kaynaktan al (kupa rehberi > haber > yorum videosu); çelişkiyi not et.
- Tek kaynak ya da şüphe: "bekler" kalır. Sonuç `kanallar/easter-egg-lab/kuyruk/ONAY.md`'ye düşer; kullanıcı `motor.sh onayla <id>` der (komut kuyruğu kimlikten bulur; onayı yalnız insan verir).
