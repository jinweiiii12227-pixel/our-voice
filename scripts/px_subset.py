"""把 1.4MB 的像素字体切成两份：
- council/px.woff2：游戏里会出现的字（很小，先载入）
- council/px-full.woff2：完整字体（只有玩家名字等用到冷僻字时，浏览器才会去下载）
用法：python3 scripts/px_subset.py"""
import os,re
from fontTools import subset
from fontTools.ttLib import TTFont
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));C=os.path.join(ROOT,'council')
SRC=os.path.join(ROOT,'fonts','fusion-pixel-12px-proportional-sc.woff')
txt=''.join(open(os.path.join(C,f),encoding='utf8').read() for f in os.listdir(C) if f.endswith(('.js','.html')))
txt+=''.join(chr(i) for i in range(0x20,0x7f))+'，。？！：；（）「」『』“”‘’、·…—～《》【】±×÷≥≤≠→←↑↓●○■□▲△★☆✓✗✔✘＋－％'
cmap=TTFont(SRC).getBestCmap()
chars=sorted(set(c for c in txt if ord(c) in cmap))
def build(text,out):
    o=subset.Options();o.flavor='woff2';o.layout_features=['*']
    f=TTFont(SRC);s=subset.Subsetter(o)
    if text is None:s.populate(unicodes=list(cmap.keys()))
    else:s.populate(text=text)
    s.subset(f);f.flavor='woff2';f.save(out);return os.path.getsize(out)
a=build(''.join(chars),os.path.join(C,'px.woff2'));b=build(None,os.path.join(C,'px-full.woff2'))
# unicode-range：连续的码位合并成一段
cps=sorted(ord(c) for c in chars);rng=[];s=e=cps[0]
for x in cps[1:]:
    if x==e+1:e=x
    else:rng.append((s,e));s=e=x
rng.append((s,e))
ur=','.join(f'U+{s:X}' if s==e else f'U+{s:X}-{e:X}' for s,e in rng)
# 完整字体只负责它真的有的字（不然 emoji 也会让浏览器去下载 750KB 的完整字体）
def ranges(cps,gap=64):
    out=[];s=e=cps[0]
    for x in cps[1:]:
        if x<=e+gap:e=x
        else:out.append((s,e));s=e=x
    out.append((s,e));return out
fr=[(s,e) for s,e in ranges(sorted(cmap.keys())) if not (0x2190<=s<=0x2BFF or s>=0x1F000)]
fur=','.join(f'U+{s:X}-{e:X}' for s,e in fr)
css=(f"@font-face{{font-family:PX;src:url(px-full.woff2) format('woff2');font-display:swap;unicode-range:{fur}}}\n"
     f"@font-face{{font-family:PX;src:url(px.woff2) format('woff2');font-display:block;unicode-range:{ur}}}")
open(os.path.join(C,'px-font.css'),'w').write(css+'\n')
print('subset',len(chars),'字',a,'bytes | full',b,'bytes')
