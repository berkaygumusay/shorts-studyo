# Plan 1 sonuç ölçümü (Görev 8, uçtan uca doğrulama)

Tarih: 2026-11-22. Ürün kodu değiştirilmedi; yalnızca çalıştırıldı ve ölçüldü.

## 1. Testler

`uv run --with pytest --with pillow --with numpy pytest tests/ -q` -> `72 passed in 27.12s`

## 2. `kontrol bigfoot`

- `./motor.sh kontrol bigfoot` çıkış kodu: **0** (yeniden render yok; yalnız kural tablosu yazdırıldı).
- `isler/bigfoot/kontrol/kareler.jpg` var (1,0 MB), `isler/bigfoot/kontrol/kanca-3sn.jpg` var (308 KB).
- `git status --short`: yalnız ` M kuyruk/ONAY.md` (plan öncesinden gelen değişiklik; commit edilmedi).

## 3. Tarama (ağ kullanan tek adım)

Komut:

```
./motor.sh tara --oyun "Red Dead Redemption 2" --kisa-ad RDR2 --takma "RDR 2" --yayinci "Rockstar Games" --tur gizem --n 5 --detay 20
```

- Duvar süresi: **50 sn**, çıkış kodu 0. (Üç yt-dlp araması: `mystery`, `creepy secret`, `unexplained mystery`; kümülatif benzersiz 40 -> 67 -> 76.)
- **76 benzersiz video, 18 konu kümesi** (detay isteği 20; yalnız 18 küme vardı). `--n 5` yüzünden tarama tablosunda ilk 5 aday listelendi; `dogrula` hepsini (18) kaydetti.
- Oluşan dosyalar yalnız `kuyruk/red-dead-redemption-2/` altında: `TARAMA-20261122-0350.md`, `tarama-20261122-0350.jsonl`, `dogrulama.json`, `ONAY.md`.
- Kimlikler hepsi `red-dead-redemption-2--…` ile başlıyor (kayıt sayısı 18, hepsi bu önekle).
- `./motor.sh dogrula --oyun "Red Dead Redemption 2"` çıkış kodu 0 (iki kez çalıştırıldı, ikincisi çıkış kodunu doğrulamak içindi; sonuç aynı). Sonuç: **1 hazır, 17 bekler, 0 kara liste**.
- Onay verilmedi, indirme/topla/seslendirme yapılmadı.

### Aday listesi

Tarama tablosundaki ilk 5 (id, örnek başlık, `video_kaynak`, `durum`):

| id | örnek başlık | video_kaynak | durum |
|---|---|---|---|
| `red-dead-redemption-2--scariest` | SCARIEST Easter Eggs in Red Dead Redemption 2 (RDR2 Easter Eggs) | 2 | hazir |
| `red-dead-redemption-2--haunted` | I Accidentally SOLVED an old Red Dead Redemption Mystery... (Tumbleweed Haunted) | 1 | bekler |
| `red-dead-redemption-2--scary-biome` | How SCARY Is Every Biome In RDR2? | 1 | bekler |
| `red-dead-redemption-2--only-reference-arthur` | This Is The ONLY Reference To Arthur In RDR1 | 1 | bekler |
| `red-dead-redemption-2--immoral-linger-chapter` | Why it's Immoral to Linger in Chapter 2 \| Red Dead Redemption 2 | 1 | bekler |

`dogrulama.json` içindeki diğer 13 aday (hepsi `video_kaynak` 1, `durum` bekler):

- `--creepiest-places-creeped`: Red Dead Redemption 2: 7 Creepiest Places That Creeped Us Right Out
- `--last-step-spider`: I Found the Last Step of the Spider Web Mystery (RDR2)
- `--creepiest-chance-encounters`: 5 Creepiest Chance Encounters #1 (Red Dead Redemption 2)
- `--freakier-than-thought`: 10 Red Dead Redemption 1 & 2 Locations FREAKIER Than You Thought
- `--mysteries-solved-almost`: 3 Mysteries Solved or Almost Solved Thanks to Game Files (Red Dead Redemption 2)
- `--curse-valentine-visited`: The Curse of Valentine, Re-Visited - Red Dead Redemption 2
- `--didn-know-about`: 5 Secrets You Didn't Know About #12 (Red Dead Redemption 2)
- `--unsolved-mysteries-explained`: Every Red Dead 2 Unsolved Mysteries Explained
- `--hardest`: The HARDEST Secrets to find in Red Dead Redemption 2 | RDR2
- `--creepy`: 13 Creepy Locations, Secrets & Easter Eggs in Red Dead Redemption 2
- `--disturbing-creepy-things`: 15 Most Disturbing and Creepy Things In Red Dead Redemption 2
- `--something-strange-happens`: Something Strange happens if John breaks into his house in Undead Nightmare
- `--gertrude-braithwaite-numbers`: Gertrude Braithwaite's Numbers Finally Solved - Spider Web Mystery (RDR2)

Hazır olan tek aday `--scariest`: ZacCoxTV "SCARIEST Easter Eggs in RDR2" (2018) ve Strange Man "10 Scariest Secrets" (2023). İki kanal da bir "en korkunç sırlar" liste videosu; aynı tek bir gizemi göstermiyor.

### Adaylar gerçekten RDR2 gizemi mi, yoksa gürültü mü?

Dürüst değerlendirme: **çoğu gürültü veya geniş liste videosu; "tek gizem = tek aday" beklentisine az uyuyor.**

- Gerçek, tek konulu RDR2 gizemleri: `last-step-spider` (Örümcek Ağı gizemi), `gertrude-braithwaite-numbers` (aynı gizemin parçası), `curse-valentine-visited`, belki `mysteries-solved-almost` ve `haunted` (Tumbleweed; RDR1 bölgesi ama RDR2 ile bağlantılı anlatılıyor).
- Liste videoları (konu kümesi aslında bir "N tane şey" listesi): `scariest`, `creepiest-places-creeped`, `creepiest-chance-encounters`, `freakier-than-thought`, `didn-know-about`, `unsolved-mysteries-explained`, `hardest`, `creepy`, `disturbing-creepy-things`. Küme kimlikleri ("creepy", "hardest", "scariest") konu değil, sıfat; tek bir kolay çekilebilir gizemi temsil etmiyor.
- Yanlış oyun: `something-strange-happens` (Undead Nightmare = RDR1 eklentisi), `only-reference-arthur` (RDR1'deki Arthur göndermesi), kısmen `freakier-than-thought` (RDR1 ve 2 karışık).
- Gizemle ilgisi yok / gürültü: `immoral-linger-chapter` (oyun ahlakı üzerine yorum), `scary-biome` (bölge korkutuculuk sıralaması).
- Konu kümesi bölünmesi: Örümcek Ağı gizemi iki ayrı kümeye düşmüş (`last-step-spider` ve `gertrude-braithwaite-numbers`); biri "bekler" gibi görünürken aslında iki bağımsız kaynak olabilir. `scariest` kümesindeki ikinci video başlığı "10 Scariest Secrets", yani küme iki liste videosunu eşleştirerek "hazir" olmuş; bu 2 kaynak şartını yanıltıcı biçimde karşılıyor.
- Not: GTA 6 için süzgeç başlıkları aynı yapıda çalışıyor; liste videolarını ve RDR1 videolarını elemek için oyuna özgü bir kara liste/ayırt etme henüz yok (bu Plan 1 kapsamı dışı, bir gözlem).

## 4. Kök (GTA 6) kuyruk sağlama toplamı

Taramadan önce `shasum kuyruk/*` (7 kök dosya) alındı, `dogrula` dahil her şeyden sonra aynı komutla karşılaştırıldı: `diff` boş, **bayt bayt aynı**. Özellikle:

- `kuyruk/dogrulama.json` `d0d51e26…` (önce = sonra)
- `kuyruk/onaylanan.jsonl` `eaa94571…` (önce = sonra)
- `kuyruk/ONAY.md` `cec3df59…` (önce = sonra)

`ls kuyruk` farkı yalnız yeni `red-dead-redemption-2/` dizini; doğrudan `kuyruk/` altına yeni dosya düşmedi.

## 5. Diğer gözlemler

- `ONAY.md` içindeki onay komutu `motor/motor.sh onayla …` yazıyor (`bin/dogrula.py:119`); depo kökündeki komut `./motor.sh onayla …`. Önceden var olan metin, bu planda değişmedi; yalnız not.
- `--n 5` tarama raporunu 5 satırla sınırlıyor ama `dogrulama.json` bunun dışındaki kümeleri de (18) tutuyor.
- `--detay 20` istendi, yalnız 18 küme vardı, bu bir hata değil.
- `git status --short` sonunda: yalnız ` M kuyruk/ONAY.md` (önceden vardı) ve bu sonuç dosyası. `kuyruk/red-dead-redemption-2/` git tarafından yok sayılıyor.
