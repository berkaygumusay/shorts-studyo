"""K3 kapak düzeltmesi (kullanıcı isteği 2026-11-30): fitil S'nin alt ucuna kesintisiz bağlanır, kıvılcım çizginin sol başına taşınır.
Kaynak: ../tur1/before_it_drops_kapak_K3_2560x1440.png (değişmez). Yazı ve renklere dokunulmaz; yalnız çizginin sağ ucu ve kıvılcım yeniden çizilir.
Kullanım: python fitil_duzelt.py   (lemo-opuscar .venv: numpy, PIL)"""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
H = Path(__file__).resolve().parent
src = Image.open(H.parent / 'tur1/before_it_drops_kapak_K3_2560x1440.png').convert('RGB')
a = np.array(src).astype(float)
BG = np.array([45, 1, 48.]); KREM = np.array([254, 246, 212.]); TURUNCU = np.array([254, 80, 1.])
# kıvılcım pikselleri (zemine uzaklıktan alfa; yalnız turuncu)
sx0, sy0, sx1, sy1 = 1945, 758, 2050, 862
sp = a[sy0:sy1, sx0:sx1].copy()
al = np.clip(np.linalg.norm(sp - BG, axis=2) / np.linalg.norm(TURUNCU - BG), 0, 1)
al = np.where((sp[:, :, 0] > sp[:, :, 1] + 60) | (al < 0.05), al, 0)
def sil(x0, y0, x1, y1): a[y0:y1, x0:x1] = BG
sil(1885, 804, 2060, 870)      # çizginin sağ ucu + kıvrım
b = a[755:870, 1940:2060]       # eski kıvılcımın tamamı (yalnız turuncu/kırmızımsı pikseller; S'nin kremi kalır)
b[(b[:, :, 0] - b[:, :, 2] > 25) & ~((b[:, :, 1] > 150) & (b[:, :, 2] > 120))] = BG
c = a[762:870, 1958:2060]        # kıvılcımın koyu kenar izi: S'nin altında krem olmayan her şey zemine
c[~((c[:, :, 1] > 150) & (c[:, :, 2] > 120))] = BG
sil(1890, 757, 1960, 804)      # kıvrımın dikey kısmı
sil(1895, 739, 1947, 757)      # kıvrımın boşlukta biten ucu (S'nin alt ucu y ≤ 737)
# yeni uç: düz devam, sonra S'nin alt ucuna kıvrılır (4x örnekleme)
R = 4; x0, y0, x1, y1 = 1820, 700, 2000, 850
m = Image.new('L', ((x1 - x0) * R, (y1 - y0) * R), 0); d = ImageDraw.Draw(m)
P = lambda x, y: ((x - x0) * R, (y - y0) * R)
pts = [P(1846, 820.5), P(1880, 820.5)]
for i in range(1, 41):
    t = i / 40
    pts.append(P((1 - t) ** 2 * 1880 + 2 * (1 - t) * t * 1952 + t * t * 1951,
                 (1 - t) ** 2 * 820.5 + 2 * (1 - t) * t * 821 + t * t * 738))
w = 18 * R
dense = []                     # damga: sık noktalara daire (birleşim yerinde çentik olmaz)
for (ax, ay), (bx, by) in zip(pts, pts[1:]):
    n = max(1, int(((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5 / 2))
    dense += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(n)]
for cx, cy in dense + [pts[-1]]:
    d.ellipse((cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2), fill=255)
m = np.array(m.resize((x1 - x0, y1 - y0), Image.LANCZOS)).astype(float) / 255
a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m[..., None]) + KREM * m[..., None]
# kıvılcım: çizginin sol başında (x 568, y 820.5; çizgi x 523’te başlar, kıvılcım 1546×423 güvenli alanın içinde kalsın diye içeride)
sil(500, 805, 566, 837)        # çizgi kıvılcımdan başlasın (yanmış uç görünmesin)
h, w2 = al.shape; px0, py0 = int(568 - w2 / 2), int(820.5 - h / 2)
a[py0:py0 + h, px0:px0 + w2] = a[py0:py0 + h, px0:px0 + w2] * (1 - al[..., None]) + sp * al[..., None]
out = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
out.save(H / 'before_it_drops_kapak_2560x1440.png')
out.crop((1280 - 773, 720 - 211, 1280 + 773, 720 + 212)).save(H / 'before_it_drops_kapak_guvenli_alan_1546x423_onizleme.png')
