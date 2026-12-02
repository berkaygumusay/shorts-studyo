import json
import shutil
import subprocess
from pathlib import Path

import pytest

import ocr_metin_denetle as denetim


ICERIDE = (0.2, 0.2, 0.5, 0.05)
DISARIDA = (0.2, 0.74, 0.5, 0.04)


@pytest.fixture
def girdiler(tmp_path, monkeypatch):
    video = tmp_path / "final.mp4"
    (tmp_path / "cover.jpg").touch()
    lines = tmp_path / "lines.json"
    lines.write_text(json.dumps({
        "dur": 8, "fade": {"t0": 4, "t1": 6},
        "lines": [
            {"text": "Öykü başlar.", "t0": 0.2, "t1": 2},
            {"text": "Straße, ikinci kısım burada başlıyor", "t0": 2, "t1": 4},
        ],
    }))
    kanal = tmp_path / "kanal.json"
    kanal.write_text(json.dumps({
        "kapanis_kunyesi": "Gece Sinyali", "ad": "Kayıt Odası", "kullanici_adi": "@aydefteri",
        "program_adi": "Günün Programı", "profil": {
            "kare": {"w": 1000, "h": 2000}, "metin": {"x0": 100, "x1": 900, "y0": 300, "y1": 1500},
            "rozet": {"x0": 100, "x1": 900, "y0": 1600, "y1": 1800},
        },
    }))
    izinli = tmp_path / "izinli.json"
    izinli.write_text(json.dumps(["KAPAK BAŞLIĞI", "İstanbul"]))
    cagrilar = []

    def kare(kaynak, zaman, hedef):
        cagrilar.append((kaynak.name, zaman))
        hedef.touch()

    monkeypatch.setattr(denetim, "kare_cikar", kare)
    return [str(video), str(lines), "--izinli", str(izinli), "--kanal", str(kanal)], cagrilar


def okuma(monkeypatch, *degisiklikler):
    satirlar = {
        1: [(0.91, "ÖYKU\u0308 — BAŞLAR!", ICERIDE)],
        2: [(0.5, "STRASSE ikinci", ICERIDE), (0.88, "kısım burada", (0.2, 0.27, 0.5, 0.05))],
        4: [(0.9, "GUNUN PROGRARnI", (0.2, 0.81, 0.5, 0.04))],
        7: [(0.9, "Gece Sinyali ©", ICERIDE)],
        8: [(0.92, "kapak başlığı ISTANBUL", ICERIDE), (0.49, "bilinmeyen", DISARIDA)],
    }
    satirlar.update(degisiklikler)
    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler, **_: [
        (resimler[i], guven, metin, kutu) for i, satir in satirlar.items() for guven, metin, kutu in satir
    ])


@pytest.mark.parametrize("bir,iki", [
    ("İstanbul,  IŞIK!", "istanbul isik"),
    ("ÖYKU\u0308 · Çeşme", "oyku cesme"),
    ("Straße  Güzel", "strasse guzel"),
    ("O1L 5A8AH rnüzik", "0II SABAH müzik"),
    ("Don’t — stop!", "dont stop"),
])
def test_normalizasyon(bir, iki):
    assert [denetim.karisimlari_duzelt(s) for s in denetim.sozcukler(bir)] == [
        denetim.karisimlari_duzelt(s) for s in denetim.sozcukler(iki)
    ]


def test_izinli_sozcukler_ve_ornek_zamanlari(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    okuma(monkeypatch)
    assert denetim.main(argv) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor == {"gecti": True, "nedenler": [], "kare_sayisi": 9, "sure_sn": pytest.approx(0, abs=2)}
    assert [ad for ad, _ in cagrilar] == ["final.mp4"] * 8 + ["cover.jpg"]
    assert [t for _, t in cagrilar] == pytest.approx([0.83, 1.37, 2.7, 3.3, 0.7, 1.3, 6.7, 7.3, 0])


def test_onaysiz_sozcuk_raporu(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (3, [(0.5, "İkinci: REKLAM! reklam", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    assert json.loads(capsys.readouterr().out)["nedenler"] == [
        {"tur": "onaysiz", "t": 3.3, "metin": "İkinci: REKLAM! reklam", "ayrinti": "İzinli olmayan sözcük: REKLAM"},
    ]


def test_sozcuk_eslesmesi_en_fazla_bir_duzenleme(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (0, [(0.9, "İSTANBL STRAXSE KSIM STRAXXE XY", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz"
    assert "STRAXXE" in neden["ayrinti"] and "XY" in neden["ayrinti"]
    assert not any(soz in neden["ayrinti"] for soz in ("İSTANBL", "STRAXSE", "KSIM"))


def test_cumle_kendi_araliginda_tek_karede_okunmali(girdiler, monkeypatch, capsys):
    okuma(monkeypatch,
          (2, [(0.9, "Straße ikinci kısım", ICERIDE)]), (3, [(0.9, "burada başlıyor", ICERIDE)]),
          (6, [(0.9, "Straße ikinci kısım burada başlıyor", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "eksik_cumle"
    assert neden["t"] == pytest.approx(2.7)
    assert neden["metin"] == "Straße, ikinci kısım burada başlıyor"
    assert "2. cümle" in neden["ayrinti"]


def test_guvenli_alan_profildeki_tam_kutuyu_denetler(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (8, [(0.5, "İstanbul", DISARIDA), (0.9, "kapak başlığı", (0.1, 0.15, 0.8, 0.6))]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "alan_disi"
    assert neden["metin"] == "İstanbul"
    assert neden["t"] == 0


@pytest.mark.parametrize("kunye", ["Gece Sinyali", "Kayıt Odası", "@aydefteri"])
def test_kunye_kanal_json_alternatifleri(girdiler, monkeypatch, kunye):
    okuma(monkeypatch, (7, [(0.9, kunye, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0


@pytest.mark.parametrize("sira,beklenen", [(4, "Günün Programı"), (7, "Gece Sinyali")])
def test_kunye_ve_program_kendi_araliginda_aranir(girdiler, monkeypatch, capsys, sira, beklenen):
    okuma(monkeypatch, (sira, []), (0, [(0.9, beklenen, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "kunye_yok"
    assert neden["metin"] == beklenen


def test_kunye_bas_harfleri_yalniz_kapanista_izinli_ve_tam_kunye_gerekli(girdiler, monkeypatch, capsys):
    argv, _ = girdiler
    yol = Path(argv[-1])
    kanal = json.loads(yol.read_text())
    kanal["marka_paleti"] = {"zemin": "#000000"}
    yol.write_text(json.dumps(kanal))
    okuma(monkeypatch, (6, [(0.9, "GS", ICERIDE)]))
    assert denetim.main(argv) == 0
    capsys.readouterr()
    okuma(monkeypatch, (0, [(0.9, "GS", ICERIDE)]), (7, [(0.9, "GS", ICERIDE)]))
    assert denetim.main(argv) == 1
    assert [neden["tur"] for neden in json.loads(capsys.readouterr().out)["nedenler"]] == ["onaysiz", "kunye_yok"]


@pytest.mark.parametrize("okuma_sonucu", [None, subprocess.TimeoutExpired("ocr", 120)])
def test_ocr_yapilamazsa_cikis_2(girdiler, monkeypatch, capsys, okuma_sonucu):
    def oku(_, **__):
        if isinstance(okuma_sonucu, Exception):
            raise okuma_sonucu
        return okuma_sonucu

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(girdiler[0]) == 2
    cikti = capsys.readouterr()
    assert "OCR yapılamadı" in cikti.err
    assert json.loads(cikti.out)["gecti"] is False


def test_bozuk_zamanlama_cikis_2(girdiler):
    argv, cagrilar = girdiler
    Path(argv[1]).write_text('{"dur": 7, "lines": [{"t0": 4, "t1": 2, "text": "örnek"}]}')
    assert denetim.main(argv) == 2
    assert cagrilar == []


def test_vision_kutu_ciktisi_ve_mevcut_kutudan_bagimsiz_cagri(monkeypatch, tmp_path):
    import ocr

    kare = tmp_path / "kare.jpg"
    sonuc = subprocess.CompletedProcess([], 0, f"{kare}\t0.6\t0.1\t0.2\t0.3\t0.4\tBir\tik i\n".encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)
    assert ocr.kareleri_oku([kare], kutulu=True) == [(kare, 0.6, "Bir\tik i", (0.1, 0.2, 0.3, 0.4))]
    assert ocr.kareleri_oku([kare]) == [(kare, 0.6, "Bir\tik i")]


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg kurulu değil")
def test_kapak_jpeg_ilk_ve_tek_kareyi_verir(tmp_path):
    from PIL import Image

    kapak = tmp_path / "cover.jpg"
    hedef = tmp_path / "ornek.jpg"
    Image.new("RGB", (1080, 1920), "white").save(kapak)
    denetim.kare_cikar(kapak, 0, hedef)
    with Image.open(hedef) as resim:
        assert resim.height == 1080
