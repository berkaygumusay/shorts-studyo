# Plan 1 başlangıç ölçümü (arayuz dalı, 22 Kas 2026)

- `tests/smoke.sh`: çıkış 1. Geçen maddeler: shell syntax, python syntax, ayar.json, skill görünürlüğü, motor.sh usage, ajan-kur.sh kur/kaldır/üzerine yazma. Zamanlayıcı ön ayarı maddesinde (`FAIL preset claude`) düşüyor; sebep bu Mac'te `flock` kurulu değil. Düzeltilmedi, beklenen durum.
- `./motor.sh kontrol bigfoot`: çıkış 0.
- Ölçüt: bugün geçen madde geçmeye devam eder.
