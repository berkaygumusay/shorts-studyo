import json, os, subprocess, sys

import pytest
from pathlib import Path

BIN = Path(__file__).resolve().parent.parent / "bin"
RDR = "Red Dead Redemption 2"
RID = "red-dead-redemption-2--bigfoot"


def calistir(betik, tmp, *args, path=None, env_ek=None):
    env = {**os.environ, "MOTOR_KUYRUK": str(tmp), **(env_ek or {})}
    if path:
        env["PATH"] = f"{path}:{env['PATH']}"
    return subprocess.run([sys.executable, str(BIN / betik), *args], capture_output=True, text=True, env=env)


def video(i, kanal):
    return {"id": i, "url": f"https://y/{i}", "baslik": "b", "kanal": kanal, "etiket": "@" + kanal,
            "tarih": "20260101", "izlenme": 1, "sure": 30, "supheli": False}


def tarama_yaz(dizin, kimlik, kanallar, kara=()):
    dizin.mkdir(parents=True, exist_ok=True)
    s = {"id": kimlik, "ornek_baslik": "Bigfoot", "videolar": [video(f"v{i}", k) for i, k in enumerate(kanallar)],
         "makine_puani": 5, "kara_liste_isareti": list(kara), "oyun": {"ad": RDR}, "tur": "gizem"}
    (dizin / "tarama-2026-01-01.jsonl").write_text(json.dumps(s) + "\n")


def test_ayri_oyunlar_karismaz(tmp_path):
    kok = tmp_path / "kok"
    kok.mkdir()
    (kok / "dogrulama.json").write_text(json.dumps({"bigfoot": {"id": "bigfoot", "durum": "onaylandi", "ek_kaynak": []}}))
    once = (kok / "dogrulama.json").read_bytes()
    tarama_yaz(kok / "red-dead-redemption-2", RID, ["A", "B"])
    r = calistir("dogrula.py", kok, "--oyun", RDR)
    assert r.returncode == 0, r.stderr
    d = json.loads((kok / "red-dead-redemption-2" / "dogrulama.json").read_text())
    assert d[RID]["durum"] == "hazir" and d[RID]["video_kaynak"] == 2
    assert (kok / "dogrulama.json").read_bytes() == once


def test_video_kaynak_ek_kaynagi_saymaz(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A"])
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", f"{RID}=https://haber/x")
    assert r.returncode == 0, r.stderr
    k = json.loads((tmp_path / "red-dead-redemption-2" / "dogrulama.json").read_text())[RID]
    assert k["bagimsiz_kaynak"] == 2 and k["durum"] == "hazir" and k["video_kaynak"] == 1


def test_onayla_dizini_kimlikten_bulur(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    r = calistir("dogrula.py", tmp_path, "--onayla", RID)
    assert r.returncode == 0, r.stderr
    satirlar = (tmp_path / "red-dead-redemption-2" / "onaylanan.jsonl").read_text().splitlines()
    assert len(satirlar) == 1 and json.loads(satirlar[0])["id"] == RID
    assert not (tmp_path / "onaylanan.jsonl").exists()


def test_kara_liste_onaylanamaz(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"], kara=["spoiler"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    r = calistir("dogrula.py", tmp_path, "--onayla", RID)
    assert r.returncode != 0
    assert not (tmp_path / "red-dead-redemption-2" / "onaylanan.jsonl").exists()


def test_gecersiz_oyun_adi_temiz_hata(tmp_path):
    r = calistir("dogrula.py", tmp_path, "--oyun", "原神")
    assert r.returncode == 1 and "Traceback" not in r.stderr


def test_topla_bilinmeyen_aday(tmp_path):
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    isaret = tmp_path / "cagrildi"
    yt = sahte / "yt-dlp"
    yt.write_text(f"#!/bin/sh\ntouch {isaret}\nexit 1\n")
    yt.chmod(0o755)
    kuyruk = tmp_path / "kuyruk"
    kuyruk.mkdir()
    isler = BIN.parent / "kanallar/easter-egg-lab/isler/x"
    assert not isler.exists()
    args = ("x", "https://example.invalid/1", "--aday", "yok--boyle")
    r = calistir("topla.py", kuyruk, *args, path=sahte)
    assert r.returncode == 1 and "yok--boyle" in r.stderr and "Traceback" not in r.stderr
    assert not isaret.exists() and not isler.exists()
    # dosya var ama aday yok: yine açık hata
    (kuyruk / "yok").mkdir()
    (kuyruk / "yok" / "onaylanan.jsonl").write_text(json.dumps({"id": "yok--baska", "videolar": []}) + "\n")
    r = calistir("topla.py", kuyruk, *args, path=sahte)
    assert r.returncode == 1 and "yok--boyle" in r.stderr
    assert not isaret.exists() and not isler.exists()


def test_baska_oyunun_taramasi_koke_yazilmaz(tmp_path):
    oyun_dizin = tmp_path / "red-dead-redemption-2"
    tarama_yaz(oyun_dizin, RID, ["A", "B"])
    r = calistir("dogrula.py", tmp_path, "--tarama", str(oyun_dizin / "tarama-2026-01-01.jsonl"))
    assert r.returncode == 1 and RID in r.stderr and "--oyun" in r.stderr
    assert not (tmp_path / "dogrulama.json").exists() and not (tmp_path / "ONAY.md").exists()


def test_ek_kaynak_hatalari(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A"])
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", "bicimsiz")
    assert r.returncode == 1 and "bicimsiz" in r.stderr and "Traceback" not in r.stderr
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", "yok--x=https://h/y")
    assert r.returncode == 0 and "yok--x" in r.stderr


def sahte_ytdlp(tmp_path):
    sahte = tmp_path / "sahte"
    sahte.mkdir(exist_ok=True)
    yt = sahte / "yt-dlp"
    yt.write_text("#!/bin/sh\nexit 1\n")
    yt.chmod(0o755)
    return sahte


def test_oyun_ve_tur_onaylanana_tasinir(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    d = json.loads((tmp_path / "red-dead-redemption-2" / "dogrulama.json").read_text())[RID]
    assert d["oyun"] == {"ad": RDR} and d["tur"] == "gizem"
    assert calistir("dogrula.py", tmp_path, "--onayla", RID).returncode == 0
    k = json.loads((tmp_path / "red-dead-redemption-2" / "onaylanan.jsonl").read_text().splitlines()[0])
    assert k["oyun"] == {"ad": RDR} and k["tur"] == "gizem"


def test_eski_tarama_satiri_oyunsuz_calisir(tmp_path):
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": [video("v0", "A"), video("v1", "B")], "makine_puani": 5}
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    assert calistir("dogrula.py", tmp_path).returncode == 0
    assert calistir("dogrula.py", tmp_path, "--onayla", "bigfoot").returncode == 0
    k = json.loads((tmp_path / "onaylanan.jsonl").read_text().splitlines()[0])
    assert "oyun" not in k and "tur" not in k


def test_topla_aday_is_json_yazar_indirmeden_once(tmp_path):
    sahte = sahte_ytdlp(tmp_path)
    kuyruk, isler = tmp_path / "kuyruk", tmp_path / "isler"
    (kuyruk / "red-dead-redemption-2").mkdir(parents=True)
    (kuyruk / "red-dead-redemption-2" / "onaylanan.jsonl").write_text(json.dumps(
        {"id": RID, "oyun": {"ad": RDR, "kisa_ad": "RDR2"}, "tur": "gizem", "videolar": [{"url": "https://y/1"}]}) + "\n")
    env = {"MOTOR_ISLER": str(isler)}
    r = calistir("topla.py", kuyruk, "vamp", "--aday", RID, path=sahte, env_ek=env)
    assert r.returncode == 3, r.stderr   # BİLEREK DEĞİŞTİ: yt-dlp hep düşer -> meta hatası + <2 kaynak = çıkış 3 (eskiden 0); is.json yine yazılır
    is_json = json.loads((isler / "vamp" / "is.json").read_text())
    assert is_json == {"aday": RID, "oyun": {"ad": RDR, "kisa_ad": "RDR2", "takma_adlar": [], "yayinci": None}, "tur": "gizem"}
    assert not (BIN.parent / "kanallar/easter-egg-lab/isler/vamp").exists()
    # var olan is.json: yalnız üç anahtar güncellenir, ötekiler kalır
    (isler / "vamp" / "is.json").write_text(json.dumps({"aday": "eski", "baska": 1}))
    assert calistir("topla.py", kuyruk, "vamp", "--aday", RID, path=sahte, env_ek=env).returncode == 3
    g = json.loads((isler / "vamp" / "is.json").read_text())
    assert g["aday"] == RID and g["baska"] == 1 and g["tur"] == "gizem" and g["oyun"]["ad"] == RDR


def test_topla_oyunsuz_aday_varsayilan_oyun(tmp_path):
    sahte = sahte_ytdlp(tmp_path)
    (tmp_path / "onaylanan.jsonl").write_text(json.dumps({"id": "bigfoot", "videolar": []}) + "\n")
    r = calistir("topla.py", tmp_path, "bf", "--aday", "bigfoot", path=sahte, env_ek={"MOTOR_ISLER": str(tmp_path / "isler")})
    assert r.returncode == 0, r.stderr
    j = json.loads((tmp_path / "isler" / "bf" / "is.json").read_text())
    assert j["oyun"]["ad"] == "GTA 6" and j["tur"] is None and j["aday"] == "bigfoot"



@pytest.mark.parametrize("ad", ["Grand Theft Auto VI", "GTA VI"])
def test_gta_yazimlari_kok_kuyruga_gider(tmp_path, ad):
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": [video("v0", "A"), video("v1", "B")], "makine_puani": 5}
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    r = calistir("dogrula.py", tmp_path, "--oyun", ad)
    assert r.returncode == 0, r.stderr
    assert (tmp_path / "dogrulama.json").exists() and not any(p.is_dir() for p in tmp_path.iterdir())


def test_tiklanabilir_tek_tanimdan(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"])        # 2 kanal
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    d = json.loads((tmp_path / "red-dead-redemption-2" / "dogrulama.json").read_text())[RID]
    assert d["durum"] == "hazir" and d["tiklanabilir"] is True
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A"])             # 1 kanal + 1 ek bağlantı
    r = calistir("dogrula.py", tmp_path, "--oyun", RDR, "--ek-kaynak", f"{RID}=https://haber/x")
    assert r.returncode == 0, r.stderr
    d = json.loads((tmp_path / "red-dead-redemption-2" / "dogrulama.json").read_text())[RID]
    assert d["durum"] == "hazir" and d["video_kaynak"] == 1 and d["tiklanabilir"] is False


def test_kok_calismasi_rdr_kuyrugunu_degistirmez(tmp_path):
    rdr = tmp_path / "red-dead-redemption-2"
    tarama_yaz(rdr, RID, ["A", "B"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    once = (rdr / "dogrulama.json").read_bytes()
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": [video("v9", "A")], "makine_puani": 1}
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    assert calistir("dogrula.py", tmp_path).returncode == 0          # --oyun yok: kök kuyruk
    assert (rdr / "dogrulama.json").read_bytes() == once
    assert (tmp_path / "dogrulama.json").exists()


@pytest.mark.parametrize("sil", ["id", "ornek_baslik", "videolar", "makine_puani"])
def test_tarama_satiri_eksik_anahtar_temiz_hata(tmp_path, sil):
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": [video("v0", "A")], "makine_puani": 5}
    del s[sil]
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    r = calistir("dogrula.py", tmp_path)
    assert r.returncode == 1 and "Traceback" not in r.stderr and f"'{sil}'" in r.stderr and "tarama satırı 1" in r.stderr
    assert not (tmp_path / "dogrulama.json").exists() and not (tmp_path / "ONAY.md").exists()


def test_tarama_videosunda_eksik_kanal_temiz_hata(tmp_path):
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": [{"url": "https://y/1"}], "makine_puani": 5}
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    r = calistir("dogrula.py", tmp_path)
    assert r.returncode == 1 and "Traceback" not in r.stderr and "'kanal'" in r.stderr and "bigfoot" in r.stderr


def kimlikli(i, kanal, kimlik):
    return {**video(i, kanal), "kanal_kimligi": kimlik}


def kaynak_say(tmp_path, videolar):
    s = {"id": "bigfoot", "ornek_baslik": "B", "videolar": videolar, "makine_puani": 5}
    (tmp_path / "tarama-1.jsonl").write_text(json.dumps(s) + "\n")
    r = calistir("dogrula.py", tmp_path)
    assert r.returncode == 0, r.stderr
    return json.loads((tmp_path / "dogrulama.json").read_text())["bigfoot"]


def test_kaynak_ayni_ad_farkli_kimlik(tmp_path):
    assert kaynak_say(tmp_path, [kimlikli("a", "X", "UC1"), kimlikli("b", "X", "UC2")])["video_kaynak"] == 2


def test_kaynak_farkli_ad_ayni_kimlik(tmp_path):
    d = kaynak_say(tmp_path, [kimlikli("a", "X", "UC1"), kimlikli("b", "Y", "UC1")])
    assert d["video_kaynak"] == 1 and d["tiklanabilir"] is False


def test_kaynak_kimliksiz_video_kimlikli_varken_sayilmaz(tmp_path):
    assert kaynak_say(tmp_path, [kimlikli("a", "X", "UC1"), kimlikli("b", "Y", None)])["video_kaynak"] == 1


def test_kaynak_hic_kimlik_yoksa_ada_gore(tmp_path):
    assert kaynak_say(tmp_path, [video("a", "X"), video("b", "Y"), video("c", "Y")])["video_kaynak"] == 2


def test_onaylanan_kayitta_tiklanabilir(tmp_path):
    tarama_yaz(tmp_path / "red-dead-redemption-2", RID, ["A", "B"])
    assert calistir("dogrula.py", tmp_path, "--oyun", RDR).returncode == 0
    assert calistir("dogrula.py", tmp_path, "--onayla", RID).returncode == 0
    K = tmp_path / "red-dead-redemption-2"
    d = json.loads((K / "dogrulama.json").read_text())[RID]
    k = json.loads((K / "onaylanan.jsonl").read_text().splitlines()[0])
    assert d["durum"] == "onaylandi" and d["tiklanabilir"] is True
    assert k["durum"] == "hazir" and k["tiklanabilir"] is True   # kayıt onay anındaki değeri taşır


def test_topla_kanal_kimligiyle_eler(tmp_path):
    sahte = tmp_path / "sahte"
    sahte.mkdir()
    yt = sahte / "yt-dlp"
    yt.write_text("""#!/bin/sh
case "$*" in
  *--skip-download*)
    for a in "$@"; do u="$a"; done
    id="${u##*/}"
    printf '{"id":"%s","channel":"Ad %s","channel_id":"UCAYNI","uploader_id":"@u","webpage_url":"%s","upload_date":"20260101","duration":30,"title":"t"}\\n' "$id" "$id" "$u"
    ;;
  *)
    for a in "$@"; do u="$a"; done
    while [ $# -gt 0 ]; do
      if [ "$1" = "-o" ]; then o="$2"; fi
      shift
    done
    d="$(dirname "$o")"; id="${u##*/}"
    echo "$id" >> "$d/indirilen.txt"
    cp "$GECERLI_MP4" "$d/$id.mp4"
    ;;
esac
""")
    yt.chmod(0o755)
    # BİLEREK DEĞİŞTİ: sahte indirme artık geçerli bir mp4 yazar (boş dosya "yarım/bozuk" sayılıp silinir)
    gecerli = tmp_path / "gecerli.mp4"
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=64x64:r=10:d=1",
                    "-pix_fmt", "yuv420p", str(gecerli)], check=True)
    isler = tmp_path / "isler"
    r = calistir("topla.py", tmp_path / "kuyruk", "is1", "https://y/vid1", "https://y/vid2", "--whisper-yok",
                 path=sahte, env_ek={"MOTOR_ISLER": str(isler), "GECERLI_MP4": str(gecerli)})
    assert r.returncode == 0, r.stderr
    indirilen = (isler / "is1" / "kaynak" / "ham" / "indirilen.txt").read_text().splitlines()
    assert indirilen == ["vid1"]
