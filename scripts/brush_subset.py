"""重做 council/brush.woff2（毛笔字子集）。
收录：游戏界面文字（app/tutorial/engine/index）+ 卡牌名称（data.js 的 n:'…'）。
用法：python3 scripts/brush_subset.py /path/to/MaShanZheng.ttf"""
import re,sys,os
from fontTools import subset
from fontTools.ttLib import TTFont
R=os.path.join(os.path.dirname(__file__),'..','council')
rd=lambda f:open(os.path.join(R,f),encoding='utf8').read()
txt=''.join(rd(f) for f in ['app.js','tutorial.js','engine.js','index.html'])
txt+=''.join(re.findall(r"\bn:'([^']*)'",rd('data.js')))
txt+='0123456789?!？！·《》「」…—'
cjk=sorted(set(c for c in txt if '　'<=c<='鿿' or '＀'<=c<='￯' or c in '0123456789?!·《》「」…—'))
opt=subset.Options();opt.flavor='woff2';opt.layout_features=['*']
f=TTFont(sys.argv[1]);s=subset.Subsetter(opt);s.populate(text=''.join(cjk));s.subset(f)
out=os.path.join(R,'brush.woff2');f.flavor='woff2';f.save(out)
print('ok',len(cjk),'个字',os.path.getsize(out),'bytes')
