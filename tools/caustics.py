"""Project refracted light through a periodic random wave surface."""
from PIL import Image
import numpy as np
import cv2
rng=np.random.default_rng(202)
n=3072
size=512
waves=np.zeros((n,n),np.float32)
for f,amp in [(9,1),(16,.75),(28,.2),(57,.012)]:
    v=rng.standard_normal((f,f),dtype=np.float32)
    tile=np.pad(v,2,mode='wrap')
    x=((np.arange(n)+.5)*f/n+1.5).astype('f')
    waves+=cv2.remap(tile,*np.meshgrid(x,x),cv2.INTER_CUBIC)*amp
y,x=np.gradient(waves)
x=((np.arange(n)[None,:]+x*5100)*size/n).round().astype('i')%size
y=((np.arange(n)[:,None]+y*5100)*size/n).round().astype('i')%size
field=np.bincount((x+y*size).ravel(),minlength=size**2).reshape((size,size)).astype('f')
field=cv2.GaussianBlur(np.pad(field,3,mode='wrap'),(5,5),.74)[3:-3,3:-3]
Image.fromarray(np.clip(field*1.5-18,0,255).astype('uint8')).save('public/assets/textures/caustic.webp',quality=91)
