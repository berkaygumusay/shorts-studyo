#!/usr/bin/env python3
"""TOPLA adımı: onaylanan aday için 2-3 kaynak videoyu indirir, künyeyi yazar, kilit anları bulmaya hazırlar.

  isler/<ad>/kaynak/ham/<id>.mp4 + .info.json   (yt-dlp, <=1080p; indirilen veri güvenilmez: yalnız okunur)
  isler/<ad>/kaynak/A.mp4, B.mp4 ...             (ham dosyalara GÖRELİ bağ ham/<id>.mp4; montaj bu harflerle çalışır)
  isler/<ad>/kaynaklar.json                       (harf -> kanal, @etiket, url, yükleme tarihi, süre)
  isler/<ad>/dokum/<id>.txt|json                   (yerel faster-whisper dökümü: oyun içi diyalog, yorum sesi var mı?)
  isler/<ad>/kare/<id>_NN.jpg                      (4 sn arayla 6x6 kare sayfaları; kilit anı gözle bulmak için)
  isler/<ad>/kare/<id>_sahne.txt                   (ffmpeg sahne değişimi > 0,3 zamanları)
Kilit an seçimi Ajan adımıdır (istemler/kurgu.md): kare sayfalarına bakılır, gerekirse 2 fps ayrıntı sayfası
çıkarılır. İsteğe bağlı ikinci göz: harici bir model/araçla kare incelemesi (motor çağırmaz).

is.json ve kaynaklar.json atomik yazılır. 2'den az kaynak hazırlandıysa VE en az bir meta/indirme hatası olduysa
kaynaklar.json yine yazılır ama çıkış kodu 3 (stderr'de hangi url, meta mı indirme mi). Hata yokken az kaynak (aynı
kanal elemesi) çıkış 0. Yeniden çalıştırmada inmiş sağlam <id>.mp4 kullanılır; yarım/bozuk (ffprobe) olan silinip yeniden iner.

Kullanım: topla.py <ad> <url1> <url2> [<url3>]   ya da   topla.py <ad> --aday <aday_id>
          (onaylanan.jsonl aday kimliğinin oyununa göre kuyruk/ ya da kuyruk/<oyun>/ altından okunur)
"""
import argparse
import json
import os
import re
import subprocess
import sys
import threading
from pathlib import Path

import oyun as oyunmod

MOTOR = Path(__file__).resolve().parents[1]


def calis(cmd, **k):
    print("$", " ".join(cmd)[:160], file=sys.stderr)
    return subprocess.run(cmd, **k)


def ilerleme(mesaj):
    """Sunucu boşta kalma sınırı için ilerleme satırı (stderr; stdout yalnız kaynaklar.json)."""
    print(f"[topla] {mesaj}", file=sys.stderr, flush=True)


class kalp_atisi:
    """Sessiz uzun adımlarda (kare sayfası, sahne taraması) her `aralik` sn'de bir satır basar."""

    def __init__(self, mesaj, aralik=20):
        self.mesaj, self.aralik, self.dur = mesaj, aralik, threading.Event()

    def __enter__(self):
        def don():
            gecen = 0
            while not self.dur.wait(self.aralik):
                gecen += self.aralik
                ilerleme(f"{self.mesaj} sürüyor ({gecen} sn)")
        threading.Thread(target=don, daemon=True).start()
        return self

    def __exit__(self, *a):
        self.dur.set()


def dokum_tamam_mi(dokum, vid):
    """dokum/<id>.json geçerli JSON ve .txt var: transkript atlanır (yazım atomik; yarım dosya olmaz)."""
    try:
        json.loads((dokum / f"{vid}.json").read_text())
        return (dokum / f"{vid}.txt").exists()
    except (OSError, ValueError):
        return False


def atomik_yaz(yol, metin):
    """Geçici dosyaya yaz, sonra os.replace: yarım json kalmaz (kesilirse eski dosya durur)."""
    ara = yol.with_name(yol.name + ".tmp")
    try:
        ara.write_text(metin)
        os.replace(ara, yol)
    finally:
        if ara.exists():
            ara.unlink()


class IncelemeAraciYok(Exception):
    """ffprobe/ffmpeg yok ya da zaman aşımı: dosya bozuk DEĞİL, doğrulanamadı (silinmez)."""


_YARIM = re.compile(r"partial file|truncat|Invalid data|moov atom|end of file|corrupt", re.I)


def video_saglam_mi(yol):
    """True/False. ffprobe: görüntü akışı var ve süre > 0; ayrıca SON bölümden bir kare çözülebilmeli (başı tam,
    gövdesi eksik faststart mp4 sağlam sayılmaz). Son konum görüntü akışının KENDİ süresinden alınır (-ss d-2):
    sesi görüntüden uzun/kısa dosyada dosya sonuna göre (-sseof) bakmak yanıltırdı; akış süresi yoksa -sseof.
    Araç yok/zaman aşımı -> IncelemeAraciYok (dosya bozuk sayılmaz)."""
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "format=duration:stream=codec_type,duration", "-of", "json", str(yol)],
                           capture_output=True, text=True, errors="replace", timeout=60)
        try:
            d = json.loads(r.stdout or "{}")
            if r.returncode or not d.get("streams") or not float(d["format"]["duration"]) > 0:
                return False
        except (ValueError, KeyError, TypeError):
            return False
        try:
            akis_sure = float(d["streams"][0].get("duration"))
        except (TypeError, ValueError):
            akis_sure = None
        konum = ["-ss", f"{max(0.0, akis_sure - 2):.3f}"] if akis_sure and akis_sure > 0 else ["-sseof", "-2"]
        t = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", *konum, "-i", str(yol), "-map", "0:v:0",
                            "-vf", "scale=16:16", "-pix_fmt", "gray", "-frames:v", "1", "-f", "rawvideo", "-"],
                           capture_output=True, timeout=120)
        return t.returncode == 0 and len(t.stdout) >= 256 and not _YARIM.search(t.stderr.decode(errors="replace"))
    except (OSError, subprocess.TimeoutExpired) as e:
        raise IncelemeAraciYok(f"{e.__class__.__name__}: {e}")


_KALICI = re.compile(r"private video|video unavailable|has been removed|video is (no longer|not) available|"
                     r"account .* terminated|members[- ]only", re.I)
_GECICI = re.compile(r"HTTP Error (403|5\d\d|429)|timed out|Temporary failure|temporarily|Connection|Unable to download|"
                     r"Network is unreachable|try again later|Sign in to confirm|not a bot|rate[- ]?limit|"
                     r"Too Many Requests|captcha|proxy|SSL|certificate|HTTP Error|No space left|server unavailable", re.I)


def kalici_hata_mi(stderr):
    """yt-dlp'nin `ERROR:` satırları videonun kalıcı olarak alınamadığını söylüyor mu (özel/silinmiş/hesap kapalı/
    üyelere özel)? YALNIZ ERROR satırlarına bakılır; geçici/ağ/bot-doğrulama izi ya da kuşku varsa False (tekrar denenir)."""
    satirlar = [x for x in (stderr or "").splitlines() if x.lstrip().startswith("ERROR:")]
    if not satirlar:
        return False
    metin = "\n".join(satirlar)
    return bool(_KALICI.search(metin)) and not _GECICI.search(stderr)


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
    atomik_yaz(yol, json.dumps(mevcut, ensure_ascii=False, indent=1) + "\n")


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
    hatalar = []   # (url, "meta veri (yt-dlp -j)" | "indirme", kalıcı mı)
    harfler = iter("ABCDEFGH")
    for url in urller:
        if len(kaynaklar) >= a.azami:
            break
        ilerleme(f"meta: {url}")
        r = subprocess.run(["yt-dlp", "-j", "--skip-download", "--no-warnings", url], capture_output=True, text=True, errors="replace")
        m = None
        kalici = False
        if r.returncode:
            if r.stderr.strip():
                print(r.stderr.strip(), file=sys.stderr)
            kalici = kalici_hata_mi(r.stderr)
        else:
            try:
                m = json.loads(r.stdout.splitlines()[0])
                vid = m["id"]
                if not isinstance(vid, str) or not re.fullmatch(r"[\w.-]+", vid) or vid.startswith("."):
                    raise ValueError(f"geçersiz video kimliği {vid!r}")
            except (ValueError, IndexError, KeyError, TypeError) as e:
                print(f"meta veri okunamadı ({e.__class__.__name__}: {e}): {url}", file=sys.stderr)
                m = None
        if m is None:
            print(f"meta veri alınamadı: {url}", file=sys.stderr)
            hatalar.append((url, "meta veri (yt-dlp -j)", kalici))
            continue
        kaynak_anahtari = m.get("channel_id") or m.get("channel")   # kimlik yoksa kanal adı
        if kaynak_anahtari in kanallar:
            continue
        hedef = ham / f"{vid}.mp4"
        try:
            if hedef.exists() and not video_saglam_mi(hedef):   # yarım kalmış birleşme/indirme hazır sanılmaz
                print(f"UYARI: {hedef.name} bozuk ya da yarım; silinip yeniden indirilecek", file=sys.stderr)
                hedef.unlink()
            kalici = False
            if not hedef.exists():   # inmiş sağlam dosya yeniden inmez; yt-dlp kalan .part'ı kendisi sürdürür
                ilerleme(f"indirme: {url}")
                # --newline: her ilerleme güncellemesi ayrı satır; yt-dlp stdout'u stderr'e akar (stdout yalnız JSON kalır)
                dr = calis(["yt-dlp", "-f", "bv*[height<=1080][ext=mp4]+ba[ext=m4a]/b[height<=1080]", "--merge-output-format",
                            "mp4", "--write-info-json", "--newline", "-o", str(ham / "%(id)s.%(ext)s"), url],
                           check=False, stdout=sys.stderr, stderr=subprocess.PIPE, text=True, errors="replace")
                if dr.stderr and dr.stderr.strip():
                    print(dr.stderr.strip(), file=sys.stderr)
                kalici = dr.returncode != 0 and kalici_hata_mi(dr.stderr)
                if hedef.exists() and not video_saglam_mi(hedef):
                    hedef.unlink()
        except IncelemeAraciYok as e:
            sys.exit(f"hata: ffprobe/ffmpeg çalıştırılamadı ({e}); {hedef.name} bozuk sayılıp silinmedi. "
                     "ffmpeg kurulumunu denetleyip yeniden çalıştırın")
        if not hedef.exists():
            print(f"indirilemedi: {url}", file=sys.stderr)
            hatalar.append((url, "indirme", kalici))
            continue
        h = next(harfler)
        bag = J / "kaynak" / f"{h}.mp4"
        if bag.is_symlink() or bag.exists():
            bag.unlink()
        bag.symlink_to(os.path.relpath(hedef, bag.parent))   # göreli: ham/<id>.mp4 (iş dizini taşınınca kırılmaz)
        kanallar.add(kaynak_anahtari)
        kaynaklar[h] = {"dosya": f"kaynak/{h}.mp4", "kanal": m.get("channel"),
                        "etiket": "@" + (m.get("uploader_id") or m.get("channel", "")).lstrip("@"),
                        "url": m.get("webpage_url"), "tarih": m.get("upload_date"), "sure": m.get("duration"),
                        "baslik": m.get("title")}
        kare_dir = J / "kare"
        sahne_yolu = kare_dir / f"{vid}_sahne.txt"
        kare_hatasi = False
        if (kare_dir / f"{vid}_01.jpg").exists() and sahne_yolu.exists():
            ilerleme(f"kare sayfası: {vid} (var, atlandı)")
        else:
            ilerleme(f"kare sayfası: {vid}")
            with kalp_atisi(f"kare sayfası {vid}"):
                kr = calis([str(MOTOR / "bin" / "kare_sayfasi.py"), str(hedef), "--aralik", "4", "--kare", "384x-1",
                            "--izgara", "6x6", "--damga", "hms", "--cikti", str(kare_dir / f"{vid}_%02d.jpg")],
                           capture_output=True, text=True, errors="replace")
            kare_hatasi = kr.returncode != 0
            if kare_hatasi:
                print(f"UYARI: kare sayfası üretilemedi ({vid}): {kr.stderr.strip()}", file=sys.stderr)
                for sayfa in kare_dir.glob(f"{vid}_[0-9][0-9].jpg"):
                    sayfa.unlink(missing_ok=True)
            sahne_yolu.unlink(missing_ok=True)   # sayfalar yeniden üretildi: sahne de baştan (tamamlanma işareti)
        if kare_hatasi:
            ilerleme(f"sahne taraması: {vid} (kare sayfası başarısız, atlandı)")
        elif sahne_yolu.exists():
            ilerleme(f"sahne taraması: {vid} (var, atlandı)")
        else:
            ilerleme(f"sahne taraması: {vid}")
            with kalp_atisi(f"sahne taraması {vid}"):
                r = subprocess.run(["ffmpeg", "-nostdin", "-i", str(hedef), "-vf", "select='gt(scene,0.3)',showinfo",
                                    "-an", "-f", "null", "-"], capture_output=True, text=True, errors="replace")
            sahne = [x.split("pts_time:")[1].split()[0] for x in r.stderr.splitlines() if "pts_time:" in x]
            atomik_yaz(sahne_yolu, "\n".join(sahne) + "\n")
        if not a.whisper_yok:
            if dokum_tamam_mi(J / "dokum", vid):
                ilerleme(f"döküm: {vid} (var, atlandı)")
            else:
                ilerleme(f"döküm: {vid}")
                calis([str(MOTOR / "motor.sh"), "transkript", str(hedef), str(J / "dokum"), "en"], check=False)
    if len(kaynaklar) < 2:
        print("UYARI: 2'den az bağımsız kaynak indirildi; kural gereği bu iş kurgulanmaz.", file=sys.stderr)
    atomik_yaz(J / "kaynaklar.json", json.dumps(kaynaklar, ensure_ascii=False, indent=1))
    print(json.dumps(kaynaklar, ensure_ascii=False, indent=1))
    # hata yokken ya da yalnız KALICI hatalarla (özel/silinmiş/kapalı video) az kaynak bugünkü gibi 0: görüntü yetersiz,
    # tekrar denemek işe yaramaz. Ağ/bilinmeyen hata varsa 3: bağlantı düzelince yeniden çalıştırılır.
    if len(kaynaklar) < 2 and any(not k for _, _, k in hatalar):
        print(f"HATA: yalnız {len(kaynaklar)} bağımsız kaynak hazırlanabildi (en az 2 gerekir); başarısız adımlar:",
              file=sys.stderr)
        for url, tur, k in hatalar:
            print(f"  - {tur}: {url}" + (" (kalıcı: video alınamaz)" if k else ""), file=sys.stderr)
        print("kaynaklar.json yine de yazıldı. Ağı/bağlantıyı denetleyip komutu yeniden çalıştırın "
              "(inmiş sağlam dosyalar yeniden indirilmez).", file=sys.stderr)
        sys.exit(3)

if __name__ == "__main__":
    main()
