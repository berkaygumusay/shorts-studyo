# 06 — Çalışma biçimi (ajanlar için)

## Kim ne yapar (kullanıcı kararları)

- **Ana oturum (Claude Opus):** yönetir, plan ve brif yazar, doğrular, birleştirir. Kendisi kod yazmaz.
- **Kodu Codex yazar:** `gpt-6.2-sol`, muhakeme `high`, **hızlı kip** (`service_tier="priority"`). 26 Kasım'a dek kodu Sonnet alt ajanları yazıyordu.
- **Denetim Opus alt ajanlarında.** Her aşama sonunda bağımsız, dar ve hedefli denetim.
- Büyük işler paralel **yan oturumlarda** (ör. Plan 3'te backend + frontend), her biri kendi worktree'sinde,
  depo dışında (`~/Developer/...`); ana oturum birleştirir.

## Codex çağrısı

```bash
codex exec -m gpt-6.2-sol -c model_reasoning_effort=high -c 'service_tier="priority"' -c 'notify=[]' \
  -s workspace-write --ephemeral -C <worktree> -o <worktree>/.superpowers/codex/<görev>-rapor.md - < <brif>
```

- Brif şablonu zorunlu: `docs/superpowers/plans/plan-3-codex-brifi.md` (bağlam, tam yapılacak, testler, yasaklar, bitti tanımı, rapor biçimi). Kullanıcı: "promptlar detaylı ve sıkı olmalı".
- Codex kum havuzunda çalışan: `npm --prefix arayuz test -- <dosya>`, `denetle`, git okuma. Çalışmayan: `uv`/pytest, `swift build/test`, `paketle.sh`. Bunları ve commit'i oturum yapar.
- `danger-full-access` kullanılmaz. `notify=[]` şart (ekrana pencere gelmesin).

## Kullanım sınırları

- 5 saatlik Claude penceresi **%85'e gelince** her şey temizce durur (görev sınırında commit, WIP commit, artık süreç yok). Haftalık ~%90'da da durulur.
- Opus denetimlerini dar tut; toplu ekran çizimlerini gereksiz yapma.

## Ekran ve makine nezaketi

- Testler ve önizleme **ekrana pencere getirmez** (`EkransizPencere`); gerçek uygulamayı açan duman testi yalnız kullanıcı izniyle.
- Yapay CPU yükü, test tekrar döngüsü, arka planda bırakılan süreç yasak; arka plan süreçleri `trap` ve süre sınırıyla.
- Disk az: büyük indirme (> 200 MB) ve kopya öncesi sor/denetle, iş sonunda artıkları sil.
- Uygulama ya da sunucu açıkken depoda dosya değiştirme (bütünlük kapısı kalıcı kilit koyar); önce kullanıcıdan kapatmasını iste.

## Git

- Uzak: `origin` = `github.com/berkaygumusay/shorts-studyo` (kullanıcının özel deposu). Eski `fornhere` deposuna asla push yok.
- `main`'e birleştirme ve push kullanıcı onayıyla; push sonrası GitHub Actions denetlenir.
- EEL çalışma verisi `kanallar/easter-egg-lab/` altındadır. `kuyruk/ONAY.md` ile `izin/SABLON.md` izli şablonlardır. `ONAY.md` üretimden sonra yerel değişiklik içerebilir, bu değişiklikler commit'lenmez. `arsiv/` ve `.superpowers/` kökte git dışıdır.
- Yedek dal: `yedek/plan-3-oncesi-2026-11-25`.

## Yeni bir oturum başlarken

1. `beyin/README.md` → `03-durum.md` → `gunluk.md` (en üst girişler).
2. İş koda dokunacaksa `02-sistem.md` ve ilgili README'ler.
3. Bitince `gunluk.md`'ye giriş, gerekirse `03-durum.md` güncelle.
