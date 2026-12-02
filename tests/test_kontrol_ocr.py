import subprocess
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

import kontrol


OCR_MADDESI = "Görüntüde kaba söz yok (OCR; gömülü kaynak altyazısı dahil)"
KARANLIK_MADDESI = "Karanlık bölüm (uyarı)"


@pytest.mark.parametrize("metinler,beklenen", [
    (["Scunthorpe", "dickens"], []),
    (["Holy shit... Am I back?"], ["shit"]),
    (["FUCKING", "fucking!"], ["fucking"]),
])
def test_kaba_soz_bul(metinler, beklenen):
    from ocr import kaba_soz_bul, kaba_soz_listesi

    assert kaba_soz_bul(metinler, kaba_soz_listesi()) == beklenen


def test_kaba_soz_listesi_yorum_ve_bos_satirlar(tmp_path):
    from ocr import kaba_soz_listesi

    yol = tmp_path / "liste.txt"
    yol.write_text("# yorum\n\n shit*  \n  # diğer yorum\ndick\n", encoding="utf-8")
    assert kaba_soz_listesi(yol) == ["shit*", "dick"]


@pytest.mark.parametrize("kip,durum,ayrinti", [
    ("bulundu", False, "shit @ 0.5, 1.0, 1.5, 2.0, 2.5 sn"),
    ("temiz", "UYARI", "düşük güvenle okundu: shit; kareler gözle bakılmalı"),  # 0,49 güvenli söz sessiz geçmez
    ("ikili-yok", "UYARI", "OCR yapılamadı: Vision ikilisi kullanılamıyor; kareler gözle bakılmalı"),
    ("zaman-asimi", "UYARI", "OCR yapılamadı: 120 sn zaman aşımı; kareler gözle bakılmalı"),
    ("hata", "UYARI", "OCR yapılamadı: OCR işlemi çıkış kodu 2; kareler gözle bakılmalı"),
])
def test_gorsel_maddeler_ocr_karari_ve_temizlik(monkeypatch, tmp_path, kip, durum, ayrinti):
    def kareleri_cikar(komut):
        assert "fps=2:start_time=0:round=up,scale=720:-2" in komut
        yol = Path(komut[-1]).parent
        assert tmp_path / "ocr" in yol.parents
        for i in range(8):
            Image.new("L", (8, 8), 128).save(komut[-1] % i)
        return subprocess.CompletedProcess(komut, 0)

    cagrilar = []

    def kareleri_oku(kareler):
        cagrilar.append(kareler)
        assert all(kare.is_file() for kare in kareler)
        if kip == "ikili-yok":
            return None
        if kip == "zaman-asimi":
            raise subprocess.TimeoutExpired("ocr", 120)
        if kip == "hata":
            raise subprocess.CalledProcessError(2, "ocr")
        satirlar = [(kareler[0], 0.49, "Shit")]
        if kip == "bulundu":
            satirlar += [(kare, 0.5, "Holy shit...") for kare in kareler[1:]]
            satirlar.append((kareler[1], 1.0, "SHIT!"))
        return satirlar

    monkeypatch.setattr(kontrol, "calis", kareleri_cikar)
    monkeypatch.setattr(kontrol, "kareleri_oku", kareleri_oku)
    maddeler = []
    kontrol.gorsel_maddeleri(tmp_path / "x.mp4", tmp_path, 4.0, lambda *madde: maddeler.append(madde))

    assert len(cagrilar) == 1 and len(cagrilar[0]) == 8
    assert maddeler == [(OCR_MADDESI, durum, ayrinti),
                        (KARANLIK_MADDESI, True, "karanlık kare %0.0, ilk 1 sn 0/2; aralıklar: yok")]
    assert not (tmp_path / "ocr").exists()


@pytest.mark.parametrize("adet,karanlik,sure,durum,ayrinti", [
    (20, [0], 10, True, "karanlık kare %5.0, ilk 1 sn 1/2; aralıklar: 0.0–0.5 sn"),
    (20, [3, 4, 19], 9.8, "UYARI", "karanlık kare %15.0, ilk 1 sn 0/2; aralıklar: 1.5–2.5 sn, 9.5–9.8 sn"),
    (40, [0, 1], 20, "UYARI", "karanlık kare %5.0, ilk 1 sn 2/2; aralıklar: 0.0–1.0 sn"),
    (16, [2, 4, 6, 8, 10, 12], 8, "UYARI",
     "karanlık kare %37.5, ilk 1 sn 0/2; aralıklar: 1.0–1.5 sn, 2.0–2.5 sn, 3.0–3.5 sn, 4.0–4.5 sn, 5.0–5.5 sn"),
])
def test_karanlik_maddesi(tmp_path, adet, karanlik, sure, durum, ayrinti):
    kareler = [tmp_path / f"{i}.png" for i in range(adet)]
    for i, yol in enumerate(kareler):
        Image.fromarray(np.full((8, 8), 34 if i in karanlik else 35, dtype=np.uint8)).save(yol)
    assert kontrol.karanlik_maddesi(kareler, sure) == (durum, ayrinti)


def test_gercek_liste_ocr_yanlis_okumasini_eslesmez():
    from ocr import kaba_soz_bul, kaba_soz_listesi
    # Vision 540 px'te "SWITCHGEAR"ı "SHITCHEAR" okudu; liste önek eşlemesiyle bunu yakalamamalı
    assert kaba_soz_bul(["KOCH SHITCHEAR GROUP POWER"], kaba_soz_listesi()) == []
    assert kaba_soz_bul(["Kent Paul: What the fuckin' hell?"], kaba_soz_listesi()) != []


def test_bos_liste_ve_dusuk_guven_uyari(monkeypatch, tmp_path):
    import kontrol
    kare = tmp_path / "000000.jpg"
    kare.write_bytes(b"")
    monkeypatch.setattr(kontrol, "kaba_soz_listesi", lambda: [])
    monkeypatch.setattr(kontrol, "kareleri_oku", lambda k: [(kare, 1.0, "Holy shit")])
    assert kontrol.ocr_maddesi([kare])[0] == "UYARI"
    monkeypatch.setattr(kontrol, "kaba_soz_listesi", lambda: ["shit"])
    monkeypatch.setattr(kontrol, "kareleri_oku", lambda k: [(kare, 0.3, "Holy shit")])
    durum, ayrinti = kontrol.ocr_maddesi([kare])
    assert durum == "UYARI" and "düşük güven" in ayrinti

@pytest.mark.parametrize("metin,beklenen", [("SWITCHGEAR", True), ("Holy shit", False)])
def test_k3_kenar_disindaki_kutu_yuzunden_uyariya_dusmez(monkeypatch, tmp_path, metin, beklenen):
    import ocr

    kare = tmp_path / "000000.jpg"
    sonuc = subprocess.CompletedProcess([], 0, f"{kare}\t0.9\t-0.05\t0.2\t0.3\t0.4\t{metin}\n".encode())
    monkeypatch.setattr(ocr, "ocr_ikili", lambda: tmp_path / "ocr")
    monkeypatch.setattr(ocr.subprocess, "run", lambda *_, **__: sonuc)
    assert kontrol.ocr_maddesi([kare])[0] is beklenen
