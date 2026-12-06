#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""Easter egg Shorts montajı: gerçek oyun klipleri (16:9) -> 1080x1920 30 fps dikey video.

Kaynak: uretim/s03b-boya-oyun/montaj/kur.py (altyazı parçalama, miks, LUFS, sınırlayıcı oradan kopya).
Bu sürümde görüntü AI kare/klip değil, kaynak kliplerden kesitlerdir:
  - her çekim: kaynak (kaynaklar sözlüğünden), kt (kaynaktaki başlangıç sn), hiz, kadraj anahtarları
    (x, y = kırpma merkezi kaynakta 0-1; z = yakınlık, z=1 -> kaynak yüksekliğinin tamamı 9:16 kırpılır)
  - kesimde kısa "vuruş" yakınlaşması, isteğe bağlı parlaklık/gama, kırmızı daire işareti (kaynak koordinatlı)
  - beyaz flaş geçişleri (ayar.flas), kelime zamanlı altyazı, çekimin kaynağına göre "clip: @kanal" künyesi
  - ayar.stil_hazir: görünüm için ayar.json içinden hazır stil seçer (varsayılan: klasik)
  - ayar.altyazi.vurgu: altyazıda ayrı renk ve boyutla gösterilecek en çok 12 kelime
  - ayar.dongu: {"sure": 0.5} ile son 0,2–1,0 saniyeyi ilk kareye doğru karıştırır
  - ses: anlatım + Epidemic müzik (konuşmada kısılır, baştan sona) + SFX + kaynak klip sesi (çok kısık ya da sessiz)

Kullanım:  kur.py cekimler.json                     # tam render -> ayar.cikti
           kur.py cekimler.json --bas 0 --son 3.6   # parça render (kanca önizlemesi)
           kur.py cekimler.json --kare 0.2,5,12     # yalnız PNG -> <tablo dizini>/kontrol/
           kur.py cekimler.json --taslak            # yarı boyut ve fps -> cikti/<ad>-taslak.mp4
           kur.py cekimler.json --yalniz-ses        # ayar.cikti videosunda yeniden miks ve ses değişimi
Video parçaları ara/cekim/ altında önbelleğe alınır. MOTOR_KUR_ONBELLEK=0 okumayı kapatır.
MOTOR_KUR_ISCI işçi sayısını belirler (varsayılan: çekirdek sayısının üçte biri, 1–4 arası).
Yollar tablo dosyasının dizinine göredir.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import importlib.util
import io
import json
import math
import multiprocessing
import os
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
from concurrent.futures import ProcessPoolExecutor, as_completed, wait
from concurrent.futures.process import BrokenProcessPool
from contextlib import contextmanager
from pathlib import Path
from types import SimpleNamespace
from typing import NamedTuple

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BETIK = Path(__file__).resolve().parent


def _oyun_yukle():
    """bin/oyun.py dosya yolundan yüklenir (sys.path'e dayanmaz)."""
    spec = importlib.util.spec_from_file_location("oyun", BETIK.parent / "bin" / "oyun.py")
    m = importlib.util.module_from_spec(spec)
    veri = Path(spec.origin).read_bytes()
    exec(compile(veri, spec.origin, "exec"), m.__dict__)
    return m, hashlib.sha256(veri).hexdigest()


oyun, OYUN_SHA = _oyun_yukle()
SR = 48000
NOKTA_SONU = (".", "!", "?", ",", ";", ":")
KOK = Path(".")


def yol(p) -> Path:
    p = Path(p)
    if p.is_absolute():
        return p
    if (KOK / p).exists() or (KOK / p).is_symlink():   # kırık bağ da KOK'ta sayılır: BETIK'e düşüp yanıltmasın
        return KOK / p
    if (BETIK / p).exists():   # asıl yedek: betik yanındaki font/ vb.
        return BETIK / p
    return KOK / p


def smooth(u: float) -> float:
    u = min(max(u, 0.0), 1.0)
    return u * u * (3 - 2 * u)


def egri(ad, u):
    u = min(max(u, 0.0), 1.0)
    if ad == "io":
        return smooth(u)
    if ad == "o":
        return 1 - (1 - u) ** 3
    if ad == "i":
        return u ** 3
    return u


# ---------------------------------------------------------------- kaynak okuyucu
_BOYUT = {}   # dosya -> (w, h, süre | None); ffprobe dosya başına bir kez
_GURULTU = re.compile(r"Broken pipe|Conversion failed|Error writing trailer|Error muxing|Error submitting|"
                      r"av_interleaved_write_frame|Task finished with error|Terminating thread|Error while filtering")


def kaynak_bilgi(dosya):
    """-> (w, h, süre | None). Okunamazsa SystemExit (açıklayıcı)."""
    dosya = Path(dosya)
    anahtar = str(dosya)
    if anahtar in _BOYUT:
        return _BOYUT[anahtar]
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height:stream_tags=rotate:stream_side_data=rotation:format=duration",
                        "-of", "json", str(dosya)], capture_output=True, text=True, errors="replace")
    try:
        d = json.loads(r.stdout or "{}")
        st = d["streams"][0]
        w, h = int(st["width"]), int(st["height"])
        if w <= 0 or h <= 0:
            raise ValueError("boyut 0")
        # ffmpeg döndürme bilgisini (display matrix / rotate etiketi) çözerken otomatik uygular: kare dönmüş boyutta gelir
        donme = [st.get("tags", {}).get("rotate")] + [x.get("rotation") for x in st.get("side_data_list", [])]
        for v in donme:
            try:
                if v is not None and round(float(v)) % 180 == 90:
                    w, h = h, w
                    break
            except (TypeError, ValueError):
                pass
        try:
            sure = float(d["format"]["duration"])
        except (KeyError, TypeError, ValueError):
            sure = None
    except (ValueError, KeyError, IndexError, TypeError):
        ek = " | ".join(r.stderr.strip().splitlines()[-2:]) or "görüntü akışı bulunamadı"
        sys.exit(f"kaynak dosya okunamıyor: {dosya} (ffprobe: {ek})")
    _BOYUT[anahtar] = (w, h, sure)
    return _BOYUT[anahtar]


def kaynaklari_denetle(kaynaklar, gerekli, ekstra=()):
    """Render'dan önce, kullanılan her kaynak dosyasını bir kez denetle (varlık, bağ, ffprobe boyut+süre).
    gerekli: kaynak harfleri; ekstra: [(ad, dosya yolu)]. Hata varsa hepsi bir arada, sys.exit(1)."""
    hatalar = []
    adlar = [(f"kaynak {h}", kaynaklar[h]["dosya"], yol(kaynaklar[h]["dosya"])) for h in sorted(gerekli)]
    adlar += [(ad, str(d), Path(d)) for ad, d in ekstra]
    for ad, goreli, tam in adlar:
        if tam.is_symlink() and not tam.exists():
            hedef = os.readlink(tam)
            hatalar.append(f"{ad} okunamıyor: {goreli} -> {hedef} (bağ kırık)")
        elif not tam.exists():
            hatalar.append(f"{ad} okunamıyor: {goreli} (dosya yok)")
        elif not tam.is_file():
            hatalar.append(f"{ad} okunamıyor: {goreli} (dosya değil)")
        else:
            try:
                kaynak_bilgi(tam)
            except SystemExit as e:
                hatalar.append(f"{ad} okunamıyor: {goreli} ({str(e.code).split('(', 1)[-1].rstrip(')')})")
    if hatalar:
        sys.exit("\n".join(hatalar))


class KesitOkur:
    """Bir çekimin kaynak kesitini ffmpeg ile sırayla çözer (setpts ile hız, fps ile çıkış kare hızı)."""

    def __init__(self, dosya: Path, kt: float, sure: float, hiz: float, fps: int):
        self.w, self.h, self.kaynak_sure = self._boyut(dosya)
        self.dosya, self.kt = dosya, kt
        self.sayi = 0
        vf = f"setpts=PTS/{hiz:.5f},fps={fps}" if abs(hiz - 1) > 1e-3 else f"fps={fps}"
        # -t GİRİŞ seçeneği: kaynaktan sure*hiz+0,5 sn okunur; çıkış seçeneği olsaydı hiz<1'de çıkış erken kesilirdi
        cmd = ["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{kt:.3f}", "-t", f"{sure * hiz + 0.5:.3f}", "-i", str(dosya),
               "-vf", vf, "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
        self.hata = tempfile.TemporaryFile()
        self.p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=self.hata)
        self.son = None

    @staticmethod
    def _boyut(dosya):
        return kaynak_bilgi(dosya)

    def kare(self):
        n = self.w * self.h * 3
        b = self.p.stdout.read(n)
        if len(b) == n:
            self.son = np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3)
            self.sayi += 1
        return self.son

    def stderr_ozeti(self, n=3):
        """ffmpeg'in gerçek hata satırları (kapatırken bizim yol açtığımız Broken pipe gürültüsü hariç)."""
        try:
            self.hata.seek(0)
            satirlar = self.hata.read().decode(errors="replace").splitlines()
        except (OSError, ValueError):
            return ""
        return " | ".join([x for x in satirlar if x.strip() and not _GURULTU.search(x)][-n:])

    def kapat(self):
        try:
            self.p.kill()          # önce öldür, sonra boru kapat: ffmpeg kapalı boruya yazıp "Broken pipe" basmasın
        except Exception:
            pass
        try:
            self.p.wait(timeout=10)   # zombi kalmasın
            self.p.stdout.close()
        except Exception:
            pass
        ozet = self.stderr_ozeti()
        if ozet:
            print(f"UYARI: kaynak çözme iletisi ({self.dosya}): {ozet}", file=sys.stderr)
        try:
            self.hata.close()
        except Exception:
            pass


# ---------------------------------------------------------------- çekim
class Cekim:
    def __init__(self, d, A, kaynaklar, no=0):
        self.no = no   # 1 tabanlı çekim sırası (hata iletileri)
        self.d = d
        self.A = A
        self.bas, self.son = float(d["bas"]), float(d["son"])
        self.kaynak = kaynaklar[d["kaynak"]]
        self.dosya = yol(self.kaynak["dosya"])
        self.kt = float(d["kt"])
        self.hiz = float(d.get("hiz", 1.0))
        self.anahtar = d.get("kadraj") or [{"u": 0, "x": 0.5, "y": 0.5, "z": 1.0}]
        self.okur = None

    def ac(self, fps, t0=None):
        bas = self.bas if t0 is None else t0
        kt = self.kt + (bas - self.bas) * self.hiz
        self.kt_acik = kt
        self.okur = KesitOkur(self.dosya, kt, self.son - bas, self.hiz, fps)

    def kapat(self):
        if self.okur:
            self.okur.kapat()
            self.okur = None

    def kamera(self, t):
        """t: çekim içi sn -> (x, y, z)"""
        sure = self.son - self.bas
        noktalar = []
        for k in self.anahtar:
            tk = k["t"] if "t" in k else k.get("u", 0) * sure
            noktalar.append((tk, k))
        noktalar.sort(key=lambda p: p[0])
        if t <= noktalar[0][0]:
            k = noktalar[0][1]
            return k["x"], k["y"], k["z"]
        for (ta, a), (tb, b) in zip(noktalar, noktalar[1:]):
            if t <= tb:
                u = egri(b.get("egri", "io"), (t - ta) / max(tb - ta, 1e-6))
                return tuple(a[q] + (b[q] - a[q]) * u for q in ("x", "y", "z"))
        k = noktalar[-1][1]
        return k["x"], k["y"], k["z"]

    def matris(self, t, Wo, Ho, sw, sh):
        x, y, z = self.kamera(t)
        # kesimde vuruş: ilk 'vurus_sure' sn'de 'vurus' oranında fazladan yakınlık, hızla söner
        v = float(self.d.get("vurus", self.A.get("vurus", 0.05)))
        vs = float(self.A.get("vurus_sure", 0.22))
        if v and t < vs:
            z *= 1 + v * (1 - egri("o", t / vs))
        ch = sh / max(z, 1.0)
        cw = ch * Wo / Ho
        if cw > sw:  # kaynak dar ise
            cw = sw
            ch = cw * Ho / Wo
        cx = min(max(x * sw, cw / 2), sw - cw / 2)
        cy = min(max(y * sh, ch / 2), sh - ch / 2)
        s = Wo / cw
        return np.float32([[s, 0, -(cx - cw / 2) * s], [0, s, -(cy - ch / 2) * s]])

    def ciz(self, t, Wo, Ho):
        src = self.okur.kare()
        if src is None:   # çekim açıldı ama hiç kare gelmedi: siyah kare çizmek yerine dur
            ek = self.okur.stderr_ozeti()
            sure = self.okur.kaynak_sure
            sys.exit(f"çekim {self.no}: kaynak {self.d['kaynak']} t={self.kt_acik:.2f} sn'de kare yok"
                     + (f" (kaynak süresi {sure:.2f} sn)" if sure else "") + (f" [{ek}]" if ek else ""))
        sh, sw = src.shape[:2]
        M = self.matris(t, Wo, Ho, sw, sh)
        img = cv2.warpAffine(src, M, (Wo, Ho), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        # renk: kazanç (parlaklik) ve gama
        g = float(self.d.get("parlaklik", 1.0))
        gm = float(self.d.get("gama", 1.0))
        if abs(g - 1) > 1e-3 or abs(gm - 1) > 1e-3:
            lut = np.clip(((np.arange(256) / 255.0) ** (1 / gm)) * 255 * g, 0, 255).astype(np.uint8)
            img = cv2.LUT(img, lut)
        b = float(self.d.get("bulanik", 0))
        if b > 0:  # analiz kartı zemini: kaynak tanınmayacak kadar bulanık + karartılmış
            img = cv2.GaussianBlur(img, (0, 0), b)
        else:
            k = float(self.A.get("keskinlik", 0.4))
            if k > 0:
                bl = cv2.GaussianBlur(img, (0, 0), 2.0)
                img = cv2.addWeighted(img, 1 + k, bl, -k, 0)
        kr = float(self.d.get("karart", 0))
        if kr > 0:
            img = (img.astype(np.float32) * (1 - kr)).astype(np.uint8)
        for isr in self.d.get("isaret", []):
            img = isaret_ciz(img, isr, M, t)
        if self.d.get("kart"):
            img = kart_ciz(img, src, self.d["kart"], t)
        for k in self.d.get("katman", []):
            img = katman_ciz(img, k, M, t)
        return img


def isaret_ciz(img, isr, M, t):
    """Kırmızı daire: kaynak koordinatında (sx, sy, r piksel) -> kamera ile birlikte hareket eder."""
    bas = float(isr.get("bas", 0.0))
    son = float(isr.get("son", 99))
    if not (bas <= t < son):
        return img
    p = M @ np.array([isr["sx"], isr["sy"], 1.0])
    r = isr["r"] * M[0, 0]
    u = (t - bas) / 0.18
    k = 1.25 - 0.25 * egri("o", u) if u < 1 else 1.0
    a = min(1.0, u * 2) if u < 0.5 else 1.0
    kat = img.copy()
    kal = int(isr.get("kalinlik", 12))
    cv2.ellipse(kat, (int(p[0]), int(p[1])), (int(r * k), int(r * k * isr.get("oran", 1.0))), 0, 0, 360,
                (0, 0, 0), kal + 8, cv2.LINE_AA)
    cv2.ellipse(kat, (int(p[0]), int(p[1])), (int(r * k), int(r * k * isr.get("oran", 1.0))), 0, 0, 360,
                (40, 40, 235), kal, cv2.LINE_AA)
    return cv2.addWeighted(kat, a, img, 1 - a, 0)


def kart_ciz(img, src, k, t):
    """Kanıt kartı: kaynak karenin bir bölgesi (ör. kupa bildirimi) büyütülüp ortaya bindirilir; arka plan kararır."""
    bas = float(k.get("bas", 0.0))
    if t < bas:
        return img
    u = (t - bas) / float(k.get("pop", 0.22))
    a = min(1.0, u)
    kar = float(k.get("karart", 0.45)) * a
    img = (img.astype(np.float32) * (1 - kar)).astype(np.uint8)
    x0, y0, x1, y1 = (int(k[q]) for q in ("x0", "y0", "x1", "y1"))
    parca = src[y0:y1, x0:x1]
    gen = float(k.get("genislik", 980))
    olc = gen / max(parca.shape[1], 1)
    if u < 1:
        olc *= 0.8 + 0.2 * egri("o", u)
    parca = cv2.resize(parca, None, fx=olc, fy=olc, interpolation=cv2.INTER_CUBIC)
    h, w = parca.shape[:2]
    H, W = img.shape[:2]
    cx, cy = W // 2, int(k.get("orta_y", 800))
    if H < 1500:  # sunucu kipi üst bölmesi: altyazı sınırına çarpmasın
        cy = int(min(cy, H - 90 - h // 2))
    xa, ya = cx - w // 2, cy - h // 2
    # gölge
    gol = np.zeros((H, W), np.float32)
    cv2.rectangle(gol, (xa + 10, ya + 16), (xa + w + 10, ya + h + 16), 1.0, -1)
    gol = cv2.GaussianBlur(gol, (0, 0), 18) * 0.7 * a
    img = (img.astype(np.float32) * (1 - gol[:, :, None])).astype(np.uint8)
    xa2, ya2 = max(xa, 0), max(ya, 0)
    xb2, yb2 = min(xa + w, W), min(ya + h, H)
    roi = img[ya2:yb2, xa2:xb2].astype(np.float32)
    p = parca[ya2 - ya:yb2 - ya, xa2 - xa:xb2 - xa].astype(np.float32)
    img[ya2:yb2, xa2:xb2] = np.clip(roi * (1 - a) + p * a, 0, 255).astype(np.uint8)
    return img


# ---------------------------------------------------------------- stil (tek yer: motor/ayar.json "stil")
STIL = {}
_PANEL = {}
FONT_YOLU = None
FONT_BAYTLARI = None


def renk(ad, vars=(255, 255, 255)):
    """'vurgu' / 'beyaz' / 'gri' / 'kirmizi' / 'siyah' ya da [r,g,b] -> (r,g,b)."""
    if isinstance(ad, (list, tuple)):
        return tuple(int(x) for x in ad[:3])
    r = STIL.get("renkler", {}).get(ad)
    if r is None and ad == "sari":
        r = STIL.get("renkler", {}).get("vurgu")
    return tuple(r) if r else vars


def stil_yukle(A, fontu_sabitle=True):
    """Stili ve fontu yükle, okunan baytların özetlerini döndür."""
    global FONT_YOLU, FONT_BAYTLARI
    STIL.clear()
    ap = BETIK.parent / "ayar.json"
    ayar_verisi = ap.read_bytes() if ap.exists() else None
    if ayar_verisi is not None:
        STIL.update(json.loads(ayar_verisi).get("stil", {}))
    hazirlar = STIL.get("hazirlar", {})
    hazir = A.get("stil_hazir") or next((k for k, v in hazirlar.items() if v["varsayilan"]), None)
    if hazir is not None and (not isinstance(hazir, str) or hazir not in hazirlar):
        ad = " ".join(str(hazir).splitlines())
        sys.exit(f"bilinmeyen stil hazır ayarı: {ad} (var olanlar: {', '.join(hazirlar)})")
    degisiklik = hazirlar[hazir]["degisiklik"] if hazir is not None else {}
    for stil in (degisiklik, A.get("stil") or {}):
        for k, v in stil.items():
            STIL[k] = {**STIL.get(k, {}), **v} if isinstance(v, dict) else v
    FONT_YOLU = yol(STIL.get("font", "font/Montserrat.ttf"))
    FONT_BAYTLARI = FONT_YOLU.read_bytes() if fontu_sabitle else None
    return (hashlib.sha256(ayar_verisi).hexdigest() if ayar_verisi is not None else None,
            hashlib.sha256(FONT_BAYTLARI).hexdigest() if FONT_BAYTLARI is not None else None)


def stil_font(agirlik_ad, boy):
    kaynak = io.BytesIO(FONT_BAYTLARI) if FONT_BAYTLARI is not None else FONT_YOLU
    return font_al(kaynak, int(boy), STIL.get("agirliklar", {}).get(agirlik_ad, agirlik_ad))


def _ikon_ciz(dr, ikon, x, y, r, renk_):
    zemin = renk("panel_zemin", (14, 14, 20))
    if ikon == "pin":
        dr.ellipse((x - r, y - r * 1.9, x + r, y + r * 0.1), fill=renk_ + (255,))
        dr.polygon([(x - r * 0.72, y - r * 0.35), (x + r * 0.72, y - r * 0.35), (x, y + r * 1.05)], fill=renk_ + (255,))
        dr.ellipse((x - r * 0.38, y - r * 1.28, x + r * 0.38, y - r * 0.52), fill=zemin + (255,))
    elif ikon == "film":
        dr.rounded_rectangle((x - r, y - r * 0.7, x + r, y + r * 0.8), radius=8, fill=renk_ + (255,))
        for i in range(4):
            xx = x - r + 8 + i * (2 * r - 16) / 3
            dr.rectangle((xx - 5, y - r * 0.55, xx + 5, y - r * 0.35), fill=zemin + (255,))
            dr.rectangle((xx - 5, y + r * 0.45, xx + 5, y + r * 0.65), fill=zemin + (255,))
    elif ikon == "yorum":
        dr.rounded_rectangle((x - r, y - r * 0.95, x + r, y + r * 0.45), radius=int(r * 0.35), fill=renk_ + (255,))
        dr.polygon([(x - r * 0.45, y + r * 0.4), (x - r * 0.05, y + r * 0.4), (x - r * 0.6, y + r * 1.0)], fill=renk_ + (255,))
        for i in (-1, 0, 1):
            xx = x + i * r * 0.45
            dr.ellipse((xx - r * 0.13, y - r * 0.38, xx + r * 0.13, y - r * 0.12), fill=zemin + (255,))
    elif ikon == "kupa":
        dr.pieslice((x - r * 0.8, y - r * 1.2, x + r * 0.8, y + r * 0.4), 0, 180, fill=renk_ + (255,))
        dr.rectangle((x - r * 0.8, y - r * 1.2, x + r * 0.8, y - r * 0.4), fill=renk_ + (255,))
        dr.rectangle((x - r * 0.15, y + r * 0.35, x + r * 0.15, y + r * 0.75), fill=renk_ + (255,))
        dr.rectangle((x - r * 0.55, y + r * 0.75, x + r * 0.55, y + r * 0.95), fill=renk_ + (255,))


def panel_goruntu(p):
    """Bilgi kartı (stil.panel): satirlar [[metin, boyut, renk], ...]; renk 'gri' satırlar ince/küçük alt satır sayılır."""
    anahtar = json.dumps(p, sort_keys=True)
    if anahtar in _PANEL:
        return _PANEL[anahtar]
    S = STIL.get("panel", {})
    olc = float(S.get("olcek", 1.0))
    satirlar = []
    for metin, boy, rn in p["satirlar"]:
        alt = rn == "gri"
        f = stil_font(S.get("alt_agirlik", "Bold") if alt else S.get("agirlik", "ExtraBold"), float(boy) * olc)
        if S.get("buyuk_harf", True) and not alt and not metin.startswith('"'):
            metin = metin.upper()
        bb = f.getbbox(metin)
        satirlar.append((metin, f, bb, renk(rn)))
    ik = int(S.get("ikon_alani", 104)) if p.get("ikon") else 0
    ic_w = max(bb[2] - bb[0] for _, _, bb, _ in satirlar)
    bosluk = int(S.get("satir_arasi", 14))
    ic_h = sum(bb[3] for _, _, bb, _ in satirlar) + bosluk * (len(satirlar) - 1)
    pad_x, pad_y = int(S.get("ic_bosluk_x", 46)), int(S.get("ic_bosluk_y", 34))
    serit = int(S.get("vurgu_serit", 10))
    W = int(min(max(ic_w + ik + 2 * pad_x + serit, int(p.get("min_genislik", S.get("min_genislik", 520)))), 1000))
    H = int(ic_h + 2 * pad_y)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im)
    vurgu = renk(p.get("vurgu", "vurgu"))
    z = S.get("zemin", [12, 12, 16, 0.86])
    R = int(S.get("yaricap", 26))
    dr.rounded_rectangle((0, 0, W - 1, H - 1), radius=R, fill=tuple(z[:3]) + (int(255 * z[3]),),
                         outline=(255, 255, 255, int(255 * float(S.get("kenar_opak", 0.12)))), width=2)
    if serit:
        dr.rounded_rectangle((0, 0, serit + R, H - 1), radius=R, fill=vurgu + (255,))
        dr.rectangle((serit, 0, serit + R, H - 1), fill=tuple(z[:3]) + (int(255 * z[3]),))
    if ik:
        _ikon_ciz(dr, p["ikon"], serit + 16 + ik // 2, H // 2 + 12, 32, vurgu)
    y = pad_y
    for metin, f, bb, rn in satirlar:
        x = serit + ik + (W - serit - ik - (bb[2] - bb[0])) // 2 - bb[0]
        dr.text((x, y), metin, font=f, fill=rn + (255,))
        y += bb[3] + bosluk
    arr = np.asarray(im).astype(np.float32) / 255.0
    _PANEL[anahtar] = arr
    return arr


def katman_ciz(img, k, M, t):
    bas, son = float(k.get("bas", 0.0)), float(k.get("son", 99))
    if not (bas <= t < son):
        return img
    u = (t - bas) / 0.2
    H, W = img.shape[:2]
    if k["tur"] == "panel":
        arr = panel_goruntu(k)
        a = min(1.0, u)
        if u < 1:
            arr = cv2.resize(arr, None, fx=0.88 + 0.12 * egri("o", u), fy=0.88 + 0.12 * egri("o", u),
                             interpolation=cv2.INTER_AREA)
        h, w = arr.shape[:2]
        oy = int(k.get("orta_y", 760))
        if H < 1500:  # sunucu kipi üst bölmesi: bant + künye altı ile altyazı sınırı arası
            ust_sinir = int(STIL.get("sunucu", {}).get("panel_ust", 470))
            oy = int(min(max(oy * H / 1920, ust_sinir + h / 2), H - 90 - h / 2))
        return bindir(img, arr, int(k.get("orta_x", W // 2)) - w // 2, oy - h // 2, a)
    p = M @ np.array([k["sx"], k["sy"], 1.0])
    x, y = int(p[0]), int(p[1])
    if k["tur"] == "pin":
        r = int(k.get("r", 46))
        dus = int(-60 * (1 - egri("o", min(u, 1.0))))
        kat = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dr = ImageDraw.Draw(kat)
        faz = ((t - bas) % 1.0)
        rr = int(r * (0.6 + 1.6 * faz))
        kr = renk(k.get("renk", "kirmizi"))
        dr.ellipse((x - rr, y - rr * 0.45, x + rr, y + rr * 0.45), outline=kr + (int(255 * (1 - faz)),), width=6)
        _ikon_ciz(dr, "pin", x + 3, y + dus + 3, r, (0, 0, 0))
        _ikon_ciz(dr, "pin", x, y + dus, r, kr)
        return bindir(img, np.asarray(kat).astype(np.float32) / 255.0, 0, 0)
    if k["tur"] == "ok":
        dx, dy = k.get("dx", 0), k.get("dy", -260)
        bos = int(k.get("bosluk", 40))
        L = math.hypot(dx, dy) or 1
        ux, uy = dx / L, dy / L
        uz = min(1.0, u)
        x1, y1 = x + ux * bos, y + uy * bos
        x0, y0 = x1 + dx * uz, y1 + dy * uz
        kat = img.copy()
        cv2.arrowedLine(kat, (int(x0), int(y0)), (int(x1), int(y1)), (0, 0, 0), 30, cv2.LINE_AA, tipLength=0.32)
        rn = renk(k.get("renk", "vurgu"))
        cv2.arrowedLine(kat, (int(x0), int(y0)), (int(x1), int(y1)), rn[::-1], 18, cv2.LINE_AA, tipLength=0.3)
        return kat
    return img


def metin_rgba(parcalar, f, kontur, golge=None, pad=None, atla=None, fontlar=None):
    """parcalar: [(metin, (r,g,b)), ...] tek satır. Siyah kontur + yumuşak gölge. Dönen: RGBA float, kelime kutuları."""
    bosluk = f.getlength(" ")
    asc, desc = f.getmetrics()
    fontlar = fontlar if fontlar is not None else [f] * len(parcalar)
    genis = [font.getlength(m) for (m, _), font in zip(parcalar, fontlar)]
    metrikler = [font.getmetrics() for font in fontlar]
    asc = max([asc, *(a for a, _ in metrikler)])
    desc = max([desc, *(d for _, d in metrikler)])
    pad = pad if pad is not None else kontur + 18
    W = int(sum(genis) + bosluk * (len(parcalar) - 1) + 2 * pad)
    H = int(asc + desc + 2 * pad)
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    kutular = []
    x = pad
    for (m, _), g in zip(parcalar, genis):
        kutular.append((x, x + g))
        x += g + bosluk
    if golge:
        gx, gy, gb, ga = golge
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dr = ImageDraw.Draw(sh)
        for j, ((m, _), (x0, _), font, (a, _)) in enumerate(zip(parcalar, kutular, fontlar, metrikler)):
            if j == atla:
                continue
            dr.text((x0 + gx, pad + asc - a + gy), m, font=font, fill=(0, 0, 0, int(255 * ga)), stroke_width=kontur,
                    stroke_fill=(0, 0, 0, int(255 * ga)))
        from PIL import ImageFilter
        im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(gb)))
    dr = ImageDraw.Draw(im)
    for j, ((m, rn), (x0, _), font, (a, _)) in enumerate(zip(parcalar, kutular, fontlar, metrikler)):
        if j == atla:
            continue
        dr.text((x0, pad + asc - a), m, font=font, fill=rn + (255,), stroke_width=kontur, stroke_fill=(0, 0, 0, 255))
    return np.asarray(im).astype(np.float32) / 255.0, kutular, pad


class UstBaslik:
    """Üst başlık bandı (stil.ust_baslik): '<KONU> IN <KISA AD>?', kısa ad vurgu renginde; yarı saydam koyu şerit;
    ilk 'giris_sn' içinde aşağı kayarak + belirerek girer. Metin azami_genislik'i aşarsa yazı küçülür (4 px adım, boy < 40 olunca durur)."""

    def __init__(self, cfg, Wo, vurgu=None):
        self.arr = None
        if not cfg or not cfg.get("metin"):
            return
        S = STIL.get("ust_baslik", {})
        metin = cfg["metin"].upper()
        vk = vurgu or S.get("vurgu_kelime", "GTA 6")
        parca = []
        if vk in metin:
            on, son = metin.split(vk, 1)
            parca = [(x, renk("beyaz")) for x in on.split()] + [(vk, renk("vurgu"))] + [(x, renk("beyaz")) for x in son.split()]
            # tek başına kalan noktalama ('?') önceki parçaya boşluksuz yapışır
            while len(parca) >= 2 and parca[-1][0] in ("?", "!", "."):
                parca[-2] = (parca[-2][0] + parca[-1][0], parca[-2][1])
                parca.pop()
        else:
            parca = [(x, renk("beyaz")) for x in metin.split()]
        boy = int(S.get("boyut", 86))
        while True:
            f = stil_font(S.get("agirlik", "Black"), boy)
            arr, _, _ = metin_rgba(parca, f, int(S.get("kontur", 8)), S.get("golge"))
            if arr.shape[1] <= int(S.get("azami_genislik", 1000)) or boy < 40:
                break
            boy -= 4
        azami = int(S.get("azami_genislik", 1000))
        # ayar.oyun'lu işte azami_genislik aşılırsa; GTA 6 işi eskisi gibi en küçük boyda (azami'yi biraz aşsa da) çizilir,
        # yalnız tuval genişliğini (Wo) aşarsa durur (eskiden ValueError)
        if arr.shape[1] > (azami if vurgu else Wo):
            sys.exit(f"üst başlık en küçük boyda ({boy} px) bile sığmıyor: '{metin}' {arr.shape[1]} px > {azami if vurgu else Wo} px — "
                     "ayar.oyun.kisa_ad'ı ya da ayar.konu'yu kısalt")
        h, w = arr.shape[:2]
        serit_h = h + int(S.get("serit_ek", 0))
        bant = np.zeros((serit_h, Wo, 4), np.float32)
        so = float(S.get("serit_opak", 0.4))
        if so > 0:
            # yumuşak kenarlı koyu şerit
            prof = np.ones(serit_h, np.float32)
            k = max(int(serit_h * 0.18), 1)
            prof[:k] = np.linspace(0, 1, k)
            prof[-k:] = np.linspace(1, 0, k)
            bant[:, :, 3] = so * prof[:, None]
        x0 = (Wo - w) // 2
        y0 = (serit_h - h) // 2
        a = arr[:, :, 3:4]
        bant[y0:y0 + h, x0:x0 + w, :3] = bant[y0:y0 + h, x0:x0 + w, :3] * (1 - a) + arr[:, :, :3] * a
        bant[y0:y0 + h, x0:x0 + w, 3:4] = np.maximum(bant[y0:y0 + h, x0:x0 + w, 3:4], a)
        self.arr = bant
        self.y = int(S.get("ust_y", 210))
        self.giris = float(S.get("giris_sn", 0.4))

    def alt_kenar(self):
        return self.y + (self.arr.shape[0] if self.arr is not None else 0)

    def uygula(self, img, t=99.0):
        if self.arr is None:
            return img
        if t < self.giris:
            u = egri("o", t / self.giris)
            return bindir(img, self.arr, 0, self.y - int(40 * (1 - u)), u)
        return bindir(img, self.arr, 0, self.y)


def sayac_metni(onek: str, metin: str) -> str:
    kok = onek.strip()
    if not kok:
        return (onek + metin).upper()
    metin = metin.strip()
    # yalnız harf/rakamla biten önekte (ör. "STEP"): "#" + "#3" gibi noktalama öneklerinde eski davranış
    if kok[-1].isalnum() and re.match(rf"{re.escape(kok)}(?!\w)", metin, re.IGNORECASE):
        return metin.upper()
    return (onek + metin).upper()


class Sayac:
    """Adım sayacı rozeti (stil.sayac): [{t, metin}] ; metin null -> gizle."""

    def __init__(self, liste, Wo, y=None):
        self.liste = sorted(liste or [], key=lambda e: e["t"])
        S = STIL.get("sayac", {})
        self.y = int(y if y is not None else S.get("y", 420))
        self.Wo = Wo
        self.onbellek = {}

    def uygula(self, img, t):
        etkin = None
        for e in self.liste:
            if e["t"] <= t:
                etkin = e
        if not etkin or not etkin.get("metin"):
            return img
        S = STIL.get("sayac", {})
        m = sayac_metni(S.get("onek", ""), etkin["metin"])
        if m not in self.onbellek:
            f = stil_font(S.get("agirlik", "Black"), int(S.get("boyut", 40)))
            bb = f.getbbox(m)
            hh = int(S.get("yukseklik", 76))
            w = max(bb[2] - bb[0] + 52, hh)
            im = Image.new("RGBA", (w, hh), (0, 0, 0, 0))
            dr = ImageDraw.Draw(im)
            dr.rounded_rectangle((0, 0, w - 1, hh - 1), radius=hh // 2, fill=renk("vurgu") + (255,),
                                 outline=(0, 0, 0, 255), width=4)
            dr.text(((w - (bb[2] - bb[0])) // 2 - bb[0], (hh - (bb[3] - bb[1])) // 2 - bb[1]), m, font=f,
                    fill=renk("siyah", (10, 10, 10)) + (255,))
            self.onbellek[m] = np.asarray(im).astype(np.float32) / 255.0
        arr = self.onbellek[m]
        u = (t - etkin["t"]) / 0.18
        if u < 1:
            arr = cv2.resize(arr, None, fx=0.7 + 0.3 * egri("o", u), fy=0.7 + 0.3 * egri("o", u))
        h, w = arr.shape[:2]
        return bindir(img, arr, self.Wo - int(S.get("sag_bosluk", 48)) - w, self.y - h // 2)


# ---------------------------------------------------------------- altyazı (S03b'den)
def kelimeleri_duzelt(kelimeler, kurallar):
    """birlestir: [["a", ".m.", "AM"]] -> ardışık kelimeleri tek kelimeye indir."""
    out = list(kelimeler)
    for kural in kurallar:
        *desen, yeni = kural
        i = 0
        while i <= len(out) - len(desen):
            if [w["word"].strip().lower().strip(".,!?;:") for w in out[i:i + len(desen)]] == \
                    [d.lower().strip(".,!?;:") for d in desen]:
                son = out[i + len(desen) - 1]
                sonek = re.search(r"[.,!?;:]*$", son["word"].strip()).group(0)  # cümle sonu korunur
                out[i:i + len(desen)] = [{"word": yeni + sonek, "start": out[i]["start"], "end": son["end"]}]
            i += 1
    return out


def altyazi_parcala(kelimeler, cfg, sure):
    en_cok = int(cfg.get("en_cok_kelime", 3))
    harf = int(cfg.get("en_cok_harf", 17))
    bosluk = float(cfg.get("bosluk_kir", 0.28))
    parcalar, cur = [], []
    for w in kelimeler:
        metin = w["word"].strip()
        if not metin:
            continue
        if cur:
            yazi = " ".join(c["word"].strip() for c in cur + [w])
            if (len(yazi.split()) > en_cok or len(yazi) > harf or w["start"] - cur[-1]["end"] > bosluk
                    or cur[-1]["word"].strip().endswith(NOKTA_SONU)):
                parcalar.append(cur)
                cur = []
        cur.append(w)
    if cur:
        parcalar.append(cur)
    bag = set(cfg.get("bag_kelimeler", "a an the of to in at on and or but with from that is are his her my".split()))
    for i in range(len(parcalar) - 1):
        p, q = parcalar[i], parcalar[i + 1]
        son = p[-1]["word"].strip().lower()
        if (len(p) > 1 and sum(len(w["word"].split()) for w in q) < en_cok and son in bag
                and q[0]["start"] - p[-1]["end"] <= bosluk
                and len(" ".join(w["word"].strip() for w in [p[-1]] + q)) <= harf):
            q.insert(0, p.pop())
    kuyruk = float(cfg.get("kuyruk", 0.35))
    sonuc = []
    for i, p in enumerate(parcalar):
        bas = p[0]["start"]
        son = p[-1]["end"] + kuyruk
        if i + 1 < len(parcalar):
            son = min(son, parcalar[i + 1][0]["start"])
        son = min(son, sure)
        kel = []
        for w in p:
            m = w["word"].strip()
            if not cfg.get("noktalama", False):
                m = " ".join(x.rstrip(".,;:") for x in m.split())
            if cfg.get("buyuk_harf"):
                m = m.upper()
            kel.append((m, w["start"]))
        yazi = " ".join(m for m, _ in kel)
        sonuc.append((bas, son, yazi, kel))
    return sonuc


def font_al(yolu, boy, agirlik=None):
    f = ImageFont.truetype(yolu if isinstance(yolu, io.BytesIO) else str(yolu), boy)
    if agirlik:
        try:
            f.set_variation_by_name(agirlik)
        except Exception:
            pass
    return f


def yazi_goruntu(yazi, font_yolu, boy, kontur, azami, agirlik, renk=(255, 255, 255, 255)):
    while True:
        f = font_al(font_yolu, boy, agirlik)
        bb = f.getbbox(yazi, stroke_width=kontur)
        if bb[2] - bb[0] <= azami or boy < 28:
            break
        boy -= 4
    asc, desc = f.getmetrics()
    w = bb[2] - bb[0] + 2 * kontur + 8
    h = asc + desc + 2 * kontur + 8
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((kontur + 4 - bb[0], kontur + 4), yazi, font=f, fill=renk,
                            stroke_width=kontur, stroke_fill=(0, 0, 0, 255))
    return np.asarray(im).astype(np.float32) / 255.0


def bindir(img, arr, x0, y0, opak=1.0):
    h, w = arr.shape[:2]
    H, W = img.shape[:2]
    xa, ya, xb, yb = max(x0, 0), max(y0, 0), min(x0 + w, W), min(y0 + h, H)
    if xa >= xb or ya >= yb:
        return img
    a = arr[ya - y0:yb - y0, xa - x0:xb - x0]
    al = a[:, :, 3:4] * opak
    roi = img[ya:yb, xa:xb].astype(np.float32)
    img[ya:yb, xa:xb] = np.clip(roi * (1 - al) + a[:, :, 2::-1] * 255.0 * al, 0, 255).astype(np.uint8)
    return img


def vurgu_anahtari(metin):
    metin = metin.strip().lower()
    bas, son = 0, len(metin)
    while bas < son and unicodedata.category(metin[bas]).startswith("P"):
        bas += 1
    while bas < son and unicodedata.category(metin[son - 1]).startswith("P"):
        son -= 1
    return metin[bas:son]


class Altyazi:
    """Shorts altyazısı (stil.altyazi): BÜYÜK HARF, kalın display font, siyah kontur + gölge, 1-3 kelime;
    konuşulan kelime vurgu renginde ve girişte kısa 'pop' (pop_bas -> 1,0)."""

    def __init__(self, cfg, kelime_verisi, sure, Wo, t_kayma=0.0, vurgu=()):
        d = json.loads(kelime_verisi)
        kel = kelimeleri_duzelt(d["words"], cfg.get("birlestir", []))
        kel = [dict(w, start=w["start"] + t_kayma, end=w["end"] + t_kayma) for w in kel]
        self.cfg = cfg
        self.vurgu = {vurgu_anahtari(m) for m in vurgu} - {""}
        self.parcalar = altyazi_parcala(kel, {**cfg, "buyuk_harf": False} if self.vurgu else cfg, sure)
        self.Wo = Wo
        self.onbellek = {}

    def _goruntu(self, i, etkin, olc):
        anahtar = (i, etkin, olc)
        if anahtar in self.onbellek:
            return self.onbellek[anahtar]
        c = self.cfg
        kel = self.parcalar[i][3]
        vurgulanan = [bool(self.vurgu) and vurgu_anahtari(m) in self.vurgu for m, _ in kel]
        if self.vurgu and c.get("buyuk_harf"):
            kel = [(m.upper(), t) for m, t in kel]
        olcek = float(c.get("vurgu_olcek", 1.12)) if any(vurgulanan) else 1.0
        agirlik = c.get("agirlik", "Black")
        boy = int(c.get("boyut", 92))
        while True:
            f = stil_font(agirlik, boy)
            fv = stil_font(agirlik, max(int(round(boy * olcek)), 1)) if olcek != 1.0 else f
            fontlar = [fv if v else f for v in vurgulanan]
            genis = sum(font.getlength(m) for (m, _), font in zip(kel, fontlar)) + f.getlength(" ") * (len(kel) - 1)
            if genis <= int(c.get("azami_genislik", 900)) or boy < 40:
                break
            boy -= 4
        parca = []
        for j, (m, _) in enumerate(kel):
            if j == etkin:
                ad = c.get("etkin_renk", "vurgu")
            elif vurgulanan[j]:
                ad = c.get("vurgu_renk", "vurgu")
            else:
                ad = c.get("renk", "beyaz")
            parca.append((m, renk(ad)))
        kontur = int(c.get("kontur", 12))
        golge = c.get("golge")
        kucuk = olc < 0.999 and etkin is not None
        arr, kutular, _ = metin_rgba(parca, f, kontur, golge, atla=etkin if kucuk else None, fontlar=fontlar)
        if kucuk:
            # etkin kelime kendi merkezinde küçük basılır (pop girişi); diğer kelimeler yerinde kalır
            arr = arr.copy()
            fk = stil_font(agirlik, max(int(fontlar[etkin].size * olc), 10))
            kw, _, _ = metin_rgba([parca[etkin]], fk, max(int(round(kontur * olc)), 2), golge)
            x0, x1 = kutular[etkin]
            kh, kwid = kw.shape[:2]
            ya, xa = arr.shape[0] // 2 - kh // 2, int((x0 + x1) / 2) - kwid // 2
            ys0, xs0 = max(ya, 0), max(xa, 0)
            ys1, xs1 = min(ya + kh, arr.shape[0]), min(xa + kwid, arr.shape[1])
            parc = kw[ys0 - ya:ys1 - ya, xs0 - xa:xs1 - xa]
            al = parc[:, :, 3:4]
            bolge = arr[ys0:ys1, xs0:xs1]
            bolge[:, :, :3] = bolge[:, :, :3] * (1 - al) + parc[:, :, :3] * al
            bolge[:, :, 3:4] = np.maximum(bolge[:, :, 3:4], al)
        self.onbellek[anahtar] = arr
        return arr

    def uygula(self, img, t, y=None):
        for i, (bas, son, yazi, kel) in enumerate(self.parcalar):
            if bas <= t < son:
                break
        else:
            return img
        etkin = None
        for j, (_, ks) in enumerate(kel):
            if ks <= t:
                etkin = j
        pop = float(self.cfg.get("pop", 0.1))
        pb = float(self.cfg.get("pop_bas", 0.85))
        olc = 1.0
        if etkin is not None and pop > 0 and t - kel[etkin][1] < pop:
            olc = pb + (1 - pb) * egri("o", (t - kel[etkin][1]) / pop)
            olc = round(olc * 20) / 20  # önbellek için 0,05 adım
        arr = self._goruntu(i, etkin, olc)
        h, w = arr.shape[:2]
        return bindir(img, arr, self.Wo // 2 - w // 2, int(y or self.cfg.get("orta_y", 1320)) - h // 2)


class Kunye:
    """'clip: @kanal' künyesi (stil.kunye): küçük, yarı saydam koyu kapsül içinde."""

    def __init__(self, cfg):
        self.cfg = cfg
        self.onbellek = {}

    def uygula(self, img, etiket):
        if not etiket or not self.cfg:
            return img
        c = self.cfg
        if etiket not in self.onbellek:
            f = stil_font(c.get("agirlik", "Bold"), int(c.get("boyut", 30)))
            fo = stil_font(c.get("onek_agirlik", "SemiBold"), int(c.get("boyut", 30)))
            onek = c.get("onek", "clip:")
            w1 = fo.getlength(onek + " ")
            w2 = f.getlength(etiket)
            asc, desc = f.getmetrics()
            px, py = int(c.get("ic_x", 18)), int(c.get("ic_y", 9))
            W, H = int(w1 + w2 + 2 * px), int(asc + desc + 2 * py)
            im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            dr = ImageDraw.Draw(im)
            z = c.get("zemin", [0, 0, 0, 0.5])
            dr.rounded_rectangle((0, 0, W - 1, H - 1), radius=H // 2, fill=tuple(z[:3]) + (int(255 * z[3]),))
            dr.text((px, py), onek, font=fo, fill=renk(c.get("onek_renk", "gri")) + (255,))
            dr.text((px + w1, py), etiket, font=f, fill=renk("beyaz") + (255,))
            self.onbellek[etiket] = np.asarray(im).astype(np.float32) / 255.0
        return bindir(img, self.onbellek[etiket], int(c.get("x", 48)), int(c.get("y", 392)), float(c.get("opak", 1.0)))


# ---------------------------------------------------------------- ses (S03b'den sadeleştirilmiş)
def _son_satirlar(stderr, n=3):
    t = stderr.decode(errors="replace") if isinstance(stderr, bytes) else (stderr or "")
    return " | ".join(t.strip().splitlines()[-n:]) or "?"


def ses_oku(p, bas=0.0, sure=None, af=None, zorunlu=True):
    """zorunlu: okunamazsa açıklayıcı SystemExit; değilse CalledProcessError (kaynak sesi atlanır)."""
    cmd = ["ffmpeg", "-nostdin", "-v", "error", "-ss", f"{bas:.4f}"]
    if sure is not None:
        cmd += ["-t", f"{sure:.4f}"]
    cmd += ["-i", str(p)] + (["-af", af] if af else []) + ["-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode:
        if not zorunlu:
            raise subprocess.CalledProcessError(r.returncode, cmd, r.stdout, r.stderr)
        sys.exit(f"ses okunamadı: {p} (ffmpeg: {_son_satirlar(r.stderr)})")
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()


def _yerlestir(hedef, x, t):
    i = int(round(t * SR))
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(hedef) - i)
    if n > 0:
        hedef[i:i + n] += x[:n]


def _rampa(n, bas, son):
    return np.linspace(bas, son, max(n, 1), dtype=np.float32)[:, None]


def lufs_olc(x):
    r = subprocess.run(["ffmpeg", "-nostdin", "-v", "info", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                       input=x.astype(np.float32).tobytes(), capture_output=True)
    for satir in r.stderr.decode(errors="ignore").splitlines()[::-1]:
        if satir.strip().startswith("I:"):
            v = float(satir.split()[1])
            return v if v > -70 else None
    return None


def sinirla(x, tavan, w_ms=20.0):
    g = np.minimum(1.0, tavan / np.maximum(np.abs(x).max(axis=1), 1e-9)).astype(np.float32)
    w = max(int(w_ms / 1000 * SR), 3)
    g = cv2.erode(g.reshape(1, -1), np.ones((1, 2 * w + 1), np.uint8), borderType=cv2.BORDER_REPLICATE)
    g = cv2.blur(g, (w | 1, 1), borderType=cv2.BORDER_REPLICATE).reshape(-1)
    return x * g[:, None]


def hedefe_getir(x, hedef, tavan, tur=4, tolerans=0.3, *, ozet: list[str] | None = None) -> tuple[np.ndarray, float | None]:
    ilk = son = lufs_olc(x)
    if son is None:
        return sinirla(x, tavan), None

    for sira in range(1, max(1, tur) + 1):
        kazanc = min(hedef - son, 6.0)
        x = sinirla(x * 10 ** (kazanc / 20), tavan)
        son = lufs_olc(x)
        if son is None or abs(hedef - son) <= tolerans:
            break

    if ozet is not None:
        son_metin = f"{son:.1f}" if son is not None else "bilinmiyor"
        uyari = " (hedefe ulaşılamadı)" if son is None or abs(hedef - son) > tolerans else ""
        ozet.append(f"miks {ilk:.1f} -> {son_metin} LUFS ({sira} tur){uyari}")
    return x, son


def _ayni(x, k):
    """np.convolve(x, k, 'same') ama çekirdek sinyalden uzun olsa da çıktı len(x) uzunluğunda
    (numpy 'same' o durumda max(len) döndürür; çok kısa --bas/--son aralığı patlıyordu)."""
    if len(x) >= len(k):
        return np.convolve(x, k, mode="same")
    tam = np.convolve(x, k, mode="full")
    bas = (len(k) - 1) // 2
    return tam[bas:bas + len(x)]


def konusma_kisma(nar, kis):
    e = np.abs(nar.mean(axis=1))
    w = int(0.05 * SR)
    e = np.sqrt(_ayni(e * e, np.ones(w, np.float32) / w))
    aktif = (e > 10 ** (-40 / 20)).astype(np.float32)
    g = int(0.25 * SR)
    aktif = np.minimum(_ayni(aktif, np.ones(g, np.float32)), 1)
    s = int(0.08 * SR)
    aktif = _ayni(aktif, np.ones(s, np.float32) / s)
    return (1 - aktif * (1 - 10 ** (kis / 20))).astype(np.float32)


def miks(T, cekimler, bas, son, cikti: Path, *, muzik_zorunlu=False):
    """Anlatım (0 dB referans) + müzik + SFX + kaynak sesi -> [bas, son] aralığı, -14 LUFS."""
    A = T["ayar"]
    N = int(round((son - bas) * SR))
    nar = np.zeros((N, 2), np.float32)
    an = ses_oku(yol(A["anlatim"]), af=A.get("anlatim_zinciri"))
    l_nar = lufs_olc(an)
    if l_nar is not None:
        an *= 10 ** ((float(A.get("anlatim_lufs", -16)) - l_nar) / 20)
    _yerlestir(nar, an, float(A.get("anlatim_t", 0.0)) - bas)
    muz = np.zeros_like(nar)
    M = A.get("muzik")
    ozet = ["anlatım"]
    if M:
        m = ses_oku(yol(M["dosya"]), float(M.get("ofset", 0.0)) + bas, son - bas)
        if muzik_zorunlu and not len(m):
            sys.exit("müzik ofsetinde ses yok")
        lv = np.full(len(m), float(M.get("db", -18)), np.float32)
        tt = bas + np.arange(len(m), dtype=np.float32) / SR
        if M.get("seviye_noktalari"):
            ts = [float(p[0]) for p in M["seviye_noktalari"]]
            ds = [float(p[1]) for p in M["seviye_noktalari"]]
            lv = np.interp(tt, ts, ds).astype(np.float32)
        m *= (10 ** (lv / 20))[:, None]
        fi = int(float(M.get("giris_sn", 0.3)) * SR)
        if bas < 0.01 and fi:
            m[:fi] *= _rampa(min(fi, len(m)), 0, 1)
        fo = int(float(M.get("cikis_sn", 0.6)) * SR)
        if fo and len(m) > fo:
            m[-fo:] *= _rampa(fo, 1, 0.25)  # son kareye kadar susmaz
        _yerlestir(muz, m, 0.0)
        kis = float(M.get("konusmada_kis_db", -5))
        if kis < 0:
            muz *= konusma_kisma(nar, kis)[:, None]
        ozet.append("müzik")
    sfx = np.zeros_like(nar)
    for e in T.get("sfx", []):
        t = float(e["t"])
        x = ses_oku(yol(e["dosya"]), float(e.get("kirp_bas_sn", 0.0)), e.get("kirp_sure_sn"))
        x *= 10 ** (float(e.get("db", -8)) / 20)
        fi = min(max(int(0.005 * SR), int(float(e.get("fade_giris_sn", 0.0)) * SR)), len(x))
        x[:fi] *= _rampa(fi, 0, 1)
        fo = min(int(float(e.get("fade_cikis_sn", 0.05)) * SR), len(x))
        if fo:
            x[-fo:] *= _rampa(fo, 1, 0)
        _yerlestir(sfx, x, t - bas)
    if T.get("sfx"):
        ozet.append(f"{len(T['sfx'])} SFX")
    kay = np.zeros_like(nar)
    varsayilan = A.get("kaynak_ses_db")
    for c in cekimler:
        db = c.d.get("kaynak_ses_db", varsayilan)
        if db is None or c.son <= bas or c.bas >= son:
            continue
        a, b = max(c.bas, bas), min(c.son, son)
        af = f"atempo={c.hiz:.4f}" if abs(c.hiz - 1) > 1e-3 and 0.5 <= c.hiz <= 2 else None
        try:
            x = ses_oku(c.dosya, c.kt + (a - c.bas) * c.hiz, (b - a) * c.hiz, af, zorunlu=False)
        except subprocess.CalledProcessError:
            continue
        x *= 10 ** (float(db) / 20)
        f = min(int(0.015 * SR), len(x) // 2)
        if f:
            x[:f] *= _rampa(f, 0, 1)
            x[-f:] *= _rampa(f, 1, 0)
        _yerlestir(kay, x[:int((b - a) * SR)], a - bas)
    if varsayilan is not None:
        ozet.append(f"kaynak sesi {varsayilan} dB")
    toplam = nar + muz + sfx + kay
    hedef = float(A.get("ses_lufs", -14))
    toplam, _ = hedefe_getir(toplam, hedef, 10 ** (-2.0 / 20), ozet=ozet)   # örnek tepe -2 dBFS: AAC sonrası gerçek tepe <= -1 dBTP payı
    ara = cikti.with_name(f"{cikti.stem}.yarim{cikti.suffix}")   # geçici + os.replace: yarım wav kalmaz
    try:
        r = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                            "-c:a", "pcm_s24le", str(ara)], input=toplam.astype(np.float32).tobytes(), capture_output=True)
        if r.returncode:
            sys.exit(f"miks wav yazılamadı: {cikti} (ffmpeg: {_son_satirlar(r.stderr)})")
        os.replace(ara, cikti)
    finally:
        if ara.exists():
            ara.unlink()
    return ", ".join(ozet)


# ---------------------------------------------------------------- sunucu kipi
class Sunucu:
    """Sunucu kipi: harici sunucu/avatar aracı çıktısı gibi kendi sesi olan 9:16 sunucu videosu alt bölmeye kırpılır
    (yeşil ekran yok). ayar.sunucu: {dosya, bas, x, y, z}; bölme oranı stil.sunucu.ust_oran."""

    def __init__(self, cfg, Wo, Ho, fps):
        S = STIL.get("sunucu", {})
        self.cfg = cfg
        self.dosya = yol(cfg["dosya"])
        self.Wo, self.Ho, self.fps = Wo, Ho, fps
        self.ust = int(round(Ho * float(cfg.get("ust_oran", S.get("ust_oran", 0.58)))))
        self.h = Ho - self.ust
        self.okur = None
        self.ayrac = int(S.get("ayrac", 6))

    def ac(self, t0, sure):
        self.kapat()
        self.okur = KesitOkur(self.dosya, float(self.cfg.get("bas", 0.0)) + t0, sure, 1.0, self.fps)

    def kapat(self):
        if self.okur:
            self.okur.kapat()
            self.okur = None

    def kare(self):
        src = self.okur.kare() if self.okur else None
        if src is None:
            sys.exit(f"sunucu videosu {self.dosya}: t={float(self.cfg.get('bas', 0.0)):.2f} sn'den itibaren kare yok")
        sh, sw = src.shape[:2]
        z = max(float(self.cfg.get("z", 1.2)), 1.0)
        a = self.Wo / self.h
        cw = sw / z
        ch = cw / a
        if ch > sh:
            ch = sh
            cw = ch * a
        cx = min(max(float(self.cfg.get("x", 0.5)) * sw, cw / 2), sw - cw / 2)
        cy = min(max(float(self.cfg.get("y", 0.37)) * sh, ch / 2), sh - ch / 2)
        s_ = self.Wo / cw
        M = np.float32([[s_, 0, -(cx - cw / 2) * s_], [0, s_, -(cy - ch / 2) * s_]])
        return cv2.warpAffine(src, M, (self.Wo, self.h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    def birlestir(self, ust_img):
        img = np.empty((self.Ho, self.Wo, 3), np.uint8)
        img[:self.ust] = ust_img
        img[self.ust:] = self.kare()
        if self.ayrac:
            y0 = self.ust - self.ayrac // 2
            img[y0:y0 + self.ayrac] = np.array(renk("vurgu")[::-1], np.uint8)
        return img


# ---------------------------------------------------------------- flaş
def flas_kazanc(flaslar, t):
    """Beyaz flaş: tepe t'de 1, öncesi sure_once, sonrası sure_sonra boyunca söner."""
    g = 0.0
    for f in flaslar:
        tf = float(f["t"])
        o, s = float(f.get("sure_once", 0.12)), float(f.get("sure_sonra", 0.35))
        if tf - o <= t <= tf:
            g = max(g, egri("i", (t - (tf - o)) / max(o, 1e-3)))
        elif tf < t <= tf + s:
            g = max(g, 1 - egri("o", (t - tf) / max(s, 1e-3)))
    return g * max((float(f.get("guc", 1.0)) for f in flaslar), default=1.0)


def sahipsiz_temizle(cikti, tumu=False):
    """Önceki koşuların öldürülmüş (SIGKILL/çökme) kodlayıcısından kalan `<ad>.yarim-<pid>.<uzantı>` dosyalarını sil
    (pid'i yaşamayanlar; yaşayan bir koşunun dosyasına dokunulmaz)."""
    kok = "*" if tumu else cikti.stem
    for f in cikti.parent.glob(f"{kok}.yarim-*{cikti.suffix}"):
        try:
            ad = f.name.removesuffix(cikti.suffix)
            pid = int(ad.rsplit(".yarim-", 1)[1])
            if pid <= 0:
                continue
            os.kill(pid, 0)
        except ProcessLookupError:
            f.unlink(missing_ok=True)
        except (ValueError, PermissionError, OSError):
            pass


GIRDI_DEGISTI = "çekim tablosu ya da girdiler render sırasında değişti; yeniden çalıştır"


def hazirla(a, beklenen_tablo=None):
    global KOK
    tablo = Path(a.tablo).resolve()
    KOK = tablo.parent
    try:
        T = json.loads(tablo.read_text())
        if beklenen_tablo is not None and T != beklenen_tablo:
            sys.exit(GIRDI_DEGISTI)
        A = T["ayar"]
        Wo, Ho, fps = int(A.get("genislik", 1080)), int(A.get("yukseklik", 1920)), int(A.get("fps", 30))
        sure = float(A["sure"])
        kaynaklar = T["kaynaklar"]
        satirlar = T["cekimler"]
    except (OSError, ValueError, KeyError, TypeError) as e:
        sys.exit(f"tablo okunamadı ({tablo}): {e.__class__.__name__}: {e}")
    cekimler = []
    for i, d in enumerate(satirlar):
        try:
            if d["kaynak"] not in kaynaklar:
                sys.exit(f"çekim {i + 1}: kaynak harfi {d['kaynak']!r} kaynaklar'da tanımlı değil "
                         f"(tanımlı: {', '.join(sorted(kaynaklar)) or 'yok'})")
            cekimler.append(Cekim(d, A, kaynaklar, i + 1))
        except (KeyError, ValueError, TypeError) as e:
            sys.exit(f"çekim {i + 1}: geçersiz alan ({e.__class__.__name__}: {e})")
    if not cekimler:
        sys.exit("tabloda çekim yok")
    # girdi aralığı (tek satır hata): --kare zamanları, --bas/--son
    kare_zamanlari = []
    if a.kare:
        try:
            kare_zamanlari = [float(x) for x in a.kare.split(",")]
        except ValueError:
            sys.exit(f"--kare sayı listesi olmalı (örnek: 0.2,5,12): {a.kare!r}")
        kotu = [t for t in kare_zamanlari if not (0 <= t <= sure)]
        if kotu:
            sys.exit(f"--kare zamanı 0 ile {sure:g} sn arasında olmalı: {', '.join(f'{t:g}' for t in kotu)}")
    else:
        son_ = min(a.son if a.son is not None else sure, sure)
        if a.bas < 0 or a.bas >= son_:
            sys.exit(f"geçersiz aralık: --bas {a.bas:g} --son {son_:g} (0 <= bas < son <= {sure:g} olmalı)")
    for x, y in zip(cekimler, cekimler[1:]):
        if abs(x.son - y.bas) > 1e-6:
            sys.exit(f"çekimler bitişik değil: {x.son} -> {y.bas}")
    if abs(cekimler[-1].son - sure) > 1e-6:
        sys.exit(f"son çekim {cekimler[-1].son} != sure {sure}")
    altyazi = dict(A.get("altyazi") or {})
    vurgu_kelimeleri = altyazi.pop("vurgu", [])
    if (not isinstance(vurgu_kelimeleri, list) or len(vurgu_kelimeleri) > 12
            or not all(isinstance(m, str) for m in vurgu_kelimeleri)):
        sys.exit("altyazi.vurgu en cok 12 dizgeden olusan bir liste olmali")
    altyazi_etkin = bool(altyazi or vurgu_kelimeleri)
    dongu_bas = None
    if "dongu" in A:
        dongu = A["dongu"]
        dongu_sure = dongu.get("sure") if isinstance(dongu, dict) else None
        if type(dongu_sure) not in (int, float) or not 0.2 <= dongu_sure <= 1.0:
            sys.exit("dongu.sure 0.2 ile 1.0 saniye arasinda bir sayi olmali")
        dongu_bas = max(0.0, sure - dongu_sure)
    stil_sha, font_sha = stil_yukle(A, fontu_sabitle=not a.kare)
    oyun_kimligi = oyun.is_oyunu(KOK, A)
    alt, kelime_sha = None, None
    if A.get("kelimeler") and (altyazi_etkin or not a.kare):
        kelime_yolu = yol(A["kelimeler"])
        if altyazi_etkin or kelime_yolu.is_file():
            kelime_verisi = kelime_yolu.read_bytes()
            kelime_sha = hashlib.sha256(kelime_verisi).hexdigest()
            if altyazi_etkin:
                alt = Altyazi({**altyazi, **STIL.get("altyazi", {})}, kelime_verisi, sure, Wo,
                              float(A.get("anlatim_t", 0.0)), vurgu=vurgu_kelimeleri)
    kunye = Kunye({**(A.get("kunye") or {}), **STIL.get("kunye", {})} if A.get("kunye") else None)
    ub = dict(A.get("ust_baslik") or {})
    if not ub.get("metin") and A.get("konu"):
        ub["metin"] = oyun.ust_baslik(A["konu"], oyun_kimligi)
    vurgu = (oyun_kimligi["kisa_ad"].upper()
             if A.get("oyun") or not oyun.varsayilan_mi(oyun_kimligi) else None)
    ust = UstBaslik(ub if (A.get("ust_baslik") is not None or A.get("konu")) else None, Wo, vurgu)
    sayac = Sayac(A.get("sayac"), Wo, A.get("sayac_y"))
    flaslar = A.get("flas", [])

    def cekim_index(t):
        for i, c in enumerate(cekimler):
            if c.bas <= t < c.son:
                return i
        return len(cekimler) - 1

    taslak = a.taslak and not a.kare
    if taslak:
        fps //= 2
        if fps < 1:
            sys.exit("taslak için fps en az 2 olmalı")
    sunucu = Sunucu(A["sunucu"], Wo, Ho, fps) if A.get("kip") == "sunucu" else None
    if sunucu and alt:
        alt.cfg = {**alt.cfg, "orta_y": alt.cfg.get("sunucu_orta_y", sunucu.ust)}  # altyazı iki bölmenin sınırında

    def dongu_kapsar(t):
        return dongu_bas is not None and t > dongu_bas

    def kare_uret(c, t, ilk_kare=None):
        if sunucu:
            img = sunucu.birlestir(c.ciz(t - c.bas, Wo, sunucu.ust))
        else:
            img = c.ciz(t - c.bas, Wo, Ho)
        g = flas_kazanc(flaslar, t)
        if g > 0.002:
            img = cv2.addWeighted(img, 1 - g, np.full_like(img, 255), g, 0)
        img = ust.uygula(img, t)
        img = sayac.uygula(img, t)
        img = kunye.uygula(img, c.kaynak.get("etiket"))
        if alt and c.d.get("altyazi", True):
            img = alt.uygula(img, t, None if sunucu else c.d.get("altyazi_y"))  # çekime özel yükseklik (tam kipte)
        if ilk_kare is not None and dongu_kapsar(t):
            agirlik = 0.85 * smooth((t - dongu_bas) / (sure - dongu_bas))
            img = cv2.addWeighted(img, 1 - agirlik, ilk_kare, agirlik, 0)
        return img

    return SimpleNamespace(T=T, Wo=Wo, Ho=Ho, fps=fps, sure=sure, cekimler=cekimler,
                           kare_zamanlari=kare_zamanlari, sunucu=sunucu, oyun=oyun_kimligi,
                           stil_sha=stil_sha, font_sha=font_sha, kelime_sha=kelime_sha,
                           ust_metin=ub.get("metin"), vurgu=vurgu or STIL.get("ust_baslik", {}).get("vurgu_kelime", "GTA 6"),
                           cekim_index=cekim_index, kare_uret=kare_uret, dongu_kapsar=dongu_kapsar,
                           ilk_kare=None, taslak=taslak, crf=28 if taslak else a.crf)


def render_kaynaklarini_denetle(a, baglam, araliklar):
    cekimler, sunucu, sure = baglam.cekimler, baglam.sunucu, baglam.sure
    if a.kare:
        secili = [cekimler[baglam.cekim_index(t)] for t in baglam.kare_zamanlari]
        sunucu_gerekli = max(baglam.kare_zamanlari)
        dongu_gerekli = any(baglam.dongu_kapsar(t) for t in baglam.kare_zamanlari)
    else:
        b_, s_ = a.bas, min(a.son if a.son is not None else sure, sure)
        indisler = {indis for indis, _, _ in araliklar}
        secili = [c for indis, c in enumerate(cekimler) if indis in indisler or (c.son > b_ and c.bas < s_)]
        sunucu_gerekli = s_
        dongu_gerekli = any(baglam.dongu_kapsar((son - 1) / baglam.fps) for _, _, son in araliklar)
    if dongu_gerekli and cekimler[0] not in secili:
        secili.append(cekimler[0])
    kaynaklari_denetle(baglam.T["kaynaklar"], {c.d["kaynak"] for c in secili},
                       [("sunucu videosu", sunucu.dosya)] if sunucu else ())
    for c in secili:
        ksure = kaynak_bilgi(c.dosya)[2]
        gerek = c.kt + (c.son - c.bas) * c.hiz
        if ksure and gerek > ksure + 0.05:
            print(f"UYARI: çekim {c.no}: kaynak {c.d['kaynak']} kt+süre*hız = {gerek:.2f} sn > kaynak süresi {ksure:.2f} sn "
                  "(sonu donabilir ya da kare gelmeyebilir)", file=sys.stderr)
    if sunucu:
        ssure = kaynak_bilgi(sunucu.dosya)[2]
        gerek = float(sunucu.cfg.get("bas", 0.0)) + sunucu_gerekli
        if ssure and ssure < gerek - 0.2:
            sys.exit(f"sunucu videosu {sunucu.cfg['dosya']} ({ssure:.2f} sn) gereken süreden kısa ({gerek:.2f} sn gerekiyor)")
        if ssure and ssure < gerek - 1e-6:
            print(f"UYARI: sunucu videosu {sunucu.cfg['dosya']} ({ssure:.2f} sn) gereken süreden {gerek - ssure:.2f} sn kısa; "
                  "sonu donabilir", file=sys.stderr)

def dongu_ilk_karesi(baglam):
    ilk, sunucu = baglam.cekimler[0], baglam.sunucu
    try:
        with sigterm_ertele():
            ilk.ac(baglam.fps, 0)
            if sunucu:
                sunucu.ac(0, 0.5)
        return baglam.kare_uret(ilk, 0)
    finally:
        with sigterm_ertele():
            ilk.kapat()
            if sunucu:
                sunucu.kapat()


def png_yaz(baglam):
    out = KOK / "kontrol"
    out.mkdir(exist_ok=True)
    ilk_kare = dongu_ilk_karesi(baglam) if any(map(baglam.dongu_kapsar, baglam.kare_zamanlari)) else None
    for t in baglam.kare_zamanlari:
        img = ilk_kare if t == 0 else None
        if img is None:
            c = baglam.cekimler[baglam.cekim_index(t)]
            c.ac(baglam.fps, t)
            if baglam.sunucu:
                baglam.sunucu.ac(t, 0.5)
            try:
                img = baglam.kare_uret(c, t, ilk_kare)
            finally:
                c.kapat()
                if baglam.sunucu:
                    baglam.sunucu.kapat()
        p = out / f"kare_{t:06.2f}.png"
        cv2.imwrite(str(p), img)
        print(p)


class Parca(NamedTuple):
    indis: int
    bas: int
    son: int
    dosya: Path
    yarim: Path


def kare_araliklari(bas, son, fps, cekim_index):
    """Global ızgaradaki kare sayısını ve çekime göre ardışık aralıkları döndür."""
    kareler = range(round(bas * fps), round(son * fps))
    araliklar = []
    ilk = kareler.start
    indis = None
    for kare in kareler:
        yeni = cekim_index(kare / fps)
        if yeni != indis:
            if indis is not None:
                araliklar.append((indis, ilk, kare))
            indis, ilk = yeni, kare
    if indis is not None:
        araliklar.append((indis, ilk, kareler.stop))
    return len(kareler), araliklar


def dosya_sha256(dosya):
    with Path(dosya).open("rb") as akis:
        return hashlib.file_digest(akis, "sha256").hexdigest()


def dosya_kimligi(dosya, kimlikler):
    gercek = dosya.resolve(strict=True)
    durum = gercek.stat()
    kimlik = {"yol": str(gercek), "boyut": durum.st_size, "mtime_ns": durum.st_mtime_ns}
    anahtar = json.dumps((str(gercek), durum.st_size, durum.st_mtime_ns))
    kayit = kimlikler.get(anahtar)
    # Boyut ve mtime korunmuşsa ctime ve inode eski SHA'nın kullanılmasını önler.
    ek = [durum.st_dev, durum.st_ino, durum.st_ctime_ns]
    if not (isinstance(kayit, dict) and kayit.get("stat") == ek
            and isinstance(kayit.get("sha256"), str) and re.fullmatch(r"[a-f0-9]{64}", kayit["sha256"])):
        sha = dosya_sha256(gercek)
        son = gercek.stat()
        if (son.st_dev, son.st_ino, son.st_ctime_ns, son.st_size, son.st_mtime_ns) != (*ek, durum.st_size, durum.st_mtime_ns):
            sys.exit(GIRDI_DEGISTI)
        kayit = kimlikler[anahtar] = {"stat": ek, "sha256": sha}
    return {**kimlik, "sha256": kayit["sha256"]}


def yarim_yolu(dosya):
    return dosya.with_name(f"{dosya.stem}.yarim-{os.getpid()}{dosya.suffix}")


def parca_ortagi(baglam, kimlikler):
    return {"surum": 1, "kur": dosya_sha256(__file__), "oyun": OYUN_SHA,
            "fps": baglam.fps, "Wo": baglam.Wo, "Ho": baglam.Ho, "crf": baglam.crf, "taslak": baglam.taslak,
            "ayar": baglam.T["ayar"], "stil": baglam.stil_sha, "kelimeler": baglam.kelime_sha, "font": baglam.font_sha,
            "sunucu": dosya_kimligi(baglam.sunucu.dosya, kimlikler) if baglam.sunucu else None,
            "is_oyunu": baglam.oyun, "ust_metin": baglam.ust_metin, "vurgu": baglam.vurgu}


def parca_anahtari(ortak, cekim, bas, son, kimlikler, *, baglam=None):
    kaynak = {"tablo": cekim.kaynak, **dosya_kimligi(cekim.dosya, kimlikler)}
    veri = {**ortak, "cekim": cekim.d, "bas": bas, "son": son, "kaynak": kaynak}
    if baglam is not None and baglam.dongu_kapsar((son - 1) / baglam.fps):
        ilk = baglam.cekimler[0]
        veri["dongu_ilk_cekim"] = {"cekim": ilk.d, "tablo": ilk.kaynak, **dosya_kimligi(ilk.dosya, kimlikler)}
    return hashlib.sha256(json.dumps(veri, sort_keys=True).encode()).hexdigest()[:32]


def parcalari_planla(baglam, araliklar, dizin, kimlikler, ortak):
    for indis, bas, son in araliklar:
        anahtar = parca_anahtari(ortak, baglam.cekimler[indis], bas, son, kimlikler, baglam=baglam)
        dosya = dizin / f"{anahtar}.mp4"
        yield Parca(indis, bas, son, dosya, yarim_yolu(dosya))


def parca_planini_hazirla(baglam, araliklar, dizin):
    kimlik_yolu = dizin / "kimlik.json"
    kilit = os.open(dizin, os.O_RDONLY)
    try:
        fcntl.flock(kilit, fcntl.LOCK_EX)
        try:
            eski = json.loads(kimlik_yolu.read_text())
        except (FileNotFoundError, ValueError):
            eski = None
        kimlikler = dict(eski) if isinstance(eski, dict) else {}
        ortak = parca_ortagi(baglam, kimlikler)
        parcalar = list(parcalari_planla(baglam, araliklar, dizin, kimlikler, ortak))
        if kimlikler != eski:
            with tempfile.NamedTemporaryFile(mode="w", dir=dizin, prefix="kimlik.", suffix=".tmp", delete=False) as akis:
                ara = Path(akis.name)
                try:
                    json.dump(kimlikler, akis)
                    akis.close()
                    os.replace(ara, kimlik_yolu)
                finally:
                    ara.unlink(missing_ok=True)
        return ortak, parcalar, kimlikler
    finally:
        os.close(kilit)


def video_kare_sayisi(dosya):
    sonuc = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries",
                            "stream=nb_read_packets", "-of", "default=nw=1:nk=1", str(dosya)], capture_output=True)
    try:
        return int(sonuc.stdout) if sonuc.returncode == 0 and not sonuc.stderr else None
    except ValueError:
        return None


@contextmanager
def sigterm_ertele():
    """Süreç başlatma ve toplama bitmeden SIGTERM'in sahiplik kaydını kesmesini önle."""
    alinan = None

    def ertele(*args):
        nonlocal alinan
        alinan = args

    onceki = signal.signal(signal.SIGTERM, ertele)
    try:
        yield
    finally:
        signal.signal(signal.SIGTERM, onceki)
        if alinan and callable(onceki):
            onceki(*alinan)


def son_kare_yaz(yol, kare_oku):
    """İşçiler aynı JPEG'i en çok iki saniyede bir atomik olarak değiştirir."""
    aralik_ns = 2 * 10**9
    try:
        kilit = os.open(yol.parent, os.O_RDONLY)
        try:
            fcntl.flock(kilit, fcntl.LOCK_EX)
            try:
                kalan = aralik_ns - (time.time_ns() - yol.lstat().st_mtime_ns)
                if 0 < kalan <= aralik_ns:
                    return kalan / 10**9
            except FileNotFoundError:
                pass
            img = kare_oku()
            if img is not None:
                boyut = (540, round(img.shape[0] * 540 / img.shape[1]))
                kucuk = cv2.resize(img, boyut, interpolation=cv2.INTER_AREA)
                tamam, jpeg = cv2.imencode(".jpg", kucuk)
                if tamam:
                    with tempfile.NamedTemporaryFile(dir=yol.parent, prefix=yol.name + ".", suffix=".tmp", delete=False) as akis:
                        ara = Path(akis.name)
                        try:
                            akis.write(jpeg.tobytes())
                            akis.close()
                            os.replace(ara, yol)
                            canli_satir("SON_KARE")
                        finally:
                            ara.unlink(missing_ok=True)
        finally:
            os.close(kilit)
    except (OSError, cv2.error):
        pass  # Önizleme dosyası render çıktısının bir parçası değildir.
    return 2


def onbellek_son_karesi(parca):
    video = cv2.VideoCapture(str(parca.dosya))
    try:
        video.set(cv2.CAP_PROP_POS_FRAMES, parca.son - parca.bas - 1)
        ok, img = video.read()
        return img if ok else None
    finally:
        video.release()


def parca_yaz(baglam, parca, threads, son_kare=None):
    """Sunucu karelerini parçaya göre değil, ortak kare ızgarasına göre oku."""
    baslangic = time.monotonic()
    cekim = baglam.cekimler[parca.indis]
    sunucu, fps = baglam.sunucu, baglam.fps
    taslak = baglam.taslak
    boyut = (baglam.Wo // 2, baglam.Ho // 2) if taslak else (baglam.Wo, baglam.Ho)
    enc = None
    with tempfile.TemporaryFile() as enc_hata:
        try:
            with sigterm_ertele():
                enc = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
                                        "-s", f"{boyut[0]}x{boyut[1]}", "-r", str(fps), "-i", "-", "-an",
                                        "-c:v", "libx264", "-preset", "veryfast", "-crf", str(baglam.crf),
                                        "-threads", str(threads), "-pix_fmt", "yuv420p", str(parca.yarim)],
                                       stdin=subprocess.PIPE, stderr=enc_hata)
                cekim.ac(fps, max(parca.bas / fps, cekim.bas))
                if sunucu:
                    sunucu.ac(0, parca.son / fps)
            if sunucu:
                for _ in range(parca.bas):
                    sunucu.okur.kare()
            try:
                sonraki_kare = 0
                for kare in range(parca.bas, parca.son):
                    img = baglam.kare_uret(cekim, kare / fps, baglam.ilk_kare)
                    if taslak:
                        img = cv2.resize(img, boyut, interpolation=cv2.INTER_AREA)
                    enc.stdin.write(img.tobytes())
                    if son_kare is not None and time.monotonic() >= sonraki_kare:
                        bekle = son_kare_yaz(son_kare, lambda: img)
                        sonraki_kare = time.monotonic() + bekle
                enc.stdin.close()
                boru_kapandi = False
            except BrokenPipeError:
                boru_kapandi = True
            kod = enc.wait()
            if kod or boru_kapandi:
                enc_hata.seek(0)
                sys.exit(f"çekim {cekim.no} kodlayıcı başarısız (çıkış {kod}): {_son_satirlar(enc_hata.read(), 5)}")
            os.replace(parca.yarim, parca.dosya)
        finally:
            with sigterm_ertele():
                if enc is not None:
                    if enc.poll() is None:
                        enc.kill()
                        enc.wait()
                    try:
                        enc.stdin.close()
                    except BrokenPipeError:
                        pass
                cekim.kapat()
                if sunucu:
                    sunucu.kapat()
                parca.yarim.unlink(missing_ok=True)
    return time.monotonic() - baslangic


_ISCI_BAGLAM = None
_ISCI_HATA = None
_ISCI_IPTAL = False
_ISCI_CALISIYOR = False


def isci_durdur(*_):
    global _ISCI_IPTAL
    if not _ISCI_IPTAL:
        _ISCI_IPTAL = True
        if _ISCI_CALISIYOR:
            sys.exit(143)


def isci_baslat(a, tablo, ortak, anahtarlar, kimlikler, ilk_kare=None):
    global _ISCI_BAGLAM, _ISCI_HATA
    signal.signal(signal.SIGTERM, isci_durdur)
    try:
        baglam = hazirla(a, beklenen_tablo=tablo)
        kendi_ortagi = parca_ortagi(baglam, kimlikler)
        if kendi_ortagi != ortak:
            sys.exit(GIRDI_DEGISTI)
        baglam.ilk_kare = ilk_kare
        _ISCI_BAGLAM = baglam, kendi_ortagi, anahtarlar, kimlikler
    except (SystemExit, Exception) as hata:
        _ISCI_HATA = " ".join(str(hata).split()) or type(hata).__name__


def parca_girdilerini_denetle(baglam, parca, ortak, kimlikler):
    try:
        if baglam.sunucu and dosya_kimligi(baglam.sunucu.dosya, kimlikler) != ortak["sunucu"]:
            sys.exit(GIRDI_DEGISTI)
        anahtar = parca_anahtari(ortak, baglam.cekimler[parca.indis], parca.bas, parca.son, kimlikler, baglam=baglam)
    except (OSError, RuntimeError):
        sys.exit(GIRDI_DEGISTI)
    if anahtar != parca.dosya.stem:
        sys.exit(GIRDI_DEGISTI)


def isci_parca_yaz(parca, threads, son_kare=None):
    global _ISCI_CALISIYOR
    _ISCI_CALISIYOR = True
    try:
        if _ISCI_IPTAL:
            sys.exit(143)
        if _ISCI_HATA is not None:
            sys.exit(_ISCI_HATA)
        baglam, ortak, anahtarlar, kimlikler = _ISCI_BAGLAM
        aralik = (parca.indis, parca.bas, parca.son)
        if anahtarlar.get(aralik) != parca.dosya.stem:
            sys.exit(GIRDI_DEGISTI)
        parca_girdilerini_denetle(baglam, parca, ortak, kimlikler)
        return parca_yaz(baglam, parca, threads, son_kare)
    finally:
        _ISCI_CALISIYOR = False


def havuzu_kapat(havuz, gorevler, iptal):
    """Python 3.11'de shutdown çalışan işi durdurmaz; önce işçilere temizlik fırsatı ver."""
    with sigterm_ertele():
        if iptal:
            surecler = list((havuz._processes or {}).values())
            for gorev in gorevler:
                gorev.cancel()
            for surec in surecler:
                if surec.is_alive():
                    surec.terminate()
            if wait(gorevler, timeout=1).not_done:
                for surec in surecler:
                    if surec.is_alive():
                        surec.kill()
        havuz.shutdown(cancel_futures=True)


def parcalari_uret(a, baglam, parcalar, isci, threads, ilerleme, ortak, kimlikler):
    eksikler = []
    oku = os.environ.get("MOTOR_KUR_ONBELLEK") != "0"
    onbellek_kare_yolu = a.son_kare
    for parca in parcalar:
        if oku and parca.dosya.is_file() and video_kare_sayisi(parca.dosya) == parca.son - parca.bas:
            print(f"  çekim {parca.indis + 1}: önbellekten", file=sys.stderr)
            if onbellek_kare_yolu is not None:
                son_kare_yaz(onbellek_kare_yolu, lambda: onbellek_son_karesi(parca))
                onbellek_kare_yolu = None
            ilerleme(parca)
        else:
            eksikler.append(parca)

    def hazir(parca, sure):
        print(f"  çekim {parca.indis + 1}/{len(baglam.cekimler)} hazır ({sure:.1f} sn)", file=sys.stderr)
        ilerleme(parca)

    dongulu = next((p for p in eksikler if baglam.dongu_kapsar((p.son - 1) / baglam.fps)), None)
    if dongulu is not None:
        # Aynı ilk kare, döngü penceresinde render yapan tüm işçilere verilir.
        parca_girdilerini_denetle(baglam, dongulu, ortak, kimlikler)
        baglam.ilk_kare = dongu_ilk_karesi(baglam)
        parca_girdilerini_denetle(baglam, dongulu, ortak, kimlikler)

    if isci == 1:
        for parca in eksikler:
            parca_girdilerini_denetle(baglam, parca, ortak, kimlikler)
            hazir(parca, parca_yaz(baglam, parca, threads, a.son_kare))
    elif eksikler:
        anahtarlar = {(p.indis, p.bas, p.son): p.dosya.stem for p in eksikler}
        havuz = ProcessPoolExecutor(max_workers=isci, mp_context=multiprocessing.get_context("spawn"),
                                    initializer=isci_baslat, initargs=(a, baglam.T, ortak, anahtarlar, kimlikler, baglam.ilk_kare))
        gorevler = {}
        tamamlandi = False
        try:
            for parca in eksikler:
                with sigterm_ertele():
                    gorevler[havuz.submit(isci_parca_yaz, parca, threads, a.son_kare)] = parca
            for gorev in as_completed(gorevler):
                hazir(gorevler[gorev], gorev.result())
            tamamlandi = True
        except BrokenProcessPool:
            sys.exit("çekim işçi süreci beklenmedik biçimde kapandı")
        finally:
            havuzu_kapat(havuz, gorevler, not tamamlandi)


def birlestir(parcalar, fps, beklenen, wav, liste, ara_cikti):
    """MP4 süre yuvarlamalarının birikmesini önlemek için listeye karelerden süre yaz."""
    print("  birleştiriliyor", file=sys.stderr)
    ilk = parcalar[0].bas
    with liste.open("w", encoding="ascii") as akis:
        for parca in parcalar:
            bas = round((parca.bas - ilk) * 1_000_000 / fps)
            son = round((parca.son - ilk) * 1_000_000 / fps)
            akis.write(f"file {parca.dosya.name}\nduration {(son - bas) / 1_000_000:.6f}\n")
    # Miks kare ızgarasından kısa kalırsa -shortest video karelerini kesebilir.
    en_az_ses_ornegi = math.ceil(beklenen * SR / fps)
    sonuc = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(liste),
                            "-i", str(wav), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                            "-af", f"apad=whole_len={en_az_ses_ornegi}",
                            "-shortest", "-movflags", "+faststart", str(ara_cikti)], capture_output=True)
    if sonuc.returncode:
        sys.exit(f"birleştirme başarısız (çıkış {sonuc.returncode}): {_son_satirlar(sonuc.stderr, 5)}")
    adet = video_kare_sayisi(ara_cikti)
    if adet != beklenen:
        sys.exit(f"birleştirilen video {adet if adet is not None else 'bilinmiyor'} kare, beklenen {beklenen}")


def onbellek_buda(dizin, parcalar, cekim_sayisi):
    kullanilan = {parca.dosya for parca in parcalar}
    esik = time.time_ns() - 600 * 10**9
    adet = 0
    eskiler = []
    for dosya in dizin.glob("*.mp4"):
        if ".yarim-" not in dosya.name:
            try:
                mtime = dosya.stat().st_mtime_ns
            except FileNotFoundError:
                continue
            adet += 1
            if dosya not in kullanilan and mtime <= esik:
                eskiler.append((mtime, dosya))
    for _, dosya in sorted(eskiler)[:max(0, adet - max(3 * cekim_sayisi, 48))]:
        try:
            if dosya.stat().st_mtime_ns <= esik:
                dosya.unlink(missing_ok=True)
        except FileNotFoundError:
            pass


CANLI_YAZMA_KILIDI = threading.Lock()


def canli_satir(metin):
    with CANLI_YAZMA_KILIDI:
        sys.stderr.write(metin + "\n")
        sys.stderr.flush()


def canli_render_araligi(tablo_dizini, ana_dizin):
    """motor.sh kur: ana tablo, sonra kanca/*/cekimler.json sırasıyla."""
    kancalar = sorted(p.parent for p in (ana_dizin / "kanca").glob("*/cekimler.json")
                      if not p.parent.name.startswith(".") and p.is_file())
    if tablo_dizini == ana_dizin:
        return (0, 90 if kancalar else 100)
    if tablo_dizini in kancalar:
        sira = kancalar.index(tablo_dizini)
        return 90 + 10 * sira / len(kancalar), 90 + 10 * (sira + 1) / len(kancalar)
    return None


@contextmanager
def canli_ilerleme(bas):
    durum = SimpleNamespace(tamam=bas, son=None)
    dur = threading.Event()

    def bildir():
        while not dur.wait(30):
            son = durum.son
            if son is None:
                canli_satir("  render hazırlanıyor")
            else:
                canli_satir(f"  {durum.tamam:5.1f}/{son:.1f} sn")

    izleyici = threading.Thread(target=bildir)
    basladi = False
    try:
        with sigterm_ertele():
            izleyici.start()
            basladi = True
        yield durum
    finally:
        with sigterm_ertele():
            dur.set()
            if basladi:
                izleyici.join()


def render(a, baglam, bas, son, araliklar, beklenen, durum):
    cpu = os.cpu_count() or 4
    try:
        isci = int(os.environ.get("MOTOR_KUR_ISCI", max(1, min(4, cpu // 3))))
        if isci < 1:
            raise ValueError
    except ValueError:
        sys.exit("MOTOR_KUR_ISCI en az 1 olan bir tamsayı olmalı")
    if not araliklar:
        sys.exit("seçilen aralıkta render edilecek kare yok")

    ana_cikti = KOK / baglam.T["ayar"].get("cikti", "cikti.mp4")
    cikti = KOK / a.cikti if a.cikti else ana_cikti
    if baglam.taslak:
        if not a.cikti:
            cikti = KOK / "cikti" / f"{ana_cikti.stem}-taslak.mp4"
        if cikti.resolve() == ana_cikti.resolve():
            sys.exit("taslak ana çıktının üzerine yazılamaz")
    ara = KOK / "ara"
    dizin = ara / "cekim"
    cikti.parent.mkdir(parents=True, exist_ok=True)
    dizin.mkdir(parents=True, exist_ok=True)
    if a.son_kare is not None:
        try:
            a.son_kare.parent.mkdir(parents=True, exist_ok=True)
        except OSError:
            a.son_kare = None
    ara_cikti = yarim_yolu(cikti)
    liste_yolu = dizin / "liste.ffconcat"
    liste = yarim_yolu(liste_yolu)
    sahipsiz_temizle(cikti)
    sahipsiz_temizle(liste_yolu)
    sahipsiz_temizle(dizin / "parca.mp4", tumu=True)
    ortak, parcalar, kimlikler = parca_planini_hazirla(baglam, araliklar, dizin)
    wav = ara / f"miks_{bas:g}-{son:g}.wav"

    tamamlanan_kare = 0
    yuzde_bas, yuzde_son = a.ilerleme_araligi

    def ilerleme(parca):
        nonlocal tamamlanan_kare
        durum.tamam = min(son, durum.tamam + (parca.son - parca.bas) / baglam.fps)
        if a.ilerleme:
            tamamlanan_kare += parca.son - parca.bas
            yuzde = yuzde_bas + (yuzde_son - yuzde_bas) * tamamlanan_kare / beklenen
            canli_satir(f"ILERLEME {min(99.9, yuzde):.1f}")

    try:
        print("ses:", miks(baglam.T, baglam.cekimler, bas, son, wav), file=sys.stderr)
        parcalari_uret(a, baglam, parcalar, isci, max(2, cpu // isci), ilerleme, ortak, kimlikler)
        birlestir(parcalar, baglam.fps, beklenen, wav, liste, ara_cikti)
        onbellek_buda(dizin, parcalar, len(baglam.cekimler))
        os.replace(ara_cikti, cikti)
    finally:
        for dosya in (liste, ara_cikti, *(parca.yarim for parca in parcalar)):
            dosya.unlink(missing_ok=True)
        sahipsiz_temizle(dizin / "parca.mp4", tumu=True)
    if a.ilerleme and yuzde_son == 100:
        canli_satir("ILERLEME 100")
    print(cikti)


def yalniz_ses(tablo):
    global KOK
    KOK = tablo.parent
    T = json.loads(tablo.read_text())
    A = T["ayar"]
    cikti = KOK / A["cikti"]
    if not cikti.is_file():
        sys.exit(f"ses yenilenemedi: video yok ({cikti})")
    adet = video_kare_sayisi(cikti)
    if not adet:
        sys.exit(f"ses yenilenemedi: video kareleri okunamadı ({cikti})")

    sure = float(A["sure"])
    fps = int(A.get("fps", 30))
    cekimler = [
        Cekim(d, A, T["kaynaklar"], i)
        for i, d in enumerate(T["cekimler"], 1)
        if d.get("kaynak_ses_db", A.get("kaynak_ses_db")) is not None
    ]
    ara = KOK / "ara"
    ara.mkdir(exist_ok=True)
    ara_cikti = yarim_yolu(cikti)
    sahipsiz_temizle(cikti)
    with tempfile.TemporaryDirectory(dir=ara) as gecici:
        wav = Path(gecici) / "miks.wav"
        try:
            print("ses:", miks(T, cekimler, 0, sure, wav, muzik_zorunlu=True), file=sys.stderr)
            sonuc = subprocess.run([
                "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(cikti), "-i", str(wav),
                "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                "-af", f"apad=whole_len={math.ceil(adet * SR / fps)}",
                "-shortest", "-movflags", "+faststart", str(ara_cikti),
            ], capture_output=True)
            if sonuc.returncode:
                sys.exit(f"ses birleştirilemedi: {_son_satirlar(sonuc.stderr)}")
            if video_kare_sayisi(ara_cikti) != adet:
                sys.exit("ses birleştirilirken video kare sayısı değişti")
            os.replace(ara_cikti, cikti)
        finally:
            ara_cikti.unlink(missing_ok=True)
    print(cikti)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("tablo")
    ap.add_argument("--bas", type=float, default=0.0)
    ap.add_argument("--son", type=float, default=None)
    ap.add_argument("--cikti", default=None)
    ap.add_argument("--kare", default=None)
    ap.add_argument("--crf", type=int, default=17)
    ap.add_argument("--taslak", action="store_true")
    ap.add_argument("--yalniz-ses", action="store_true")
    ap.add_argument("--son-kare", type=Path, help="render sırasında 540 px JPEG önizleme yolu")
    ap.add_argument("--ilerleme", action="store_true", help="ILERLEME <yüzde> satırlarını yaz")
    a = ap.parse_args()
    oyun.eel_verisini_denetle()
    if a.yalniz_ses:
        if a.kare or a.taslak or a.cikti or a.bas != 0 or a.son is not None:
            ap.error("--yalniz-ses tam ana video için kullanılır")
        signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
        try:
            yalniz_ses(Path(a.tablo).resolve())
        except (OSError, ValueError, KeyError, TypeError) as hata:
            sys.exit("ses yenilenemedi: " + " | ".join(str(hata).splitlines()))
        return
    if a.kare:
        baglam = hazirla(a)
        render_kaynaklarini_denetle(a, baglam, ())
        png_yaz(baglam)
        return

    tablo_dizini = Path(a.tablo).resolve().parent
    canli_dizin = os.environ.get("MOTOR_KUR_CANLI_DIZIN")
    a.ilerleme_araligi = (0, 100)
    if canli_dizin:
        ana_dizin = Path(canli_dizin).resolve()
        if tablo_dizini == ana_dizin:
            a.ilerleme = True
            a.son_kare = a.son_kare or Path("ara/cekim/son-kare.jpg")
        if not a.taslak and not a.cikti and a.bas == 0 and a.son is None:
            aralik = canli_render_araligi(tablo_dizini, ana_dizin)
            if aralik is not None:
                a.ilerleme = True
                a.ilerleme_araligi = aralik
    if a.son_kare is not None:
        a.son_kare = tablo_dizini / a.son_kare

    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    try:
        with canli_ilerleme(a.bas) as durum:
            baglam = hazirla(a)
            son = min(a.son if a.son is not None else baglam.sure, baglam.sure)
            durum.son = son
            beklenen, araliklar = kare_araliklari(a.bas, son, baglam.fps, baglam.cekim_index)
            parca_kareleri = sum(bitis - bas for _, bas, bitis in araliklar)
            if parca_kareleri != beklenen:
                sys.exit(f"iç hata: çekim parçaları toplam {parca_kareleri} kare, kare ızgarasında {beklenen} kare")
            render_kaynaklarini_denetle(a, baglam, araliklar)
            render(a, baglam, a.bas, son, araliklar, beklenen, durum)
    except (OSError, ValueError) as hata:
        sys.exit(f"render başarısız: {hata}")


if __name__ == "__main__":
    main()
