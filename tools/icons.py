from PIL import Image,ImageDraw,ImageFilter
import math
for n in [180,192,512,0]:
    w=1024
    base=Image.new('RGB',(w,w),'#050a21')
    glow=Image.new('RGB',base.size)
    c=ImageDraw.Draw(glow)
    c.ellipse((90,90,934,934),outline='#0a789d',width=65)
    c.ellipse((325,330,685,700),fill='#234392')
    base=Image.blend(base,glow.filter(ImageFilter.GaussianBlur(80)),.72)
    c=ImageDraw.Draw(base)
    for a in range(0,360,30):
        c.arc((76,76,948,948),a,a+24,'#1ecde3',9)
    for a in [30,210]:
        c.arc((50,50,974,974),a,a+60,'#93faff',4)
    scale=12 if n else 10
    for fill,polygon in [
        ('#34f7ff',[(1,4),(23,4),(33,20),(43,4),(59,4),(33,44),(16,17),(10,17)]),
        ('white',[(25,4),(37,4),(31,13)]),
        ('white',[(1,20),(13,20),(27,42),(15,42)])]:
        c.polygon([(512+(x-30)*scale,512+(y-23)*scale) for x,y in polygon],fill=fill)
    size=n or 512
    base.resize((size,size),Image.Resampling.LANCZOS).save(f'public/icons/icon-{n}.png' if n else 'public/icons/maskable.png')
