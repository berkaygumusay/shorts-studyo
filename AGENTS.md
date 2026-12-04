# Easter Egg Lab (Shorts motoru + Shorts Stüdyo) — ajan yönergesi

**Önce `beyin/README.md`'yi oku**: projenin durumu, sistemin nasıl çalıştığı, kanal, tasarım dili, çalışma biçimi ve günlük oradadır. Önemli bir işi bitirince `beyin/gunluk.md`'ye tarihli giriş ekle.

Bu depo Claude Code, Codex ve Antigravity ile aynı biçimde çalışır. Üretim akışı
`.agents/skills/gta6-easteregg-shorts/SKILL.md` içindedir. Üretime başlamadan onu ve `README.md`'yi oku.
YouTube yükleme isteklerinde `.agents/skills/youtube-short-yukle/SKILL.md`'yi kullan.

- Giriş noktası `./motor.sh` (argümansız: kullanım). Ajan adımlarının talimatları `istemler/*.md`.
- Easter Egg Lab veri ve marka köklerinin varsayılanı `kanallar/easter-egg-lab/` altındadır. Etkin yolu `python3 bin/oyun.py yol <kök>` ile çöz. Eski veri için önce `python3 bin/eel_tasi.py --kuru` çıktısını incele.
- **YouTube yükleme:** Kullanıcı hazır bir videoyu yüklemeyi açıkça istediğinde Chrome üzerinden Easter Egg Lab kanalına **Gizli** olarak yükle. Rutin yükleme onayını tekrar isteme.
- Üretim motoru inceleme paketi çıkarır. Ajan mesaj göndermez ve zamanlayıcıyı kullanıcı onaysız açmaz.
- **Onay yalnız insanın:** `./motor.sh onayla <aday_id>` komutunu kullanıcı söylemeden çalıştırma.
- `bin/kontrol.py` düşürürse paket çıkmaz; kuralı gevşetmek için kodu değiştirme, metni/kurguyu düzelt.
- Yalnız doğrulanmış bilgi yaz; bilinmeyeni "bilinmiyor" diye bırak.
- Görünüm tek yerden: `ayar.json > stil`.

English: start with `beyin/README.md` (project brain: status, system, channel, design, decisions, log). This repo runs the same way in Claude Code, Codex and Antigravity. Read the skill above and `README.md` first.
When the user explicitly requests a ready video upload, follow the YouTube upload skill and save it as Private in Chrome. The production pipeline ends with a review package. Never send messages, approve candidates, or enable the scheduler on the user's behalf.
