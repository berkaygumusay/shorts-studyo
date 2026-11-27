"""Yayın ekleri: sentetik videodan kapaklar, montaj zamanlarından SRT."""
import importlib.util
import json
import subprocess
from itertools import combinations

import pytest
from PIL import Image

from test_paket import BIN, KOK, ff, is_kur, paket_calistir, paket_ici


@pytest.fixture
def yayin_isi(tmp_path):
    J = is_kur(tmp_path / "ornek", anlatim=False)
    ff("-f", "lavfi", "-i", "color=black:s=360x640:r=30:d=2",
       "-f", "lavfi", "-i", "testsrc2=s=360x640:r=30:d=10",
       "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0", "-pix_fmt", "yuv420p",
       str(J / "cikti" / "x.mp4"))
    A = json.loads((J / "cekimler.json").read_text())
    A["ayar"].update(sure=12.0, kelimeler="kelimeler.json", anlatim_t=0.5,
                     altyazi={"en_cok_kelime": 3}, stil={"altyazi": {"en_cok_kelime": 2, "buyuk_harf": True}})
    (J / "cekimler.json").write_text(json.dumps(A))
    kelimeler = [
        {"word": "Dark", "start": 0.1, "end": 0.4},
        {"word": "rooms", "start": 0.5, "end": 0.7},
        {"word": "hide", "start": 0.75, "end": 0.95},
        {"word": "secrets.", "start": 1.1, "end": 1.3},
    ]
    (J / "kelimeler.json").write_text(json.dumps({"words": kelimeler}))
    return J, A["ayar"], kelimeler


def ekleri_uret(J, hedef):
    return subprocess.run(["uv", "run", "--offline", "--script", str(BIN / "yayin_paketi.py"), str(J), str(hedef)],
                          capture_output=True, text=True, check=True)


def test_tum_kareler_karanliksa_tek_kapak_yazilir(tmp_path):
    J = is_kur(tmp_path / "karanlik", anlatim=False)
    ff("-f", "lavfi", "-i", "color=black:s=360x640:r=30:d=2", "-pix_fmt", "yuv420p", str(J / "cikti" / "x.mp4"))
    hedef = tmp_path / "paket"
    hedef.mkdir()
    ekleri_uret(J, hedef)
    assert json.loads((hedef / "kapak" / "kapak.json").read_text())["adaylar"] == [
        {"sira": 1, "zaman": 0, "netlik": 0.0, "dosya": "kapak-1.jpg"},
    ]
    assert not (hedef / "karanlik.srt").exists()


def test_kapaklar_ve_srt_montajla_eslesir(yayin_isi, tmp_path):
    J, A, kelimeler = yayin_isi
    hedef = tmp_path / "paket"
    hedef.mkdir()
    ekleri_uret(J, hedef)
    kapak = hedef / "kapak"
    adaylar = json.loads((kapak / "kapak.json").read_text())["adaylar"]
    assert 2 <= len(adaylar) <= 6
    assert len(list(kapak.glob("*.jpg"))) == len(adaylar)
    assert [a["netlik"] for a in adaylar] == sorted((a["netlik"] for a in adaylar), reverse=True)
    assert all(abs(a["zaman"] - b["zaman"]) >= 2 for a, b in combinations(adaylar, 2))
    for n, aday in enumerate(adaylar, 1):
        assert aday["zaman"] >= 2
        assert aday["sira"] == n and aday["dosya"] == f"kapak-{n}.jpg"
        with Image.open(kapak / aday["dosya"]) as im:
            assert im.size == (1080, 1920) and im.format == "JPEG"

    spec = importlib.util.spec_from_file_location("kur", KOK / "montaj" / "kur.py")
    kur = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(kur)
    kur.stil_yukle(A, fontu_sabitle=False)
    cfg = {**A["altyazi"], **kur.STIL["altyazi"]}
    kaydirilmis = [dict(w, start=w["start"] + 0.5, end=w["end"] + 0.5) for w in kelimeler]
    parcalar = kur.altyazi_parcala(kaydirilmis, cfg, 12)
    satirlar = (hedef / "ornek.srt").read_text(encoding="utf-8").strip().split("\n\n")
    assert len(satirlar) == len(parcalar) == 2
    assert satirlar == [
        "1\n00:00:00,600 --> 00:00:01,250\nDARK ROOMS",
        "2\n00:00:01,250 --> 00:00:02,100\nHIDE SECRETS",
    ]


@pytest.mark.parametrize("kelimeli", [True, False])
def test_paket_yayin_eklerini_duyurur(yayin_isi, tmp_path, monkeypatch, kelimeli):
    J, _, _ = yayin_isi
    monkeypatch.setenv("UV_OFFLINE", "1")
    p = paket_calistir(J, tmp_path / "inceleme")
    if not kelimeli:
        (J / "kelimeler.json").write_text('{"words": []}')
        p = paket_calistir(J, tmp_path / "inceleme")
    bilgi = json.loads((p / "paket-bilgi.json").read_text())
    assert bilgi["kapak"] == json.loads((p / "kapak" / "kapak.json").read_text())["adaylar"]
    assert bilgi["srt"] == ("ornek.srt" if kelimeli else None)
    assert (p / "ornek.srt").is_file() == kelimeli
    yayin = (p / "YAYIN.md").read_text()
    assert f"- Kapak adayları: kapak/ ({len(bilgi['kapak'])})" in yayin
    assert ("- Altyazı: ornek.srt" in yayin) == kelimeli


def test_yayin_ekleri_duserse_mevcut_paket_gecerli(tmp_path, monkeypatch, capsys):
    J = is_kur(tmp_path / "ornek", anlatim=False)
    paket = paket_ici(monkeypatch, J, tmp_path / "inceleme")

    def ekler_duser(*_):
        raise OSError("kapak üretilemedi")

    monkeypatch.setattr(paket, "yayin_ekleri", ekler_duser)
    paket.main()
    c = capsys.readouterr()
    p = tmp_path / "inceleme" / "2026-01-02-ornek"
    assert c.out.splitlines()[0] == str(p)
    assert c.err.splitlines() == ["UYARI: yayın ekleri: kapak üretilemedi"]
    bilgi = json.loads((p / "paket-bilgi.json").read_text())
    assert (p / bilgi["video"]).is_file() and (p / bilgi["paylas"]).is_file()
    assert bilgi["kapak"] == [] and bilgi["srt"] is None
    assert "## Başlık önerileri" in (p / "YAYIN.md").read_text()
