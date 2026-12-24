"""Download elevation tiles and bake shaded terrain into compact height/color maps."""
from pathlib import Path
from math import *
import requests, numpy as np, cv2, concurrent.futures as cf
from PIL import Image
import io
Path('tools/cache').mkdir(exist_ok=True)
def terrain(key,lat,lon,z):
 n=2**z
 x0=round((lon+180)/360*n)-2
 y0=round((1-asinh(tan(radians(lat)))/pi)/2*n)-2
 out=Path('tools/cache/'+key+'.npy')
 if not out.exists():
  def fetch(i):
   r=requests.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x0+i%4}/{y0+i//4}.png',timeout=15)
   r.raise_for_status()
   rgb=np.asarray(Image.open(io.BytesIO(r.content)),dtype='f')
   return (rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256)-32768
  with cf.ThreadPoolExecutor(6) as p: tiles=list(p.map(fetch,range(16)))
  np.save(out,np.vstack([np.hstack(tiles[i:i+4]) for i in range(0,16,4)]))
 h=np.load(out)
 size=40075000*cos(radians(lat))*4/n
 print(key,x0,y0,round(size),h.min(),h.max())
 base=np.maximum(0,h)
 # Bake sunlight, valley shadows, strata, snow cover and shallow lagoons.
 rng=np.random.default_rng(323)
 def noise(n):
  return cv2.resize(rng.normal(size=(n,n)).astype('f'),h.shape,interpolation=cv2.INTER_CUBIC)
 detail=noise(1024)*.32+noise(512)*.38+noise(128)*.4+noise(32)*.55
 source=h.copy()
 elevation=1024*(base if key=='isle' else h)/size
 elevation*=2.65 if key=='isle' else 2.0 if key=='canyon' else 1.68
 elevation-=elevation.min()
 elevation=cv2.GaussianBlur(elevation,(3,3),.46)
 def mix(a,b,t):
  t=np.clip(t,0,1)[:,:,None]
  return a*(1-t)+b*t
 gy,gx=np.gradient(elevation)
 slope=np.hypot(gx,gy)
 if key=='canyon':
  col=mix(np.array([126,47,34]),np.array([246,169,106]),.52+.15*detail+.23*np.sin(h*.039)+.13*np.sin(h*.092))
  col=mix(col,np.array([74,116,80]),(h-1750)/570-.65*slope+.13*detail)
  col=mix(col,np.array([38,131,144]),(762-h)/14)
 elif key=='alps':
  col=mix(np.array([47,82,75]),np.array([83,84,99]),(h-1200)/1000+.2*detail+.4*slope)
  col=mix(col,np.array([235,247,255]),(h-1690)/600-1.28*slope+.23*detail)
 else:
  col=mix(np.array([10,85,48]),np.array([119,181,66]),detail*.43+.3)
  col=mix(col,np.array([82,84,69]),slope-.88)
  col=mix(col,np.array([255,229,165]),(11-h)/8)
  water=mix(np.array([8,60,129]),np.array([21,227,218]),1+source/56+.064*detail)
  col=mix(col,water,(3-source)/3)
 shadow=np.zeros_like(h)
 for j in range(1,100,2):
  shadow=np.maximum(shadow,(np.roll(elevation,(j,-j),axis=(0,1))-elevation-j*.58)/5)
 light=(.52+gx*.64-gy*.54)/np.sqrt(1+slope*slope)
 col=col*(.62+.67*light+.06*detail)[:,:,None]
 col=mix(col,col*[.52,.63,.81]+[14,13,24],shadow)
 Image.fromarray(np.clip(col,0,255).astype('uint8')).save('tools/sources/'+key+'.webp',quality=95)
 (cv2.resize(elevation,(512,512),interpolation=cv2.INTER_AREA).round(3)*256).astype('<u2').tofile('public/assets/terrain/'+key+'.bin')
 pic=cv2.applyColorMap(np.uint8(base/base.max()*255),cv2.COLORMAP_TURBO)
 pic=cv2.resize(pic,(512,512))
 for i in range(0,512,50):
  cv2.line(pic,(i,0),(i,511),(100,100,100),1)
  cv2.line(pic,(0,i),(511,i),(100,100,100),1)
  cv2.putText(pic,str(i),(i,22),0,.4,(255,255,255))
  cv2.putText(pic,str(i),(4,i),0,.4,(255,255,255))
 cv2.imwrite('tools/cache/'+key+'-relief.png',pic)
terrain('canyon',36.11,-112.08,12)
terrain('alps',45.924,6.94,11)
terrain('isle',-16.50,-151.74,13)
