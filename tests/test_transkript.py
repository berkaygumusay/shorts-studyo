import importlib.util
import json
import subprocess
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace

import pytest


@pytest.fixture
def transkript(monkeypatch):
    kurulumlar = []
    whisper = ModuleType("faster_whisper")

    class SahteModel:
        def __init__(self, model, *, device, **secenekler):
            kurulumlar.append(device)
            self.cihaz = device

        def transcribe(self, ses, **secenekler):
            def segmentler():
                if self.cihaz == "cuda":
                    raise RuntimeError("sahte CUDA hatası")
                yield SimpleNamespace(start=0.0, end=1.0, text=" hello", words=[
                    SimpleNamespace(word=" hello", start=0.0, end=1.0)])

            return segmentler(), None

    def sahte_ffmpeg(komut, *, capture_output):
        kaynak = Path(komut[komut.index("-i") + 1])
        if kaynak.stem == "bozuk":
            return subprocess.CompletedProcess(komut, 1, b"", b"ses yok")
        return subprocess.CompletedProcess(komut, 0, bytes(4 * 16000), b"")

    whisper.WhisperModel = SahteModel
    monkeypatch.setitem(sys.modules, "faster_whisper", whisper)
    monkeypatch.setenv("GTA6_CUDA_HAZIR", "1")
    monkeypatch.setenv("GTA6_WHISPER_CPU", "1")
    monkeypatch.delenv("GTA6_WHISPER_MODEL", raising=False)
    dosya = Path(__file__).resolve().parents[1] / "bin" / "transkript.py"
    spec = importlib.util.spec_from_file_location("transkript_test", dosya)
    modul = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modul)
    monkeypatch.setattr(modul, "subprocess", SimpleNamespace(run=sahte_ffmpeg))
    return modul, kurulumlar


@pytest.mark.parametrize("cuda", [False, True])
def test_transkript_coklu_model_yeniden_yuklenmez(transkript, monkeypatch, tmp_path, capsys, cuda):
    modul, kurulumlar = transkript
    if cuda:
        monkeypatch.delenv("GTA6_WHISPER_CPU")
    monkeypatch.setattr(sys, "argv", ["transkript.py", "bir.mp4", "iki.mp4", "--out", str(tmp_path)])
    modul.main()
    assert kurulumlar == (["cuda", "cpu"] if cuda else ["cpu"])
    assert [json.loads(satir)["cikti"] for satir in capsys.readouterr().out.splitlines()] == [
        str(tmp_path / "bir"), str(tmp_path / "iki")]
    for ad in ("bir", "iki"):
        veri = json.loads((tmp_path / f"{ad}.json").read_text())
        assert veri["text"] == "hello"
        assert (veri["model"], veri["cihaz"]) == ("small", "cpu")


def test_transkript_json_model_ve_cuda(transkript, monkeypatch, tmp_path):
    modul, _ = transkript
    monkeypatch.delenv("GTA6_WHISPER_CPU")
    monkeypatch.setenv("GTA6_WHISPER_MODEL", "medium")
    yuklenenler = []

    def sahte_model(ad, *, device, **_):
        yuklenenler.append((ad, device))
        return SimpleNamespace(transcribe=lambda *a, **kw: (iter(()), None))

    monkeypatch.setattr(modul, "WhisperModel", sahte_model)
    monkeypatch.setattr(sys, "argv", ["transkript.py", "bir.mp4", "--out", str(tmp_path)])
    modul.main()
    veri = json.loads((tmp_path / "bir.json").read_text())
    assert yuklenenler == [("medium", "cuda")]
    assert (veri["model"], veri["cihaz"]) == yuklenenler[0]


def test_transkript_ses_hatasinda_diger_girdiler_cozulur(transkript, monkeypatch, tmp_path, capsys):
    modul, kurulumlar = transkript
    monkeypatch.setattr(sys, "argv", ["transkript.py", "bozuk.mp4", "iyi.mp4", "--out", str(tmp_path)])
    with pytest.raises(SystemExit) as hata:
        modul.main()
    assert hata.value.code == 1
    cikti = capsys.readouterr()
    assert "ffmpeg sesi çıkaramadı" in cikti.err and "ses yok" in cikti.err
    assert json.loads(cikti.out)["cikti"] == str(tmp_path / "iyi")
    assert not (tmp_path / "bozuk.json").exists() and (tmp_path / "iyi.json").exists()
    assert kurulumlar == ["cpu"]


def test_transkript_tek_girdide_stdout_ayni(transkript, monkeypatch, tmp_path, capsys):
    modul, kurulumlar = transkript
    monkeypatch.setattr(sys, "argv", ["transkript.py", "tek.mp4", "--out", str(tmp_path), "--dil", "en"])
    modul.main()
    assert capsys.readouterr().out == f'{{"cikti": "{tmp_path / "tek"}", "cihaz": "cpu", "kelime": 1}}\n'
    assert kurulumlar == ["cpu"]
