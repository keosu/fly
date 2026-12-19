from PIL import Image
from pathlib import Path
for path in Path('tools').glob('*-raw.png'):
    key=path.stem[:-4]
    image=Image.open(path)
    image.thumbnail((640,360))
    image.save('public/preview-'+key+'.webp',quality=92)
