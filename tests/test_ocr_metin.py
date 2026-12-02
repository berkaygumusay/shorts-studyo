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
    monkeypatch.setattr(denetim, "video_suresi", lambda _: 8, raising=False)
    return [str(video), str(lines), "--izinli", str(izinli), "--kanal", str(kanal)], cagrilar


def okuma(monkeypatch, *degisiklikler):
    satirlar = {
        1: [(0.91, "ÖYKU\u0308 — BAŞLAR!", ICERIDE)],
        2: [(0.9, "GUNUN PROGRAXI", (0.2, 0.81, 0.5, 0.04))],
        4: [(0.88, "kısım", (0.2, 0.27, 0.5, 0.05)), (0.5, "STRASSE ikinci", ICERIDE)],
        6: [(0.88, "burada başlıyor", ICERIDE)],
        14: [(0.9, "Gece Sinyali ©", ICERIDE)],
        16: [(0.92, "kapak başlığı", ICERIDE), (0.49, "ISTANBUL", ICERIDE), (0.29, "bilinmeyen", DISARIDA)],
    }
    satirlar.update(degisiklikler)
    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler, **_: [
        (resimler[i], guven, metin, kutu) for i, satir in satirlar.items() for guven, metin, kutu in satir
    ])


@pytest.mark.parametrize("bir,iki", [
    ("İstanbul,  IŞIK!", "istanbul isik"),
    ("ÖYKU\u0308 · Çeşme", "oyku cesme"),
    ("Straße  Güzel", "strasse guzel"),
    ("Don’t — stop!", "dont stop"),
])
def test_normalizasyon(bir, iki):
    assert denetim.sozcukler(bir) == denetim.sozcukler(iki)


def test_tum_video_ve_kapak_orneklenir(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    okuma(monkeypatch)
    assert denetim.main(argv) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor == {"gecti": True, "nedenler": [], "kare_sayisi": 17,
                     "dusuk_guven_sayisi": 1, "sure_sn": pytest.approx(0, abs=2)}
    assert cagrilar == [("final.mp4", i / 2) for i in range(16)] + [("cover.jpg", 0)]


def test_kisa_cumle_orneksiz_kalmaz(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    yol = Path(argv[1])
    zamanlama = json.loads(yol.read_text())
    zamanlama["lines"][0].update(t0=0.1, t1=0.3)
    yol.write_text(json.dumps(zamanlama))
    okuma(monkeypatch, (0, [(0.9, "Günün Programı", ICERIDE)]), (1, [(0.9, "Öykü başlar", ICERIDE)]),
          (4, []), (5, [(0.9, "Straße ikinci kısım burada başlıyor", ICERIDE)]),
          (6, []), (14, []), (15, [(0.9, "Gece Sinyali", ICERIDE)]), (16, []))
    assert denetim.main(argv) == 0
    assert ("final.mp4", 0.2) in cagrilar
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 18


@pytest.mark.parametrize("guven", [0.3, 0.4, 0.5, 0.9])
def test_cumle_araligi_disinda_onaysiz_ve_alan_disi_yazi(girdiler, monkeypatch, capsys, guven):
    okuma(monkeypatch, (9, [(guven, "İkinci: REKLAM! reklam", DISARIDA)]))
    assert denetim.main(girdiler[0]) == 1
    onaysiz, alan = json.loads(capsys.readouterr().out)["nedenler"]
    assert onaysiz["tur"] == "onaysiz"
    assert onaysiz["t"] == 4.5
    assert onaysiz["metin"] == "İkinci: REKLAM! reklam"
    assert ("belirsiz" in onaysiz["ayrinti"].lower()) == (guven < 0.5)
    assert alan["tur"] == "alan_disi"


@pytest.mark.parametrize("beklenen,okunan", [
    ("the vault was opened", "the vault was not opened"),
    ("the vault was opened", "the vault opened was"),
    ("the vault was opened", "the opened"),
    ("the vault was opened", "the vault was opened opened"),
    ("billion", "million"),
    ("million", "zillion"),
    ("nothing", "northing"),
    ("12345", "12346"),
    ("is", "15"),
    ("O15", "O1S"),
    ("L10N", "LTON"),
    ("kısım", "ksım"),
    ("the İstanbul vault", "Istanbl the vault"),
    ("vault", "vaults"),
    ("işaret 12345", "12346"),
    ("işaret", "5saret"),
])
def test_izinli_ifadeye_bitisik_hizalanmayan_satir_reddedilir(beklenen, okunan):
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen], [(0, 0, 1, 1)], [], "", [])
    assert [neden["metin"] for neden in nedenler if neden["tur"] == "onaysiz"] == [okunan]


@pytest.mark.parametrize("beklenen,okunan", [
    ("The İstanbul television towers", "Istanbl televison"),
    ("ürün A01L", "aO1l"),
    ("ürün A01L", "a0ll"),
    ("işaret 12345", "12345"),
])
def test_izinli_ifadenin_bitisik_parcasi_kabul_edilir(beklenen, okunan):
    assert denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 0}, [beklenen], [(0, 0, 1, 1)], [], "", []) == []


@pytest.mark.parametrize("satirlar", [
    [(4, [(0.9, "Straße ikinci kısım burada", ICERIDE)]), (6, [])],
    [(4, [(0.9, "burada başlıyor", ICERIDE), (0.9, "Straße ikinci kısım", (0.2, 0.27, 0.5, 0.05))]), (6, [])],
    [(4, [(0.9, "burada başlıyor", ICERIDE)]), (6, [(0.9, "Straße ikinci kısım", ICERIDE)])],
])
def test_cumlenin_tum_sozcukleri_kendi_araliginda_sirasiyla_okunmali(girdiler, monkeypatch, capsys, satirlar):
    okuma(monkeypatch, *satirlar, (9, [(0.9, "Straße ikinci kısım burada başlıyor", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "eksik_cumle"
    assert neden["t"] == 2
    assert neden["metin"] == "Straße, ikinci kısım burada başlıyor"


def test_video_zamanlamadan_uzunsa_son_kare_de_denetlenir(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "video_suresi", lambda _: 8.5, raising=False)
    okuma(monkeypatch, (16, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz"
    assert neden["t"] == 8


def test_gecersiz_kutu_satir_bazinda_reddedilir(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (9, [(0.9, "İstanbul", None)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "alan_disi"
    assert neden["ayrinti"] == "OCR kutusu geçersiz"


def test_guvenli_alan_profildeki_tam_kutuyu_denetler(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, (16, [(0.5, "İstanbul", DISARIDA), (0.9, "kapak başlığı", (0.1, 0.15, 0.8, 0.6))]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "alan_disi"
    assert neden["metin"] == "İstanbul"
    assert neden["t"] == 0


@pytest.mark.parametrize("kunye", ["Gece Sinyali", "Kayıt Odası", "@aydefteri"])
def test_kunye_kanal_json_alternatifleri(girdiler, monkeypatch, kunye):
    okuma(monkeypatch, (14, [(0.9, kunye, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0


@pytest.mark.parametrize("sira,beklenen", [(2, "Günün Programı"), (14, "Gece Sinyali")])
def test_kunye_ve_program_kendi_araliginda_aranir(girdiler, monkeypatch, capsys, sira, beklenen):
    okuma(monkeypatch, (sira, []), (9, [(0.9, beklenen, ICERIDE)]))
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
    okuma(monkeypatch, (13, [(0.9, "GS", ICERIDE)]))
    assert denetim.main(argv) == 0
    capsys.readouterr()
    okuma(monkeypatch, (0, [(0.9, "GS", ICERIDE)]), (14, [(0.9, "GS", ICERIDE)]))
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
    yol, guven, metin, kutu = ocr.kareleri_oku([kare], kutulu=True)[0]
    assert (yol, guven, metin) == (kare, 0.6, "Bir\tik i")
    assert kutu == pytest.approx((0.1, 0.2, 0.3, 0.4))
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

def test_kutular_toleransla_kirpilir_gecersiz_satir_digerlerini_dusurmez(monkeypatch, tmp_path):
    import ocr

    kare = tmp_path / "kare.jpg"
    sonuc = subprocess.CompletedProcess([], 0, (
        f"{kare}\t0.6\t-0.02\t0.98\t1.04\t0.04\tKenar\n"
        f"{kare}\t0.7\t-0.021\t0.2\t0.3\t0.4\tGeçersiz\n"
        f"{kare}\t0.8\t0.1\t0.2\t0.3\t0.4\tİçeride\n"
    ).encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)
    kenar, gecersiz, iceride = ocr.kareleri_oku([kare], kutulu=True)
    assert kenar[3] == pytest.approx((0, 0.98, 1, 0.02))
    assert gecersiz == (kare, 0.7, "Geçersiz", None)
    assert iceride[3] == pytest.approx((0.1, 0.2, 0.3, 0.4))
