"""Altın (karakterizasyon) testleri: `motor.sh kur -> kontrol -> paket` hattının BUGÜNKÜ çıktısı.

Sentetik, ağsız, kısa (3 sn, 4 çekim, 2 kaynak). Beklenenler kodun bugün ürettiği değerlerdir. Piksel/bayt-mp4
karşılaştırması yok (ffmpeg sürümüne bağlı): metin, yapı ve sayılar. KONTROL.md'de yalnız dosya boyutu,
tepe ve LUFS ondalığı normalleştirilir (kodlayıcıya bağlı).
"""
import datetime as dt
import json
import os
import re
import subprocess
from pathlib import Path

import pytest

from test_kontrol_oyun import ff

pytestmark = pytest.mark.usefixtures("bos_ocr")

DEPO = Path(__file__).resolve().parent.parent
SURE = 3.0

OZGUN_KATMAN = ("katmanlı süre %0 (bunun %0'i bulanık zeminli tam kart); "
                "üst başlık, künye ve altyazı tüm videoda ayrıca var")

KONTROL_BASLIK = [
    "# KONTROL — altin.mp4", "",
    "Makine ölçümü (`bin/kontrol.py`). Ses dinlenmedi; yalnız ölçüldü.", "",
    "| Madde | Sonuç | Ayrıntı |", "|---|---|---|",
]
KONTROL_SENTEZ = [
    "", "## SENTEZ §6 yayın öncesi listesi", "",
    "| # | Soru | Cevap |", "|---|---|---|",
    "| 1 | 0,2 sn karesi (ses ve yazı kapalı) sıradan olmayan bir şey gösteriyor mu? | İNSAN/AJAN: `kontrol/kare-0.2.png` |",
    "| 2 | Ses ve yazı kapalıyken ilk 3 sn'de ne olduğu anlaşılıyor mu? | İNSAN/AJAN: `kontrol/kanca-3sn.jpg` |",
    "| 3 | Tek ana soru, son %20'ye kadar açık mı? | METİN: `metin.md` |",
    "| 4 | Son 3 sn soruyu fiziksel/görsel olarak kapatıyor mu? | İNSAN/AJAN: son kareler |",
    "| 5 | 4,0 sn'den uzun durağan plan yok mu? | EVET (tablo) |",
    "| 6 | Müzik 3,5 sn'den önce girip hiç susmuyor mu? | EVET (tablo + sessizlik ölçümü) |",
    "| 7 | Ekranda aynı anda <= 3 kelime mi? | altyazı <= 3; üst başlık bandı (kullanıcı kararı, 20 Kas) ve analiz kartları istisna |",
    "| + | Çıplaklık / sürprizbozan / ara sahne yok mu? | AJAN: `kontrol/kareler.jpg` gözle; kara liste satırı |",
    "| 8 | (Döngülü ise) son kare ilk kareye bağlanıyor mu? | döngü hedeflenmedi |",
]

# (madde, sonuç) sırasıyla; kurallara uyan senaryo
MADDELER_GECEN = [
    ("Biçim 1080x1920 30 fps", "EVET"),
    ("Süre <= 59 sn (telif kuralı 5: 61-180 sn Shorts Content ID'de küresel engellenir)", "EVET"),
    ("Süre 25-45 sn (danışman önerisi; düşürmez)", "—"),
    ("Ses yüksekliği -14 LUFS ±1, tepe <= -1 dBTP", "EVET"),
    ("Seste 0,4 sn'den uzun sessizlik yok (müzik hiç susmaz)", "EVET"),
    ("Görüntü donması yok (0,6 sn; analiz kartları hariç)", "EVET"),
    ("Kural 5: hiçbir çekim 4,0 sn'yi aşmıyor", "EVET"),
    ("En az 2 kaynak", "EVET"),
    ("Hiçbir kaynak videonun çoğu değil (<= %55)", "EVET"),
    ("Tek kaynaktan art arda <= 4 sn (telif kuralı 1: 2-4 sn kesit)", "EVET"),
    ("Kaynak kliplerin sesi tamamen kapalı (telif kuralı 4)", "EVET"),
    ("Özgün analiz katmanı payı >= %50 (tahmini ölçüt; düşürmez)", "UYARI"),
    ("Kanca kuralı: ilk cümlede 'GTA 6' (B kalıbı)", "EVET"),
    ("Kanca kalıbı 'There's a/an ...' (düşürmez)", "EVET"),
    ("Üst başlık bandı '<KONU> IN GTA 6?'", "EVET"),
    ("Kara liste (spoiler/çıplaklık) sözcüğü yok; kareler ayrıca gözle bakılır", "EVET"),
    ("İzin durumu (bilgi; düşürmez)", "BİLGİ"),
    ("Künye: her kaynakta ekran etiketi ve URL var (ekranda 'clip: @kanal')", "EVET"),
    ("Kural 6: müzik <= 3,5 sn'de başlar, sona dek sürer (tablo)", "EVET"),
    ("Kural 7: altyazı parçası <= 3 kelime", "EVET"),
    ("Görüntüde kaba söz yok (OCR; gömülü kaynak altyazısı dahil)", "EVET"),
    ("Karanlık bölüm (uyarı)", "EVET"),
]


def ortam(kok):
    return {**os.environ, "MOTOR_ISLER": str(kok / "isler"), "MOTOR_INCELEME": str(kok / "inceleme"),
            "MOTOR_KUYRUK": str(kok / "kuyruk"), "MOTOR_ISLENEN": str(kok / "islenen.jsonl"), "UV_OFFLINE": "1"}


def motor(kok, *args):
    return subprocess.run([str(DEPO / "motor.sh"), *args], capture_output=True, text=True, env=ortam(kok), timeout=240)


def is_kur(kok, kaynak_harfleri="AB", ad="altin"):
    """kok/isler/<ad>: 3 sn, 0,75 sn'lik 4 çekim, kaynak_harfleri'ne dönüşümlü; müzik+anlatım sentetik."""
    d = kok / "isler" / ad
    for x in ("kaynak", "ses", "zaman", "cikti"):
        (d / x).mkdir(parents=True)
    for harf, ton in zip(kaynak_harfleri, (0, 90)):
        ff("-f", "lavfi", "-i", f"testsrc2=s=640x360:r=30:d=6,hue=h={ton}", "-pix_fmt", "yuv420p", str(d / "kaynak" / f"{harf}.mp4"))
    ff("-f", "lavfi", "-i", f"sine=f=300:r=48000:d={SURE}", "-ac", "1", str(d / "ses" / "anlatim.wav"))
    ff("-f", "lavfi", "-i", f"sine=f=180:r=48000:d={SURE + 1}", "-ac", "2", str(d / "ses" / "muzik.wav"))
    sozler = "There's a ghost train in GTA 6 at night and nobody explains it".split()
    (d / "zaman" / "anlatim.json").write_text(json.dumps(
        {"words": [{"word": w, "start": round(.2 * i, 2), "end": round(.2 * i + .18, 2)} for i, w in enumerate(sozler)]}))
    (d / "metin.txt").write_text("There's a ghost train in GTA 6, at night. Nobody explains it.")
    (d / "metin.md").write_text("# Onaylı metin\n")
    kaynaklar = {h: {"dosya": f"kaynak/{h}.mp4", "kanal": f"Kanal {h}", "etiket": f"@kanal{h}",
                     "url": f"https://example.invalid/{h}", "baslik": f"baslik {h}"} for h in kaynak_harfleri}
    cekimler = [{"bas": i * .75, "son": (i + 1) * .75, "kaynak": kaynak_harfleri[i % len(kaynak_harfleri)], "kt": 1.0 + i * .5}
                for i in range(4)]
    ayar = {"cikti": "cikti/altin.mp4", "sure": SURE, "konu": "ghost train", "kelimeler": "zaman/anlatim.json",
            "anlatim": "ses/anlatim.wav", "altyazi": {"birlestir": []}, "kunye": {"y": 392},
            "muzik": {"dosya": "ses/muzik.wav"}, "kaynak_ses_db": None}
    (d / "cekimler.json").write_text(json.dumps({"ayar": ayar, "kaynaklar": kaynaklar, "cekimler": cekimler}))
    (d / "paket.json").write_text(json.dumps({"basliklar": ["b1", "b2", "b3"], "aciklama": "Açıklama.",
                                              "sabit_yorum": "yorum", "hashtag": ["#a", "#b"]}))
    return d


def probe(video, *girdi):
    r = subprocess.run(["ffprobe", "-v", "error", "-of", "json", *girdi, str(video)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def video_ozeti(video):
    v = probe(video, "-select_streams", "v:0", "-count_frames",
              "-show_entries", "stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames")["streams"][0]
    a = probe(video, "-select_streams", "a:0", "-show_entries", "stream=codec_name,sample_rate,channels")["streams"]
    sure = float(probe(video, "-show_entries", "format=duration")["format"]["duration"])
    return v, a, sure


def tablo(md):
    """KONTROL.md -> [(madde, sonuç, ayrıntı)] (ilk tablo)."""
    satirlar = md.splitlines()
    govde = satirlar[satirlar.index("|---|---|---|") + 1:satirlar.index("## SENTEZ §6 yayın öncesi listesi") - 1]
    return [tuple(s[2:-2].split(" | ", 2)) for s in govde]


def normallestir(ayrinti):
    """Ayrıntı sütunundaki kodlayıcıya bağlı sayılar (dosya boyutu, tepe, LUFS) yer tutucuya çevrilir."""
    ayrinti = re.sub(r"\d+\.\d MB", "X MB", ayrinti)
    ayrinti = re.sub(r"tepe -?\d+(\.\d+)? dBTP", "tepe T dBTP", ayrinti)
    return re.sub(r"^-?\d+(\.\d+)? LUFS", "L LUFS", ayrinti)


@pytest.fixture(scope="module")
def gecen(tmp_path_factory, bos_ocr):
    kok = tmp_path_factory.mktemp("gecen")
    d = is_kur(kok)
    kur = motor(kok, "kur", "altin")
    kontrol = motor(kok, "kontrol", "altin")
    paket = motor(kok, "paket", "altin")
    return kok, d, kur, kontrol, paket


def test_kur_cikti_biçimi(gecen):
    kok, d, kur, _, _ = gecen
    assert kur.returncode == 0, kur.stderr[-1500:]
    assert kur.stdout.strip() == str(d / "cikti" / "altin.mp4")
    assert "ses: anlatım, müzik, miks" in kur.stderr and re.search(r"-> -1[34]\.\d LUFS \(\d tur\)", kur.stderr)
    v, a, sure = video_ozeti(d / "cikti" / "altin.mp4")
    assert (v["codec_name"], v["pix_fmt"], v["width"], v["height"], v["r_frame_rate"]) == ("h264", "yuv420p", 1080, 1920, "30/1")
    assert int(v["nb_read_frames"]) == 90   # 3 sn x 30 fps
    assert a == [{"codec_name": "aac", "sample_rate": "48000", "channels": 2}]
    assert sure == pytest.approx(3.0, abs=0.1)
    assert (d / "ara" / "miks_0-3.wav").exists()
    assert sorted(p.name for p in d.iterdir()) == sorted(
        ["ara", "cekimler.json", "cikti", "kaynak", "metin.md", "metin.txt", "paket.json", "ses", "zaman", "kontrol", "KONTROL.md"])


def test_kontrol_gecer_ve_madde_sirasi(gecen):
    kok, d, _, kontrol, _ = gecen
    assert kontrol.returncode == 0, kontrol.stderr[-1500:]
    md = (d / "KONTROL.md").read_text()
    assert [(m, s) for m, s, _ in tablo(md)] == MADDELER_GECEN
    assert kontrol.stdout.startswith(md.rstrip("\n"))   # aynı metin stdout'a da basılır
    assert kontrol.stdout.splitlines()[-2:] == [f"kareler: {d / 'kontrol' / 'kareler.jpg'}", f"kanca: {d / 'kontrol' / 'kanca-3sn.jpg'}"]
    assert "DÜŞEN MADDE" not in kontrol.stderr


def test_kontrol_md_tam_metin(gecen):
    _, d, _, _, _ = gecen
    md = (d / "KONTROL.md").read_text()
    satirlar = [(m, s_, normallestir(ay)) for m, s_, ay in tablo(md)]
    assert [(m, s_) for m, s_, _ in satirlar] == MADDELER_GECEN
    ayrinti = {m: ay for m, _, ay in satirlar}
    assert ayrinti["Biçim 1080x1920 30 fps"] == "1080x1920 30/1, 3.00 sn, X MB"
    assert ayrinti["Ses yüksekliği -14 LUFS ±1, tepe <= -1 dBTP"] == "L LUFS, tepe T dBTP"
    assert ayrinti["Özgün analiz katmanı payı >= %50 (tahmini ölçüt; düşürmez)"] == OZGUN_KATMAN
    assert ayrinti["En az 2 kaynak"] == "A (Kanal A) 50%, B (Kanal B) 50%"
    assert ayrinti["Tek kaynaktan art arda <= 4 sn (telif kuralı 1: 2-4 sn kesit)"] == "en uzun seri 0.75 sn (A, 0.00 sn'den)"
    assert ayrinti["Kanca kuralı: ilk cümlede 'GTA 6' (B kalıbı)"] == "ilk cümle: \"There's a ghost train in GTA 6, at night.\""
    assert ayrinti["Üst başlık bandı '<KONU> IN GTA 6?'"] == "\"GHOST TRAIN IN GTA 6?\""
    assert ayrinti["İzin durumu (bilgi; düşürmez)"] == "Kanal A: istenmedi; Kanal B: istenmedi"
    assert ayrinti["Kural 7: altyazı parçası <= 3 kelime"].startswith("en uzun parça 3 kelime; ")
    assert ayrinti["Görüntüde kaba söz yok (OCR; gömülü kaynak altyazısı dahil)"] == "bulunan: yok"
    assert ayrinti["Karanlık bölüm (uyarı)"] == "karanlık kare %0.0, ilk 1 sn 0/2; aralıklar: yok"
    govde = [f"| {m} | {s_} | {ay} |" for m, s_, ay in satirlar]
    assert KONTROL_BASLIK == md.splitlines()[:len(KONTROL_BASLIK)]
    assert len(govde) == len(MADDELER_GECEN)
    assert md.splitlines()[len(KONTROL_BASLIK) + len(govde):] == KONTROL_SENTEZ
    assert md.endswith("döngü hedeflenmedi |\n")


def test_kontrol_urettigi_dosyalar(gecen):
    _, d, _, _, _ = gecen
    assert sorted(p.name for p in (d / "kontrol").iterdir()) == ["kanca-3sn.jpg", "kare-0.2.png", "kareler.jpg"]


def test_paket_dizini_ve_dosya_listesi(gecen):
    kok, d, _, _, paket = gecen
    assert paket.returncode == 0, paket.stderr[-1500:]
    pdizinler = sorted(p for p in (kok / "inceleme").iterdir())
    assert len(pdizinler) == 1
    p = pdizinler[0]
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}-altin", p.name)
    assert dt.date.fromisoformat(p.name[:10]) <= dt.date.today() + dt.timedelta(days=1)
    assert paket.stdout.splitlines()[0] == str(p.resolve())
    kapaklar = sorted((p / "kapak").glob("*.jpg"))
    assert 1 <= len(kapaklar) <= 6
    assert [f.name for f in kapaklar] == [f"kapak-{n}.jpg" for n in range(1, len(kapaklar) + 1)]
    assert sorted(str(f.relative_to(p)) for f in p.rglob("*") if f.is_file()) == [
        "KONTROL.md", "YAYIN.md", "altin-paylas.mp4", "altin.mp4", "altin.srt",
        *(str(f.relative_to(p)) for f in kapaklar), "kapak/kapak.json", "kontrol/kanca-3sn.jpg", "kontrol/kare-0.2.png",
        "kontrol/kareler.jpg", "metin.md", "paket-bilgi.json", "ses/anlatim.wav"]
    assert (p / "KONTROL.md").read_text() == (d / "KONTROL.md").read_text()
    assert (p / "altin.mp4").read_bytes() == (d / "cikti" / "altin.mp4").read_bytes()
    v, a, _ = video_ozeti(p / "altin-paylas.mp4")
    assert (v["width"], v["height"], v["codec_name"]) == (720, 1280, "h264")
    assert a[0]["codec_name"] == "aac"
    assert (p / "altin-paylas.mp4").stat().st_size < 30e6


def test_paket_bilgi_anahtarlari(gecen):
    kok, _, _, _, _ = gecen
    p = next((kok / "inceleme").iterdir())
    bilgi = json.loads((p / "paket-bilgi.json").read_text())
    kapaklar = json.loads((p / "kapak" / "kapak.json").read_text(encoding="utf-8"))["adaylar"]
    assert list(bilgi) == ["ad", "tarih", "oyun", "tur", "konu", "sure", "kaynaklar", "basliklar", "muzik_gecici",
                           "video", "paylas", "kapak", "srt"]
    assert bilgi == {
        "ad": "altin", "tarih": p.name[:10],
        "oyun": {"ad": "GTA 6", "kisa_ad": "GTA 6", "takma_adlar": ["GTA VI"], "yayinci": "Rockstar Games"},
        "tur": None, "konu": "ghost train", "sure": 3.0,
        "kaynaklar": [{"kanal": "Kanal A", "etiket": "@kanalA", "url": "https://example.invalid/A"},
                      {"kanal": "Kanal B", "etiket": "@kanalB", "url": "https://example.invalid/B"}],
        "basliklar": ["b1", "b2", "b3"], "muzik_gecici": False, "video": "altin.mp4", "paylas": "altin-paylas.mp4",
        "kapak": kapaklar, "srt": "altin.srt"}
    assert (p / "paket-bilgi.json").read_text().startswith('{\n "ad": "altin",\n')   # girinti 1, son satır sonu
    assert (p / "paket-bilgi.json").read_text().endswith("}\n")


def test_yayin_md_tam_metin(gecen):
    kok, _, _, _, _ = gecen
    p = next((kok / "inceleme").iterdir())
    md = re.sub(r"\(\d+\.\d MB\)", "(X MB)", (p / "YAYIN.md").read_text())
    kapak_sayisi = len(json.loads((p / "kapak" / "kapak.json").read_text(encoding="utf-8"))["adaylar"])
    satirlar = md.splitlines(keepends=True)
    kapak_satiri = satirlar.pop(5)
    assert kapak_satiri == f"- Kapak adayları: kapak/ ({kapak_sayisi})\n"
    assert "".join(satirlar) == """# YAYIN — altin (YÜKLENMEDİ; kullanıcı onayı bekler)

- **İzin durumu:** Kanal A: istenmedi; Kanal B: istenmedi  (şablon: `kanallar/easter-egg-lab/izin/SABLON.md`, metin: `bin/izin.py mesaj <iş>`; motor mesaj göndermez)
- Video: `altin.mp4` · paylaşım kopyası: `altin-paylas.mp4` (X MB)
- Kanca klipleri: `kancalar/` (yok)
- Altyazı: altin.srt

## Başlık önerileri

1. b1
2. b2
3. b3

## Açıklama taslağı

```
Açıklama.

Clips:
- Kanal A (@kanalA): https://example.invalid/A
- Kanal B (@kanalB): https://example.invalid/B

Not affiliated with Rockstar Games. Gameplay clips belong to their creators and are used in short excerpts with credit.

#a #b
```

## Sabit yorum önerisi

```
yorum
```
"""


# ---------------------------------------------------------------- bilerek düşen senaryo: tek kaynak
def test_tek_kaynak_duser_ve_paket_cikmaz(tmp_path):
    d = is_kur(tmp_path, kaynak_harfleri="A")
    r = motor(tmp_path, "bitir", "altin")
    assert r.returncode == 1
    md = (d / "KONTROL.md").read_text()
    sonuc = [(m, s) for m, s, _ in tablo(md)]
    beklenen = [(m, "HAYIR" if m in ("En az 2 kaynak", "Hiçbir kaynak videonun çoğu değil (<= %55)") else s)
                for m, s in MADDELER_GECEN]
    assert sonuc == beklenen
    ay = {m: a for m, _, a in tablo(md)}
    assert ay["En az 2 kaynak"] == "A (Kanal A) 100%"
    assert ay["Tek kaynaktan art arda <= 4 sn (telif kuralı 1: 2-4 sn kesit)"] == "en uzun seri 3.00 sn (A, 0.00 sn'den)"
    assert r.stderr.strip().endswith("DÜŞEN MADDE: 2: En az 2 kaynak | Hiçbir kaynak videonun çoğu değil (<= %55)")
    assert "\n".join(KONTROL_SENTEZ[2:]).replace("EVET (tablo)", "EVET (tablo)") in md   # SENTEZ bölümü aynı
    assert not (tmp_path / "inceleme").exists()      # bitir: kontrol düşünce paket adımı çalışmaz
    assert (d / "cikti" / "altin.mp4").exists()      # ama kur çalışmış, video durur
    assert r.stdout.count("| Madde | Sonuç | Ayrıntı |") == 1   # kontrol çıktısı bir kez basıldı


def test_kontrol_cikis_kodu_dogrudan(tmp_path):
    d = is_kur(tmp_path, kaynak_harfleri="A")
    assert motor(tmp_path, "kur", "altin").returncode == 0
    r = motor(tmp_path, "kontrol", "altin")
    assert r.returncode == 1
    assert "HAYIR" in (d / "KONTROL.md").read_text()
