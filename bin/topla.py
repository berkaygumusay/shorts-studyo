#!/usr/bin/env python3
"""TOPLA adımı: onaylanan aday için 2-3 kaynak videoyu indirir, künyeyi yazar, kilit anları bulmaya hazırlar.

  isler/<ad>/kaynak/ham/<id>.mp4 + .info.json   (yt-dlp, <=1080p; indirilen veri güvenilmez: yalnız okunur)
  isler/<ad>/kaynak/A.mp4, B.mp4 ...             (ham dosyalara bağ; montaj bu harflerle çalışır)
  isler/<ad>/kaynaklar.json                       (harf -> kanal, @etiket, url, yükleme tarihi, süre)
  isler/<ad>/dokum/<id>.txt|json                   (yerel faster-whisper dökümü: oyun içi diyalog, yorum sesi var mı?)
  isler/<ad>/kare/<id>_NN.jpg                      (4 sn arayla 6x6 kare sayfaları; kilit anı gözle bulmak için)
  isler/<ad>/kare/<id>_sahne.txt                   (ffmpeg sahne değişimi > 0,3 zamanları)
Kilit an seçimi Ajan adımıdır (istemler/kurgu.md): kare sayfalarına bakılır, gerekirse 2 fps ayrıntı sayfası
çıkarılır. İsteğe bağlı ikinci göz: harici bir model/araçla kare incelemesi (motor çağırmaz).

Kullanım: topla.py <ad> <url1> <url2> [<url3>]   ya da   topla.py <ad> --aday <aday_id>
          (onaylanan.jsonl aday kimliğinin oyununa göre kuyruk/ ya da kuyruk/<oyun>/ altından okunur)
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import oyun as oyunmod

MOTOR = Path(__file__).resolve().parents[1]


def calis(cmd, **k):
    print("$", " ".join(cmd)[:160], file=sys.stderr)
    return subprocess.run(cmd, **k)


def is_json_yaz(J, aday, kayit):
    """isler/<ad>/is.json: aday, oyun, tur. Varsa yalnız bu üç anahtar güncellenir, ötekiler kalır."""
    o = kayit.get("oyun")
    try:
        oyun = oyunmod.oyun_bilgisi({"oyun": {"ad": o} if isinstance(o, str) else o} if o else {})
    except ValueError as e:
        sys.exit(f"hata: aday kaydındaki oyun geçersiz: {e}")
    yol = J / "is.json"
    try:
        mevcut = json.loads(yol.read_text()) if yol.exists() else {}
        if not isinstance(mevcut, dict):
            raise ValueError("nesne değil")
    except (OSError, ValueError) as e:
        sys.exit(f"hata: {yol} okunamadı ({e}); elle düzeltin ya da silin")
    mevcut.update({"aday": aday, "oyun": oyun, "tur": kayit.get("tur")})
    J.mkdir(parents=True, exist_ok=True)
    yol.write_text(json.dumps(mevcut, ensure_ascii=False, indent=1) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("ad")
    ap.add_argument("urller", nargs="*")
    ap.add_argument("--aday")
    ap.add_argument("--azami", type=int, default=3)
    ap.add_argument("--whisper-yok", action="store_true")
    a = ap.parse_args()
    urller = list(a.urller)
    aday_kaydi = None
    if a.aday:
        try:
            onayli = oyunmod.kuyruk_dizini(a.aday, oyunmod.kuyruk_koku()) / "onaylanan.jsonl"
        except ValueError as e:
            sys.exit(f"hata: {e}")
        if not onayli.exists():
            sys.exit(f"hata: onaylanan aday yok: {a.aday} ({onayli} bulunamadı)")
        bulundu = False
        for x in onayli.read_text().splitlines():
            if not x.strip():
                continue
            d = json.loads(x)
            if d["id"] == a.aday:
                bulundu = True
                aday_kaydi = d
                urller += [v["url"] for v in d.get("videolar", [])]
        if not bulundu:
            sys.exit(f"hata: aday onaylananlar arasında değil: {a.aday} ({onayli})")
    # aynı kanaldan ikinci videoyu alma (bağımsız kaynak kuralı)
    J = oyunmod.isler_koku() / a.ad
    if aday_kaydi is not None:   # oyun kimliği indirmeden önce işe yazılır; sonraki adımlar (kontrol, paket) buradan okur
        is_json_yaz(J, a.aday, aday_kaydi)
    ham = J / "kaynak" / "ham"
    ham.mkdir(parents=True, exist_ok=True)
    (J / "dokum").mkdir(exist_ok=True)
    (J / "kare").mkdir(exist_ok=True)
    kaynaklar, kanallar = {}, set()
    harfler = iter("ABCDEFGH")
    for url in urller:
        if len(kaynaklar) >= a.azami:
            break
        r = subprocess.run(["yt-dlp", "-j", "--skip-download", "--no-warnings", url], capture_output=True, text=True)
        if r.returncode:
            print(f"meta veri alınamadı: {url}", file=sys.stderr)
            continue
        m = json.loads(r.stdout.splitlines()[0])
        kaynak_anahtari = m.get("channel_id") or m.get("channel")   # kimlik yoksa kanal adı
        if kaynak_anahtari in kanallar:
            continue
        vid = m["id"]
        hedef = ham / f"{vid}.mp4"
        if not hedef.exists():
            calis(["yt-dlp", "-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]", "--merge-output-format", "mp4",
                   "--write-info-json", "-o", str(ham / "%(id)s.%(ext)s"), url], check=False)
        if not hedef.exists():
            print(f"indirilemedi: {url}", file=sys.stderr)
            continue
        h = next(harfler)
        bag = J / "kaynak" / f"{h}.mp4"
        if bag.is_symlink() or bag.exists():
            bag.unlink()
        bag.symlink_to(hedef)
        kanallar.add(kaynak_anahtari)
        kaynaklar[h] = {"dosya": f"kaynak/{h}.mp4", "kanal": m.get("channel"),
                        "etiket": "@" + (m.get("uploader_id") or m.get("channel", "")).lstrip("@"),
                        "url": m.get("webpage_url"), "tarih": m.get("upload_date"), "sure": m.get("duration"),
                        "baslik": m.get("title")}
        kr = calis([str(MOTOR / "bin" / "kare_sayfasi.py"), str(hedef), "--aralik", "4", "--kare", "384x-1",
                    "--izgara", "6x6", "--damga", "hms", "--cikti", str(J / "kare" / f"{vid}_%02d.jpg")],
                   capture_output=True, text=True)
        if kr.returncode:
            print(f"UYARI: kare sayfası üretilemedi ({vid}): {kr.stderr.strip()}", file=sys.stderr)
        r = subprocess.run(["ffmpeg", "-nostdin", "-i", str(hedef), "-vf", "select='gt(scene,0.3)',showinfo", "-an",
                            "-f", "null", "-"], capture_output=True, text=True)
        sahne = [s.split("pts_time:")[1].split()[0] for s in r.stderr.splitlines() if "pts_time:" in s]
        (J / "kare" / f"{vid}_sahne.txt").write_text("\n".join(sahne) + "\n")
        if not a.whisper_yok:
            calis([str(MOTOR / "motor.sh"), "transkript", str(hedef), str(J / "dokum"), "en"], check=False)
    if len(kaynaklar) < 2:
        print("UYARI: 2'den az bağımsız kaynak indirildi; kural gereği bu iş kurgulanmaz.", file=sys.stderr)
    (J / "kaynaklar.json").write_text(json.dumps(kaynaklar, ensure_ascii=False, indent=1))
    print(json.dumps(kaynaklar, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
