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


# ---------- 登录后台（Supabase）配置 ----------
# 把 auth.config.example.json 复制成 auth.config.json，填入 Supabase 的 Project URL 和 anon（publishable）key。
# 没有这个文件时，游戏不需要登录（和以前一样）。
def auth_config():
    p = os.path.join(ROOT, 'auth.config.json')
    if not os.path.exists(p):
        return None
    c = json.load(open(p, encoding='utf-8'))
    url, key = c.get('url', '').strip().rstrip('/'), c.get('anon_key', '').strip()
    import re as _re
    if not _re.fullmatch(r'https://[a-z0-9]{20}\.supabase\.co', url):
        raise SystemExit('auth.config.json：url 应该像 https://abcdefghijklmnopqrst.supabase.co')
    if key.startswith('sb_secret_'):
        raise SystemExit('auth.config.json：这是 secret key，绝对不能放进网页！请改用 anon / publishable key')
    if key.count('.') == 2:  # 旧版 JWT 形式的 key：检查里面的角色
        pad = key.split('.')[1]; pad += '=' * (-len(pad) % 4)
        role = json.loads(base64.urlsafe_b64decode(pad)).get('role')
        if role != 'anon':
            raise SystemExit(f'auth.config.json：这把 key 的角色是 {role}，网页只能用 anon key')
    elif not key.startswith('sb_publishable_'):
        raise SystemExit('auth.config.json：anon_key 格式不对')
    return {'url': url, 'key': key}

AUTH = auth_config()

game = read('src/index.src.html').replace('/*META*/', meta()).replace('/*SPR*/', read('src/icons.js'))
import hashlib

if AUTH:
    game = game.replace('/*AUTHCFG*/null', json.dumps(AUTH))
    game = game.replace('<script src="peerjs.min.js"></script>', '<script src="vendor/supabase.js"></script>\n<script src="peerjs.min.js"></script>', 1)
game = game.replace('/*FONT*/', font_b64(game))
game = game.replace('__BUILD__', hashlib.sha1(game.encode()).hexdigest()[:10])  # 版本号：内容变了才会变
# 旧玩法已下架（2026-12-07）：不再输出 classic.html，源码留在 src/ 备查
import runpy; runpy.run_path(os.path.join(ROOT, 'scripts', 'px_subset.py'))  # 游戏文字有改动时，像素字体子集跟着更新
# 首页 = 森林议会（council/index.html 里有 <base href="/council/">，放在根目录也能正确载入）
open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(open(os.path.join(ROOT, 'council', 'index.html'), encoding='utf-8').read())
tool = read('src/pixel-tool.src.html')
os.makedirs(os.path.join(ROOT, 'tools'), exist_ok=True)
open(os.path.join(ROOT, 'tools', 'pixel.html'), 'w', encoding='utf-8').write(tool.replace('/*FONT*/', font_b64(tool)))
print('built index.html (森林议会) and tools/pixel.html')
import re

# 安全响应头：允许连到你的 Supabase；后台页面 /admin 的设定也一起生成
vp = os.path.join(ROOT, 'vercel.json'); V = json.load(open(vp, encoding='utf-8'))
sb = (' ' + AUTH['url'] + ' ' + AUTH['url'].replace('https://', 'wss://')) if AUTH else ''
for h in V['headers']:
    for kv in h['headers']:
        if kv['key'] == 'Content-Security-Policy' and h['source'] == '/(.*)':
            kv['value'] = re.sub(r"connect-src [^;]*", "connect-src 'self' https://0.peerjs.com wss://0.peerjs.com" + sb, kv['value'])
        if kv['key'] == 'Content-Security-Policy' and h['source'] == '/admin(.*)':
            kv['value'] = re.sub(r"connect-src [^;]*", "connect-src 'self'" + sb, kv['value'])
json.dump(V, open(vp, 'w', encoding='utf-8'), ensure_ascii=False, indent=2); open(vp, 'a').write('\n')
os.makedirs(os.path.join(ROOT, 'admin'), exist_ok=True)
open(os.path.join(ROOT, 'admin', 'config.js'), 'w', encoding='utf-8').write('window.OV_AUTH=' + json.dumps(AUTH) + ';\n')
print('login backend:', AUTH['url'] if AUTH else '未配置（游戏不需要登录）')
