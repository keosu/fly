from PIL import Image
from pathlib import Path
for path in Path('tests/output').glob('*-raw.png'):
    key=path.stem[:-4]
    course=path.with_name(key+'-course.png')
    image=Image.open(course if course.exists() else path)
    image.thumbnail((640,360))
    image.save('public/assets/previews/'+key+'.webp',quality=92)
