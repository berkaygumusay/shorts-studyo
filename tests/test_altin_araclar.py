"""Altın (karakterizasyon) testleri: bin/sesi_sik.py, bin/kare_sayfasi.py ve bin/topla.py'nin BUGÜNKÜ çıktı yapısı.

Ağ yok: topla için PATH'e sahte yt-dlp (ve whisper çağrısını yakalayan sahte uv) konur. Beklenenler kodun bugün
ürettiği değerlerdir; piksel/bayt karşılaştırması yok. Kaynak bağının mutlak/göreli oluşu BİLEREK kilitlenmez
(bilinen hata, düzeltilecek): yalnız doğru dosyaya çözüldüğü doğrulanır.
"""
import json
import os
import re
import shutil
import stat
import subprocess
import sys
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
        print("ERROR: unavailable", file=sys.stderr)
        sys.exit(1)
    print(json.dumps(m))
    sys.exit(0)
if url in json.load(open(os.path.join(d, "indirilemez.json"))):
    sys.exit(1)
sablon = a[a.index("-o") + 1]
hedef = sablon.replace("%(id)s", m["id"]).replace("%(ext)s", "mp4")
shutil.copy(os.path.join(d, "ornek.mp4"), hedef)
json.dump(m, open(hedef[:-4] + ".info.json", "w"))
'''

SAHTE_UV = '''#!/bin/sh
# whisper çağrısını (faster-whisper) kaydedip atlar; ötesini gerçek uv'ye geçirir
case "$*" in
  *faster-whisper*) printf '%s\\n' "$*" >> "$SAHTE_DIZIN/whisper.log"; exit 0 ;;
esac
exec "$GERCEK_UV" "$@"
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
           "GERCEK_UV": shutil.which("uv"), "MOTOR_ISLER": str(tmp / "isler"), "UV_OFFLINE": "1"}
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
        assert bag.resolve() == (j / "kaynak" / "ham" / f"{vid}.mp4").resolve()   # mutlak/göreli oluşu kilitlenmez
        assert bag.stat().st_size > 0
    assert list((j / "dokum").iterdir()) == []      # --whisper-yok
    assert sorted(p.name for p in (j / "kare").iterdir()) == sorted(
        f"vid0000000{n}{s}" for n in (1, 3, 4) for s in ("_01.jpg", "_sahne.txt"))
    for n in (1, 3, 4):
        assert Image.open(j / "kare" / f"vid0000000{n}_01.jpg").size[0] == 6 * 384
        assert re.fullmatch(r"(\d+(\.\d+)?\n)*\n?", (j / "kare" / f"vid0000000{n}_sahne.txt").read_text())


def test_topla_ayni_kanal_elenir_ve_azami_sinir(topla_sonucu):
    _, sahte, _, r = topla_sonucu
    meta_cagrilari = [c[-1] for c in cagrilar(sahte) if "-j" in c]
    # bozuk, indirilemez1, v1, v2 (elenir), v3, v3b (kanal adı aynı, elenir), v4 -> 3. kaynakta döngü biter: v5'e sorulmaz
    assert meta_cagrilari == URLLER[:7]
    indirmeler = [c[-1] for c in cagrilar(sahte) if "-j" not in c]
    assert indirmeler == [URL + x for x in ("indirilemez1", "vid00000001", "vid00000003", "vid00000004")]
    assert f"meta veri alınamadı: {URLLER[0]}" in r.stderr
    assert f"indirilemedi: {URL}indirilemez1" in r.stderr
    assert "UYARI: 2'den az" not in r.stderr


def test_topla_yt_dlp_arguman_yapisi(topla_sonucu):
    _, sahte, _, _ = topla_sonucu
    c = cagrilar(sahte)
    assert c[0] == ["-j", "--skip-download", "--no-warnings", URLLER[0]]
    indirme = next(x for x in c if "-j" not in x and x[-1].endswith("vid00000001"))
    assert indirme[:5] == ["-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]", "--merge-output-format", "mp4", "--write-info-json"]
    assert indirme[5] == "-o" and indirme[6].endswith("/is1/kaynak/ham/%(id)s.%(ext)s") and indirme[7] == URL + "vid00000001"
    assert len(indirme) == 8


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
    assert satirlar == [
        f"run --with faster-whisper --with numpy python {DEPO / 'bin' / 'transkript.py'} "
        f"{j / 'kaynak' / 'ham' / (v + '.mp4')} --out {j / 'dokum'} --dil en"
        for v in ("vid00000001", "vid00000004")]
    # --whisper-yok: hiç çağrı yok
    tmp2 = tmp_path / "ikinci"
    tmp2.mkdir()
    tmp2, sahte2, env2 = topla_kur(tmp2, ornek_video)
    topla(env2, "is4", URL + "vid00000001", "--whisper-yok")
    assert not (sahte2 / "whisper.log").exists()


def test_topla_tum_kaynaklar_basarisizsa_bos_kaynaklar_json(tmp_path, ornek_video):
    tmp, _, env = topla_kur(tmp_path, ornek_video)
    r = topla(env, "is5", URL + "yok00000000", "--whisper-yok")
    assert r.returncode == 0
    assert (tmp / "isler" / "is5" / "kaynaklar.json").read_text() == "{}"
    assert "UYARI: 2'den az bağımsız kaynak indirildi" in r.stderr
