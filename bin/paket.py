#!/usr/bin/env python3
"""İNCELEME PAKETİ: yüklenmemiş paket -> <inceleme kökü>/<tarih>-<ad>/.

İçerik: video (tam kalite), <ad>-paylas.mp4 (720p, < 30 MB), kanca klipleri (varsa), KONTROL.md, kontrol kareleri,
YAYIN.md (3 başlık önerisi, açıklama taslağı, sabit yorum önerisi, etiketler). Açıklamadaki künye bloğu
kaynaklar sözlüğünden otomatik yazılır; oyunun "Not affiliated with …" notu ve kaynak linkleri zorunludur
(eksikse betik durur). Metinler isler/<ad>/paket.json'dan gelir (Ajan adımı yazar).
Otomatik yükleme YOK: yükleme kullanıcı onayıyla, elle yapılır.

Kullanım: paket.py <iş klasörü> [--tarih 2026-11-20]
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import signal
import subprocess
import sys
from pathlib import Path

import gecici_muzik
import oyun as oyunmod

BIN = Path(__file__).resolve().parent
ILK_MAXRATE = ("5M", "10M")     # paylaşım kopyası: önce bu (maxrate, bufsize)
AZAMI_MB = 30                   # paylaşım kopyası bunun altında kalmalı


def hiz_bps(s):
    """'5M' / '3500k' / '3500000' -> bit/sn."""
    s = str(s).strip()
    kat = {"k": 1e3, "K": 1e3, "M": 1e6}.get(s[-1:], 1)
    return int(float(s[:-1] if kat != 1 else s) * kat)


def atomik_yaz(yol, metin):
    ara = yol.with_name(yol.name + ".tmp")
    try:
        ara.write_text(metin)
        os.replace(ara, yol)
    finally:
        if ara.exists():
            ara.unlink()


def kopyala(kaynak, hedef):
    """Geçici dosyaya kopyala, sonra os.replace: yarım kopya kalmaz, eski dosya kesintide korunur."""
    ara = hedef.with_name(hedef.name + ".tmp")
    try:
        shutil.copy2(kaynak, ara)
        os.replace(ara, hedef)
    finally:
        if ara.exists():
            ara.unlink()


def kodla(video, hedef, maxrate, bufsize):
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(video), "-vf", "scale=720:1280",
                        "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-maxrate", maxrate, "-bufsize", bufsize,
                        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(hedef)],
                       capture_output=True, text=True, errors="replace")
    if r.returncode:
        sys.exit("paylaşım kopyası: ffmpeg başarısız: " + (" | ".join(r.stderr.strip().splitlines()[-3:]) or "?"))


def paylasim_kopyasi(video, ara, sure):
    """720p kopyayı `ara` dosyasına kodlar (< AZAMI_MB). Büyük çıkarsa bir kez daha, süreye göre hesaplanan daha düşük
    maxrate ile dener. Yerine koymak çağıranın işi (önce kodlama, sonra paket dizinine dokunulur). -> MB"""
    dusuk = min(0.7 * hiz_bps(ILK_MAXRATE[0]), (0.9 * AZAMI_MB * 1e6 * 8 / sure - 160_000) if sure else 3.5e6)
    dusuk = max(int(dusuk), 300_000)
    for maxrate, bufsize in (ILK_MAXRATE, (str(dusuk), str(2 * dusuk))):
        kodla(video, ara, maxrate, bufsize)
        mb = ara.stat().st_size / 1e6
        if mb < AZAMI_MB:
            return mb
    sys.exit(f"paylaşım kopyası {mb:.1f} MB (>= {AZAMI_MB}); düşük maxrate ({dusuk} bit/sn) ile de sığmadı")


def sahipsiz_temizle(klasorler, ad):
    """Bu işin önceki (öldürülmüş) koşusundan kalan `.<ad>-paylas.yarim-<pid>.mp4` geçicilerini sil (pid yaşamıyorsa)."""
    onek, son = f".{ad}-paylas.yarim-", ".mp4"
    for k in klasorler:
        if not k.is_dir():
            continue
        for f in k.glob(f"{onek}*{son}"):
            try:
                os.kill(int(f.name[len(onek):-len(son)]), 0)
            except ProcessLookupError:
                f.unlink(missing_ok=True)
            except (ValueError, OSError):
                pass


def muzik_kunyesi(is_dizini):
    ses = is_dizini / "ses"
    try:
        veri = json.loads((ses / "muzik.json").read_text(encoding="utf-8"))
        if (isinstance(veri, dict) and veri.get("gecici") is False and isinstance(veri.get("lisans"), dict)
                and all(veri["lisans"].get(k) for k in ("tur", "kaynak"))):
            try:
                ozet = gecici_muzik.ozet(ses / "muzik.wav")
            except OSError:
                ozet = None
            if ozet != {"boyut": veri.get("boyut"), "sha256": veri.get("sha256")}:
                print("UYARI: muzik.wav özeti muzik.json ile uyuşmuyor; müzik lisansı pakete eklenmedi", file=sys.stderr)
                return None
            return {k: veri[k] for k in ("kimlik", "ad", "sanatci", "lisans")}
    except (OSError, ValueError, KeyError):
        pass
    return None


def sfx_kunyeleri(is_dizini, tablo):
    """Kurguda kullanılan her kitaplık efektini bir kez kredilendir."""
    sfx = tablo.get("sfx")
    if not isinstance(sfx, list) or not sfx:
        return []
    dizin = is_dizini / "ses" / "sfx"
    try:
        if dizin.resolve() != dizin:
            return []
    except (OSError, RuntimeError):
        return []
    kunyeler = {}
    for girdi in sfx:
        dosya = girdi.get("dosya") if isinstance(girdi, dict) else None
        eslesme = re.fullmatch(r"ses/sfx/(m-[a-z0-9]{10})\.wav", dosya) if isinstance(dosya, str) else None
        if not eslesme:
            continue
        kimlik = eslesme[1]
        if kimlik in kunyeler:
            continue
        ses = is_dizini / dosya
        yol = dizin / f"{kimlik}.json"
        try:
            if ses.is_symlink() or not ses.is_file() or yol.is_symlink() or not yol.is_file():
                continue
            veri = json.loads(yol.read_text(encoding="utf-8"))
            if not isinstance(veri, dict) or veri.get("kimlik") != kimlik:
                continue
            lisans = veri.get("lisans")
            if (all(isinstance(veri.get(k), str) for k in ("ad", "sanatci")) and isinstance(lisans, dict)
                    and all(isinstance(lisans.get(k), str) and lisans[k].strip() for k in ("tur", "kaynak"))):
                kunyeler[kimlik] = {k: veri[k] for k in ("kimlik", "ad", "sanatci", "lisans")}
        except (OSError, ValueError):
            continue
    return list(kunyeler.values())


def yayin_ekleri(is_dizini, hedef):
    r = subprocess.run(["uv", "run", "--offline", "--script", str(BIN / "yayin_paketi.py"), str(is_dizini), str(hedef)],
                       capture_output=True, text=True, errors="replace")
    if r.returncode:
        satirlar = r.stderr.strip().splitlines()
        raise ValueError(satirlar[-1] if satirlar else f"çıkış {r.returncode}")
    kapak = json.loads((hedef / "kapak" / "kapak.json").read_text(encoding="utf-8"))["adaylar"]
    srt = hedef / f"{is_dizini.name}.srt"
    return kapak, srt.name if srt.is_file() else None


def main():
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))   # iptalde finally çalışsın: geçici silinir
    ap = argparse.ArgumentParser()
    ap.add_argument("is_klasoru")
    ap.add_argument("--tarih", type=dt.date.fromisoformat, default=dt.date.today())
    a = ap.parse_args()
    oyunmod.eel_verisini_denetle()
    tarih = a.tarih.isoformat()
    J = Path(a.is_klasoru).resolve()
    T = json.loads((J / "cekimler.json").read_text())
    P = json.loads((J / "paket.json").read_text())
    ad = J.name
    oyun = oyunmod.is_oyunu(J, T["ayar"])
    kok = oyunmod.inceleme_koku()
    hedef = kok / f"{tarih}-{ad}"
    video = J / T["ayar"]["cikti"]
    paylas = hedef / f"{ad}-paylas.mp4"
    kunye = ["Clips:"]
    for h, s in T["kaynaklar"].items():
        kunye.append(f"- {s['kanal']} ({s['etiket']}): {s['url']}")
    aciklama = P["aciklama"].rstrip() + "\n\n" + "\n".join(kunye) + "\n\n" + oyunmod.uyari_notu(oyun) + "\n\n" + " ".join(P.get("hashtag", []))
    for s in T["kaynaklar"].values():
        if s["url"] not in aciklama:
            sys.exit(f"açıklamada kaynak linki eksik: {s['url']}")
    kok.mkdir(parents=True, exist_ok=True)
    sahipsiz_temizle([kok, hedef], ad)
    ara_paylas = kok / f".{ad}-paylas.yarim-{os.getpid()}.mp4"
    try:
        # ÖNCE paylaşım kopyası kodlanır: düşerse paket dizinine hiç dokunulmamış olur (eski paket bütünüyle eski kalır)
        mb = paylasim_kopyasi(video, ara_paylas, float(T["ayar"].get("sure") or 0))
        hedef.mkdir(parents=True, exist_ok=True)
        kopyala(video, hedef / f"{ad}.mp4")
        os.replace(ara_paylas, paylas)
    finally:
        if ara_paylas.exists():
            ara_paylas.unlink()
    kanca_dir = hedef / "kancalar"
    for k in sorted(x for x in (J / "kanca").glob("*/cikti/*.mp4") if ".yarim" not in x.name) if (J / "kanca").exists() else []:
        kanca_dir.mkdir(exist_ok=True)
        kopyala(k, kanca_dir / k.name)
    anlatim = J / "ses" / "anlatim.wav"   # müziksiz anlatım (galeri arayüzü için)
    if anlatim.exists():
        (hedef / "ses").mkdir(exist_ok=True)
        kopyala(anlatim, hedef / "ses" / "anlatim.wav")
    for f in ("KONTROL.md", "metin.md"):
        if (J / f).exists():
            kopyala(J / f, hedef / f)
    kk = hedef / "kontrol"
    kk.mkdir(exist_ok=True)
    for f in (J / "kontrol").glob("*.jpg"):
        kopyala(f, kk / f.name)
    if (J / "kontrol" / "kare-0.2.png").exists():
        kopyala(J / "kontrol" / "kare-0.2.png", kk / "kare-0.2.png")

    izin = {}
    ip = oyunmod.izin_koku() / "izinler.jsonl"
    sablon = ip.with_name("SABLON.md")
    if sablon.is_relative_to(BIN.parent):
        sablon = sablon.relative_to(BIN.parent)
    if ip.exists():
        for x in ip.read_text().splitlines():
            if x.strip():
                r = json.loads(x)
                izin[r["url"]] = r
    izin_satir = "; ".join(
        f"{s['kanal']}: " + (("istenmedi") if s["url"] not in izin else
                             f"istendi {izin[s['url']]['istek_tarihi']}, cevap: {izin[s['url']].get('cevap') or 'yok'}")
        for s in T["kaynaklar"].values())
    md = [f"# YAYIN — {ad} (YÜKLENMEDİ; kullanıcı onayı bekler)", "",
          f"- **İzin durumu:** {izin_satir}  (şablon: `{sablon}`, metin: `bin/izin.py mesaj <iş>`; "
          "motor mesaj göndermez)",
          f"- Video: `{ad}.mp4` · paylaşım kopyası: `{paylas.name}` ({mb:.1f} MB)",
          f"- Kanca klipleri: `kancalar/` ({', '.join(p.name for p in sorted(kanca_dir.glob('*.mp4'))) if kanca_dir.exists() else 'yok'})"]
    ek_konumu = len(md)
    muzik = muzik_kunyesi(J)
    if muzik:
        lisans = muzik["lisans"]
        md.append(f"- **Müzik:** {muzik['ad']} — {muzik['sanatci']} (lisans: {lisans['tur']}, kaynak: {lisans['kaynak']})")
    sfx = sfx_kunyeleri(J, T)
    for efekt in sfx:
        lisans = efekt["lisans"]
        md.append(f"- **SFX:** {efekt['ad']} — {efekt['sanatci']} (lisans: {lisans['tur']}, kaynak: {lisans['kaynak']})")
    md += ["", "## Başlık önerileri", ""]
    md += [f"{i}. {b}" for i, b in enumerate(P["basliklar"], 1)]
    md += ["", "## Açıklama taslağı", "", "```", aciklama, "```", "", "## Sabit yorum önerisi", "", "```", P["sabit_yorum"], "```"]
    if P.get("notlar"):
        md += ["", "## Notlar", ""] + [f"- {n}" for n in P["notlar"]]
    gecici = gecici_muzik.gecici_mi(J)
    is_json = J / "is.json"
    tur = json.loads(is_json.read_text()).get("tur") if is_json.exists() else None
    bilgi = {"ad": ad, "tarih": tarih, "oyun": oyun, "tur": tur, "konu": T["ayar"].get("konu"),
             "sure": T["ayar"].get("sure"),
             "kaynaklar": [{"kanal": s["kanal"], "etiket": s["etiket"], "url": s["url"]} for s in T["kaynaklar"].values()],
             "basliklar": P["basliklar"], "muzik_gecici": gecici, "video": f"{ad}.mp4", "paylas": paylas.name}
    if muzik:
        bilgi["muzik"] = muzik
    if sfx:
        bilgi["sfx"] = sfx
    bilgi.update(kapak=[], srt=None)
    atomik_yaz(hedef / "paket-bilgi.json", json.dumps(bilgi, ensure_ascii=False, indent=1) + "\n")
    atomik_yaz(hedef / "YAYIN.md", "\n".join(md) + "\n")
    try:
        kapak, srt = yayin_ekleri(J, hedef)
        ekler = [f"- Kapak adayları: kapak/ ({len(kapak)})"]
        if srt:
            ekler.append(f"- Altyazı: {srt}")
        md[ek_konumu:ek_konumu] = ekler
        bilgi.update(kapak=kapak, srt=srt)
        atomik_yaz(hedef / "paket-bilgi.json", json.dumps(bilgi, ensure_ascii=False, indent=1) + "\n")
        atomik_yaz(hedef / "YAYIN.md", "\n".join(md) + "\n")
    except (OSError, ValueError, KeyError) as e:
        print("UYARI: yayın ekleri: " + " ".join(str(e).splitlines()), file=sys.stderr)
    print(hedef)
    print("\n".join(md))


if __name__ == "__main__":
    main()
