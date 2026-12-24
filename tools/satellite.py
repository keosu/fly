"""Drape modified Sentinel-2 L2A true-colour imagery on the game's Mapzen terrain tiles.
Requires rasterio, Pillow, opencv-python, numpy. The cloud-optimized GeoTIFFs are read by range."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio, cv2
from rasterio.warp import reproject, transform_bounds, Resampling
from rasterio.windows import from_bounds
from rasterio.transform import from_bounds as geo_transform
from PIL import Image

sources={
 'isle':(641,4475,13,['5/K/PB/2023/8/S2B_5KPB_20230823_0_L2A']),
 'alps':(1061,727,11,['31/T/GM/2025/5/S2A_31TGM_20250530_0_L2A','31/T/GL/2025/5/S2A_31TGL_20250530_0_L2A','32/T/LR/2025/5/S2A_32TLR_20250530_1_L2A','32/T/LS/2025/5/S2A_32TLS_20250530_1_L2A']),
 'canyon':(771,1605,12,['12/S/UE/2024/6/S2B_12SUE_20240615_0_L2A','12/S/UF/2024/6/S2B_12SUF_20240615_0_L2A','12/S/VF/2024/6/S2B_12SVF_20240615_0_L2A','12/S/VE/2024/6/S2B_12SVE_20240615_0_L2A'])
}
cache=Path('tools/cache')
cache.mkdir(exist_ok=True)
def mosaic(key):
    x,y,z,scenes=sources[key]
    n=2048 if key=='isle' else 3072
    m=20037508.342789244
    step=2*m/2**z
    bounds=(x*step-m,m-(y+4)*step,(x+4)*step-m,m-y*step)
    merged=np.zeros((3,n,n),np.uint8)
    for scene in scenes:
        filename=cache/(scene.split('/')[-1]+'-'+key+'.png')
        if filename.exists():
            data=np.array(Image.open(filename)).transpose(2,0,1)
        else:
            u='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'+scene+'/TCI.tif'
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_TIMEOUT='35',GDAL_HTTP_MAX_RETRY='3',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='tif'):
                with rasterio.open(u) as f:
                    data=np.zeros_like(merged)
                    src=transform_bounds('EPSG:3857',f.crs,*bounds)
                    win=from_bounds(*src,transform=f.transform).intersection(rasterio.windows.Window(0,0,f.width,f.height))
                    tile=f.read(window=win)
                    reproject(tile,data,src_transform=f.window_transform(win),src_crs=f.crs,dst_transform=geo_transform(*bounds,n,n),dst_crs='EPSG:3857',resampling=Resampling.bilinear)
            Image.fromarray(data.transpose(1,2,0)).save(filename,compress_level=2)
        missing=(merged.max(axis=0)==0)
        merged[:,missing]=data[:,missing]
        print(key,scene,'coverage',round(np.mean(merged.max(axis=0)>0)*100,2),flush=True)
        if (merged.max(axis=0)>0).mean()>.999:break
    rgb=merged.transpose(1,2,0).astype('f')
    synthetic=cv2.resize(np.asarray(Image.open('tools/sources/'+key+'.webp'),dtype='f'),(n,n))
    # Preserve the original hand-tinted relief in no-data areas.
    empty=rgb.max(axis=2)==0
    if key=='isle':
        sea=np.clip((rgb[:,:,2]-rgb[:,:,0]-7)/28,0,1)[:,:,None]
        rgb=rgb*(1+sea*.37)*[1.02,1.22,1.12]+sea*[1,16,42]
        mask=.87
    elif key=='alps':
        rgb=(np.clip(rgb/255,0,1)**.85)*[223,239,255]
        mask=.79
    else:
        rgb=rgb*[1.54,1.0,.85]+[13,2,4]
        mask=.73
    rgb=cv2.addWeighted(rgb,1.55,cv2.GaussianBlur(rgb,(9,9),1.5),-.55,0)
    pic=rgb*mask+synthetic*(1-mask)
    pic[empty]=synthetic[empty]
    Image.fromarray(pic.clip(0,255).astype('uint8')).save('public/assets/terrain/'+key+'-earth.webp',quality=90)
with ThreadPoolExecutor(max_workers=2) as pool:list(pool.map(mosaic,sources))
