#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""Kare sayfası: videodan kareler çıkarır, zaman damgası basar, ızgaraya döşer (gözle bakmak için).

Kare çıkarma ffmpeg ile, damga ve döşeme Pillow ile yapılır (bu Mac'in ffmpeg'inde yazı süzgeci yok).
Damga: sol üstte sarı yazı, siyah kutu; yazı tipi montaj/font/Montserrat.ttf (yoksa Pillow'un varsayılanı).

Kullanım:
  kare_sayfasi.py <video> --cikti <yol> (--aralik SN | --zamanlar t1,t2,… | --fps N --sure SN)
                  --kare GxY --izgara SxR [--damga hms|sn] [--donanim]
  Yükseklik -1 ise en-boy oranı korunur. Çıktı yolunda %02d varsa sayfalar 1'den başlayarak numaralanır
  (36 karelik sayfalar vb.); yoksa tek dosya üretilir. --zamanlar'da kare çıkmayan (video sonunu aşan)
  zaman atlanır ve stderr'e yazılır; hiç kare çıkmazsa hata. --aralik/--fps'te i. kare, zamanı i*adım'ı ilk
  aşan kaynak karesidir (tek ffmpeg geçişi) ve damga o karenin gerçek zamanıdır. Üretilemezse çıkış kodu != 0, neden stderr'de.
"""
import argparse
import json
import re
import signal
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

FONT = Path(__file__).resolve().parents[1] / "montaj" / "font" / "Montserrat.ttf"


def hata(msg):
    print(f"kare_sayfasi: {msg}", file=sys.stderr)
    sys.exit(1)


def boyut(s, ad):
    try:
        a, b = s.lower().split("x")
        return int(a), int(b)
    except ValueError:
        hata(f"{ad} 'AxB' biçiminde olmalı: {s!r}")


def yazi_tipi(punto):
    try:
        f = ImageFont.truetype(str(FONT), punto)
        try:
            f.set_variation_by_axes([700])  # değişken yazı tipi: varsayılan ağırlık Thin, okunmaz
        except (OSError, AttributeError):
            pass
        return f
    except (OSError, ValueError):
        try:
            return ImageFont.load_default(size=punto)
        except TypeError:
            return ImageFont.load_default()


def damga_metni(t, biçim):
    if biçim == "sn":
        return f"{t:.2f}"
    s = int(t)
    return f"{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}"


def ffmpeg(args, olumcul=True, ek_secenek=("-v", "error"), *, donanim=False):
    komut = ["ffmpeg", "-nostdin", *ek_secenek, "-y", *args]
    for donanimli in (True, False) if donanim and sys.platform == "darwin" else (False,):
        deneme = komut
        if donanimli:
            giris = komut.index("-i")
            deneme = [*komut[:giris], "-hwaccel", "videotoolbox", *komut[giris:]]
        r = subprocess.run(deneme, capture_output=True, text=True, errors="replace")
        kod = r.returncode
        if kod == 255 or any(kod in (-iptal, 128 + iptal) for iptal in (signal.SIGINT, signal.SIGKILL, signal.SIGTERM)):
            raise SystemExit(128 - kod if kod < 0 else kod)
        if not kod or not donanimli:
            break
        print("UYARI: donanım çözücü başarısız, yazılıma düşüldü (kare_sayfasi)", file=sys.stderr, flush=True)
        hedef = Path(args[-1])
        for dosya in hedef.parent.glob(hedef.name.replace("%05d", "[0-9]" * 5)):
            dosya.unlink()
    if r.returncode and olumcul:
        satirlar = [x for x in r.stderr.strip().splitlines() if x.strip() and "Parsed_showinfo" not in x]
        hata("ffmpeg başarısız: " + (satirlar or ["?"])[-1])
    return r


def gecikme(video):
    """Görüntü akışının kap başlangıcına göre gecikmesi (sn); ölçülemezse None."""
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=start_time:format=start_time", "-of", "json", video],
                           capture_output=True, text=True, errors="replace", timeout=60)
        d = json.loads(r.stdout)
        return max(0.0, float(d["streams"][0]["start_time"]) - float(d["format"]["start_time"]))
    except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.TimeoutExpired):
        return None


def kareleri_cikar(a, g, y, tmp):
    """-> [(zaman, dosya)]"""
    olcek = f"scale={g}:{y}"
    donanim = getattr(a, "donanim", False)
    cikan = []
    if a.zamanlar:
        try:
            zamanlar = [float(x) for x in a.zamanlar.split(",") if x.strip()]
        except ValueError:
            hata(f"--zamanlar sayı listesi olmalı: {a.zamanlar!r}")
        atlanan = []
        for i, t in enumerate(zamanlar):
            f = tmp / f"{i:05d}.jpg"
            ffmpeg(["-ss", f"{t:.3f}", "-i", a.video, "-frames:v", "1", "-vf", olcek, "-q:v", "2", str(f)],
                   olumcul=False, donanim=donanim)
            if f.exists():
                cikan.append((t, f))
            else:
                atlanan.append(t)
        if atlanan and cikan:  # hiç kare yoksa çağıran zaten hata verir
            print("kare_sayfasi: kare çıkmayan zaman atlandı: " + ", ".join(f"{t:g}" for t in atlanan),
                  file=sys.stderr)
        return cikan
    giris_sinir = []
    if a.aralik:
        adim, sinir = a.aralik, ""
    else:
        g = gecikme(a.video)   # pencere dışını çözme (girdi -t); ölçülemezse sınırsız
        if g is not None:
            giris_sinir = ["-t", f"{g + a.sure + 1:g}"]
        # ilk SEÇİLEN karenin zamanından (geç başlayan görüntü dahil) itibaren --sure sn; -t çıkış zamanıyla sayıp
        # görüntü sesten geç başlayınca sıfır kare verirdi
        adim, sinir = 1 / a.fps, f"*lt(t,ld(0)+{a.sure:g}-0.002)"
    # Tek geçiş: bir kare, önceki seçilenden sonraki ızgara noktasını (k*adım, 2 ms payla) ilk aşan kaynak karesidir;
    # boşluklu/VFR videoda art arda kopya seçmez, geç başlayan videoda ilk kare ilk kare olarak alınır (fps süzgeci
    # ~yarım adım erken kare seçerdi). Damga, showinfo'nun bildirdiği o karenin gerçek zamanıdır.
    ad = f"{adim:.9g}"
    ilk = "st(0,if(isnan(prev_selected_t),t,ld(0)))*0+" if sinir else ""
    suzgec = (f"select='{ilk}(isnan(prev_selected_t)+gte(t,(floor((prev_selected_t+0.002)/{ad})+1)*{ad}-0.002)){sinir}',"
              f"{olcek},showinfo")
    r = ffmpeg([*giris_sinir, "-i", a.video, "-vf", suzgec, "-fps_mode", "passthrough", "-q:v", "2", str(tmp / "%05d.jpg")],
               ek_secenek=["-v", "info", "-nostats"], donanim=donanim)
    gercek = [float(m.group(1)) for m in (re.search(r"pts_time:\s*(-?[\d.]+)", x) for x in r.stderr.splitlines()
                                          if "Parsed_showinfo" in x) if m]
    dosyalar = sorted(tmp.glob("*.jpg"))
    if len(gercek) >= len(dosyalar):   # -t ile kodlayıcının attığı sondaki kareler showinfo'da kalır: baştakileri al
        gercek = gercek[:len(dosyalar)]
    else:                              # beklenmez; yine de kare sırasına göre ızgara zamanı
        gercek = [i * adim for i in range(len(dosyalar))]
    return [(round(t, 3), f) for t, f in zip(gercek, dosyalar)]


def sayfa_yaz(kareler, hedef, izgara, hucre, damga, punto):
    sut, sat = izgara
    sayfa = Image.new("RGB", (sut * hucre[0], sat * hucre[1]), "black")
    d = ImageDraw.Draw(sayfa)
    font = yazi_tipi(punto)
    for i, (t, f) in enumerate(kareler):
        x, y = (i % sut) * hucre[0], (i // sut) * hucre[1]
        with Image.open(f) as im:
            sayfa.paste(im.convert("RGB").resize(hucre) if im.size != hucre else im.convert("RGB"), (x, y))
        if damga:
            m = damga_metni(t, damga)
            sol, ust, sag, alt = d.textbbox((x + 5, y + 5), m, font=font)
            d.rectangle((x + 5 - 4, y + 5 - 3, sag + 4, alt + 3), fill="black")
            d.text((x + 5, y + 5), m, font=font, fill=(255, 255, 0))
    hedef.parent.mkdir(parents=True, exist_ok=True)
    sayfa.save(hedef, quality=88) if hedef.suffix.lower() in (".jpg", ".jpeg") else sayfa.save(hedef)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("video")
    ap.add_argument("--cikti", required=True)
    k = ap.add_mutually_exclusive_group(required=True)
    k.add_argument("--aralik", type=float)
    k.add_argument("--zamanlar")
    k.add_argument("--fps", type=float)
    ap.add_argument("--sure", type=float)
    ap.add_argument("--kare", required=True)
    ap.add_argument("--izgara", required=True)
    ap.add_argument("--damga", choices=["hms", "sn"], default=None)
    ap.add_argument("--donanim", action="store_true", help="macOS'ta VideoToolbox'u dene")
    a = ap.parse_args()

    if not Path(a.video).is_file():
        hata(f"video yok: {a.video}")
    if a.fps and not a.sure:
        hata("--fps ile --sure verilmeli")
    if (a.aralik is not None and a.aralik <= 0) or (a.fps is not None and a.fps <= 0):
        hata("--aralik / --fps pozitif olmalı")
    g, y = boyut(a.kare, "--kare")
    izgara = boyut(a.izgara, "--izgara")
    kapasite = izgara[0] * izgara[1]
    if g <= 0 or not (y == -1 or y > 0):
        hata(f"--kare genişliği > 0, yüksekliği -1 ya da > 0 olmalı: {a.kare!r}")
    if izgara[0] <= 0 or izgara[1] <= 0:
        hata("--izgara boyutları pozitif olmalı")
    if "%" in a.cikti:
        try:
            a.cikti % 1
        except (TypeError, ValueError):
            hata(f"--cikti içindeki % deseni geçersiz (örnek: kare_%02d.jpg): {a.cikti!r}")

    with tempfile.TemporaryDirectory(prefix="kare_sayfasi_") as t:
        kareler = kareleri_cikar(a, g, y, Path(t))
        if not kareler:
            hata(f"videodan kare çıkarılamadı: {a.video}")
        with Image.open(kareler[0][1]) as im:
            hucre = im.size
        sayfalama = "%" in a.cikti
        if not sayfalama and len(kareler) > kapasite:
            hata(f"{len(kareler)} kare {a.izgara} ızgarasına sığmaz; çıktı yoluna %02d koyun ya da ızgarayı büyütün")
        punto = max(18, round(hucre[0] * 0.08))
        parcalar = [kareler[i:i + kapasite] for i in range(0, len(kareler), kapasite)]
        for n, p in enumerate(parcalar, 1):
            hedef = Path(a.cikti % n if sayfalama else a.cikti)
            try:
                sayfa_yaz(p, hedef, izgara, hucre, a.damga, punto)
            except OSError as e:
                hata(f"{hedef} yazılamadı: {e}")
            print(hedef)


if __name__ == "__main__":
    main()
