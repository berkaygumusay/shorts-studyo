"""Bir komutu kendi süreç grubunda, dışarıdan süre sınırıyla çalıştır."""

import argparse
import math
import os
import selectors
import signal
import subprocess
import sys
import time


TERM_BEKLEME = 3
YOKLAMA = 0.05


def saniye(metin):
    deger = float(metin)
    if not math.isfinite(deger) or deger <= 0:
        raise ValueError("süre pozitif ve sonlu olmalı")
    return deger


def gruba_sinyal(pgid, sinyal):
    try:
        os.killpg(pgid, sinyal)
    except ProcessLookupError:
        return False
    except PermissionError:
        if sinyal != 0:
            raise
    return True


def izle(cocuk, baslangic, done_sonrasi, toplam, gelen_sinyal):
    done_zamani = lider_cikisi = None
    hedefler = {cocuk.stdout: sys.stdout.buffer, cocuk.stderr: sys.stderr.buffer}
    kalan = dict.fromkeys(hedefler, b"")
    with selectors.DefaultSelector() as secici:
        for boru in hedefler:
            secici.register(boru, selectors.EVENT_READ)

        def aktar(bekleme):
            nonlocal done_zamani
            for anahtar, _ in secici.select(bekleme):
                boru = anahtar.fileobj
                parca = os.read(anahtar.fd, 65536)
                if parca:
                    satirlar, ayirac, kalan[boru] = (kalan[boru] + parca).rpartition(b"\n")
                    cikan = satirlar + ayirac
                else:
                    secici.unregister(boru)
                    cikan, kalan[boru] = kalan[boru], b""
                if cikan:
                    if boru is cocuk.stdout and done_zamani is None and any(
                        satir.rstrip(b"\r") == b"done" or satir.startswith(b"done ")
                        for satir in cikan.split(b"\n")
                    ):
                        done_zamani = time.monotonic()
                    hedefler[boru].write(cikan)
                    hedefler[boru].flush()

        neden = None
        while gelen_sinyal() is None:
            simdi = time.monotonic()
            kod = cocuk.poll()
            if kod is not None:
                if not secici.get_map() and not gruba_sinyal(cocuk.pid, 0):
                    return kod if kod >= 0 else 128 - kod
                if lider_cikisi is None:
                    lider_cikisi = simdi

            sinirlar = []
            if toplam is not None:
                sinirlar.append((baslangic + toplam, f"toplam {toplam:g} sn içinde çıkmadı"))
            if done_zamani is not None:
                kisa_baslangic = min(done_zamani, lider_cikisi) if lider_cikisi is not None else done_zamani
                sinirlar.append((kisa_baslangic + done_sonrasi, f"'done'dan sonra {done_sonrasi:g} sn içinde çıkmadı"))
            elif lider_cikisi is not None:
                sinirlar.append((lider_cikisi + done_sonrasi, f"lider çıktıktan sonra {done_sonrasi:g} sn içinde kapanmadı"))
            son, aciklama = min(sinirlar, default=(math.inf, None))
            if simdi >= son:
                neden = aciklama
                break
            aktar(min(YOKLAMA, son - simdi))

        gruptaydi = gruba_sinyal(cocuk.pid, signal.SIGTERM)
        son = time.monotonic() + TERM_BEKLEME
        while gruptaydi:
            cocuk.poll()
            if not gruba_sinyal(cocuk.pid, 0):
                break
            bekleme = son - time.monotonic()
            if bekleme <= 0:
                gruba_sinyal(cocuk.pid, signal.SIGKILL)
                break
            aktar(min(YOKLAMA, bekleme))
        try:
            cocuk.wait(timeout=YOKLAMA)
        except subprocess.TimeoutExpired:
            pass
        aktar(0)
        for boru, baytlar in kalan.items():
            if baytlar:
                hedefler[boru].write(baytlar)
                hedefler[boru].flush()
        if neden is not None:
            sonuc = "süreç grubu öldürüldü" if gruptaydi else "çıktı borusu açık kaldı"
            print(f"bekci: {neden}, {sonuc}", file=sys.stderr)
        return 124


def main():
    parser = argparse.ArgumentParser(usage="%(prog)s --done-sonrasi N [--toplam M] -- komut [arg ...]")
    parser.add_argument("--done-sonrasi", type=saniye, required=True)
    parser.add_argument("--toplam", type=saniye)
    argv = sys.argv[1:]
    if "--" not in argv:
        parser.error("-- sonrasında komut gerekli")
    ayirac = argv.index("--")
    komut = argv[ayirac + 1:]
    if not komut:
        parser.error("-- sonrasında komut gerekli")
    args = parser.parse_args(argv[:ayirac])

    gelen = None

    def sinyali_kaydet(sinyal, _):
        nonlocal gelen
        if gelen is None:
            gelen = sinyal

    for sinyal in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sinyal, sinyali_kaydet)
    baslangic = time.monotonic()
    try:
        cocuk = subprocess.Popen(komut, stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
    except OSError as hata:
        print(f"bekci: {hata}", file=sys.stderr)
        return 127
    with cocuk.stdout, cocuk.stderr:
        try:
            kod = izle(cocuk, baslangic, args.done_sonrasi, args.toplam, lambda: gelen)
        except BaseException:
            gruba_sinyal(cocuk.pid, signal.SIGKILL)
            raise
    if gelen is not None:
        signal.signal(gelen, signal.SIG_DFL)
        os.kill(os.getpid(), gelen)
    return kod


if __name__ == "__main__":
    raise SystemExit(main())
