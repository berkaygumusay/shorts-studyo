"""Kontrol ve render oyun adını kullanır (ayar.oyun). Sentetik, ağsız, ~6 sn'lik gerçek render."""
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

pytestmark = pytest.mark.usefixtures("bos_ocr")

KOK = Path(__file__).resolve().parent.parent
KUR = KOK / "montaj" / "kur.py"
KONTROL = KOK / "bin" / "kontrol.py"
SURE = 6.0
RDR = {"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2", "takma_adlar": ["RDR 2"], "yayinci": "Rockstar Games"}
UZUN = {"ad": "Cyberpunk 2077", "kisa_ad": "CYBERPUNK 2077"}   # 84 px'te taşar, küçülünce sığar


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *args], check=True)


def is_kur(d, oyun, konu="vampire", sade=False, metin="There's a vampire in Red Dead Redemption 2, at night. More."):
    """d içinde minimal bir iş dizini kurar. sade=True: düz renkli kaynak (piksel testi için)."""
    for dizin in ("kaynak", "ses", "zaman"):
        (d / dizin).mkdir(exist_ok=True)
    for ad, tohum in (("A", 1), ("B", 2)):
        kaynak = ("color=c=0x102030:s=1280x720:r=30:d=10" if sade
                  else f"testsrc2=s=1280x720:r=30:d=10:alpha=0,hue=h={tohum * 90}")
        ff("-f", "lavfi", "-i", kaynak, "-pix_fmt", "yuv420p", str(d / "kaynak" / f"{ad}.mp4"))
    ff("-f", "lavfi", "-i", f"sine=f=300:r=48000:d={SURE}", "-ac", "1", str(d / "ses" / "anlatim.wav"))
    ff("-f", "lavfi", "-i", f"sine=f=180:r=48000:d={SURE + 1}", "-ac", "2", str(d / "ses" / "muzik.wav"))
    kelimeler = [{"word": w, "start": 0.3 * i, "end": 0.3 * i + 0.25} for i, w in enumerate("one two three four five six seven".split() * 2)]
    (d / "zaman" / "anlatim.json").write_text(json.dumps({"words": kelimeler}))
    (d / "metin.txt").write_text(metin)
    kaynaklar = {k: {"dosya": f"kaynak/{k}.mp4", "kanal": f"Kanal {k}", "etiket": f"@kanal{k}",
                     "url": f"https://example.invalid/{k}", "baslik": f"baslik {k}"} for k in "AB"}
    cekimler = [{"bas": i * 1.5, "son": (i + 1) * 1.5, "kaynak": "AB"[i % 2], "kt": 1.0 + i,
                 "kadraj": [{"u": 0, "x": 0.5, "y": 0.5, "z": 1.0}]} for i in range(4)]
    ayar = {"cikti": "cikti/x.mp4", "sure": SURE, "konu": konu, "kelimeler": "zaman/anlatim.json",
            "anlatim": "ses/anlatim.wav", "altyazi": {"birlestir": []}, "kunye": {"y": 392},
            "muzik": {"dosya": "ses/muzik.wav", "ofset": 0.0, "db": -16, "konusmada_kis_db": -6},
            "kaynak_ses_db": None}
    if oyun is not None:
        ayar["oyun"] = oyun
    (d / "cekimler.json").write_text(json.dumps({"ayar": ayar, "kaynaklar": kaynaklar, "cekimler": cekimler}))
    (d / "cikti").mkdir(exist_ok=True)


def calis(*cmd, cwd=None):
    return subprocess.run([str(c) for c in cmd], cwd=cwd, capture_output=True, text=True)


def satirlar(d):
    return (d / "KONTROL.md").read_text().splitlines()


def _bigfoot_kopyasi(hedef):
    """isler/bigfoot'tan `kontrol`ün okuduklarını hedef/bigfoot'a kopyalar (kaynak/ ve ara dosyalar yok).

    Çıktı videosu (~40 MB) de gerçekten kopyalanır: sert bağ gerçek dosyanın nlink/ctime'ını değiştirirdi (arayüz
    bütünlük kapısı bunu başka işin dosyasına dokunma sayar).
    """
    gercek = KOK / "kanallar/easter-egg-lab/isler/bigfoot"
    kopya = hedef / "bigfoot"
    kopya.mkdir()
    for ad in ("cekimler.json", "is.json", "metin.txt"):
        if (gercek / ad).exists():
            shutil.copy2(gercek / ad, kopya / ad)
    for ad in ("dokum", "zaman"):
        if (gercek / ad).exists():
            shutil.copytree(gercek / ad, kopya / ad)
    (kopya / "cikti").mkdir()
    for video in (gercek / "cikti").glob("*.mp4"):
        shutil.copy2(video, kopya / "cikti" / video.name)
    return kopya


def test_gta_madde_metinleri_degismedi(tmp_path):
    gercek = KOK / "kanallar/easter-egg-lab/isler/bigfoot"
    if not (gercek / "cekimler.json").exists():
        pytest.skip("isler/bigfoot yok")
    rapor = gercek / "KONTROL.md"
    once = rapor.stat().st_mtime_ns if rapor.exists() else None
    kopya = _bigfoot_kopyasi(tmp_path)
    r = subprocess.run([str(KOK / "motor.sh"), "kontrol", "bigfoot"], capture_output=True, text=True,
                       env={**os.environ, "MOTOR_ISLER": str(tmp_path)})
    assert r.returncode == 0, r.stderr
    md = (kopya / "KONTROL.md").read_text()
    for parca in ("| Kanca kuralı: ilk cümlede 'GTA 6' (B kalıbı) | EVET |",
                  "| Üst başlık bandı '<KONU> IN GTA 6?' | EVET |"):
        assert parca in md
    assert (rapor.stat().st_mtime_ns if rapor.exists() else None) == once   # gerçek iş dizinine dokunulmadı


def test_gta_resmi_tam_ad_kanca_kurali(tmp_path):
    is_kur(tmp_path, None, konu="UFO", metin="There's a UFO in Grand Theft Auto VI, look.")
    render = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert render.returncode == 0, render.stderr[-2000:]

    gecer = calis(KONTROL, tmp_path)
    madde = "| Kanca kuralı: ilk cümlede 'GTA 6' (B kalıbı) |"
    assert any(x.startswith(f"{madde} EVET |") for x in satirlar(tmp_path))
    assert gecer.returncode == 0, gecer.stderr[-1500:]

    (tmp_path / "metin.txt").write_text("There's a UFO in Grand Theft Auto 6, look.")
    duser = calis(KONTROL, tmp_path)
    assert any(x.startswith(f"{madde} HAYIR |") for x in satirlar(tmp_path))
    assert duser.returncode == 1, duser.stderr[-1500:]


@pytest.fixture(scope="module")
def rdr_is(tmp_path_factory):
    d = tmp_path_factory.mktemp("rdr")
    is_kur(d, RDR)
    r = calis(KUR, "cekimler.json", cwd=d)
    assert r.returncode == 0, r.stderr[-2000:]
    return d


def test_kur_eksik_cikti_dizinini_kendisi_acar(tmp_path):
    """Taze işte (arayüz sunucusu hazırlamaz) cikti/ yoktur; kur.py onu açıp render'ı yazmalıdır."""
    is_kur(tmp_path, RDR)
    shutil.rmtree(tmp_path / "cikti")
    assert not (tmp_path / "cikti").exists()
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-2000:]
    video = tmp_path / "cikti" / "x.mp4"
    assert video.exists() and video.stat().st_size > 0


def test_baska_oyun_gecer_ve_duser(rdr_is):
    d = rdr_is
    gecen = calis(KONTROL, d)
    print(gecen.stdout[-3000:], gecen.stderr[-1500:])
    assert any(x.startswith("| Kanca kuralı: ilk cümlede 'Red Dead Redemption 2' (B kalıbı) | EVET |") for x in satirlar(d))
    assert any(x.startswith("| Üst başlık bandı '<KONU> IN RDR2?' | EVET |") for x in satirlar(d))
    assert any(x.startswith("| Kanca kalıbı 'There's a/an ...' (düşürmez) | EVET |") for x in satirlar(d))
    assert gecen.returncode == 0, gecen.stderr[-1500:]

    (d / "metin.txt").write_text("There's a vampire in GTA 6, at night. More.")
    dusen = calis(KONTROL, d)
    assert any(x.startswith("| Kanca kuralı: ilk cümlede 'Red Dead Redemption 2' (B kalıbı) | HAYIR |") for x in satirlar(d))
    assert dusen.returncode == 1


def test_rapor_hucreleri_tek_satir_ve_borusuz(rdr_is):
    """İlk cümlede satır sonu ve `|` olsa da tablo bozulmaz; ölçüm ve çıkış kodu aynı kalır."""
    d = rdr_is
    (d / "metin.txt").write_text("There's a vampire in\nRed Dead Redemption 2 | at night.\nMore.")
    r = calis(KONTROL, d)
    assert r.returncode == 0, r.stderr[-1500:]
    sat = satirlar(d)
    govde = sat[sat.index("|---|---|---|") + 1:sat.index("## SENTEZ §6 yayın öncesi listesi") - 1]
    assert govde and all(x.startswith("| ") and x.endswith(" |") and x.count(" | ") == 2 for x in govde), govde
    kanca = next(x for x in govde if x.startswith("| Kanca kuralı"))
    assert "| EVET |" in kanca and "¦" in kanca and 'ilk cümle: "There\'s a vampire in Red Dead Redemption 2 ¦ at night."' in kanca


def _sonuc_sutunu(d):
    sat = satirlar(d)
    govde = sat[sat.index("|---|---|---|") + 1:sat.index("## SENTEZ §6 yayın öncesi listesi") - 1]
    return [tuple(x[2:-2].split(" | ", 2))[:2] for x in govde]


def _dusen(r):
    return [x for x in r.stderr.splitlines() if x.startswith("DÜŞEN MADDE")]


@pytest.mark.parametrize("duz,bozuk,kod", [
    # geçen: ilk cümlede oyun adı var
    ("There's a vampire in Red Dead Redemption 2, at night. More.",
     "There's a vampire in\nRed Dead Redemption 2 | at night.\nMore.", 0),
    # düşen: ilk cümlede oyun adı yok (ikinci cümlede)
    ("There's a vampire at night. It is in Red Dead Redemption 2.",
     "There's a vampire\nat night | wow.\nIt is in Red Dead Redemption 2.", 1),
])
def test_hucre_temizligi_karari_degistirmez(rdr_is, duz, bozuk, kod):
    """Hücre temizliği yalnız yazımı etkiler: SONUÇ sütunu, DÜŞEN MADDE stderr'i ve çıkış kodu satır sonu/`|`lu metinle aynıdır."""
    d = rdr_is
    (d / "metin.txt").write_text(duz)
    a = calis(KONTROL, d)
    sonuc_a = _sonuc_sutunu(d)
    (d / "metin.txt").write_text(bozuk)
    b = calis(KONTROL, d)
    sonuc_b = _sonuc_sutunu(d)
    assert a.returncode == b.returncode == kod, (a.stderr[-800:], b.stderr[-800:])
    assert sonuc_a == sonuc_b                     # madde adı + SONUÇ sütunu birebir
    assert _dusen(a) == _dusen(b)                 # DÜŞEN MADDE satırı aynı
    assert (kod == 1) == bool(_dusen(a))


def test_gta_bandi_baska_oyunda_gecmez(rdr_is):
    """Başlık metni GTA 6 ise RDR2 işinde band maddesi düşer."""
    d = rdr_is
    tablo = json.loads((d / "cekimler.json").read_text())
    tablo["ayar"]["ust_baslik"] = {"metin": "VAMPIRE IN GTA 6?"}
    (d / "t2.json").write_text(json.dumps(tablo))
    (d / "metin.txt").write_text("There's a vampire in RDR2, at night. More.")
    r = calis(KONTROL, d, "--tablo", "t2.json")
    assert any(x.startswith("| Üst başlık bandı '<KONU> IN RDR2?' | HAYIR |") for x in satirlar(d))
    assert r.returncode == 1


def kare_oku(d, t="0.5"):
    r = calis(KUR, "cekimler.json", "--kare", t, cwd=d)
    assert r.returncode == 0, r.stderr[-2000:]
    return np.asarray(Image.open(d / "kontrol" / f"kare_{float(t):06.2f}.png").convert("RGB")).astype(int)


def yazi_pikseli(img):
    beyaz = (img >= 235).all(axis=2)
    sari = (abs(img[:, :, 0] - 255) < 12) & (abs(img[:, :, 1] - 212) < 12) & (img[:, :, 2] < 30)
    return beyaz | sari


def test_uzun_ad_bandi_tasmaz(tmp_path):
    is_kur(tmp_path, UZUN, konu="ghost", sade=True)
    bant = yazi_pikseli(kare_oku(tmp_path))[:400]
    assert bant[:, 300:780].any()                      # bant gerçekten çizildi (kenar kontrolü boş geçmesin)
    assert not bant[:, 0:21].any() and not bant[:, 1060:1080].any()


def test_cok_uzun_ad_acik_hata(tmp_path):
    is_kur(tmp_path, {"ad": "X", "kisa_ad": "THE LEGEND OF ZELDA: TEARS OF THE KINGDOM AND MORE WORDS AFTER IT"},
           konu="a very long topic", sade=True)
    r = calis(KUR, "cekimler.json", "--kare", "0.5", cwd=tmp_path)
    assert r.returncode != 0 and "sığmıyor" in (r.stderr + r.stdout)


def test_gta_isi_oyunsuz_eskisi_gibi_cizilir(tmp_path):
    """ayar.oyun yok: çok uzun bant bile (36 px'e küçülüp) hatasız çizilir, base davranışı."""
    is_kur(tmp_path, None, konu="a secret alien spaceship wreck", sade=True)
    kare_oku(tmp_path)   # çıkış 0 beklenir


def test_is_json_ayar_oyununu_yener(tmp_path):
    """is.json RDR2 diyor, cekimler.json > ayar.oyun GTA 6 diyor: kontrol ve render RDR2'ye göre karar verir."""
    is_kur(tmp_path, {"ad": "GTA 6"})
    (tmp_path / "is.json").write_text(json.dumps({"aday": "x", "oyun": RDR, "tur": None}))
    r = calis(KUR, "cekimler.json", cwd=tmp_path)
    assert r.returncode == 0, r.stderr[-2000:]
    gecen = calis(KONTROL, tmp_path)
    assert any(x.startswith("| Kanca kuralı: ilk cümlede 'Red Dead Redemption 2' (B kalıbı) | EVET |") for x in satirlar(tmp_path))
    assert any(x.startswith("| Üst başlık bandı '<KONU> IN RDR2?' | EVET |") for x in satirlar(tmp_path))
    assert gecen.returncode == 0, gecen.stderr[-1500:]
    (tmp_path / "metin.txt").write_text("There's a vampire in GTA 6, at night. More.")   # ayar.oyun'un kabul edeceği cümle
    dusen = calis(KONTROL, tmp_path)
    assert any(x.startswith("| Kanca kuralı: ilk cümlede 'Red Dead Redemption 2' (B kalıbı) | HAYIR |") for x in satirlar(tmp_path))
    assert dusen.returncode == 1
