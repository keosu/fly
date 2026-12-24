"""Extract the Shinjuku skyscrapers from an MLIT PLATEAU 3D Tile.
Requires requests, numpy, DracoPy. Run from the project root.
"""
import math, json, struct, requests, DracoPy, numpy as np
url='https://assets.cms.plateau.reearth.io/assets/00/bed0bd-f882-4cde-b942-21d0f8d2ddc2/13104_shinjuku-ku_pref_2025_citygml_1_op_bldg_3dtiles_13104_shinjuku-ku_lod2/data/data651.b3dm'
response=requests.get(url,timeout=30)
response.raise_for_status()
b=response.content
off=28+sum(struct.unpack_from('<4I',b,12))
end=off+20+struct.unpack_from('<I',b,off+12)[0]
gltf=json.loads(b[off+20:end])
def view(index):
    v=gltf['bufferViews'][index]
    start=end+8+v['byteOffset']
    return b[start:start+v['byteLength']]
open('public/assets/cities/shinjuku.webp','wb').write(view(gltf['images'][0]['bufferView']))
prim=gltf['meshes'][0]['primitives'][1]
ext=prim['extensions']['KHR_draco_mesh_compression']
mesh=DracoPy.decode(view(ext['bufferView']))
ids=mesh.get_attribute_by_unique_id(ext['attributes']['_BATCHID'])['data'].reshape(-1)
lat,lon=map(math.radians,[35.69,139.694])
up=np.array([math.cos(lon)*math.cos(lat),math.sin(lat),-math.cos(lat)*math.sin(lon)])
east=np.array([-math.sin(lon),0,-math.cos(lon)])
south=np.cross(east,up)
xyz=mesh.points @ np.stack([east,up,south],axis=1)
# Move each building to a local origin. Store interleaved signed centimetres and unsigned UVs.
with open('public/assets/cities/shinjuku.bin','wb') as target:
    for index in [0,1,3,5,6,7,8,11,12,13,14,15]:
        faces=mesh.faces[ids[mesh.faces[:,0]]==index].reshape(-1)
        p=xyz[faces]
        size=np.ptp(p,axis=0)
        print(index,len(faces),np.round(size,1))
        p-=np.min(p,axis=0)+size*[.5,0,.5]
        target.write(struct.pack('<I',len(p)))
        data=np.zeros((len(p),5),dtype='<i2')
        data[:,:3]=np.rint(p*100)
        data[:,3:]=np.rint(np.clip(mesh.tex_coord[faces],0,1)*65535).astype('<u2')
        target.write(data.tobytes())
