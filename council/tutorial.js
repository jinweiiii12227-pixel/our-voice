/* 心声 · 森林议会：新手教程（随时可翻看）+ 每个职位第一次上场的说明 */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const SPR={speaker:'turtle',sci:'owl',infra:'badger',fin:'squirrel'};
const spr=r=>`../assets/c_${SPR[r]}_se.png`;
const G6=[['rab','劳动阶层'],['cow','农业阶层'],['fox','商业阶层'],['duk','知识阶层'],['hog','基层居民'],['der','环保团体']];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 职位说明（教程和第一次上场共用） ---------- */
const ROLE={
  speaker:{n:'议长',a:'乌龟',tag:'一定是守林人',
    intel:'六个群体真正的<b>信任度</b>（只有你看得到）',
    acts:[['📜','提出议案','每回合从 2 张政策卡里挑 1 个选项，交给大家投票'],['🤝','附加承诺','答应「下回合照顾某个群体」：做到信任 +10，跳票 −15'],['⚡','紧急法令','整局 1 次，不用投票直接通过，但所有群体信任 −5'],['🎁','安抚群体','花 1 资金，指定群体满意度 +8'],['👂','公听会','免费，指定群体信任 +6']],
    tip:'你一定是守林人，大家会看你带头。别让同一个群体连续吃亏，他们会记仇。'},
  sci:{n:'首席科学官',a:'猫头鹰',tag:'可能是守林人，也可能是蛀木虫',
    intel:'<b>下一张危机卡</b>，提早知道会发生什么',
    acts:[['🔬','研究','掷骰 ≥ 3：科技 +2'],['🛠','技术支援','花 1 科技，让一个共同工程 +2'],['🧱','参加工程','跟大家一起解决危机']],
    tip:'把下回合的危机告诉大家，好提早准备。但要小心：如果你是蛀木虫，也可以说假话……'},
  infra:{n:'基建部长',a:'獾',tag:'可能是守林人，也可能是蛀木虫',
    intel:'<b>政策的后果</b>：几回合后会爆发什么事',
    acts:[['🌾','增产','掷骰 ≥ 3：粮食 +3'],['🧱','参加工程','很多修复类危机，你有加成']],
    tip:'粮仓空了，全国都会乱。看到坏后果就大声提醒：「别通过这个！」'},
  fin:{n:'财政外交部长',a:'松鼠',tag:'可能是守林人，也可能是蛀木虫',
    intel:'<b>一个邻国交易机会</b>，可以换资源',
    acts:[['💰','征税','资金 +3，但劳动阶层和基层居民 −3'],['🏦','借贷','资金 +5，两回合后要还 7'],['🚢','贸易','用一种资源换另一种'],['🧱','参加工程','跟大家一起解决危机']],
    tip:'钱是安抚和工程的燃料。借钱很爽，但到期还不起会出大事。'}};

const BORER={n:'蛀木虫',tips:[['🎯','你的目标','让森林撑不到第 8 回合结束：危机值到 10、稳定度到 0，或守林人始终达不到胜利条件'],['🃏','破坏牌 × 3','参加共同工程时，偷偷出「破坏」：每张让工程 −2。开牌只公开张数，不公开是谁'],['🗳','投反对票','投票是公开的。一直反对会被怀疑，挑关键的时候反对'],['🎭','装成守林人','跟大家讨论、出好主意、甚至指控别人，把怀疑引开'],['⚠','被揭穿','3 票指控成立，你的秘密卡和破坏牌全部作废']]};
const KEEPER={n:'守林人',tips:[['🔍','找线索','看谁投了反对、哪个工程出现破坏牌、《森林日报》的线索'],['☝','指控','整局 1 次，3 票赞成就揭开身份。指错了稳定度 −2']]};

/* ---------- 教程页面 ---------- */
function roleCard(r,first){const R=ROLE[r];return `<div class="tg-role">
  <div class="tg-hero"><img class="px tg-spr" src="${spr(r)}" alt="${R.a}"><div><div class="tg-k">${first?'第一次当':'职位'}</div><div class="tg-big">${R.n}</div><div class="s">${R.a} · ${R.tag}</div></div></div>
  <div class="tg-box"><b>🔍 你的情报</b><div>每回合私下看到：${R.intel}</div></div>
  <div class="tg-acts">${R.acts.map(a=>`<div class="tg-act"><span class="ic">${a[0]}</span><div><b>${a[1]}</b><span class="s">${a[2]}</span></div></div>`).join('')}</div>
  <div class="tg-tip">💡 ${R.tip}</div></div>`}
function tipList(T){return `<div class="tg-acts">${T.tips.map(a=>`<div class="tg-act"><span class="ic">${a[0]}</span><div><b>${a[1]}</b><span class="s">${a[2]}</span></div></div>`).join('')}</div>`}
const STEPS=[['crisis','🌪','危机','翻开一张危机卡，马上生效。没解决的旧危机会越来越糟'],['intel','🔍','情报','每个人私下看到自己职位的情报'],['propose','📜','议案','议长提出政策，大家讨论；部长可以要求修正'],['vote','🗳','投票','同时投票，开票后公开谁投了什么；3 票通过'],['action','🔧','行动','每人做 1 件事：参加工程，或用职位能力'],['report','📰','森林日报','看各群体的反应、工程结果和线索']];
function stepPhase(ph){return ({discuss:'propose',project:'action'})[ph]||ph}

const PAGES=[
 {ch:'基础',t:'森林议会',h:()=>`<div class="tg-plaza"><img src="plaza.png" alt="" class="px">${['speaker','sci','infra','fin'].map((r,i)=>`<img class="px tg-ps p${i}" src="${spr(r)}" alt="">`).join('')}</div>
   <p class="tg-lead">四位领袖一起救森林。<br>但其中藏着一只<b class="pur">蛀木虫</b>，偷偷搞破坏。</p>
   <p class="s">开局时系统随机分配职位，三位部长再自己抽阵营。议长一定是好人。</p>`},
 {ch:'基础',t:'两个阵营',h:()=>`<div class="tg-two"><div class="tg-fac keeper"><img src="art/fac_keeper.png" alt=""><b>守林人</b><span>3 位</span><p>撑过危机，让森林变好，再找出蛀木虫。</p></div><div class="tg-fac borer"><img src="art/fac_borer.png" alt=""><b>蛀木虫</b><span>1 位</span><p>装成好人，让森林撑不下去。</p></div></div>
   <p class="s">你抽到什么只有你自己知道。</p>`},
 {ch:'基础',t:'森林的五个数字',h:()=>`<div class="tg-res">${[['资金','gold',6,12,'安抚、工程都要花钱'],['科技','',2,10,'科学官用来支援工程'],['粮食','',6,12,'吃光了全国会乱'],['危机','bad',2,10,'到 10 → 蛀木虫赢'],['稳定','',6,10,'到 0 → 蛀木虫赢']].map(([n,c,v,m,d])=>`<div class="tg-r"><b>${n}</b><span class="cells ${c}">${Array.from({length:m},(_,i)=>`<i class="${i<v?'on':''}"></i>`).join('')}</span><span class="s">${d}</span></div>`).join('')}</div>`},
 {ch:'基础',t:'六个群体',h:()=>`<div class="tg-g6">${G6.map(([id,n],i)=>`<div><img class="px" src="art/g_${id}.png" alt=""><span>${n}</span><em>${['😊','😐','😟','😠','😐','😊'][i]}</em></div>`).join('')}</div>
   <div class="tg-mood"><span>😊 支持</span><span>😐 观望</span><span>😟 担忧</span><span class="bad">😠 抗议</span></div>
   <p class="s">每项政策都有群体开心、有群体不满。<b>抗议</b>的群体每回合让稳定度 −1；两个以上同时抗议会暴动。</p>`},
 {ch:'基础',t:'每回合 6 步',id:'steps',h:ph=>`<div class="tg-steps">${STEPS.map((s,i)=>`<div class="tg-st ${stepPhase(ph)===s[0]?'now':''}"><span class="n">${i+1}</span><span class="ic">${s[1]}</span><div><b>${s[2]}${stepPhase(ph)===s[0]?' <em>← 现在</em>':''}</b><span class="s">${s[3]}</span></div></div>`).join('')}</div>`},
 {ch:'基础',t:'共同工程',h:()=>`<p>危机要靠大家<b>一起出力</b>解决。参加的人各自暗中出一张牌。</p>
   <div class="tg-eq"><span class="d">🎲</span>+<span>人数</span>+<span>加成</span>−<span class="bad">2 × 破坏</span><span class="ge">≥</span><span class="diff">难度</span></div>
   <p class="s">开牌只公开「有几张破坏」，不公开是谁出的。掷出 1 是灾难，危机值 +1。</p>`},
 {ch:'基础',t:'投票与指控',h:()=>`<div class="tg-acts">
   <div class="tg-act"><span class="ic">🗳</span><div><b>投票</b><span class="s">大家同时投，开票后公开。3 票赞成通过；连续两次没过，稳定度 −1</span></div></div>
   <div class="tg-act"><span class="ic">✏</span><div><b>修正案</b><span class="s">部长觉得议案不好，可以提议换一个选项，3 票就改</span></div></div>
   <div class="tg-act"><span class="ic">☝</span><div><b>指控</b><span class="s">整局 1 次。3 票赞成就揭开对方身份；指错了稳定度 −2</span></div></div></div>`},
 {ch:'基础',t:'怎样才算赢',h:()=>`<p class="s">第 4 回合起，每回合结束时检查。守林人要<b>同时</b>做到：</p>
   <div class="tg-win">${['未解决的危机最多 1 个','危机值 ≤ 5，稳定度 ≥ 5','支持率 ≥ 58%','没有群体在抗议或低于 35','平均信任度 ≥ 50'].map(t=>`<div>✔ ${t}</div>`).join('')}</div>
   <p class="s">第 8 回合结束还做不到、危机值到 10、或稳定度到 0 → <b class="pur">蛀木虫赢</b>。</p>`},
 ...['speaker','sci','infra','fin'].map(r=>({ch:'职位',t:ROLE[r].n,role:r,h:()=>roleCard(r)})),
 {ch:'阵营',t:'当守林人',fac:'keeper',h:()=>`<div class="tg-hero"><img class="tg-fimg" src="art/fac_keeper.png" alt=""><div><div class="tg-big">守林人</div><div class="s">救森林，找出叛徒</div></div></div>${tipList(KEEPER)}`},
 {ch:'阵营',t:'当蛀木虫',fac:'borer',h:()=>`<div class="tg-hero"><img class="tg-fimg" src="art/fac_borer.png" alt=""><div><div class="tg-big pur">蛀木虫</div><div class="s">别被发现</div></div></div>${tipList(BORER)}`}];
const CHS=['基础','职位','阵营'];

/* ---------- 教程弹窗 ---------- */
const T={open:false,i:0,ph:null,dir:1,onDone:null};
function host(){let el=$('#tut');if(!el){el=document.createElement('div');el.id='tut';document.body.append(el)}return el}
function draw(){const el=host();if(!T.open){el.innerHTML='';return}
  const p=PAGES[T.i];const last=T.i===PAGES.length-1;
  el.innerHTML=`<div class="tut-ov" data-t="bg"><div class="tut pan" role="dialog" aria-modal="true" aria-label="新手教程">
   <div class="tut-top"><span class="brush tut-h">怎么玩</span><nav>${CHS.map(c=>`<button class="${p.ch===c?'on':''}" data-t="ch" data-v="${c}">${c}</button>`).join('')}</nav><button class="tut-x" data-t="x" aria-label="关闭">✕</button></div>
   <div class="tut-body ${RM?'':(T.dir>0?'in-r':'in-l')}">${p.role||p.fac?'':`<h2 class="t">${p.t}</h2>`}${p.h(T.ph)}</div>
   <div class="tut-foot"><button class="btn sec" data-t="prev" ${T.i?'':'disabled'}>上一页</button>
   <div class="dots">${PAGES.map((q,k)=>`<i class="${k===T.i?'on':''} ${q.ch!==p.ch?'o':''}"></i>`).join('')}</div>
   <button class="btn" data-t="${last?'x':'next'}">${last?(T.onDone?'开始游戏！':'看完了'):'下一页'}</button></div></div></div>`;
  const b=el.querySelector('[data-t="next"],[data-t="x"].btn');b&&b.focus({preventScroll:true})}
function go(i){if(i<0||i>=PAGES.length)return;T.dir=i>T.i?1:-1;T.i=i;sfx('swish');draw()}
function sfx(n){const A=window.CAUDIO;if(A){A.init();A.sfx(n)}}
function open(opt){opt=opt||{};T.open=true;T.ph=opt.phase||null;T.onDone=opt.onDone||null;T.dir=1;
  let i=0;if(opt.page==='steps')i=PAGES.findIndex(p=>p.id==='steps');else if(opt.role)i=PAGES.findIndex(p=>p.role===opt.role);
  T.i=Math.max(0,i);sfx('page');draw()}
function close(){if(!T.open)return;T.open=false;draw();LS.set('ov_tut_done','1');sfx('tick');const f=T.onDone;T.onDone=null;
  const C=window.COUNCIL;if(C&&C.sched)C.sched();if(f)f()}
host().addEventListener('click',e=>{const t=e.target.closest('[data-t]');if(!t)return;const a=t.dataset.t;
  if(a==='bg'&&e.target!==t)return;
  if(a==='x'||a==='bg')close();else if(a==='next')go(T.i+1);else if(a==='prev')go(T.i-1);
  else if(a==='ch')go(PAGES.findIndex(p=>p.ch===t.dataset.v))});
document.addEventListener('keydown',e=>{if(!T.open)return;if(e.key==='Escape')close();else if(e.key==='ArrowRight')go(T.i+1);else if(e.key==='ArrowLeft')go(T.i-1)});
let sx=null;host().addEventListener('touchstart',e=>{sx=e.touches[0].clientX},{passive:true});
host().addEventListener('touchend',e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>50)go(T.i+(dx<0?1:-1))},{passive:true});

/* ---------- 给游戏用的接口 ---------- */
window.CTUT={open,close,isOpen:()=>T.open,roleCard,
  firstEver:()=>!LS.get('ov_tut_done'),
  seenRole:r=>!!LS.get('ov_role_'+r),markRole:r=>LS.set('ov_role_'+r,'1'),
  seenFac:f=>!!LS.get('ov_fac_'+f),markFac:f=>LS.set('ov_fac_'+f,'1'),
  borerTips:()=>tipList(BORER),keeperTips:()=>tipList(KEEPER)};
})();
