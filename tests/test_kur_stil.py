"""Hazır altyazı stilleri, kelime vurgusu ve döngü kapanışı."""
import io
import json
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from test_kur_parca import is_dizini, kur, kur_modul  # noqa: F401 - pytest fixture'ları


@pytest.fixture
def altyazili_is(is_dizini):
    tablo_yolu = is_dizini / "cekimler.json"
    tablo = json.loads(tablo_yolu.read_text())
    tablo["ayar"].update(kelimeler="kelimeler.json", altyazi={"birlestir": []})
    tablo_yolu.write_text(json.dumps(tablo))
    (is_dizini / "kelimeler.json").write_text(json.dumps({"words": [
        {"word": "One", "start": 0.2, "end": 0.46},
        {"word": "Moon!", "start": 0.65, "end": 0.9},
        {"word": "Echo", "start": 1.3, "end": 1.7},
    ]}))
    return is_dizini


def ayari_degistir(dizin, **degisiklik):
    yol = dizin / "cekimler.json"
    tablo = json.loads(yol.read_text())
    tablo["ayar"].update(degisiklik)
    yol.write_text(json.dumps(tablo))


def pngler(dizin, zamanlar):
    sonuc = kur(dizin, "--kare", zamanlar)
    assert sonuc.returncode == 0, sonuc.stderr
    return [(dizin / "kontrol" / f"kare_{float(t):06.2f}.png").read_bytes() for t in zamanlar.split(",")]


def pikseller(png):
    with Image.open(io.BytesIO(png)) as im:
        return np.array(im.convert("RGB"))


def tek_satir_hata(sonuc):
    assert sonuc.returncode == 1, sonuc.stderr
    assert "Traceback" not in sonuc.stderr
    satirlar = sonuc.stderr.splitlines()
    assert len(satirlar) == 1, sonuc.stderr
    return satirlar[0]


def test_klasik_ve_hazirsiz_ayni(altyazili_is):
    hazirsiz = pngler(altyazili_is, "0.5,1.5")
    ayari_degistir(altyazili_is, stil_hazir="klasik")
    assert pngler(altyazili_is, "0.5,1.5") == hazirsiz


def test_hazir_ayar_gorunumu_degistirir(altyazili_is):
    ayari_degistir(altyazili_is, stil_hazir="klasik")
    klasik, = pngler(altyazili_is, "0.5")
    ayari_degistir(altyazili_is, stil_hazir="temiz")
    temiz, = pngler(altyazili_is, "0.5")
    ayari_degistir(altyazili_is, stil_hazir="sinema")
    sinema, = pngler(altyazili_is, "0.5")
    assert temiz != klasik and sinema != klasik

    ayari_degistir(altyazili_is, altyazi=None)
    zemin, = pngler(altyazili_is, "0.5")
    fark = np.any(pikseller(sinema) != pikseller(zemin), axis=2)
    assert np.count_nonzero(fark[1430:1570]) > 100
    assert not fark[1250:1390].any()


def test_bilinmeyen_hazir(is_dizini):
    ayari_degistir(is_dizini, stil_hazir="yok")
    ileti = tek_satir_hata(kur(is_dizini, "--kare", "0.5"))
    assert ileti.startswith("bilinmeyen stil hazır ayarı: yok (var olanlar: ")
    assert all(ad in ileti for ad in ("klasik", "temiz", "sinema", "vurgulu"))


def test_vurgu_kelimesi_renkli(altyazili_is):
    vurgu_rengi = [237, 21, 149]
    ayari_degistir(altyazili_is, stil={"altyazi": {"vurgu_renk": vurgu_rengi, "vurgu_olcek": 1.25}})
    normal, = pngler(altyazili_is, "0.5")
    ayari_degistir(altyazili_is, altyazi={"vurgu": ["(mOoN?)"]})
    vurgulu, etkin = pngler(altyazili_is, "0.5,0.8")
    # İlk sözcük solda, henüz söylenmeyen MOON! satırın sağ yarısında.
    def kelime_kutusu(png):
        return pikseller(png)[1240:1400, 540:900]

    assert np.count_nonzero(np.all(kelime_kutusu(vurgulu) == vurgu_rengi, axis=2)) > 100
    assert not np.all(kelime_kutusu(normal) == vurgu_rengi, axis=2).any()
    assert not np.all(kelime_kutusu(etkin) == vurgu_rengi, axis=2).any()


@pytest.mark.parametrize("vurgu", ["moon", ["moon"] * 13, ["moon", 4]])
def test_gecersiz_vurgu_tek_satir(is_dizini, vurgu):
    ayari_degistir(is_dizini, altyazi={"vurgu": vurgu})
    assert "altyazi.vurgu" in tek_satir_hata(kur(is_dizini, "--kare", "0.5"))


def test_dongu_son_kare_ilk_kareye_yakin(is_dizini):
    zamanlar = f"0,2.4,{89 / 30}"
    ilk, once, son = pngler(is_dizini, zamanlar)
    ayari_degistir(is_dizini, dongu={"sure": 0.5})
    dongu_ilk, dongu_once, dongu_son = pngler(is_dizini, zamanlar)
    assert (dongu_ilk, dongu_once) == (ilk, once)
    ilk_pikseller = pikseller(ilk).astype(np.int16)
    fark = np.abs(pikseller(son) - ilk_pikseller).mean()
    assert np.abs(pikseller(dongu_son) - ilk_pikseller).mean() < fark / 2


def test_dongu_aralik_disi(is_dizini):
    ayari_degistir(is_dizini, dongu={"sure": 2})
    assert "dongu.sure" in tek_satir_hata(kur(is_dizini, "--kare", "0.5"))


def test_dongu_parca_anahtari_ilk_cekime_bagli(is_dizini, kur_modul):
    ayari_degistir(is_dizini, dongu={"sure": 0.5})
    yol = is_dizini / "cekimler.json"
    a = SimpleNamespace(tablo=yol, kare=None, bas=0, son=None, taslak=False, crf=17)

    def anahtarlar():
        baglam = kur_modul.hazirla(a)
        _, araliklar = kur_modul.kare_araliklari(0, baglam.sure, baglam.fps, baglam.cekim_index)
        kimlikler = {}
        ortak = kur_modul.parca_ortagi(baglam, kimlikler)
        return [p.dosya.stem for p in kur_modul.parcalari_planla(baglam, araliklar, is_dizini, kimlikler, ortak)]

    once = anahtarlar()
    tablo = json.loads(yol.read_text())
    tablo["cekimler"][0]["parlaklik"] = 0.8
    yol.write_text(json.dumps(tablo))
    sonra = anahtarlar()
    assert [j for j, (eski, yeni) in enumerate(zip(once, sonra)) if eski != yeni] == [0, 3]
