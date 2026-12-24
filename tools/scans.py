"""Repackage CC0 Poly Haven scans and BSD WebGL Aquarium art into self-contained GLBs.
Run from repo root with Python, requests, OpenCV, Pillow, OpenEXR and numpy."""
import json,io,struct,requests,cv2
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import numpy as np

cache=Path('tools/cache')
cache.mkdir(exist_ok=True)
def fetch(url):
    name=url.split('/')[-1]
    path=cache/name
    if not path.exists():
        r=requests.get(url,timeout=50)
        r.raise_for_status()
        path.write_bytes(r.content)
    return path.read_bytes()
def webp(data,limit=1024,q=86):
    im=Image.open(io.BytesIO(data))
    im.thumbnail((limit,limit),Image.Resampling.LANCZOS)
    output=io.BytesIO()
    im.save(output,format='WEBP',quality=q)
    return output.getvalue()
def align(data,pad=b'\x00'):
    return data+pad*(-len(data)%4)
class Model:
    def __init__(self):
        self.blob=b''
        self.g={'asset':{'version':'2.0'},'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'materials':[],'textures':[],'images':[],'extensionsUsed':['EXT_texture_webp'],'extensionsRequired':['EXT_texture_webp']}
        self.images={}
    def view(self,data):
        vs=self.g['bufferViews']
        vs.append({'buffer':0,'byteOffset':len(self.blob),'byteLength':len(data)})
        self.blob+=align(data)
        return len(vs)-1
    def texture(self,key,data,limit):
        if key not in self.images:
            self.images[key]=len(self.images)
            self.g['images'].append({'mimeType':'image/webp','bufferView':self.view(webp(data,limit))})
            self.g['textures'].append({'extensions':{'EXT_texture_webp':{'source':self.images[key]}}})
        return {'index':self.images[key]}
    def material(self,name,color,normal=None,limit=768):
        mat={'name':name,'pbrMetallicRoughness':{'baseColorTexture':self.texture(color,fetch(color),limit),'metallicFactor':0,'roughnessFactor':.83},'doubleSided':True}
        if normal:mat['normalTexture']=self.texture(normal,fetch(normal),min(limit,512))
        if 'Seaweed' in name:mat['alphaMode']='MASK'
        self.g['materials'].append(mat)
        return len(self.g['materials'])-1
    def accessor(self,values):
        dtype='H' if len(values.shape)==1 else 'f'
        a={'type':'SCALAR' if dtype=='H' else 'VEC'+str(values.shape[1]),'count':len(values),'componentType':5123 if dtype=='H' else 5126,'bufferView':self.view(values.astype(dtype).tobytes())}
        if dtype!='H':
            a['min']=values.min(axis=0).tolist()
            a['max']=values.max(axis=0).tolist()
        self.g['accessors'].append(a)
        return len(self.g['accessors'])-1
    def mesh(self,name,material,pos,norm,uv,idx):
        assert max(idx)<65536
        p={'material':material,'indices':self.accessor(idx),'attributes':{k:self.accessor(v) for k,v in zip(['POSITION','NORMAL','TEXCOORD_0'],[pos,norm,uv])}}
        self.g['nodes'].append({'mesh':len(self.g['meshes']),'name':name})
        self.g['meshes'].append({'primitives':[p],'name':name})
        print(name,len(idx)//3,np.round(np.ptp(pos,axis=0),2),flush=True)
    def save(self,path):
        self.g.update(scene=0,scenes=[{'nodes':list(range(len(self.g['nodes'])))}],buffers=[{'byteLength':len(self.blob)}])
        data=align(json.dumps(self.g,separators=(',',':')).encode(),b' ')
        Path('public/assets/models/'+path+'.glb').write_bytes(b'glTF'+struct.pack('<III',2,28+len(data)+len(self.blob),len(data))+b'JSON'+data+struct.pack('<I',len(self.blob))+b'BIN\0'+self.blob)
def haven(key):
    info=json.loads(fetch('https://api.polyhaven.com/files/'+key))
    if 'hdri' in info:
        hdr=fetch(info['hdri']['4k']['hdr']['url'])
        im=cv2.imdecode(np.frombuffer(hdr,dtype='uint8'),cv2.IMREAD_UNCHANGED)[:,:,::-1]
        exposure=np.median(im[390:820,::16].mean(axis=2))/.33
        if 'sunset' in key:exposure*=1.25
        im=np.clip(im/exposure,0,180)
        im=im*(2.51*im+.03)/(im*(2.43*im+.59)+.14)
        pic=Image.fromarray((np.clip(im,0,1)**.4545*255).astype('uint8'))
        pic.save('public/assets/skies/'+key+'.webp',quality=89)
        return
    info=info['gltf']['1k']['gltf']
    inc=info['include']
    g=json.loads(fetch(info['url']))
    blob=fetch(inc[g['buffers'][0]['uri']]['url'])
    def array(index):
        a=g['accessors'][index]
        v=g['bufferViews'][a['bufferView']]
        n=1 if a['type']=='SCALAR' else int(a['type'][-1])
        data=np.frombuffer(blob,dtype={5126:'f',5123:'H',5125:'I'}[a['componentType']],count=a['count']*n,offset=v.get('byteOffset',0)+a.get('byteOffset',0))
        return data if n==1 else data.reshape((-1,n))
    m=Model()
    mat=m.material(key,*[inc[img['uri']]['url'] for img in [g['images'][1],g['images'][0]]],limit=1024)
    for i,mesh in enumerate(g['meshes'][:3]):
        p=mesh['primitives'][0]
        m.mesh(key+str(i),mat,*[array(p['attributes'][k]) for k in ['POSITION','NORMAL','TEXCOORD_0']],array(p['indices']))
    m.save(key)

def aquarium():
    root='https://raw.githubusercontent.com/WebGLSamples/WebGLSamples.github.io/9e850daf93e3276c618ae4cda9daa38b1ff8d147/'
    Path('public/licenses/aquarium.txt').write_bytes(fetch(root+'LICENSE.md'))
    prefix=root+'aquarium/assets/'
    keys=['SmallFishA','MediumFishA','MediumFishB','BigFishA','BigFishB','Arch','RuinColumn','SeaweedA','Coral','RockA','RockC','CoralStoneA','CoralStoneB','SunknShip','TreasureChest']
    m=Model()
    for k in keys:
        for i,d in enumerate(json.loads(fetch(prefix+k+'.js'))['models']):
            obj=k+str(i) if i else k
            f=d['fields']
            def read(key):
                a=f[key]
                return np.array(a['data'],dtype='f').reshape((-1,a['numComponents']))
            tex=d['textures']
            normal=prefix+tex['normalMap'] if 'normalMap' in tex and 'Seaweed' not in k else None
            mat=m.material(obj,prefix+tex['diffuse'],normal,768 if 'BigFish' in k or k=='Arch' else 512)
            uv=read('texCoord')
            uv[:,1]=1-uv[:,1]
            m.mesh(obj,mat,read('position'),read('normal'),uv,read('indices').ravel())
    m.save('aquarium')
def stars():
    base='https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/'
    import OpenEXR
    def layer(name):
        key=name+'_2020_4k.exr'
        fetch(base+key)
        with OpenEXR.File(str(cache/key)) as f:
            return f.channels()['RGB'].pixels.astype('f')
    cloud=layer('milkyway')
    pin=layer('starmap')
    data=(cloud*[.71,.76,1.23]+pin*1.11)**.76*238+[2,4,16]
    Image.fromarray(data.clip(0,255).astype('uint8')).save('public/assets/skies/galaxy.webp',quality=94)
def materials():
    for key in ['coast_sand_01','coral_ground_02','cliff_side','snow_02','aerial_rocks_02']:
        src=json.loads(fetch('https://api.polyhaven.com/files/'+key))
        Path('public/assets/textures/'+key+'.webp').write_bytes(webp(fetch(src['Diffuse']['1k']['jpg']['url']),768,83))
if __name__=='__main__':
    with ThreadPoolExecutor(4) as p:
        tasks=[p.submit(haven,k) for k in ['belfast_sunset_puresky','kloofendal_48d_partly_cloudy_puresky','rock_face_01','rock_face_02','rock_moss_set_01','rock_07']]
        tasks.extend([p.submit(aquarium),p.submit(stars),p.submit(materials)])
        for t in tasks:
            if t.exception():print(repr(t.exception()))
