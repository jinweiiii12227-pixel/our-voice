/* 心声 · 森林议会 v07 规则引擎（浏览器和 node 模拟共用） */
(function(root){
'use strict';
const D=root.CDATA||(typeof require!=='undefined'?require('./data.js'):null);
const GK=D.GROUPS.map(g=>g.id);
const CR=Object.fromEntries(D.CRISES.map(c=>[c.id,c]));
const PO=Object.fromEntries(D.POLICIES.map(p=>[p.id,p]));
const SE=Object.fromEntries(D.SECRETS.map(s=>[s.id,s]));
const P0={start:{m:6,t:2,f:6,c:2,s:6},sat:55,trust:55,maxR:8,minR:4,sab:3,
  win:{c:5,s:5,avg:58,min:35,trust:50,left:1},protest:25,riot:2,calm:8,eat:0,thanks:6,thanksAll:2,solveC:1,famineS:-1,famineG:-6,decreeTrust:-5,
  diffAdj:0,promiseOk:10,promiseBad:-15,streakBad:-5,streakGood:5};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const MAX={m:12,t:10,f:12,c:10,s:10};
function rnd(G){G.seed=(G.seed+0x6D2B79F5)|0;let t=G.seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}
const ri=(G,n)=>Math.floor(rnd(G)*n);
function shuf(G,a){for(let i=a.length-1;i>0;i--){const j=ri(G,i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const d6=G=>1+ri(G,6);
const roleSeat=(G,r)=>G.P.findIndex(p=>p.role===r);
const nm=(G,i)=>G.P[i].name;
const rn=r=>D.ROLES.find(x=>x.id===r).n;
const gn=g=>D.GROUPS.find(x=>x.id===g).n;
function log(G,t,k){G.log.push({r:G.round,t,k:k||''});if(G.log.length>400)G.log.shift()}
function priv(G,s,t){(G.priv[s]=G.priv[s]||[]).push({r:G.round,t})}

function newGame(o){
  o=o||{};const P=Object.assign({},P0,o.params||{});P.win=Object.assign({},P0.win,(o.params||{}).win||{});P.start=Object.assign({},P0.start,(o.params||{}).start||{});
  const G={v:7,seed:(o.seed>>>0)||((Math.random()*2**31)|0),K:P,round:0,phase:'roles',need:{},log:[],priv:{},clues:[],
    res:Object.assign({},P.start),grp:{},active:[],pending:[],debts:[],voteLog:[],decreeUsed:false,accUsed:false,exposed:false,
    end:null,rd:null,report:null,history:[],halfTrust:0,noTrade:0,noDecree:0,promise:null,lastPromise:null,sus:{}};
  GK.forEach(g=>G.grp[g]={sat:P.sat,tr:P.trust,h:[]});
  const roles=shuf(G,D.ROLES.map(r=>r.id));
  const names=o.names||['你','电脑 A','电脑 B','电脑 C'];const bots=o.bots||[false,true,true,true];
  G.P=[0,1,2,3].map(i=>({seat:i,name:names[i]||('玩家'+(i+1)),bot:!!bots[i],role:roles[i],fac:null,sec:[],used:[],sab:0,last:null}));
  G.cdeck=shuf(G,D.CRISES.map(c=>c.id));
  // 黑天鹅不放在第一张
  while(CR[G.cdeck[0]].swan)G.cdeck.push(G.cdeck.shift());
  G.pdeck=shuf(G,D.POLICIES.map(p=>p.id));
  G.facDeck=shuf(G,['keeper','keeper','borer']);
  const sp=roleSeat(G,'speaker');G.P[sp].fac='keeper';
  log(G,'职位已经随机分配：'+G.P.map(p=>p.name+' 是'+rn(p.role)).join('、'),'sys');
  G.phase='roles';G.need={};G.P.forEach(p=>G.need[p.seat]='ack');
  return G;
}
/* ---------- 效果 ---------- */
function addRd(G,g,k,v){if(!G.rd)return;G.rd[g]=G.rd[g]||{s:0,t:0};G.rd[g][k]+=v}
function satAdd(G,g,v){const x=G.grp[g];let d=v;if(d>0&&x.tr<40)d=Math.round(d/2);const n=clamp(x.sat+d,0,100);addRd(G,g,'s',n-x.sat);x.sat=n}
function trAdd(G,g,v){const x=G.grp[g];let d=v;if(d>0&&G.halfTrust>=G.round)d=Math.round(d/2);const n=clamp(x.tr+d,0,100);addRd(G,g,'t',n-x.tr);x.tr=n}
function resAdd(G,k,v){const o=G.res[k];G.res[k]=clamp(o+v,0,MAX[k]);G.rres&&(G.rres[k]=(G.rres[k]||0)+(G.res[k]-o))}
function applyFx(G,fx){if(!fx)return;
  ['m','t','f','c','s'].forEach(k=>{if(fx[k])resAdd(G,k,fx[k])});
  const touched={};
  if(fx.g)for(const g in fx.g){satAdd(G,g,fx.g[g]);touched[g]=1}
  if(fx.oth)GK.forEach(g=>{if(!touched[g])satAdd(G,g,fx.oth)});
  if(fx.all)GK.forEach(g=>satAdd(G,g,fx.all));
  if(fx.tr)for(const g in fx.tr)trAdd(G,g,fx.tr[g]);
  if(fx.trAll)GK.forEach(g=>trAdd(G,g,fx.trAll));
  if(fx.halfTrust)G.halfTrust=Math.max(G.halfTrust,G.round+1);
  if(fx.noTrade)G.noTrade=G.round+1;
  checkLose(G);
}
function checkLose(G){if(G.end)return;if(G.res.c>=10)endGame(G,'borer','危机值到了 10，森林撑不住了。');else if(G.res.s<=0)endGame(G,'borer','稳定度归零，议会垮台了。')}
function endGame(G,w,why){G.end={win:w,why,round:G.round};G.phase='end';G.need={};log(G,(w==='keeper'?'🌿 守林人获胜：':'🐛 蛀木虫获胜：')+why,'end')}
const avgSat=G=>GK.reduce((a,g)=>a+G.grp[g].sat,0)/GK.length;
const avgTr=G=>GK.reduce((a,g)=>a+G.grp[g].tr,0)/GK.length;
function winState(G){const w=G.K.win,r=G.res;const mins=Math.min(...GK.map(g=>G.grp[g].sat));
  const items=[
    {k:'crisis',ok:G.active.length<=w.left&&!G.active.some(a=>CR[a.id].swan),t:w.left?('未解决的危机 ≤ '+w.left+'，而且没有黑天鹅'):'没有未解决的危机'},
    {k:'c',ok:r.c<=w.c,t:'危机值 ≤ '+w.c},
    {k:'s',ok:r.s>=w.s,t:'稳定度 ≥ '+w.s},
    {k:'avg',ok:avgSat(G)>=w.avg,t:'支持率 ≥ '+w.avg+'%'},
    {k:'min',ok:mins>=w.min,t:'没有群体满意度 < '+w.min},
    {k:'tr',ok:avgTr(G)>=w.trust,t:'平均信任度 ≥ '+w.trust},
    {k:'pr',ok:GK.every(g=>G.grp[g].sat>=G.K.protest),t:'没有群体在抗议'}];
  return{ok:items.every(i=>i.ok),items}}
/* ---------- 回合流程 ---------- */
function startRound(G){
  G.round++;G.rd={};G.rres={};G.roundEv=[];G.pol=null;G.votes=null;G.acts=null;G.proj=null;G.projs=null;G.projRes=null;G.acc=null;G.amend=null;G.bribe=false;G.shield=false;G.delayed=null;G.repair=false;G.sharedNext=false;G.volunteer=0;G.tamper=0;
  // 危机阶段
  const id=G.cdeck.shift();G.cr=id;const c=CR[id];
  log(G,'第 '+G.round+' 回合 · 危机：'+c.n,'crisis');
  applyFx(G,Object.assign({},c.imm,{noTrade:c.imm.noTrade}));
  if(!c.good)G.active.push({id,age:0});
  G.roundEv.push({k:'crisis',id});
  if(G.end)return;
  G.phase='crisis';G.need=allNeed(G,'ack');
}
function persist(G){ // 旧危机恶化
  if(G.repair){log(G,'🔍 有人连夜抢修，旧危机这回合没有恶化','clue');return}
  G.active.forEach(a=>{if(a.age>=1){const c=CR[a.id];applyFx(G,c.per);if(c.per.halfTrust)G.halfTrust=Math.max(G.halfTrust,G.round);G.roundEv.push({k:'persist',id:a.id})}});
}
function toIntel(G){
  persist(G);if(G.end)return;
  G.phase='intel';G.priv={};
  const sp=roleSeat(G,'speaker'),sc=roleSeat(G,'sci'),inf=roleSeat(G,'infra'),fi=roleSeat(G,'fin');
  priv(G,sp,'各群体的真实信任度：'+GK.map(g=>gn(g)+' '+G.grp[g].tr).join('、'));
  const nx=G.cdeck[0];priv(G,sc,nx?('下一张危机是：「'+CR[nx].n+'」（'+D.CTY[CR[nx].ty]+'）'):'危机卡已经抽完了');
  priv(G,inf,G.pending.length?('之后会爆发的后果：'+G.pending.map(p=>'第 '+p.at+' 回合「'+p.txt+'」').join('、')):'目前没有排队中的后果');
  if(G.noTrade>=G.round)priv(G,fi,'这回合不能对外贸易（贸易中断）');
  else{const offers=[{give:{m:2},get:{f:3},t:'用 2 资金换 3 粮食'},{give:{f:2},get:{m:3},t:'用 2 粮食换 3 资金'},{give:{m:3},get:{t:2},t:'用 3 资金换 2 科技'},{give:{t:1},get:{m:3},t:'用 1 科技换 3 资金'}];
    G.offer=offers[ri(G,offers.length)];priv(G,fi,'邻国交易机会：'+G.offer.t+'（行动阶段可以选「贸易」）')}
  G.need=allNeed(G,'ack');
}
function toPropose(G){
  G.phase='propose';
  if(G.pdeck.length<2)G.pdeck=G.pdeck.concat(shuf(G,D.POLICIES.map(p=>p.id).filter(id=>!G.pdeck.includes(id))));
  G.pol={cards:[G.pdeck.shift(),G.pdeck.shift()],pick:null,opt:null,promise:null,tries:1,amended:false,decree:false};
  const sp=roleSeat(G,'speaker');G.need={};G.need[sp]='propose';
}
function toDiscuss(G){G.phase='discuss';G.need=allNeed(G,'ready')}
function toVote(G){G.phase='vote';G.votes={};G.need=allNeed(G,'vote')}
function resolveVote(G){
  const yes=Object.values(G.votes).filter(v=>v).length;const need=G.bribe?4:3;const pass=yes>=need;
  const rec={round:G.round,pol:G.pol.pick,opt:G.pol.opt,votes:Object.assign({},G.votes),pass,try:G.pol.tries,need};G.voteLog.push(rec);
  G.lastVote=rec;
  log(G,'投票：'+G.P.map(p=>p.name+(G.votes[p.seat]?' 赞成':' 反对')).join('、')+' → '+(pass?'通过':'没通过')+(G.bribe?'（这回合要 4 票）':''),'vote');
  if(pass){passPolicy(G);toAction(G);return}
  if(G.pol.tries<2){G.pol.tries++;G.phase='propose';G.need={};G.need[roleSeat(G,'speaker')]='propose';log(G,'议长可以再提一次','sys');return}
  // 议会瘫痪
  if(G.shield)log(G,'🔍 议会紧急延会：议会瘫痪，但这回合不扣稳定度','clue');else{resAdd(G,'s',-1);checkLose(G)}
  log(G,'两次都没通过：议会瘫痪，这回合没有政策','vote');G.pol.none=true;G.roundEv.push({k:'paralysis'});
  if(G.end)return;toAction(G);
}
function passPolicy(G){
  const p=PO[G.pol.pick],o=p.o[G.pol.opt];
  log(G,'通过政策《'+p.n+'》：'+o[0],'policy');
  applyFx(G,o[1]);G.pol.passed=true;G.roundEv.push({k:'policy',id:p.id,opt:G.pol.opt});
  if(o[2]){const L=o[2];const at=G.round+(L.in||2);
    if(L.debt)G.debts.push({at,amt:L.debt,txt:'借款到期'});
    else G.pending.push({at,fx:L.fx,txt:L.txt,cond:L.cond,chance:L.chance,good:L.good,from:{round:G.round,pol:p.id,opt:G.pol.opt,no:G.P.filter(x=>G.votes&&G.votes[x.seat]===false).map(x=>x.seat)}})}
}
function toAction(G){G.phase='action';G.acts={};G.need=allNeed(G,'act')}
function actionOptions(G,s){
  const r=G.P[s].role,o=[];const hasC=G.active.length>0;
  if(hasC)o.push({a:'join',t:'参加共同工程'});
  if(r==='speaker'){o.push({a:'calm',t:'安抚群体（花 1 资金，满意度 +'+G.K.calm+'）',need:'group',ok:G.res.m>=1});o.push({a:'hear',t:'公听会（免费，指定群体信任度 +6）',need:'group'})}
  if(r==='sci'){o.push({a:'research',t:'研究（掷骰 ≥ 3：科技 +2）'});if(hasC)o.push({a:'tech',t:'技术支援工程（花 1 科技，工程 +2）',ok:G.res.t>=1})}
  if(r==='infra'){o.push({a:'grow',t:'增产（掷骰 ≥ 3：粮食 +3）'})}
  if(r==='fin'){o.push({a:'tax',t:'征税（资金 +3，工人和居民满意度 −3）'});o.push({a:'loan',t:'借贷（资金 +5，两回合后还 7）'});
    if(G.offer&&G.noTrade<G.round)o.push({a:'trade',t:'贸易：'+G.offer.t,ok:Object.keys(G.offer.give).every(k=>G.res[k]>=G.offer.give[k])})}
  return o.map(x=>Object.assign({ok:true},x));
}
function doActions(G){
  const projs={};
  G.P.forEach(p=>{const A=G.acts[p.seat];if(!A)return;
    if(G.delayed===p.seat){log(G,'🔍 '+p.name+' 的命令被耽误了','clue');return}
    const r=p.role;
    switch(A.a){
      case 'join':case 'tech':{const tid=G.active.some(a=>a.id===A.target)?A.target:(G.active[0]&&G.active[0].id);if(!tid)break;const c=CR[tid];
        const pr=projs[tid]=projs[tid]||{target:tid,part:[],cards:{},bonus:0,vol:0,tam:0};pr.part.push(p.seat);
        if(A.a==='tech'&&G.res.t>=1){resAdd(G,'t',-1);pr.bonus+=2}
        else if(c.bon[r]){let ok=true;if(r==='sci'){ok=G.res.t>=1;if(ok)resAdd(G,'t',-1)}if(r==='fin'){ok=G.res.m>=2;if(ok)resAdd(G,'m',-2)}if(ok)pr.bonus+=c.bon[r]}
        break}
      case 'calm':if(G.res.m>=1&&A.g){resAdd(G,'m',-1);satAdd(G,A.g,G.K.calm);log(G,p.name+' 去安抚了'+gn(A.g),'act')}break;
      case 'hear':if(A.g){trAdd(G,A.g,6);log(G,p.name+' 为'+gn(A.g)+'开了公听会','act')}break;
      case 'research':{const x=d6(G);if(x>=3){resAdd(G,'t',2);log(G,p.name+' 研究成功（掷出 '+x+'）：科技 +2','act')}else log(G,p.name+' 研究失败（掷出 '+x+'）','act');break}
      case 'grow':{const x=d6(G);if(x>=3){resAdd(G,'f',3);log(G,p.name+' 增产成功（掷出 '+x+'）：粮食 +3','act')}else log(G,p.name+' 增产失败（掷出 '+x+'）','act');break}
      case 'tax':resAdd(G,'m',3);satAdd(G,'rab',-3);satAdd(G,'hog',-3);log(G,p.name+' 征税：资金 +3（工人和居民 −3）','act');break;
      case 'loan':resAdd(G,'m',5);G.debts.push({at:G.round+2,amt:7,txt:'借贷到期'});log(G,p.name+' 借贷：资金 +5（第 '+(G.round+2)+' 回合要还 7）','act');break;
      case 'trade':if(G.offer&&Object.keys(G.offer.give).every(k=>G.res[k]>=G.offer.give[k])){for(const k in G.offer.give)resAdd(G,k,-G.offer.give[k]);for(const k in G.offer.get)resAdd(G,k,G.offer.get[k]);log(G,p.name+' 完成贸易：'+G.offer.t,'act')}break;
    }});
  checkLose(G);if(G.end)return;
  G.projs=Object.values(projs);G.proj=null;
  G.active.forEach(a=>{if(!projs[a.id])log(G,'没有人处理「'+CR[a.id].n+'」，它会继续恶化','proj')});
  if(G.projs.length){G.phase='project';G.need={};G.projs.forEach(pr=>pr.part.forEach(s=>G.need[s]='card'))}
  else toReport(G);
}
const projOf=(G,s)=>G.projs&&G.projs.find(pr=>pr.part.includes(s));
function resolveProject(G){
  G.projRes=[];
  G.projs.forEach(pr=>{const c=CR[pr.target];const sab=Object.values(pr.cards).filter(x=>x==='sab').length;
    G.P.forEach(p=>{if(pr.cards[p.seat])p.last={round:G.round,card:pr.cards[p.seat]}});
    const roll=d6(G);const mood=(avgTr(G)>=60?1:0)-(GK.some(g=>G.grp[g].sat<G.K.protest)?1:0);
    const total=roll+pr.part.length+pr.bonus+pr.vol+mood-2*sab-pr.tam;const diff=c.diff+G.K.diffAdj;
    const ok=roll!==1&&total>=diff;
    pr.res={roll,sab,total,diff,ok,cat:roll===1,mood,vol:pr.vol,tam:pr.tam,n:pr.part.length,bonus:pr.bonus};G.projRes.push({id:pr.target,ok,sab,part:pr.part.slice()});
    log(G,'工程「'+c.n+'」：'+pr.part.map(x=>nm(G,x)).join('、')+' 参加，破坏牌 '+sab+' 张，掷出 '+roll+'，合计 '+total+' / 需要 '+diff+' → '+(ok?'成功，危机解决！':(roll===1?'灾难性失败！危机值 +1':'失败')),'proj');
    if(pr.tam)log(G,'🔍 工程数据有异常','clue');
    if(ok){G.active=G.active.filter(a=>a.id!==pr.target);G.roundEv.push({k:'solved',id:pr.target});
      const hurt=c.imm.g?Object.keys(c.imm.g):[];hurt.forEach(g=>satAdd(G,g,G.K.thanks));if(G.K.solveC)resAdd(G,'c',-G.K.solveC);GK.forEach(g=>satAdd(G,g,G.K.thanksAll))}
    else if(roll===1){resAdd(G,'c',1);checkLose(G)}
    botSuspectProject(G,pr,sab)});
  if(G.end)return;toReport(G);
}
function toReport(G){
  G.phase='report';
  const ev=[];
  // 承诺
  if(G.lastPromise&&G.lastPromise.round===G.round-1){const g=G.lastPromise.g;const d=(G.rd[g]&&G.rd[g].s)||0;
    if(G.pol&&G.pol.passed&&d>=5){trAdd(G,g,G.K.promiseOk);ev.push({k:'promiseOk',g})}else{trAdd(G,g,G.K.promiseBad);ev.push({k:'promiseBad',g})}}
  if(G.pol&&G.pol.promise&&G.pol.passed)G.lastPromise={round:G.round,g:G.pol.promise};else if(G.pol&&G.pol.promise)G.lastPromise={round:G.round,g:G.pol.promise};
  // 排队的后果
  G.pending.filter(p=>p.at===G.round).forEach(p=>{let fire=true;if(p.cond==='m<3')fire=G.res.m<3;if(p.chance)fire=rnd(G)<p.chance;
    if(fire){applyFx(G,p.fx);ev.push({k:'later',txt:p.txt,from:p.from,good:p.good});log(G,(p.good?'✨ ':'⚠ ')+'第 '+p.from.round+' 回合《'+PO[p.from.pol].n+'》的后果：'+p.txt+(p.from.no.length&&!p.good?'。'+p.from.no.map(s=>nm(G,s)).join('、')+' 当时投了反对票，早就警告过':''),'later')}});
  G.pending=G.pending.filter(p=>p.at>G.round);
  // 债务
  G.debts.filter(d=>d.at===G.round).forEach(d=>{if(G.res.m>=d.amt){resAdd(G,'m',-d.amt);ev.push({k:'debtPaid',amt:d.amt})}else{G.res.m=0;resAdd(G,'s',-2);ev.push({k:'debtFail',amt:d.amt});log(G,'⚠ 还不起借款：资金归零，稳定度 −2','later')}});
  G.debts=G.debts.filter(d=>d.at>G.round);
  // 粮食
  if(G.K.eat)resAdd(G,'f',-G.K.eat);if(G.res.f<=0){resAdd(G,'s',G.K.famineS);satAdd(G,'cow',G.K.famineG);satAdd(G,'hog',G.K.famineG);ev.push({k:'famine'});log(G,'⚠ 粮仓空了：稳定度 '+G.K.famineS+'，农民和居民不满','later')}
  // 政治记忆：连续升降
  GK.forEach(g=>{const d=(G.rd[g]&&G.rd[g].s)||0;const h=G.grp[g].h;h.push(d);if(h.length>3)h.shift();
    if(h.length>=2&&h[h.length-1]<0&&h[h.length-2]<0){trAdd(G,g,G.K.streakBad);ev.push({k:'again',g})}
    else if(h.length>=2&&h[h.length-1]>0&&h[h.length-2]>0){trAdd(G,g,G.K.streakGood)}});
  // 抗议
  const prot=GK.filter(g=>G.grp[g].sat<G.K.protest);
  if(prot.length){resAdd(G,'s',-prot.length);ev.push({k:'protest',gs:prot})}
  if(prot.length>=G.K.riot){resAdd(G,'c',2);G.noDecree=G.round+1;ev.push({k:'riot'});log(G,'⚠ 全国暴动：危机值 +2','later')}
  checkLose(G);
  G.report=buildReport(G,ev);G.history.push({round:G.round,res:Object.assign({},G.res),avg:Math.round(avgSat(G)),tr:Math.round(avgTr(G))});
  if(G.end)return;
  G.need=allNeed(G,'ack');
}
function afterReport(G){
  if(G.round>=G.K.minR){const w=winState(G);if(w.ok)return endGame(G,'keeper','救了国家，也赢得了民心。')}
  if(G.round>=G.K.maxR)return endGame(G,'borer','第 '+G.K.maxR+' 回合结束，森林撑过去了，但大家已经不相信议会。');
  if(!G.cdeck.length)G.cdeck=shuf(G,D.CRISES.map(c=>c.id).filter(id=>!G.active.some(a=>a.id===id)));
  G.active.forEach(a=>a.age++);
  startRound(G);
}
/* ---------- 森林日报 ---------- */
const MOOD=s=>s>=65?'happy':s>=40?'calm':s>=25?'worry':'angry';
const MOODT={happy:'支持',calm:'观望',worry:'担忧',angry:'抗议'};
function buildReport(G,ev){
  const pol=G.pol&&G.pol.passed?PO[G.pol.pick]:null;const opt=pol?pol.o[G.pol.opt][0]:null;
  const rows=GK.map(g=>{const x=G.grp[g],d=G.rd[g]||{s:0,t:0};return{g,sat:x.sat,ds:d.s,dt:d.t,mood:MOOD(x.sat)}});
  const best=rows.slice().sort((a,b)=>b.ds-a.ds)[0],worst=rows.slice().sort((a,b)=>a.ds-b.ds)[0];
  let head;if(pol)head='议会通过《'+pol.n+'》：'+opt;else if(G.pol&&G.pol.none)head='议会吵翻天，这回合什么都没通过';else head='议会今天没有新政策';
  const sub=[];
  if(best&&best.ds>=5)sub.push(D.GROUPS.find(x=>x.id===best.g).n+'公开表示支持');
  if(worst&&worst.ds<=-5)sub.push(D.GROUPS.find(x=>x.id===worst.g).n+(G.grp[worst.g].sat<G.K.protest?'走上街头抗议':'强烈不满'));
  ev.forEach(e=>{if(e.k==='promiseOk')sub.push('议长兑现了对'+gn(e.g)+'的承诺');if(e.k==='promiseBad')sub.push(gn(e.g)+'：「议长答应过我们的！」');if(e.k==='again')sub.push(gn(e.g)+'：「又是我们？」');if(e.k==='riot')sub.push('多个群体同时抗议，演变成全国暴动')});
  const warn=[];G.pending.forEach(p=>{if(!p.good)warn.push('《'+PO[p.from.pol].n+'》可能在第 '+p.at+' 回合带来「'+p.txt+'」')});G.debts.forEach(d=>warn.push('第 '+d.at+' 回合要还 '+d.amt+' 资金'));
  if(G.active.length)warn.push('还有 '+G.active.length+' 个危机没解决，每回合继续恶化');
  const prev=G.history.length?G.history[G.history.length-1]:null;
  return{round:G.round,head,sub,rows,ev,support:Math.round(avgSat(G)),dSupport:prev?Math.round(avgSat(G))-prev.avg:0,res:Object.assign({},G.res),dres:Object.assign({},G.rres),warn,crisis:G.cr,proj:(G.projRes||[]).slice(),clues:G.clues.filter(c=>c.r===G.round).map(c=>c.t)};
}
/* ---------- 输入 ---------- */
function allNeed(G,k){const n={};G.P.forEach(p=>n[p.seat]=k);return n}
function act(G,s,m){
  if(G.end&&m.t!=='noop')return 'ended';
  const P=G.P[s];if(!P)return 'bad seat';
  if(m.t==='secret')return useSecret(G,s,m);
  if(m.t==='accuse')return accuse(G,s,m.target);
  if(m.t==='amend')return amend(G,s,m.opt);
  const need=G.need[s];if(!need)return 'not your turn';
  if(G.acc&&m.t!=='accvote')return 'accusation pending';
  if(G.amend&&m.t!=='amendvote')return 'amend pending';
  switch(G.phase){
    case 'roles':if(m.t!=='ack')return 'bad';delete G.need[s];if(empty(G)){G.phase='draw';G.need={};G.P.forEach(p=>{if(p.role!=='speaker')G.need[p.seat]='draw'})}return null;
    case 'draw':{if(m.t!=='draw')return 'bad';const left=G.facDeck.length;const i=clamp(m.i|0,0,left-1);P.fac=G.facDeck.splice(i,1)[0];delete G.need[s];
      if(empty(G))dealSecrets(G);return null}
    case 'reveal':if(m.t!=='ack')return 'bad';delete G.need[s];if(empty(G))startRound(G);return null;
    case 'crisis':if(m.t!=='ack')return 'bad';delete G.need[s];if(empty(G))toIntel(G);return null;
    case 'intel':if(m.t!=='ack')return 'bad';delete G.need[s];if(empty(G))toPropose(G);return null;
    case 'propose':{if(m.t!=='propose')return 'bad';const pk=G.pol.cards[m.card|0];if(!pk)return 'bad card';const op=m.opt|0;if(op<0||op>3)return 'bad opt';
      if(G.pol.tries===2&&G.pol.pick===pk&&G.pol.opt===op)return '第二次要换一个选项或换一张卡';
      G.pol.pick=pk;G.pol.opt=op;G.pol.promise=GK.includes(m.promise)?m.promise:null;
      if(m.decree&&!G.decreeUsed&&G.noDecree<G.round){G.decreeUsed=true;G.pol.decree=true;log(G,'议长发布紧急法令：《'+PO[pk].n+'》'+PO[pk].o[op][0]+'（不投票，直接通过；所有群体信任度 '+G.K.decreeTrust+'）','vote');GK.forEach(g=>trAdd(G,g,G.K.decreeTrust));G.votes={};passPolicy(G);if(!G.end)toAction(G);return null}
      log(G,'议长提案：《'+PO[pk].n+'》'+PO[pk].o[op][0]+(G.pol.promise?'，并承诺下回合照顾'+gn(G.pol.promise):''),'propose');
      toDiscuss(G);return null}
    case 'discuss':if(m.t!=='ready')return 'bad';delete G.need[s];if(empty(G))toVote(G);return null;
    case 'vote':if(m.t!=='vote')return 'bad';G.votes[s]=!!m.yes;delete G.need[s];if(empty(G))resolveVote(G);return null;
    case 'action':{if(m.t!=='act')return 'bad';const ops=actionOptions(G,s);const op=ops.find(x=>x.a===m.a);if(!op||!op.ok)return 'bad action';
      if(op.need==='group'&&!GK.includes(m.g))return 'need group';G.acts[s]={a:m.a,g:m.g,target:m.target};delete G.need[s];if(empty(G))doActions(G);return null}
    case 'project':{if(m.t!=='card')return 'bad';const pr=projOf(G,s);if(!pr)return 'bad';let c=m.card==='sab'?'sab':'sup';if(c==='sab'){if(P.fac!=='borer'||P.sab<=0||G.exposed)c='sup';else P.sab--}
      pr.cards[s]=c;delete G.need[s];if(empty(G))resolveProject(G);return null}
    case 'report':if(m.t!=='ack')return 'bad';delete G.need[s];if(empty(G))afterReport(G);return null;
  }
  return 'bad phase';
}
const empty=G=>Object.keys(G.need).length===0;
function dealSecrets(G){
  const kd=shuf(G,D.KEEPER_DECK.slice()),bd=shuf(G,D.BORER_DECK.slice());
  G.P.forEach(p=>{p.sec=p.fac==='borer'?[bd.pop(),bd.pop()]:[kd.pop(),kd.pop()];if(p.fac==='borer')p.sab=G.K.sab});
  G.phase='reveal';G.need=allNeed(G,'ack');log(G,'阵营已经抽好。每个人拿到 2 张秘密行动卡。','sys');
}
function secretUsable(G,s,id){const c=SE[id];const P=G.P[s];if(!P.sec.includes(id)||G.end)return false;if(P.fac==='borer'&&G.exposed)return false;if(G.acc||G.amend)return false;
  const ph=G.phase;switch(c.when){case 'any':return['intel','discuss','action','crisis'].includes(ph);case 'crisis':return ph==='crisis';case 'intel':return ph==='intel';case 'discuss':return ph==='discuss';case 'vote':return ph==='discuss'||ph==='vote';case 'action':return ph==='action';case 'project':return ph==='project'&&!!projOf(G,s)&&!(projOf(G,s).cards[s]);case 'report':return ph==='report'&&!G.reportUsed;case 'passive':return false}return false}
function clue(G,t){G.clues.push({r:G.round,t});log(G,'🔍 '+t,'clue')}
function useSecret(G,s,m){const id=m.id;if(!secretUsable(G,s,id))return 'not usable';const c=SE[id],P=G.P[s];
  if(c.target==='group'&&!GK.includes(m.g))return 'need group';if(c.target==='player'&&(!(m.p>=0&&m.p<4)||m.p===s))return 'need player';
  P.sec.splice(P.sec.indexOf(id),1);P.used.push({id,round:G.round});
  switch(id){
    case 'aid':resAdd(G,'m',2);break;
    case 'embezzle':resAdd(G,'m',-2);break;
    case 'volunteer':{const pr=projOf(G,s);if(pr)pr.vol+=2;break}
    case 'tamper':{const pr=projOf(G,s);if(pr)pr.tam+=3;break}
    case 'speech':satAdd(G,m.g,10);reportRefresh(G);break;
    case 'incite':satAdd(G,m.g,-12);reportRefresh(G);break;
    case 'rumor':trAdd(G,m.g,-10);reportRefresh(G);break;
    case 'share':{const nx=G.cdeck[0];log(G,'下一张危机提早曝光：「'+(nx?CR[nx].n:'没有了')+'」','clue');break}
    case 'repair':G.repair=true;break;
    case 'shield':G.shield=true;break;
    case 'bribe':G.bribe=true;break;
    case 'delay':G.delayed=m.p;break;
    case 'fakeintel':if(G.cdeck.length>=2){const a=CR[G.cdeck[0]],b=CR[G.cdeck[1]];const worse=(b.diff||0)>(a.diff||0);if(worse)[G.cdeck[0],G.cdeck[1]]=[G.cdeck[1],G.cdeck[0]];priv(G,s,'你偷看了：「'+a.n+'」和「'+b.n+'」，'+(worse?'把较糟的换到了最上面':'最上面那张已经比较糟'))}break;
    case 'audit':{const T=G.P[m.p];let shown=T.last;let who=T;const fr=T.sec.indexOf('frame');
      if(fr>=0&&T.fac==='borer'&&!G.exposed){T.sec.splice(fr,1);T.used.push({id:'frame',round:G.round});const others=G.P.filter(x=>x.seat!==T.seat&&x.seat!==s&&x.last);const o=others.length?others[ri(G,others.length)]:null;shown=o?{round:o.last.round,card:'sab'}:{round:G.round,card:'sup'}}
      priv(G,s,'查账结果：'+who.name+(shown?' 在第 '+shown.round+' 回合的工程出了「'+(shown.card==='sab'?'破坏':'支持')+'」':' 还没参加过工程'));G.auditSeen=G.auditSeen||[];G.auditSeen.push({by:s,t:m.p,card:shown&&shown.card});break}
    case 'tip':priv(G,s,G.P[m.p].name+' 还有 '+G.P[m.p].sec.length+' 张没用的秘密卡');break;
  }
  if(c.when==='report')G.reportUsed=false;
  if(c.clue){let t=c.clue;if(id==='speech')t='有人去慰问了'+gn(m.g);if(id==='delay')t=G.P[m.p].name+' 的命令可能被耽误了';clue(G,t)}
  checkLose(G);return null}
function reportRefresh(G){if(G.phase==='report'&&G.report){const keep=G.report.ev;G.report=buildReport(G,keep)}}
function accuse(G,s,t){if(G.accUsed||G.phase!=='discuss'||G.acc||G.amend)return 'cannot accuse';if(!(t>=0&&t<4)||t===s)return 'bad target';
  G.accUsed=true;G.acc={by:s,target:t,votes:{}};G.accNeedBak=G.need;G.need=allNeed(G,'accvote');log(G,nm(G,s)+' 指控 '+nm(G,t)+' 是蛀木虫！全体投票','accuse');return null}
function accVote(G,s,yes){G.acc.votes[s]=!!yes;delete G.need[s];if(!empty(G))return null;
  const y=Object.values(G.acc.votes).filter(v=>v).length;const T=G.P[G.acc.target];
  if(y>=3){if(T.fac==='borer'){G.exposed=true;T.sab=0;T.sec=[];resAdd(G,'s',1);log(G,'指控成立！'+T.name+' 就是蛀木虫。他的秘密卡和破坏牌全部作废，稳定度 +1','accuse');G.acc.res='hit'}
    else{resAdd(G,'s',-2);GK.forEach(g=>trAdd(G,g,-5));log(G,'指控错了！'+T.name+' 是守林人。稳定度 −2，所有群体信任度 −5','accuse');G.acc.res='miss';G.P[G.acc.target].cleared=true}}
  else{log(G,'指控没过半（'+y+' 票赞成），没有揭开身份','accuse');G.acc.res='fail'}
  G.lastAcc=G.acc;G.acc=null;G.need=G.accNeedBak;checkLose(G);return null}
function amend(G,s,opt){if(G.phase!=='discuss'||G.pol.amended||G.acc||G.amend)return 'cannot amend';const P=G.P[s];if(P.role==='speaker')return 'speaker cannot amend';opt|=0;if(opt<0||opt>3||opt===G.pol.opt)return 'bad opt';
  G.pol.amended=true;G.amend={by:s,opt,votes:{}};G.amendNeedBak=G.need;G.need=allNeed(G,'amendvote');log(G,nm(G,s)+' 提出修正：改成「'+PO[G.pol.pick].o[opt][0]+'」','propose');return null}
function amendVote(G,s,yes){G.amend.votes[s]=!!yes;delete G.need[s];if(!empty(G))return null;const y=Object.values(G.amend.votes).filter(v=>v).length;
  if(y>=3){G.pol.opt=G.amend.opt;log(G,'修正通过（'+y+' 票）：议案改成「'+PO[G.pol.pick].o[G.pol.opt][0]+'」','propose')}else log(G,'修正没过（'+y+' 票赞成），维持原案','propose');
  G.amend=null;G.need=allNeed(G,'ready');return null}
const _act=act;
function act2(G,s,m){let r;if(m&&m.t==='accvote'&&G.acc&&G.need[s]==='accvote')r=accVote(G,s,m.yes);else if(m&&m.t==='amendvote'&&G.amend&&G.need[s]==='amendvote')r=amendVote(G,s,m.yes);else r=_act(G,s,m);if(G.end){G.phase='end';G.need={}}return r}

/* ---------- 电脑玩家 ---------- */
function fxScore(G,fx,w){if(!fx)return 0;let v=0;const r=G.res;
  const rv={m:r.m<4?1.4:0.8,t:0.9,f:r.f<4?1.6:0.9,c:-(r.c>=6?3.2:2.2),s:r.s<=4?3.2:2.2};
  ['m','t','f','c','s'].forEach(k=>{if(fx[k])v+=fx[k]*rv[k]});
  const gw=g=>{const s=G.grp[g].sat;return 0.06+Math.max(0,(62-s))/90};
  const touched={};if(fx.g)for(const g in fx.g){v+=fx.g[g]*gw(g);touched[g]=1}
  if(fx.oth)GK.forEach(g=>{if(!touched[g])v+=fx.oth*gw(g)});
  if(fx.all)GK.forEach(g=>v+=fx.all*gw(g));
  if(fx.trAll)v+=fx.trAll*0.12*6*(avgTr(G)<52?1.4:1);
  if(fx.tr)for(const g in fx.tr)v+=fx.tr[g]*0.12;
  return v*(w||1)}
function optScore(G,pid,i){const o=PO[pid].o[i];let v=fxScore(G,o[1]);if(o[2]){if(o[2].debt)v-=o[2].debt*0.9;else v+=fxScore(G,o[2].fx,o[2].good?0.8:(o[2].chance?0.4:0.7))}return v}
function bestOpt(G,cards){let b=null;cards.forEach((pid,ci)=>PO[pid].o.forEach((o,i)=>{const v=optScore(G,pid,i);if(!b||v>b.v)b={ci,pid,i,v}}));return b}
function sus(G,o){return G.sus[o]=G.sus[o]||[0,0,0,0]}
function botSuspectProject(G,pr,sab){if(!sab)return;G.P.forEach(o=>{if(!o.bot)return;const S=sus(G,o.seat);const cand=pr.part.filter(x=>x!==o.seat&&G.P[x].role!=='speaker'&&!G.P[x].cleared);if(!cand.length)return;cand.forEach(x=>S[x]+=sab*1.0/cand.length)})}
function botVoteSus(G){const v=G.lastVote;if(!v)return;const sc=optScore(G,v.pol,v.opt);G.P.forEach(o=>{if(!o.bot)return;const S=sus(G,o.seat);G.P.forEach(x=>{if(x.seat===o.seat||x.role==='speaker')return;if(v.votes[x.seat]===false&&sc>2)S[x.seat]+=0.35;if(v.votes[x.seat]===true&&sc<-2)S[x.seat]+=0.2})})}
function botStep(G,s){
  const P=G.P[s],need=G.need[s],borer=P.fac==='borer'&&!G.exposed&&!G.K.passive;
  // 秘密卡
  const trySec=(id,extra)=>{if(P.sec.includes(id)&&secretUsable(G,s,id)){act2(G,s,Object.assign({t:'secret',id},extra||{}));return true}return false};
  const low=GK.slice().sort((a,b)=>G.grp[a].sat-G.grp[b].sat)[0];
  if(!borer){
    if(G.res.m<=3)trySec('aid');
    if(G.phase==='crisis'&&G.active.length>=2)trySec('repair');
    if(G.phase==='discuss'&&G.round>=2){const S=sus(G,s);const t=S.indexOf(Math.max(...S));if(S[t]>0.3&&t!==s)trySec('audit',{p:t})||trySec('tip',{p:t})}
  }else{
    if(G.phase==='action'&&G.round>=2&&rnd(G)<.5){const inf=roleSeat(G,'infra');if(inf!==s)trySec('delay',{p:inf})}
    if(G.phase==='intel'&&rnd(G)<.5)trySec('fakeintel');
    if(['intel','discuss','action'].includes(G.phase)&&G.round>=2&&rnd(G)<.35)trySec('embezzle');
  }
  if(G.end||!G.need[s])return;
  if(G.acc&&need==='accvote'){const S=sus(G,s);const t=G.acc.target;let y;if(borer)y=t!==s;else{const top=S.indexOf(Math.max(...S));y=(top===t&&S[t]>0.4)||(G.auditSeen||[]).some(a=>a.by===s&&a.t===t&&a.card==='sab')}
    act2(G,s,{t:'accvote',yes:y});return}
  if(G.amend&&need==='amendvote'){const a=optScore(G,G.pol.pick,G.amend.opt),b=optScore(G,G.pol.pick,G.pol.opt);act2(G,s,{t:'amendvote',yes:borer?(a<b):(a>b+0.5)});return}
  switch(G.phase){
    case 'roles':case 'reveal':case 'crisis':case 'intel':act2(G,s,{t:'ack'});return;
    case 'draw':act2(G,s,{t:'draw',i:ri(G,G.facDeck.length)});return;
    case 'report':if(!borer&&G.grp[low].sat<40)trySec('speech',{g:low});if(borer){const best=GK.slice().sort((a,b)=>G.grp[a].sat-G.grp[b].sat)[0];if(G.grp[best].sat<45&&rnd(G)<.6)trySec('incite',{g:best});else if(rnd(G)<.4)trySec('rumor',{g:best})}
      if(G.need[s])act2(G,s,{t:'ack'});return;
    case 'propose':{const b=bestOpt(G,G.pol.cards);let ci=b.ci,i=b.i;if(G.pol.tries===2&&G.pol.pick===b.pid&&G.pol.opt===b.i){let alt=null;G.pol.cards.forEach((pid,c2)=>PO[pid].o.forEach((o,j)=>{if(pid===b.pid&&j===b.i)return;const v=optScore(G,pid,j);if(!alt||v>alt.v)alt={ci:c2,i:j,v}}));ci=alt.ci;i=alt.i}
      const pid=G.pol.cards[ci];const fx=PO[pid].o[i][1];const helps=fx.g&&fx.g[low]>=5||fx.all>=3;
      const decree=!G.decreeUsed&&G.pol.tries===2&&G.res.s<=3;
      act2(G,s,{t:'propose',card:ci,opt:i,promise:rnd(G)<.5?low:null,decree});return}
    case 'discuss':{botVoteSus(G);
      if(!G.accUsed&&G.round>=3){const S=sus(G,s);const t=S.indexOf(Math.max(...S));const audited=(G.auditSeen||[]).find(a=>a.by===s&&a.card==='sab');
        if(!borer&&(audited||S[t]>=1.3)){const tt=audited?audited.t:t;if(tt!==s&&G.P[tt].role!=='speaker'){act2(G,s,{t:'accuse',target:tt});return}}}
      if(!G.pol.amended&&P.role!=='speaker'){const cur=optScore(G,G.pol.pick,G.pol.opt);let b=null;PO[G.pol.pick].o.forEach((o,j)=>{if(j===G.pol.opt)return;const v=optScore(G,G.pol.pick,j);if(!b||v>b.v)b={j,v}});
        if(!borer&&b&&b.v>cur+5){act2(G,s,{t:'amend',opt:b.j});return}}
      if(borer&&rnd(G)<.25){const sc=optScore(G,G.pol.pick,G.pol.opt);if(sc>3)trySec('bribe')}
      if(G.need[s]==='ready')act2(G,s,{t:'ready'});return}
    case 'vote':{const sc=optScore(G,G.pol.pick,G.pol.opt);let y;
      if(borer)y=sc>3?rnd(G)<.5:(sc<0?true:rnd(G)<.75);else y=sc>-2.5||G.pol.tries===2&&sc>-6;
      if(!borer&&G.res.s<=2&&G.pol.tries===2)trySec('shield');
      act2(G,s,{t:'vote',yes:y});return}
    case 'action':{const ops=actionOptions(G,s).filter(o=>o.ok);const has=a=>ops.find(o=>o.a===a);let pick=null;
      const c=G.active.length?CR[G.active[0].id]:null;
      if(P.role==='infra'&&G.res.f<=3)pick={a:'grow'};
      if(!pick&&P.role==='fin'&&G.res.m<=2)pick={a:has('trade')&&G.offer&&G.offer.get.m?'trade':'tax'};
      if(!pick&&c&&has('join')){if(P.role==='sci'&&has('tech')&&G.res.t>=2)pick={a:'tech'};else if(P.role==='fin'&&!(c.bon.fin)&&G.res.m<3)pick={a:has('trade')?'trade':'tax'};else pick={a:'join'}}
      if(!pick){if(P.role==='speaker')pick=has('calm')&&G.res.m>=3?{a:'calm',g:low}:{a:'hear',g:GK.slice().sort((a,b)=>G.grp[a].tr-G.grp[b].tr)[0]};else if(P.role==='sci')pick={a:'research'};else if(P.role==='infra')pick={a:'grow'};else pick=has('trade')&&G.res.m>=3?{a:'trade'}:{a:G.res.m<4?'tax':(has('trade')?'trade':'tax')}}
      if(!has(pick.a))pick={a:ops[0].a,g:low};
      if(P.role==='speaker'&&G.active.length>1&&has('join'))pick={a:'join'};
      if(pick.a==='join'||pick.a==='tech'){const cnt={};G.active.forEach(a=>cnt[a.id]=0);Object.values(G.acts).forEach(A=>{if(A.target in cnt)cnt[A.target]++});
        const cand=G.active.slice(0,3).map(a=>a.id);const need=id=>CR[id].diff-(3.5+cnt[id]+(CR[id].bon[P.role]||0));pick.target=cand.sort((x,y)=>{const nx=cnt[x]>=3?-9:need(x),ny=cnt[y]>=3?-9:need(y);return ny-nx})[0]}
      act2(G,s,Object.assign({t:'act'},pick));return}
    case 'project':{if(!borer)trySec('volunteer');let card='sup';const pr=projOf(G,s);
      if(borer&&P.sab>0){const c=CR[pr.target];const est=3.5+pr.part.length+pr.bonus+pr.vol;const close=est>=c.diff-1;const late=G.round>=3;
        if(close&&rnd(G)<(late?.75:.5))card='sab'}
      if(borer&&card==='sup'&&rnd(G)<.6)trySec('tamper');
      act2(G,s,{t:'card',card});return}
  }
}
function runBots(G,limit){let n=0;limit=limit||2000;while(!G.end&&n<limit){const s=Object.keys(G.need).map(Number).find(x=>G.P[x].bot);if(s===undefined)break;botStep(G,s);n++}return n}
/* ---------- 各自看得到的资料 ---------- */
function view(G,s){
  const V=JSON.parse(JSON.stringify(G));const me=V.P[s];
  delete V.cdeck;delete V.pdeck;delete V.facDeck;delete V.sus;delete V.seed;delete V.offer;delete V.auditSeen;delete V.accNeedBak;delete V.amendNeedBak;
  V.cdeckN=G.cdeck.length;V.facLeft=G.facDeck?G.facDeck.length:0;
  V.priv=G.priv[s]||[];
  if(G.P[s].role!=='infra')delete V.pending;
  if(G.P[s].role!=='speaker'&&!G.end)GK.forEach(g=>{V.grp[g].tr=null});
  V.P.forEach((p,i)=>{if(i!==s){if(!G.end&&!(G.exposed&&p.fac==='borer')&&!(p.role==='speaker'))p.fac=null;p.secN=p.sec.length;p.sec=[];p.used=p.used.map(u=>({round:u.round}));p.sab=null;p.last=null}});
  if(V.projs)V.projs.forEach(pr=>{const c=pr.cards;pr.cards={};Object.keys(c).forEach(k=>pr.cards[k]=+k===s?c[k]:'?');pr.done=Object.keys(c).length});
  if(V.votes&&G.phase==='vote'){const mine=V.votes[s];V.votesN=Object.keys(V.votes).length;V.votes={};if(mine!==undefined)V.votes[s]=mine}
  if(V.acc){const mine=V.acc.votes[s];V.acc.votesN=Object.keys(V.acc.votes).length;V.acc.votes={};if(mine!==undefined)V.acc.votes[s]=mine}
  if(V.amend){const mine=V.amend.votes[s];V.amend.votesN=Object.keys(V.amend.votes).length;V.amend.votes={};if(mine!==undefined)V.amend.votes[s]=mine}
  V.me=s;V.opts=G.phase==='action'&&G.need[s]?actionOptions(G,s):null;
  V.secUse=(G.P[s].sec||[]).map(id=>({id,ok:secretUsable(G,s,id)}));
  return V;
}
const E={newGame,act:act2,runBots,view,winState,actionOptions,optScore,avgSat,avgTr,MOOD,MOODT,P0,CR,PO,SE,GK};
if(typeof module!=='undefined'&&module.exports)module.exports=E;else root.CENGINE=E;
})(this);
