"""Fetch public NASA models and the CC BY-SA Gaskin survey. Run from the repo root."""
from pathlib import Path
import requests, concurrent.futures, io
from PIL import Image
nasa='https://raw.githubusercontent.com/nasa/NASA-3D-Resources/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D Models/'
wreck='https://raw.githubusercontent.com/thousand-islands-shipwrecks/robert-gaskin/4ced1bafad27732a3dfaca2f0a8c4c8a36ad45de/gaskin-VERY-LOWPOLY/'
sources={'tools/cache/gaskin.fbx':wreck+'Robert Gaskin VERY LOWPOLY.fbx',
 'public/assets/textures/hull.webp':wreck+'exterieur-4k_DIFF.jpg','public/assets/textures/deck.webp':wreck+'interieur_DIFF.jpg',
 'public/assets/textures/earth.webp':'https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg',
 'public/assets/textures/clouds.webp':'https://threejs.org/examples/textures/planets/earth_clouds_1024.png'}
for k,v in [('station','International Space Station (ISS) (B)'),('webb','James Webb Space Telescope (B)'),('hubble','Hubble Space Telescope (A)'),('rock','1999 RQ36 asteroid'),('cassini','Cassini-Huygens (B)')]:
 sources[f'public/assets/models/{k}.glb']=nasa+v+'/'+v+'.glb'
Path('tools/cache').mkdir(exist_ok=True)
def load(pair):
 f,url=pair
 if Path(f).exists():return
 try:
  res=requests.get(url,timeout=42)
  res.raise_for_status()
  if f.endswith('webp'):
   im=Image.open(io.BytesIO(res.content))
   im.thumbnail((2048,2048))
   im.save(f,quality=90)
  else:Path(f).write_bytes(res.content)
  print(f,len(res.content))
 except Exception as e: print(e)
with concurrent.futures.ThreadPoolExecutor(5) as pool:list(pool.map(load,sources.items()))
