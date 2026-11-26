# Plan 3: Codex kodlama ajanı (gpt-6.2-sol, high) — çağrı ve brif şablonu

Kullanıcı kararı (2026-11-26): kodu Codex yazar; Opus oturumu brif yazar, derler, test eder, commit'ler, Opus alt ajanı denetler.
Codex yalnızca brifte yazanı bilir: oturumun geçmişini, spec'i, kararları görmez. **Brif eksikse kod da eksik olur.**

## Çağrı (yalnız bu biçim)

```bash
codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' \
  -s workspace-write --ephemeral -C <worktree mutlak yolu> \
  -o <worktree>/.superpowers/codex/<görev>-rapor.md \
  - < <worktree>/.superpowers/codex/<görev>-brif.md
```

- `service_tier="priority"` = Codex'in "Fast" kipi (2x hız, ChatGPT kullanımından daha çok yer; kullanıcı kararı 26 Kas).
- `-o` yolu `..` içermez (Codex normalize yol ister). Brif dosyası `.superpowers/codex/` altında (git dışı).
- `danger-full-access`, `--dangerously-*`, `--add-dir ~` ya da ev dizini geneli verme. `notify=[]` zorunlu (ekrana pencere gelmesin).
- Arka planda çalıştır (`run_in_background`), en çok 30 dk; aynı worktree'de aynı anda tek Codex. Bitince `git status` ve `git diff --stat` ile ne değiştiğine bak.
- Kum havuzunda çalışan: `npm --prefix arayuz test -- <dosya>`, `npm --prefix arayuz run denetle`, `git diff/status/log`. Çalışmayan: `uv run`/pytest, `swift build/test`, `paketle.sh`, önizleme. Bunları ve tam testi **oturum** koşar; hatayı yeni bir Codex turuna brif + hata çıktısıyla verir.
- Commit'i Codex atmaz; oturum atar (attribution satırıyla).

## Brif şablonu (her bölüm zorunlu; boş kalan bölüm = brif hazır değil)

```markdown
# Görev <kimlik>: <tek cümle sonuç>

## Bağlam (Codex bunları bilmiyor)
- Proje: Shorts Stüdyo — <2-3 cümle: bu parçanın hattaki yeri>.
- Worktree: <yol>, dal <ad>. Dil/araç: <TS strict + vitest | Swift 6 / SwiftUI macOS 14 | Python 3.10+>.
- İlgili dosyalar ve okuman gereken yerler (satır aralığıyla): …
- Var olan desenler (aynen uy): <isimlendirme Türkçe ASCII, hata türleri, test yardımcıları, örnek benzer kod yolu>.

## Yapılacak (tam olarak)
1. <dosya:fonksiyon> — <imza tam olarak> — <davranış, girdi→çıktı, sınır durumları, hata iletisi metni birebir>
2. …
(Spec'teki kesin değerler, alan adları, JSON şekli, metinler burada birebir.)

## Testler (önce yaz, kırmızıyı gör, sonra kod)
- <test dosyası> :: <test adı> — <assert'ler, değerlerle>
- Sınır/hata durumları: <liste>
- Çalıştır: <yalnız kum havuzunda çalışan komutlar>. Çalıştıramadıklarını raporda "koşulmadı" diye yaz.

## Yapma (kesin yasaklar)
- Şu dosyalar dışında değişiklik yok: <izinli liste>. Özellikle: `bin/kontrol.py` ve `bin/oyun.py` kurallarını gevşetme; `masaustu/` ↔ backend dosyalarına çapraz dokunma; gerçek `isler/ kesif/ kuyruk/ inceleme/`.
- İki insan kapısını (konu onayı, metin onayı) atlatan, otomatik tetikleyen ya da klavye/⌘K ile geçen yol yok. Ücretli çağrı (Cartesia, ajan) ya da ağ yok. Yükleme, mesaj, zamanlayıcı yok.
- Sır yazdırma/günlükleme yok. Pencere açma (NSWindow sıralama, `open`, uygulama başlatma) yok. Yapay CPU yükü, test tekrar döngüsü, arka planda bırakılan süreç yok.
- Var olan testi zayıflatma, atlama, zaman aşımı büyütme yok; düşen testi kodla düzelt. Kapsam dışı "iyileştirme", yeniden adlandırma, biçim değişikliği yok.
- Commit atma.

## Bitti tanımı
- <ölçülebilir kriterler>; tür denetimi temiz; yazdığın testler geçiyor (koşabildiğin kadarı).

## Rapor (yanıtının tamamı, bu biçimde)
- DURUM: BITTI | ENGEL (<neden>) | SORU (<tek soru>)
- Değişen dosyalar: …
- Koşulan komutlar ve son satırları / çıkış kodları: …
- Koşulamayanlar: …
- Briften saptığın her yer ve nedeni: …
- Emin olmadığın noktalar: …
```

## Oturumun kendi kuralları
- Brifi yazmadan önce ilgili kodu kendin oku; imzaları, alan adlarını, metinleri tahmin etme. Brif uzun olabilir; belirsiz olamaz.
- Büyük görevi 1-3 dosyalık Codex görevlerine böl (her biri kendi testleriyle). Aynı dosyaya aynı anda iki Codex verme.
- Codex raporu "BITTI" dese de: diff'i oku, kendi testlerini koş (Swift/pytest dahil), sonra Opus denetimine ver. Düzeltme turları yine brif + somut hata/bulgu ile Codex'e gider (en çok 3 tur; sonra oturum karar verir, kararlar dosyasına yazar).
- Codex kum havuzu ya da kota yüzünden çalışmazsa: dur, ana oturuma yaz; kendiliğinden Sonnet'e dönme.
