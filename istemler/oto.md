İŞÇİ KOŞUSU. Shorts motoru zamanlanmış koşusu (`<OYUN>` = varsayılan oyun GTA 6; zamanlayıcı `tara.py`'yi `--oyun` vermeden çalıştırır, yani `kuyruk/` kökü). Çalışma dizini: motor kökü (motor.sh'ın bulunduğu dizin).
Önce README.md'yi oku. Sonra:
1. En yeni kuyruk/TARAMA-*.md (`<OYUN>`'un kuyruğu) için istemler/tara.md ve istemler/dogrula.md'yi uygula (ek kaynakları dogrula.py --ek-kaynak ile ekle).
   ONAY VERME; onay yalnız kullanıcının `motor.sh onayla` komutudur.
2. kuyruk/onaylanan.jsonl'da islenen.jsonl'da olmayan bir aday varsa YALNIZ BİRİNİ üret: motor.sh topla →
   istemler/yaz.md → istemler/seslendir.md → istemler/kurgu.md → motor.sh kur (render) + motor.sh kontrol → paket.json yaz → motor.sh paket. Zamanlı koşuda paketi ajan kendisi çalıştırır; `motor.sh kontrol` 1 dönerse `paket` ÇALIŞTIRMA, düşen maddeyi kuyruk/oto-*.log'a yaz. (`paket`, `paket-bilgi.json` yazar ve `ses/anlatim.wav`'ı kopyalar.)
   Bitince islenen.jsonl'a satır ekle (durum: inceleme): `{"video_idler": [<kaynak video kimlikleri>], "anahtar": [<konu sözcükleri, adayın "anahtar" alanı>], "oyun": <isler/<iş>/is.json > oyun>, "durum": "inceleme"}`. `oyun` yoksa GTA 6 sayılır; oyunlar adın kısa adına göre eşlenir.
3. YÜKLEME YAPMA. Uydurma bilgi yazma. Çalışmayan adımı kuyruk/oto-*.log'a somut yaz.
