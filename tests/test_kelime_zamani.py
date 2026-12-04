"""Cartesia kelime zamanları. Ağ ve gerçek Anahtar Zinciri kullanılmaz."""
import base64
import hashlib
import http.client
import io
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path
from types import SimpleNamespace

import pytest

DEPO = Path(__file__).resolve().parents[1]
BIN = DEPO / "bin"
SR = 44100
DONE = {"type": "done", "done": True, "status_code": 206}
HATA = {"type": "error", "done": True, "status_code": 500, "title": "Internal Error",
        "message": "Stream interrupted", "request_id": "sentetik"}
WORDS = [{"word": "Hello", "start": 0.2, "end": 0.4}, {"word": "there.", "start": 0.5, "end": 0.8}]


def sse(*olaylar):
    return io.BytesIO("".join(f"data: {json.dumps(o)}\r\n\r\n" for o in olaylar).encode())


def zamanlar(*kelimeler):
    return {"type": "timestamps", "done": False, "status_code": 206, "context_id": "sentetik",
            "word_timestamps": {hedef: [k[alan] for k in kelimeler]
                                for hedef, alan in (("words", "word"), ("start", "start"), ("end", "end"))}}


def chunk(pcm):
    return {"type": "chunk", "done": False, "status_code": 206, "context_id": "sentetik",
            "step_time": 0.01, "data": base64.b64encode(pcm).decode()}


def sinus(sr, hz, sure):
    return b"".join(struct.pack("<h", round(12000 * math.sin(2 * math.pi * hz * i / sr)))
                    for i in range(round(sr * sure)))


def pcm_ornegi():
    return b"\0\0" * (SR // 5) + sinus(SR, 440, 0.8)


def sha(yol):
    return hashlib.sha256(yol.read_bytes()).hexdigest()


def calis(*cmd, **kwargs):
    return subprocess.run([str(c) for c in cmd], capture_output=True, timeout=30, **kwargs)


@pytest.fixture
def cartesia(monkeypatch):
    monkeypatch.syspath_prepend(str(BIN))
    import tts_cartesia
    return tts_cartesia


def test_sse_ayristirici_birikimli_ve_artimli(cartesia):
    ilk, son = WORDS
    ses = chunk(b"\x00\x10")
    for ikinci in (zamanlar(ilk, son), zamanlar(son)):
        _, kelimeler = cartesia.sse_ayristir(sse(ses, zamanlar(ilk), ikinci, DONE))
        assert kelimeler == WORDS
    _, kelimeler = cartesia.sse_ayristir(sse(ses, zamanlar(son), zamanlar(ilk), DONE))
    assert kelimeler == WORDS
    with pytest.raises(SystemExit, match="Cartesia SSE hatası: Internal Error: Stream interrupted.*ücret"):
        cartesia.sse_ayristir(sse(zamanlar(ilk), HATA))
    with pytest.raises(SystemExit, match="Cartesia SSE hatası: .*done.*ücret"):
        cartesia.sse_ayristir(sse(zamanlar(ilk)))


def test_sse_pcm_birlestirme(cartesia):
    pcm, kelimeler = cartesia.sse_ayristir(
        sse(chunk(b"\x00\x10"), zamanlar(*WORDS), chunk(b"\x20\x30\x40\x50"), DONE))
    assert len(pcm) == 6
    assert pcm == b"\x00\x10\x20\x30\x40\x50"
    assert kelimeler == WORDS


def test_sse_type_olmayan_olay_ve_son_bos_satir(cartesia, capsys):
    akis = sse({"status_code": 206}, chunk(b"\x00\x10"), zamanlar(*WORDS), DONE)
    assert cartesia.sse_ayristir(io.BytesIO(akis.getvalue().rstrip(b"\r\n"))) == (b"\x00\x10", WORDS)
    assert not capsys.readouterr().err


def test_sse_son_ses_olayi_bos_satir_olmadan_islenir(cartesia):
    akis = sse(chunk(b"\x00\x10"))
    with pytest.raises(cartesia.EksikSse, match="done olayı gelmeden akış sona erdi") as hata:
        cartesia.sse_ayristir(io.BytesIO(akis.getvalue().rstrip(b"\r\n")))
    assert hata.value.pcm == b"\x00\x10"


def test_sse_kopmadan_onceki_son_ses_satiri_islenir(cartesia):
    def kopuk_akis():
        yield sse(chunk(b"\x00\x10")).getvalue().rstrip(b"\r\n") + b"\r\n"
        raise ConnectionResetError("sentetik kopma")

    with pytest.raises(cartesia.EksikSse, match="Bağlantı kesildi: sentetik kopma") as hata:
        cartesia.sse_ayristir(kopuk_akis())
    assert hata.value.pcm == b"\x00\x10"


def test_sse_done_sonrasinda_kesilen_http_govdesi(cartesia):
    govde = sse(chunk(b"\x00\x10"), DONE).getvalue()
    baslik = f"HTTP/1.1 200 OK\r\nContent-Length: {len(govde) + 16}\r\n\r\n".encode()
    soket = SimpleNamespace(makefile=lambda *_: io.BytesIO(baslik + govde))
    with http.client.HTTPResponse(soket) as akis:
        akis.begin()
        with pytest.raises(cartesia.EksikSse, match="Bağlantı kesildi: IncompleteRead") as hata:
            cartesia.sse_ayristir(akis)
    assert hata.value.pcm == b"\x00\x10"


@pytest.mark.parametrize("son", [
    ({"type": "timestamps"}, DONE),
    ({"type": "timestamps", "word_timestamps": {"words": "x", "start": [0], "end": [1]}}, DONE),
])
def test_sse_zamanlar_gecersizse_ses_saklanir(cartesia, tts_isi, monkeypatch, capsys, son):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    pcm = pcm_ornegi()
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm), zamanlar(*WORDS), *son])
    cartesia.main()
    assert (tts_isi / "ham.mp3").read_bytes() == cartesia.pcm_mp3(pcm)
    assert not (tts_isi / "ham.kelimeler.json").exists()
    assert "UYARI: Cartesia kelime zamanları okunamadı; whisper kullanılacak" in capsys.readouterr().err
    cartesia.main()
    assert len(cagrilar) == 1


def test_mp3_gapless(cartesia, tmp_path):
    pcm = pcm_ornegi()
    mp3 = tmp_path / "ham.mp3"
    mp3.write_bytes(cartesia.pcm_mp3(pcm))
    r = calis("ffmpeg", "-v", "error", "-i", mp3, "-f", "s16le", "-")
    assert r.returncode == 0, r.stderr
    assert abs(len(r.stdout) - len(pcm)) / (2 * SR) <= 0.001

    def ilk_ses(veri):
        return next(i for i, (x,) in enumerate(struct.iter_unpack("<h", veri)) if abs(x) >= 328)

    assert abs(ilk_ses(r.stdout) - ilk_ses(pcm)) / SR <= 0.002


@pytest.fixture
def tts_isi(cartesia, monkeypatch, tmp_path):
    monkeypatch.delenv("CARTESIA_API_KEY", raising=False)
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    security = sahte / "security"
    security.write_text('#!/bin/sh\ntouch "$SAHTE_SECURITY_IZ"\nexit 1\n')
    security.chmod(0o755)
    iz = tmp_path / "security_cagrildi"
    monkeypatch.setenv("SAHTE_SECURITY_IZ", str(iz))
    monkeypatch.setenv("PATH", f"{sahte}{os.pathsep}{os.environ['PATH']}")
    monkeypatch.setattr(cartesia, "api_key", lambda: "sentetik")
    monkeypatch.setenv("MOTOR_ISLER", str(tmp_path / "isler"))
    monkeypatch.setattr(sys, "argv", ["tts_cartesia.py", "is1", "--voice", "v", "--model", "m",
                                     "--speed", "1.0", "--emotion", "e"])
    j = tmp_path / "isler" / "is1"
    ham = j / "ses" / "anlatim"
    ham.mkdir(parents=True)
    (j / "metin.txt").write_text("Hello there.\n")
    yield ham
    assert not iz.exists()


def sahte_sunucu(cartesia, monkeypatch, olaylar, *, ham_son=b"", kopuk=False):
    cagrilar = []

    class KopukAkis(io.BytesIO):
        def __iter__(self):
            yield from iter(self.readline, b"")
            raise ConnectionResetError("sentetik kopma")

    def urlopen(istek, timeout):
        cagrilar.append((istek, timeout))
        baytlar = sse(*olaylar).getvalue() + ham_son
        return KopukAkis(baytlar) if kopuk else io.BytesIO(baytlar)

    monkeypatch.setattr(cartesia.urllib.request, "urlopen", urlopen)
    return cagrilar


def test_tts_sse_akisi_sahte_sunucu(cartesia, tts_isi, monkeypatch, capsys):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "0")
    monkeypatch.setitem(cartesia.AYAR, "kelime_zamani", True)
    pcm = pcm_ornegi()
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm[:40000]), zamanlar(*WORDS), chunk(pcm[40000:]), DONE])
    cartesia.main()
    assert len(cagrilar) == 1
    istek, timeout = cagrilar[0]
    assert timeout == 180 and istek.get_method() == "POST"
    assert istek.full_url == "https://api.cartesia.ai/tts/sse"
    assert {k.lower(): v for k, v in istek.header_items()} == {
        "accept": "text/event-stream", "authorization": "Bearer sentetik",
        "cartesia-version": "2026-08-14", "content-type": "application/json",
    }
    assert json.loads(istek.data) == {
        "model_id": "m", "transcript": "Hello there.", "voice": {"mode": "id", "id": "v"}, "language": "en",
        "output_format": {"container": "raw", "encoding": "pcm_s16le", "sample_rate": 44100},
        "add_timestamps": True, "generation_config": {"speed": 1.0, "emotion": "e"},
    }
    ozet = sha(tts_isi / "ham.mp3")
    assert json.loads((tts_isi / "ham.kelimeler.json").read_text()) == {
        "kaynak": "cartesia", "mp3_sha256": ozet, "words": WORDS,
    }
    assert json.loads((tts_isi / "ham.json").read_text())["mp3_sha256"] == ozet
    assert sorted(p.name for p in tts_isi.iterdir()) == ["ham.json", "ham.kelimeler.json", "ham.mp3"]
    cartesia.main()
    assert len(cagrilar) == 1
    assert "önbellekte" in capsys.readouterr().out


def test_bayrak_acik_eski_ses_yeniden_odenmez(cartesia, tts_isi, monkeypatch, capsys):
    monkeypatch.setitem(cartesia.AYAR, "kelime_zamani", False)
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    eski = tts_isi / "ham.mp3"
    eski.write_bytes(b"eski ses")
    (tts_isi / "ham.json").write_text(json.dumps({
        "metin_sha": hashlib.sha256(b"Hello there.").hexdigest()[:16], "ses": "v", "model": "m",
        "speed": 1.0, "emotion": "e", "mp3_sha256": sha(eski),
    }))
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [HATA])
    cartesia.main()
    assert not cagrilar
    assert "kelime zamanı yok: whisper kullanılacak" in capsys.readouterr().err
    assert eski.read_bytes() == b"eski ses"
    assert not (tts_isi / "ham.kelimeler.json").exists()


def test_sse_pcm_yoksa_bugunku_hata_ve_eski_dosyalar_korunur(cartesia, tts_isi, monkeypatch):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    monkeypatch.setattr(sys, "argv", [*sys.argv, "--force"])
    once = {"ham.mp3": b"eski ses", "ham.kelimeler.json": b"eski kelimeler", "ham.json": b"eski meta"}
    for ad, veri in once.items():
        (tts_isi / ad).write_bytes(veri)
    for olaylar, hata in (
        ([HATA], "Cartesia SSE hatası: Internal Error: Stream interrupted"),
        ([{"type": "chunk", "data": "!"}, DONE], "Cartesia SSE hatası: Geçersiz olay"),
    ):
        cagrilar = sahte_sunucu(cartesia, monkeypatch, olaylar)
        with pytest.raises(SystemExit, match=hata):
            cartesia.main()
        assert len(cagrilar) == 1
        assert {p.name: p.read_bytes() for p in tts_isi.iterdir()} == once


@pytest.mark.parametrize("eski_var", [False, True])
@pytest.mark.parametrize("son, ham_son, kopuk, neden", [
    ((), b"", False, "Eksik akış: done olayı gelmeden akış sona erdi"),
    ((HATA, DONE), b"", False, "Internal Error: Stream interrupted"),
    ((DONE, HATA), b"", False, "Internal Error: Stream interrupted"),
    ((), b'event: chunk\r\ndata: {bozuk\r\n\r\ndata: {"type":"done"}\r\n\r\n', False, "Geçersiz olay:"),
    (({"type": "chunk", "data": "!"}, DONE), b"", False, "Geçersiz olay:"),
    ((), b"", True, "Bağlantı kesildi: sentetik kopma"),
    ((DONE,), b"", True, "Bağlantı kesildi: sentetik kopma"),
])
def test_eksik_sse_sesi_ayri_kaydedilir(cartesia, tts_isi, monkeypatch, capsys, eski_var, son, ham_son, kopuk, neden):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    once = {}
    if eski_var:
        monkeypatch.setattr(sys, "argv", [*sys.argv, "--force"])
        once = {"ham.mp3": b"eski ses", "ham.json": b"eski meta", "ham.kelimeler.json": b"eski kelimeler",
                "ham.uretiliyor": b"eski iz"}
        for ad, veri in once.items():
            (tts_isi / ad).write_bytes(veri)
    pcm = pcm_ornegi()
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm), zamanlar(*WORDS), *son], ham_son=ham_son, kopuk=kopuk)
    with pytest.raises(SystemExit) as hata:
        cartesia.main()
    assert hata.value.code == 1
    assert len(cagrilar) == 1
    eksik = tts_isi / "ham.eksik.mp3"
    assert eksik.read_bytes() == cartesia.pcm_mp3(pcm)
    assert {p.name: p.read_bytes() for p in tts_isi.iterdir() if p != eksik} == once
    stderr = capsys.readouterr().err
    assert stderr.startswith(f"hata: Cartesia akışı yarım kaldı ({neden}")
    assert stderr.endswith("); ödenmiş kısmi ses ham.eksik.mp3'te, ham.mp3 değişmedi\n")


def test_eksik_ses_varsa_tekrar_ucret_odenmez(cartesia, tts_isi, monkeypatch):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm_ornegi())])
    with pytest.raises(SystemExit) as hata:
        cartesia.main()
    assert hata.value.code == 1
    eksik = tts_isi / "ham.eksik.mp3"
    once = eksik.read_bytes()
    with pytest.raises(SystemExit, match=r"ham\.eksik\.mp3"):
        cartesia.main()
    assert len(cagrilar) == 1
    assert eksik.read_bytes() == once


def test_eksik_ses_varsa_force_yeniden_senteze_izin_verir(cartesia, tts_isi, monkeypatch):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    eksik = tts_isi / "ham.eksik.mp3"
    eksik.write_bytes(b"onceki kismi ses")
    ham = tts_isi / "ham.mp3"
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm_ornegi()), zamanlar(*WORDS), DONE])

    with pytest.raises(SystemExit, match="--force") as hata:
        cartesia.main()
    assert hata.value.code != 0
    assert len(cagrilar) == 0
    assert not ham.exists()

    monkeypatch.setattr(sys, "argv", [*sys.argv, "--force"])
    cartesia.main()
    assert len(cagrilar) == 1
    assert ham.read_bytes()
    assert eksik.read_bytes() == b"onceki kismi ses"


def test_kelime_dosyasi_yazilamadan_kesilirse_ucretsiz_tamamlanir(cartesia, tts_isi, monkeypatch, capsys):
    monkeypatch.setenv("GTA6_KELIME_ZAMANI", "1")
    cagrilar = sahte_sunucu(cartesia, monkeypatch, [chunk(pcm_ornegi()), zamanlar(*WORDS), DONE])
    replace = os.replace

    def kesil(kaynak, hedef):
        if Path(hedef).name == "ham.kelimeler.json":
            raise OSError("disk dolu")
        replace(kaynak, hedef)

    with monkeypatch.context() as m:
        m.setattr(os, "replace", kesil)
        with pytest.raises(OSError, match="disk dolu"):
            cartesia.main()
    assert sorted(p.name for p in tts_isi.iterdir()) == ["ham.mp3", "ham.uretiliyor"]
    cartesia.main()
    assert len(cagrilar) == 1
    assert sorted(p.name for p in tts_isi.iterdir()) == ["ham.json", "ham.mp3"]
    assert json.loads((tts_isi / "ham.json").read_text())["mp3_sha256"] == sha(tts_isi / "ham.mp3")
    assert "kelime zamanı yok: whisper kullanılacak" in capsys.readouterr().err


@pytest.fixture
def ses_girdisi(tmp_path):
    sr = 48000
    yari = b"\0\0" * (sr // 2)
    pcm = yari + sinus(sr, 300, 1) + yari * 2 + sinus(sr, 500, 1) + yari
    girdi = tmp_path / "ham.wav"
    with wave.open(str(girdi), "wb") as wav:
        wav.setparams((1, 2, sr, 0, "NONE", "not compressed"))
        wav.writeframes(pcm)
    return girdi, pcm


def test_esleme_ve_kelime_esle(tmp_path, ses_girdisi):
    girdi, _ = ses_girdisi
    esleme, wav, metin = (tmp_path / ad for ad in ("esleme.json", "sik.wav", "metin.txt"))
    metin.write_text("one two three")
    r = calis(sys.executable, BIN / "sesi_sik.py", girdi, wav, "--esleme", esleme, "--metin", metin)
    assert r.returncode == 0, r.stderr
    veri = json.loads(esleme.read_text())
    assert veri["girdi_sha256"] == sha(girdi) and veri["cikti_sha256"] == sha(wav) and veri["sr"] == 48000
    assert veri["parcalar"] == [[0, 0.025, 0], [0.475, 1.61, 0.025],
                              [2.39, 3.525, 1.16], [3.975, 4, 2.295]]
    assert veri["tempo"] == 1.15

    kelimeler, cikti = tmp_path / "kelimeler.json", tmp_path / "anlatim.json"
    yan = {"kaynak": "cartesia", "mp3_sha256": sha(girdi), "kayma": 0.05, "words": [
        {"word": "one", "start": 0.65, "end": 0.85}, {"word": "two", "start": 2.0, "end": 2.1},
        {"word": "three", "start": 2.75, "end": 3.05},
    ]}
    kelimeler.write_text(json.dumps(yan))
    komut = (sys.executable, BIN / "kelime_esle.py", kelimeler, esleme, girdi, cikti)
    r = calis(*komut)
    assert r.returncode == 0, r.stderr
    sonuc = json.loads(cikti.read_text())
    assert sonuc["duration"] == veri["cikti_sn"] == pytest.approx(2.0, abs=0.07)
    assert sonuc["language"] == "en" and sonuc["text"] == "one two three" and sonuc["kaynak"] == "cartesia"
    ilk, ara, son = sonuc["words"]
    assert [k["word"] for k in sonuc["words"]] == ["one", "two", "three"]
    assert (ilk["start"], ilk["end"]) == pytest.approx((0.130, 0.304), abs=0.01)
    assert (ara["start"], ara["end"]) == pytest.approx((1.009, 1.009), abs=0.01)
    assert ara["start"] == ara["end"]
    assert (son["start"], son["end"]) == pytest.approx((1.278, 1.539), abs=0.01)
    assert sonuc["segments"] == [{"id": 0, "start": ilk["start"], "end": son["end"], "text": sonuc["text"]}]
    once = cikti.read_bytes()
    for yol, data, alan in ((kelimeler, yan, "mp3_sha256"), (esleme, veri, "girdi_sha256")):
        yol.write_text(json.dumps({**data, alan: "0" * 64}))
        r = calis(*komut)
        assert r.returncode == 2 and alan.encode() in r.stderr
        assert cikti.read_bytes() == once
        yol.write_text(json.dumps(data))
    r = calis(*komut, wav)
    assert r.returncode == 0, r.stderr
    wav.write_bytes(wav.read_bytes() + b"degisti")
    r = calis(*komut, wav)
    assert r.returncode == 2 and b"cikti_sha256" in r.stderr
    assert cikti.read_bytes() == once


def test_sesi_sik_eslemesiz_ayni(tmp_path, ses_girdisi):
    girdi, pcm = ses_girdisi
    cikti, beklenen, eslemeli = (tmp_path / ad for ad in ("sik.wav", "beklenen.wav", "eslemeli.wav"))
    komut = (sys.executable, BIN / "sesi_sik.py", girdi)
    eski_esleme = cikti.with_suffix(".esleme.json")
    eski_esleme.write_text('{"eski": true}')
    r = calis(*komut, cikti)
    assert r.returncode == 0, r.stderr
    assert not eski_esleme.exists()
    assert r.stdout == b'{"girdi_sn": 4.0, "kisaltilan_sn": 1.68, "tempo": 1.0, "cikti_sn": 2.32, "kelime": null, "wps": null}\n'
    # İlk/son boşluğun iki ucunda 25 ms, ortadaki boşluğun iki ucunda 110 ms kalır.
    kesilmis = pcm[:2400] + pcm[45600:154560] + pcm[229440:338400] + pcm[381600:]
    referans = calis("ffmpeg", "-v", "error", "-f", "s16le", "-ar", "48000", "-ac", "1", "-i", "-",
                     "-c:a", "pcm_s24le", beklenen, input=kesilmis)
    assert referans.returncode == 0, referans.stderr
    assert cikti.read_bytes() == beklenen.read_bytes()
    e = calis(*komut, eslemeli, "--esleme", tmp_path / "esleme.json")
    assert e.returncode == 0, e.stderr
    assert e.stdout == r.stdout and eslemeli.read_bytes() == cikti.read_bytes()


def test_motor_zaman_bayrak_kapali_whisper(tmp_path):
    kok = tmp_path / "isler"
    j = kok / "is1"
    ham = j / "ses" / "anlatim" / "ham.mp3"
    ham.parent.mkdir(parents=True)
    ham.write_bytes(b"sentetik ham ses")
    (j / "ses" / "anlatim.wav").touch()
    (ham.parent / "ham.kelimeler.json").write_text(json.dumps(
        {"kaynak": "cartesia", "mp3_sha256": sha(ham), "words": WORDS}))
    esleme = j / "ses" / "anlatim.esleme.json"
    esleme.write_text(json.dumps(
        {"girdi_sha256": sha(ham), "cikti_sha256": sha(j / "ses" / "anlatim.wav"),
         "sr": 48000, "parcalar": [[0, 1, 0]], "tempo": 1, "cikti_sn": 1}))
    uv = tmp_path / "uv"
    uv.write_text('#!/bin/sh\nprintf "%s\\n" "$*" >> "$SAHTE_UV_LOG"\n')
    uv.chmod(0o755)
    log = tmp_path / "whisper.log"
    env = {**os.environ, "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}", "MOTOR_ISLER": str(kok),
           "GTA6_TRANSKRIPT": str(BIN / "transkript.py"), "SAHTE_UV_LOG": str(log)}
    komut = (DEPO / "motor.sh", "zaman", "is1")
    r = calis(*komut, env={**env, "GTA6_KELIME_ZAMANI": "0"})
    assert r.returncode == 0, r.stderr
    cagri = log.read_text()
    assert str(BIN / "transkript.py") in cagri and str(j / "ses" / "anlatim.wav") in cagri
    r = calis(*komut, env={**env, "GTA6_KELIME_ZAMANI": "1"})
    assert r.returncode == 0, r.stderr
    assert "zaman: cartesia kelime zamanları".encode() in r.stderr
    assert log.read_text() == cagri
    assert json.loads((j / "zaman" / "anlatim.json").read_text())["words"] == WORDS

    ham.write_bytes(b"guncel ham ses")
    r = calis(*komut, env={**env, "GTA6_KELIME_ZAMANI": "1"})
    assert r.returncode == 0 and b"mp3_sha256" in r.stderr
    assert log.read_text() == cagri * 2

    ham.write_bytes(b"sentetik ham ses")
    (j / "ses" / "anlatim.wav").write_bytes(b"guncel wav")
    r = calis(*komut, env={**env, "GTA6_KELIME_ZAMANI": "1"})
    assert r.returncode == 0 and b"cikti_sha256" in r.stderr
    assert log.read_text() == cagri * 3


@pytest.mark.parametrize(("ortam", "ayar", "beklenen"), [("0", False, False), ("1", False, True), ("0", True, True)])
def test_motor_sik_esleme_yalniz_bayrak_aciksa(tmp_path, ortam, ayar, beklenen):
    motor = tmp_path / "motor.sh"
    shutil.copy2(DEPO / "motor.sh", motor)
    (tmp_path / "ayar.json").write_text(json.dumps({"seslendir": {"cartesia": {"kelime_zamani": ayar}}}))
    (tmp_path / "bin").mkdir()
    shutil.copy2(BIN / "oyun.py", tmp_path / "bin/oyun.py")
    shutil.copy2(BIN / "sesi_sik.py", tmp_path / "bin/sesi_sik.py")
    uv = tmp_path / "uv"
    uv.write_text('#!/bin/sh\nprintf "%s\\n" "$@" > "$SAHTE_UV_LOG"\n')
    uv.chmod(0o755)
    log = tmp_path / "sik.log"
    isler = tmp_path / "isler"
    env = {**os.environ, "PATH": f"{tmp_path}{os.pathsep}{os.environ['PATH']}", "MOTOR_ISLER": str(isler),
           "GTA6_KELIME_ZAMANI": ortam, "SAHTE_UV_LOG": str(log)}
    r = calis(motor, "sik", "is1", env=env)
    assert r.returncode == 0, r.stderr
    argumanlar = log.read_text().splitlines()
    assert str(isler / "is1/ses/anlatim.wav") in argumanlar
    assert ("--esleme" in argumanlar) is beklenen
    if beklenen:
        assert argumanlar[argumanlar.index("--esleme") + 1] == str(isler / "is1/ses/anlatim.esleme.json")
