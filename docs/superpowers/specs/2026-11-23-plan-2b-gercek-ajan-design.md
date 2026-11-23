# Plan 2b: gerçek ajan (Claude Agent SDK, kum havuzunda) — tasarım

Tarih: 2026-11-23 · Durum: kullanıcı onayladı (23 Kas) · Üst tasarım: `2026-11-22-shorts-studyo-arayuz-design.md`

## Amaç ve neden

Sunucu bugün yalnız kayıtlı yanıtları yeniden oynatan bir sahte ajanla çalışıyor. Plan 2b, aynı `Ajan` arayüzünün
arkasına kullanıcının Claude aboneliğiyle çalışan gerçek bir ajan koyar; böylece arayüz bir oyun adından paketlenmiş
videoya kadar gerçekten üretim yapar. Ajan güvenilmezdir ve sunucuyla aynı kullanıcıyla çalışır: HTTP katmanı onu
durduramaz (`plan-2a-kararlar.md`). Bu yüzden asıl iş, ajanı işletim sistemi düzeyinde kapatmaktır.

## Hedefler

1. `ARAYUZ_AJAN=gercek` ile tür, konu, metin, metin_duzelt, metin_denetle, kurgu ve kurgu_duzelt aşamaları gerçek
   ajanla çalışır; `ARAYUZ_AJAN=sahte` bugünkü gibi kalır.
2. Ajan kum havuzundadır: 127.0.0.1/::1'e ağ yok; motor.sh, npm, npx, node, uv, python3 ve kabuklar çalıştırılamaz;
   terminale, kabuk geçmişine, tarayıcı profillerine ve başka süreçlere erişim yok; ortam açıkça verilir, Cartesia
   anahtarı ve `ANTHROPIC_API_KEY` içermez; çalışma dizini depo dışındadır. Ajanın hiçbir aşamada yazma aracı
   yoktur ve depo içinde yazabildiği tek bir yol bile yoktur; kurgu taslağını sunucu yazar (karar 9).
3. `calistir` dönmeden önce ajanın süreç ağacı tamamen sonlanmıştır.
4. Aşama başına tur, süre ve (tahmini) bütçe sınırı.
5. Model arayüzden seçilir: bir genel model ve isteğe bağlı aşama başına model (kullanıcı kararı, 23 Kas).
6. Plan 2a/2c'den devralınanlar: `metin_denetle` yazar oturumunu sürdürmez; olay sıra numarası bellekte tutulur;
   uyarıların üretildiği metnin sha'sı saklanır, eşleşen kabulde metin yeniden denetlenmez.

## Hedef olmayanlar

- Docker/VM yalıtımı (kullanıcı A'yı seçti; aşağıda "Yaklaşımlar").
- Ajanın motor.sh çalıştırması ya da deneme karesi istemesi (kullanıcı "render sonrası bakış"ı seçti).
- Sınırların (tur/süre/bütçe) arayüzden değiştirilmesi; yalnız model değiştirilebilir.
- Yükleme, mesaj gönderme, zamanlayıcı. Değişmez.

## Olmaması gerekenler (çalışsa bile başarısızlık)

- Ajanın gerçek `~/.claude`'a (oturum dökümleri, `settings.json` kancaları) erişmesi.
- Jetonun ya da Cartesia anahtarının bir dosyaya, günlüğe, olay akışına ya da tarayıcıya yazılması.
- Ajan sürecinin ya da bir torununun `calistir` döndükten sonra yaşaması.
- `bin/kontrol.py`'nin gevşemesi; depo içine (özellikle korunan yollara) ajanın yazabilmesi.
- Testlerin gerçek kökleri kullanması, ağa çıkması ya da ücretli çağrı yapması.

## Kısıtlar ve spike bulguları (23 Kas, kullanıcı onaylı ücretli spike, ~9 küçük çağrı)

- SDK `@anthropic-ai/claude-agent-sdk@0.3.330`; `query()` Bun ile derlenmiş yerel bir ikili başlatır
  (`node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude`, CLI 2.1.330). node/cli.js yoktur; ripgrep
  ikilinin içindedir. Ajanın çalıştırması gereken tek program bu ikilidir.
- `spawnClaudeCodeProcess` ile ikili `/usr/bin/sandbox-exec -p <profil> <ikili> <argümanlar>` olarak, `detached: true`
  (kendi süreç grubu) başlatıldı: kimlik doğrulama, JSON şemalı çıktı (`structured_output`), oturum sürdürme
  (başka bir cwd'den de) çalıştı. Bunlar gerçek `~/.claude` ile ve Anahtar Zinciri okunabilirken sınanmıştı;
  seçilen düzen (ayrı yapılandırma dizini + jeton, taşınmış `HOME`, yalnız CLI ikilisi çalıştırılabilir, `security`
  ve Anahtar Zinciri kapalı) plan görev 1'de sınandı ve çalıştı (aşağıda; ayrıntı `plan-2b-kararlar.md`).
- **Görev 1 bulguları (23 Kas, kullanıcı onaylı 5 küçük ücretli çağrı, `claude-sonnet-5-5`, tahmini ≈ $0,08):**
  - Ayrı `CLAUDE_CONFIG_DIR` + `CLAUDE_CODE_OAUTH_TOKEN` + taşınmış `HOME` ile giriş ve şemalı çıktı çalıştı; oturum
    başka bir cwd'den sürdürüldü (oturumlar `$CLAUDE_CONFIG_DIR/projects/<kodlanmış cwd>/`). CLI yapılandırma dizinine
    `.claude.json`, `backups/`, `plugins/`, `policy-limits*.json`, `projects/` yazdı. Exec yalnız CLI ikilisi,
    `/usr/bin/security` ve Anahtar Zinciri kapalı, gerçek evden okunur yol yok: CLI'dan kaynaklı kum havuzu reddi yok.
    Jeton hiçbir dosyada bulunmadı. `onFailure: "block"` kabul edildi.
  - İlk denemeler 401 ("OAuth access token is invalid") verdi: jeton kopyalanırken kesilmişti (terminalde satır
    kayar). Yeniden kurulunca çalıştı. README jetonun tamamının kopyalanmasını ve uzunluğun jeton basılmadan
    denetlenmesini söyler.
  - CLI, içinde üst düzey `"$schema"` anahtarı olan `--json-schema`'yı reddetti (`z.toJSONSchema` bunu ekler):
    `outputFormat.schema`'dan bu anahtar çıkarılır.
  - Grep'in `path`'i iş dizininin kendisiyken EPERM (iş dizini okunur kök değil, yalnız alt dizinleri); `path` izinli
    bir alt dizin ve `additionalDirectories` = okunur dizinler iken çalıştı. Glob okudu; izinli dosya okundu; izin
    dışı dosya kum havuzunca reddedildi (EPERM), içerik sızmadı.
  - İzinli `taslak/`'a Write, `permissionMode: "dontAsk"` altında Claude Code'un kendisince reddedildi
    (`additionalDirectories`'te olsa ve `PreToolUse` `allow` dönse bile); dışarıya yazma da reddedildi. Bu yüzden
    karar 9.
- CLI varsayılan olarak `/tmp/claude-<uid>`'e yazar; `CLAUDE_CODE_TMPDIR`/`CLAUDE_TMPDIR`/`TMPDIR` çalışmaya özel
  dizine yönlendirilince sorun kalmadı. `/tmp/claude-<uid>` başka oturumların verisini taşır; asla açılmaz.
- `canUseTool`, `allowedTools`'ta çıplak adı olan araçlar için hiç çağrılmaz; yol denetimi `PreToolUse` kancasıyla
  yapılır (spike'ta doğrulandı: kanca reddetti; kanca kapalıyken kum havuzu da reddetti, içerik sızmadı).
- WebFetch 127.0.0.1'e gidemedi (kum havuzu); kum havuzu açıkken bile WebFetch yerel adresleri reddediyor.
- İptal: `abortController.abort()` sonrası döngü ~2 sn'de bitti, süreç grubunda kimse kalmadı.
- Ayrı `CLAUDE_CONFIG_DIR` ile Anahtar Zinciri girişi bulunamadı ("Not logged in", ama `subtype: success`!).
- Abonelikte `total_cost_usd`/`modelUsage.costUSD` liste fiyatından tahmindir (ilk çağrı ≈ $0,014). Fatura değildir.
- Belgeler: Anthropic, Agent SDK ürünlerinde üçüncü tarafların claude.ai girişi sunmasına izin vermez. Bu kullanım
  kişisel ve yereldir; kullanıcıya bildirildi.
- Disk 13 GB boş; Docker istemcisi kurulu, Desktop kapalı (kullanılmayacak).

## Yaklaşımlar

- **A. SDK sunucuda, Claude Code ikilisi `sandbox-exec` içinde (SEÇİLDİ, kullanıcı 23 Kas).** Sunucu `query()`'yi
  çağırır; ikili kum havuzunda, kendi süreç grubunda çalışır; yol kancası güvenilir sunucu sürecinde koşar. Ek kurulum
  yok, aşama anında başlar, kurallar Docker'sız testle sabitlenir. Bedeli: profil "izin ver + hedefli yasakla"
  biçimindedir; belgeler Mach servisleri/Apple Events'i kapsam dışı sayar (Bash olmadığı için kullanılacak yol yok).
- **B. SDK'yı çalıştıran ayrı Node yardımcısı kum havuzunda.** Kum havuzunun node'a izin vermesini gerektirir
  (ön koşulla çelişir), üstüne mesajlaşma katmanı. Elendi.
- **C. Docker konteyneri.** Ayrı çekirdek; ama Docker Desktop sürekli açık, imaj 0,5–1 GB, aşama başına 1–3 sn,
  `host.docker.internal` üzerinden sunucuya erişimi kapatmak için çıkış vekili gerekir. Kullanıcı A'yı seçti.

## Kullanıcının verdiği kararlar

1. **Yapılandırma: ayrı dizin + jeton.** Ajan gerçek `~/.claude`'a hiç erişemez. Kullanıcı bir kez
   `claude setup-token` çalıştırır ve çıkan bir yıllık jetonu Anahtar Zinciri'ne koyar (README'de komut). Sunucu jetonu
   açılışta Anahtar Zinciri'nden okur, yalnız bellekte tutar ve yalnız ajan sürecinin ortamına
   `CLAUDE_CODE_OAUTH_TOKEN` olarak verir. Jeton yoksa `ARAYUZ_AJAN=gercek` başlatma açık bir iletiyle reddedilir.
2. **Kurgu: render sonrası bakış.** İlk kurgu taslağı topla'nın kare sayfaları ve dökümleriyle yazılır. Her
   `kurgu_duzelt` turunda ajana kontrol raporu ile birlikte `kontrol/kareler.jpg` ve `kontrol/kanca-3sn.jpg` okutulur.
   Mevcut 3 tur sınırı aynen kalır. Ajan motor.sh/kare çalıştırmaz.
3. **Model arayüzden seçilir:** genel model + aşama başına isteğe bağlı model; izinli liste `claude-opus-5-5`,
   `claude-sonnet-5-5`, `claude-haiku-5-5`; varsayılan genel model `claude-opus-5-5`. Değişiklik sonraki koşulara
   uygulanır. Sözleşme masaüstü oturumuna gönderildi (aşağıda "HTTP").
4. **Yol A** (yukarıda).
5. **Sınırlar** (önerildi, itiraz edilmedi). `ayar.json > ajan` bugün yok; bu plan ekler (yeni anahtar, şema ve
   `ana.ts`'te okuma; `ayar.json` korunan yoldur, geliştirme sırasında düzenlenir):

| Aşama | En çok tur | Süre | Tahmini bütçe |
|---|---|---|---|
| tur | 15 | 3 dk | $0,50 |
| konu | 40 | 10 dk | $2 |
| metin | 40 | 10 dk | $2 |
| metin_duzelt | 20 | 5 dk | $1 |
| metin_denetle | 20 | 5 dk | $1 |
| kurgu, kurgu_duzelt | 60 | 15 dk | $3 |
| kurgu_bak | 15 | 5 dk | $1 |

6. **Giriş düzeni plan görev 1'de doğrulanır** (kullanıcı 23 Kas; yapıldı, düzen çalıştı: kullanıcı 5 küçük
   çağrıyı onayladı, bkz. "Görev 1 bulguları"): 2–3 küçük ücretli çağrı önceden onaylı
   (kullanıcı önce `claude setup-token` çalıştırıp jetonu Anahtar Zinciri'ne koyar). Ayrı yapılandırma dizini +
   jeton + taşınmış `HOME` + yalnız CLI ikilisi düzeni çalışmazsa iş durur ve seçenekler kullanıcıya getirilir;
   sormadan başka düzene geçilmez.
7. **Son bakış** (kullanıcı 23 Kas): kontrol geçen her render'dan sonra yeni bir `kurgu_bak` aşaması koşar.
   Ajan `kontrol/kareler.jpg` ve `kontrol/kanca-3sn.jpg`'ye (ve taslağa) bakar; çıktı
   `{sorun: {neden} | null, emin_olunmayan_kareler}`. `sorun` varsa bir `kurgu_duzelt` turu açılır (aynı 3 tur
   sınırına sayılır), yoksa paket adımına geçilir; emin olunmayan kareler bugünkü gibi `kare_uyarilari` olur.
8. **Oturumlar** (kullanıcı 23 Kas): metin + metin_duzelt bir oturum; kurgu yeni oturumla başlar, kurgu_duzelt ve
   kurgu_bak onu sürdürür. Kurguya onaylı metin ve iddialar girdi olarak verilir. Keşifte tur → konu bugünkü gibi
   tek oturum (ikisinde de yazma yok). metin_denetle her zaman yeni oturum.
9. **Kurgu taslağını sunucu yazar** (kullanıcı 23 Kas: "Sunucu yazsın"; görev 1'de Write `dontAsk` kipinde
   reddedildi). Ajana hiçbir aşamada yazma aracı (Write/Edit) verilmez. `kurgu` ve `kurgu_duzelt` ajanı
   `kurgu.json` ve `paket.json` içeriklerini yapılandırılmış çıktısında (`kurgu`, `paket` nesneleri) döner; sunucu
   koşu bittikten sonra, aynı sıra girdisi içinde `taslak/kurgu.json` ve `taslak/paket.json`'a yazar. Sonrası
   değişmez: sunucu tarafı taslak doğrulaması (`cekimleriKur`/`paketiKur`, izin listesi), red → `kurgu_duzelt`,
   3 tur sınırı. Ajan koşusu sırasında hiçbir taslak yolu kapıda izinli değildir.

## Tasarım

### Modüller (`arayuz/src`)

- `gercek-ajan.ts` — `GercekAjan implements Ajan`. Bağımlılıkları enjekte edilir: `sorgu` (varsayılan SDK `query`),
  süreç başlatıcı, saat, ayar. Testler gerçek SDK'yı çağırmaz.
- `kum-havuzu.ts` — Seatbelt profil üreticisi (`profilUret`) ve süreç grubu başlatıcı/sonlandırıcı
  (`kumHavuzundaBaslat`, `grubuSonlandir`). Spike'taki `profil.ts`/`ajan-spike.ts` başlangıç noktasıdır, olduğu gibi
  alınmaz.
- `ajan-izinleri.ts` — aşama başına araç listesi, okunur yol listesi (yazılır yol yok, karar 9) ve `PreToolUse` karar fonksiyonu (saf,
  birim testli).
- `ajan-modelleri.ts` — model seçimi kaydı (`isler/.arayuz-ajan.json`), şema, varsayılanlar, çözümleme
  (aşama → model).
- İstemler: `istemler/sunucu/<asama>.md` (tur, konu, metin, metin_duzelt, metin_denetle, kurgu, kurgu_duzelt).
  Mevcut `istemler/*.md` kurallarını (yaz.md, kurgu.md) sunucu kipine uyarlar: motor.sh adımı yok, çıktı JSON
  şemasıyla, hiçbir dosya yazılmaz (kurgu taslağı çıktıda döner, karar 9). `istemler/` korunan bir yoldur;
  istemler geliştirme sırasında yazılır.

### Bir ajan koşusu (`GercekAjan.calistir`)

1. Model `ajan-modelleri`nden, sınırlar `ayar.json > ajan`'dan, istem `istemler/sunucu/<asama>.md`'den okunur.
2. Çalışma dizini: her koşu için yeni `mkdtemp` (depo dışı, `os.tmpdir()` altında `shorts-ajan-*`); koşu sonunda
   silinir. Oturum sürdürme cwd'ye bağlı değil (spike). Koşunun geçici dizini (`CLAUDE_CODE_TMPDIR`) bunun içindedir.
3. Yapılandırma dizini: kalıcı, depo dışı `~/Library/Application Support/shorts-studyo/claude` (oturumlar burada
   saklanır). CLI'nın `HOME`'u da bu dizinin üstüdür; gerçek ev dizini ajana görünmez (görev 1'de doğrulandı).
4. Ortam (yalnız izin listesi, `process.env` yayılmaz): `PATH=/usr/bin:/bin`, `HOME`, `TMPDIR`,
   `CLAUDE_CODE_TMPDIR`, `CLAUDE_TMPDIR`, `CLAUDE_CONFIG_DIR`, `LANG`, `USER`, `LOGNAME`, `CLAUDE_CODE_OAUTH_TOKEN`,
   `DISABLE_AUTOUPDATER=1`, `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`.
   Başlatmadan önce yasak anahtar denetimi (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CARTESIA*`, `AWS_*`,
   `GH_TOKEN`, `GITHUB_TOKEN`, `BUN_*`): varsa hata.
5. SDK seçenekleri: `cwd`, `env`, `model`, `settingSources: []`, `strictMcpConfig: true`, `mcpServers: {}`,
   `tools` = `allowedTools` = aşamanın araçları, `disallowedTools` = geri kalan her şey (Bash, Task/Agent, NotebookEdit…),
   `permissionMode: "dontAsk"`, `maxTurns`, `maxBudgetUsd`, `outputFormat: {type:"json_schema", schema}` (zod v4
   `z.toJSONSchema` ile şemadan; üst düzey `$schema` anahtarı çıkarılır, CLI onu reddeder), `additionalDirectories`
   = okunur listesinin dizin olanları (dosyalar değil; Grep bunsuz EPERM verdi), `systemPrompt` = istem dosyası (string, Claude Code ön ayarı değil), `resume`,
   `abortController`, `hooks.PreToolUse` = `ajan-izinleri` kararı, `spawnClaudeCodeProcess` = kum havuzlu başlatıcı,
   `stderr` = yalnız bellekte son 4 KB (günlüğe yazılmaz, hata iletisi sabittir).
6. İstem (prompt) = aşama girdisi JSON olarak; araç olayları `olay()`'a sabit metinle iletilir (bugünkü gibi ajan
   metni hiçbir yere yazılmaz).
7. Sonuç: `subtype === "success" && !is_error && structured_output` → sunucu tarafında zod `safeParse` (iyileştirmeler
   JSON şemasına geçmez) → `AjanCiktiHatasi` ya da çıktı. Diğer durumlar adlandırılmış hatalara çevrilir:
   giriş yok (sonuç metni/`errors` "Not logged in"/"/login" içerir) → `AjanGirisHatasi` ("giriş gerekli: jetonu
   yenile"); `error_max_turns` → tur; `error_max_budget_usd` → bütçe; süre sayacı → süre; `error_during_execution` /
   `error_max_structured_output_retries` → çıktı hatası. İletiler sabit Türkçe metindir, ajan çıktısı içermez.
8. Süre: sunucu saatle sayar, dolunca `abort()`.
9. Kapanış (her yolda, `finally`): `abort` → SIGTERM gruba → 2 sn → SIGKILL gruba → `kill(-pgid, 0)` ESRCH olana dek
   (en çok 5 sn) bekle; hâlâ yaşıyorsa ajan kaçmış sayılır: sunucu kalıcı olarak kilitlenir (`Butunluk.kilitle`,
   neden "ajan süreci sonlanmadı"). Sonra çalışma dizini silinir. `calistir` bu adımlar bitmeden dönmez.

### Aşama izinleri (`ajan-izinleri.ts`)

| Aşama | Araçlar | Okunur | Yazılır |
|---|---|---|---|
| tur, konu | WebSearch, WebFetch | — | — |
| metin, metin_duzelt | Read, Glob, Grep, WebSearch, WebFetch | iş dizini: `is.json`, `kaynaklar.json`, `dokum/`, `kare/` | — |
| metin_denetle | Read, Glob, Grep, WebSearch, WebFetch | metin ile aynı | — |
| kurgu | Read, Glob, Grep | iş dizini: yukarıdakiler + `taslak/` | — (taslak çıktıda; sunucu yazar, karar 9) |
| kurgu_bak | Read, Glob, Grep | iş dizini: yukarıdakiler + `taslak/` + `kontrol/` | — |
| kurgu_duzelt | Read, Glob, Grep | yukarıdakiler + `kontrol/` (yalnız bu turdan önce render+kontrol yapıldıysa) | — (taslak çıktıda; sunucu yazar) |

- `PreToolUse` kararı: Read/Glob/Grep yolları `realpath` ile çözülür (var olmayan yol için en yakın var
  olan ata), izin listesindeki bir kökün altında değilse ret; Write/Edit hiçbir aşamanın listesinde değildir (ret).
  Glob/Grep'in `path` alanı yoksa cwd'dir (boş dizin); okunur dosyaları aramak için `path` okunur dizinlerden biri
  (ya da altı) olmalıdır, iş dizininin kendisi kök değildir (istemler bunu söyler). `GercekAjan`, akışların verdiği `calismaDizini`'ni
  (keşifte bugün depo kökü) yok sayar; okunur kökler yalnız bu tablodan gelir.
  WebFetch: yalnız `https:`, yerel/özel adres ve `localhost`, `*.local`, IP değişmezleri ret (kum havuzu ikinci kat).
  Ret nedeni sabit metindir ve sayılır (olay: "ajan izin dışı bir yolu denedi"); içerik günlüğe yazılmaz.
- Kum havuzu profili aynı listeden üretilir: okuma ev dizini, `/private/tmp`, `/private/var/folders` ve depo için
  yasak; yalnız izinli kökler, yapılandırma dizini, koşu dizini ve sistem yolları açık; okunur köklerin ataları
  yalnız `file-read-metadata`. Yazma yalnız koşu dizini (cwd, tmp) ve ajan evi (yapılandırma dizini dahil); depo
  ve korunan kökler içinde hiçbir yol yazılır değildir. Exec yalnız CLI ikilisi (görev 1'de doğrulandı: Grep/Glob ek
  exec istemedi, jetonla `/usr/bin/security` gerekmedi). Ağ: geri döngü (127.0.0.0/8, ::1,
  localhost) çıkış ve bağlama yasak; `/private/tmp` altındaki unix soketleri yasak. Başka süreçlere sinyal ve
  `process-info` yasak. Tty'ler, kabuk geçmişleri, tarayıcı profilleri, `~/.ssh`, `~/.aws`, gerçek `~/.claude` ve
  `~/.claude.json` her durumda yasak (son kurallar; SBPL'de son eşleşen kazanır).
- Yapılandırma dizini kum havuzunda okunur/yazılırdır (CLI ister); kanca ise ajanın Read/Glob/Grep ile oraya
  bakmasını reddeder (başka işlerin oturum dökümleri).

### Bütünlük kapısıyla ilişki

- Çalışma ve yapılandırma dizinleri depo ve korunan kökler dışındadır; kapı onları izlemez.
- Ajan koşusu sırasında hiçbir aşamada izinli taslak yolu yoktur; tek izinli dosya sunucunun canlı olay günlüğüdür.
  Ajanın (ya da sahte ajanın) `taslak/` altına yazması iş düzeyi kapı ihlalidir (`kurcalandi`). Sunucu kurgu
  taslağını koşu bittikten ve kapı kapandıktan sonra, aynı sıra girdisi içinde yazar (karar 9).
- `taslak/metin.json` bayt karşılaştırması savunma olarak kalır (sahte ajan ve kapıdan önce net ileti).
- CLI ikilisi `arayuz/node_modules` altındadır; `arayuz/` zaten korunan bir yoldur (değişirse kilit).

### Oturum alanları ve `kurgu_bak`

- İş kaydına `kurgu_oturum` (null) eklenir; `oturum` metin/metin_duzelt için kalır. kurgu `oturum: null` ile başlar
  ve dönen oturumu `kurgu_oturum`'a yazar; kurgu_duzelt ve kurgu_bak `kurgu_oturum`'u sürdürür. Kurgu metne dönerse
  (`metneDon`) `kurgu_oturum` sıfırlanır.
- `AjanAsamasi`'na `kurgu_bak` eklenir (sahte ajan, senaryo yükleyici, model seçimi, sınırlar dahil).
- Üretim akışında `kontrol` geçince `kurgu_bak` koşar; `sorun` → `kurgu_duzelt` (rapor yerine bakış nedeni girdi),
  sonra yeniden kur + kontrol + bakış. Ana oturumun kararı: 3. turda bakış hâlâ sorun buluyorsa paket yine çıkar
  (kontrol sert kapıdır, ajan bakışı danışmandır) ve bakış nedeni bir kare uyarısı olarak insana kalır.

### `metin_denetle` oturumu

`is-akisi.ts` onay koşusu denetimi `oturum: null` ile çağırır ve dönen oturumu işin kaydına **yazmaz**; işin
oturumu (yazarınki) değişmez. Sahte ajan ile bunu sabitleyen test eklenir (çağrı girdisinde oturum null, kayıttaki
oturum aynı).

### Uyarı sha'sı

İş kaydına `metin_uyarilari_sha` (uyarıların üretildiği metnin sha-256'sı) eklenir. Onay koşusunda kullanıcı uyarıları
kabul ettiyse ve gönderdiği metnin sha'sı bununla eşleşiyorsa `metin_denetle` yeniden koşmaz; kayıttaki uyarılarla
dondurma devam eder. Metin farklıysa bugünkü kural (yeniden denetim, yalnız görülen uyarıların alt kümesi kabul).
Eski kayıtlarda alan yoksa `null` (eşleşme yok → bugünkü davranış).

### Olay sıra numarası

`durum.ts`'te günlük yolu başına bellek içi `{sira, boyut}` önbelleği. İlk yazımda dosya bir kez okunur; sonraki
yazımlarda dosya boyutu önbellekteki boyutla aynıysa okunmaz, sıra +1. Boyut farklıysa (dışarıdan yazılmış ya da
kesilmiş) dosya yeniden okunur. Davranış (sıra, satır biçimi, yarım satır onarımı) değişmez; 10 000 olaylık bir
testte yazım süresi doğrusal kalır.

### Model seçimi ve HTTP (`sunucu.ts`'e küçük ekleme)

- `GET /api/ajan/modeller` → `{modeller:[{kimlik, ad}], genel, asamalar:{<aşama>: kimlik|null}, asama_adlari, gecerli}`;
  kilitliyken de okunur.
- `POST /api/ajan/modeller` (mevcut POST kuralları: `X-Arayuz: 1`, JSON, çerez) gövde
  `{genel?, asamalar?: {<aşama>: kimlik|null}}` (kısmi) → 200 yeni durum; 400 bilinmeyen model/aşama; 423 kilitli.
- Kayıt `isler/.arayuz-ajan.json`. `isler` korunan köktür; ajan koşarken diske yazmak sunucuyu kilitler. Bugünkü
  erteleme yalnız iş kaydına özeldir, bu yüzden bu dosya için yeni bir erteleme yazılır (bellekte tut, ajan koşusu
  yokken ya da sıradaki koşu başlamadan diske yaz). Okuma bellek → disk. Bozuk dosya → varsayılanlar + açılışta bir uyarı satırı.
- Sahte ajan modeli yok sayar; uçlar iki kipte de çalışır.

### Seçim (`ana.ts`)

`ARAYUZ_AJAN=sahte` (bugünkü gibi, `ARAYUZ_SENARYO` zorunlu) ya da `gercek`. `gercek`'te: `sandbox-exec` var mı,
CLI ikilisi var mı, jeton Anahtar Zinciri'nde mi (`security find-generic-password -s shorts-studyo-claude -w`,
çıktı yalnız belleğe), `ARAYUZ_TEST=1` değil mi → biri yoksa açık iletiyle başlatma reddi. Başka değer → hata.

### `motor.sh`

Değişiklik gerekmiyor (`arayuz` komutu ortamı olduğu gibi geçirir).

## Sınama

- Birim: profil üretimi (kaçış karakterleri, boşluklu yollar, son-kural sırası), `PreToolUse` kararları (sembolik bağ,
  `..`, var olmayan yol, Glob deseni, WebFetch adresleri), ortam süzgeci, sonuç → hata eşlemesi, model kaydı.
- Kum havuzu kuralları (gerçek `sandbox-exec`, ağsız, ücretsiz; spike'taki `prob.ts`'ten): geri döngü yasak (yerel
  dinleyici ile), yasaklı programlar (bash/sh/zsh/node/npm/npx/uv/python3/motor.sh, `env` üzerinden dahil), kabuk
  geçmişi/tarayıcı/tty yasak, izin dışı okuma/yazma yasak, izinli okuma/yazma açık, başka sürece sinyal yasak.
  `sandbox-exec` yoksa testler atlanmaz, düşer (bu Mac'te vardır).
- `GercekAjan`: sahte `sorgu` ile (kayıtlı SDK mesaj akışları) tüm sonuç türleri; sahte bir uzun ömürlü ikiliyle
  (torun süreç doğuran betik, kum havuzunda) iptal ve süre aşımında `calistir` dönmeden grubun boşaldığı.
- Devralınanlar: metin_denetle oturumu, uyarı sha'sı, sıra önbelleği.
- Eşik: 655 TS + yeni testler, 129 Python, `./motor.sh kontrol bigfoot` 0, `denetle` temiz.
- Gerçek ajanla uçtan uca deneme: yalnız kullanıcının açık onayıyla (abonelik + Cartesia harcar); geçici köklerde
  değil, kullanıcının seçtiği bir oyunla.

## Ana oturumun kararları (builder check sonrası)

- Taslak reddiyle (render öncesi) açılan `kurgu_duzelt` turunda `kontrol/` okunur köklerde yoktur; eski render ajana
  gösterilmez. Gerekçe: eski kare yanlış yönlendirir.

## Yapana bırakılanlar

Modül içi yapı, hata sınıflarının adları, istemlerin ifadesi (kurallar istemler/yaz.md ve kurgu.md'den), profilin
sistem yolu listesi, test dosyalarının düzeni.

## Çalışma biçimi ve git

Geliştirme Sonnet, denetim Opus alt ajanları; ana oturum yönetir ve doğrular. Dal `claude/plan-2b-9ef509`; push yok.
`arayuz/istemci/`'ye dokunulmaz (masaüstü oturumu). `sunucu.ts` ve `motor.sh` değişiklikleri raporda listelenir.
