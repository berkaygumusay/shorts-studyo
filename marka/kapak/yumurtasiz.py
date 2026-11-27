# Kapak adaylarından yanyumurtayı kaldır, başlığı güvenli alana ortala, 2560x1440 temiz palete çevir
import sys; sys.path.insert(0,".")
import numpy as np
from PIL import Image, ImageDraw
from bilesen import bilesenler
PAL=np.array([[0,0,0],[255,255,255],[255,212,0]])
def isle(n):
    src=Image.open(f"tur1/{n}.png").convert("RGB"); a=np.array(src).astype(int)
    m=(a.max(2)>128); H,W=m.shape
    _,cs=bilesenler(m)
    reg=[c for c in cs if c[1]>W*0.15 and c[3]<W*0.85 and c[2]>H*0.25 and c[4]<H*0.75]
    E=max(reg,key=lambda c:c[5])
    t=[c for c in cs if c[1]>E[3] and c[5]>300 and c[2]>E[2]-20 and c[4]<E[4]+40]
    t=sorted(t,key=lambda c:c[1])
    harf=[c for c in t if c[4]-c[2]>40][:12]
    hx1,hx2=min(c[1] for c in harf),max(c[3] for c in harf)
    alt=[c for c in t if c[4]-c[2]<15 and c[1]>=hx1 and c[3]<=hx2]   # sarı alt çizgi
    grup=harf+alt
    T=(min(c[1] for c in grup),min(c[2] for c in grup),max(c[3] for c in grup),max(c[4] for c in grup))
    K=2; BW,BH=2560*K,1440*K; sx,sy=BW/W,BH/H
    big=src.resize((BW,BH),Image.LANCZOS)
    b=np.array(big).astype(int)
    d=((b[:,:,None,:]-PAL[None,None])**2).sum(3); q=PAL[d.argmin(2)].astype(np.uint8)
    img=Image.fromarray(q)
    S=lambda r,p=6:(int(r[0]*sx)-p,int(r[1]*sy)-p,int(r[2]*sx)+p,int(r[3]*sy)+p)
    baslik=img.crop(S(T))
    dr=ImageDraw.Draw(img)
    dr.rectangle(S(E[1:5],10),fill=(0,0,0)); dr.rectangle(S(T),fill=(0,0,0))
    # başlık: güvenli alan 1546x423 içinde, genişlik ~%80
    hedefW=int(1546*0.80*K); k=hedefW/baslik.width
    baslik=baslik.resize((hedefW,int(baslik.height*k)),Image.LANCZOS)
    x0=(BW-baslik.width)//2; y0=(BH-baslik.height)//2
    if n.startswith("K3"):
        # yatay ince çizgiyi yeni başlığa göre simetrik yeniden çiz
        cizgi=[c for c in cs if c[3]-c[1]>200 and c[4]-c[2]<8]
        y=int(np.mean([(c[2]+c[4])/2 for c in cizgi])*sy); t2=max(2,int(np.mean([c[4]-c[2]+1 for c in cizgi])*sy))
        for c in cizgi: dr.rectangle(S(c[1:5],4),fill=(0,0,0))
        bos=int(70*K)
        dr.rectangle((0,y-t2//2,x0-bos,y+t2//2),fill=(255,255,255))
        dr.rectangle((x0+baslik.width+bos,y-t2//2,BW,y+t2//2),fill=(255,255,255))
    img.paste(baslik,(x0,y0))
    q2=np.array(img).astype(int); d=((q2[:,:,None,:]-PAL[None,None])**2).sum(3)
    img=Image.fromarray(PAL[d.argmin(2)].astype(np.uint8))
    img.resize((2560,1440),Image.LANCZOS).save(f"tur2/{n}_yumurtasiz.png")
    print(n,"ok",baslik.size)
for n in sys.argv[1:]: isle(n)
