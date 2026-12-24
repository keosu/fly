"""Package the surf world: CC0 animals from mint.gg, CC0 props and skies from Poly Haven.
Run from repo root with Python, requests, OpenCV, Pillow, NumPy, DracoPy and meshoptimizer
(pip install --target tools/cache/meshopt meshoptimizer)."""
import ctypes,io,json,struct,sys
from pathlib import Path
sys.path.insert(0,'tools/cache/meshopt')
import cv2,requests,DracoPy,meshoptimizer
import numpy as np
from PIL import Image

cache=Path('tools/cache/surf')
cache.mkdir(parents=True,exist_ok=True)
def fetch(url,name=None):
    path=cache/(name or url.split('/')[-1])
    if not path.exists():
        r=requests.get(url,timeout=180)
        r.raise_for_status()
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(r.content)
    return path.read_bytes()
def webp(data,limit,q):
    im=Image.open(io.BytesIO(data)).convert('RGBA' if data[:4]==b'\x89PNG' else 'RGB')
    im.thumbnail((limit,limit),Image.Resampling.LANCZOS)
    out=io.BytesIO()
    im.save(out,format='WEBP',quality=q,method=6)
    return out.getvalue()
def pad(data,fill=b'\0'):
    return data+fill*(-len(data)%4)

class Pack:
    def __init__(self):
        ext=['EXT_texture_webp','KHR_draco_mesh_compression']
        self.blob=b''
        self.g=dict(asset={'version':'2.0'},nodes=[],meshes=[],accessors=[],bufferViews=[],materials=[],textures=[],images=[],extensionsUsed=ext,extensionsRequired=ext)
    def view(self,data):
        self.g['bufferViews'].append({'buffer':0,'byteOffset':len(self.blob),'byteLength':len(data)})
        self.blob+=pad(data)
        return len(self.g['bufferViews'])-1
    def texture(self,data,limit,q=84):
        self.g['images'].append({'mimeType':'image/webp','bufferView':self.view(webp(data,limit,q))})
        self.g['textures'].append({'extensions':{'EXT_texture_webp':{'source':len(self.g['images'])-1}}})
        return {'index':len(self.g['textures'])-1}
    def material(self,name,color,normal,limit=1024,normals=512,emission=None,mask=False):
        m={'name':name,'pbrMetallicRoughness':{'baseColorTexture':self.texture(color,limit),'metallicFactor':0,'roughnessFactor':.6}}
        if normal:m['normalTexture']=self.texture(normal,normals,80)
        if emission:
            m['emissiveTexture']=self.texture(emission,256)
            m['emissiveFactor']=[1,1,1]
        if mask:m.update(alphaMode='MASK',doubleSided=True)
        self.g['materials'].append(m)
        return len(self.g['materials'])-1
    def mesh(self,name,material,pos,norm,uv,idx,target=None,bits=13):
        pos,norm=[np.ascontiguousarray(a,dtype='float32') for a in (pos,norm)]
        uv=np.ascontiguousarray(uv,dtype='float64')
        idx=np.ascontiguousarray(idx,dtype='uint32').ravel()
        before=len(idx)//3
        if target and before>target:
            # Keep source vertices so UV seams and baked normals survive.
            out=np.zeros_like(idx)
            attrs=np.ascontiguousarray(np.hstack([norm,uv]),dtype='float32')
            n=meshoptimizer.simplify_with_attributes(out,idx,pos,attrs,np.array([.4,.4,.4,.6,.6],dtype='float32'),target_index_count=target*3,target_error=ctypes.c_float(.05))
            if n>target*3*1.3:
                n=meshoptimizer.simplify_sloppy(out,idx,pos,target_index_count=target*3,target_error=.2)
            idx=out[:n]
            used,idx=np.unique(idx,return_inverse=True)
            pos,norm,uv=pos[used],norm[used],uv[used]
        data=DracoPy.encode(pos,idx.reshape(-1,3).astype('uint32'),quantization_bits=bits,compression_level=8,normals=norm.astype('float64'),tex_coord=uv,normal_quantization_bits=9,tex_coord_quantization_bits=12)
        mesh=DracoPy.decode(data)
        ids={a['attribute_type']:a['unique_id'] for a in mesh.attributes}
        count=len(mesh.points)
        view=self.view(data)
        def accessor(kind,comp,n,extra={}):
            self.g['accessors'].append({'type':kind,'componentType':comp,'count':n,**extra})
            return len(self.g['accessors'])-1
        attributes={'POSITION':accessor('VEC3',5126,count,{'min':pos.min(0).tolist(),'max':pos.max(0).tolist()}),'NORMAL':accessor('VEC3',5126,count),'TEXCOORD_0':accessor('VEC2',5126,count)}
        prim={'material':material,'indices':accessor('SCALAR',5125,idx.size),'attributes':attributes,'extensions':{'KHR_draco_mesh_compression':{'bufferView':view,'attributes':{'POSITION':ids[0],'NORMAL':ids[1],'TEXCOORD_0':ids[3]}}}}
        self.g['nodes'].append({'mesh':len(self.g['meshes']),'name':name})
        self.g['meshes'].append({'name':name,'primitives':[prim]})
        print(f'{name:22}{before:>7} -> {idx.size//3:<7}{len(data)//1024:>5} KB  size',np.round(np.ptp(pos,axis=0),2),flush=True)
    def save(self,name):
        self.g.update(scene=0,scenes=[{'nodes':list(range(len(self.g['nodes'])))}],buffers=[{'byteLength':len(self.blob)}])
        head=pad(json.dumps(self.g,separators=(',',':')).encode(),b' ')
        out=b'glTF'+struct.pack('<III',2,28+len(head)+len(self.blob),len(head))+b'JSON'+head+struct.pack('<I',len(self.blob))+b'BIN\0'+self.blob
        Path('public/assets/models',name).write_bytes(out)
        print(name,len(out)//1024,'KB')

COMPONENT={5126:'<f4',5123:'<u2',5125:'<u4'}
def reader(g,blob):
    def read(index):
        a=g['accessors'][index]
        v=g['bufferViews'][a['bufferView']]
        n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        data=np.frombuffer(blob,dtype=COMPONENT[a['componentType']],count=a['count']*n,offset=v.get('byteOffset',0)+a.get('byteOffset',0))
        return data if n==1 else data.reshape(-1,n)
    return read

def animals():
    pack=Pack()
    for name,key,triangles,texture,normal in [
        ('Dolphin','bottlenose-dolphin',9000,1024,512),
        ('Whale','humpback-whale',16000,1024,1024),
        ('Orca','orca',11000,1024,512),
        ('Shark','great-white-shark',9000,1024,512),
        ('Manta','giant-manta-ray',9000,1024,512),
        ('FlyingFish','flying-fish',4200,512,256),
        ('Turtle','green-sea-turtle',9000,1024,512),
    ]:
        raw=fetch(f'https://mint.gg/free-3d-models/download/{key}.glb')
        n=struct.unpack_from('<I',raw,12)[0]
        g=json.loads(raw[20:20+n])
        blob=raw[28+n:]
        read=reader(g,blob)
        def image(ref):
            v=g['bufferViews'][g['images'][g['textures'][ref['index']]['source']]['bufferView']]
            o=v.get('byteOffset',0)
            return blob[o:o+v['byteLength']]
        src=g['materials'][0]
        mat=pack.material(name,image(src['pbrMetallicRoughness']['baseColorTexture']),image(src['normalTexture']),texture,normal)
        p=g['meshes'][0]['primitives'][0]
        a=p['attributes']
        pack.mesh(name,mat,read(a['POSITION']),read(a['NORMAL']),read(a['TEXCOORD_0']),read(p['indices']),triangles)
    pack.save('surf-life.glb')

def props():
    pack=Pack()
    def load(key):
        info=json.loads(fetch('https://api.polyhaven.com/files/'+key,key+'.json'))['gltf']['1k']['gltf']
        g=json.loads(fetch(info['url'],f'{key}/{key}.gltf'))
        files={n:fetch(v['url'],key+'/'+n) for n,v in info['include'].items()}
        return g,files,reader(g,files[g['buffers'][0]['uri']])
    def add(key,rename,triangles,limit=512,normals=512):
        g,files,read=load(key)
        done={}
        for node in g['nodes']:
            if 'mesh' not in node or node['name'] not in rename:continue
            p=g['meshes'][node['mesh']]['primitives'][0]
            m=g['materials'][p['material']]
            image=lambda ref:files[g['images'][g['textures'][ref['index']]['source']]['uri']]
            if p['material'] not in done:
                sail=m.get('alphaMode')=='MASK'
                done[p['material']]=pack.material(m['name'],image(m['pbrMetallicRoughness']['baseColorTexture']),image(m['normalTexture']) if 'normalTexture' in m else None,limit,normals,image(m['emissiveTexture']) if 'emissiveTexture' in m else None,sail)
            a=p['attributes']
            name=rename[node['name']]
            pack.mesh(name,done[p['material']],read(a['POSITION']),read(a['NORMAL']),read(a['TEXCOORD_0']),read(p['indices']),triangles[name])
    add('ocean_buoy',{'ocean_buoy':'Buoy'},{'Buoy':5200},1024)
    add('lateral_sea_marker',{'lateral_sea_marker':'Marker'},{'Marker':6500},1024)
    add('wooden_barrels_01',{'wooden_barrels_01_barrel01':'Barrel'},{'Barrel':3600})
    add('dead_tree_trunk',{'dead_tree_trunk':'Trunk'},{'Trunk':7000},1024)
    add('dutch_ship_medium',{'dutch_ship_medium_hull':'Hull','dutch_ship_medium_rigging':'Rigging','dutch_ship_medium_sails':'Sails'},{'Hull':13000,'Rigging':17000,'Sails':4500},1024)
    pack.save('surf-props.glb')

# Reefs and sea stacks reuse the scans already shipped with the coaster worlds.
# Fit every rock to a unit collision radius and keep a light copy for the distance.
def rocks():
    pack=Pack()
    for file,names in [('rock_07',['Stack']),('rock_moss_set_01',['ReefA','ReefB','ReefC'])]:
        raw=Path(f'public/assets/models/{file}.glb').read_bytes()
        n=struct.unpack_from('<I',raw,12)[0]
        g=json.loads(raw[20:20+n])
        blob=raw[28+n:]
        read=reader(g,blob)
        images=[]
        for im in g['images']:
            v=g['bufferViews'][im['bufferView']]
            o=v.get('byteOffset',0)
            images.append(blob[o:o+v['byteLength']])
        mat=pack.material(file,images[0],images[1],1024,1024)
        for name,mesh in zip(names,g['meshes']):
            p=mesh['primitives'][0]
            a=p['attributes']
            pos,norm=read(a['POSITION']).astype('f8'),read(a['NORMAL']).astype('f8')
            if name=='Stack':
                pos,norm=[np.stack([v[:,0],v[:,2],-v[:,1]],1) for v in (pos,norm)]
            low,high=pos.min(0),pos.max(0)
            top,base=(3.5,-.5) if name=='Stack' else (1.3,-.55)
            scale=np.array([2,top-base,2])/(high-low)
            pos=(pos-(low+high)/2)*scale+[0,(top+base)/2,0]
            norm=norm/scale
            norm/=np.linalg.norm(norm,axis=1,keepdims=True)
            for suffix,count in [('',4200),('Far',600)]:
                pack.mesh(name+suffix,mat,pos,norm,read(a['TEXCOORD_0']),read(p['indices']),count,12)
    pack.save('surf-rocks.glb')

# Only the upper hemisphere is visible above the sea. Store x/(1+x) with a square
# root so the shader can recover a useful dynamic range from an 8-bit image.
def skies():
    for name,key,target in [('day','kloofendal_48d_partly_cloudy_puresky',.34),('gold','kloppenheim_06_puresky',.3),('storm','overcast_soil_puresky',.26)]:
        old=Path('tools/cache')/(key+'_4k.hdr')
        if old.exists():hdr=old.read_bytes()
        else:
            info=json.loads(fetch('https://api.polyhaven.com/files/'+key,key+'.json'))
            hdr=fetch(info['hdri']['4k']['hdr']['url'])
        im=cv2.imdecode(np.frombuffer(hdr,'uint8'),cv2.IMREAD_UNCHANGED)[:1024,:,::-1].astype('float64')
        lum=im@[.2126,.7152,.0722]
        blur=cv2.GaussianBlur(lum,(0,0),6)
        y,x=np.unravel_index(blur.argmax(),blur.shape)
        scale=target/np.median(lum[330:960])
        im=np.clip(im*scale,0,24)
        code=np.sqrt(im/(1+im))
        Image.fromarray((code*255+.5).clip(0,255).astype('uint8')).save(f'public/assets/skies/surf-{name}.webp',quality=91,method=6)
        print(name,'sun u',round(x/4096,4),'elevation',round(90-y/1024*90,1),'peak',round(float(lum.max()*scale),1),Path(f'public/assets/skies/surf-{name}.webp').stat().st_size//1024,'KB')

def night():
    src=cv2.imread('public/assets/skies/galaxy.webp')[:,:,::-1].astype('float64')/255
    src=np.clip(src,0,1)**2.2
    # Tilt the galactic plane so that the bright core rises above the horizon.
    h,w=1024,4096
    el,az=np.meshgrid((1-(np.arange(h)+.5)/h)*np.pi/2,((np.arange(w)+.5)/w-.5)*2*np.pi,indexing='ij')
    ray=np.stack([np.cos(el)*np.cos(az),np.sin(el),np.cos(el)*np.sin(az)],-1)
    a=np.radians(56)
    x,y,z=ray[...,0],ray[...,1],ray[...,2]
    y,z=y*np.cos(a)-z*np.sin(a),y*np.sin(a)+z*np.cos(a)
    u=((np.arctan2(z,x)/2/np.pi+.5)%1*4096).astype('float32')
    v=((.5-np.arcsin(np.clip(y,-1,1))/np.pi)*2048).astype('float32')
    im=cv2.remap(src,u,v,cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP).clip(0)
    im=im**1.25*2.6*[.72,.9,1.25]+np.array([.004,.012,.034])
    glow=np.exp(-el*7.5)[...,None]*[.012,.075,.11]
    im=im*(1-np.exp(-el*9))[...,None]+glow
    code=np.sqrt(im/(1+im))
    Image.fromarray((code*255+.5).clip(0,255).astype('uint8')).save('public/assets/skies/surf-night.webp',quality=90,method=6)
    print('night',Path('public/assets/skies/surf-night.webp').stat().st_size//1024,'KB')

# R: lacy foam cells, G: fine bubbles, B: soft tileable noise.
def foam():
    n=512
    rng=np.random.default_rng(4)
    yy,xx=np.mgrid[0:n,0:n]/n
    def cells(count):
        pts=rng.random((count*count,2))
        grid=(np.stack(np.meshgrid(np.arange(count),np.arange(count),indexing='ij'),-1).reshape(-1,2)+pts*.95)/count
        best=np.full((2,n,n),9.)
        for py,px in grid:
            dy=np.abs(yy-py);dy=np.minimum(dy,1-dy)
            dx=np.abs(xx-px);dx=np.minimum(dx,1-dx)
            d=np.sqrt(dx*dx+dy*dy)*count
            far=np.maximum(best[0],np.minimum(best[1],d))
            best[1]=np.where(d<best[0],best[0],np.minimum(best[1],d))
            best[0]=np.minimum(best[0],d)
        return best[1]-best[0],best[0]
    def noise(base,octaves):
        out=np.zeros((n,n));amp=1;total=0
        for o in range(octaves):
            c=base*2**o
            g=rng.random((c,c)).astype('f4')
            g=np.pad(g,((2,2),(2,2)),mode='wrap')
            up=cv2.warpAffine(g,np.float32([[c/n,0,2],[0,c/n,2]]),(n,n),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP)
            out+=up*amp;total+=amp;amp*=.52
        return out/total
    def norm(a):
        lo,hi=np.percentile(a,[.5,99.5])
        return ((a-lo)/(hi-lo)).clip(0,1)
    warp=noise(5,4)
    def shift(a,k):
        fx=((xx+(warp-.5)*k)%1*n).astype('f4');fy=((yy+(np.roll(warp,97,1)-.5)*k)%1*n).astype('f4')
        return cv2.remap(np.pad(a,((0,2),(0,2)),mode='wrap').astype('f4'),fx,fy,cv2.INTER_LINEAR)
    lace=np.zeros((n,n))
    for count,weight in [(6,.5),(13,.34),(27,.2)]:
        edge,_=cells(count)
        lace+=weight*np.exp(-edge*5.2)
    lace=norm(shift(lace,.16)*(.55+.9*noise(4,5)))
    _,near=cells(44)
    fine=norm(np.exp(-near*2.1)*(.4+noise(16,3)))
    out=np.stack([lace,fine,norm(noise(4,6))],-1)
    Image.fromarray((out*255).astype('uint8')).save('public/assets/textures/surf-foam.webp',quality=88,method=6)
    print('foam',Path('public/assets/textures/surf-foam.webp').stat().st_size//1024,'KB')

if __name__=='__main__':
    jobs=sys.argv[1:] or ['animals','props','rocks','skies','night','foam']
    for job in jobs:{'animals':animals,'props':props,'rocks':rocks,'skies':skies,'night':night,'foam':foam}[job]()
