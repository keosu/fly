"""Bake the distant skyline and planet into a single background texture."""
import numpy as np, cv2, random, math, sys
sunset = "--sunset" in sys.argv
from PIL import Image, ImageDraw, ImageFilter
random.seed(12)
rng=np.random.default_rng(1)
H,W=1800,4320
y,x=np.mgrid[:1100,:W].astype('f')/H
x-=1.2
def stack(*a): return np.stack(a,-1)
def rgb(a): return a[...,None]
def noise(scale,aspect=1):
    return cv2.resize(rng.normal(size=(int(scale*aspect),scale*2)).astype('f'),(W,len(y)),interpolation=cv2.INTER_CUBIC)
def fractal(n,aspect=1):
    return sum(noise(n*2**i,aspect)*.63**i for i in range(7))
def tint(base,c,t):
    return base+(np.array(c)-base)*rgb(np.clip(t,0,1))
clouds=fractal(6,2.2)
line=y+.18*x+.015*clouds
sky=tint(np.zeros((len(y),W,3),'f'),[7,10,39],1+0*x)
sky=tint(sky,[31,47,127],y*3.8+clouds*.055)
sky+=rgb(np.exp(-((line-.2)/.09)**2)*np.maximum(0,clouds+.8))*[9,9,27]
sky+=rgb(np.exp(-((x+.17)/.34)**2-((y-.28)/.18)**2))*[0,53,83]
sky+=rgb(np.exp(-((x-.31)/.51)**2-((y-.32)/.17)**2))*[102,20,82]
sky+=rgb(np.exp(-((y-.374-.006*clouds)/.06)**2))*[34,66,91]
sky+=rgb(np.exp(-((x-.197)/.24)**2-((y-.356)/.078)**2))*[144,50,0]
stars=rng.random(x.shape)
s=np.maximum(0,stars-.998)*91000
sky+=rgb(s+cv2.GaussianBlur(s,(13,13),2)*5)*[.77,.88,1]
# Planet, atmospheric scattering and orbital dust
u,v=x-.287,y-.189
r=np.hypot(u,v)/.154
z=np.sqrt(np.clip(1-r*r,0,1))
light=np.clip((-u*.85+v*.53)/.154-z*.72,0,1)
terrain=fractal(20,3)
planet=tint(sky*.17,[40,38,103],.6+v*2+terrain*.05)
planet+=rgb(light**1.3*(1+terrain*.11))*[192,119,138]
edge=np.exp(-abs(r-1)*24)
planet+=rgb(edge*(.08+light))*[88,85,159]
sky=tint(sky,planet,(1-r)*600)
sky+=rgb(np.exp(-abs(r-1)*170)*(.12+light))*[175,205,248]
sky+=rgb(np.exp(-abs(r-1)*11)*(.12+light))*[20,23,40]
a,b=.94*u-.34*v,.34*u+.94*v
d=np.hypot(a,b*6.1)
rings=np.clip(1-abs(d-.25)/.072,0,1)*(.5+.12*np.sin(d*450)+.08*np.sin(d*1567)+.05*clouds)
rings+=.36*np.exp(-((d-.318)/.002)**2)+.74*np.exp(-((d-.192)/.001)**2)
sky+=rgb(rings*((r>1)|(b>0)))*[124,105,177]
sky+=rgb(np.exp(-((y-.36)/.062)**2))*[40,17,26]
sky=tint(sky,[62,116,195],(y-.398)*8)
if sunset:
    sky=tint(np.zeros_like(sky),[26,12,65],x*0+1)
    gradient=y+clouds*.009
    sky=tint(sky,[136,37,125],gradient*4.8)
    sky=tint(sky,[255,87,70],(gradient-.15)*6.2)
    sky=tint(sky,[255,176,87],(gradient-.28)*8)
    haze=np.exp(-((x-.11)/.39)**2-((y-.29)/.24)**2)
    sky+=rgb(haze)*[74,39,8]
    sun=np.hypot(x-.112,y-.286)
    sky+=rgb(np.exp(-sun*8))*[39,63,19]
    sky=tint(sky,[255,255,209],(.093-sun)*900)
    sky+=rgb(terrain*np.clip((y-.081)*3,0,1))*[4,6,7]
    sky=tint(sky,[89,45,116],(y-.363)*12)
im=Image.fromarray(np.clip(sky,0,255).astype('uint8'))
draw=ImageDraw.Draw(im,'RGBA')
for _ in range(170):
    i,j=random.randrange(W),random.randrange(540)
    if sunset or r[j,i]<1:continue
    for k in range(8,0,-1):
        draw.ellipse((i-k,j-k,i+k,j+k),(168,196,255,int(190/k**1.7)))
# Layers of distant towers
for layer in range(4):
    for i in range(0,W,12+layer*8):
        xx=i/H-1.2
        height=H*min(.3,.027+random.random()**2*(.03+abs(xx)*.35))*(.8+.18*layer)
        w=random.randint(10,30+layer*14)
        bottom=int(H*(.424+.022*layer))
        j=int(bottom-height)
        col=(.23+.19*layer)
        base=tuple(int(k*(1-col)+a*col) for k,a in zip(im.getpixel((i,j)),(12,18,66)))
        draw.rectangle((i,j,i+w,bottom),base)
        draw.rectangle((i,j,i+w*.32,bottom),(8,21,62,35))
        draw.rectangle((i+5,j-random.randint(1,22),i+w*.8,j),base)
        if random.random()<.36:
            draw.line((i+8,j-44,i+8,j),base,2)
            draw.ellipse((i+6,j-46,i+10,j-42),(255,121,177))
        color=random.choice([(135,220,255),(255,180,230),(79,189,255)])
        if random.random()<.5:draw.line((i+w-2,j,i+w-2,j+height*.65),color+(180,),2)
        for row in range(j+6,bottom,7):
            if random.random()>.5:draw.line((i+1,row,i+random.randrange(5,w),row),color+(random.randrange(45,145),),2)
im=im.filter(ImageFilter.GaussianBlur(.8))
out=Image.new('RGB',(W,H),(19,39,86))
out.paste(im)
out.resize((3456,1440),Image.Resampling.LANCZOS).save('public/assets/skies/sunset.webp' if sunset else 'public/assets/skies/sky.webp',quality=93)
