/* 心声 · 森林议会 v07 画面 */
(function(){
'use strict';
const D=window.CDATA,E=window.CENGINE;
const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GR=Object.fromEntries(D.GROUPS.map(g=>[g.id,g]));
const RO=Object.fromEntries(D.ROLES.map(r=>[r.id,r]));
const RESN={m:'资金',t:'科技',f:'粮食',c:'危机',s:'稳定'};
const SPR={speaker:'turtle',sci:'owl',infra:'badger',fin:'squirrel'};
const SEATPOS={speaker:[39,49],sci:[61,49],infra:[38.5,66],fin:[61.5,66]};
const BOTN=['阿栗','小橡','老榆','青苔','松针','蘑菇'];
const S=window.COUNCIL={mode:null,G:null,V:null,me:0,U:{tab:'gov',sel:{card:0,opt:null,promise:null,decree:false},acted:{},seen:{},sub:null},busy:false};
/* ---------- 像素字号吸附 ---------- */
function fit(){const dpr=window.devicePixelRatio||1;const f=t=>12*Math.max(1,Math.round(t*dpr/12))/dpr;const r=document.documentElement.style;
  const ph=matchMedia('(max-width:900px)').matches;r.setProperty('--fs',f(ph?15:17)+'px');r.setProperty('--fss',f(ph?12:14)+'px');r.setProperty('--fsT',f(ph?36:48)+'px')}
fit();addEventListener('resize',fit);
/* ---------- 工具 ---------- */
function toast(t){let el=$('.toast');if(!el){el=document.createElement('div');el.className='toast';document.body.append(el)}el.classList.remove('out');el.textContent=t;clearTimeout(toast.t);toast.t=setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),220)},2400)}
document.addEventListener('touchstart',()=>{},{passive:true}); // 让 iPhone 显示按下效果
const spr=(role,dir)=>`../assets/c_${SPR[role]}_${dir||'se'}.png`;
function fxChips(fx){if(!fx)return '';const out=[];
  ['m','t','f','c','s'].forEach(k=>{if(fx[k]){const good=k==='c'?fx[k]<0:fx[k]>0;out.push(`<span class="chip ${good?'up':'dn'}">${RESN[k]} ${fx[k]>0?'+':''}${fx[k]}</span>`)}});
  if(fx.all)out.push(`<span class="chip ${fx.all>0?'up':'dn'}">全体 ${fx.all>0?'+':''}${fx.all}</span>`);
  if(fx.g)for(const g in fx.g)out.push(`<span class="chip ${fx.g[g]>0?'up':'dn'}">${gi(g,'xs')}${GR[g].n.slice(0,2)} ${fx.g[g]>0?'+':''}${fx.g[g]}</span>`);
  if(fx.oth)out.push(`<span class="chip ${fx.oth>0?'up':'dn'}">其他 ${fx.oth>0?'+':''}${fx.oth}</span>`);
  if(fx.trAll)out.push(`<span class="chip ${fx.trAll>0?'up':'dn'}">全体信任 ${fx.trAll>0?'+':''}${fx.trAll}</span>`);
  if(fx.tr)for(const g in fx.tr)out.push(`<span class="chip ${fx.tr[g]>0?'up':'dn'}">${gi(g,'xs')}信任 ${fx.tr[g]>0?'+':''}${fx.tr[g]}</span>`);
  if(fx.noTrade)out.push('<span class="chip dn">贸易中断</span>');if(fx.halfTrust)out.push('<span class="chip dn">信任上升打 5 折</span>');
  return out.join('')}
function laterTxt(L){if(!L)return '';if(L.debt)return '⚠ 两回合后要还 '+L.debt+' 资金';return (L.good?'✨ ':'⚠ ')+(L.in||2)+' 回合后：'+L.txt+(L.cond==='m<3'?'（如果资金 < 3）':'')+(L.chance?'（有一半机会）':'')}
const gi=(id,c)=>`<img class="px gi ${c||''}" src="art/g_${id}.png" alt="${GR[id].a}">`;
const ICO={fire:'fire',smoke:'fire',flood:'flood',drought:'food',food:'food',pest:'food',cold:'quake',quake:'quake',nuke:'quake',sick:'sick',money:'money',trade:'money',info:'info',cyber:'info',protest:'protest',oil:'eco',eco:'eco',good:'eco',war:'war'};
const ci=(ty,c)=>`<img class="px ci ${c||''}" src="art/i_${ICO[ty]||'eco'}.png" alt="">`;
const mood=s=>s>=65?'happy':s>=40?'calm':s>=25?'worry':'angry';
const MOODE={happy:'😊',calm:'😐',worry:'😟',angry:'😠'},MOODT={happy:'支持',calm:'观望',worry:'担忧',angry:'抗议'};
function cells(v,max,cls){let h='';for(let i=0;i<max;i++)h+=`<i class="${i<v?'on':''}"></i>`;return `<span class="cells ${cls||''}">${h}</span>`}
const pname=(V,i)=>esc(V.P[i].name)+(i===V.me?'（你）':'');
const iNeed=V=>V.need&&V.need[V.me];
/* ---------- 发送动作 ---------- */
function send(m){if(S.mode==='client'){S.net.sendIntent(m);return}
  const r=E.act(S.G,S.me,m);if(r){toast(typeof r==='string'?errTxt(r):'不能这样做');return}
  afterChange();}
function errTxt(r){return({'not usable':'现在不能用这张卡','not your turn':'还没轮到你','cannot accuse':'现在不能指控','cannot amend':'现在不能修正','speaker cannot amend':'议长不能修正自己的议案','need group':'先选一个群体','need player':'先选一个人','bad action':'这个行动现在做不了'}[r])||r}
function afterChange(){refresh();schedBots()}
function refresh(){if(S.mode==='client')return render();S.V=E.view(S.G,S.me);if(S.mode==='host')S.net.broadcast();if(S.G.end&&!S.logged){S.logged=1;S.logEvent&&S.logEvent('end',S.mode==='local'?'solo':'online',{win:S.G.end.win,rounds:S.G.end.round})}render()}
function schedBots(){if(S.botT||S.mode==='client')return;if(S.mode==='local'&&window.CTUT&&CTUT.isOpen())return;const G=S.G;if(!G||G.end)return;const s=Object.keys(G.need).map(Number).find(x=>G.P[x].bot);if(s===undefined)return;
  const slow={vote:550,project:650,propose:900,discuss:700,action:600}[G.phase]||380;
  S.botT=setTimeout(()=>{S.botT=null;E.runBots(G,1);refresh();schedBots()},slow)}
/* ---------- 开局 ---------- */
function startSolo(name){
  const names=[name||'你'];const pool=BOTN.slice().sort(()=>Math.random()-.5);for(let i=0;i<3;i++)names.push(pool[i]+'（电脑）');
  S.mode='local';S.me=0;S.G=E.newGame({names,bots:[false,true,true,true]});S.U={tab:'gov',sel:{card:0,opt:null,promise:null,decree:false},acted:{},seen:{},sub:null};
  S.logged=0;$('#title').hidden=true;S.logEvent&&S.logEvent('start','solo',{});refresh();schedBots();
}
window.councilStartSolo=startSolo;
/* ---------- 画面 ---------- */
function render(){const V=S.V;if(!V)return;
  const app=$('#app');app.hidden=false;
  const pk=S.U.tab+'|'+V.phase+'|'+V.round;
  patch(app,hud(V)+stage(V)+side(V));
  if(S.U.pk!==pk){const pn=$('#panel');if(S.U.pk&&pn&&!RM){pn.classList.remove('swap');void pn.offsetWidth;pn.classList.add('swap')}S.U.pk=pk}
  const ovEl=$('#ov'),oh=overlay(V),was=ovEl.querySelector('.ov');
  if(was&&!oh&&!RM){const g=was.cloneNode(true);g.classList.add('ghost');g.removeAttribute('id');g.querySelectorAll('[data-a]').forEach(x=>x.removeAttribute('data-a'));document.body.append(g);setTimeout(()=>g.remove(),260)}
  patch(ovEl,oh);
  try{feel(V)}catch(e){console.error(e)}
  if(V.phase==='roles'&&window.CTUT&&CTUT.firstEver()&&!S.U.tutAuto){S.U.tutAuto=1;setTimeout(()=>CTUT.open({onDone:()=>{S.U.tutHint=1;render()}}),400)}
}
function patch(el,html){if(el._h===html)return;el._h=html;if(window.morphdom){const n=el.cloneNode(false);n.innerHTML=html;morphdom(el,n,{childrenOnly:true,onBeforeElUpdated:(a,b)=>!a.isEqualNode(b)})}else el.innerHTML=html}
function hud(V){const r=V.res;const sup=Math.round(D.GROUPS.reduce((a,g)=>a+V.grp[g.id].sat,0)/6);
  const me=V.P[V.me];
  return `<header class="hud wood"><span class="logo">心声</span><span class="rd">第<b>${V.round||0}</b>/ ${V.K.maxR} 回合</span>
  <span class="meter" data-k="m"><span class="lb">资金</span>${cells(r.m,12,'gold')}<span class="n">${r.m}</span></span>
  <span class="meter" data-k="t"><span class="lb">科技</span>${cells(r.t,10)}<span class="n">${r.t}</span></span>
  <span class="meter" data-k="f"><span class="lb">粮食</span>${cells(r.f,12)}<span class="n">${r.f}</span></span>
  <span class="meter" data-k="c"><span class="lb">危机</span>${cells(r.c,10,'bad')}<span class="n">${r.c}</span></span>
  <span class="meter" data-k="s"><span class="lb">稳定</span>${cells(r.s,10)}<span class="n">${r.s}</span></span>
  <span class="sp"><span class="meter"><span class="lb">支持率</span><span class="n" style="min-width:40px">${sup}%</span></span>
  <span class="tag" style="background:${me.fac==='borer'?'var(--purple)':'var(--good)'}">${RO[me.role].n} · ${me.fac?D.FACTION[me.fac].n:'未抽阵营'}</span>${sndBtns()}</span></header>`}
function sndBtns(){const P=window.CAUDIO?CAUDIO.PREF:{music:1,sfx:1};return `<button class="snd tutb ${S.U.tutHint&&(S.V&&S.V.round||0)<=1?'hint':''}" data-a="tut" title="怎么玩" aria-label="打开新手教程">?</button><button class="snd ${P.music>0?'':'off'}" data-a="tmusic" title="背景音乐" aria-label="背景音乐开关">♪</button><button class="snd ${P.sfx>0?'':'off'}" data-a="tsfx" title="音效" aria-label="音效开关">🔊</button>`}
function stage(V){
  const seats=V.P.map((p,i)=>{const [x,y]=SEATPOS[p.role];const dir=x<50?'se':'sw';const need=V.need&&V.need[i];
    const lv=V.lastVote&&V.lastVote.round===V.round&&['action','project','report','propose'].includes(V.phase)?V.lastVote.votes[i]:undefined;
    const bub=lv===undefined?'':`<span class="bub ${lv?'yes':'no'}" style="animation-delay:${i*.22}s">${lv?'赞成':'反对'}</span>`;
    const facTag=p.fac==='borer'&&(V.exposed||V.end||i===V.me)?'<span class="fac tag" style="background:var(--purple)">蛀木虫</span>':(p.role==='speaker'?'<span class="fac tag" style="background:var(--good)">守林人</span>':'');
    return `<div class="seat ${x<50?'l':'r'} ${i===V.me?'me':''} ${need?'turn':''}" style="left:${x}%;top:${y}%">${bub}${facTag}
      ${need?'<span class="st wait">…</span>':(V.phase!=='end'&&V.round?'<span class="st ok">✓</span>':'')}
      <img class="spr px" src="${spr(p.role,dir)}" alt="${esc(RO[p.role].a)}">
      <span class="plate"><b>${esc(p.name)}</b><span class="rl">${RO[p.role].n}${p.bot?' · 电脑':''}</span></span></div>`}).join('');
  const act=(V.active||[]).map(a=>{const c=E.CR[a.id];return `<div class="cb ${a.age===0?'new':''}">${ci(c.ty,'xs')}<b>${esc(D.CTY[c.ty])}</b> <span class="cn">${esc(c.n)}</span><span class="cd"> · 难度 ${c.diff}${a.age?` · 拖了 ${a.age} 回合`:''}</span></div>`}).join('');
  const clues=(V.clues||[]).filter(c=>c.r===V.round).slice(-3).map(c=>`<div class="clue">🔍 ${esc(c.t)}</div>`).join('');
  const crowd=D.GROUPS.map(g=>{const x=V.grp[g.id],m=mood(x.sat);return `<div class="gp ${m}" data-g="${g.id}" title="${g.n}：满意度 ${x.sat}"><span class="mood">${MOODE[m]}</span>${gi(g.id,'em')}<span class="nm">${g.n}</span><span class="bar"><i style="transform:scaleX(${x.sat/100})"></i></span>${x.tr!=null?`<span class="tr">信任 ${x.tr}</span>`:''}</div>`}).join('');
  return `<main class="stage"><div class="world"><span class="fire"></span>${seats}</div><div class="crisisbar">${act}</div><div class="cluebox">${clues}</div><div class="crowd">${crowd}</div></main>`}
function side(V){const t=S.U.tab;const me=V.P[V.me];const usable=(V.secUse||[]).some(x=>x.ok);
  const tabs=[['gov','议会'],['grp','群众'],['me','我的'+(usable?' ●':'')],['log','记录']].map(([k,n])=>`<button class="${t===k?'on':''}" data-a="tab" data-v="${k}">${n}</button>`).join('');
  let body='';if(t==='gov')body=gov(V);else if(t==='grp')body=grpTab(V);else if(t==='me')body=meTab(V);else body=logTab(V);
  return `<aside class="side"><nav class="tabs">${tabs}</nav><section class="pan" id="panel">${body}</section></aside>`}
const PHN={roles:'分配职位',draw:'抽阵营',reveal:'看身份',crisis:'① 危机',intel:'② 情报',propose:'③ 议案',discuss:'③ 讨论',vote:'④ 投票',action:'⑤ 行动',project:'⑤ 共同工程',report:'⑥ 森林日报',end:'结束'};
function waitingFor(V){const n=Object.keys(V.need||{}).map(Number);if(!n.length)return '';return `<div class="wait s">等待：${n.map(i=>esc(V.P[i].name)).join('、')}</div>`}
function polCard(V,pid,{pick,interactive,cardIdx,rej}){const p=E.PO[pid];
  return `<div class="pcard"><div class="ph"><b>${esc(p.n)}</b><span class="s">${esc(p.ref)}</span></div>${p.o.map((o,i)=>`<button class="op ${pick===i?'on':''} ${rej===i?'rej':''}" ${interactive&&rej!==i?`data-a="pick" data-c="${cardIdx}" data-v="${i}"`:'disabled'}><span class="k">${'ABCD'[i]}</span>${esc(o[0])}${rej===i?'<span class="rejt">刚被否决</span>':''}<br>${fxChips(o[1])}${o[2]?`<span class="later">${esc(laterTxt(o[2]))}</span>`:''}</button>`).join('')}</div>`}
function gov(V){const ph=V.phase,me=V.P[V.me],need=iNeed(V);let h=`<span class="phase">${PHN[ph]||ph}</span>`;
  const pol=V.pol;
  if(ph==='roles'||ph==='draw'||ph==='reveal')return h+`<p>新的一局开始了。看弹出来的卡片。</p>`+waitingFor(V);
  if(ph==='end')return h+`<p>这一局结束了。</p><button class="btn wide" data-a="showend">看结局</button><button class="btn sec wide" data-a="again">再玩一局</button>`;
  if(ph==='crisis'){const c=E.CR[V.cr];return h+`<h2 class="t">${esc(c.n)}</h2><p>${esc(c.forest)}</p><button class="btn wide" data-a="showcrisis">看危机卡</button>${need?'<button class="btn sec wide" data-a="ack">继续</button>':''}`+waitingFor(V)}
  if(ph==='intel'){const mine=(V.priv||[]).filter(x=>x.r===V.round);
    return h+`<h3>你的私人情报</h3>${mine.length?mine.map(x=>`<div class="intel">🔒 ${esc(x.t)}</div>`).join(''):'<p class="s">这回合没有额外情报。</p>'}<p class="s">情报只有你看得到。要不要告诉大家、要不要说真话，由你决定。</p>${secQuick(V)}${need?'<button class="btn wide" data-a="ack">知道了</button>':''}`+waitingFor(V)}
  if(ph==='propose'){
    if(need==='propose'){const sel=S.U.sel;const pc=pol.cards;
      h+=`<h3>你是议长：从两张政策里选一个选项提案${pol.tries===2?'（第二次：要换选项或换卡）':''}</h3>`;
      h+=`<div class="row">${pc.map((pid,i)=>`<button class="btn ${sel.card===i?'':'sec'}" data-a="pcard" data-v="${i}">${esc(E.PO[pid].n)}</button>`).join('')}</div>`;
      const rej=pol.tries===2&&pc[sel.card]===pol.pick?pol.opt:null;if(rej!=null&&sel.opt===rej)sel.opt=null;
      h+=polCard(V,pc[sel.card],{pick:sel.opt,interactive:true,cardIdx:sel.card,rej});
      h+=`<h3>承诺（可不选）：下回合我会照顾…</h3><div class="gsel">${D.GROUPS.map(g=>`<button class="${sel.promise===g.id?'on':''}" data-a="promise" data-v="${g.id}">${gi(g.id,'xs')}${g.n}</button>`).join('')}</div><p class="s">兑现：该群体信任 +10；跳票：信任 −15。</p>`;
      const canDecree=!V.decreeUsed&&!(V.noDecree>=V.round);
      if(canDecree)h+=`<label class="row s"><input type="checkbox" data-a="decree" ${sel.decree?'checked':''}> 发布紧急法令（整局一次：不用投票直接通过，所有群体信任 −5）</label>`;
      h+=`<button class="btn big wide" data-a="propose" ${sel.opt==null?'disabled':''}>${sel.decree?'发布紧急法令':'提出议案'}</button>`;return h}
    return h+`<p>议长正在两张政策卡里挑议案……</p>${pol?pol.cards.map(pid=>polCard(V,pid,{})).join(''):''}`+waitingFor(V)}
  if(ph==='discuss'||ph==='vote'){const p=E.PO[pol.pick];
    h+=`<h3>议案：《${esc(p.n)}》选「${esc(p.o[pol.opt][0])}」${pol.promise?`<br><span class="s">议长承诺下回合照顾 ${gi(pol.promise,'xs')}${GR[pol.promise].n}</span>`:''}</h3>`;
    h+=polCard(V,pol.pick,{pick:pol.opt});
    if(ph==='discuss'){
      h+=`<p class="s">现在是讨论时间：说服大家、怀疑别人。想清楚就按「准备投票」。</p>${secQuick(V)}`;
      if(!pol.amended&&me.role!=='speaker')h+=`<details><summary class="btn sec wide">提出修正（整回合一次）</summary><div class="row">${p.o.map((o,i)=>i===pol.opt?'':`<button class="btn sec" data-a="amend" data-v="${i}">改成 ${'ABCD'[i]}</button>`).join('')}</div></details>`;
      if(!V.accUsed)h+=`<details><summary class="btn pur wide">指控蛀木虫（整局一次）</summary><p class="s">≥ 3 票就揭开身份。指错：稳定度 −2，全体信任 −5。</p><div class="row">${V.P.map((q,i)=>i===V.me?'':`<button class="btn pur" data-a="accuse" data-v="${i}">${esc(q.name)}（${RO[q.role].n}）</button>`).join('')}</div></details>`;
      if(need==='ready')h+=`<button class="btn big wide" data-a="ready">准备投票</button>`;
    }else{
      if(need==='vote')h+=`<p>同时暗投，开票后会公开每个人投什么。需要 ${V.bribe?4:3} 票赞成。</p><div class="votebig"><button class="btn" data-a="vote" data-v="1">赞成</button><button class="btn red" data-a="vote" data-v="0">反对</button></div>`;
      else h+=`<p>你已经投票，等其他人……（${V.votesN||0}/4）</p>`;
    }
    return h+waitingFor(V)}
  if(ph==='action'){const ops=V.opts;
    if(need==='act'&&ops){const sel=S.U.sub||{};
      h+=`<h3>选一个主要行动</h3>`;
      h+=ops.map(o=>`<button class="op ${sel.a===o.a?'on':''}" data-a="opick" data-v="${o.a}" ${o.ok?'':'disabled'}>${esc(o.t)}</button>`).join('');
      const so=ops.find(o=>o.a===sel.a);
      if(so&&so.need==='group')h+=`<div class="gsel">${D.GROUPS.map(g=>`<button class="${sel.g===g.id?'on':''}" data-a="og" data-v="${g.id}">${gi(g.id,'xs')}${g.n}</button>`).join('')}</div>`;
      if(so&&(so.a==='join'||so.a==='tech')&&V.active.length>1)h+=`<p class="s">去处理哪一个危机？</p><div class="gsel">${V.active.map(a=>`<button class="${sel.target===a.id?'on':''}" data-a="ot" data-v="${a.id}">${esc(E.CR[a.id].n)}</button>`).join('')}</div>`;
      if(so&&(so.a==='join'||so.a==='tech')){const c=E.CR[sel.target||V.active[0].id];h+=`<p class="s">难度 ${c.diff}。角色加成：${Object.entries(c.bon).map(([r,v])=>RO[r].n+' +'+v).join('、')||'无'}。每多 1 人参加 +1。</p>`}
      h+=secQuick(V)+`<button class="btn big wide" data-a="doact" ${!so||(so.need==='group'&&!sel.g)?'disabled':''}>确定</button>`;return h}
    const ac=V.acts||{};return h+`<p>每个人正在选行动。</p>${Object.keys(ac).map(i=>`<div class="s">${esc(V.P[i].name)} 已经决定</div>`).join('')}`+waitingFor(V)}
  if(ph==='project'){const mine=(V.projs||[]).find(p=>p.part.includes(V.me));
    h+=(V.projs||[]).map(pr=>`<div class="pcard"><b>工程：${esc(E.CR[pr.target].n)}</b><div class="s">参加：${pr.part.map(i=>esc(V.P[i].name)).join('、')} · 已出牌 ${pr.done}/${pr.part.length} · 难度 ${E.CR[pr.target].diff}</div></div>`).join('');
    if(need==='card'){const sab=me.fac==='borer'&&me.sab>0&&!V.exposed;
      h+=`<h3>暗中出一张牌</h3><p class="s">开牌后只公开「有几张破坏」，不会公开是谁出的。</p>${secQuick(V)}<div class="votebig"><button class="btn" data-a="card" data-v="sup">支持</button>${sab?`<button class="btn pur" data-a="card" data-v="sab">破坏（剩 ${me.sab} 张）</button>`:'<button class="btn sec" disabled>（你没有破坏牌）</button>'}</div>`}
    return h+waitingFor(V)}
  if(ph==='report')return h+`<p>本回合的《森林日报》出刊了。</p><button class="btn wide" data-a="showreport">看森林日报</button>${secQuick(V)}${need?'<button class="btn sec wide" data-a="ack">下一回合</button>':''}`+waitingFor(V);
  return h;
}
function secQuick(V){const u=(V.secUse||[]).filter(x=>x.ok);if(!u.length)return '';return `<div class="intel">🃏 你现在可以用：${u.map(x=>`<button class="btn sec" data-a="tab" data-v="me">${esc(E.SE[x.id].n)}</button>`).join('')}</div>`}
function grpTab(V){const me=V.P[V.me];
  return `<span class="phase">群众</span><p class="s">满意度大家都看得到；真实信任度只有议长看得到。</p>`+D.GROUPS.map(g=>{const x=V.grp[g.id],m=mood(x.sat);return `<div class="sec">${gi(g.id,'lg')}<div style="flex:1"><b>${g.n}（${g.a}）· ${MOODE[m]} ${MOODT[m]}</b><div class="row s">满意度 ${x.sat} ${cells(Math.round(x.sat/10),10,m==='angry'?'bad':(m==='worry'?'gold':''))}</div>${x.tr!=null?`<div class="s">信任度 ${x.tr}</div>`:''}</div></div>`}).join('')+
  `<h3>获胜条件（第 ${V.K.minR} 回合起检查）</h3><ul class="wl">${winList(V)}</ul>`}
function winList(V){const w=V.K.win;const avg=D.GROUPS.reduce((a,g)=>a+V.grp[g.id].sat,0)/6;const mins=Math.min(...D.GROUPS.map(g=>V.grp[g.id].sat));
  const it=[[V.active.length<=w.left&&!V.active.some(a=>E.CR[a.id].swan),'未解决的危机 ≤ '+w.left+'，而且没有黑天鹅'],[V.res.c<=w.c,'危机值 ≤ '+w.c],[V.res.s>=w.s,'稳定度 ≥ '+w.s],[avg>=w.avg,'支持率 ≥ '+w.avg+'%'],[mins>=w.min,'没有群体满意度 < '+w.min],[V.grp.rab.tr==null?null:(D.GROUPS.reduce((a,g)=>a+V.grp[g.id].tr,0)/6>=w.trust),'平均信任度 ≥ '+w.trust+(V.grp.rab.tr==null?'（只有议长知道）':'')],[mins>=25,'没有群体在抗议']];
  return it.map(([ok,t])=>`<li class="${ok?'ok':''}">${esc(t)}</li>`).join('')}
function meTab(V){const me=V.P[V.me];
  let h=`<span class="phase">我的身份</span><div class="row"><img class="px" src="${spr(me.role)}" style="width:64px;height:64px" alt=""><div><b style="font-size:20px">${RO[me.role].n}（${RO[me.role].a}）</b><div class="s">${esc(RO[me.role].d)}</div><button class="linkish" data-a="tutrole">📖 我的职位怎么玩</button></div></div>`;
  if(me.fac)h+=`<div class="sec ${me.fac}"><div><b>${D.FACTION[me.fac].n}</b><span class="s">${esc(D.FACTION[me.fac].d)}</span>${me.fac==='borer'?`<div class="s">破坏牌剩 ${me.sab||0} 张</div>`:''}</div></div>`;
  h+=`<h3>秘密行动卡</h3>`;
  const su=V.secUse||[];if(!su.length)h+='<p class="s">没有了。</p>';
  su.forEach((x,i)=>{const c=E.SE[x.id];const pk=S.U.secPick&&S.U.secPick.i===i?S.U.secPick:null;
    h+=`<div class="sec ${c.side}"><div style="flex:1"><b>${esc(c.n)}</b><span class="s">${esc(c.d)}</span><div class="s">时机：${({any:'危机、情报、讨论、行动阶段',crisis:'危机阶段',intel:'情报阶段',discuss:'讨论阶段',vote:'讨论或投票阶段',action:'行动阶段',project:'参加工程、还没出牌时',report:'森林日报阶段',passive:'被查账时自动生效'})[c.when]}</div>
    ${c.target==='group'&&x.ok?`<div class="gsel">${D.GROUPS.map(g=>`<button class="${pk&&pk.g===g.id?'on':''}" data-a="secg" data-i="${i}" data-v="${g.id}">${gi(g.id,'xs')}${g.n}</button>`).join('')}</div>`:''}
    ${c.target==='player'&&x.ok?`<div class="gsel">${V.P.map((q,j)=>j===V.me?'':`<button class="${pk&&pk.p===j?'on':''}" data-a="secp" data-i="${i}" data-v="${j}">${esc(q.name)}</button>`).join('')}</div>`:''}
    ${x.ok?`<button class="btn" data-a="usesec" data-i="${i}" data-v="${x.id}">使用</button>`:''}</div></div>`});
  if(me.used&&me.used.length)h+=`<p class="s">已经用过：${me.used.map(u=>esc(E.SE[u.id]?E.SE[u.id].n:'')).join('、')}</p>`;
  const pv=(V.priv||[]);if(pv.length)h+=`<h3>我的情报记录</h3>`+pv.slice(-6).map(x=>`<div class="intel s">第 ${x.r} 回合：${esc(x.t)}</div>`).join('');
  return h}
function logTab(V){return `<span class="phase">记录</span><div class="log">${V.log.slice().reverse().map(l=>`<div class="${l.k==='clue'?'clue':''}"><span class="r">R${l.r}</span>${esc(l.t)}</div>`).join('')}</div>`}
/* ---------- 弹窗 ---------- */
function overlay(V){const need=iNeed(V),me=V.P[V.me],U=S.U;
  if(U.modal==='crisis')return ov(crisisCard(V.cr,true));
  if(U.modal==='report'&&V.report)return ov(newspaper(V),'wide');
  if(U.modal==='end'||(V.phase==='end'&&!U.seen.end))return ov(endView(V),'wide');
  if(V.acc&&need==='accvote')return ov(`<div class="pan"><h2 class="t">指控！</h2><p>${pname(V,V.acc.by)} 指控 <b>${pname(V,V.acc.target)}</b> 是蛀木虫。</p><p class="s">≥ 3 票赞成就揭开身份。指错的话稳定度 −2、所有群体信任 −5。</p><div class="votebig"><button class="btn pur" data-a="accvote" data-v="1">赞成揭开</button><button class="btn sec" data-a="accvote" data-v="0">反对</button></div></div>`);
  if(V.amend&&need==='amendvote'){const p=E.PO[V.pol.pick];return ov(`<div class="pan"><h2 class="t">修正案</h2><p>${pname(V,V.amend.by)} 提议把「${esc(p.o[V.pol.opt][0])}」改成「<b>${esc(p.o[V.amend.opt][0])}</b>」</p>${fxChips(p.o[V.amend.opt][1])}<div class="votebig"><button class="btn" data-a="amendvote" data-v="1">赞成修正</button><button class="btn sec" data-a="amendvote" data-v="0">维持原案</button></div></div>`)}
  if(V.phase==='roles')return ov(`<div class="pan">${window.CTUT&&!CTUT.seenRole(me.role)?CTUT.roleCard(me.role,true):`<h2 class="t">你的职位</h2><img class="roleimg px" src="${spr(me.role)}" alt=""><h2 class="t">${RO[me.role].n}</h2><p>${esc(RO[me.role].d)}</p><p class="s"><button class="linkish" data-a="tutrole">📖 看${RO[me.role].n}的完整玩法</button></p>`}<div class="end-fac rolerow">${V.P.map((p,i)=>`<div><img class="px" src="${spr(p.role)}" style="width:40px;height:40px" alt=""><b>${esc(p.name.replace('（电脑）',''))}</b><span class="s">${RO[p.role].n}${p.bot?' · 电脑':''}${i===V.me?' · 你':''}</span></div>`).join('')}</div>${need?'<button class="btn big" data-a="ack">知道了</button>':'<p class="s">等其他人……</p>'}</div>`);
  if(V.phase==='draw'){if(me.role==='speaker')return ov(`<div class="pan"><h2 class="t">你是议长</h2><div class="cards3"><div class="fcard flip"><div class="b"></div><div class="f face-keeper"><img class="facimg" src="art/fac_keeper.png" alt=""><span class="facname">守林人</span><span class="s">议长一定是守林人</span></div></div></div><p>其他三位部长正在抽阵营：2 张守林人、1 张蛀木虫。</p>${waitingFor(V)}</div>`);
    if(need==='draw'){const n=V.facLeft;let c='';for(let i=0;i<n;i++)c+=`<div class="fcard" data-a="draw" data-v="${i}"><div class="b"></div><div class="f"></div></div>`;return ov(`<div class="pan"><h2 class="t">抽一张阵营卡</h2><p>卡背朝上，自己点一张。抽到什么只有你知道。</p><div class="cards3">${c}</div></div>`)}
    return ov(facReveal(me)+waitingFor(V))}
  if(V.phase==='reveal')return ov(facReveal(me)+(window.CTUT&&me.fac&&!CTUT.seenFac(me.fac)?`<div class="pan tg-first" style="margin-top:12px"><h3>第一次当${D.FACTION[me.fac].n}？</h3>${me.fac==='borer'?CTUT.borerTips():CTUT.keeperTips()}</div>`:'')+`<div class="pan" style="margin-top:12px"><h3>你的秘密行动卡</h3>${(V.secUse||[]).map(x=>`<div class="sec ${E.SE[x.id].side}"><div><b>${esc(E.SE[x.id].n)}</b><span class="s">${esc(E.SE[x.id].d)}</span></div></div>`).join('')}${me.fac==='borer'?`<p class="s">你还有 ${me.sab} 张「破坏」，可以在共同工程里暗中出。</p>`:''}${need?'<button class="btn big" data-a="ack">开会！</button>':'<p class="s">等其他人……</p>'}</div>`);
  const held=U.hold&&Date.now()<U.hold;
  if(V.phase==='crisis'&&need&&!U.seen['c'+V.round]&&!held)return ov(crisisCard(V.cr,false,true));
  if(V.phase==='report'&&need&&!U.seen['r'+V.round]&&!held)return ov(newspaper(V,true),'wide');
  return '';
}
const ov=(h,cls)=>`<div class="ov"><button class="ovhelp" data-a="tut" title="怎么玩" aria-label="打开新手教程">?</button><div class="ovc ${cls||''}">${h}</div></div>`;
function facReveal(me){const f=me.fac;if(!f)return '';return `<div class="pan"><h2 class="t">你的阵营</h2><div class="cards3"><div class="fcard flip"><div class="b"></div><div class="f face-${f}"><img class="facimg" src="art/fac_${f}.png" alt=""><span class="facname">${D.FACTION[f].n}</span><span class="s">${f==='borer'?'别被发现':'找出蛀木虫'}</span></div></div></div><p>${esc(D.FACTION[f].d)}</p></div>`}
function crisisCard(id,closeOnly,first){const c=E.CR[id];
  return `<div class="ccard ${c.swan?(c.good?'good':'swan'):''}"><span class="ty">${ci(c.ty,'sm')}${c.swan?(c.good?'意外的好消息':'黑天鹅'):esc(D.CTY[c.ty])}</span>
  <div class="alarm">${c.good?'好消息':'⚠ 紧急危机'}</div>
  <h2 class="ctitle">${esc(c.n)}</h2>
  <p class="forest">${esc(c.forest)}</p>
  <div class="fx"><b>马上发生</b><span>${fxChips(c.imm)||'—'}</span>${c.good?'':`<b>没解决时每回合</b><span>${fxChips(c.per)||'—'}</span><b>解决难度</b><span>${c.diff}（${Object.entries(c.bon).map(([r,v])=>RO[r].n+' +'+v).join('、')||'没有职位加成'}）</span>`}</div>
  <div class="ref">📰 真实参考：${esc(c.ref)}。${esc(c.fact)}<br>💭 ${esc(c.q)}</div>
  <div style="text-align:center;margin-top:12px">${first?'<button class="btn big" data-a="seencrisis">召开议会</button>':'<button class="btn" data-a="close">关闭</button>'}</div></div>`}
function vign(R){const txt=R.sub.join('');if(/抗议|暴动/.test(txt)||R.rows.some(r=>r.mood==='angry'))return 'protest';if((R.proj||[]).some(p=>!p.ok)||R.ev.some(e=>e.k==='famine'||e.k==='debtFail')||R.dSupport<=-5)return 'disaster';if(R.dSupport>=3||(R.proj||[]).some(p=>p.ok))return 'cheer';return 'council'}
function newspaper(V,first){const R=V.report;if(!R)return '';
  const cells6=R.rows.map(r=>{const g=GR[r.g];return `<div class="gcell">${gi(r.g,'em')}<span class="m">${g.n}</span><div class="d ${r.ds>0?'up':(r.ds<0?'dn':'')}">${r.ds>0?'+':''}${r.ds}</div><div class="m">${MOODE[r.mood]} ${MOODT[r.mood]}</div></div>`}).join('');
  const proj=(R.proj||[]).map(p=>`<p>${p.ok?'✅':'❌'} 工程「${esc(E.CR[p.id].n)}」${p.ok?'成功':'失败'}${p.sab?`，发现 ${p.sab} 张破坏牌`:''}</p>`).join('');
  const later=R.ev.filter(e=>e.k==='later').map(e=>`<p>${e.good?'✨':'⚠'} ${esc(e.txt)}：第 ${e.from.round} 回合《${esc(E.PO[e.from.pol].n)}》留下的后果${e.from.no.length&&!e.good?`。${e.from.no.map(i=>esc(V.P[i].name)).join('、')} 当时就警告过`:''}</p>`).join('');
  const clues=(R.clues||[]).map(t=>`<p>🔍 ${esc(t)}</p>`).join('');
  const ds=R.dSupport;
  return `<div class="paper"><div class="mast"><b>森林日报</b><span>第 ${R.round} 回合 · 森林议会出版</span></div>
  ${R.sub.some(x=>/抗议|暴动/.test(x))?'<span class="stamp">号外</span>':''}
  <div class="head">${esc(R.head)}</div>
  <img class="vign" src="art/paper_${vign(R)}.jpg" alt="">
  <div class="subs">${R.sub.map(x=>`<p>· ${esc(x)}</p>`).join('')}${proj}${later}${clues}</div>
  <div class="grid6">${cells6}</div>
  <div class="stats"><span>支持率 <b>${R.support}%</b> ${ds?(ds>0?'▲'+ds:'▼'+(-ds)):''}</span><span>稳定度 ${R.res.s}</span><span>危机值 ${R.res.c}</span><span>资金 ${R.res.m} · 粮食 ${R.res.f} · 科技 ${R.res.t}</span></div>
  ${R.warn.length?`<div class="warn"><b>未来警告</b>${R.warn.map(w=>`<div>· ${esc(w)}</div>`).join('')}</div>`:''}
  <div style="text-align:center;margin-top:12px">${first?'<button class="btn big" data-a="seenreport">读完了</button>':'<button class="btn" data-a="close">关闭</button>'}</div></div>`}
function endView(V){const e=V.end;if(!e)return '';const win=e.win==='keeper';
  const h=V.history||[];const W=300,H=60;const lo=Math.min(30,...h.map(x=>x.avg))-5,hi=Math.max(70,...h.map(x=>x.avg))+5;const yy=v=>H-((v-lo)/(hi-lo))*H;const pts=h.map((x,i)=>`${(i/(Math.max(1,h.length-1)))*W},${yy(x.avg)}`).join(' ');const goal=yy(V.K.win.avg);
  return `<div class="pan"><h2 class="t" style="font-size:40px">${win?'🌿 守林人获胜':'🐛 蛀木虫获胜'}</h2><p>${esc(e.why)}</p>
  <div class="end-fac rolerow">${V.P.map((p,i)=>`<div class="${p.fac==='borer'?'borer':''}"><img class="px" src="${spr(p.role)}" style="width:44px;height:44px" alt=""><b>${esc(p.name.replace('（电脑）',''))}</b><span class="s">${RO[p.role].n}${p.bot?' · 电脑':''}${i===V.me?' · 你':''}</span><b class="fn">${p.fac?D.FACTION[p.fac].n:''}</b></div>`).join('')}</div>
  ${h.length>1?`<h3>支持率走势</h3><svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${goal}" y2="${goal}" stroke="#5fbf4a" stroke-width="2" stroke-dasharray="6 4"/><polyline fill="none" stroke="#3b2414" stroke-width="3" points="${pts}"/></svg><p class="s">虚线是获胜门槛 ${V.K.win.avg}%</p>`:''}
  <h3>获胜条件</h3><ul class="wl">${winList(V)}</ul>
  <div class="row" style="justify-content:center"><button class="btn big" data-a="again">再玩一局</button><button class="btn sec" data-a="close">看记录</button></div></div>`}
/* ---------- 手感：声音 + 动画（比较前后两帧，推断刚刚发生了什么） ---------- */
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const FB={tr:0,raf:0};
function shake(a){if(RM)return;FB.tr=Math.min(1,FB.tr+a);if(FB.raf)return;let last=performance.now(),k=0;const run=now=>{const dt=(now-last)/1000;last=now;FB.tr=Math.max(0,FB.tr-1.5*dt);k+=dt*30;const q=FB.tr*FB.tr,el=$('#app');
  if(el)el.style.transform=q>0?`translate(${(10*q*Math.sin(k*1.7)).toFixed(1)}px,${(7*q*Math.sin(k*2.3)).toFixed(1)}px)`:'';
  if(FB.tr>0)FB.raf=requestAnimationFrame(run);else{FB.raf=0;if(el)el.style.transform=''}};FB.raf=requestAnimationFrame(run)}
function floatAt(el,text,cls){if(!el)return;const r=el.getBoundingClientRect();const d=document.createElement('div');d.className='floater '+(cls||'');d.textContent=text;d.style.left=(r.left+r.width/2)+'px';d.style.top=(r.top+4)+'px';document.body.append(d);setTimeout(()=>d.remove(),1500)}
function jolt(el,cls){if(!el||RM)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),700)}
function banner(t,cls){if(RM)return;const old=$('.banner');if(old)old.remove();const d=document.createElement('div');d.className='banner '+(cls||'');d.innerHTML=`<span>${esc(t)}</span>`;document.body.append(d);setTimeout(()=>d.remove(),1500)}
function diceShow(roll,total,diff,ok,name){const old=$('.dicebox');if(old)old.remove();const d=document.createElement('div');d.className='dicebox';
  d.innerHTML=`<div class="dname">${esc(name)}</div><div class="die">${RM?roll:'?'}</div><div class="dsum">合计 ${total} / 需要 ${diff}</div><div class="dres ${ok?'ok':'no'}">${ok?'成功！':'失败'}</div>`;document.body.append(d);
  if(!RM){let n=0;const die=d.querySelector('.die');const it=setInterval(()=>{die.textContent=1+Math.floor(Math.random()*6);if(++n>9){clearInterval(it);die.textContent=roll;die.classList.add('land')}},60)}
  setTimeout(()=>d.classList.add('out'),2300);setTimeout(()=>d.remove(),2700)}
const PHB={intel:'② 情报',propose:'③ 议案',discuss:'③ 讨论',vote:'④ 投票',action:'⑤ 行动',project:'⑤ 共同工程',report:'⑥ 森林日报'};
let PV=null;
function hold(ms){const U=S.U;U.hold=Math.max(U.hold||0,Date.now()+ms);clearTimeout(hold.t);hold.t=setTimeout(()=>{render()},U.hold-Date.now()+30)}
function feel(V){const A=window.CAUDIO;const snd=(n,d)=>A&&A.sfx(n,d);
  // 配乐
  if(A){let th='council';if(V.end)th=V.end.win==='keeper'?'dawn':'night';else if(V.res.c>=6||V.res.s<=3||D.GROUPS.filter(g=>V.grp[g.id].sat<25).length>=2||V.round>=7)th='tension';A.setTheme(th)}
  const P=PV;PV={phase:V.phase,round:V.round,res:Object.assign({},V.res),grp:Object.fromEntries(D.GROUPS.map(g=>[g.id,V.grp[g.id].sat])),logs:V.log.map(l=>l.r+'|'+l.t),need:!!(V.need&&V.need[V.me]),end:!!V.end,exposed:V.exposed};
  if(!P)return;
  // 新的记录
  const lastKey=P.logs[P.logs.length-1];let i=V.log.length-1;const fresh=[];
  while(i>=0&&(V.log[i].r+'|'+V.log[i].t)!==lastKey){fresh.unshift(V.log[i]);i--}
  if(i<0)fresh.length=0;
  let delay=0;
  fresh.forEach(l=>{
    if(l.k==='vote'&&V.lastVote){const v=V.lastVote;[0,1,2,3].forEach(s=>snd(v.votes[s]?'stampY':'stampN',.22*s));delay=.95;snd(v.pass?'pass':'fail',delay);if(v.pass)snd('gavel',delay+.35)}
    else if(l.k==='vote')snd('gavel');
    else if(l.k==='proj'){const m=l.t.match(/工程「(.+?)」.*破坏牌 (\d) 张，掷出 (\d)，合计 (-?\d+) \/ 需要 (\d+) → (成功|灾难|失败)/);
      if(m){const ok=m[6]==='成功';snd('dice',delay);setTimeout(()=>diceShow(+m[3],+m[4],+m[5],ok,m[1]),delay*1000);hold(delay*1000+2700);if(+m[2]>0)snd('sab',delay+.7);snd(ok?'win':'bad',delay+.8);if(!ok)setTimeout(()=>shake(m[6]==='灾难'?.7:.4),900);delay+=1.2}}
    else if(l.k==='accuse'){if(/指控成立/.test(l.t)){snd('reveal');shake(.8);banner('蛀木虫现形！','purple')}else if(/指控错了/.test(l.t)){snd('bad');shake(.5)}else if(/全体投票/.test(l.t)){snd('accuse');banner('指控！','red')}}
    else if(l.k==='clue')snd('clue',delay);
    else if(l.k==='later'){snd(/✨/.test(l.t)?'goodnews':'bad',delay);if(!/✨/.test(l.t))shake(.35)}
  });
  // 阶段转换
  if(V.phase!==P.phase){
    if(V.phase==='crisis'&&V.round!==P.round){const c=E.CR[V.cr];if(!RM){banner('第 '+V.round+' 回合');hold(1100)}if(c.good)snd('goodnews',.5);else{snd(c.swan?'swan':'crisis',.45);setTimeout(()=>shake(c.swan?.9:.55),450)}}
    else if(V.phase==='report'){const w=Math.max(delay,(S.U.hold||0)>Date.now()?(S.U.hold-Date.now())/1000:0);snd('page',w);snd('ink',w+.2)}
    else if(PHB[V.phase]&&!(V.phase==='propose'&&P.phase==='vote')){banner(PHB[V.phase]);snd('swish',delay)}
    if(V.phase==='reveal')snd('card');
    if(V.phase==='end'){const win=V.end.win==='keeper';snd(win?'win':'lose',.2);banner(win?'守林人获胜':'蛀木虫获胜',win?'':'purple');if(!win)shake(.6)}
  }
  // 轮到我
  if(!P.need&&PV.need&&V.phase!=='end')snd('hint',delay+.1);
  // 资源浮字
  ['m','t','f','c','s'].forEach(k=>{const d=V.res[k]-P.res[k];if(!d)return;const el=document.querySelector(`.meter[data-k="${k}"]`);const good=k==='c'?d<0:d>0;
    setTimeout(()=>{floatAt(el,(d>0?'+':'')+d,good?'up':'dn');jolt(el,'bump')},delay*1000)});
  if(V.res.m>P.res.m)snd('coin',delay);
  // 群众反应
  let sum=0;D.GROUPS.forEach(g=>{const d=V.grp[g.id].sat-P.grp[g.id];if(!d)return;sum+=d;const el=document.querySelector(`.gp[data-g="${g.id}"]`);setTimeout(()=>{floatAt(el,(d>0?'+':'')+d,d>0?'up':'dn');jolt(el,d>0?'hop':'sag')},delay*1000+150)});
  if(sum>=10)snd('cheer',delay+.2);else if(sum<=-10)snd('boo',delay+.2);
}
/* ---------- 点击 ---------- */
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t||t.disabled)return;const a=t.dataset.a,v=t.dataset.v;const V=S.V;const U=S.U;
  const A=window.CAUDIO;if(A){A.init();A.sfx(['pick','og','ot','promise','secg','secp','opick','pcard'].includes(a)?'sel':(a==='draw'?'flip':(a==='tab'?'swish':'tick')))}
  switch(a){
    case 'tmusic':if(A){A.setPref('music',A.PREF.music>0?0:.7);render()}break;
    case 'tsfx':if(A){A.setPref('sfx',A.PREF.sfx>0?0:.8);render()}break;
    case 'tab':U.tab=v;render();break;
    case 'ack':if(window.CTUT&&V){const me=V.P[V.me];if(V.phase==='roles')CTUT.markRole(me.role);if(V.phase==='reveal'&&me.fac)CTUT.markFac(me.fac)}send({t:'ack'});break;
    case 'tut':if(window.CTUT)CTUT.open({page:V?'steps':null,phase:V&&V.phase});break;
    case 'tutrole':if(window.CTUT&&V)CTUT.open({role:V.P[V.me].role});break;
    case 'draw':if(t.classList.contains('flip'))break;t.classList.add('flip');setTimeout(()=>send({t:'draw',i:+v}),650);break;
    case 'seencrisis':U.seen['c'+V.round]=1;render();break;
    case 'seenreport':U.seen['r'+V.round]=1;render();break;
    case 'showcrisis':U.modal='crisis';render();break;
    case 'showreport':U.modal='report';render();break;
    case 'showend':U.modal='end';render();break;
    case 'close':U.modal=null;if(V.phase==='end')U.seen.end=1;render();break;
    case 'pcard':U.sel.card=+v;U.sel.opt=null;render();break;
    case 'pick':U.sel.card=+t.dataset.c;U.sel.opt=+v;render();break;
    case 'promise':U.sel.promise=U.sel.promise===v?null:v;render();break;
    case 'decree':U.sel.decree=t.checked;render();break;
    case 'propose':send({t:'propose',card:U.sel.card,opt:U.sel.opt,promise:U.sel.promise,decree:U.sel.decree});U.sel={card:0,opt:null,promise:null,decree:false};break;
    case 'ready':send({t:'ready'});break;
    case 'amend':send({t:'amend',opt:+v});break;
    case 'accuse':send({t:'accuse',target:+v});break;
    case 'accvote':send({t:'accvote',yes:v==='1'});break;
    case 'amendvote':send({t:'amendvote',yes:v==='1'});break;
    case 'vote':send({t:'vote',yes:v==='1'});break;
    case 'opick':U.sub={a:v,target:V.active&&V.active[0]&&V.active[0].id};render();break;
    case 'og':U.sub.g=v;render();break;
    case 'ot':U.sub.target=v;render();break;
    case 'doact':send(Object.assign({t:'act'},U.sub));U.sub=null;break;
    case 'card':send({t:'card',card:v});break;
    case 'secg':U.secPick={i:+t.dataset.i,g:v};render();break;
    case 'secp':U.secPick={i:+t.dataset.i,p:+v};render();break;
    case 'usesec':{const c=E.SE[v];const pk=U.secPick&&U.secPick.i===+t.dataset.i?U.secPick:{};if(c.target==='group'&&!pk.g)return toast('先选一个群体');if(c.target==='player'&&pk.p==null)return toast('先选一个人');send({t:'secret',id:v,g:pk.g,p:pk.p});U.secPick=null;toast('已使用「'+c.n+'」');break}
    case 'again':if(S.mode==='local'){startSolo(S.G.P[0].name)}else location.reload();break;
    case 'solo':startSolo(($('#pn')&&$('#pn').value.trim())||'你');break;
  }});
S.render=render;S.refreshNow=refresh;S.sched=schedBots;
window.councilRender=render;window.councilRefresh=refresh;window.councilSched=schedBots;window.councilSend=send;
})();
