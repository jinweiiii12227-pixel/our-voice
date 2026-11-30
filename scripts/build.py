"""把 src/ 里的源码组装成可以直接部署的 index.html 和 tools/pixel.html。
需要：python3、pip install fonttools brotli pillow
用法：python3 scripts/build.py
"""
import base64, io, json, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, 'fonts', 'fusion-pixel-12px-proportional-sc.woff')

def font_b64(text):
    chars = set(text) | set('0123456789+−-·，。？！：；（）「」“”、/ ×')
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
    f = TTFont(FONT)
    sub = subset.Subsetter(opts); sub.populate(text=''.join(c for c in chars if ord(c) >= 32)); sub.subset(f)
    b = io.BytesIO(); f.flavor = 'woff2'; f.save(b)
    return base64.b64encode(b.getvalue()).decode()

def meta():
    m = {}
    for p in sorted(glob.glob(os.path.join(ROOT, 'assets', '*.png'))):
        im = Image.open(p)
        m[os.path.basename(p)[:-4]] = list(im.size) + list(im.convert('RGBA').getbbox())
    return json.dumps(m, separators=(',', ':'))

def read(p):
    return open(os.path.join(ROOT, p), encoding='utf-8').read()

game = read('src/index.src.html').replace('/*META*/', meta()).replace('/*SPR*/', read('src/icons.js'))
import hashlib
game = game.replace('/*FONT*/', font_b64(game))
game = game.replace('__BUILD__', hashlib.sha1(game.encode()).hexdigest()[:10])  # 版本号：内容变了才会变
open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(game)
tool = read('src/pixel-tool.src.html')
os.makedirs(os.path.join(ROOT, 'tools'), exist_ok=True)
open(os.path.join(ROOT, 'tools', 'pixel.html'), 'w', encoding='utf-8').write(tool.replace('/*FONT*/', font_b64(tool)))
print('built index.html and tools/pixel.html')
