"""paket.py, gecici_muzik.py ve izin.py oyuna göre davranır. Sentetik, ağsız, küçük medya."""
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

KOK = Path(__file__).resolve().parent.parent
BIN = KOK / "bin"
GTA_NOT = "Not affiliated with Rockstar Games. Gameplay clips belong to their creators and are used in short excerpts with credit."


def ff(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", *args], check=True)


def is_kur(d, oyun=None, muzik=None, tur=None, anlatim=True):
    (d / "cikti").mkdir(parents=True)
    ff("-f", "lavfi", "-i", "testsrc=s=360x640:r=30:d=2", "-f", "lavfi", "-i", "sine=f=300:d=2",
       "-pix_fmt", "yuv420p", "-shortest", str(d / "cikti" / "x.mp4"))
    ayar = {"cikti": "cikti/x.mp4", "sure": 2.0, "konu": "vampire"}
    if oyun:
        ayar["oyun"] = oyun
    kaynaklar = {k: {"kanal": f"Kanal {k}", "etiket": f"@k{k}", "url": f"https://example.invalid/{k}"} for k in "AB"}
    (d / "cekimler.json").write_text(json.dumps({"ayar": ayar, "kaynaklar": kaynaklar}))
    (d / "paket.json").write_text(json.dumps({
        "basliklar": ["b1", "b2", "b3"], "aciklama": "Bir açıklama.", "sabit_yorum": "yorum",
        "hashtag": ["#a", "#b"]}))
    if anlatim:
        (d / "ses").mkdir()
        ff("-f", "lavfi", "-i", "sine=f=200:r=48000:d=2", "-ac", "1", str(d / "ses" / "anlatim.wav"))
    if muzik is not None:
        (d / "ses").mkdir(exist_ok=True)
        (d / "ses" / "muzik.json").write_text(json.dumps(muzik))
    if tur:
        (d / "is.json").write_text(json.dumps({"tur": tur}))
    return d


def paket_calistir(is_dir, inceleme):
    env = {**os.environ, "MOTOR_INCELEME": str(inceleme)}
    subprocess.run([sys.executable, str(BIN / "paket.py"), str(is_dir), "--tarih", "2026-01-02"],
                   check=True, env=env, capture_output=True, text=True)
    return inceleme / f"2026-01-02-{is_dir.name}"


def test_not_yayinciya_gore(tmp_path):
    j = is_kur(tmp_path / "w3", oyun={"ad": "The Witcher 3", "yayinci": "CD Projekt Red"})
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert "Not affiliated with CD Projekt Red." in yayin
    assert "Rockstar" not in yayin


def test_not_yayinci_yoksa_genel(tmp_path):
    j = is_kur(tmp_path / "x", oyun={"ad": "Some Game"})
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert "Not affiliated with the game's developer or publisher." in yayin
    assert "Rockstar" not in yayin


def test_gta_notu_ayni(tmp_path, monkeypatch):
    izin = tmp_path / "izin kökü"
    monkeypatch.setenv("MOTOR_IZIN", str(izin))
    j = is_kur(tmp_path / "gta")
    yayin = (paket_calistir(j, tmp_path / "inc") / "YAYIN.md").read_text()
    assert GTA_NOT in yayin
    assert f"`{izin / 'SABLON.md'}`" in yayin


def test_paket_bilgi_ve_anlatim(tmp_path):
    j = is_kur(tmp_path / "vamp", oyun={"ad": "Red Dead Redemption 2", "kisa_ad": "RDR2", "yayinci": "Rockstar Games"},
               tur="easter-egg")
    assert gecici_calistir(j).returncode == 0
    p = paket_calistir(j, tmp_path / "inc")
    assert (p / "ses" / "anlatim.wav").exists()
    b = json.loads((p / "paket-bilgi.json").read_text())
    assert b["ad"] == "vamp" and b["tarih"] == "2026-01-02"
    assert b["oyun"]["ad"] == "Red Dead Redemption 2"
    assert b["tur"] == "easter-egg" and b["konu"] == "vampire" and b["sure"] == 2.0
    assert b["muzik_gecici"] is True
    assert b["basliklar"] == ["b1", "b2", "b3"]
    assert [k["kanal"] for k in b["kaynaklar"]] == ["Kanal A", "Kanal B"]
    assert set(b["kaynaklar"][0]) == {"kanal", "etiket", "url"}
    assert (p / b["video"]).exists() and (p / b["paylas"]).exists()


def test_paket_bilgi_varsayilanlar(tmp_path):
    j = is_kur(tmp_path / "v2", anlatim=False)
    p = paket_calistir(j, tmp_path / "inc")
    b = json.loads((p / "paket-bilgi.json").read_text())
    assert b["tur"] is None and b["muzik_gecici"] is False and b["oyun"]["ad"] == "GTA 6"
    assert not (p / "ses").exists()


def gecici_calistir(j, *ek):
    return subprocess.run([sys.executable, str(BIN / "gecici_muzik.py"), str(j), *ek], capture_output=True, text=True)


def paket_bilgi_gecici(j, tmp_path, ek=""):
    p = paket_calistir(j, tmp_path / ("inc" + ek))
    return json.loads((p / "paket-bilgi.json").read_text())["muzik_gecici"]


def sure(yol):
    c = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(yol)],
                       capture_output=True, text=True, check=True)
    return float(c.stdout)


def test_gecici_muzik_suresi_ve_sessizlik(tmp_path):
    j = is_kur(tmp_path / "m", anlatim=True)
    r = gecici_calistir(j)
    assert r.returncode == 0, r.stderr
    m = j / "ses" / "muzik.wav"
    assert sure(m) >= sure(j / "ses" / "anlatim.wav") + 2.0
    bilgi = json.loads((j / "ses" / "muzik.json").read_text())
    assert bilgi == {"gecici": True, "boyut": m.stat().st_size, "sha256": hashlib.sha256(m.read_bytes()).hexdigest()}
    s = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(m), "-af", "silencedetect=n=-45dB:d=0.4",
                        "-f", "null", "-"], capture_output=True, text=True)
    assert "silence_start" not in s.stderr
    v = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(m), "-af", "volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    tepe = float(v.split("max_volume:")[1].split("dB")[0])
    assert tepe <= -12.0
    ch = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=channels,sample_rate", "-of", "csv=p=0", str(m)],
                        capture_output=True, text=True).stdout.strip()
    assert ch == "48000,2"


def test_gecici_muzik_lisansliyi_ezmez(tmp_path):
    j = is_kur(tmp_path / "l", anlatim=True)
    lisansli = j / "ses" / "muzik.wav"
    lisansli.write_bytes(b"LISANSLI")
    r = gecici_calistir(j)
    assert r.returncode != 0 and lisansli.read_bytes() == b"LISANSLI"
    (j / "ses" / "muzik.json").write_text(json.dumps({"gecici": False}))
    assert gecici_calistir(j).returncode != 0 and lisansli.read_bytes() == b"LISANSLI"
    assert gecici_calistir(j, "--uzerine-yaz").returncode == 0
    assert lisansli.read_bytes() != b"LISANSLI"


def test_gecici_muzik_gecici_olani_yeniler(tmp_path):
    j = is_kur(tmp_path / "g", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    ilk = (j / "ses" / "muzik.wav").read_bytes()
    assert gecici_calistir(j).returncode == 0          # dosya hâlâ üretilen: yenilenir
    assert (j / "ses" / "muzik.wav").read_bytes() == ilk


def test_elle_degistirilen_muzik_ezilmez(tmp_path):
    """muzik.json 'gecici' diyor ama muzik.wav elle lisanslıyla değiştirildi: bayrak bayatladı."""
    j = is_kur(tmp_path / "e", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    assert paket_bilgi_gecici(j, tmp_path) is True
    m, bilgi = j / "ses" / "muzik.wav", j / "ses" / "muzik.json"
    m.write_bytes(b"LISANSLI")
    once = bilgi.read_bytes()
    r = gecici_calistir(j)
    assert r.returncode != 0 and "uzerine-yaz" in r.stderr and m.read_bytes() == b"LISANSLI"
    assert bilgi.read_bytes() == once
    assert paket_bilgi_gecici(j, tmp_path, "2") is False
    assert gecici_calistir(j, "--uzerine-yaz").returncode == 0 and m.read_bytes() != b"LISANSLI"
    assert paket_bilgi_gecici(j, tmp_path, "3") is True


def test_eski_ozetsiz_muzik_json_gecici_sayilmaz(tmp_path):
    j = is_kur(tmp_path / "o", anlatim=True, muzik={"gecici": True})
    (j / "ses" / "muzik.wav").write_bytes(b"X")
    assert gecici_calistir(j).returncode != 0
    assert paket_bilgi_gecici(j, tmp_path) is False


def test_bozuk_muzik_json_paketi_dusurmez(tmp_path):
    j = is_kur(tmp_path / "b", anlatim=True)
    (j / "ses" / "muzik.json").write_text("{bozuk")
    assert paket_bilgi_gecici(j, tmp_path) is False


def test_paket_muzik_lisansini_yaziyor(monkeypatch, tmp_path):
    lisans = {"tur": "CC BY 4.0", "kaynak": "https://example.invalid/parca", "not": "Kunye"}
    muzik = {"kimlik": "m-012345abcd", "ad": "Arka Plan", "sanatci": "Ornek Sanatci", "lisans": lisans}
    ses = b"LISANSLI"
    j = is_kur(tmp_path / "lisansli", muzik={"gecici": False, **muzik, "boyut": len(ses), "sha256": hashlib.sha256(ses).hexdigest()})
    (j / "ses" / "muzik.wav").write_bytes(ses)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    _sahte_kodla(monkeypatch, paket, [0.1])
    paket.main()
    p = tmp_path / "inc" / "2026-01-02-lisansli"
    assert "- **Müzik:** Arka Plan — Ornek Sanatci (lisans: CC BY 4.0, kaynak: https://example.invalid/parca)" in (
        p / "YAYIN.md").read_text().splitlines()
    assert json.loads((p / "paket-bilgi.json").read_text())["muzik"] == muzik


def test_paket_kullanilan_sfx_kunyesini_bir_kez_yazar(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "efektli")
    sfx = j / "ses" / "sfx"
    sfx.mkdir()
    kunye = {"kimlik": "m-012345abcd", "ad": "Kesim", "sanatci": "Sanatçı",
             "lisans": {"tur": "CC BY 4.0", "kaynak": "https://example.invalid/efekt", "not": "Künye"}}
    for kimlik in (kunye["kimlik"], "m-aaaaaaaaaa", "m-bbbbbbbbbb"):
        (sfx / f"{kimlik}.wav").write_bytes(b"ses")
    (sfx / "m-012345abcd.json").write_text(json.dumps(kunye), encoding="utf-8")
    (sfx / "m-aaaaaaaaaa.json").write_text(json.dumps({**kunye, "kimlik": "m-aaaaaaaaaa"}), encoding="utf-8")
    (sfx / "m-bbbbbbbbbb.json").write_text("{bozuk", encoding="utf-8")
    tablo = json.loads((j / "cekimler.json").read_text())
    tablo["sfx"] = [{"dosya": f"ses/sfx/{kimlik}.wav", "t": t}
                    for t, kimlik in enumerate([kunye["kimlik"], kunye["kimlik"], "m-bbbbbbbbbb"])]
    (j / "cekimler.json").write_text(json.dumps(tablo))
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    monkeypatch.setattr(paket, "yayin_ekleri", lambda *_: ([], None))
    _sahte_kodla(monkeypatch, paket, [0.1])
    paket.main()
    p = tmp_path / "inc" / "2026-01-02-efektli"
    satirlar = (p / "YAYIN.md").read_text().splitlines()
    assert [s for s in satirlar if s.startswith("- **SFX:**")] == [
        "- **SFX:** Kesim — Sanatçı (lisans: CC BY 4.0, kaynak: https://example.invalid/efekt)"]
    assert json.loads((p / "paket-bilgi.json").read_text())["sfx"] == [kunye]


@pytest.mark.parametrize("ses", [b"DEGISTI!", b"KISA", None])
def test_paket_bayat_muzik_lisansini_yazmaz(monkeypatch, tmp_path, capsys, ses):
    lisans = {"tur": "CC0", "kaynak": "ornek"}
    asil = b"LISANSLI"
    j = is_kur(tmp_path / "bayat", muzik={"gecici": False, "kimlik": "m-012345abcd", "ad": "Arka Plan",
                                         "sanatci": "Ornek Sanatci", "lisans": lisans,
                                         "boyut": len(asil), "sha256": hashlib.sha256(asil).hexdigest()})
    if ses is not None:
        (j / "ses" / "muzik.wav").write_bytes(ses)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    _sahte_kodla(monkeypatch, paket, [0.1])
    paket.main()
    p = tmp_path / "inc" / "2026-01-02-bayat"
    assert "**Müzik:**" not in (p / "YAYIN.md").read_text()
    assert "muzik" not in json.loads((p / "paket-bilgi.json").read_text())
    assert "UYARI" in capsys.readouterr().err


@pytest.mark.parametrize("muzik", [None, {"gecici": False}, {"gecici": True, "lisans": {"tur": "CC0"}}])
def test_lisanssiz_paket_yayin_md_birebir(monkeypatch, tmp_path, muzik):
    j = is_kur(tmp_path / "eski", muzik=muzik)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    monkeypatch.setattr(paket, "yayin_ekleri", lambda *_: ([{"sira": 1}], None))
    _sahte_kodla(monkeypatch, paket, [0.1])
    paket.main()
    p = tmp_path / "inc" / "2026-01-02-eski"
    beklenen = (
        "# YAYIN — eski (YÜKLENMEDİ; kullanıcı onayı bekler)\n\n"
        f"- **İzin durumu:** Kanal A: istenmedi; Kanal B: istenmedi  (şablon: `{tmp_path / 'izin/SABLON.md'}`, "
        "metin: `bin/izin.py mesaj <iş>`; motor mesaj göndermez)\n"
        "- Video: `eski.mp4` · paylaşım kopyası: `eski-paylas.mp4` (0.1 MB)\n"
        "- Kanca klipleri: `kancalar/` (yok)\n"
        "- Kapak adayları: kapak/ (1)\n\n"
        "## Başlık önerileri\n\n1. b1\n2. b2\n3. b3\n\n"
        "## Açıklama taslağı\n\n```\nBir açıklama.\n\nClips:\n"
        "- Kanal A (@kA): https://example.invalid/A\n- Kanal B (@kB): https://example.invalid/B\n\n"
        f"{GTA_NOT}\n\n#a #b\n```\n\n## Sabit yorum önerisi\n\n```\nyorum\n```\n")
    assert (p / "YAYIN.md").read_bytes() == beklenen.encode()
    assert "muzik" not in json.loads((p / "paket-bilgi.json").read_text())
    assert "sfx" not in json.loads((p / "paket-bilgi.json").read_text())


def test_izin_sablonu_oyun_adi(tmp_path):
    def mesaj(oyun):
        j = is_kur(tmp_path / ("i" + str(bool(oyun))), oyun=oyun)
        return subprocess.run([sys.executable, str(BIN / "izin.py"), "mesaj", str(j)],
                              check=True, capture_output=True, text=True).stdout
    o = mesaj({"ad": "Cyberpunk 2077"})
    assert "Cyberpunk 2077 vampire" in o and "GTA 6" not in o and "{oyun}" not in o
    assert "GTA 6 vampire easter egg" in mesaj(None)   # ayar.oyun yoksa bugünkü metin


# ---------------------------------------------------------------- yarım çıktı kalmasın, ffmpeg hatası anlaşılır
def artik(d):
    return sorted(str(p.relative_to(d)) for p in d.rglob("*") if p.name.endswith((".tmp", ".yarim")) or ".yarim." in p.name)


def test_gecici_muzik_ffmpeg_hatasi_anlasilir_ve_eski_korunur(tmp_path):
    j = is_kur(tmp_path / "gh", anlatim=False)
    (j / "ses").mkdir(exist_ok=True)
    (j / "ses" / "anlatim.wav").write_bytes(b"ses degil")          # ffprobe okuyamaz
    r = gecici_calistir(j)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "ffprobe" in r.stderr
    assert not (j / "ses" / "muzik.wav").exists() and artik(j) == []


def test_gecici_muzik_geciciden_yazilir_artik_yok(tmp_path):
    j = is_kur(tmp_path / "ga", anlatim=True)
    assert gecici_calistir(j).returncode == 0 and artik(j) == []
    assert gecici_calistir(j).returncode == 0 and artik(j) == []


def test_gecici_muzik_ffmpeg_dusunce_eski_muzik_kalir(tmp_path):
    """Sahte ffmpeg düşer: ses/muzik.wav ve muzik.json eskisi gibi, yarım dosya yok."""
    j = is_kur(tmp_path / "gd", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    once = ((j / "ses" / "muzik.wav").read_bytes(), (j / "ses" / "muzik.json").read_bytes())
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    (sahte / "ffmpeg").write_text("#!/bin/sh\necho 'kodlayici patladi' >&2\nlast=; for a; do last=$a; done; echo yarim > \"$last\"\nexit 1\n")
    (sahte / "ffmpeg").chmod(0o755)
    env = {**os.environ, "PATH": f"{sahte}:{os.environ['PATH']}"}
    r = subprocess.run([sys.executable, str(BIN / "gecici_muzik.py"), str(j)], capture_output=True, text=True, env=env)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "kodlayici patladi" in r.stderr
    assert ((j / "ses" / "muzik.wav").read_bytes(), (j / "ses" / "muzik.json").read_bytes()) == once
    assert artik(j) == []


def test_sesi_sik_bozuk_girdi_anlasilir_hata(tmp_path):
    (tmp_path / "g.wav").write_bytes(b"ses degil")
    (tmp_path / "c.wav").write_bytes(b"ESKI")
    r = subprocess.run([sys.executable, str(BIN / "sesi_sik.py"), str(tmp_path / "g.wav"), str(tmp_path / "c.wav")],
                       capture_output=True, text=True)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "ffmpeg" in r.stderr
    assert (tmp_path / "c.wav").read_bytes() == b"ESKI" and artik(tmp_path) == []


def test_sesi_sik_geciciden_yazar_ve_kodlayici_hatasinda_eskiyi_korur(tmp_path):
    ff("-f", "lavfi", "-i", "sine=f=300:r=48000:d=1", "-ac", "1", str(tmp_path / "g.wav"))
    c = tmp_path / "c.wav"
    r = subprocess.run([sys.executable, str(BIN / "sesi_sik.py"), str(tmp_path / "g.wav"), str(c)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr and artik(tmp_path) == []
    assert artik(tmp_path) == [] and c.stat().st_size > 1000
    eski = c.read_bytes()
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    # girdi okuma (-f f32le çıkışı "-") çalışsın, yalnız wav yazımı düşsün
    (sahte / "ffmpeg").write_text("#!/bin/sh\nlast=; for a; do last=$a; done\n"
                                  "case \"$last\" in -) exec \"$GERCEK_FFMPEG\" \"$@\";; esac\n"
                                  "echo 'wav yazilamadi' >&2; echo yarim > \"$last\"; exit 1\n")
    (sahte / "ffmpeg").chmod(0o755)
    import shutil
    env = {**os.environ, "PATH": f"{sahte}:{os.environ['PATH']}", "GERCEK_FFMPEG": shutil.which("ffmpeg")}
    r = subprocess.run([sys.executable, str(BIN / "sesi_sik.py"), str(tmp_path / "g.wav"), str(c)],
                       capture_output=True, text=True, env=env)
    assert r.returncode != 0 and "Traceback" not in r.stderr and "wav yazilamadi" in r.stderr
    assert c.read_bytes() == eski and artik(tmp_path) == []


def paket_ice_aktar():
    sys.path.insert(0, str(BIN))
    import paket
    return paket


def paket_ici(monkeypatch, j, inc):
    paket = paket_ice_aktar()
    monkeypatch.setenv("MOTOR_INCELEME", str(inc))
    monkeypatch.setenv("MOTOR_IZIN", str(inc.parent / "izin"))
    monkeypatch.setattr(sys, "argv", ["paket.py", str(j), "--tarih", "2026-01-02"])
    return paket


def test_paket_artik_dosya_birakmaz(tmp_path):
    j = is_kur(tmp_path / "pa", anlatim=True)
    assert gecici_calistir(j).returncode == 0
    p = paket_calistir(j, tmp_path / "inc")
    assert artik(p) == []


def test_paket_kopya_kesilirse_eski_dosya_korunur(monkeypatch, tmp_path, capsys):
    j = is_kur(tmp_path / "pk", anlatim=True)
    p = paket_calistir(j, tmp_path / "inc")
    onceki = (p / "pk.mp4").read_bytes()
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    gercek = paket.shutil.copy2

    def yarim_kopya(src, dst, *a, **k):
        if str(dst).endswith(".tmp") or str(dst).endswith("pk.mp4"):
            Path(dst).write_bytes(b"YARIM")
            raise OSError("disk dolu")
        return gercek(src, dst, *a, **k)
    monkeypatch.setattr(paket.shutil, "copy2", yarim_kopya)
    with pytest.raises(OSError):
        paket.main()
    assert (p / "pk.mp4").read_bytes() == onceki and artik(p) == []


def _sahte_kodla(monkeypatch, paket, boyutlar):
    """paket.kodla yerine: her çağrıda sıradaki boyutta (MB) seyrek dosya yazar; maxrate'leri kaydeder."""
    cagrilar = []

    def kodla(video, hedef, maxrate, bufsize):
        cagrilar.append(maxrate)
        with open(hedef, "wb") as f:
            f.truncate(int(boyutlar[len(cagrilar) - 1] * 1e6))
    monkeypatch.setattr(paket, "kodla", kodla)
    return cagrilar


def test_paylasim_30mb_ustuyse_dusuk_maxrate_ile_bir_daha_dener(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "p30", anlatim=False)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    cagrilar = _sahte_kodla(monkeypatch, paket, [31.5, 20.0])
    paket.main()
    paylas = tmp_path / "inc" / "2026-01-02-p30" / "p30-paylas.mp4"
    assert paylas.stat().st_size == 20_000_000
    assert len(cagrilar) == 2 and cagrilar[0] == "5M"
    assert paket.hiz_bps(cagrilar[1]) < paket.hiz_bps(cagrilar[0])
    assert artik(tmp_path / "inc") == []


def test_paylasim_iki_denemede_de_buyukse_hata_ve_artik_yok(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "p31", anlatim=False)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    cagrilar = _sahte_kodla(monkeypatch, paket, [33.0, 30.5])
    with pytest.raises(SystemExit) as e:
        paket.main()
    assert "MB" in str(e.value.code) and len(cagrilar) == 2
    hedef = tmp_path / "inc" / "2026-01-02-p31"
    assert not (hedef / "p31-paylas.mp4").exists() and artik(tmp_path / "inc") == []


def test_paylasim_ilk_denemede_sigarsa_tek_kodlama(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "p29", anlatim=False)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    cagrilar = _sahte_kodla(monkeypatch, paket, [12.0])
    paket.main()
    assert cagrilar == ["5M"]


def test_paylasim_ffmpeg_hatasi_anlasilir(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "pf", anlatim=False)
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    (sahte / "ffmpeg").write_text("#!/bin/sh\necho 'kodek bulunamadi' >&2\nexit 1\n")
    (sahte / "ffmpeg").chmod(0o755)
    monkeypatch.setenv("PATH", f"{sahte}:{os.environ['PATH']}")
    with pytest.raises(SystemExit) as e:
        paket.main()
    assert "ffmpeg" in str(e.value.code) and "kodek bulunamadi" in str(e.value.code)
    assert artik(tmp_path / "inc") == []


def test_kodlama_dusunce_eski_paket_butunuyle_eski_kalir(monkeypatch, tmp_path):
    j = is_kur(tmp_path / "pe", anlatim=True)
    p = paket_calistir(j, tmp_path / "inc")
    once = {x.name: x.read_bytes() for x in p.rglob("*") if x.is_file()}
    pj = json.loads((j / "paket.json").read_text())
    pj["aciklama"] = "DEGISEN aciklama."
    (j / "paket.json").write_text(json.dumps(pj))
    (j / "cikti" / "x.mp4").write_bytes((j / "cikti" / "x.mp4").read_bytes() + b"\0")   # video da değişti
    paket = paket_ici(monkeypatch, j, tmp_path / "inc")
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    (sahte / "ffmpeg").write_text("#!/bin/sh\necho 'kodek bulunamadi' >&2\nexit 1\n")
    (sahte / "ffmpeg").chmod(0o755)
    monkeypatch.setenv("PATH", f"{sahte}:{os.environ['PATH']}")
    with pytest.raises(SystemExit):
        paket.main()
    assert {x.name: x.read_bytes() for x in p.rglob("*") if x.is_file()} == once
    assert artik(tmp_path / "inc") == []


def test_kanca_yarim_dosyasi_pakete_girmez(tmp_path):
    j = is_kur(tmp_path / "pky", anlatim=False)
    k = j / "kanca" / "a" / "cikti"
    k.mkdir(parents=True)
    (k / "k1.mp4").write_bytes(b"1")
    (k / "k1.yarim-123.mp4").write_bytes(b"x")
    p = paket_calistir(j, tmp_path / "inc")
    assert sorted(x.name for x in (p / "kancalar").iterdir()) == ["k1.mp4"]


def test_paket_sahipsiz_yarim_gecicileri_siler_yalniz_kendi_isi(tmp_path):
    j = is_kur(tmp_path / "ps", anlatim=False)
    inc = tmp_path / "inc"
    (inc / "2026-01-02-ps").mkdir(parents=True)
    olu = inc / ".ps-paylas.yarim-999999.mp4"
    olu2 = inc / "2026-01-02-ps" / ".ps-paylas.yarim-999998.mp4"
    yasayan = inc / f".ps-paylas.yarim-{os.getppid()}.mp4"
    baska_is = inc / ".baska-paylas.yarim-999997.mp4"
    for f in (olu, olu2, yasayan, baska_is):
        f.write_bytes(b"x")
    paket_calistir(j, inc)
    assert not olu.exists() and not olu2.exists()
    assert yasayan.exists() and baska_is.exists()


def test_paket_sigterm_temizler_ve_143(tmp_path):
    import signal
    import time
    j = is_kur(tmp_path / "pt", anlatim=False)
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    (sahte / "ffmpeg").write_text("#!/bin/sh\nlast=; for a; do last=$a; done\necho yarim > \"$last\"\nsleep 30\n")
    (sahte / "ffmpeg").chmod(0o755)
    inc = tmp_path / "inc"
    env = {**os.environ, "PATH": f"{sahte}:{os.environ['PATH']}", "MOTOR_INCELEME": str(inc)}
    p = subprocess.Popen([sys.executable, str(BIN / "paket.py"), str(j), "--tarih", "2026-01-02"], env=env,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    for _ in range(100):                      # geçici dosya oluşana kadar bekle
        if inc.exists() and any(".yarim" in x.name for x in inc.iterdir()):
            break
        time.sleep(0.1)
    p.send_signal(signal.SIGTERM)
    p.communicate(timeout=30)
    assert p.returncode == 143
    assert artik(inc) == []
