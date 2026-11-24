# Native masaüstü uygulaması: kararlar ve devir (2026-11-24)

Dal `claude/masaustu-46c761`, taban fe71f92. Push yok, birleştirme yok. Kullanıcı elle denetimi geçti ("Sorunsuz, sil"), ardından React silindi; "Önceki videolar" kullanıcı isteğiyle eklendi.

**Son durum (b4a70a9):** Swift 448/448, vitest 545/545, uçtan uca (Birleşim) geçti, duman `--dene` geçti; pytest 132 geçti 1 atlandı; `kontrol bigfoot` 0 (b4a1735'de; sonrası `bin/`, `montaj/`, `ayar.json` değişmedi). Silme sonrası uygulama elle yeniden denenmedi.

## Kullanıcı adına verilen kararlar (hepsi geri alınabilir)
- Sunucu, tasarım notundaki listenin dışında değişti: `ana.ts` sinyalleri `process.on` (kapanış yarıda kesilmesin), `basla`/`duman` `node --import tsx` (tsx CLI sunucuyu SIGKILL ediyordu).
- Kenar listesi sabit genişlikte HStack (daralmaz). Kontrol raporu pencere içi panel. Günlükte yalnız saat.
- Tek pencere (`Window`); son pencere kapanınca uygulama sürer.
- Çıkış sorusu keşif sürerken de "Üretim sürüyor" der (tasarım metni).
- 1114c28–5f37162 commit'leri Sonnet yazdığı hâlde Opus imzası taşır; değiştirilmedi.
- Kapanış 12 sn + 3 sn (2b'nin 10 sn'lik kapanışına pay). Uygulama çökerse bekçi stdin EOF'tan 15 sn sonra grubu zorla kapatır.
- Bayat paketleme kilidi devralınmaz; ileti elle silinecek yolu söyler.
- Metin düzenleyici TextKit 1 + kendi geri al yığını; model kaynaklı değişiklikten sonra geri al geçmişi silinir. Düğmeye klavye odağıyken boşluk basmak yerel davranıştır (kısayol değil).
- Önceki videolar: adım şeridi yok, "uygulama kaydı yok"; uygulamanın yarım paketi gizlenir; kaydı okunamayan işin yarım paketi görünebilir (nadir, kabul).
- Ajan kipi yalnız "sahte": `./motor.sh masaustu` gerçek motorla açılır; sahte ajanın keşfi gerçek indirme, metin onayı ücretli seslendirme başlatır. 2b birleşene dek deneme için `npm --prefix arayuz run duman`.

## Bilinen, bırakılan küçükler
`masaustu/` korunan klasör: ajan koşarken Xcode/SourceKit dizinleme kilide yol açabilir. Finder hatası sunucu yeniden denemesinden sonra görünebilir. Gönderilmemiş düzeltme notu taslak sha'sına bağlı değil. Gerçek IME ve VoiceOver denenmedi. Uygulama kendi kapanış merdiveninde ölürse ~3 sn'lik pencere. Önceki videolar ayrıştırıcısında yorum içinde ``` + `## Notlar` sessiz kısaltma. Ekran görüntüsü izni yok; görünüm uygulamanın önizlemeleriyle ve kullanıcıyla doğrulandı.

## 2b (`claude/plan-2b-9ef509`) ile birleştirme (sıra kullanıcının kararı)
- Metin çakışması: `arayuz/README.md`, `package-lock.json` (elle değil, `npm install` ile üret), `src/ana.ts` (`istemciDizini` düşer, `onKosul` kalır), `src/sunucu.ts` (içe alımlar), `test/sunucu.test.ts` (**2b'nin model testleri kalır**, yalnız "istemci statik" silinir).
- Anlamsal: `test/paketler.test.ts:103` `modeller` ister; `BirlesimTestleri.swift` `/api/ajan/modeller` 404 → 200; `AJAN_KIPLERI`'ne "gercek"; README'lerdeki "gerçek ajan sonra"; birleşen çalışma ağacından yeniden paketle (`StudyoDepo`).
- Ana çalışma ağacında birleşmeden sonra `arayuz/istemci/dist` artığı kalır (izlenmez), silinebilir.

## Uygulayıcı kararları (defter, sırayla)
- | 2-11 | paketle.sh paths / full | 2: Files says two flags, Interfaces+Step3 need --test -> Ruling: include --test |
- | 3-4,10,14 | StudyoAPI protocol vs concrete Istemci | Ruling below |
- | 6-12,14 | pure rules | palette title test conflicts with free-text titles -> Ruling below |
- Ruling: Sonnet for all implementers, Opus for all reviewers — user's standing rule — cost: tokens
- Ruling: Task 2 includes paketle.sh --test — Interfaces/Step 3 require it — none
- Ruling: palet_kapi_komutu_yok asserts on PaletEylemi cases and the fixed command titles; record titles are free text and may contain "üretimde" — none
- Ruling: medyaURL, medyaCerezi, olayIstegi join StudyoAPI (views only see the protocol) — cost: fakes implement 3 more methods
- Ruling: --scratch-path instead of spec's --build-path — toolchain has no --build-path flag; same intent — none
- Ruling: preview PNGs go to the session scratchpad, not /tmp — none
- Ruling: Task 10 split into 10a (AcilisAkisi + tests) and 10b (views) — size
- Ruling: extra check after Task 11/15: ./motor.sh masaustu in motor mode with temp MOTOR_* roots, launch + quit only (flow would download / pay)
- Ruling: fixture-realism minors 1-5 of Task 2 fold into Task 3's dispatch as a separate commit — later tasks build on fixtures — tiny scope growth
- Ruling: Task 3 minors 1,2,5,7 (real config tests, name encoding, proxy off, SahteProtokol isolation) fold into Task 4's first commit — SSE reuses the hardened config
- Ruling: subagent commits use the trailer from their own system reminder (plan's fixed Opus trailer misattributed Sonnet work; 1114c28..5f37162 carry it, left as is) — report to user at end
- Task 4: Ruling on ⚠️ error visibility: stream shows no error itself; record loader and status poll surface errors — brief defines no surface — none
- Task 5: Ruling: change process.once -> process.on for SIGINT/SIGTERM in arayuz/src/ana.ts although spec lists server changes exhaustively — spec goal (clean stop, lock removed, motor children killed) is unreachable otherwise; kapat is idempotent — cost: one-line merge risk with 2b; TELL USER
- Task 5: Ruling: duman:sunucu script is Task 11's — fine
- Task 5: Ruling: package.json basla -> "node --import tsx src/ana.ts" (same consequence as Critical 1; load-bearing for orphan rule) — 2b may touch package.json; TELL USER. Fix round 2 dispatched.
- Task 6: Ruling: add DurumIsareti.bekliyor (symbol ◌, label "bekliyor") for waiting states — spec lists ◌ as "bilinmiyor / bekliyor" and requires true text labels — none
- Task 6: Ruling: also add .bitti (● "bitti") — same reason. Minors (userinfo links, trim, Int trap, palette bitti check, ISO dup, vacuous test loops, regression tests, sonRed!) fold into Task 7's first commit
- Task 8: review 2 Important. Ruling: onayBasarili(gonderilen: String) + yeniTaslagiAl(bekliyor:) replace plan signatures — safety gate must use the sent snapshot (React parity) — Task 13 brief adjusted. Fix round 1 to a52bbbe3ce37bcef5 AFTER Task 9 implementer finishes (no parallel writers)
- Task 10a: review 1 Important (TaslakDeposu lost on restart) + minors; fix round 1 -> a0f945118223a3c1d. Ruling: add Asama.kapandi (plan enum lacked it) — none
- Ruling: these 3 minors fold into the 10b fix round (a0f945118223a3c1d or 10b agent), after 10b lands — no parallel writers
- Task 10b: review 2 Important (menu shortcuts dead after startup; sidebar material). Ruling: fixed HStack accepted (spec leaves structure; mockup-identical; cost: no sidebar collapse) but .sidebar NSVisualEffect required. Fix round 1 -> a9c38f75e0674c8e0 (+10a minors)
- Ruling: 3 new minors (retry click dropped while stop pending; unowned->strong; ⌘K with window closed) fold into Task 12's first commit
- Task 12: complete (commits 5148c4a..cf4e6bd, review clean; controller swift 311/311). Ruling: 8 minors (step strip adimSeridiKonumu wiring, title constant, isBulundu aktif flag, strong model refresh, accessibility ignore on buttons, OlayGunlugu scroll, test name claim, konuBasligi double space) fold into Task 13's first commit
- Ruling: Space on a focused button is native activation, accepted (not a shortcut; boxes still required)
- Ruling: stale packaging lock now refused (manual delete) instead of taken over — simpler, safe
- Killed 15 leaked inatci test groups (crashed test runs, ppid 1, exact cmd match). Ruling: bekçi must escalate to SIGKILL ~15 s after stdin EOF (a stuck server would otherwise outlive a crashed app) — goes to Task 15 fix round
- Task 15: fix round 2 (open: unmarkText order, empty-mark unpublished). Ruling: remove deferred reseed entirely (unreachable). Round 3 to aa915cae8d6153e91. Controller at 2a33bdf: swift 405, arayuz 664/664, birlesim pass, duman tamam
- Task 18: fix round 1 (I1 closed). minor (deferred to final wave): Swift lock/cookie test PaketOturumuTestleri:264 vacuous; parser: only ## Notlar may follow last known section (+test); unreadable-record app job could list its half-built package (Ruling: accepted, rare)
- Ruling (final): quit prompt text "Üretim sürüyor" also for discovery — spec verbatim
- Güncelleme (birleşme b46be8c sonrası; yukarıdaki satırlar tarihçe olarak kalır): "Ajan kipi yalnız sahte" artık geçerli değil. 2b, b46be8c'de birleşti; Ayarlar'da kip seçici ("Sahte ajan (kayıtlı yanıtlar)" / "Gerçek ajan (Claude aboneliğinden harcar)"), varsayılan sahte. Gerçek kip yalnız kullanıcı seçip uygulamayı yeniden açınca ve ön koşullar (jeton, CLI, sandbox-exec) tamamsa açılır. "2b ile birleştirme" bölümündeki bekleyen adımlar yapıldı.
- Güncelleme: artık ajan kaydı ajan evinde değil `~/Library/Application Support/shorts-studyo-kayit/<isler-özeti>.json` (0700/0600) içindedir; kum havuzu bu dizini okuyup yazamaz. Öldürme yalnız sunucunun kendi `cliYolu` ikilisi ve kayıtlı başlangıç zamanı eşleşirse olur.
- Güncelleme: test koşusu `arayuz/` altına yazmaz (vite/vitest önbelleği os.tmpdir() altında); çalışan uygulamada yine de test/kurulum çalıştırma.
