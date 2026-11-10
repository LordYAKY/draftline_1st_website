import os
import base64
import io
import json
from PIL import Image

def generate():
    previews = {}
    folders = ['panels', 'wheel', 'nowstreaming', 'about']
    for folder in folders:
        dir_path = os.path.join('public', folder)
        if not os.path.exists(dir_path):
            continue
        for f in sorted(os.listdir(dir_path)):
            ext = os.path.splitext(f)[1].lower()
            if ext in ('.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'):
                p = os.path.join(dir_path, f)
                try:
                    with Image.open(p) as img:
                        img = img.convert('RGB')
                        img.thumbnail((24, 16), Image.Resampling.BOX)
                        buf = io.BytesIO()
                        img.save(buf, format='JPEG', quality=40)
                        b64 = 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')
                        key = f'/{folder}/{f}'
                        previews[key] = b64
                except Exception as e:
                    print(f'Error processing {p}: {e}')

    out_dir = os.path.join('src', 'config')
    os.makedirs(out_dir, exist_ok=True)
    out_file = os.path.join(out_dir, 'imagePreviews.json')
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(previews, f, indent=2)
    print(f'Generated {len(previews)} base64 blur-up previews in {out_file}')

if __name__ == '__main__':
    generate()
