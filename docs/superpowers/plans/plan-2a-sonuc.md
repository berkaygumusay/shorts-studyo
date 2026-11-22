# Plan 2a sonucu — sunucu + sahte ajan, uçtan uca

Tarih: 2026-11-22. Dal: `arayuz`. Kapsam: Görev 14 (uçtan uca test, belgeler, elle duman testi).

## Ne kanıtlandı

`arayuz/test/uctan-uca.test.ts` tüm akışı yalnız HTTP (`app.request`) üzerinden sürer: belirteç -> çerez -> `POST /api/kesif` ->
`tur_bekliyor` -> tür -> `konu_bekliyor` -> tıklanabilir kart (kayıtlı üç konudan yalnız "The Ghost Train") -> konu seç ->
`metin_onayi` -> metni değiştirmeden onayla (`taslak_sha` ile) -> `asama: bitti`.

- **Gerçek:** `motor.sh` ile `kimlik`, `dogrula`, `onayla`, `muzik-gecici`, `kur` (gerçek render), `kontrol`, `paket` (`UV_OFFLINE=1`).
  `MOTOR_DEPO` gerçek depo (yalnız okunur); diğer kökler geçici dizinde.
- **Sahte:** `tara` (hazır tarama dosyası), `topla` (iki sentetik 6 sn kaynak, `kaynaklar.json`, `is.json`), `seslendir`, `sik`, `zaman`,
  `yt-dlp` (ağ yok) ve ajan (`arayuz/test/kayitlar`, RDR2 "gizem" seti).
- **Doğrulananlar:** paket dizininde `<iş>.mp4`; `paket-bilgi.json` (`oyun.ad == "Red Dead Redemption 2"`, `tur == "gizem"`,
  `muzik_gecici == true`); `KONTROL.md`'de kanca satırı `EVET`; `<iş>/kaynak/` silindi; `islenen` tek satır; gerçek `isler/`, `kuyruk/`,
  `inceleme/`, `kesif/`, `islenen.jsonl` öncesi/sonrası aynı (yol + boyut + sha256; 5 MB üstü dosyalar boyut + mtime).
- **İhlal testi:** `MOTOR_DEPO` motorun geçici kopyası (`motor.sh`, `bin/`, `montaj/`, `ayar.json`, `istemler/`, `izin/`; sembolik bağ ve `.venv` yok);
  kurgu adımı kopyadaki `bin/kontrol.py`'ye yazar -> iş `hata` ("kapı ihlali"), `/api/durum.kilitli == true`, paket yok, `islenen` yok,
  sonraki `konu` isteği 423.

## Bulunan gerçek hata (düzeltildi)

Gerçek `kur` taze işte `cikti/` dizini olmadığı için çöküyordu (`ffmpeg ... Error opening output ... No such file or directory`, ardından
`BrokenPipeError`). Sunucunun çekim tablosu `ayar.cikti = cikti/<iş>.mp4` yazar ama hiçbir adım dizini açmıyordu; önceki testler sahte `kur`
kullandığı için görünmüyordu. Düzeltme: `montaj/kur.py` çıktı dosyasının üst dizinini kendisi açar (`cikti.parent.mkdir(parents=True, exist_ok=True)`,
tek satır). Hiçbir kural/eşik değişmedi; `bin/kontrol.py` dokunulmadı.

Sentetik medya ya da kayıtlı taslak için kural gevşetmesi gerekmedi: kontrol ilk denemede (tüm kurallar) geçti. Tek ek: sahte `zaman`, kelime
zamanlarını sentetik "GTA 6" cümlesinden değil işin onaylı `metin.txt`'inden üretir (`sentetik.ts`'e isteğe bağlı `metin` parametresi ve
`kelimeZamanlari` eklendi; varsayılanlar aynı).

## Elle duman testi

Sunucu gerçek `./motor.sh arayuz` ile, tüm `MOTOR_*` kökleri taze geçici dizinlerde, `ARAYUZ_AJAN=sahte`,
`ARAYUZ_SENARYO=$PWD/arayuz/test/kayitlar`, `ARAYUZ_PORT=47321` ile başlatıldı. Belirteç ve çerez hiçbir dosyaya yazılmadı; aşağıda belirteç yerine `<belirteç>` yazılıdır.

Basılan satırlar (npm başlığından sonra):

```
açılış: 0 iş, 0 keşif yarıda işaretlendi; okunamayan kayıt: 0
http://127.0.0.1:47321/?b=<belirteç>
```

| # | İstek | Sonuç |
|---|---|---|
| 1 | `curl http://127.0.0.1:47321/api/durum` (çerezsiz) | **403** |
| 2 | `curl -c jar "http://127.0.0.1:47321/?b=<belirteç>"` | **302** + `arayuz_oturum` çerezi |
| 3 | `curl -b jar /api/durum` | **200** (`ajan: sahte`, `kilitli: false`) |
| 4 | aynı `/?b=<belirteç>` ikinci kez | **403** |
| 5 | çerezli POST `/api/kesif`, `X-Arayuz` başlığı yok | **403** (başlıkla ve geçersiz gövdeyle: 400) |
| 6 | ikinci `./motor.sh arayuz` (aynı kökler, port 47322) | çıkış 1: `sunucu zaten çalışıyor (pid <pid>): <geçici>/isler/.arayuz.kilit` |
| 7 | makinenin LAN adresinden `http://<LAN adresi>:47321/api/durum` | bağlantı reddedildi (curl çıkış 7) |

Durdurma: `kill -TERM <pid>` (pid kilit dosyasından) -> süreç çıktı, `isler/.arayuz.kilit` silindi. Gerçek `isler/` altında kilit
dosyası oluşmadı; geçici dizinlerde belirteç içeren dosya yok (0).

## Son doğrulama

| Komut | Sonuç |
|---|---|
| `npm --prefix arayuz test` | 13 dosya, **407 geçti** (uçtan uca 2 test dahil) |
| `npm --prefix arayuz run denetle` | çıkış 0, hata yok |
| `uv run --with pytest --with pillow --with numpy pytest tests/ -q` | **126 geçti** |
| `./motor.sh kontrol bigfoot; echo $?` | **0** |
| `git status --short` | yalnız bu işin belgeleri + `kuyruk/ONAY.md` (önceden değişikti) |

## Bilinen sınır (Plan 2b'ye devredilen)

HTTP katmanı aynı kullanıcıyla çalışan bir kabuk ajanına karşı koruma sağlamaz. Gerçek ajan kum havuzunda çalışmalıdır: `127.0.0.1`,
terminal, tarayıcı profilleri ve bu depodaki `motor.sh` / `npm` / `node` erişimi olmadan. Ayrıntı: `arayuz/README.md`.
