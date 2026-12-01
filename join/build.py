"""生成 /join 落地页：替换表单链接（只接受 Google 表单的 https 链接），子集化字体。
用法：python3 join/build.py https://forms.gle/xxxx"""
import re,sys,os
from fontTools import subset
D=os.path.dirname(os.path.abspath(__file__))
url=(sys.argv[1] if len(sys.argv)>1 else '').strip()
ok=re.fullmatch(r'https://(forms\.gle/[A-Za-z0-9]{6,40}|docs\.google\.com/forms/d/e/[A-Za-z0-9_-]{20,120}/viewform(\?[A-Za-z0-9=&._-]*)?)',url)
if not ok:sys.exit('表单链接必须是 https://forms.gle/… 或 https://docs.google.com/forms/d/e/…/viewform')
src=open(os.path.join(D,'index.src.html'),encoding='utf-8').read()
html=src.replace('FORM_URL',url)
open(os.path.join(D,'index.html'),'w',encoding='utf-8').write(html)
# 字体子集：毛笔字只放页面里用到的字
cjk=''.join(sorted(set(re.findall(r'[　-鿿＀-￯·]',html))))+'→'
def sub(src_font,out,text):
  o=subset.Options();o.flavor='woff2';o.layout_features=['*']
  f=subset.load_font(src_font,o);s=subset.Subsetter(o);s.populate(text=text);s.subset(f);subset.save_font(f,os.path.join(D,out),o)
sub('/home/claude/vid/px/MaShanZheng.ttf','brush.woff2',cjk+'0123456789')
sub('/tmp/MysteryQuest.ttf','quest.woff2',''.join(chr(c) for c in range(32,127))+'·')
print('ok',len(cjk),'个汉字',os.path.getsize(os.path.join(D,'brush.woff2')),'bytes')
