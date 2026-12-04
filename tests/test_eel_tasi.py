import errno
import fcntl
import json
import os
import plistlib
import stat

import pytest


def yaz(yol, metin):
    yol.parent.mkdir(parents=True, exist_ok=True)
    yol.write_text(metin, encoding="utf-8")
    return yol


def agac(kok):
    return {
        yol.relative_to(kok).as_posix(): (
            yol.readlink() if yol.is_symlink() else None if yol.is_dir() else yol.read_bytes()
        )
        for yol in kok.rglob("*")
    }


@pytest.fixture
def repo(tmp_path, monkeypatch):
    import eel_tasi

    depo = tmp_path / "Easter Egg Lab"
    yeni = depo / "kanallar" / "easter-egg-lab"
    yeni.mkdir(parents=True)
    ev = tmp_path / "ev"
    ev.mkdir()
    monkeypatch.setattr(eel_tasi.Path, "home", classmethod(lambda cls: ev))
    monkeypatch.setattr(eel_tasi, "surec_ciktisi", lambda: "")
    monkeypatch.setattr(eel_tasi, "launchctl_ciktisi", lambda: "")
    monkeypatch.setattr(eel_tasi, "ebeveyn_ciktisi", lambda: "")
    return eel_tasi, depo, yeni, ev


def calistir(repo, *argumanlar):
    eel_tasi, depo, _yeni, _ev = repo
    return eel_tasi.main(["--depo", str(depo), *argumanlar])


def test_komut_varsayilan_olarak_kuru_kosar(repo, capsys):
    _eel_tasi, depo, _yeni, _ev = repo
    yaz(depo / "isler" / "ornek.mp4", "video")
    once = agac(depo)
    assert calistir(repo) == 0
    assert "5 bayt" in capsys.readouterr().out
    assert agac(depo) == once


def test_kuru_kosum_alanlari_bildirir_ve_dosya_yazmaz(repo, capsys):
    _eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": str(depo / "inceleme" / "paket")}))
    yaz(yeni / "kuyruk" / "ONAY.md", "izli")
    once = agac(depo)
    assert calistir(repo, "--kuru") == 0
    assert "isler/is/is.json" in capsys.readouterr().out
    assert agac(depo) == once


def test_uygula_ve_geri_sayimlari_ve_orijinal_baytlari_korur(repo):
    _eel_tasi, depo, yeni, _ev = repo
    is_kaydi = yaz(
        depo / "isler" / "is" / "is.json",
        json.dumps({"paket": str(depo / "inceleme" / "paket")}, indent=4),
    )
    kaynak = yaz(depo / "isler" / "is" / "kaynak" / "ham" / "a.mp4", "abc")
    (kaynak.parent.parent / "A.mp4").symlink_to("ham/a.mp4")
    paket = yaz(
        depo / "inceleme" / "paket" / "paket-bilgi.json",
        json.dumps({"video": str(depo / "inceleme" / "paket" / "is.mp4"), "paylas": "paylas.mp4"}),
    )
    yaz(depo / "kesif" / "oturum.json", '{"durum":"konu_bekliyor"}')
    yaz(depo / "kuyruk" / "ONAY.md", "eski izli")
    yaz(yeni / "kuyruk" / "ONAY.md", "yeni izli")
    yaz(depo / "kuyruk" / "gta" / "onaylanan.jsonl", '{"id":"gta--konu"}\n')
    yaz(yeni / "izin" / "SABLON.md", "şablon")
    yaz(depo / "izin" / "izinler.jsonl", '{"url":"https://example.test"}\n')
    yaz(depo / "islenen.jsonl", '{}\n')
    yaz(yeni / "islenen.jsonl", "")
    (yeni / "kesif").mkdir()
    once = agac(depo)

    assert calistir(repo, "--uygula") == 0
    bildirim = json.loads((yeni / ".tasima.json").read_text())
    isler = next(kok for kok in bildirim["kokler"] if kok["eski"] == "isler")
    assert isler["once"] == {
        "dosya": 3, "bayt": len(once["isler/is/is.json"]) + 3 + len("ham/a.mp4"),
    }
    assert isler["once"] == isler["tasindiktan_sonra"]
    assert bildirim["yeniden_yazilan"][0]["alanlar"][0]["eski"] == str(depo / "inceleme" / "paket")
    assert json.loads((yeni / is_kaydi.relative_to(depo)).read_text())["paket"] == str(yeni / "inceleme" / "paket")
    assert json.loads((yeni / paket.relative_to(depo)).read_text())["video"] == str(yeni / "inceleme" / "paket" / "is.mp4")
    assert (yeni / "isler" / "is" / "kaynak" / "A.mp4").read_text() == "abc"
    assert (depo / "kuyruk" / "ONAY.md").read_text() == "eski izli"
    assert (yeni / "kuyruk" / "ONAY.md").read_text() == "yeni izli"
    assert (yeni / "izin" / "SABLON.md").read_text() == "şablon"
    assert not (depo / "izin").exists()

    assert calistir(repo, "--geri") == 0
    assert agac(depo) == once


def test_geri_kaldirilan_koklerin_izinlerini_umasktan_bagimsiz_korur(repo):
    _eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "izin" / "izinler.jsonl", "{}\n")
    yaz(depo / "isler" / "is", "veri")
    (depo / "izin").chmod(0o770)
    (yeni / "isler").mkdir()
    (yeni / "isler").chmod(0o770)
    onceki_umask = os.umask(0o022)
    try:
        assert calistir(repo, "--uygula") == 0
        assert stat.S_IMODE((yeni / "izin").stat().st_mode) == 0o770
        assert calistir(repo, "--geri") == 0
    finally:
        os.umask(onceki_umask)
    assert stat.S_IMODE((depo / "izin").stat().st_mode) == 0o770
    assert stat.S_IMODE((yeni / "isler").stat().st_mode) == 0o770


def test_bilinmeyen_alan_ve_jsonl_satiri_yazmadan_durdurur(repo, capsys):
    _eel_tasi, depo, _yeni, _ev = repo
    eski_yol = str(depo / "isler" / "ornek")
    yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": eski_yol, "ozel": f"yol {eski_yol}"}))
    yaz(depo / "islenen.jsonl", '\n{}\n' + json.dumps({"alan": [eski_yol]}) + "\n")
    once = agac(depo)
    assert calistir(repo, "--kuru") == 1
    kuru = capsys.readouterr()
    assert 'isler/is/is.json' in kuru.out
    assert 'ozel' in kuru.err
    assert 'islenen.jsonl:3' in kuru.err
    assert calistir(repo, "--uygula") == 1
    assert agac(depo) == once


def test_ayni_alandaki_ikinci_eski_yol_ve_yinelenen_alan_atlanmaz(repo, capsys):
    _eel_tasi, depo, _yeni, _ev = repo
    eski_yol = str(depo / "isler" / "ornek")
    yaz(depo / "isler" / "a" / "is.json", json.dumps({"paket": f"{eski_yol} {eski_yol}"}))
    yaz(depo / "isler" / "b" / "is.json", '{"paket":' + json.dumps(eski_yol) + ', "paket":null}')
    once = agac(depo)
    assert calistir(repo, "--uygula") == 1
    hata = capsys.readouterr().err
    assert "isler/a/is.json" in hata
    assert "isler/b/is.json" in hata
    assert agac(depo) == once


def test_kuru_tum_engelleri_raporlar(repo, monkeypatch, capsys):
    eel_tasi, depo, yeni, ev = repo
    yaz(depo / "isler" / ".arayuz.kilitli", "kapı")
    yaz(yeni / "kesif" / "dolu.json", "{}")
    yaz(depo / "kuyruk" / "ONAY.md", "izli")
    yaz(depo / "isler" / "is" / "is.json", '{"durum":"sirada"}')
    unit = ev / "Library" / "LaunchAgents" / "com.example.eel.plist"
    unit.parent.mkdir(parents=True)
    unit.write_bytes(plistlib.dumps({"Label": "com.example.eel", "ProgramArguments": [str(depo / "motor.sh"), "tara"]}))
    monkeypatch.setattr(
        eel_tasi, "surec_ciktisi",
        lambda: f" 99901 /bin/bash {depo}/motor.sh tara\n99902 node {depo}/arayuz/src/ana.ts\n",
    )
    monkeypatch.setattr(eel_tasi, "launchctl_ciktisi", lambda: "PID\tStatus\tLabel\n-\t0\tcom.example.gta6-motor-tara\n")
    once = agac(depo)
    assert calistir(repo, "--kuru") == 1
    hata = capsys.readouterr().err
    for belirtec in (".arayuz.kilitli", "dolu.json", "sirada", "99901", "99902", unit.name, "com.example.gta6-motor-tara"):
        assert belirtec in hata
    assert calistir(repo, "--uygula") == 1
    assert agac(depo) == once


def test_flock_acikken_durur_ve_bayat_dosyayi_tasir(repo, capsys):
    _eel_tasi, depo, yeni, _ev = repo
    kilit = yaz(depo / "kuyruk" / ".uretim-kilit", "")
    with kilit.open("rb") as acik:
        fcntl.flock(acik, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert calistir(repo, "--uygula") == 1
        assert ".uretim-kilit" in capsys.readouterr().err
    assert calistir(repo, "--uygula") == 0
    assert (yeni / "kuyruk" / ".uretim-kilit").is_file()


def test_uygula_kismi_rename_hatasinda_tasimalari_geri_alir(repo, monkeypatch):
    eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "a", "ilk")
    yaz(depo / "kesif" / "b", "ikinci")
    (yeni / "isler").mkdir()
    once = agac(depo)
    rename = eel_tasi.os.rename

    def kesintili_rename(eski, hedef):
        if eski == depo / "kesif":
            raise OSError(errno.EXDEV, "farklı birim")
        rename(eski, hedef)

    monkeypatch.setattr(eel_tasi.os, "rename", kesintili_rename)
    assert calistir(repo, "--uygula") == 1
    assert agac(depo) == once


def test_geri_sonradan_degiseni_korur(repo):
    _eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": str(depo / "inceleme" / "paket")}))
    assert calistir(repo, "--uygula") == 0
    hedef = yeni / "isler" / "is" / "is.json"
    hedef.write_text(hedef.read_text().replace("/paket", "/baska"))
    once = agac(depo)
    assert calistir(repo, "--geri") == 1
    assert agac(depo) == once


@pytest.mark.parametrize(("kip", "durum"), [("--uygula", "uygulanıyor"), ("--geri", "geri alınıyor")])
def test_isaret_yayinlaninca_baslayan_studyo_tasimayi_engeller(repo, kip, durum, monkeypatch):
    eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "ornek", "veri")
    if kip == "--geri":
        assert calistir(repo, "--uygula") == 0
    bildirim = yeni / ".tasima.json"
    once = agac(depo)

    def surecler():
        if bildirim.exists() and json.loads(bildirim.read_text())["durum"] == durum:
            return f"50212 node {depo}/arayuz/src/ana.ts\n"
        return ""

    monkeypatch.setattr(eel_tasi, "surec_ciktisi", surecler)
    assert calistir(repo, kip) == 1
    assert agac(depo) == once


def test_ilgisiz_launchagent_engellemez(repo):
    _eel_tasi, depo, _yeni, ev = repo
    yaz(depo / "isler" / "ornek", "veri")
    yol = ev / "Library" / "LaunchAgents" / "com.example.tracker.plist"
    yol.parent.mkdir(parents=True)
    yol.write_bytes(plistlib.dumps({
        "Label": "com.example.tracker",
        "ProgramArguments": ["python3", "/another/project/bin/tracker.py"],
    }))
    assert calistir(repo, "--kuru") == 0


@pytest.mark.parametrize(("kok", "dosya"), [("kuyruk", "ONAY.md"), ("izin", "SABLON.md")])
def test_izli_sablon_yerinde_dizin_veya_bag_varsa_durur(repo, kok, dosya, capsys):
    _eel_tasi, depo, yeni, _ev = repo
    eski = depo / kok / dosya
    eski.mkdir(parents=True)
    (yeni / kok).mkdir()
    (yeni / kok / dosya).symlink_to("yok")
    once = agac(depo)
    assert calistir(repo, "--kuru") == 1
    hata = capsys.readouterr().err
    assert str(eski) in hata
    assert str(yeni / kok / dosya) in hata
    assert agac(depo) == once


class Kesildi(BaseException):
    """Betik içi hata toparlayıcısına uğramayan ani süreç kesintisi."""


def test_geri_tasima_ortasinda_kopan_kuyrugu_toparlar(repo, monkeypatch):
    eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "kuyruk" / "ONAY.md", "eski izli")
    yaz(yeni / "kuyruk" / "ONAY.md", "yeni izli")
    yaz(depo / "kuyruk" / "a", "ilk")
    yaz(depo / "kuyruk" / "b", "ikinci")
    yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": str(depo / "inceleme" / "paket")}))
    once = agac(depo)
    rename = eel_tasi.os.rename

    def kesintili_rename(eski, hedef):
        rename(eski, hedef)
        if eski == depo / "kuyruk" / "a":
            raise Kesildi

    with monkeypatch.context() as mp:
        mp.setattr(eel_tasi.os, "rename", kesintili_rename)
        with pytest.raises(Kesildi):
            calistir(repo, "--uygula")
    assert (yeni / "kuyruk" / "a").exists()
    assert (depo / "kuyruk" / "b").exists()
    assert json.loads((yeni / ".tasima.json").read_text())["durum"] == "uygulanıyor"
    assert calistir(repo, "--geri") == 0
    assert agac(depo) == once


def test_geri_kendisi_kesilirse_izin_ve_yeniden_yazilan_dosyayi_toparlar(repo, monkeypatch):
    eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "izin" / "izinler.jsonl", "{}\n")
    yaz(depo / "izin" / "diger", "ilk")
    yaz(yeni / "izin" / "SABLON.md", "izli")
    yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": str(depo / "inceleme" / "paket")}))
    once = agac(depo)
    assert calistir(repo, "--uygula") == 0
    rename = eel_tasi.os.rename

    def kesintili_rename(eski, hedef):
        rename(eski, hedef)
        if eski == yeni / "izin" / "diger":
            raise Kesildi

    with monkeypatch.context() as mp:
        mp.setattr(eel_tasi.os, "rename", kesintili_rename)
        with pytest.raises(Kesildi):
            calistir(repo, "--geri")
    assert (depo / "izin" / "diger").exists()
    assert (yeni / "izin" / "izinler.jsonl").exists()
    assert json.loads((yeni / ".tasima.json").read_text())["durum"] == "geri alınıyor"
    assert calistir(repo, "--geri") == 0
    assert agac(depo) == once


def test_yol_yazimi_sonrasi_kesinti_ve_artik_gecici_dosya_toparlanir(repo, monkeypatch):
    eel_tasi, depo, yeni, _ev = repo
    eski = yaz(depo / "isler" / "is" / "is.json", json.dumps({"paket": str(depo / "inceleme" / "paket")}))
    hedef = yeni / eski.relative_to(depo)
    once = agac(depo)
    replace = eel_tasi.os.replace

    def kesintili_replace(kaynak, yeni_yol):
        replace(kaynak, yeni_yol)
        if yeni_yol == hedef:
            raise Kesildi

    with monkeypatch.context() as mp:
        mp.setattr(eel_tasi.os, "replace", kesintili_replace)
        with pytest.raises(Kesildi):
            calistir(repo, "--uygula")
    assert str(yeni / "inceleme") in hedef.read_text()
    bildirim = json.loads((yeni / ".tasima.json").read_text())
    yaz(yeni / (".eel-tasi-" + bildirim["kimlik"] + "-yarim"), "yarım atomik yazım")
    assert calistir(repo, "--geri") == 0
    assert agac(depo) == once


def test_gecmis_olay_iletisi_ve_kurgu_onbellegi_dokunulmadan_tasinir(repo, capsys):
    _eel_tasi, depo, yeni, _ev = repo
    eski = str(depo / "isler" / "is" / "kaynak" / "a.mp4")
    olay = yaz(depo / "isler" / "is" / "olaylar.jsonl", json.dumps({"ileti": f"{eski} (45 sn)"}) + "\n")
    onbellek = yaz(depo / "isler" / "is" / "ara" / "cekim" / "kimlik.json", json.dumps({json.dumps([eski, 3, 1]): "x"}))
    olay_bayt, onbellek_bayt = olay.read_bytes(), onbellek.read_bytes()
    assert calistir(repo, "--kuru") == 0
    assert "dokunulmayacak" in capsys.readouterr().out
    assert calistir(repo, "--uygula") == 0
    assert (yeni / "isler" / "is" / "olaylar.jsonl").read_bytes() == olay_bayt
    assert (yeni / "isler" / "is" / "ara" / "cekim" / "kimlik.json").read_bytes() == onbellek_bayt


def test_canli_surec_yokken_bayat_durum_tasimayi_engellemez(repo, capsys):
    _eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "is" / "is.json", '{"durum":"calisiyor"}')
    assert calistir(repo, "--uygula") == 0
    assert "bayat durum" in capsys.readouterr().out
    assert (yeni / "isler" / "is" / "is.json").exists()


def test_bayat_durum_kilit_varken_engeller(repo, capsys):
    _eel_tasi, depo, _yeni, _ev = repo
    yaz(depo / "isler" / "is" / "is.json", '{"durum":"calisiyor"}')
    yaz(depo / "isler" / ".arayuz.kilitli", "")
    assert calistir(repo, "--kuru") != 0
    cikti = capsys.readouterr()
    assert "süren iş" in cikti.out + cikti.err


@pytest.mark.parametrize("hedef", ["MUTLAK", "../../disari"])
def test_kirilacak_sembolik_bag_durdurur(repo, hedef, capsys):
    _eel_tasi, depo, _yeni, _ev = repo
    yaz(depo / "isler" / "is" / "a.txt", "x")
    (depo / "isler" / "is" / "bag").symlink_to(str(depo / "isler" / "is" / "a.txt") if hedef == "MUTLAK" else hedef)
    assert calistir(repo, "--kuru") != 0
    cikti = capsys.readouterr()
    assert "sembolik bağ" in cikti.out + cikti.err


def test_ust_surec_zinciri_kendini_disarida_birakir(repo):
    eel_tasi, _depo, _yeni, _ev = repo
    pid = os.getpid()
    zincir = eel_tasi.ust_surecler([f"{pid} 500", "500 400", "400 1", "700 1"])
    assert {pid, 500, 400} <= zincir and 700 not in zincir


def test_depo_disini_mutlak_gosteren_bag_tasinir(repo):
    _eel_tasi, depo, yeni, _ev = repo
    yaz(depo / "isler" / "is" / "a.txt", "x")
    (depo / "isler" / "is" / "C.mp4").symlink_to("/olmayan/eski/masaustu/C.mp4")
    assert calistir(repo, "--uygula") == 0
    assert os.readlink(yeni / "isler" / "is" / "C.mp4") == "/olmayan/eski/masaustu/C.mp4"
