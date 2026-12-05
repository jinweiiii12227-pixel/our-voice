/* 心声 · 森林议会：登录门 + 联机（Supabase Realtime 转发，每个人的资料用 ECDH + AES-GCM 加密，旁人收不到也解不开） */
(function(){
'use strict';
const C=window.COUNCIL,E=window.CENGINE;const $=s=>document.querySelector(s);
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CFG=window.OV_AUTH;const A={sb:null,user:null,acc:null,ready:false};C.auth=A;
const toast=t=>{let el=$('.toast');if(!el){el=document.createElement('div');el.className='toast';document.body.append(el)}el.textContent=t;clearTimeout(toast.t);toast.t=setTimeout(()=>el.remove(),2600)};
/* ---------- 登录 ---------- */
async function authInit(){
  if(!CFG||!window.supabase){A.ready=true;A.off=true;menu();return}
  A.sb=window.supabase.createClient(CFG.url,CFG.key,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
  try{const {data}=await A.sb.auth.getSession();A.user=data.session&&data.session.user||null;
    if(A.user){const r=await A.sb.rpc('my_access');if(r.error)throw r.error;A.acc=r.data}}
  catch(e){A.err=String(e.message||e)}
  A.ready=true;menu();
  if(A.user&&A.acc&&A.acc.ok){setInterval(()=>A.sb.rpc('heartbeat',{p_activity:C.mode?('森林议会 '+(C.mode==='local'?'单人':'联机')):'森林议会 大厅'}).then(()=>{},()=>{}),120000)}
}
const canPlay=()=>A.off||(A.user&&A.acc&&A.acc.ok&&A.acc.scenarios&&A.acc.scenarios.base!==false);
C.logEvent=(kind,mode,detail)=>{if(!A.sb||!A.user)return;A.sb.rpc('log_event',{p_kind:kind,p_scenario:'base',p_mode:mode,p_detail:Object.assign({v:'council'},detail||{})}).then(()=>{},()=>{})};
function menu(){const m=$('#menu');if(!m)return;
  const solo=m.querySelector('[data-a=solo]');const nm=$('#pn');
  if(A.user&&!$('#pn').value)nm.value=((A.user.user_metadata&&(A.user.user_metadata.name||A.user.user_metadata.full_name))||'').slice(0,10);
  if(!A.ready){$('#netmenu').innerHTML='<p class="s">正在确认登录……</p>';solo.disabled=true;return}
  if(A.err){$('#netmenu').innerHTML=`<p class="s">连不上后台：${esc(A.err)}</p><button class="btn sec wide" data-a="nretry">再试一次</button>`;solo.disabled=true;return}
  if(!canPlay()){solo.disabled=true;
    if(!A.user)$('#netmenu').innerHTML='<p class="s">要先用 Google 登录才能玩。</p><button class="btn wide" data-a="nlogin">用 Google 登录</button>';
    else $('#netmenu').innerHTML=`<p class="s">${esc(A.user.email)} 还没开通试玩。请联络主办人把你加进试玩名单。</p><button class="btn sec wide" data-a="nout">换一个账号</button>`;
    return}
  solo.disabled=false;
  $('#netmenu').innerHTML=`<h3 style="margin:14px 0 4px">线上联机（4 人，空位由电脑补上）</h3>
   <button class="btn sec wide" data-a="nhost">开房间</button>
   <div class="row"><input id="rc" class="inp code" maxlength="4" placeholder="ABCD" style="flex:1" value="${esc((new URLSearchParams(location.search).get('room')||'').replace(/[^A-Za-z0-9]/g,'').slice(0,4))}"><button class="btn sec" data-a="njoin">加入</button></div>
   ${A.user?`<p class="s">已登录：${esc(A.user.email)} · <a href="#" data-a="nout" style="color:#8a5a2b">退出</a></p>`:''}`;
}
/* ---------- 加密 ---------- */
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));const ub64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function kp(){return crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey'])}
async function pubJwk(k){const j=await crypto.subtle.exportKey('jwk',k.publicKey);return{kty:j.kty,crv:j.crv,x:j.x,y:j.y}}
async function derive(priv,jwk){if(!jwk||jwk.kty!=='EC'||jwk.crv!=='P-256'||typeof jwk.x!=='string'||typeof jwk.y!=='string')throw new Error('bad key');
  const pub=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y},{name:'ECDH',namedCurve:'P-256'},false,[]);
  return crypto.subtle.deriveKey({name:'ECDH',public:pub},priv.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function seal(key,obj){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(obj)));return{iv:b64(iv),ct:b64(ct)}}
async function open_(key,box){if(!box||typeof box.iv!=='string'||typeof box.ct!=='string'||box.ct.length>400000)throw new Error('bad box');const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub64(box.iv)},key,ub64(box.ct));return JSON.parse(dec.decode(pt))}
const newCode=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(4));for(const x of r)s+=a[x%a.length];return s};
const cleanName=n=>String(n||'').replace(/[<>"'&`\\]/g,'').trim().slice(0,10)||'玩家';
/* ---------- 房主 ---------- */
const N=C.net={};
async function host(name){
  const code=newCode();const keys=await kp();const pub=await pubJwk(keys);
  const ch=A.sb.channel('council:'+code,{config:{broadcast:{self:false},presence:{key:'h'}}});
  Object.assign(N,{role:'host',code,ch,keys,pub,clients:{},seats:[{name:cleanName(name),cid:'host',human:true}],started:false});
  ch.on('broadcast',{event:'hello'},async m=>{const p=m.payload||{};if(typeof p.cid!=='string'||p.cid.length>40)return;
    if(N.clients[p.cid])return;let seat=-1;const nm=cleanName(p.name);
    if(N.started){seat=N.seats.findIndex(s=>s.human&&s.name===nm&&!s.on&&s.cid!=='host');if(seat<0)return ch.send({type:'broadcast',event:'full',payload:{to:p.cid,why:'游戏已经开始了'}})}
    else{if(N.seats.length>=4)return ch.send({type:'broadcast',event:'full',payload:{to:p.cid,why:'房间满了'}});seat=N.seats.length;N.seats.push({name:nm,human:true})}
    try{const key=await derive(keys,p.pub);N.clients[p.cid]={cid:p.cid,key,seat};N.seats[seat].cid=p.cid;N.seats[seat].on=true;
      await ch.send({type:'broadcast',event:'welcome',payload:{to:p.cid,pub,box:await seal(key,{seat,code})}});
      if(N.started&&C.G){C.G.P[seat].bot=false;C.G.P[seat].name=nm}
      lobbyUpdate();push()}catch(e){}});
  ch.on('broadcast',{event:'i'},async m=>{const p=m.payload||{};const cl=N.clients[p.from];if(!cl||!C.G)return;
    try{const msg=await open_(cl.key,p.box);if(!msg||typeof msg!=='object')return;const r=E.act(C.G,cl.seat,msg);if(r)sendTo(cl,{t:'err',r});else{C.refreshNow();C.sched()}}catch(e){}});
  ch.on('presence',{event:'leave'},m=>{(m.leftPresences||[]).forEach(x=>{const cl=N.clients[x.cid];if(!cl)return;delete N.clients[x.cid];const s=N.seats[cl.seat];if(s){s.on=false;if(N.started){toast(s.name+' 断线了，电脑先代打');if(C.G){C.G.P[cl.seat].bot=true;C.sched()}}else{N.seats.splice(cl.seat,1);reseat()}}lobbyUpdate();push()})});
  ch.subscribe(async st=>{if(st==='SUBSCRIBED'){await ch.track({role:'host'});lobbyUpdate()}else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT')toast('连不上联机服务器，请检查网络')});
  lobby();
}
function reseat(){Object.values(N.clients).forEach(cl=>{cl.seat=N.seats.findIndex(s=>s.cid===cl.cid)})}
async function sendTo(cl,obj){try{await N.ch.send({type:'broadcast',event:'v',payload:{to:cl.cid,box:await seal(cl.key,obj)}})}catch(e){}}
let pushT=0;
function push(){if(N.role!=='host')return;clearTimeout(pushT);pushT=setTimeout(()=>{
  Object.values(N.clients).forEach(cl=>{if(C.G){const V=E.view(C.G,cl.seat);V.log=V.log.slice(-80);sendTo(cl,{t:'view',V})}else sendTo(cl,{t:'lobby',seats:N.seats.map(s=>({name:s.name,on:s.on!==false})),code:N.code})})},40)}
N.broadcast=push;
function lobbyUpdate(){if(N.role==='host'&&!N.started)lobby()}
function lobby(){const box=$('#menu');const link=location.origin+'/council/?room='+N.code;
  const seats=N.role==='host'?N.seats:(N.lobbySeats||[]);
  box.innerHTML=`<h2 class="t" style="text-align:center">房间码</h2><div style="text-align:center;font-family:Quest;font-size:48px;letter-spacing:12px;color:#8a3a22">${esc(N.code||'…')}</div>
   ${N.role==='host'?`<button class="btn sec wide" data-a="ncopy" data-v="${esc(link)}">复制邀请链接</button>`:''}
   <h3>座位（${seats.length}/4）</h3>${seats.map((s,i)=>`<div class="sec"><b>${esc(s.name)}</b>${i===0?' · 房主':''}${N.role==='client'&&i===N.seat?' · 你':''}</div>`).join('')}
   ${[...Array(Math.max(0,4-seats.length))].map(()=>'<div class="sec s">（空位，开始后由电脑补上）</div>').join('')}
   <p class="s">职位会在开始后随机分配。每个人只看得到自己的资料，连房主也看不到别人的阵营。</p>
   ${N.role==='host'?`<button class="btn big wide" data-a="nstart">开始游戏</button>`:'<p class="s" style="text-align:center">等房主开始……</p>'}
   <button class="btn red wide" data-a="nleave">离开房间</button>`}
function hostStart(){const names=N.seats.map(s=>s.name);const bots=[false,false,false,false];const pool=['阿栗','小橡','老榆','青苔'];
  for(let i=0;i<4;i++){if(!N.seats[i]){names[i]=pool[i]+'（电脑）';bots[i]=true}}
  C.mode='host';C.me=0;C.G=E.newGame({names,bots});N.started=true;
  C.U={tab:'gov',sel:{card:0,opt:null,promise:null,decree:false},acted:{},seen:{},sub:null};
  $('#title').hidden=true;C.logEvent('start','online',{players:N.seats.length});C.refreshNow();C.sched()}
/* ---------- 加入的人 ---------- */
async function join(code,name){
  code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length!==4)return toast('房间码是 4 个字');
  const keys=await kp();const pub=await pubJwk(keys);const cid='c'+b64(crypto.getRandomValues(new Uint8Array(9))).replace(/[^A-Za-z0-9]/g,'');
  const ch=A.sb.channel('council:'+code,{config:{broadcast:{self:false},presence:{key:'c:'+cid}}});
  Object.assign(N,{role:'client',code,ch,keys,cid,key:null,seat:null,lobbySeats:[]});
  ch.on('broadcast',{event:'welcome'},async m=>{const p=m.payload||{};if(p.to!==cid||N.key)return;try{N.key=await derive(keys,p.pub);const w=await open_(N.key,p.box);N.seat=w.seat|0;toast('已加入房间 '+code);lobby()}catch(e){}});
  ch.on('broadcast',{event:'full'},m=>{const p=m.payload||{};if(p.to===cid){toast(String(p.why||'进不去').slice(0,40));leave()}});
  ch.on('broadcast',{event:'v'},async m=>{const p=m.payload||{};if(p.to!==cid||!N.key)return;try{const msg=await open_(N.key,p.box);
    if(msg.t==='lobby'){N.lobbySeats=(msg.seats||[]).slice(0,4).map(s=>({name:cleanName(s.name)}));lobby()}
    else if(msg.t==='view'){if(C.mode!=='client'){C.mode='client';C.me=msg.V.me;C.U={tab:'gov',sel:{card:0,opt:null,promise:null,decree:false},acted:{},seen:{},sub:null};$('#title').hidden=true;C.logEvent('start','online',{})}C.V=msg.V;C.me=msg.V.me;C.render()}
    else if(msg.t==='err')toast('不能这样做')}catch(e){}});
  ch.on('presence',{event:'leave'},m=>{if((m.leftPresences||[]).some(x=>x.role==='host')){toast('房主离开了，这一局结束');if(C.mode!=='client')leave()}});
  let tries=0;
  ch.subscribe(async st=>{if(st==='SUBSCRIBED'){await ch.track({role:'c',cid});const hello=()=>{if(N.key||N.role!=='client')return;if(++tries>12){toast('找不到这个房间，检查房间码');return leave()}
      const hasHost=Object.keys(ch.presenceState()||{}).includes('h');if(hasHost)ch.send({type:'broadcast',event:'hello',payload:{cid,name:cleanName(name),pub}});setTimeout(hello,900)};setTimeout(hello,500)}
    else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT')toast('连不上联机服务器，请检查网络')});
  $('#menu').innerHTML='<p style="text-align:center">正在连接房间 '+esc(code)+' …</p><button class="btn red wide" data-a="nleave">取消</button>';
}
N.sendIntent=async m=>{if(!N.key)return toast('还没连上房主');try{await N.ch.send({type:'broadcast',event:'i',payload:{from:N.cid,box:await seal(N.key,m)}})}catch(e){toast('网络不稳，请再按一次')}};
function leave(){try{N.ch&&A.sb.removeChannel(N.ch)}catch(e){}location.href=location.pathname}
/* ---------- 按钮 ---------- */
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t||t.disabled)return;const a=t.dataset.a;
  const nm=()=>cleanName(($('#pn')&&$('#pn').value)||(A.user&&A.user.email&&A.user.email.split('@')[0])||'玩家');
  switch(a){
    case 'nlogin':A.sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/council/'+location.search}});break;
    case 'nout':e.preventDefault();A.sb.auth.signOut().finally(()=>location.reload());break;
    case 'nretry':location.reload();break;
    case 'nhost':if(!canPlay())return;N.myName=nm();host(N.myName);break;
    case 'njoin':if(!canPlay())return;join(($('#rc').value||''),nm());break;
    case 'nstart':hostStart();break;
    case 'nleave':leave();break;
    case 'ncopy':navigator.clipboard&&navigator.clipboard.writeText(t.dataset.v).then(()=>toast('邀请链接已复制'),()=>toast(t.dataset.v));break;
  }},true);
// 单人游戏也要登录
document.addEventListener('click',e=>{const t=e.target.closest('[data-a=solo]');if(t&&!canPlay()){e.stopImmediatePropagation();e.preventDefault();toast('要先登录')}},true);
authInit();
})();
