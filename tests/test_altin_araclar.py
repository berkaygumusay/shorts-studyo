"""Altın (karakterizasyon) testleri: bin/sesi_sik.py, bin/kare_sayfasi.py ve bin/topla.py'nin BUGÜNKÜ çıktı yapısı.

Ağ yok: topla için PATH'e sahte yt-dlp (ve whisper çağrısını yakalayan sahte uv) konur. Beklenenler kodun bugün
ürettiği değerlerdir; piksel/bayt karşılaştırması yok. Kaynak bağı göreli (ham/<id>.mp4) ve doğru dosyaya çözülür.
"""
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import threading
from pathlib import Path

import pytest
from PIL import Image

from test_kontrol_oyun import ff

DEPO = Path(__file__).resolve().parent.parent
BIN = DEPO / "bin"


def calis(*cmd, **k):
    return subprocess.run([str(c) for c in cmd], capture_output=True, text=True, **k)


# ---------------------------------------------------------------- sesi_sik
@pytest.fixture(scope="module")
def ses_girdisi(tmp_path_factory):
    """0,5 sn sessiz + 1 sn ses + 1 sn sessiz + 1 sn ses + 0,5 sn sessiz = 4 sn, 48 kHz mono."""
    d = tmp_path_factory.mktemp("sik")
    ff("-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono:d=0.5", "-f", "lavfi", "-i", "sine=f=300:r=48000:d=1",
       "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono:d=1", "-f", "lavfi", "-i", "sine=f=500:r=48000:d=1",
       "-f", "lavfi", "-i", "anullsrc=r=48000:cl=mono:d=0.5",
       "-filter_complex", "[0][1][2][3][4]concat=n=5:v=0:a=1[o]", "-map", "[o]", "-ar", "48000", "-ac", "1", str(d / "girdi.wav"))
    (d / "metin.txt").write_text("one two three four five six seven eight nine ten\n")
    return d


def sik(d, *args, cikti="cikti.wav"):
    r = calis(sys.executable, BIN / "sesi_sik.py", d / "girdi.wav", d / cikti, *args)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout), d / cikti


def wav_bilgisi(yol):
    return calis("ffprobe", "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels", "-of", "csv=p=0", yol).stdout.strip()


def test_sesi_sik_ozet_anahtarlari_ve_kisaltma(ses_girdisi):
    ozet, cikti = sik(ses_girdisi)
    assert list(ozet) == ["girdi_sn", "kisaltilan_sn", "tempo", "cikti_sn", "kelime", "wps"]
    # baştaki ve sondaki sessizlik 0,05 sn'e iner; ortadaki 1 sn'lik boşluk 0,22 sn'e
    assert ozet == {"girdi_sn": 4.0, "kisaltilan_sn": 1.68, "tempo": 1.0, "cikti_sn": 2.32, "kelime": None, "wps": None}
    assert wav_bilgisi(cikti) == "pcm_s24le,48000,1"


def test_sesi_sik_metinle_tempo_hedefe_yetiyorsa_1(ses_girdisi):
    ozet, _ = sik(ses_girdisi, "--metin", ses_girdisi / "metin.txt")
    assert ozet == {"girdi_sn": 4.0, "kisaltilan_sn": 1.68, "tempo": 1.0, "cikti_sn": 2.32, "kelime": 10, "wps": 4.31}


def test_sesi_sik_tempo_hizlandirir_ve_tavanda_kalir(ses_girdisi):
    ozet, _ = sik(ses_girdisi, "--metin", ses_girdisi / "metin.txt", "--hedef-wps", "6", "--azami-tempo", "1.5")
    assert ozet["tempo"] == pytest.approx(1.392, abs=0.002)
    assert ozet["cikti_sn"] == pytest.approx(1.65, abs=0.02) and ozet["kelime"] == 10
    ozet, _ = sik(ses_girdisi, "--metin", ses_girdisi / "metin.txt", "--hedef-wps", "20")
    assert ozet["tempo"] == 1.15   # varsayılan tavan


def test_sesi_sik_azami_ve_min_sessiz(ses_girdisi):
    # min-sessiz 2: ortadaki 1 sn kısaltılmaz; baş/son yine 0,05'e iner
    ozet, _ = sik(ses_girdisi, "--azami", "0.5", "--min-sessiz", "2")
    assert ozet["kisaltilan_sn"] == 0.9 and ozet["cikti_sn"] == 3.1 and ozet["tempo"] == 1.0


def test_sesi_sik_motor_sh_sarmali(tmp_path):
    """motor.sh sik <iş> [wps]: ses/anlatim/ham.mp3 + metin.txt -> ses/anlatim.wav, özet JSON stdout'ta."""
    isler = tmp_path.resolve() / "isler"
    (isler / "is1" / "ses" / "anlatim").mkdir(parents=True)
    ff("-f", "lavfi", "-i", "sine=f=300:r=48000:d=1", "-c:a", "libmp3lame", str(isler / "is1" / "ses" / "anlatim" / "ham.mp3"))
    (isler / "is1" / "metin.txt").write_text("one two three\n")
    r = calis(DEPO / "motor.sh", "sik", "is1", "9", env={**os.environ, "MOTOR_ISLER": str(isler), "UV_OFFLINE": "1"})
    assert r.returncode == 0, r.stderr
    ozet = json.loads(r.stdout)
    assert list(ozet) == ["girdi_sn", "kisaltilan_sn", "tempo", "cikti_sn", "kelime", "wps"]
    assert ozet["kelime"] == 3 and ozet["tempo"] == 1.15   # hedef 9 wps ulaşılamaz: tavan 1,15
    assert wav_bilgisi(isler / "is1" / "ses" / "anlatim.wav") == "pcm_s24le,48000,1"


# ---------------------------------------------------------------- kare_sayfasi
@pytest.fixture(scope="module")
def dikey_video(tmp_path_factory):
    v = tmp_path_factory.mktemp("kare") / "v.mp4"
    # düz koyu zemin: testsrc'nin renk çubuklarındaki sarı, damga (sarı yazı) denetimini yanıltırdı
    ff("-f", "lavfi", "-i", "color=c=0x202040:s=1080x1920:r=30:d=10", "-pix_fmt", "yuv420p", str(v))
    return v


def sayfa(video, cikti, *args):
    r = calis(BIN / "kare_sayfasi.py", video, "--cikti", cikti, *args)
    assert r.returncode == 0, r.stderr
    return r


def sari_kutu(img, hucre_kutusu):
    """Hücre içindeki damga (sarı yazı) piksellerinin sınır kutusu; yoksa None."""
    x0, y0, x1, y1 = hucre_kutusu
    kes = img.crop(hucre_kutusu).convert("RGB")
    px = kes.load()
    sari = [(x, y) for y in range(kes.height) for x in range(kes.width)
            if px[x, y][0] > 200 and px[x, y][1] > 200 and px[x, y][2] < 90]
    if not sari:
        return None
    xs, ys = [p[0] for p in sari], [p[1] for p in sari]
    return min(xs), min(ys), max(xs), max(ys)


def test_kare_sayfasi_stdout_yollari_ve_bos_hucreler(dikey_video, tmp_path):
    # 10 kare, 3x2 ızgara -> 2 sayfa; ikincide 4 kare, kalan 2 hücre siyah
    r = sayfa(dikey_video, tmp_path / "s_%02d.jpg", "--aralik", "1", "--kare", "270x-1", "--izgara", "3x2", "--damga", "sn")
    assert r.stdout.splitlines() == [str(tmp_path / "s_01.jpg"), str(tmp_path / "s_02.jpg")]
    assert sorted(p.name for p in tmp_path.iterdir()) == ["s_01.jpg", "s_02.jpg"]
    s1, s2 = Image.open(tmp_path / "s_01.jpg"), Image.open(tmp_path / "s_02.jpg")
    assert s1.size == s2.size == (810, 960)
    for i in range(6):
        hucre = ((i % 3) * 270, (i // 3) * 480, (i % 3) * 270 + 120, (i // 3) * 480 + 40)
        assert sari_kutu(s1, hucre) is not None, f"s_01 hücre {i}: damga yok"
    for i in range(4):
        assert sari_kutu(s2, ((i % 3) * 270, (i // 3) * 480, (i % 3) * 270 + 120, (i // 3) * 480 + 40)) is not None
    for i in (4, 5):   # kullanılmayan hücreler: düz siyah, damgasız
        x, y = (i % 3) * 270, (i // 3) * 480
        kes = s2.crop((x + 24, y + 24, x + 246, y + 456)).convert("L")   # kenardan JPEG taşması payı
        assert kes.getextrema()[1] <= 8


def test_kare_sayfasi_damga_olmadan_sari_yok_ve_hms_sn_genislikleri(dikey_video, tmp_path):
    ortak = ["--zamanlar", "4", "--kare", "270x-1", "--izgara", "1x1"]
    sayfa(dikey_video, tmp_path / "yok.png", *ortak)
    sayfa(dikey_video, tmp_path / "sn.png", *ortak, "--damga", "sn")
    sayfa(dikey_video, tmp_path / "hms.png", *ortak, "--damga", "hms")
    kutu = (0, 0, 270, 80)
    assert sari_kutu(Image.open(tmp_path / "yok.png"), kutu) is None
    sn, hms = sari_kutu(Image.open(tmp_path / "sn.png"), kutu), sari_kutu(Image.open(tmp_path / "hms.png"), kutu)
    assert sn and hms
    assert hms[2] - hms[0] > sn[2] - sn[0]   # "0:00:04" "4.00"den geniş
    assert sn[0] >= 5 and sn[1] >= 5         # damga sol üstten 5 px içeride başlar


def test_kare_sayfasi_topla_cagrisi_ve_kanca_kapasitesi(dikey_video, tmp_path):
    # topla'nın çağrısı: 4 sn aralık, 384x-1, 6x6, hms; 10 sn -> 3 kare (0, 4, 8), tek sayfa
    r = sayfa(dikey_video, tmp_path / "vid_%02d.jpg", "--aralik", "4", "--kare", "384x-1", "--izgara", "6x6", "--damga", "hms")
    assert r.stdout.splitlines() == [str(tmp_path / "vid_01.jpg")]
    assert Image.open(tmp_path / "vid_01.jpg").size == (6 * 384, 6 * 683)   # 1080x1920 -> 384x683
    # kontrol'ün kanca sayfası: 4 fps x 3 sn = 12 kare, 6x2: tamamı dolu, tek dosya, stdout tek yol
    r = sayfa(dikey_video, tmp_path / "kanca.jpg", "--fps", "4", "--sure", "3.0", "--kare", "270x480", "--izgara", "6x2", "--damga", "sn")
    assert r.stdout.splitlines() == [str(tmp_path / "kanca.jpg")]
    img = Image.open(tmp_path / "kanca.jpg")
    assert sum(sari_kutu(img, ((i % 6) * 270, (i // 6) * 480, (i % 6) * 270 + 120, (i // 6) * 480 + 40)) is not None for i in range(12)) == 12


# ---------------------------------------------------------------- topla (sahte yt-dlp, ağ yok)
SAHTE_YTDLP = '''#!/usr/bin/env python3
import json, os, shutil, sys
a = sys.argv[1:]
d = os.environ["SAHTE_DIZIN"]
with open(os.path.join(d, "cagrilar.jsonl"), "a") as f:
    f.write(json.dumps(a) + "\\n")
url = a[-1]
meta = json.load(open(os.path.join(d, "meta.json")))
m = meta.get(url)
if "-j" in a:
    if m is None:
        print("ERROR: [youtube] x: Video unavailable", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(m))
    sys.exit(0)
sablon = a[a.index("-o") + 1]
if "--write-subs" in a:
    if os.environ.get("SAHTE_YOUTUBE_ALTYAZI"):
        altyazilar = {"en": "auto hello", **{dil: "manual hello" for dil in m.get("subtitles", {})}}
        for dil, metin in altyazilar.items():
            hedef = sablon.replace("%(id)s", m["id"]).replace("%(ext)s", dil + ".json3")
            with open(hedef, "w") as dosya:
                json.dump({"events": [{"tStartMs": 0, "dDurationMs": 1000, "segs": [{"utf8": metin}]}]}, dosya)
    sys.exit(0)
if url in json.load(open(os.path.join(d, "indirilemez.json"))):
    sys.exit(1)
print("[download]  50.0% of 1.00MiB at 1.00MiB/s ETA 00:01", flush=True)
hedef = sablon.replace("%(id)s", m["id"]).replace("%(ext)s", "mp4")
shutil.copy(os.path.join(d, "ornek.mp4"), hedef)
json.dump(m, open(hedef[:-4] + ".info.json", "w"))
'''

SAHTE_UV = '''#!/usr/bin/env python3
import json
import os
import shutil
import sys
from pathlib import Path

args = sys.argv[1:]
if "faster-whisper" not in args:
    if args[:2] == ["run", "--script"] and Path(args[2]).name == "kare_analiz.py":
        if os.environ.get("SAHTE_ANALIZ_HATA"):
            sys.exit("sahte analiz hatasi")
        video = Path(args[3])
        assert video.is_file()
        with (Path(os.environ["SAHTE_DIZIN"]) / "analiz.log").open("a") as log:
            print(video.stem, file=log)
        Path(args[args.index("--cikti") + 1]).write_text(json.dumps({
            "surum": 1, "kaynak": {"w": 320, "h": 180, "sure": 10}, "ornek_hz": 2,
            "kotu": [], "katman": [], "kadraj": []}))
        sys.exit(0)
    if os.environ.get("SAHTE_KARE_YAZ") and args[:2] == ["run", "--script"]:
        Path(args[args.index("--cikti") + 1] % 1).write_bytes(b"sahte kare")
        with (Path(os.environ["SAHTE_DIZIN"]) / "kare.log").open("a") as log:
            print("kare", file=log)
        sys.exit(0)
    os.execv(os.environ["GERCEK_UV"], ["uv", *args])
with (Path(os.environ["SAHTE_DIZIN"]) / "whisper.log").open("a") as log:
    print(" ".join(args), file=log)
if os.environ.get("SAHTE_WHISPER_HATA"):
    sys.exit("eski satır\\nsondan üç\\nsondan iki\\nson hata")
if os.environ.get("SAHTE_WHISPER_YAZ"):
    out_index = args.index("--out")
    out = Path(args[out_index + 1])
    out.mkdir(parents=True, exist_ok=True)
    cpu = os.environ.get("GTA6_WHISPER_CPU") or not shutil.which("nvidia-smi")
    veri = json.dumps({"words": [], "cihaz": "cpu" if cpu else "cuda",
                       "model": os.environ.get("GTA6_WHISPER_MODEL") or ("small" if cpu else "large-v3")})
    for kaynak in args[args.index("python") + 2:out_index]:
        ad = Path(kaynak).stem
        for uzanti, icerik in (("txt", "hello\\n"), ("srt", "1\\n"), ("json", veri)):
            (out / f"{ad}.{uzanti}").write_text(icerik)
        print('{"kelime": 1}')
'''

URL = "https://www.youtube.com/watch?v="


def meta(vid, kanal, kanal_id=None, uploader_id=None):
    m = {"id": vid, "title": f"Baslik {vid}", "channel": kanal, "webpage_url": URL + vid,
         "upload_date": "20260101", "duration": 10}
    if kanal_id:
        m["channel_id"] = kanal_id
    if uploader_id:
        m["uploader_id"] = uploader_id
    return m


# sıra: bozuk, indirilemeyen, v1, (v1 ile aynı kanal), v3 (kanal kimliği yok), (v3 ile aynı kanal adı), v4, v5 (sınırın ötesi)
URLLER = [URL + x for x in ("yok00000000", "indirilemez1", "vid00000001", "vid00000002", "vid00000003", "vid0000003b", "vid00000004", "vid00000005")]
META = {
    URL + "indirilemez1": meta("indirilemez1", "Kanal Dokuz", "UC9", "@dokuz"),
    URL + "vid00000001": meta("vid00000001", "Kanal Bir", "UC1", "@kanalbir"),
    URL + "vid00000002": meta("vid00000002", "Kanal Bir", "UC1", "@kanalbir"),
    URL + "vid00000003": meta("vid00000003", "Kanal Iki"),
    URL + "vid0000003b": meta("vid0000003b", "Kanal Iki"),
    URL + "vid00000004": meta("vid00000004", "Kanal Dort", "UC4", "@kanaldort"),
    URL + "vid00000005": meta("vid00000005", "Kanal Bes", "UC5", "@kanalbes"),
}


@pytest.fixture(scope="module")
def ornek_video(tmp_path_factory):
    v = tmp_path_factory.mktemp("ornek") / "ornek.mp4"
    ff("-f", "lavfi", "-i", "testsrc2=duration=10:size=320x180:rate=15", "-f", "lavfi", "-i", "sine=f=200:d=10",
       "-pix_fmt", "yuv420p", "-shortest", str(v))
    return v


def topla_kur(tmp_path, ornek_video):
    tmp = tmp_path.resolve()
    sahte = tmp / "sahte"
    sahte.mkdir()
    for ad, icerik in (("yt-dlp", SAHTE_YTDLP), ("uv", SAHTE_UV)):
        (sahte / ad).write_text(icerik)
        (sahte / ad).chmod(sahte.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH | 0o700)
    (sahte / "meta.json").write_text(json.dumps(META))
    (sahte / "indirilemez.json").write_text(json.dumps([URL + "indirilemez1"]))
    shutil.copy(ornek_video, sahte / "ornek.mp4")
    env = {**os.environ, "PATH": f"{sahte}{os.pathsep}{os.environ['PATH']}", "SAHTE_DIZIN": str(sahte),
           "GERCEK_UV": shutil.which("uv") or "", "MOTOR_ISLER": str(tmp / "isler"), "UV_OFFLINE": "1",
           "MOTOR_ONBELLEK": "0", "GTA6_TRANSKRIPT": str(BIN / "transkript.py"),
           "GTA6_WHISPER_PYTHON": "", "SAHTE_WHISPER_YAZ": "", "SAHTE_WHISPER_HATA": "", "SAHTE_KARE_YAZ": "",
           "SAHTE_ANALIZ_HATA": "", "SAHTE_YOUTUBE_ALTYAZI": ""}
    return tmp, sahte, env


def topla(env, *args):
    return subprocess.run([sys.executable, str(BIN / "topla.py"), *args], capture_output=True, text=True, env=env, timeout=120)


def cagrilar(sahte):
    return [json.loads(x) for x in (sahte / "cagrilar.jsonl").read_text().splitlines()]


@pytest.fixture
def topla_sonucu(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "is1", *URLLER, "--whisper-yok")
    return tmp, sahte, env, r


def test_topla_kaynaklar_json_ve_harf_eslemesi(topla_sonucu):
    tmp, _, _, r = topla_sonucu
    assert r.returncode == 0, r.stderr[-1500:]
    j = tmp / "isler" / "is1"
    metin = (j / "kaynaklar.json").read_text()
    assert r.stdout == metin + "\n"                 # stdout kaynaklar.json'un aynısı; dosyada sondaki satır sonu yok
    kay = json.loads(metin)
    assert list(kay) == ["A", "B", "C"]             # azami 3
    assert metin.startswith('{\n "A": {\n  "dosya": "kaynak/A.mp4",\n  "kanal": "Kanal Bir",')
    assert kay == {
        "A": {"dosya": "kaynak/A.mp4", "kanal": "Kanal Bir", "etiket": "@kanalbir", "url": URL + "vid00000001",
              "tarih": "20260101", "sure": 10, "baslik": "Baslik vid00000001"},
        "B": {"dosya": "kaynak/B.mp4", "kanal": "Kanal Iki", "etiket": "@Kanal Iki", "url": URL + "vid00000003",
              "tarih": "20260101", "sure": 10, "baslik": "Baslik vid00000003"},   # uploader_id yok: etiket kanal adından (boşluklu)
        "C": {"dosya": "kaynak/C.mp4", "kanal": "Kanal Dort", "etiket": "@kanaldort", "url": URL + "vid00000004",
              "tarih": "20260101", "sure": 10, "baslik": "Baslik vid00000004"},
    }
    assert list(kay["A"]) == ["dosya", "kanal", "etiket", "url", "tarih", "sure", "baslik"]


def test_topla_dizin_duzeni_ve_baglar(topla_sonucu):
    tmp, _, _, _ = topla_sonucu
    j = tmp / "isler" / "is1"
    assert sorted(p.name for p in j.iterdir()) == ["dokum", "kare", "kaynak", "kaynaklar.json"]
    assert sorted(p.name for p in (j / "kaynak").iterdir()) == ["A.mp4", "B.mp4", "C.mp4", "ham"]
    assert sorted(p.name for p in (j / "kaynak" / "ham").iterdir()) == sorted(
        f"vid0000000{n}.{e}" for n in (1, 3, 4) for e in ("mp4", "info.json"))
    for harf, vid in (("A", "vid00000001"), ("B", "vid00000003"), ("C", "vid00000004")):
        bag = j / "kaynak" / f"{harf}.mp4"
        assert bag.is_symlink()
        assert bag.resolve() == (j / "kaynak" / "ham" / f"{vid}.mp4").resolve()
        assert os.readlink(bag) == f"ham/{vid}.mp4"   # göreli: iş dizini taşınınca kırılmaz
        assert bag.stat().st_size > 0
    assert list((j / "dokum").iterdir()) == []      # Sahte yt-dlp altyazısız, Whisper kapalı.
    assert sorted(p.name for p in (j / "kare").iterdir()) == sorted(
        f"vid0000000{n}{s}" for n in (1, 3, 4) for s in ("_01.jpg", "_sahne.txt", "_analiz.json"))
    for n in (1, 3, 4):
        assert Image.open(j / "kare" / f"vid0000000{n}_01.jpg").size[0] == 6 * 384
        assert re.fullmatch(r"(\d+(\.\d+)?\n)*\n?", (j / "kare" / f"vid0000000{n}_sahne.txt").read_text())


def test_topla_ayni_kanal_elenir_ve_azami_sinir(topla_sonucu):
    _, sahte, _, r = topla_sonucu
    meta_cagrilari = [c[-1] for c in cagrilar(sahte) if "-j" in c]
    # bozuk, indirilemez1, v1, v2 (elenir), v3, v3b (kanal adı aynı, elenir), v4 -> 3. kaynakta döngü biter: v5'e sorulmaz
    assert meta_cagrilari == URLLER[:7]
    indirmeler = [c[-1] for c in cagrilar(sahte) if "-f" in c]
    assert indirmeler == [URL + x for x in ("indirilemez1", "vid00000001", "vid00000003", "vid00000004")]
    assert f"meta veri alınamadı: {URLLER[0]}" in r.stderr
    assert f"indirilemedi: {URL}indirilemez1" in r.stderr
    assert "UYARI: 2'den az" not in r.stderr


def test_topla_yt_dlp_arguman_yapisi(topla_sonucu):
    _, sahte, _, _ = topla_sonucu
    c = cagrilar(sahte)
    assert c[0] == ["-j", "--skip-download", "--no-warnings", URLLER[0]]
    indirme = next(x for x in c if "-f" in x and x[-1].endswith("vid00000001"))
    assert indirme[:5] == ["-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]", "--merge-output-format", "mp4", "--write-info-json"]
    # BİLEREK DEĞİŞTİ: ilerleme satırları için --newline eklendi (eskiden -o 5. dizindeydi, uzunluk 8)
    assert indirme[5] == "--newline" and indirme[6] == "-o" and indirme[7].endswith("/is1/kaynak/ham/%(id)s.%(ext)s")
    assert indirme[8] == URL + "vid00000001" and len(indirme) == 9


def test_topla_azami_ve_tek_kaynak_uyarisi(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "is2", URL + "vid00000001", URL + "vid00000003", "--azami", "1", "--whisper-yok")
    assert r.returncode == 0, r.stderr[-1500:]
    assert list(json.loads((tmp / "isler" / "is2" / "kaynaklar.json").read_text())) == ["A"]
    assert "UYARI: 2'den az bağımsız kaynak indirildi; kural gereği bu iş kurgulanmaz." in r.stderr
    assert [c[-1] for c in cagrilar(sahte) if "-j" in c] == [URL + "vid00000001"]


def test_topla_whisper_cagrisi_whisper_yokta_atlanir(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "is3", URL + "vid00000001", URL + "vid00000004")
    assert r.returncode == 0, r.stderr[-1500:]
    j = tmp / "isler" / "is3"
    satirlar = (sahte / "whisper.log").read_text().splitlines()
    girdiler = " ".join(str(j / "kaynak" / "ham" / f"{vid}.mp4") for vid in ("vid00000001", "vid00000004"))
    cuda = ""
    if sys.platform == "linux" and shutil.which("nvidia-smi", path=env["PATH"]):
        cuda = "--with nvidia-cublas-cu12>=12.8 --with nvidia-cudnn-cu12>=9 "
    assert satirlar == [
        f"run --python >=3.10,<3.14 --with faster-whisper --with numpy {cuda}python {BIN / 'transkript.py'} "
        f"{girdiler} --out {j / 'dokum'} --dil en"]
    # --whisper-yok: Whisper çağrısı yok.
    tmp2 = tmp_path / "ikinci"
    tmp2.mkdir()
    tmp2, sahte2, env2 = topla_kur(tmp2, ornek_video)
    topla(env2, "is4", URL + "vid00000001", "--whisper-yok")
    assert not (sahte2 / "whisper.log").exists()


@pytest.mark.parametrize("manuel", [False, True])
def test_topla_whisper_yokta_youtube_altyazisi_yazilir(tmp_path, ornek_video, manuel):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env.update(SAHTE_YOUTUBE_ALTYAZI="1", SAHTE_KARE_YAZ="1")
    vid = "vid00000001"
    if manuel:
        meta_yolu = sahte / "meta.json"
        veri = json.loads(meta_yolu.read_text())
        veri[URL + vid]["subtitles"] = {"en-US": [{"ext": "json3"}]}
        meta_yolu.write_text(json.dumps(veri))
    r = topla(env, "altyazi", URL + vid, "--whisper-yok")
    assert r.returncode == 0, r.stderr
    assert [c[-1] for c in cagrilar(sahte) if "--write-subs" in c] == [URL + vid]
    assert not (sahte / "whisper.log").exists()
    dokum = tmp / "isler" / "altyazi" / "dokum"
    veri = json.loads((dokum / f"{vid}.json").read_text())
    assert (veri["model"], veri["text"], veri["duration"]) == ("youtube", "manual hello" if manuel else "auto hello", 10)
    assert sorted(yol.name for yol in dokum.iterdir()) == [f"{vid}.{uzanti}" for uzanti in ("json", "srt", "txt")]


def test_topla_tum_kaynaklar_basarisizsa_bos_kaynaklar_json(tmp_path, ornek_video):
    tmp, _, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "is5", URL + "yok00000000", "--whisper-yok")
    assert r.returncode == 0      # "unavailable" kalıcı hata: tekrar denemek işe yaramaz, bugünkü gibi 0 (+ az kaynak uyarısı)
    assert (tmp / "isler" / "is5" / "kaynaklar.json").read_text() == "{}"
    assert "UYARI: 2'den az bağımsız kaynak indirildi" in r.stderr


# ---------------------------------------------------------------- topla: hata, atomik yazım, yeniden çalıştırma
def test_topla_az_kaynak_ve_hata_cikis_3_ozet(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "h1", URL + "yok00000000", URL + "indirilemez1", URL + "vid00000001", "--whisper-yok")
    assert r.returncode == 3
    kay = json.loads((tmp / "isler" / "h1" / "kaynaklar.json").read_text())
    assert list(kay) == ["A"]                                  # yine de yazıldı
    assert json.loads(r.stdout) == kay
    assert f"meta veri alınamadı: {URL}yok00000000" in r.stderr
    assert f"indirilemedi: {URL}indirilemez1" in r.stderr
    ozet = r.stderr[r.stderr.index("HATA:"):]
    assert "1 bağımsız kaynak" in ozet and "en az 2" in ozet
    assert f"meta veri (yt-dlp -j): {URL}yok00000000" in ozet
    assert f"indirme: {URL}indirilemez1" in ozet
    assert "Traceback" not in r.stderr


def test_topla_hatasiz_az_kaynak_cikis_0(tmp_path, ornek_video):
    """Aynı kanal elemesi hata değildir: tek kaynak, hata yok -> bugünkü gibi çıkış 0."""
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "h2", URL + "vid00000001", URL + "vid00000002", "--whisper-yok")
    assert r.returncode == 0, r.stderr[-800:]
    assert list(json.loads((tmp / "isler" / "h2" / "kaynaklar.json").read_text())) == ["A"]
    assert "HATA:" not in r.stderr


def test_topla_hata_olsa_da_yeterli_kaynak_varsa_cikis_0(topla_sonucu):
    _, _, _, r = topla_sonucu     # URLLER: bozuk + indirilemez var ama 3 kaynak çıktı
    assert r.returncode == 0 and "HATA:" not in r.stderr


def test_topla_bozuk_meta_cikti_traceback_vermez(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    meta_yolu = sahte / "meta.json"
    m = json.loads(meta_yolu.read_text())
    m[URL + "bozukid00001"] = {"title": "kimliksiz", "channel": "K"}   # "id" yok
    meta_yolu.write_text(json.dumps(m))
    r = topla(env, "h3", URL + "bozukid00001", URL + "vid00000001", "--whisper-yok")
    assert "Traceback" not in r.stderr
    assert r.returncode == 3 and f"meta veri (yt-dlp -j): {URL}bozukid00001" in r.stderr


def test_topla_atomik_yazim_artik_dosya_birakmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "h4", "--aday", "yok-aday", "--whisper-yok")   # aday yok: hata, hiçbir şey yazılmaz
    assert r.returncode != 0
    r = topla(env, "h5", URL + "vid00000001", URL + "vid00000004", "--whisper-yok")
    assert r.returncode == 0
    j = tmp / "isler" / "h5"
    assert not [p for p in j.rglob("*") if ".tmp" in p.name or p.name.endswith(".yarim")]


def _ham(tmp, ad, vid):
    return tmp / "isler" / ad / "kaynak" / "ham" / f"{vid}.mp4"


def test_topla_yeniden_calisinca_inen_dosya_yeniden_inmez(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r1 = topla(env, "y1", URL + "vid00000001", URL + "vid00000004", "--whisper-yok")
    assert r1.returncode == 0
    once = {c[-1] for c in cagrilar(sahte) if "-f" in c}
    assert once == {URL + "vid00000001", URL + "vid00000004"}
    (sahte / "cagrilar.jsonl").unlink()
    r2 = topla(env, "y1", URL + "vid00000001", URL + "vid00000004", "--whisper-yok")
    assert r2.returncode == 0
    assert [c for c in cagrilar(sahte) if "-f" in c] == []       # videolar yeniden indirilmedi
    assert list(json.loads(r2.stdout)) == ["A", "B"]


def test_topla_yarim_mp4_hazir_sanilmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    ham = _ham(tmp, "y2", "vid00000001")
    ham.parent.mkdir(parents=True)
    ham.write_bytes(open(ornek_video, "rb").read()[:3000])            # yarım kalmış birleşme
    (ham.parent / "vid00000004.mp4.part").write_bytes(b"x" * 100)     # .part hazır dosya sayılmaz
    r = topla(env, "y2", URL + "vid00000001", URL + "vid00000004", "--whisper-yok")
    assert r.returncode == 0, r.stderr[-800:]
    assert {c[-1] for c in cagrilar(sahte) if "-f" in c} == {URL + "vid00000001", URL + "vid00000004"}
    assert "bozuk" in r.stderr and "vid00000001" in r.stderr
    assert ham.stat().st_size == ornek_video.stat().st_size            # yeniden indirilen sağlam dosya


def test_topla_indirme_sonrasi_bozuk_dosya_indirilemedi_sayilir(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    (sahte / "ornek.mp4").write_bytes(b"bozuk")                        # sahte yt-dlp "başarıyla" çöp yazar
    r = topla(env, "y3", URL + "vid00000001", "--whisper-yok")
    assert r.returncode == 3
    assert f"indirilemedi: {URL}vid00000001" in r.stderr
    assert not _ham(tmp, "y3", "vid00000001").exists()                 # bozuk dosya silindi
    assert json.loads((tmp / "isler" / "y3" / "kaynaklar.json").read_text()) == {}


# ---------------------------------------------------------------- transkript: yarım çıktı yok, ffmpeg hatası anlaşılır (sahte faster_whisper)
def _transkript(tmp_path, girdi, out, *, ffmpeg_sahte=False, env_ek=None):
    sahte = tmp_path / "sahte_mod"
    (sahte / "faster_whisper").mkdir(parents=True, exist_ok=True)
    (sahte / "faster_whisper" / "__init__.py").write_text(
        "from types import SimpleNamespace as N\n"
        "class WhisperModel:\n"
        "    def __init__(self, *a, **k): pass\n"
        "    def transcribe(self, ses, **k):\n"
        "        import os, time; time.sleep(float(os.environ.get('SAHTE_UYKU', '0')))\n"
        "        w = [N(word=' hello', start=0.0, end=0.4), N(word=' world', start=0.5, end=0.9)]\n"
        "        return iter([N(start=0.0, end=1.0, text=' hello world', words=w)]), None\n")
    env = {**os.environ, "PYTHONPATH": str(sahte), "GTA6_WHISPER_CPU": "1", "GTA6_CUDA_HAZIR": "1", **(env_ek or {})}
    return subprocess.run([sys.executable, str(BIN / "transkript.py"), str(girdi), "--out", str(out), "--dil", "en"],
                           capture_output=True, text=True, env=env, timeout=120)


def test_transkript_ciktilari_atomik_ve_json_sonda(tmp_path, ornek_video):
    out = tmp_path / "d"
    r = _transkript(tmp_path, ornek_video, out)
    assert r.returncode == 0, r.stderr[-800:]
    assert sorted(p.name for p in out.iterdir()) == ["ornek.json", "ornek.srt", "ornek.txt"]
    veri = json.loads((out / "ornek.json").read_text())
    assert [w["word"] for w in veri["words"]] == ["hello", "world"]


def test_transkript_ffmpeg_hatasi_anlasilir_eski_cikti_korunur(tmp_path):
    out = tmp_path / "d"
    out.mkdir()
    (out / "kotu.json").write_text("ESKI")
    kotu = tmp_path / "kotu.mp4"
    kotu.write_bytes(b"video degil")
    r = _transkript(tmp_path, kotu, out)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "ffmpeg" in r.stderr
    assert (out / "kotu.json").read_text() == "ESKI" and sorted(p.name for p in out.iterdir()) == ["kotu.json"]


def test_transkript_yazim_kesilirse_json_yoktur_ya_da_eskidir(tmp_path, ornek_video):
    """Son dosya (json) geçici + os.replace: .srt/.txt yazılmadan json görünmez."""
    out = tmp_path / "d"
    out.mkdir()
    (out / "ornek.json").write_text("ESKI")
    (out / "ornek.srt").mkdir()          # srt yazımı düşsün (dizin üstüne os.replace edilemez)
    r = _transkript(tmp_path, ornek_video, out)
    assert r.returncode != 0
    assert (out / "ornek.json").read_text() == "ESKI"
    assert not [p for p in out.iterdir() if p.name.endswith((".tmp", ".yarim"))]


# ---------------------------------------------------------------- topla: kalıcı hata, ffprobe yok, yarım faststart
def _topla_modul():
    sys.path.insert(0, str(BIN))
    import topla
    return topla


@pytest.mark.parametrize("stderr,beklenen", [
    ("ERROR: [youtube] x: Private video. Sign in", True),
    ("ERROR: Video unavailable", True),
    ("ERROR: This video has been removed by the uploader", True),
    ("ERROR: account associated with this video has been terminated", True),
    ("ERROR: Join this channel to get access to members-only content", True),
    ("WARNING: x\nERROR: [youtube] abc: Video unavailable", True),
    ("Video unavailable (ERROR: satırı yok)", False),                       # yalnız ERROR: satırları sayılır
    ("WARNING: private\nERROR: something odd", False),
    ("ERROR: [youtube] x: Sign in to confirm you're not a bot. Video unavailable", False),
    ("ERROR: Video unavailable. HTTP Error 403: Forbidden", False),
    ("ERROR: unable to write /private/tmp/x: No space left on device", False),
    ("ERROR: Unable to open /private/tmp/ham/x.mp4", False),
    ("ERROR: server unavailable", False),
    ("ERROR: ffmpeg not found at /private/var/x", False),
    ("ERROR: service temporarily unavailable, video unavailable", False),
    ("ERROR: This video is no longer available", True),
    ("ERROR: This video is not available in your country", True),
    ("ERROR: unavailable", False),                                      # tam kalıp değil: kuşkuda geçici
    ("ERROR: Video unavailable. Please try again later", False),
    ("ERROR: Unable to download webpage: HTTP Error 503: Service Unavailable", False),
    ("ERROR: <urlopen error timed out>", False),
    ("ERROR: something odd", False),
    ("", False)])
def test_kalici_hata_deseni(stderr, beklenen):
    assert _topla_modul().kalici_hata_mi(stderr) is beklenen


def test_yarim_faststart_mp4_saglam_sayilmaz(tmp_path):
    topla = _topla_modul()
    v = tmp_path / "v.mp4"
    ff("-f", "lavfi", "-i", "testsrc2=s=320x180:r=15:d=20", "-f", "lavfi", "-i", "sine=d=20", "-pix_fmt", "yuv420p",
       "-movflags", "+faststart", "-shortest", str(v))
    veri = v.read_bytes()
    assert topla.video_saglam_mi(v) is True
    for oran in (0.9, 0.6, 0.3):
        (tmp_path / "y.mp4").write_bytes(veri[:int(len(veri) * oran)])   # başı (moov) tam, gövdesi eksik
        assert topla.video_saglam_mi(tmp_path / "y.mp4") is False, oran


def test_topla_yalniz_kalici_hata_cikis_0(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "k1", URL + "yok00000000", URL + "vid00000001", "--whisper-yok")   # yok: "unavailable"
    assert r.returncode == 0 and "HATA:" not in r.stderr
    assert "unavailable" in r.stderr                       # yt-dlp'nin kendi iletisi görünür


def test_topla_ffprobe_yoksa_silmez_anlasilir_cikar(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    ham = tmp / "isler" / "f1" / "kaynak" / "ham"
    ham.mkdir(parents=True)
    (ham / "vid00000001.mp4").write_bytes(ornek_video.read_bytes())
    env = {**env, "PATH": f"{sahte}:/usr/bin:/bin"}       # ffprobe/ffmpeg yok (Homebrew yolu dışarıda)
    r = topla(env, "f1", URL + "vid00000001", "--whisper-yok")
    assert r.returncode != 0 and "Traceback" not in r.stderr and "ffprobe" in r.stderr
    assert (ham / "vid00000001.mp4").stat().st_size == ornek_video.stat().st_size   # bozuk sanılıp silinmedi


@pytest.mark.parametrize("video_sn,ses_sn", [(20, 20), (6, 40), (40, 6), (1.2, 1.2)])
def test_saglam_mp4_ses_suresi_ne_olursa_olsun_saglam(tmp_path, video_sn, ses_sn):
    topla = _topla_modul()
    v = tmp_path / "v.mp4"
    ff("-f", "lavfi", "-i", f"testsrc2=s=160x90:r=15:d={video_sn}", "-f", "lavfi", "-i", f"sine=d={ses_sn}",
       "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(v))
    assert topla.video_saglam_mi(v) is True
    veri = v.read_bytes()
    if video_sn > 5:
        (tmp_path / "y.mp4").write_bytes(veri[:int(len(veri) * 0.6)])
        assert topla.video_saglam_mi(tmp_path / "y.mp4") is False


def test_text_true_cagrilari_errors_replace_ile():
    """bin/ (kontrol.py hariç) ve montaj/kur.py: text=True kullanan her subprocess çağrısı errors= verir."""
    import ast
    for yol in [*sorted(BIN.glob("*.py")), DEPO / "montaj" / "kur.py"]:
        if yol.name == "kontrol.py":
            continue
        for n in ast.walk(ast.parse(yol.read_text())):
            if isinstance(n, ast.Call) and any(k.arg == "text" and getattr(k.value, "value", None) is True for k in n.keywords):
                assert any(k.arg == "errors" for k in n.keywords), f"{yol.name}:{n.lineno}"


# ---------------------------------------------------------------- topla: sürdürme (iş yeniden yapılmaz) ve ilerleme satırları
SAHTE_FFMPEG_SAYAC = """#!/bin/sh
printf '%s\\n' "$*" >> "$SAHTE_DIZIN/ffmpeg.log"
exec "$GERCEK_FFMPEG" "$@"
"""


def sayacli_ffmpeg(sahte, env):
    (sahte / "ffmpeg").write_text(SAHTE_FFMPEG_SAYAC)
    (sahte / "ffmpeg").chmod(0o755)
    return {**env, "GERCEK_FFMPEG": shutil.which("ffmpeg")}


@pytest.mark.parametrize("python", ["", "3.12"])
def test_motor_sh_transkript_python_kisiti(tmp_path, ornek_video, python):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env["GTA6_WHISPER_PYTHON"] = python
    for args in (("transkript", ornek_video, tmp / "dokum", "en"),
                 ("transkript-coklu", tmp / "dokum", "en", ornek_video, tmp / "diger.mp4")):
        r = calis(DEPO / "motor.sh", *args, env=env)
        assert r.returncode == 0, r.stderr
    satirlar = (sahte / "whisper.log").read_text().splitlines()
    assert len(satirlar) == 2
    for satir in satirlar:
        args = satir.split()
        assert args[args.index("--python") + 1] == (python or ">=3.10,<3.14")


def test_motor_sh_transkript_coklu_ozel_betik(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    betik = tmp / "ozel.py"
    betik.touch()
    env["GTA6_TRANSKRIPT"] = str(betik)
    diger = tmp / "diger.mp4"
    r = calis(DEPO / "motor.sh", "transkript-coklu", tmp / "dokum", "en", ornek_video, diger, env=env)
    assert r.returncode == 0, r.stderr
    satirlar = (sahte / "whisper.log").read_text().splitlines()
    assert len(satirlar) == 2
    for satir, kaynak in zip(satirlar, (ornek_video, diger)):
        assert satir.endswith(f"python {betik} {kaynak} --out {tmp / 'dokum'} --dil en")


def test_topla_dokum_hatasi_uyari(tmp_path, ornek_video):
    _, _, env = topla_kur(tmp_path, ornek_video)
    env["SAHTE_WHISPER_HATA"] = "1"
    r = topla(env, "dokum-hata", URL + "vid00000001", URL + "vid00000004")
    assert r.returncode == 0, r.stderr
    assert "UYARI: döküm üretilemedi (vid00000001, vid00000004): sondan üç | sondan iki | son hata" in r.stderr
    assert list(json.loads(r.stdout)) == ["A", "B"]


def test_topla_dokum_tek_cagri(tmp_path, ornek_video):
    _, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "tek-cagri", URL + "vid00000001", URL + "vid00000004")
    assert r.returncode == 0, r.stderr
    satirlar = (sahte / "whisper.log").read_text().splitlines()
    assert len(satirlar) == 1
    assert all(f"/kaynak/ham/{vid}.mp4" in satirlar[0] for vid in ("vid00000001", "vid00000004"))


def test_topla_yerel_isler_indirme_ve_dokumle_ortusur(tmp_path, monkeypatch):
    modul = _topla_modul()
    kare_basladi, sahne_basladi, dokum_basladi = (threading.Event() for _ in range(3))
    kare_dir = tmp_path / "kare"
    kare_dir.mkdir()
    ilk_sahne = kare_dir / "ilk_sahne.txt"

    def indir(*args):
        yield "ilk", tmp_path / "ilk.mp4", URL + "ilk", 10, ()
        assert kare_basladi.wait(5) and sahne_basladi.wait(5)
        yield "ikinci", tmp_path / "ikinci.mp4", URL + "ikinci", 10, ()

    def kare(_dizin, vid, *args):
        if vid == "ilk":
            kare_basladi.set()
            assert dokum_basladi.wait(5)
        return True

    def sahne(komut, **secenekler):
        if str(tmp_path / "ilk.mp4") in komut:
            sahne_basladi.set()
        return subprocess.CompletedProcess(komut, 0, "", "pts_time:1\n")

    def dokum(_dizin, videolar, _onbellek):
        assert list(videolar) == ["ilk", "ikinci"]
        assert not ilk_sahne.exists()
        dokum_basladi.set()

    monkeypatch.setenv("MOTOR_TOPLA_ISCI", "2")
    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    monkeypatch.setattr(modul, "_sinyal", None)
    monkeypatch.setattr(modul, "indir", indir)
    monkeypatch.setattr(modul, "kare_hazirla", kare)
    monkeypatch.setattr(modul, "alt_surec", sahne)
    monkeypatch.setattr(modul, "dokum_hazirla", dokum)
    modul.kaynaklari_hazirla(["ilk", "ikinci"], 3, False, tmp_path, tmp_path / "ham", {}, [])
    assert ilk_sahne.read_text() == "1\n"


def test_topla_onbellek_ikinci_is_yerel_is_yapmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env = {**sayacli_ffmpeg(sahte, env), "MOTOR_ONBELLEK": str(tmp / "onbellek"), "SAHTE_WHISPER_YAZ": "1"}
    urller = (URL + "vid00000001", URL + "vid00000004")
    ilk = topla(env, "ilk", *urller)
    assert ilk.returncode == 0, ilk.stderr
    assert list(json.loads(ilk.stdout)) == ["A", "B"]
    kok = tmp / "onbellek" / "topla"
    assert {yol.name for yol in kok.iterdir()} == {hashlib.sha256(ornek_video.read_bytes()).hexdigest()}
    whisper_log = (sahte / "whisper.log").read_text()
    analiz_log = (sahte / "analiz.log").read_text()
    (sahte / "ffmpeg.log").unlink()
    ikinci = topla(env, "ikinci", *urller)
    assert ikinci.returncode == 0, ikinci.stderr
    ff_log = (sahte / "ffmpeg.log").read_text()
    assert "select=" not in ff_log and "scene" not in ff_log
    assert (sahte / "whisper.log").read_text() == whisper_log
    assert (sahte / "analiz.log").read_text() == analiz_log
    for alt, islem, ekler in (("kare", "kare sayfası", ("_01.jpg", "_sahne.txt")),
                              ("dokum", "döküm", (".json", ".txt", ".srt"))):
        ilk_dizin = tmp / "isler" / "ilk" / alt
        ikinci_dizin = tmp / "isler" / "ikinci" / alt
        assert sorted(yol.name for yol in ilk_dizin.iterdir()) == sorted(yol.name for yol in ikinci_dizin.iterdir())
        for vid in ("vid00000001", "vid00000004"):
            assert f"[topla] {islem}: {vid} (önbellekten)" in ikinci.stderr
            for ek in ekler:
                ad = f"{vid}{ek}"
                assert (ikinci_dizin / ad).read_bytes() == (ilk_dizin / ad).read_bytes()
    assert "[topla] sahne taraması: vid00000001 (önbellekten)" in ikinci.stderr
    for vid in ("vid00000001", "vid00000004"):
        ilk_yol = tmp / "isler" / "ilk" / "kare" / f"{vid}_analiz.json"
        ikinci_yol = tmp / "isler" / "ikinci" / "kare" / f"{vid}_analiz.json"
        assert json.loads(ilk_yol.read_text())["surum"] == 1
        assert ikinci_yol.read_bytes() == ilk_yol.read_bytes()
        assert f"[topla] kare analizi: {vid} (önbellekten)" in ikinci.stderr


def test_topla_analiz_hatasi_yalniz_uyari(tmp_path, ornek_video):
    tmp, _, env = topla_kur(tmp_path, ornek_video)
    env.update(SAHTE_ANALIZ_HATA="1", SAHTE_KARE_YAZ="1")
    vid = "vid00000001"
    sonuc = topla(env, "analiz-hata", URL + vid, "--whisper-yok")
    assert sonuc.returncode == 0, sonuc.stderr
    assert f"UYARI: kare analizi üretilemedi ({vid}): sahte analiz hatasi" in sonuc.stderr
    kare = tmp / "isler" / "analiz-hata" / "kare"
    assert (kare / f"{vid}_sahne.txt").is_file()
    assert not (kare / f"{vid}_analiz.json").exists()


def test_topla_onbellek_kapali(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env = {**sayacli_ffmpeg(sahte, env), "HOME": str(tmp), "XDG_CACHE_HOME": str(tmp / "cache"), "SAHTE_KARE_YAZ": "1"}
    for ad in ("ilk", "ikinci"):
        r = topla(env, ad, URL + "vid00000001")
        assert r.returncode == 0, r.stderr
    assert not list(tmp.rglob("surum.txt"))
    assert not (tmp / "Library" / "Caches" / "shorts-studyo").exists()
    assert not (tmp / "cache" / "shorts-studyo").exists()
    assert len((sahte / "kare.log").read_text().splitlines()) == 2
    assert (sahte / "ffmpeg.log").read_text().count("gt(scene,0.3)") == 2
    assert len((sahte / "whisper.log").read_text().splitlines()) == 2


def test_topla_onbellek_surum_degisirse_kullanilmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    kok = tmp / "onbellek"
    env = {**sayacli_ffmpeg(sahte, env), "MOTOR_ONBELLEK": str(kok), "SAHTE_WHISPER_YAZ": "1"}
    assert topla(env, "ilk", URL + "vid00000001").returncode == 0
    surumler = list(kok.rglob("surum.txt"))
    assert {yol.parent.name for yol in surumler} == {"kare", "sahne.txt", "dokum", "analiz"}
    for yol in surumler:
        yol.write_text("eski")
    (sahte / "ffmpeg.log").unlink()
    r = topla(env, "ikinci", URL + "vid00000001")
    assert r.returncode == 0, r.stderr
    assert "önbellekten" not in r.stderr
    assert "gt(scene,0.3)" in (sahte / "ffmpeg.log").read_text()
    assert len((sahte / "whisper.log").read_text().splitlines()) == 2
    assert len((sahte / "analiz.log").read_text().splitlines()) == 2
    assert all(yol.read_text() != "eski" for yol in surumler)


@pytest.mark.parametrize("yanlis", [{"model": "large-v3"}, {"cihaz": "cuda"}, None])
def test_topla_dokum_onbellek_model_cihaz_dogrular(tmp_path, monkeypatch, yanlis):
    modul = _topla_modul()
    monkeypatch.setenv("MOTOR_ONBELLEK", str(tmp_path))
    monkeypatch.setenv("GTA6_TRANSKRIPT", str(BIN / "transkript.py"))
    monkeypatch.setenv("GTA6_WHISPER_CPU", "1")
    monkeypatch.setenv("GTA6_WHISPER_MODEL", "medium")
    onbellek = modul.Onbellek(False)
    kaynak = tmp_path / "kaynak"
    kaynak.mkdir()
    hedef = tmp_path / "hedef"
    hedef.mkdir()
    dosyalar = {ad: kaynak / ad for ad in modul.DOKUM_DOSYALARI}
    veri = {} if yanlis is None else {"model": "medium", "cihaz": "cpu", **yanlis}
    for ad, yol in dosyalar.items():
        yol.write_text(json.dumps(veri) if ad == "dokum.json" else "hello")
    dizin = lambda: onbellek.kok / "sentetik"
    onbellek.yaz(dizin, "dokum", dosyalar)
    assert not onbellek.al(dizin, "dokum", lambda ad: hedef / ad)
    assert not list(hedef.iterdir())
    dosyalar["dokum.json"].write_text(json.dumps({"model": "medium", "cihaz": "cpu"}))
    onbellek.yaz(dizin, "dokum", dosyalar)
    assert onbellek.al(dizin, "dokum", lambda ad: hedef / ad)


def test_topla_whisper_cpu_degeri_dokum_surumunde(tmp_path, monkeypatch):
    modul = _topla_modul()
    monkeypatch.setenv("MOTOR_ONBELLEK", str(tmp_path))
    monkeypatch.setenv("GTA6_TRANSKRIPT", str(BIN / "transkript.py"))
    monkeypatch.setenv("PATH", str(tmp_path))  # NVIDIA olmasa bile sürüm CPU değişkeninden etkilenir.
    monkeypatch.delenv("GTA6_WHISPER_CPU", raising=False)
    once = modul.Onbellek(False).surumler["dokum"]
    monkeypatch.setenv("GTA6_WHISPER_CPU", "zorla")
    sonra = modul.Onbellek(False).surumler["dokum"]
    assert once != sonra
    assert "zorla" in sonra.splitlines()


def test_topla_alt_surec_kendi_grubunda(tmp_path):
    modul = _topla_modul()
    sonuc = modul.alt_surec([sys.executable, "-c", "import os; print(os.getpgrp())"], cwd=tmp_path,
                            capture_output=True, text=True, errors="replace", timeout=5)
    assert sonuc.returncode == 0
    assert int(sonuc.stdout) == os.getpgrp()


def test_topla_surdurmede_dokum_kare_sahne_yeniden_yapilmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env = sayacli_ffmpeg(sahte, env)
    r1 = topla(env, "s1", URL + "vid00000001", URL + "vid00000004")
    assert r1.returncode == 0, r1.stderr[-800:]
    assert len((sahte / "whisper.log").read_text().splitlines()) == 1
    j = tmp / "isler" / "s1"
    for v in ("vid00000001",):                                    # birinin dökümü tamam, ötekinin yok
        (j / "dokum" / f"{v}.json").write_text(json.dumps({"words": []}))
        (j / "dokum" / f"{v}.txt").write_text("x\n")
    (j / "dokum" / "vid00000004.json").write_text("{bozuk")        # geçersiz json: atlanmaz
    (j / "dokum" / "vid00000004.txt").write_text("x\n")
    analiz_log = (sahte / "analiz.log").read_text()
    (sahte / "whisper.log").unlink()
    (sahte / "ffmpeg.log").unlink()
    (sahte / "cagrilar.jsonl").unlink()
    r2 = topla(env, "s1", URL + "vid00000001", URL + "vid00000004")
    assert r2.returncode == 0, r2.stderr[-800:]
    assert [c for c in cagrilar(sahte) if "-f" in c] == []   # video indirme yok
    assert [c[-1] for c in cagrilar(sahte) if "--write-subs" in c] == [URL + "vid00000004"]
    assert (sahte / "whisper.log").read_text().count("vid00000004") == 1
    assert "vid00000001" not in (sahte / "whisper.log").read_text()
    ff_log = (sahte / "ffmpeg.log").read_text()
    assert "select=" not in ff_log and "scene" not in ff_log       # kare sayfası ve sahne taraması tekrarlanmadı
    assert (sahte / "analiz.log").read_text() == analiz_log
    assert "[topla] kare analizi: vid00000004 (var, atlandı)" in r2.stderr


def test_topla_yarim_kare_sayfasi_yeniden_yapilir(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env = sayacli_ffmpeg(sahte, env)
    assert topla(env, "s2", URL + "vid00000001", "--whisper-yok").returncode == 0
    j = tmp / "isler" / "s2"
    (j / "kare" / "vid00000001_sahne.txt").unlink()                # sahne yok: ikisi de baştan
    (sahte / "ffmpeg.log").unlink()
    assert topla(env, "s2", URL + "vid00000001", "--whisper-yok").returncode == 0
    ff_log = (sahte / "ffmpeg.log").read_text()
    assert "select=" in ff_log and "scene" in ff_log
    assert (j / "kare" / "vid00000001_sahne.txt").exists()


def test_topla_kare_sayfasi_hatasinda_sahne_yazilmaz(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    env = sayacli_ffmpeg(sahte, env)
    # kare_sayfasi.py, shebang üzerinden PATH'teki uv ile çağrılır.
    (sahte / "uv").write_text('''#!/usr/bin/env python3
import os
import sys
from pathlib import Path

if sys.argv[1:3] != ["run", "--script"] or Path(sys.argv[3]).name != "kare_sayfasi.py":
    sys.exit("beklenmeyen uv çağrısı")
cikti = sys.argv[sys.argv.index("--cikti") + 1]
Path(cikti % 1).touch()
Path(cikti % 2).touch()
with (Path(os.environ["SAHTE_DIZIN"]) / "kare.log").open("a") as log:
    print("kare", file=log)
sys.exit("sahte kare hatası")
''')
    vid = "vid00000001"
    kare = tmp / "isler" / "kare-hatasi" / "kare"
    kare.mkdir(parents=True)
    korunacaklar = (kare / "vid00000004_01.jpg", kare / f"{vid}_001.jpg")
    for yol in korunacaklar:
        yol.touch()

    for deneme in (1, 2):
        r = topla(env, "kare-hatasi", URL + vid, "--whisper-yok")
        assert r.returncode == 0, r.stderr[-800:]
        assert len((sahte / "kare.log").read_text().splitlines()) == deneme
        assert not (kare / f"{vid}_sahne.txt").exists()
        assert not (kare / f"{vid}_01.jpg").exists()
        assert not (kare / f"{vid}_02.jpg").exists()
        assert all(yol.exists() for yol in korunacaklar)
        assert f"UYARI: kare sayfası üretilemedi ({vid}): sahte kare hatası" in r.stderr
        assert f"[topla] sahne taraması: {vid} (kare sayfası başarısız, atlandı)" in r.stderr
        assert "gt(scene,0.3)" not in (sahte / "ffmpeg.log").read_text()


def test_topla_ilerleme_satirlari_stderr_stdout_temiz(topla_sonucu):
    _, sahte, _, r = topla_sonucu
    for parca in ("[topla] meta:", "[topla] indirme:", "[topla] kare sayfası:", "[topla] sahne taraması:"):
        assert parca in r.stderr, parca
    assert "[download]  50.0%" in r.stderr                        # yt-dlp ilerlemesi stderr'e geçti
    assert "[download]" not in r.stdout and r.stdout.lstrip().startswith("{")   # stdout yalnız JSON
    assert any("--newline" in c for c in cagrilar(sahte) if "-f" in c)


def test_topla_dokum_ilerleme_satiri(tmp_path, ornek_video):
    tmp, sahte, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "s3", URL + "vid00000001")
    assert "[topla] döküm:" in r.stderr


def test_transkript_segment_satiri_ve_kalp_atisi(tmp_path, ornek_video):
    r = _transkript(tmp_path, ornek_video, tmp_path / "d", env_ek={"SAHTE_UYKU": "1.3", "GTA6_KALP_ATIMI": "0.3"})
    assert r.returncode == 0, r.stderr[-800:]
    satirlar = [x for x in r.stderr.splitlines() if x.startswith("[transkript]")]
    assert any("segment" in x or "sn" in x and "/" in x for x in satirlar)        # segment başına ilerleme
    assert sum("çalışıyor" in x for x in satirlar) >= 2                           # sessiz aralıkta kalp atışı
    assert json.loads(r.stdout)["kelime"] == 2                                    # stdout yalnız özet JSON
