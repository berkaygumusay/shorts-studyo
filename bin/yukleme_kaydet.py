#!/usr/bin/env python3
import argparse
import fcntl
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path


VIDEO_DESENI = r"[A-Za-z0-9_-]{11}"


class TurkceArgumanlar(argparse.ArgumentParser):
    def error(self, _message):
        self.exit(2, "Hata: geçersiz komut satırı. --paket, --video-id ve --kanal zorunludur; --gorunurluk yalnız gizli olabilir.\n")


def main():
    secenekler = TurkceArgumanlar(description="Studio'da doğrulanan Gizli yüklemeyi kaydet.", allow_abbrev=False)
    secenekler.add_argument("--paket", required=True)
    secenekler.add_argument("--video-id", required=True)
    secenekler.add_argument("--kanal", required=True)
    secenekler.add_argument("--gorunurluk", default="gizli", choices=["gizli"])
    argumanlar = sys.argv[1:]
    for sira in range(len(argumanlar) - 2, -1, -1):
        deger = argumanlar[sira + 1]
        if argumanlar[sira] == "--video-id" and deger.startswith("-") and re.fullmatch(VIDEO_DESENI, deger):
            argumanlar[sira:sira + 2] = [f"--video-id={deger}"]
    args = secenekler.parse_args(argumanlar)
    for alan, deger, desen in (
        ("paket", args.paket, r"\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]{0,63}"),
        ("video-id", args.video_id, VIDEO_DESENI),
        ("kanal", args.kanal, r"@[A-Za-z0-9._-]{1,100}"),
    ):
        if re.fullmatch(desen, deger, flags=re.ASCII) is None:
            print(f"Hata: --{alan} değeri geçersiz.", file=sys.stderr)
            return 2

    depo = Path(__file__).resolve().parents[1]
    try:
        ayar = json.loads((depo / "ayar.json").read_text(encoding="utf-8"))
        # Sunucuyla aynı öncelik: MOTOR_YUKLEME_KAYDI (testler) ayar.json'dan önce gelir
        kayit = os.environ.get("MOTOR_YUKLEME_KAYDI") or ayar["yukleme"]["kayit"]
        if not isinstance(kayit, str) or not kayit:
            raise ValueError("boş kayıt yolu")
        yol = depo / Path(kayit).expanduser()
    except (OSError, KeyError, TypeError, ValueError, RuntimeError):
        print("Hata: ayar.json içindeki yukleme.kayit yolu okunamadı veya geçersiz.", file=sys.stderr)
        return 2

    try:
        yol.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(yol, os.O_RDWR | os.O_CREAT | os.O_APPEND, 0o600)
        try:
            fcntl.flock(fd, fcntl.LOCK_EX)
            satir = json.dumps({
                "paket": args.paket,
                "video_id": args.video_id,
                "url": f"https://youtu.be/{args.video_id}",
                "gorunurluk": args.gorunurluk,
                "kanal": args.kanal,
                "zaman": datetime.now(timezone.utc).isoformat(),
            }).encode("utf-8") + b"\n"
            boyut = os.fstat(fd).st_size
            if boyut and os.pread(fd, 1, boyut - 1) != b"\n":
                satir = b"\n" + satir
            if os.write(fd, satir) != len(satir):
                raise OSError("eksik yazım")
            os.fsync(fd)
        finally:
            os.close(fd)
    except (OSError, ValueError):
        print("Hata: yükleme kaydı dosyaya yazılamadı.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
