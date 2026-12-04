import numpy as np, sys
from PIL import Image
from collections import deque
def bilesenler(mask):
    h,w=mask.shape; lab=np.zeros((h,w),np.int32); out=[]; n=0
    ys,xs=np.nonzero(mask)
    for y0,x0 in zip(ys,xs):
        if lab[y0,x0]: continue
        n+=1; q=deque([(y0,x0)]); lab[y0,x0]=n; y1=y2=y0; x1=x2=x0; c=0
        while q:
            y,x=q.popleft(); c+=1
            y1=min(y1,y);y2=max(y2,y);x1=min(x1,x);x2=max(x2,x)
            for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                yy,xx=y+dy,x+dx
                if 0<=yy<h and 0<=xx<w and mask[yy,xx] and not lab[yy,xx]:
                    lab[yy,xx]=n; q.append((yy,xx))
        out.append((n,x1,y1,x2,y2,c))
    return lab,out
