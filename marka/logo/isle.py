# R1 (tam logo) ve R2 (yalnız yumurta) -> temiz iki tonlu 2048 px PNG + şeffaf sürümler
import numpy as np
from PIL import Image, ImageDraw
N=2048; SS=2  # 4096'da çiz, 2048'e indir (kenar yumuşatma)
def ikiton(path, scale):
    im=Image.open(path).convert("L")
    im=im.resize((int(im.width*scale),int(im.height*scale)),Image.LANCZOS)
    return (np.array(im)>=128)            # True = beyaz
def bbox(m):
    ys,xs=np.where(m); return ys.min(),ys.max(),xs.min(),xs.max()
def bolgeler(m):
    rows=m.any(1); ys=np.where(rows)[0]
    # en büyük boş satır aralığı = yumurta ile LAB arası
    gaps=[(ys[i+1]-ys[i],ys[i]) for i in range(len(ys)-1)]
    g,y=max(gaps); return y+1, ys[ys>y][0]
def kirp(m,y0,y1):
    s=m[y0:y1]; a,b,c,d=bbox(s); return s[a:b+1,c:d+1]
def yerlestir(parcalar, gap, kenar, W):
    H=sum(p.shape[0] for p in parcalar)+gap*(len(parcalar)-1)
    Wm=max(p.shape[1] for p in parcalar)
    ic=W-2*kenar; k=min(ic/H, ic/Wm)
    out=Image.new("L",(W,W),0)
    hs=[int(p.shape[0]*k) for p in parcalar]; tot=sum(hs)+int(gap*k)*(len(parcalar)-1)
    y=(W-tot)//2
    for p,h in zip(parcalar,hs):
        w=int(p.shape[1]*k)
        pi=Image.fromarray((p*255).astype(np.uint8)).resize((w,h),Image.LANCZOS)
        out.paste(pi,((W-w)//2,y)); y+=h+int(gap*k)
    return out.point(lambda v:255 if v>=128 else 0)
def seffaf(L, ters=False):
    # dış zemin = köşeden taşan siyah; yumurta gövdesi ve harf içleri opak kalır
    m=L.copy(); ImageDraw.floodfill(m,(0,0),128)
    a=np.array(m); alpha=np.where(a==128,0,255).astype(np.uint8)
    beyaz=(np.array(L)==255)
    rgb=np.where(beyaz,0 if ters else 255, 255 if ters else 0).astype(np.uint8)
    return np.dstack([rgb,rgb,rgb,alpha])
def kaydet(L,ad):
    W=L.width//SS
    L.resize((W,W),Image.LANCZOS).save(f"son/{ad}.png")
    for ters,ek in ((False,"_seffaf_koyu_zemin_icin"),(True,"_seffaf_acik_zemin_icin")):
        arr=seffaf(L,ters)
        Image.fromarray(arr,"RGBA").resize((W,W),Image.LANCZOS).save(f"son/{ad}{ek}.png")
m=ikiton("tur2/R1.png",3.3)
y0,y1=bolgeler(m)
yum=kirp(m,0,y0); lab=kirp(m,y1,m.shape[0])
L=yerlestir([yum,lab],gap=int(yum.shape[0]*0.11),kenar=int(N*SS*0.15),W=N*SS)
kaydet(L,"easter_egg_lab_logo_2048")
m2=ikiton("tur2/R2.png",3.3); a,b,c,d=bbox(m2)
L2=yerlestir([m2[a:b+1,c:d+1]],0,int(N*SS*0.15),N*SS)
kaydet(L2,"easter_egg_lab_sembol_2048")
for n in ("easter_egg_lab_logo_2048","easter_egg_lab_sembol_2048"):
    Image.open(f"son/{n}.png").resize((800,800),Image.LANCZOS).save(f"son/{n.replace('2048','800_avatar')}.png")
print("ok")
