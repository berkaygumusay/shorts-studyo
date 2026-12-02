import json
import subprocess
from pathlib import Path

import pytest

import ocr_metin_denetle as denetim


@pytest.fixture
def girdiler(tmp_path, monkeypatch):
    video = tmp_path / "final.mp4"
    (tmp_path / "cover.jpg").touch()
    lines = tmp_path / "lines.json"
    lines.write_text(json.dumps({
        "dur": 7, "fade": {"t0": 4, "t1": 5},
        "lines": [
            {"text": "Öykü başlar.", "t0": 0, "t1": 2},
            {"text": "Straße, ikinci kısım", "t0": 2, "t1": 4},
        ],
    }))
    izinli = tmp_path / "izinli.json"
    izinli.write_text(json.dumps(["KAPAK BAŞLIĞI", "Before It Drops", "İstanbul"]))
    cagrilar = []

    def kare(kaynak, zaman, hedef):
        cagrilar.append((kaynak.name, zaman))
        hedef.touch()

    monkeypatch.setattr(denetim, "kare_cikar", kare)
    return [str(video), str(lines), "--izinli", str(izinli)], cagrilar


def test_izinli_sozcukler_ve_ornek_zamanlari(girdiler, monkeypatch):
    argv, cagrilar = girdiler
    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler: [
        (resimler[0], 0.91, "ÖYKU\u0308 — BAŞLAR!"),
        (resimler[1], 0.5, "STRASSE ikinci kısım"),
        (resimler[2], 0.92, "kapak başlığı ISTANBUL"),
        (resimler[3], 0.9, "Before it Drops ©"),
        (resimler[2], 0.49, "bilinmeyen"),
    ])
    assert denetim.main(argv) == 0
    assert cagrilar == [("final.mp4", 1), ("final.mp4", 3), ("cover.jpg", 0), ("final.mp4", 6)]


def test_onaysiz_sozcuk_raporu(girdiler, monkeypatch, capsys):
    argv, _ = girdiler
    monkeypatch.setattr(denetim, "kareleri_oku", lambda resimler: [(resimler[1], 0.5, "İkinci: REKLAM! reklam")])
    assert denetim.main(argv) == 1
    assert json.loads(capsys.readouterr().out) == {"onaysiz": [{"t": 3, "metin": "İkinci: REKLAM! reklam"}]}


@pytest.mark.parametrize("okuma", [None, subprocess.TimeoutExpired("ocr", 120)])
def test_ocr_yapilamazsa_cikis_2(girdiler, monkeypatch, capsys, okuma):
    def oku(_):
        if isinstance(okuma, Exception):
            raise okuma
        return okuma

    monkeypatch.setattr(denetim, "kareleri_oku", oku)
    assert denetim.main(girdiler[0]) == 2
    assert "OCR yapılamadı" in capsys.readouterr().err


def test_bozuk_zamanlama_cikis_2(girdiler):
    argv, cagrilar = girdiler
    Path(argv[1]).write_text('{"dur": 7, "lines": [{"t0": 4, "t1": 2, "text": "örnek"}]}')
    assert denetim.main(argv) == 2
    assert cagrilar == []
