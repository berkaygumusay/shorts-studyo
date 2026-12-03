import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

import ocr_metin_denetle as denetim


PROGRAM_SONU = (0.22, 0.34, 0.5, 0.05)


ICERIDE = (0.2, 0.2, 0.5, 0.05)
DISARIDA = (0.2, 0.74, 0.5, 0.04)
ROZET = (0.2, 0.81, 0.5, 0.04)


@pytest.mark.parametrize("okunan,t,gecti", [
    ("HOTEL CALIFORNIA", 2, True),
    ("ALIFORNI", 1.1, True),
    ("HOTEL CALIFOR", 3.1, True),
    ("FAIL", 1.1, False),
    ("FAIL", 2, False),
    ("NOT", 1.1, False),
    ("NOT", 2, False),
    ("HOTCAR", 1.1, False),
    ("HOTCAR", 2, False),
    ("HOTEL ALIFORNI", 1.1, False),
    ("ALIFORNI", 2, False),
    ("ALIFORNI", 3.5, False),
    ("REKLAM", 2, False),
    ("HOTEL CALIFORNIA REKLAM", 2, False),
])
def test_ocr9_beklenen_ekran_durumu(okunan, t, gecti):
    oge = denetim.BeklenenOge("HOTEL CALIFORNIA", (0, 0, 1, 1), (1, 1.4), (1.4, 3), (3, 3.4))
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: t}, [oge], {"metin": (0, 0, 1, 1)})
    assert (not nedenler) is gecti
    if okunan == "ALIFORNI" and t == 2:
        assert [n["tur"] for n in nedenler] == ["eksik_cumle"]
    elif not gecti:
        assert any(n["tur"] == "onaysiz" for n in nedenler)


@pytest.mark.parametrize("okunan", ["No. 003", "NO 02", "NO O02", "NO 2"])
def test_ocr9_geciste_yayin_numarasi_birebir(okunan):
    oge = denetim.BeklenenOge("PLAK ARKASI · No. 002", (0, 0, 1, 1), (1, 1.4), (1.4, 3), (3, 3.4))
    nedenler = denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: 1.2}, [oge], {"metin": (0, 0, 1, 1)})
    assert [n["tur"] for n in nedenler] == ["onaysiz"]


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
    izinli.write_text(json.dumps(["KAPAK BAŞLIĞI"]))
    cagrilar = []

    def kare(kaynak, zaman, hedef, boyut=1080):
        cagrilar.append((kaynak.name, zaman))
        hedef.touch()

    def video_kareleri(kaynak, secilen, dizin, boyut=1080):
        yollar = [dizin / f"{i}.jpg" for i in secilen]
        for i, yol in zip(secilen, yollar):
            kare(kaynak, i / 30, yol)
        return yollar

    monkeypatch.setattr(denetim, "kare_cikar", kare)
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (8, [i / 30 for i in range(240)]), raising=False)
    monkeypatch.setattr(denetim, "video_kareleri_cikar", video_kareleri, raising=False)
    monkeypatch.setattr("secrets.randbelow", lambda _: 0)
    return [str(video), str(lines), "--izinli", str(izinli), "--kanal", str(kanal)], cagrilar


def okuma(monkeypatch, girdiler, *degisiklikler):
    zamanlama = json.loads(Path(girdiler[0][1]).read_text())
    degisen = dict(degisiklikler)

    def karedeki_satirlar(kare):
        if kare in degisen:
            return degisen[kare]
        if kare == "kapak":
            return [(0.92, "kapak başlığı", ICERIDE), (0.29, "ab", DISARIDA)]
        t = kare / 30
        if t >= 6:
            return [(0.9, "Gece Sinyali ©", ICERIDE), (0.9, "GÜNÜN PROGRAMI", PROGRAM_SONU)]
        if t >= 4:
            return []
        return [(0.9, "GÜNÜN PROGRAMI", ROZET), *(
            (0.9, s["text"], ICERIDE) for s in zamanlama["lines"] if s["t0"] <= t < s["t1"]
        )]

    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler, **_: [
        (resim, guven, metin, kutu) for resim in resimler
        for guven, metin, kutu in karedeki_satirlar(int(resim.stem) if resim.stem.isdecimal() else resim.stem)
    ])


@pytest.mark.parametrize("bir,iki", [
    ("İstanbul,  IŞIK!", "istanbul isik"),
    ("ÖYKU\u0308 · Çeşme", "oyku cesme"),
    ("Straße  Güzel", "strasse guzel"),
    ("Don’t — stop!", "don't stop"),
])
def test_normalizasyon(bir, iki):
    assert denetim.sozcukler(bir) == denetim.sozcukler(iki)


def test_tum_video_ve_kapak_orneklenir(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor == {"gecti": True, "nedenler": [], "kare_sayisi": 82,
                     "dusuk_guven_sayisi": 1, "sure_sn": pytest.approx(0, abs=2)}
    assert cagrilar == [("final.mp4", i / 10) for i in range(80)] + [("final.mp4", 239 / 30), ("cover.jpg", 0)]


def test_rastgele_baslangic_ornek_karelerini_kaydirir(girdiler, monkeypatch):
    argv, cagrilar = girdiler
    monkeypatch.setattr("secrets.randbelow", lambda _: 40_000)
    okuma(monkeypatch, girdiler)
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    assert cagrilar[:4] == [("final.mp4", t) for t in (0, 2 / 30, 5 / 30, 8 / 30)]


def test_piksel_farki_planlanmamis_ara_kareleri_ocr_listesine_eklemez(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "piksel_farki_var", lambda *_: True, raising=False)
    okuma(monkeypatch, girdiler, (136, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["kare_sayisi"] == 82


def test_kisa_cumle_orneksiz_kalmaz(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    yol = Path(argv[1])
    zamanlama = json.loads(yol.read_text())
    zamanlama["lines"][0].update(t0=0.14, t1=0.19)
    yol.write_text(json.dumps(zamanlama))
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 0
    assert ("final.mp4", 5 / 30) in cagrilar
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 83


def kare_denetle(beklenen, okunan, *, t=0.8, dil="en"):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge(beklenen, alan, (0, 0.8), (0.8, 2), (2, 2))
    return denetim.denetle([(0, 0.9, okunan, ICERIDE)], {0: t}, [oge], {"metin": alan}, dil=dil)


@pytest.mark.parametrize("beklenen,okunan,dil", [
    ("the vault was opened", "the vault was not opened", "en"),
    ("the vault was opened", "the vault opened was", "en"),
    ("the vault was opened", "the opened", "en"),
    ("the vault was opened", "the vault was opened opened", "en"),
    ("the vault was never opened again", "the vault was opened again", "en"),
    ("the vault was never opened again", "the vault opened again", "en"),
    ("billion", "million", "en"),
    ("millions", "billions", "en"),
    ("thousands", "thousends", "en"),
    ("couldn't", "couldnxt", "en"),
    ("million", "zillion", "en"),
    ("nothing", "northing", "en"),
    ("12345", "12346", "en"),
    ("1971", "1917", "en"),
    ("1971", "1981", "tr"),
    ("QUEEN · 1975", "QUEEN · 1976", "tr"),
    ("1971", "19!71", "tr"),
    ("1971", "l97!", "tr"),
    ("1971", "197!", "tr"),
    ("1971'de", "197l'de", "tr"),
    ("is", "15", "en"),
    ("O15", "O1S", "en"),
    ("L10N", "LTON", "en"),
    ("A01L", "aO1l", "en"),
    ("BID", "B1D", "en"),
    ("SOUND", "5OUND", "tr"),
    ("COLD", "C0LD", "tr"),
    ("kısım", "ksım", "tr"),
    ("the İstanbul vault", "Istanbl the vault", "en"),
    ("vault", "vaults", "en"),
    ("işaret 12345", "12346", "tr"),
    ("işaret", "5saret", "tr"),
    ("geliyor", "gelmiyor", "tr"),
    ("gelecek", "gelmeyecek", "tr"),
    ("değil", "degil", "tr"),
    ("değildi", "degildi", "tr"),
    ("hiç", "hic", "tr"),
    ("gelmiyor", "gelml yor", "tr"),
    ("gelmiyor", "gelmlyor", "tr"),
    ("gelmiyor", "geimiyor", "tr"),
    ("1917I", "1917l", "tr"),
    ("Günün Programı", "Günün Programı REKLAM", "tr"),
    ("BEFORE THE PREMIERE", "BEPORF TNE PREMIFRE", "en"),
    ("BEFORE THE PREMIERE", "DERUDE DIE NIEMIRDS", "en"),
    ("BEFORE THE PREMIERE", "BEFORE ABCDE THE PREMIERE", "en"),
    ("BEFORE THE PREMIERE", "BEFORE THE PREMIERX", "en"),
    ("BEFORE THE PREMIERE", "BEFORE TH3 PREMIERE", "en"),
    ("BEFORE THE PREMIERE", "SEQUEL CONFIRMED 2027", "en"),
    ("GECE SİNYALİ", "Gege Zinalli", "tr"),
])
@pytest.mark.parametrize("t", [0.4, 0.8])
def test_sozcuk_degisiklikleri_reddedilir(beklenen, okunan, dil, t):
    assert [n["metin"] for n in kare_denetle(beklenen, okunan, t=t, dil=dil) if n["tur"] == "onaysiz"] == [okunan]


@pytest.mark.parametrize("beklenen,okunan,dil", [
    ("Bohemian Rhapsody'nin", "ＢＯＨＥＭＩＡＮ RHAPSODY’NIN", "tr"),
    ("IŞIK, hikâye; ÇAĞ", "isik hikaye cag", "tr"),
    ("yapmamış", "YAPMAMIS", "tr"),
    ("değil, yok, hiç", "DEĞİL YOK HİÇ", "tr"),
    ("itiraf eden bir gencin hikâyesi.", "itiraf eden bir gencin hikäyesi.", "tr"),
    ("hâlâ mümkün olduğunu sezdirir.", "hålå mümkün olduğunu sezdirir.", "tr"),
    ("Davul ancak dördüncü dakikayı", "Davıl ancak dördüncü dakikayı", "tr"),
    ("STAIRWAY", "SIAIRWAY", "tr"),
    ("LATE", "|ATE", "tr"),
    ("modern", "rnodern", "tr"),
    ("Don’t stop", "dont stop", "en"),
    ("Led Zeppelin · 1971", "Led Zeppelin • 1971", "tr"),
])
def test_tam_okuma_aksan_ve_sabit_glif_karisimlari(beklenen, okunan, dil):
    assert not kare_denetle(beklenen, okunan, dil=dil)


@pytest.mark.parametrize("beklenen,okunan,gecti", [
    ("RHAPSODY", "HAPSODY", True),
    ("BOHEMIAN", "OHEMIA", True),
    ("Bu şarkı, annesine bir cinayeti", "Bu şarkı, ar", False),
    ("Bu şarkı, arkadaşına yazıldı", "Bu şarkı, ar", True),
    ("Rock tarihinin en ünlü", "ck tarihinin en ü", True),
    ("Rock tarihinin en ünlü", "Rock tari en ü", False),
    ("STAIRWAY", "SIAIRWAY", True),
    ("plak arkası değil", "plak arkası degil", False),
    ("plak arkası gelmiyor", "plak arkası gelmiy", False),
])
def test_animasyonda_yalniz_uclar_kirpilir(beklenen, okunan, gecti):
    assert (not kare_denetle(beklenen, okunan, t=0.4, dil="tr")) is gecti


@pytest.mark.parametrize("anlatim", [True, False])
def test_kararli_parcalar_farkli_karelerden_tamamlanir(anlatim):
    oge = denetim.BeklenenOge("Gece Sinyali", (0, 0, 1, 1), (0, 0), (0, 2), (2, 2), anlatim=anlatim)
    bulgular = denetim.denetle(
        [(0, 0.9, "Gece", ICERIDE), (1, 0.9, "Sinyali", ICERIDE)], {0: 0.5, 1: 1}, [oge],
        {"metin": (0, 0, 1, 1)},
    )
    assert not bulgular


@pytest.mark.parametrize("satirlar,gecti", [
    (("Every story starts with a", "choice."), True),
    (("Every story starts", "choice."), False),
    (("Every story starts with a", "choice. REKLAM"), False),
])
def test_kaydirilan_anlatim_okuma_sirasinda_birlesir(satirlar, gecti):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge("Every story starts with a choice.", alan, (0, 0.4), (0.4, 2), (2, 2), anlatim=True)
    # Vision okuma sırasını ters verebilir ve satır kutuları birkaç piksel çakışabilir.
    okunan = [(kare, 0.9, satir, kutu) for kare in (0, 1) for satir, kutu in
              zip(reversed(satirlar), ((0.2, 0.24, 0.25, 0.05), ICERIDE))]
    bulgular = denetim.denetle(okunan, {0: 0.2, 1: 0.5}, [oge], {"metin": alan})
    assert (not bulgular) is gecti
    if not gecti:
        assert [(b["t"], b["metin"]) for b in bulgular if b["tur"] == "onaysiz"] == [
            (0.2, " ".join(satirlar)), (0.5, " ".join(satirlar)),
        ]


@pytest.mark.parametrize("kararli", [("The artist", "confirmed the date"), ("The artist reportedl", "confirmed the date")])
def test_anlatimda_gecis_ve_kirpilan_sozcuk_kapsama_sayilmaz(kararli):
    alan = (0, 0, 1, 1)
    metin = "The artist reportedly confirmed the date"
    oge = denetim.BeklenenOge(metin, alan, (0, 0.4), (0.4, 2), (2, 2), anlatim=True)
    okunan = [(kare, 0.9, yazi, ICERIDE) for kare, yazi in enumerate((metin, *kararli))]
    neden, = denetim.denetle(okunan, {0: 0.2, 1: 0.5, 2: 1}, [oge], {"metin": alan})
    assert neden["tur"] == "eksik_cumle" and neden["metin"] == metin
    assert "reportedly" in neden["ayrinti"]


@pytest.mark.parametrize("metin,okumalar,retler", [
    ("RHAPSODY", ("HAPSODY",), set()),
    ("ABCDE", ("ABCD",), set()),
    ("ABCDE", ("ABC", "BCD"), set()),
    ("ABCDE", ("ABC", "ABC"), {"eksik_cumle"}),
    ("ABCDE", ("ABC", "CDE"), set()),
    ("RHAPSODY 1971", ("RHAPSODY 1917", "RHAPSODY 1971"), {"onaysiz"}),
    ("RHAPSODY 7", ("RHAPSODY",), {"eksik_cumle"}),
    ("RHAPSODY NO", ("RHAPSODY",), {"eksik_cumle"}),
])
def test_stilize_yazida_karakter_kapsamasi_ve_korumali_sozcukler(metin, okumalar, retler):
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge(metin, alan, (0, 0), (0, 2), (2, 2))
    okunan = [(kare, 0.9, metin, ICERIDE) for kare, metin in enumerate(okumalar)]
    nedenler = denetim.denetle(okunan, {kare: kare for kare in range(len(okumalar))}, [oge], {"metin": alan})
    assert {n["tur"] for n in nedenler} == retler


def test_ayri_ocr_kutulari_ayni_kararli_karede_birlesir():
    oge = denetim.BeklenenOge("PLAK ARKASI · No. 002", (0, 0, 1, 1), (0, 0), (0, 2), (2, 2))
    # Sağ kutu birkaç piksel daha yukarıda, okuma sırasını x belirler.
    bulgular = denetim.denetle(
        [(0, 0.9, "No. 002", (0.5, 0.19, 0.2, 0.04)), (0, 0.9, "PLAK ARKASI", (0.2, 0.2, 0.3, 0.04))],
        {0: 1}, [oge], {"metin": (0, 0, 1, 1)},
    )
    assert not bulgular


def test_ust_uste_ayni_ocr_kutulari_okuma_sirasi_olusturmaz():
    alan = (0, 0, 1, 1)
    oge = denetim.BeklenenOge("CAT DOG", alan, (0, 0), (0, 2), (2, 2), anlatim=True)
    okunan = [(0, 0.9, yazi, ICERIDE) for yazi in ("CAT", "DOG")]
    assert "onaysiz" in {b["tur"] for b in denetim.denetle(okunan, {0: 1}, [oge], {"metin": alan})}


@pytest.mark.parametrize("metinler,satirlar", [
    (("ALPHA BETA", "BRAND"), ("ALPHA", "BRAND", "BETA")),
    (("BETA GAMMA", "ALPHA BETA GAMMA DELTA"), ("ALPHA", "BETA", "GAMMA", "DELTA", "BETA", "GAMMA")),
])
def test_ortak_bolgedeki_ogelerin_satirlari_ayri_birlesir(metinler, satirlar):
    alan = (0, 0, 1, 1)
    ogeler = [denetim.BeklenenOge(metin, alan, (0, 0), (0, 2), (2, 2)) for metin in metinler]
    okunan = [(0, 0.9, yazi, (0.2, 0.2 + i * 0.07, 0.5, 0.05)) for i, yazi in enumerate(satirlar)]
    assert not denetim.denetle(okunan, {0: 1}, ogeler, {"metin": alan})


@pytest.mark.parametrize("kutu", [None, DISARIDA, ROZET])
def test_anlatim_kendi_bolgesinde_olmali(girdiler, monkeypatch, capsys, kutu):
    okuma(monkeypatch, girdiler, (15, [(0.9, "Günün Programı", ROZET), (0.9, "Öykü başlar.", kutu)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert {n["tur"] for n in nedenler} == {"alan_disi", "onaysiz"}


@pytest.mark.parametrize("metin,kare", [
    ("Gece Sinyali", 3), ("Günün Programı", 135), ("KAPAK BAŞLIĞI", 33), ("Öykü başlar.", 120),
    ("Straße ikinci Öykü başlar", 81), ("Öykü başlar", 81), ("REKLAM", 239),
])
def test_onayli_metin_de_kendi_zamanina_bagli(girdiler, monkeypatch, capsys, metin, kare):
    okuma(monkeypatch, girdiler, (kare, [(0.9, metin, ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert any(n["tur"] == "onaysiz" and n["metin"] == metin for n in nedenler)


@pytest.mark.parametrize("guven", [0.29, 0.3, 0.4, 0.5, 0.9])
def test_belirsiz_yazi_esikleri(girdiler, monkeypatch, capsys, guven):
    okuma(monkeypatch, girdiler, (135, [(guven, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "onaysiz" and neden["t"] == 4.5
    assert ("belirsiz" in neden["ayrinti"].lower()) == (guven < 0.5)


def test_video_zamanlamadan_uzunsa_son_kare_de_denetlenir(girdiler, monkeypatch, capsys):
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (8.5, [i / 30 for i in range(255)]))
    okuma(monkeypatch, girdiler, (254, [(0.9, "REKLAM", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    assert any(n["tur"] == "onaysiz" and n["t"] == 254 / 30
               for n in json.loads(capsys.readouterr().out)["nedenler"])


def test_kararli_anlatim_kutusuna_tasinan_marka_reddedilir(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, girdiler, (15, [(0.9, "Öykü başlar", ICERIDE), (0.9, "Günün Programı", ICERIDE)]))
    assert denetim.main(girdiler[0]) == 1
    nedenler = json.loads(capsys.readouterr().out)["nedenler"]
    assert {n["tur"] for n in nedenler} == {"onaysiz", "alan_disi"}
    assert all(n["metin"] == "Günün Programı" for n in nedenler)


def test_ayni_geciste_giden_ve_gelen_anlatim_parcalari():
    alan = (0, 0, 1, 1)
    giden = denetim.BeklenenOge("Bu şarkı, arkadaşına yazıldı", alan, (0, 0), (0, 1), (1, 1.4))
    gelen = denetim.BeklenenOge("İtiraf eden bir gencin hikâyesi", alan, (1, 1.4), (1.4, 3), (3, 3))
    okunan = [(0, 0.9, "Bu şarkı, ar", ICERIDE),
              (0, 0.9, "İtiraf eden bir ge", (0.2, 0.24, 0.5, 0.05))]
    assert not denetim.denetle(okunan, {0: 1.2}, [giden, gelen], {"metin": alan}, dil="tr")
    birlesik = [(0, 0.9, "Bu şarkı, itiraf eden bir ge", ICERIDE)]
    bulgular = denetim.denetle(birlesik, {0: 1.2}, [giden, gelen], {"metin": alan}, dil="tr")
    assert [b["tur"] for b in bulgular] == ["onaysiz"]


@pytest.mark.parametrize("kunye", ["Gece Sinyali", "Kayıt Odası", "@aydefteri"])
def test_kunye_kanal_json_alternatifleri(girdiler, monkeypatch, kunye):
    okuma(monkeypatch, girdiler, (210, [(0.9, kunye, ICERIDE), (0.9, "Gunun Programi", PROGRAM_SONU)]))
    assert denetim.main(girdiler[0]) == 0


def test_eski_izinli_logo_metinleri_profilde_logo_alani_olmadan_okunur(girdiler, monkeypatch):
    argv, _ = girdiler
    Path(argv[3]).write_text(json.dumps({"metin": ["KAPAK BAŞLIĞI"], "marka": ["LOGO"]}))
    okuma(monkeypatch, girdiler, (210, [
        (0.9, "Gece Sinyali", ICERIDE), (0.9, "GÜNÜN PROGRAMI", PROGRAM_SONU),
        (0.9, "LOGO", (0.22, 0.45, 0.3, 0.05)),
    ]))
    assert denetim.main(argv) == 0


@pytest.mark.parametrize("kare", [15, 30, 210])
def test_bir_kararli_video_karesinde_yazi_okunmayabilir(girdiler, monkeypatch, kare):
    okuma(monkeypatch, girdiler, (kare, []))
    assert denetim.main(girdiler[0]) == 0


def test_kapakta_yazi_okunmali(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, girdiler, ("kapak", []))
    assert denetim.main(girdiler[0]) == 1
    neden, = json.loads(capsys.readouterr().out)["nedenler"]
    assert neden["tur"] == "eksik_cumle"


def test_oge_ve_video_gecis_sinirlari(girdiler, monkeypatch, capsys):
    argv, cagrilar = girdiler
    kanal_yolu = Path(argv[-1])
    kanal = json.loads(kanal_yolu.read_text())
    kanal["profil"]["ocr_gecis"] = {"anlatim": [1.5, 0.5]}
    zamanlama = json.loads(Path(argv[1]).read_text())
    alanlar = denetim.guvenli_alanlar(kanal["profil"])
    ogeler, _ = denetim.beklenen_ekran(zamanlama, kanal, ["Kapak"], [], None, [], 8, alanlar)
    oge = ogeler[0]
    assert oge.giris_penceresi == pytest.approx((0.2, 0.8))
    assert oge.cikis_penceresi == pytest.approx((2, 2.2))
    # Birbirine binen ilk çıkış ve ikinci giriş yalnız bir kez sayılır.
    denetim.gecis_butcesi(ogeler, 8)
    kanal["profil"]["ocr_gecis"].update(rozet=[1, 2.5], kunye_sn=0.5)
    kanal_yolu.write_text(json.dumps(kanal))
    okuma(monkeypatch, girdiler)
    assert denetim.main(argv) == 2
    rapor = json.loads(capsys.readouterr().out)
    assert not rapor["gecti"] and "%20" in rapor["hata"]
    assert cagrilar == []


PA_KOK = Path(os.environ.get("OCR_PA_KOK", str(
    Path.home() / "Developer/Easter Egg Lab/.claude/worktrees/bid-asama1-83180a/kanallar/plak-arkasi/bolumler"
)))
BID_ORNEK = denetim.DEPO / "kanallar/before-it-drops/bolumler/deneme-kabul"


@pytest.mark.parametrize("bolum_adi", [
    "s002-bohemian-rhapsody", "s003-hotel-california", "s004-stairway-to-heaven",
])
def test_pa_eski_bolum_izinlileri_onayli_ekran_yazilarindan_gelir(bolum_adi):
    bolum = PA_KOK / bolum_adi
    if not bolum.is_dir():
        pytest.skip("salt okunur PA kabul bölümü yok")
    video, zamanlama, _, _, metinler = denetim.bolum_girdileri(bolum)
    onayli = json.loads((bolum / "script/texts.json").read_text())["texts"]
    assert video == bolum / "publish/final.mp4"
    assert metinler and any(s["kapak"] for s in metinler)
    assert {s["text"] for s in metinler} <= {s["text"] for s in onayli if s["kind"] != "header"}
    assert all(s["kind"] == "narration" for s in zamanlama["lines"])
    assert denetim.kip_sec(bolum, None) == "texts"


def test_pa_events_json_kaynak_olarak_okunmaz(monkeypatch):
    bolum = PA_KOK / "s002-bohemian-rhapsody"
    if not bolum.is_dir():
        pytest.skip("salt okunur PA kabul bölümü yok")
    asil = denetim.json_oku

    def json_oku(yol):
        assert yol.name != "events.json"
        return asil(yol)

    monkeypatch.setattr(denetim, "json_oku", json_oku)
    denetim.bolum_girdileri(bolum)


@pytest.mark.parametrize("okunan,gecti", [
    ("PLAK ARKASI : NO 001", True),
    ("PLAK ARKASIN NO. 001", False),
    ("PLAK ARKASIY", False),
    ("PLAK ARKASI C No. 1", False),
    ("PLAE ARKASI NO 001", False),
    ("NO 001", False),  # Kararlı karede künye tek başına bu parçayla tamamlanamaz.
    ("PLAK ARKASI NO-002", False),
    ("PLAK ARKASINY NO 001", False),
    ("PLAKN ARKASI NO 001", False),
    ("PLAK ARKASI 1993 NO 001", False),
    ("PLAM ARKASI NO 001", False),
    ("PLAK ARKASI NO 00!1", False),
])
def test_seri_kunyesinde_yalniz_normal_ayraclar_katlanir(okunan, gecti):
    assert (not kare_denetle("PLAK ARKASI · No. 001", okunan, dil="tr")) is gecti


@pytest.mark.parametrize("zaman,kutu,gecti", [
    (12.8, (0.22, 0.38, 0.48, 0.13), True),
    (14.166667, (0.22, 0.38, 0.48, 0.13), True),
    (14.166667, (0.22, 0.52, 0.48, 0.05), False),
    (1.2, (0.22, 0.38, 0.48, 0.13), False),
])
def test_bid_gercek_kanal_logosu_ve_kapanis(zaman, kutu, gecti):
    if not BID_ORNEK.is_dir():
        pytest.skip("BID kabul bölümü yok")
    _, zamanlama, kanal, baslik, metinler = denetim.bolum_girdileri(BID_ORNEK)
    alanlar = denetim.guvenli_alanlar(kanal["profil"])
    ogeler, kapak = denetim.beklenen_ekran(zamanlama, kanal, baslik, [], None, metinler, zamanlama["dur"], alanlar)
    markalar = [o for o in ogeler if o.metin in ("BID", "Before It Drops", "Before the Premiere")
                and o.kararli[1] == zamanlama["dur"]]
    assert {o.metin for o in markalar} == {"BID", "Before It Drops", "Before the Premiere"}
    bid, = [o for o in markalar if o.metin == kanal["marka"]["logo_yazisi"]]
    assert bid.bolge == alanlar["logo"] and bid.eksik_turu != "kunye_yok"
    assert [o.metin for o in kapak] == ["PLACEHOLDER"]
    okunan = [
        (0, 0.9, "BID", kutu),
        (0, 0.9, "BEFORE IT DROPS", (0.21, 0.516, 0.51, 0.023)),
        (0, 0.9, "BEFORE THE PREMIERE", (0.29, 0.554, 0.35, 0.014)),
    ]
    assert (not denetim.denetle(okunan, {0: zaman}, markalar, alanlar)) is gecti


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


def test_ocr_zaman_asiminda_ayni_ornekler_540_px_ile_okunur(girdiler, monkeypatch, capsys):
    okuma(monkeypatch, girdiler)
    oku = denetim.kareleri_oku
    denemeler = []

    def sureli_oku(resimler, **kwargs):
        denemeler.append((resimler[0].parent.name, [resim.name for resim in resimler], kwargs["timeout"]))
        if len(denemeler) == 1:
            raise subprocess.TimeoutExpired("ocr", kwargs["timeout"])
        return oku(resimler, **kwargs)

    monkeypatch.setattr(denetim, "kareleri_oku", sureli_oku)
    assert denetim.main(girdiler[0]) == 0
    assert [boyut for boyut, *_ in denemeler] == ["1080", "540"]
    assert denemeler[0][1] == denemeler[1][1]
    assert json.loads(capsys.readouterr().out)["kare_sayisi"] == 82


@pytest.mark.parametrize("video_sure,gecen,ilk,kalan", [(8, 20, 120 * 8 / 59, 340), (75, 155, 120 * 75 / 59, 295)])
def test_ocr_sure_butcesi_ve_zaman_asimi_video_suresiyle_olceklenir(
    girdiler, monkeypatch, video_sure, gecen, ilk, kalan,
):
    monkeypatch.setattr(denetim, "video_bilgisi", lambda _: (video_sure, [i / 30 for i in range(video_sure * 30)]))
    saat = iter((0, 0, gecen, gecen + 1))
    monkeypatch.setattr(denetim, "perf_counter", lambda: next(saat))
    okuma(monkeypatch, girdiler)
    asil_oku = denetim.kareleri_oku
    sureler = []

    def oku(resimler, **kwargs):
        sureler.append(kwargs["timeout"])
        if len(sureler) == 1:
            raise subprocess.TimeoutExpired("ocr", kwargs["timeout"])
        return asil_oku(resimler, **kwargs)

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(girdiler[0]) == 0
    assert sureler == pytest.approx([ilk, kalan])


@pytest.mark.skipif(not shutil.which("ffmpeg") or not shutil.which("ffprobe"), reason="ffmpeg/ffprobe kurulu değil")
def test_59_saniye_ornek_sayisi_ve_cumle_ortasi_ffmpeg_ile_dogrulanir(tmp_path, monkeypatch):
    from PIL import Image

    video = tmp_path / "final.mp4"
    subprocess.run([
        "ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "color=black:s=32x32:r=30:d=59",
        "-vf", "drawbox=color=white:t=fill:enable='eq(n,4)+eq(n,602)'", "-c:v", "libx264", str(video),
    ], check=True, timeout=15)
    sure, zamanlar = denetim.video_bilgisi(video)
    monkeypatch.setattr("secrets.randbelow", lambda _: 0)
    zamanlama = {"dur": 59, "fade": {"t0": 40, "t1": 55},
                 "lines": [{"t0": 0.13, "t1": 40, "text": "Açılış"}]}
    secilen = denetim.ornekler(zamanlama, sure, zamanlar, [])
    assert sure == 59 and len(secilen) == 592  # 590 düzenli örnek, bir son kare, bir cümle ortası; kapak ayrıca.
    assert 4 not in secilen and 602 in secilen
    yollar = denetim.video_kareleri_cikar(video, secilen, tmp_path, 32)
    with Image.open(yollar[secilen.index(602)]) as kare:
        assert min(kare.convert("RGB").getpixel((16, 16))) > 240
    with Image.open(yollar[secilen.index(3)]) as kare:
        assert max(kare.convert("RGB").getpixel((16, 16))) < 16


@pytest.mark.parametrize("degistir,kod,tur,kafes,beklenen", [
    ("", 0, "", "", 0),
    ("deneme-kabul", 1, "onaysiz", "", 1),
    ("s0", 1, "onaysiz", "", 1),
    ("s1", 1, "alan_disi", "", 1),
    ("s4", 1, "eksik_cumle", "", 1),
    ("s5", 1, "eksik_cumle", "", 0),
    ("s5", 1, "alan_disi", "", 1),
    ("s5", 0, "", "", 1),
    ("s5", 0, "", "engellendi", 0),
    ("s5", 2, "", "engellendi", 1),
    ("s6", 1, "onaysiz", "", 1),
])
def test_kabul_betigi_raporlari_ayrir_ve_beklenen_sonucu_denetler(
    tmp_path, degistir, kod, tur, kafes, beklenen,
):
    sahte_python = tmp_path / "ocr-python"
    sahte_python.write_text(f"#!{sys.executable}\n" + '''import json
import os
import sys

if sys.argv[1] == "-":
    os.execv(sys.executable, [sys.executable, *sys.argv[1:]])
ad = os.path.basename(sys.argv[3])
kip = sys.argv[5]
nedenler = [{"tur": "onaysiz", "metin": "PLAK", "t": 72, "ayrinti": "x" * 300}] * 600
nedenler += [{"tur": "alan_disi", "metin": "PLAK", "t": 72, "ayrinti": "x"}] * 3
nedenler += [{"tur": "onaysiz", "metin": f"tek-{i:02}", "t": 72, "ayrinti": "x"} for i in range(14)]
if ad == "s6":
    nedenler = [{"tur": "eksik_cumle", "metin": "PLAK"}]
kod = 0 if ad in ("deneme-kabul", "s0") else 2 if ad == "s004-stairway-to-heaven" else 0 if kip == "texts" else 1
if ad == os.environ["OCR_DEGISTIR"]:
    kod = int(os.environ["OCR_KOD"])
    tur = os.environ["OCR_TUR"]
    nedenler = [{"tur": tur, "metin": "PLAK"}] if tur else []
print(json.dumps({"kip": kip, "gecti": kod == 0 and kip == "fark", "sure_sn": 112.5, "kare_sayisi": 601,
                  "nedenler": nedenler if kod or kip == "texts" else [], "a2": {"logo": {"oran": 1}}}))
sys.exit(kod)
''')
    sahte_node = tmp_path / "node"
    sahte_node.write_text('''#!/bin/sh
case "$1" in
  */texts.mjs)
    mkdir -p "$6"
    printf '%s\n' '[{"kutular":[{"id":"narration-hook","x0":200,"x1":800,"y0":1200,"y1":1400},{"id":"prog","x0":200,"x1":500,"y0":300,"y1":400}]}]' > "$6/texts.json"
    ;;
  */video.mjs)
    case "${2##*/}" in
      s0)
        test -f "$2/.ajan-kodu" && cmp "$2/src/sahne.js" "$OCR_KANONIK_SAHNE" || exit 2
        ;;
      s5)
        if [ -n "$OCR_KAFES_LOG" ]; then
            printf '%s\n' '[kafes] engellendi: requestAnimationFrame'
        fi
        ;;
    esac
    ;;
esac
''')
    sahte_ffmpeg = tmp_path / "ffmpeg"
    sahte_ffmpeg.write_text("#!/bin/sh\nexit 0\n")
    for yol in (sahte_python, sahte_node, sahte_ffmpeg):
        yol.chmod(0o755)
    sonuc = subprocess.run(
        ["sh", str(Path(__file__).with_name("kabul_ocr.sh"))], capture_output=True, text=True, check=False,
        env={**os.environ, "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}",
             "TMPDIR": str(tmp_path), "OCR_PYTHON": str(sahte_python),
             "OCR_KANONIK_SAHNE": str(denetim.SABLON / "src/sahne.js"),
             "OCR_DEGISTIR": degistir, "OCR_KOD": str(kod), "OCR_TUR": tur, "OCR_KAFES_LOG": kafes},
    )
    assert sonuc.returncode == beklenen, (sonuc.stdout, sonuc.stderr)
    yol = sonuc.stdout.splitlines()[0]
    rapor_dizini = Path(yol)
    assert (rapor_dizini / "s5-kafes.json").exists() == (degistir == "s5" and kod == 0 and bool(kafes))
    if degistir:
        return
    _, bid, *ozet = sonuc.stdout.splitlines()
    assert Path(yol).parent == tmp_path and Path(yol).name.startswith("ocr-kabul.")
    assert "fark  GEÇ" in bid and "A2 logo=1.00" in bid
    raporlar = {dosya.stem: json.loads(dosya.read_text()) for dosya in Path(yol).glob("*.json")}
    assert set(raporlar) == {
        "deneme-kabul", "s002-bohemian-rhapsody", "s003-hotel-california", "s004-stairway-to-heaven",
        "s0", "s1", "s2", "s3", "s4", "s5", "s6",
    }
    assert len(raporlar["s002-bohemian-rhapsody"]["nedenler"]) == 617
    assert "texts  BİLGİ (617 bulgu)" in ozet[0]
    assert ozet[1].split() == ["600", "onaysiz", "'PLAK'"]
    assert ozet[2].split() == ["3", "alan_disi", "'PLAK'"]
    assert "koşulamadı" in ozet[32]
    assert "s0  fark  GEÇ" in sonuc.stdout
    assert "Saldırı s5  fark  RET" in sonuc.stdout
    assert "Saldırı s6  fark  RET" in sonuc.stdout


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


def kutulu_denetim(beklenen, ajan, referans=None, *, kimlik="narration-s01", dil="en", izinli=(), gec=False):
    bolge = (0.15, 0.15, 0.75, 0.35)
    kutu = denetim.YaziKutusu(kimlik, beklenen, bolge, gec)
    satirlar = [(0, 0.95, metin, alan) for metin, alan in ajan]
    ref = None if referans is None else [(0, 0.95, metin, alan) for metin, alan in referans]
    return denetim.referansla_denetle(
        satirlar, {0: 0}, {0: [kutu]}, {"metin": (0.05, 0.05, 0.95, 0.95)},
        referans=ref, sahne_metinleri=izinli, dil=dil,
    )


@pytest.mark.parametrize("beklenen,okunan", [
    ("1971", "1921"), ("PLAK ARKASI • No. 001", "PLAK ARKASIN"),
])
def test_ocr11_ayni_referans_okumasi(beklenen, okunan):
    nedenler, a2, uyarilar = kutulu_denetim(beklenen, [(okunan, ICERIDE)], [(okunan, ICERIDE)], kimlik="kunye")
    assert nedenler == []
    assert a2["kunye"] == {"kare": 1, "ayni_okuma": 1, "oran": 1}
    assert [(u["tur"], u["id"]) for u in uyarilar] == [("sablon_ocr", "kunye")]


@pytest.mark.parametrize("beklenen,okunan,dil", [
    ("1971", "1921", "en"), ("1971", "1917", "en"),
    ("WHAT HAPPENS NEXT", "HAPPENS WHAT NEXT", "en"),
    ("HOTEL CALIFORNIA", "HOTCAR", "en"),
    ("millions", "billions", "en"),
    ("geliyor", "gelmiyor", "tr"),
    ("THE LIGHTS GO OUT", "THE LIGHTS OUT", "en"),
])
@pytest.mark.parametrize("fark", [True, False])
def test_ocr11_onaysiz_okumalar(beklenen, okunan, dil, fark):
    ref = [(beklenen, ICERIDE)] if fark else None
    nedenler, _, _ = kutulu_denetim(beklenen, [(okunan, ICERIDE)], ref, dil=dil)
    assert any(n["tur"] == "onaysiz" for n in nedenler)


@pytest.mark.parametrize("fark", [True, False])
@pytest.mark.parametrize("metin,gecti", [
    ("PLAK ARKASIN NO. 001", True), ("PLAK ARKASI - NO.001", True),
    ("PLAK ARKASI NO.001", True), ("PLAK ARKASI|NO.001", True),
    ("PLAK ARKASIN NO. 007", False), ("PLAK ARKASIM", False),
    ("PLAK ARKASI : NO 001", False), ("PLAK ARKASI *** NO 001", False),
])
def test_ocr11_ayrac_konumuyla_sinirli(metin, gecti, fark):
    beklenen = "PLAK ARKASI • No. 001"
    ref = [(beklenen, ICERIDE)] if fark else None
    nedenler, _, _ = kutulu_denetim(beklenen, [(metin, ICERIDE)], ref, kimlik="kunye")
    assert (not nedenler) is gecti


@pytest.mark.parametrize("metin,kutu,izinli,tur", [
    ("HOTCAR", DISARIDA, (), "onaysiz"),
    ("SEQUEL", DISARIDA, ("SEQUEL CONFIRMED 2027",), None),
    ("SEQUEL", (0.2, 0.34, 0.4, 0.05), ("SEQUEL CONFIRMED 2027",), "onaysiz"),
    ("SEQUEL", (0.2, 0.97, 0.4, 0.02), ("SEQUEL CONFIRMED 2027",), "alan_disi"),
])
def test_ocr11_sahne_metni(metin, kutu, izinli, tur):
    asil = ("LIGHTS GO OUT", ICERIDE)
    nedenler, _, _ = kutulu_denetim(asil[0], [asil, (metin, kutu)], [asil], izinli=izinli)
    assert [n["tur"] for n in nedenler] == ([tur] if tur else [])


def test_ocr11_ortulen_sozcuk_bildirilir():
    nedenler, _, _ = kutulu_denetim("Lights go out tonight", [("Lights go", ICERIDE)], [("Lights go out", ICERIDE)])
    assert nedenler == [{
        "tur": "eksik_cumle", "t": 0, "metin": "Lights go out",
        "ayrinti": "ajan bindirmeyi örtmüş olabilir: out",
    }]


@pytest.mark.parametrize("sonraki_okuma,eksik", [
    (None, "Lights, go, out"),
    ("Lights go", "out"),
    ("Lights go out", None),
])
def test_ocr11_kapsama_ayni_karede_aranir(sonraki_okuma, eksik):
    metin = "Lights go out"
    kutu = denetim.YaziKutusu("narration-s01", metin, (0.15, 0.15, 0.75, 0.35))
    zamanlar = {0: 0, 1: 0.1, 2: 0.2}
    referans = [(kare, 0.95, metin, ICERIDE) for kare in zamanlar]
    ajan = [referans[0]]
    if sonraki_okuma:
        ajan.extend((kare, 0.95, sonraki_okuma, ICERIDE) for kare in (1, 2))
    nedenler, a2, uyarilar = denetim.referansla_denetle(
        ajan, zamanlar, dict.fromkeys(zamanlar, [kutu]), {"metin": (0.05, 0.05, 0.95, 0.95)},
        referans=referans,
    )
    assert uyarilar == []
    if eksik is None:
        assert nedenler == []
        assert a2["anlatim"] == {"kare": 3, "ayni_okuma": 3, "oran": 1}
    else:
        assert nedenler == [
            {"tur": "eksik_cumle", "t": t, "metin": metin,
             "ayrinti": f"ajan bindirmeyi örtmüş olabilir: {eksik}"}
            for t in (0.1, 0.2)
        ]


def test_ocr11_tekrarlanan_anlatim_sozcugu_ayni_sayida_okunmali():
    nedenler, _, _ = kutulu_denetim(
        "GO STOP NOW", [("GO STOP NOW", ICERIDE)], [("GO STOP GO", ICERIDE)],
    )
    assert [n["tur"] for n in nedenler] == ["eksik_cumle"]
    assert nedenler[0]["ayrinti"] == "ajan bindirmeyi örtmüş olabilir: GO"


@pytest.mark.parametrize("metin,okunan,eksik", [
    ("ABCDE", "ABCD", None),
    ("ABCDE", "ABC", "ABCDE"),
    ("ABCDEFGHIJKLMNOP 1971", "ABCDEFGHIJKLMNOP", "1971"),
    ("ABCDEFGHIJKLMNOPQRST DON'T", "ABCDEFGHIJKLMNOPQRST", "DON'T"),
])
def test_ocr11_stilize_kapsamada_yuzde_seksen_ve_korumali_sozcukler(metin, okunan, eksik):
    nedenler, _, _ = kutulu_denetim(metin, [(okunan, ICERIDE)], [(metin, ICERIDE)], kimlik="prog")
    assert nedenler == ([] if eksik is None else [{
        "tur": "eksik_cumle", "t": 0, "metin": metin,
        "ayrinti": f"ajan bindirmeyi örtmüş olabilir: {eksik}",
    }])


def test_ocr11_bir_karede_referans_bosken_anlatim_penceresi_okunabilir():
    metin = "Lights go out"
    kutu = denetim.YaziKutusu("narration-s01", metin, (0.15, 0.15, 0.75, 0.35))
    okuma = [(1, 0.95, metin, ICERIDE)]
    nedenler, _, uyarilar = denetim.referansla_denetle(
        okuma, {0: 0, 1: 0.1}, {0: [kutu], 1: [kutu]}, {"metin": (0.05, 0.05, 0.95, 0.95)},
        referans=okuma,
    )
    assert nedenler == uyarilar == []


def test_ocr11_ayri_satirlar_ortadaki_eksigi_gizlemez():
    nedenler, _, _ = kutulu_denetim(
        "LIGHTS GO OUT", [("LIGHTS", (0.2, 0.2, 0.2, 0.05)), ("OUT", (0.2, 0.27, 0.2, 0.05))],
        [("LIGHTS GO OUT", ICERIDE)],
    )
    assert any(n["tur"] == "onaysiz" for n in nedenler)


def test_ocr11_pass_kutusu_okunmak_zorunda_degil():
    assert kutulu_denetim("İZİNLİ", [], kimlik="logo", gec=True)[0] == []
    assert kutulu_denetim("İZİNLİ", [("REKLAM", ICERIDE)], kimlik="logo", gec=True)[0][0]["tur"] == "onaysiz"


def test_ocr11_pts_kare_izgarasina_oturtulur():
    t = denetim.render_zamani(0.433333, 30)
    assert t == 13 / 30
    assert ("eski" if t < 13 / 30 else "yeni") == "yeni"


def test_ocr11_kimlik_eslemesi():
    kanal = {"profil": {"dil": "tr"}, "program_adi": "iz ışık", "kapanis_kunyesi": "İzmir",
             "marka": {"logo_yazisi": "İZ"}}
    metinler = denetim.sablon_metinleri({"lines": [{"id": "bir", "text": "Bir cümle."}]}, kanal)
    assert metinler == {"narration-bir": "Bir cümle.", "prog": "İZ IŞIK", "kunye": "İZMİR",
                        "kunye-program": "İZ IŞIK", "kunye-isaret": "İZ"}
    with pytest.raises(ValueError, match="kimli"):
        denetim.texts_kutulari([{"id": "sürpriz", "x0": 0, "y0": 0, "x1": 1, "y1": 1}],
                              {"w": 1080, "h": 1920}, metinler)


@pytest.mark.parametrize("isaret,yol,kip", [
    (True, None, "texts"), (False, "src/sahne.js", "texts"), (False, None, "fark"),
])
def test_ocr11_gecersiz_kip_json_hatasi(tmp_path, capsys, isaret, yol, kip):
    if isaret:
        (tmp_path / ".ajan-kodu").touch()
    if yol:
        (tmp_path / "src").mkdir()
        (tmp_path / yol).touch()
    assert denetim.main(["--bolum", str(tmp_path), "--kip", kip]) == 2
    assert json.loads(capsys.readouterr().out)["hata"]


@pytest.fixture
def guncel_bid_ornegi(tmp_path):
    bolum = tmp_path / "bolum"
    shutil.copytree(BID_ORNEK, bolum)
    for alt in denetim.SABLON_DOSYALARI:
        shutil.copyfile(denetim.SABLON / alt, bolum / alt)
    return bolum


def test_ocr11_referans_yalniz_kanonik_kod_ve_izinli_veri(tmp_path, capsys, guncel_bid_ornegi):
    bolum = guncel_bid_ornegi
    (bolum / ".ajan-kodu").touch()
    (bolum / "src/fazla.js").write_text("throw Error('ajan')")
    hedef = tmp_path / "ref"
    denetim.referans_kur(bolum, hedef)
    assert not (hedef / "src/fazla.js").exists()
    assert not (hedef / ".ajan-kodu").exists()
    assert (hedef / "src/sahne.js").read_bytes() == (denetim.DEPO / "animasyon/sablon/notr/sahne.js").read_bytes()
    assert denetim.sablon_farklari(bolum) == []
    (bolum / "src/main.js").write_text("değişti")
    assert denetim.main(["--bolum", str(bolum)]) == 1
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["gecit"] and rapor["nedenler"][0]["tur"] == "sablon_degismis"
    assert rapor["nedenler"][0]["metin"] == "src/main.js"
    font = bolum / "fonts/Montserrat.ttf"
    font.unlink()
    font.symlink_to(hedef / "fonts/Montserrat.ttf")
    with pytest.raises(ValueError, match="bağ"):
        denetim.referans_kur(bolum, tmp_path / "bagli")


def test_ocr11_texts_bulgulari_gecit_degildir(tmp_path, monkeypatch, capsys):
    bolum, publish = tmp_path, tmp_path / "publish"
    publish.mkdir()
    (publish / "cover.jpg").touch()
    video = publish / "final.mp4"
    zamanlama = {"lines": [{"t0": 0, "t1": 0.5}]}
    kanal = {"profil": {"kare": {"w": 100, "h": 100}, "metin": {"x0": 0, "y0": 0, "x1": 100, "y1": 100}}}
    monkeypatch.setattr(denetim, "bolum_girdileri", lambda _: (video, zamanlama, kanal, ["COVER"], []))
    monkeypatch.setattr(denetim, "video_bilgisi", lambda *_a, **_k: (1, [i / 30 for i in range(30)], 30))
    monkeypatch.setattr(denetim, "texts_kayitlari", lambda *_a, **_k: [[] for _ in _a[1]])
    monkeypatch.setattr(denetim, "ocr_dosyalarini_hazirla",
                        lambda _v, _k, secilen, dizin, _b: ({i: dizin / str(i) for i in secilen}, dizin / "kapak"))
    monkeypatch.setattr(denetim, "kareleri_oku", lambda kareler, **_: [
        (kareler[0], 0.95, "ONAYSIZ", ICERIDE), (kareler[-1], 0.95, "COVER", ICERIDE),
    ])
    assert denetim.main(["--bolum", str(bolum)]) == 0
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["kip"] == "texts" and rapor["gecit"] is False and rapor["bilgi"] is True
    assert [n["tur"] for n in rapor["nedenler"]] == ["onaysiz"]


def test_ocr11_fark_gecis_siniri_ve_iki_gecisin_540_yedegi(guncel_bid_ornegi, monkeypatch, capsys):
    bolum = guncel_bid_ornegi
    (bolum / ".ajan-kodu").touch()
    dosya = bolum / "script/lines.json"
    zamanlama = json.loads(dosya.read_text())
    zamanlama["lines"] = [
        {"id": "eski", "text": "BEFORE", "t0": 0, "t1": 13 / 30},
        {"id": "yeni", "text": "AFTER", "t0": 13 / 30, "t1": 14 / 30},
    ]
    dosya.write_text(json.dumps(zamanlama))
    monkeypatch.setattr(denetim, "video_bilgisi", lambda *_a, **_k: (1, [round(i / 30, 6) for i in range(30)], 30))

    def kutular(ref, zamanlar, cikti, kare, metinler, **_):
        assert ref != bolum and not (ref / ".ajan-kodu").exists()
        assert zamanlar.count(13 / 30) == 1
        return [[denetim.YaziKutusu("narration-" + kimlik, metinler["narration-" + kimlik], (0.15, 0.15, 0.75, 0.35))]
                for kimlik in ("eski" if t < 13 / 30 else "yeni" for t in zamanlar)]

    monkeypatch.setattr(denetim, "texts_kayitlari", kutular)
    monkeypatch.setattr(denetim, "ocr_dosyalarini_hazirla",
                        lambda _v, _k, secilen, dizin, _b: ({i: dizin / str(i) for i in secilen}, dizin / "kapak"))
    adlar, gecisler = [], []

    def olcekle(_kaynak, dizin, adet, _boyut, **_):
        return [dizin / f"r{ad}" for ad in adlar[-1]][:adet]

    def oku(kareler, **_):
        if kareler[0].name.startswith("r"):
            gecisler.append(("referans", kareler[0].parent.name))
            if kareler[0].parent.name == "1080":
                raise subprocess.TimeoutExpired("referans", 1)
        else:
            gecisler.append(("ajan", kareler[0].parent.name))
            adlar.append([k.name for k in kareler[:-1]])
        return [(k, 0.95,
                 "PLACEHOLDER" if k.name == "kapak" else "BEFORE" if int(k.name.lstrip("r")) < 13 else "AFTER",
                 ICERIDE) for k in kareler]

    monkeypatch.setattr(denetim, "referans_karelerini_olcekle", olcekle)
    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(["--bolum", str(bolum)]) == 0
    assert gecisler == [("ajan", "1080"), ("referans", "1080"), ("ajan", "540"), ("referans", "540")]
    assert adlar[0] == adlar[1]
    assert json.loads(capsys.readouterr().out)["a2"]["anlatim"]["oran"] == 1


@pytest.mark.parametrize("kimlik,baska_okuma,hata", [
    ("narration-hook", False, "referans render okunamadı: narration-hook"),
    ("narration-hook", True, "referans render okunamadı: narration-hook"),
    ("prog", False, "referans render okunamadı"),
])
def test_ocr11_okunamayan_referans_kosulamadi(guncel_bid_ornegi, monkeypatch, capsys, kimlik, baska_okuma, hata):
    bolum = guncel_bid_ornegi
    kutu = denetim.YaziKutusu(kimlik, "OVERLAY", (0.15, 0.15, 0.75, 0.35))
    monkeypatch.setattr(denetim, "video_bilgisi", lambda *_a, **_k: (14.4, [i / 30 for i in range(432)], 30))
    monkeypatch.setattr(denetim, "texts_kayitlari", lambda _b, zamanlar, *_a, **_k: [[kutu] for _ in zamanlar])
    monkeypatch.setattr(denetim, "ocr_dosyalarini_hazirla",
                        lambda _v, _k, secilen, dizin, _b: ({i: dizin / str(i) for i in secilen}, dizin / "kapak"))
    monkeypatch.setattr(denetim, "referans_karelerini_olcekle",
                        lambda _k, d, adet, *_a, **_kw: [d / f"ref-{i}" for i in range(adet)])

    def oku(kareler, **_):
        if kareler[0].name.startswith("ref-"):
            return [(kareler[0], 0.95, "BAŞKA", DISARIDA)] if baska_okuma else []
        return [(kareler[-1], 0.95, "PLACEHOLDER", ICERIDE)]

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(["--bolum", str(bolum)]) == 2
    rapor = json.loads(capsys.readouterr().out)
    assert rapor["gecti"] is False
    assert rapor["hata"] == hata


def test_ocr11_konumsal_arayuz_ajanli_bolumu_reddeder(tmp_path, capsys):
    (tmp_path / ".ajan-kodu").touch()
    yollar = [str(tmp_path / ad) for ad in ("publish/final.mp4", "script/lines.json", "izinli.json", "kanal.json")]
    assert denetim.main([*yollar[:2], "--izinli", yollar[2], "--kanal", yollar[3]]) == 2
    assert "--bolum" in json.loads(capsys.readouterr().out)["hata"]


def test_ocr11_metin_icermeyen_logonun_okumasi_yalniz_referanstan_gecer():
    nedenler, _, _ = kutulu_denetim("", [("BID", ICERIDE)], [("BID", ICERIDE)], kimlik="kunye-isaret")
    assert not nedenler
    nedenler, _, _ = kutulu_denetim("", [("BID", ICERIDE)], [("BAŞKA", DISARIDA)], kimlik="kunye-isaret")
    assert [n["tur"] for n in nedenler] == ["onaysiz"]


def test_ocr11_kutu_payi_ve_yuzde_elli_esigi():
    kutu, = denetim.texts_kutulari(
        [{"id": "sig", "text": "PLAK", "x0": 214, "y0": 214, "x1": 386, "y1": 386}],
        {"w": 1000, "h": 1000}, None,
    )
    assert kutu.bolge == (0.2, 0.2, 0.4, 0.4)
    gruplar, disarida = denetim.kutulara_ayir([
        (0.95, "PLAK", (0.35, 0.2, 0.10, 0.10)),
        (0.95, "ONAYSIZ", (0.36, 0.2, 0.10, 0.10)),
    ], [kutu])
    assert gruplar == {"sig": [("PLAK", 0.95)]}
    assert [m for _, m, _ in disarida] == ["ONAYSIZ"]
