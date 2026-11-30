import json
import subprocess
from pathlib import Path

import pytest
import topla


VID = "video-kimligi"
URL = f"https://www.youtube.com/watch?v={VID}"
ALTYAZI = {"events": [{"tStartMs": 1234, "dDurationMs": 1000,
                       "segs": [{"utf8": "Hello", "tOffsetMs": 12}, {"utf8": " world", "tOffsetMs": 456}]}]}


def test_youtube_json3_cevir():
    veri = {"events": [
        ALTYAZI["events"][0],
        {"tStartMs": 2234, "dDurationMs": 200,
         "segs": [{"utf8": " \n "}]},
        {"tStartMs": 2434, "dDurationMs": 600,
         "segs": [{"utf8": "Hello"}, {"utf8": " world", "tOffsetMs": 110}]},
        {"tStartMs": 3034, "dDurationMs": 1000,
         "segs": [{"utf8": " Next "}, {"utf8": " ", "tOffsetMs": 123},
                  {"utf8": "line  ", "tOffsetMs": 345}]},
    ]}
    assert topla.youtube_json3_cevir(veri, 5.1254) == {
        "language": "en", "duration": 5.125, "model": "youtube", "cihaz": "youtube",
        "text": "Hello world Next  line",
        "segments": [
            {"id": 0, "start": 1.234, "end": 3.034, "text": "Hello world"},
            {"id": 1, "start": 3.034, "end": 4.034, "text": "Next  line"},
        ],
        "words": [
            {"word": "Hello", "start": 1.246, "end": 1.69},
            {"word": "world", "start": 1.69, "end": 2.234},
            {"word": "Next", "start": 3.034, "end": 3.379},
            {"word": "line", "start": 3.379, "end": 4.034},
        ],
    }
    assert "duration" not in topla.youtube_json3_cevir(veri, None)


def test_youtube_json3_ortusen_olaylarin_zamanlari():
    veri = {"events": [
        {"tStartMs": 1000, "dDurationMs": 1000,
         "segs": [{"utf8": "One"}, {"utf8": " two", "tOffsetMs": 300}]},
        {"tStartMs": 1400, "dDurationMs": 300,
         "segs": [{"utf8": "Three"}, {"utf8": " four", "tOffsetMs": 600}, {"utf8": " five"}]},
        {"tStartMs": 1200, "dDurationMs": 300, "segs": [{"utf8": "Six"}]},
    ]}
    dokum = topla.youtube_json3_cevir(veri, None)
    assert [segment["start"] for segment in dokum["segments"]] == [1.0, 1.4, 1.4]
    assert dokum["words"] == [
        {"word": "One", "start": 1.0, "end": 1.3},
        {"word": "two", "start": 1.3, "end": 1.4},
        {"word": "Three", "start": 1.4, "end": 1.7},
        {"word": "four", "start": 1.7, "end": 1.7},
        {"word": "five", "start": 1.7, "end": 1.7},
        {"word": "Six", "start": 1.7, "end": 1.7},
    ]


@pytest.fixture
def ortam(tmp_path, monkeypatch):
    motor = tmp_path / "motor"
    (motor / "bin").mkdir(parents=True)
    (motor / "bin" / "transkript.py").touch()
    monkeypatch.setattr(topla, "MOTOR", motor)
    monkeypatch.setenv("MOTOR_ONBELLEK", str(tmp_path / "onbellek"))
    monkeypatch.delenv("GTA6_TRANSKRIPT", raising=False)
    monkeypatch.setattr(topla, "_sinyal", None)
    dokum = tmp_path / "dokum"
    dokum.mkdir()
    video = tmp_path / f"{VID}.mp4"
    video.touch()
    return motor / "ayar.json", dokum, video


@pytest.mark.parametrize("yazilanlar,sira,kalinti", [
    (("en-orig",), "", False),
    (("en-orig",), "", True),
    (("en", "en-orig", "en-US"), f"[info] {VID}: Downloading subtitles: en-US, en-orig, en\n", False),
])
def test_youtube_basarisinda_dokum_dosyalari(ortam, monkeypatch, capsys, yazilanlar, sira, kalinti):
    ayar, dokum, video = ortam
    ayar.write_text('{"transkript": {}}')  # Kaynak ayarı eksikken de YouTube önce gelir.
    onbellek = topla.Onbellek(False)
    dizin = onbellek.video_dizini(video)
    gecici = dokum / f".yt-{VID}"
    if kalinti:
        gecici.mkdir()
        (gecici / f"{VID}.en.json3").write_text("kesintiden kalan dosya")
    cagrilar = []

    def altyazi(komut, **secenekler):
        cagrilar.append(komut)
        assert komut == [
            "yt-dlp", "--skip-download", "--write-subs", "--write-auto-subs",
            "--sub-langs", "en.*,en", "--sub-format", "json3", "--no-warnings",
            "-o", str(gecici / "%(id)s.%(ext)s"), "--", URL,
        ]
        assert secenekler["timeout"] == 120
        assert not list(gecici.iterdir())
        for dil in yazilanlar:
            veri = ALTYAZI if dil == ("en-US" if sira else "en-orig") else {"events": []}
            (gecici / f"{VID}.{dil}.json3").write_text(json.dumps(veri))
        return subprocess.CompletedProcess(komut, 0, sira, "")

    monkeypatch.setattr(topla, "alt_surec", altyazi)
    videolar = {VID: (video, dizin, URL, 10, ())}
    topla.dokum_hazirla(dokum, videolar, onbellek)
    assert len(cagrilar) == 1  # Whisper çalıştırılsaydı aynı sahte alt süreç ikinci kez çağrılırdı.
    assert f"döküm: {VID} (YouTube altyazısı)" in capsys.readouterr().err
    assert not gecici.exists()
    assert json.loads((dokum / f"{VID}.json").read_text()) == topla.youtube_json3_cevir(ALTYAZI, 10)
    assert (dokum / f"{VID}.txt").read_text() == "Hello world\n"
    assert (dokum / f"{VID}.srt").read_text() == "1\n00:00:01,234 --> 00:00:02,234\nHello world\n"

    topla.dokum_hazirla(dokum, videolar, onbellek)
    assert f"döküm: {VID} (var, atlandı)" in capsys.readouterr().err
    for dosya in dokum.iterdir():
        dosya.unlink()
    topla.dokum_hazirla(dokum, videolar, onbellek)
    assert f"döküm: {VID} (önbellekten)" in capsys.readouterr().err
    assert len(cagrilar) == 1
    assert sorted(yol.suffix for yol in dokum.iterdir()) == [".json", ".srt", ".txt"]


@pytest.mark.parametrize("kaynak,beklenen_model", [("whisper", "small"), ("youtube-once", "youtube")])
def test_is_dizinindeki_youtube_dokumu(ortam, monkeypatch, kaynak, beklenen_model):
    ayar, dokum, video = ortam
    ayar.write_text(json.dumps({"transkript": {"kaynak": kaynak}}))
    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    onbellek = topla.Onbellek(False)
    youtube = {"json": '{"model": "youtube"}', "txt": "YouTube\n", "srt": "YouTube altyazısı\n"}
    whisper = {"json": '{"model": "small"}', "txt": "Whisper\n", "srt": "Whisper altyazısı\n"}
    for uzanti, icerik in youtube.items():
        (dokum / f"{VID}.{uzanti}").write_text(icerik)
    cagrilar = []

    def calistir(komut, **_):
        cagrilar.append(komut)
        assert komut == [str(topla.MOTOR / "motor.sh"), "transkript-coklu", str(dokum), "en", str(video)]
        for uzanti, icerik in whisper.items():
            topla.atomik_yaz(dokum / f"{VID}.{uzanti}", icerik)
        return subprocess.CompletedProcess(komut, 0, "", "")

    monkeypatch.setattr(topla, "alt_surec", calistir)
    topla.dokum_hazirla(dokum, {VID: (video, onbellek.video_dizini(video), URL, 10, ())}, onbellek)
    assert len(cagrilar) == int(kaynak == "whisper")
    assert json.loads((dokum / f"{VID}.json").read_text())["model"] == beklenen_model
    for uzanti, icerik in (whisper if kaynak == "whisper" else youtube).items():
        assert (dokum / f"{VID}.{uzanti}").read_text() == icerik


def test_indir_yt_dlp_url_ayirici(tmp_path, monkeypatch):
    ham = tmp_path / "ham"
    ham.mkdir()
    video = ham / f"{VID}.mp4"
    cagrilar = []

    def calistir(komut, **_):
        cagrilar.append(komut)
        if "-j" in komut:
            meta = {"id": VID, "channel": "Kanal", "webpage_url": URL, "duration": 10}
            return subprocess.CompletedProcess(komut, 0, json.dumps(meta), "")
        video.touch()
        return subprocess.CompletedProcess(komut, 0, None, "")

    monkeypatch.setattr(topla, "alt_surec", calistir)
    monkeypatch.setattr(topla, "video_saglam_mi", lambda yol: yol == video and yol.is_file())
    assert list(topla.indir([URL], 1, ham, {}, [])) == [(VID, video, URL, 10, ())]
    assert len(cagrilar) == 2
    assert all(komut[0] == "yt-dlp" and komut[-2:] == ["--", URL] for komut in cagrilar)


def test_youtube_iptali_gecici_dizini_siler(ortam, monkeypatch):
    ayar, dokum, video = ortam
    ayar.write_text('{"transkript": {"kaynak": "youtube-once"}}')
    onbellek = topla.Onbellek(False)
    gecici = dokum / f".yt-{VID}"

    def iptal(komut, **_):
        assert komut[0] == "yt-dlp"
        (gecici / f"{VID}.en.json3.part").touch()
        raise SystemExit(143)

    monkeypatch.setattr(topla, "alt_surec", iptal)
    with pytest.raises(SystemExit, match="143"):
        topla.dokum_hazirla(dokum, {VID: (video, onbellek.video_dizini(video), URL, 10, ())}, onbellek)
    assert not list(dokum.iterdir())


@pytest.mark.parametrize("sonuc", ["yok", "hata", "zaman-aşımı", "boş", "bozuk", "geçersiz", "whisper"])
def test_youtube_yedegi_whisper(ortam, monkeypatch, capsys, sonuc):
    ayar, dokum, video = ortam
    ayar.write_text(json.dumps({"transkript": {"kaynak": "whisper" if sonuc == "whisper" else "youtube-once"}}))
    monkeypatch.setenv("MOTOR_ONBELLEK", "0")
    onbellek = topla.Onbellek(False)
    gecici = dokum / f".yt-{VID}"
    cagrilar = []

    def calistir(komut, **secenekler):
        if komut[0] == "yt-dlp":
            cagrilar.append("youtube")
            assert gecici.is_dir()
            if sonuc == "zaman-aşımı":
                raise subprocess.TimeoutExpired(komut, secenekler["timeout"])
            icerik = {"boş": '{"events": []}', "bozuk": "{", "geçersiz": '{"events": [null]}'}
            if sonuc in icerik:
                (gecici / f"{VID}.en.json3").write_text(icerik[sonuc])
            return subprocess.CompletedProcess(komut, int(sonuc == "hata"), "", "")
        cagrilar.append("whisper")
        assert Path(komut[0]).name == "motor.sh"
        assert komut[1:] == ["transkript-coklu", str(dokum), "en", str(video)]
        assert not gecici.exists()
        return subprocess.CompletedProcess(komut, 0, "", "")

    monkeypatch.setattr(topla, "alt_surec", calistir)
    topla.dokum_hazirla(dokum, {VID: (video, onbellek.video_dizini(video), URL, 10, ())}, onbellek)
    assert cagrilar == (["whisper"] if sonuc == "whisper" else ["youtube", "whisper"])
    assert not list(dokum.iterdir())
    ilerleme = capsys.readouterr().err
    assert ilerleme.count("YouTube altyazısı") == (0 if sonuc == "whisper" else 1)
    assert "UYARI" not in ilerleme


@pytest.mark.parametrize("kaynak,whisper_yok,beklenen", [
    ("youtube-once", False, True),
    ("youtube-once", True, True),
    ("whisper", False, False),
])
def test_youtube_onbellek_kaynak_ayari(ortam, monkeypatch, kaynak, whisper_yok, beklenen):
    ayar, dokum, video = ortam
    ayar.write_text('{"transkript": {"kaynak": "youtube-once"}}')
    yazan = topla.Onbellek(True)
    dosyalar = {ad: dokum / ad for ad in topla.DOKUM_DOSYALARI}
    for ad, yol in dosyalar.items():
        yol.write_text('{"model": "youtube", "cihaz": "youtube"}' if ad == "dokum.json" else "hello")
    yazan.yaz(yazan.video_dizini(video), "dokum", dosyalar)
    assert list(yazan.kok.rglob("dokum.json"))
    ayar.write_text(json.dumps({"transkript": {"kaynak": kaynak}}))
    monkeypatch.setenv("GTA6_WHISPER_MODEL", "medium")
    okuyan = topla.Onbellek(whisper_yok)
    assert okuyan.al(okuyan.video_dizini(video), "dokum", lambda ad: dokum / f"hedef-{ad}") is beklenen
    assert bool(list(dokum.glob("hedef-*"))) is beklenen
