"""macOS Vision ile kareleri okur ve sözcük listesini uygular."""

import hashlib
import os
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

KAYNAK = Path(__file__).with_name("ocr.swift")
KABA_SOZLER = Path(__file__).with_name("kaba_sozler.txt")


def ocr_ikili() -> Path | None:
    try:
        ozet = hashlib.sha256(KAYNAK.read_bytes()).hexdigest()[:12]
        ozel_dizin = os.environ.get("SHORTS_ONBELLEK")
        dizin = (Path(ozel_dizin).expanduser().resolve() if ozel_dizin
                 else Path.home() / "Library/Caches/shorts-studyo/ocr")
        ikili = dizin / f"ocr-{ozet}"
        if ikili.is_file() and os.access(ikili, os.X_OK):
            return ikili
        swiftc = shutil.which("swiftc")
        if swiftc is None:
            return None
        dizin.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=dizin) as gecici:
            aday = Path(gecici) / ikili.name
            subprocess.run([swiftc, "-O", str(KAYNAK), "-o", str(aday)],
                           capture_output=True, check=True, timeout=120)
            aday.replace(ikili)
        return ikili
    except (OSError, subprocess.SubprocessError):
        return None


Kutu = tuple[float, float, float, float]
KUTU_TOLERANSI = 0.02


def kutuyu_kirp(x: str, y: str, w: str, h: str) -> Kutu | None:
    try:
        sol, ust, genislik, yukseklik = map(float, (x, y, w, h))
    except ValueError:
        return None
    sag, alt = sol + genislik, ust + yukseklik
    if not (-KUTU_TOLERANSI <= sol < sag <= 1 + KUTU_TOLERANSI
            and -KUTU_TOLERANSI <= ust < alt <= 1 + KUTU_TOLERANSI):
        return None
    sol, ust, sag, alt = max(0, sol), max(0, ust), min(1, sag), min(1, alt)
    if not (sol < sag and ust < alt):
        return None
    return sol, ust, sag - sol, alt - ust


def kareleri_oku(
    kareler: list[Path], *, kutulu: bool = False, yazi_kutulu: bool = False,
    timeout: float = 120, dil: str | None = None,
) -> list[
    tuple[Path, float, str] | tuple[Path, float, str, Kutu | None] | tuple[Path, float, str, Kutu | None, Kutu | None]
] | None:
    """Kutulu okumaya istenirse beşinci alan olarak yazı kutusunu ekler."""
    ikili = ocr_ikili()
    if ikili is None:
        return None
    if not kareler:
        return []
    dil_secimi = ["--dil", "tr-TR"] if dil == "tr" else []
    sonuc = subprocess.run([str(ikili), *dil_secimi, *(str(kare) for kare in kareler)],
                           capture_output=True, check=True, timeout=timeout)
    yollar = set(kareler)
    ham_satirlar = sonuc.stdout.decode("utf-8").splitlines()
    # Metin sekme içerebilir. Sütun sayısı yerine çıktı başlığı biçimi belirler.
    yeni_bicim = ham_satirlar[:1] == ["OCR\t2"]
    if yeni_bicim:
        del ham_satirlar[0]
    satirlar = []
    for satir in ham_satirlar:
        dosya, guven, x, y, w, h, metin = satir.split("\t", 6)
        yol, deger = Path(dosya), float(guven)
        if yol not in yollar or not 0 <= deger <= 1:
            raise ValueError("geçersiz OCR satırı")
        yazi_kutusu = None
        if yeni_bicim:
            yx, yy, yw, yh, metin = metin.split("\t", 4)
            if kutulu and yazi_kutulu:
                yazi_kutusu = kutuyu_kirp(yx, yy, yw, yh)
        okuma = (yol, deger, metin)
        if kutulu:
            okuma = (*okuma, kutuyu_kirp(x, y, w, h))
            if yazi_kutulu:
                okuma = (*okuma, yazi_kutusu)
        satirlar.append(okuma)
    return satirlar


def kaba_soz_listesi(yol: Path = KABA_SOZLER) -> list[str]:
    oge = [satir.partition("#")[0].strip() for satir in yol.read_text(encoding="utf-8").splitlines()]
    return [soz for soz in oge if soz]


def kaba_soz_bul(metinler: list[str], liste: list[str]) -> list[str]:
    tam = {soz.casefold() for soz in liste if not soz.endswith("*")}
    onekler = tuple(soz[:-1].casefold() for soz in liste if soz.endswith("*"))
    return list(dict.fromkeys(
        soz for metin in metinler for soz in re.findall(r"\b\w+\b", metin.casefold())
        if soz in tam or soz.startswith(onekler)
    ))
