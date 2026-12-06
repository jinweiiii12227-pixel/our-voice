/* 心声 · 森林议会：声音（WebAudio 即时合成，沿用旧版的总线：master ← music / sfx / ui / amb） */
(function(){
'use strict';
const PREF={music:.7,sfx:.8,calm:false};
try{Object.assign(PREF,JSON.parse(localStorage.getItem('ov_pref')||'{}'))}catch(e){}
const savePref=()=>{try{localStorage.setItem('ov_pref',JSON.stringify(PREF))}catch(e){}};
const AU={ctx:null,on:false,theme:null,want:null,step:0,next:0,timer:null};
function init(){
  if(AU.ctx){if(AU.ctx.state==='suspended')AU.ctx.resume();return}
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  const c=AU.ctx=new C();
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
  // iPhone 静音键：先播一段无声 <audio>，把声音切到「媒体播放」
  try{const n=8000,bu=new ArrayBuffer(44+n),v=new DataView(bu),w=(o,t)=>[...t].forEach((ch,i)=>v.setUint8(o+i,ch.charCodeAt(0)));w(0,'RIFF');v.setUint32(4,36+n,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,8000,true);v.setUint16(32,1,true);v.setUint16(34,8,true);w(36,'data');v.setUint32(40,n,true);for(let i=0;i<n;i++)v.setUint8(44+i,128);
    const el=new Audio(URL.createObjectURL(new Blob([bu],{type:'audio/wav'})));el.loop=true;el.volume=0;el.setAttribute('playsinline','');el.play().catch(()=>{});AU.keep=el}catch(e){}
  AU.master=c.createGain();AU.master.gain.value=3.4;
  const lim=c.createDynamicsCompressor();lim.threshold.value=-10;lim.knee.value=4;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.25;
  const out=c.createGain();out.gain.value=.78;AU.master.connect(lim);lim.connect(out);out.connect(c.destination);
  AU.music=c.createGain();AU.sfx=c.createGain();AU.ui=c.createGain();AU.amb=c.createGain();
  [AU.music,AU.sfx,AU.ui,AU.amb].forEach(g=>g.connect(AU.master));
  AU.echo=c.createDelay(1);AU.echo.delayTime.value=.33;const fb=c.createGain();fb.gain.value=.32;const ef=c.createBiquadFilter();ef.type='lowpass';ef.frequency.value=1800;
  AU.echoIn=c.createGain();AU.echoIn.gain.value=.35;AU.echoIn.connect(AU.echo);AU.echo.connect(ef);ef.connect(fb);fb.connect(AU.echo);ef.connect(AU.music);
  const len=c.sampleRate*.5,buf=c.createBuffer(1,len,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;AU.noise=buf;
  applyVol();AU.on=true;AU.timer=setInterval(schedule,25);
  if(AU.want)setTheme(AU.want,true);
}
function applyVol(){if(!AU.ctx)return;const t=AU.ctx.currentTime;
  AU.music.gain.setTargetAtTime(PREF.music*PREF.music*.85,t,.05);AU.sfx.gain.setTargetAtTime(PREF.sfx*PREF.sfx,t,.05);AU.ui.gain.setTargetAtTime(PREF.sfx*PREF.sfx*.6,t,.05);AU.amb.gain.setTargetAtTime(PREF.music*PREF.music*.9,t,.05)}
const mtof=m=>440*Math.pow(2,(m-69)/12);
function tone(m,t,dur,o={}){const c=AU.ctx;if(!c)return;
  const osc=c.createOscillator(),g=c.createGain();osc.type=o.type||'triangle';
  osc.frequency.setValueAtTime(o.hz||mtof(m),t);if(o.to)osc.frequency.exponentialRampToValueAtTime(o.to,t+dur);
  const v=o.v||.2,a=o.a||.005;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  osc.connect(g);g.connect(o.bus||AU.sfx);if(o.echo)g.connect(AU.echoIn);osc.start(t);osc.stop(t+dur+.05)}
function noise(t,dur,o={}){const c=AU.ctx;if(!c)return;const s=c.createBufferSource();s.buffer=AU.noise;const f=c.createBiquadFilter();f.type=o.ft||'lowpass';f.frequency.value=o.f||800;if(o.q)f.Q.value=o.q;
  const g=c.createGain();g.gain.setValueAtTime(o.v||.2,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(f);f.connect(g);g.connect(o.bus||AU.sfx);s.start(t);s.stop(t+dur+.02)}
const SFX={
  tick:t=>tone(0,t,.04,{hz:1300,type:'square',v:.04,bus:AU.ui}),
  sel:t=>{tone(0,t,.08,{hz:520,to:780,type:'square',v:.045,bus:AU.ui});tone(0,t+.05,.08,{hz:780,to:1040,type:'square',v:.035,bus:AU.ui})},
  swish:t=>{const s=AU.ctx.createBufferSource();s.buffer=AU.noise;const f=AU.ctx.createBiquadFilter();f.type='bandpass';f.Q.value=1.2;f.frequency.setValueAtTime(600,t);f.frequency.exponentialRampToValueAtTime(3200,t+.22);const g=AU.ctx.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.16,t+.08);g.gain.exponentialRampToValueAtTime(.0001,t+.28);s.connect(f);f.connect(g);g.connect(AU.ui);s.start(t);s.stop(t+.3)},
  hint:t=>{tone(88,t,.18,{type:'sine',v:.08,bus:AU.ui});tone(95,t+.09,.3,{type:'sine',v:.07,bus:AU.ui,echo:1})},
  blip:t=>tone(0,t,.05,{hz:700+Math.random()*200,type:'square',v:.03,bus:AU.ui}),
  coin:t=>{tone(83,t,.12,{type:'sine',v:.13});tone(88,t+.06,.25,{type:'sine',v:.13})},
  card:t=>{noise(t,.12,{f:3000,ft:'highpass',v:.1});tone(76,t+.05,.15,{type:'triangle',v:.1});tone(83,t+.12,.3,{type:'triangle',v:.1,echo:1})},
  flip:t=>{noise(t,.08,{f:2600,ft:'highpass',v:.14});noise(t+.09,.06,{f:1800,ft:'bandpass',v:.1});tone(0,t+.1,.12,{hz:240,to:180,type:'sine',v:.12})},
  page:t=>{noise(t,.25,{f:2400,ft:'bandpass',v:.14});noise(t+.12,.2,{f:3200,ft:'bandpass',v:.08})},
  ink:t=>{noise(t,.32,{f:2600,ft:'bandpass',v:.09});noise(t+.05,.45,{f:500,v:.07});[[1,.16,3.2],[2,.06,2.2],[2.76,.05,1.6]].forEach(([r,v,d])=>tone(0,t+.12,d,{hz:110*r,type:'sine',v,a:.004,echo:1}))},
  // 危机：低沉的鼓 + 两声警报
  crisis:t=>{tone(0,t,.9,{hz:70,to:38,type:'sine',v:.55});noise(t,.5,{f:260,v:.4});for(let i=0;i<2;i++){tone(0,t+.25+i*.32,.16,{hz:660,type:'square',v:.05});tone(0,t+.41+i*.32,.16,{hz:494,type:'square',v:.05})}},
  swan:t=>{tone(0,t,1.4,{hz:60,to:30,type:'sine',v:.6});noise(t,.9,{f:200,v:.45});[0,1,6].forEach((x,i)=>tone(45+x,t+.1,1.8,{type:'sawtooth',v:.045,a:.3,echo:1}))},
  goodnews:t=>[72,76,79,84,88].forEach((m,i)=>tone(m,t+i*.1,.7,{v:.12,echo:1})),
  // 议会：法槌两下
  gavel:t=>{[0,.18].forEach(d=>{noise(t+d,.07,{f:1200,v:.5});tone(0,t+d,.12,{hz:210,to:120,type:'sine',v:.4})})},
  stampY:t=>{noise(t,.12,{f:500,v:.35});tone(0,t,.14,{hz:150,to:80,type:'sine',v:.3});tone(84,t+.04,.18,{type:'sine',v:.07})},
  stampN:t=>{noise(t,.14,{f:350,v:.38});tone(0,t,.18,{hz:110,to:55,type:'sine',v:.35});tone(56,t+.04,.22,{type:'sawtooth',v:.03})},
  pass:t=>[67,72,76,79].forEach((m,i)=>tone(m,t+i*.07,.45,{v:.11,echo:1})),
  fail:t=>{tone(0,t,.5,{hz:300,to:180,type:'triangle',v:.12});tone(0,t+.18,.6,{hz:250,to:140,type:'triangle',v:.1})},
  // 骰子：滚动 + 落地
  dice:t=>{for(let i=0;i<9;i++)noise(t+i*.055+Math.random()*.02,.035,{f:1800+Math.random()*1500,ft:'bandpass',q:2,v:.18});noise(t+.55,.09,{f:600,v:.4});tone(0,t+.55,.1,{hz:180,to:110,type:'sine',v:.25})},
  win:t=>[72,76,79,84,88,91].forEach((m,i)=>tone(m,t+i*.12,.9,{v:.12,echo:1})),
  bad:t=>{tone(0,t,.6,{hz:330,to:150,type:'sawtooth',v:.06});tone(48,t+.05,.7,{type:'sine',v:.18})},
  sab:t=>{tone(49,t,.9,{type:'sawtooth',v:.05,a:.05});tone(50,t,.9,{type:'sawtooth',v:.05,a:.05});noise(t,.4,{f:300,v:.2})},
  clue:t=>{tone(91,t,.25,{type:'sine',v:.06,bus:AU.ui,echo:1});tone(86,t+.12,.35,{type:'sine',v:.05,bus:AU.ui,echo:1})},
  accuse:t=>{for(let i=0;i<8;i++)tone(43+(i%2),t+i*.07,.08,{type:'sawtooth',v:.05});tone(0,t+.6,.6,{hz:80,to:40,type:'sine',v:.5});noise(t+.6,.3,{f:400,v:.35})},
  reveal:t=>{[48,51,55,58].forEach((m,i)=>tone(m,t+i*.05,1.6,{type:'sawtooth',v:.035,a:.08,echo:1}));tone(0,t,.8,{hz:65,to:40,type:'sine',v:.45})},
  cheer:t=>{for(let i=0;i<14;i++)noise(t+Math.random()*.6,.06,{f:2500+Math.random()*2000,ft:'bandpass',q:3,v:.07})},
  boo:t=>{tone(0,t,.8,{hz:180,to:140,type:'sawtooth',v:.04,a:.1});tone(0,t,.8,{hz:186,to:146,type:'sawtooth',v:.035,a:.1});noise(t,.7,{f:500,v:.08})},
  lose:t=>[64,62,60,55,52].forEach((m,i)=>tone(m,t+i*.22,1.1,{type:'sine',v:.12,echo:1}))
};
function sfx(n,delay){if(!AU.on||!SFX[n])return;try{SFX[n](AU.ctx.currentTime+.01+(delay||0))}catch(e){}}
/* 配乐：每个主题 = 速度、和弦进行、旋律音阶、主奏音色 */
const THEMES={
  title:{bpm:72,ch:[[57,60,64],[53,57,60],[48,52,55],[55,59,62]],mel:[69,72,74,76,79,81],lead:'sine',sparse:.55},
  council:{bpm:76,ch:[[53,57,60],[55,59,62],[52,55,59],[57,60,64]],mel:[69,72,74,76,77,79],lead:'triangle',sparse:.5},
  tension:{bpm:96,ch:[[45,48,52],[41,45,48],[43,47,50],[40,44,47]],mel:[69,71,72,74,76,77],lead:'triangle',sparse:.4,pulse:1},
  dawn:{bpm:84,ch:[[48,52,55],[53,57,60],[55,59,62],[48,52,55]],mel:[72,74,76,79,81,84],lead:'triangle',sparse:.3},
  night:{bpm:56,ch:[[57,60,64],[53,57,60],[48,52,55],[52,56,59]],mel:[69,71,72,76,77,81],lead:'sine',sparse:.7}
};
let MEL=[];
function setTheme(n,force){AU.want=n;if(!AU.ctx||(AU.theme===n&&!force))return;AU.theme=n;AU.step=0;const T=THEMES[n];
  MEL=[];let last=2;for(let i=0;i<16;i++){if(Math.random()<T.sparse){MEL.push(-1);continue}last=Math.max(0,Math.min(T.mel.length-1,last+Math.round((Math.random()-.5)*3)));MEL.push(last)}
  AU.next=AU.ctx.currentTime+.1}
function schedule(){
  if(!AU.ctx||!AU.theme||AU.ctx.state!=='running')return;const T=THEMES[AU.theme],e=60/T.bpm/2;
  while(AU.next<AU.ctx.currentTime+.12){const t=AU.next,st=AU.step%32,bar=Math.floor(AU.step/8)%4,ch=T.ch[bar];
    if(st%8===0){tone(ch[0]-12,t,e*7,{type:'sine',v:.16,bus:AU.music,a:.02});ch.forEach(m=>tone(m,t,e*8,{type:'sine',v:.035,bus:AU.music,a:.4}))}
    if(st%8===4)tone(ch[2]-12,t,e*3,{type:'sine',v:.1,bus:AU.music,a:.02});
    if(T.pulse&&st%2===0)tone(ch[0]-24,t,e*.8,{type:'triangle',v:.06,bus:AU.music,a:.01});
    const mi=MEL[AU.step%16];if(mi>=0){tone(T.mel[mi],t,e*2.5,{type:T.lead,v:.07,bus:AU.music,echo:1,a:.01})}
    if(AU.theme!=='night'&&AU.theme!=='title'&&st%2===1)noise(t,.03,{f:6000,ft:'highpass',v:.022,bus:AU.music});
    amb(t,e);AU.step++;AU.next+=e}
}
function amb(t,e){const th=AU.theme,b=AU.amb;
  if(AU.step%16===0)noise(t,e*16+.4,{f:420,v:.05,bus:b,ft:'lowpass'});
  if((th==='council'||th==='tension')&&Math.random()<.5)noise(t+Math.random()*e,.03,{f:2200,ft:'bandpass',v:.08,bus:b});
  if(th==='night'&&AU.step%2===0&&Math.random()<.6)for(let i=0;i<3;i++)tone(0,t+i*.045,.03,{hz:4300,type:'sine',v:.012,bus:b});
  if((th==='title'||th==='dawn')&&Math.random()<.06){const base=2300+Math.random()*1600;tone(0,t,.07,{hz:base,to:base*1.35,type:'sine',v:.03,bus:b})}}
function setPref(k,v){PREF[k]=v;savePref();applyVol()}
const unlock=()=>{init()};
['pointerdown','keydown','touchend'].forEach(ev=>addEventListener(ev,unlock,{passive:true}));
window.CAUDIO={init,sfx,setTheme,PREF,setPref,AU};
})();
