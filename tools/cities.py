"""Local asset build. Install requests, osmium, Pillow and numpy. See public/credits.html."""
import json, math, re, requests
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

cache=Path('tools/cache')
cache.mkdir(exist_ok=True)
agent={'User-Agent':'NeonRushCityGame/1.0 github.com/keosu/fly'}
origins={
 'shanghai':('sh',121.5000,31.2375,'31.222,121.485,31.252,121.523'),
 'shenzhen':('sz',114.0555,22.5370,'22.518,114.034,22.554,114.073'),
 'beijing':('bj',116.4610,39.9113,'39.895,116.449,39.929,116.483')
}
def fetch(url,p,params=None):
    if not p.exists():
        r=requests.get(url,params=params,headers=agent,timeout=160)
        r.raise_for_status()
        p.write_bytes(r.content)
    return p

def guangdong():
    import osmium
    p=fetch('https://download.geofabrik.de/asia/china/guangdong/guangdong-261218.osm.pbf',cache/'guangdong.osm.pbf')
    found=[]
    class Local(osmium.SimpleHandler):
        def way(self,w):
            if 'building' not in w.tags or not w.is_closed():return
            if not w.nodes[0].location.valid():return
            a=w.nodes[0]
            if 114.034<a.lon<114.073 and 22.518<a.lat<22.554:
                found.append({'tags':dict(w.tags),'id':w.id,'geometry':[{'lon':n.lon,'lat':n.lat} for n in w.nodes]})
    Local().apply_file(str(p),locations=True,idx='flex_mem')
    return found

def footprints(city):
    key,lon,lat,bounds=origins[city]
    if key=='sz':
        data=guangdong()
    else:
        q=f'[out:json][timeout:{40 if key=="sh" else 60}];(way[building]({bounds});way[highway]({bounds}););out geom;'
        data=json.loads(fetch('https://overpass-api.de/api/interpreter',cache/(key+'-data.json'),{'data':q}).read_bytes())['elements']
    towers=[]
    for el in data:
        tags=el.get('tags',{})
        if 'building' not in tags:continue
        geo=el['geometry']
        if len(geo)<4 or geo[0]!=geo[-1]:continue
        pts=[(round((g['lon']-lon)*111320*math.cos(math.radians(lat))),round((lat-g['lat'])*111320)) for g in geo[:-1]]
        def number(key):
            n=re.search(r'[0-9.]+',tags.get(key,''))
            return float(n.group()) if n else 0
        height=round(number('height') or number('building:levels')*3.5)
        if not height or height<15:continue
        x,z=zip(*pts)
        w,d=max(x)-min(x),max(z)-min(z)
        area=abs(sum(a*b-c*e for (a,e),(c,b) in zip(pts,pts[1:]+pts[:1])))/2
        if min(w,d)<13 or max(w,d)>165 or area<390:continue
        towers.append([el['id'],height,pts])
    towers.sort(key=lambda t:-t[1])
    print(city,len(towers),[(t[0],t[1]) for t in towers[:8]],flush=True)
    Path('public/assets/cities/'+city+'.json').write_text(json.dumps(towers[:140],separators=(',',':'))+'\n')
def panoramas():
    for key,city,path in [
      ('sh0','shanghai','3/32/Pudong_Shanghai_November_2017_HDR_panorama.jpg'),
      ('sz2','shenzhen','1/13/Light_Show_of_Shenzhen_in_May_2019_%282%29.jpg'),
      ('bj0','beijing','2/2d/Skyline_of_Beijing_CBD_with_B-5906_approaching_%2820211016171955%29_%281%29.jpg')]:
        photo=Image.open(fetch('https://upload.wikimedia.org/wikipedia/commons/'+path,cache/(key+'.jpg'))).convert('RGB')
        photo.thumbnail((3072,2048),Image.Resampling.LANCZOS)
        if key=='sz2':
            photo=photo.crop((0,0,photo.width,int(photo.height*.674)))
        rgb=np.asarray(photo,dtype=np.float32)
        if key=='bj0':
            # Warm sunset glazing and cool shadows.
            rgb=rgb*[1.04,.91,.98]+[14,0,3]
        elif key=='sh0':
            rgb=rgb*[1.02,1.15,1.29]+[2,2,9]
        else:
            rgb=rgb*[1.16,1.06,1.25]+[4,1,4]
        out=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
        out.filter(ImageFilter.UnsharpMask(radius=1.6,percent=63,threshold=4)).save('public/assets/cities/'+city+'.webp',quality=94)
if __name__=='__main__':
    panoramas()
    for city in origins:footprints(city)
