/* Katzen-Rettung – 2 Spieler online (Firebase), Tico beschützen */
(function(){
const W=360,H=600,CX=180,CY=330,DUR=120,HEARTS=5,BONK=36,BOSS_T=80,BOSS_HP=30;
const COL={Riebal:{fur:"#7cc4ff",dark:"#3d8fd6",name:"Riebal"},Tatjana:{fur:"#ff7a8f",dark:"#d63a57",name:"Tatjana"}};
const $=id=>document.getElementById(id);
const RT=()=>window.RT||{};
let cv,cx,scale=1,ox=0,oy=0,raf=0,open=false;
let mine={x:120,y:470,tx:120,ty:470},their={x:240,y:470,dx:240,dy:470,t:0,score:0};
let state=null,rats=[],kills={},localKills={},myScore=0,lastSend=0,sentX=-1,sentY=-1,unsub=null,parts=[],ended=false,lastHearts=HEARTS,beeped=-1,muted=false;
let bossAng=0,myBossHits=0,bossDamage=0,bossDmgT=0,lastBossHit=0,shieldHint=0,bossFlash=0,bossDead=false,bossWarned=0;

/* ---------- Sound (WebAudio, alles selbst erzeugt) ---------- */
let ac=null;
function audio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch{}}if(ac&&ac.state==="suspended")ac.resume();return ac}
function tone(f1,f2,dur,type="sine",vol=.18,delay=0){const a=audio();if(!a||muted)return;
  const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;
  o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(a.destination);o.start(t);o.stop(t+dur+.05)}
const SFX={
  meow(){if(muted)return;if(window.TicoSound)TicoSound.cat();else{tone(620,880,.12,"triangle",.16);tone(880,520,.28,"triangle",.14,.11)}},
  bonk(){tone(300,90,.12,"square",.12);tone(1600,2600,.09,"sine",.12,.05)},
  hurt(){if(muted)return;if(window.TicoSound)TicoSound.cat({rate:.82,vol:1});else{tone(420,180,.35,"sawtooth",.09);tone(300,140,.4,"triangle",.1,.05)}},
  beep(){tone(880,880,.12,"sine",.15)},go(){tone(1320,1320,.25,"sine",.18)},
  win(){[523,659,784,1047].forEach((f,i)=>tone(f,f,.22,"triangle",.16,i*.13));setTimeout(()=>SFX.meow(),650)},
  lose(){[523,440,349].forEach((f,i)=>tone(f,f*.97,.3,"triangle",.14,i*.2))}
};

/* ---------- Ratten: aus Seed berechnet, bei beiden gleich ---------- */
function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function makeRats(seed){const r=rng(seed),out=[];let t=2.5,i=0;bossAng=rng(seed+7)()*Math.PI*2;
  while(t<DUR-3){const ang=r()*Math.PI*2,sp=Math.min(135,52+i*1.5)+r()*15,R=380,d=R-46;
    out.push({id:i,s:t,ang,sp,R,reach:t+d/sp,wig:r()*6});
    t+=(t<BOSS_T?Math.max(.5,1.75-i*.035):1.7)+r()*.45;i++}
  return out}
/* ---------- Endboss: Rattenkönig (nur zu zweit verwundbar) ---------- */
function bossHits(){let n=0;const bh=(state&&state.bh)||{};for(const k in bh)if(k!==PID)n+=+bh[k]||0;return n+Math.max(myBossHits,+bh[PID]||0)}
const bossHP=()=>Math.max(0,BOSS_HP-bossHits());
function bossAlive(t){return t>=BOSS_T&&bossHP()>0}
function bossPos(t){const R0=340,d=Math.max(74,Math.min(R0,R0-26*(t-BOSS_T)+15*bossHits())),a=bossAng+(t-BOSS_T)*.22;
  return{x:CX+Math.cos(a)*d,y:CY+Math.sin(a)*d*.9,d,ang:a}}
function ratPos(rt,t){const d=Math.min(rt.R-46,(t-rt.s)*rt.sp),dist=rt.R-d,side=Math.sin((t-rt.s)*rt.wig)*8;
  const ca=Math.cos(rt.ang),sa=Math.sin(rt.ang);return{x:CX+ca*dist-sa*side,y:CY+sa*dist+ca*side,ang:rt.ang}}
const isKilled=id=>kills[id]!==undefined||localKills[id];
function gameTime(){return state&&state.start?(Date.now()-state.start)/1000:-1}
function hearts(t){let h=HEARTS-bossDamage;for(const rt of rats){if(rt.reach<=t&&!isKilled(rt.id))h--}return Math.max(0,h)}

/* ---------- Firebase: Räume mit 4-stelligem Code ---------- */
let room=null,roomCol=null;const PID=(()=>{let v=localStorage.getItem("rt_pid");if(!v){v=Math.random().toString(36).slice(2,10);try{localStorage.setItem("rt_pid",v)}catch{}}return v})();
async function sha(t){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
const gameCol=()=>roomCol;
function resetGame(){state=null;rats=[];kills={};localKills={};myScore=0;ended=false;parts=[];their.seen=0;their.pid="";$("gEnd").classList.remove("on")}
async function joinRoom(code){code=String(code||"").replace(/\D/g,"").slice(0,3);if(code.length!==3){lobbyMsg("Bitte 3 Ziffern eingeben");return}
  if(!window.firebase||!firebase.apps||!firebase.apps.length){lobbyMsg("Keine Verbindung zur Datenbank 😿");return}
  if(unsub){unsub();unsub=null}resetGame();
  room=code;try{localStorage.setItem("rt_room",code)}catch{}
  roomCol=firebase.firestore().collection("couples").doc(await sha("tico-room:"+code)).collection("notes");
  listen();send(true);updLobby();SFX.meow()}
function leaveRoom(){if(unsub){unsub();unsub=null}room=null;roomCol=null;try{localStorage.removeItem("rt_room")}catch{}resetGame();updLobby()}
function listen(){const c=gameCol();if(!c||unsub)return;
  unsub=c.onSnapshot(snap=>{const now=Date.now();snap.docChanges().forEach(ch=>{const id=ch.doc.id,v=ch.doc.data()||{};
      if(id==="g_state"){const fresh=!state||state.seed!==v.seed||state.start!==v.start;
        state={seed:+v.seed||0,start:+v.start||0,by:String(v.by||""),bh:v.bh&&typeof v.bh==="object"?v.bh:{}};kills=v.k&&typeof v.k==="object"?v.k:{};
        if(fresh){rats=state.seed?makeRats(state.seed):[];localKills={};myScore=0;myBossHits=0;bossDamage=0;bossDmgT=0;bossDead=false;bossWarned=0;ended=gameTime()>=DUR;lastHearts=HEARTS;beeped=gameTime()>1?-2:-1;parts=[];$("gEnd").classList.remove("on")}}
      else if(id.startsWith("g_p_")&&id!=="g_p_"+PID&&ch.type!=="removed"){
        const fresh=ch.doc.metadata.hasPendingWrites?false:(now-(+v.t||0)<60000||!their.pid);
        if(fresh&&(!their.pid||their.pid===id.slice(4)||now-their.seen>8000)){their.pid=id.slice(4);their.name=String(v.name||"Schatz");their.dx=+v.x||240;their.dy=+v.y||470;their.score=+v.score||0;
          if(ch.type!=="added"||now-(+v.t||0)<15000)their.seen=now}}
    });updLobby()},e=>{lobbyMsg("Keine Verbindung zum Spiel 😿 ("+(e.code||"Fehler")+")")})}
function send(force){const c=gameCol(),me=RT().me;if(!c||!me)return;const now=Date.now();
  const moved=Math.abs(mine.x-sentX)+Math.abs(mine.y-sentY)>3;
  if(!force&&(now-lastSend<(moved?160:2000)))return;lastSend=now;sentX=mine.x;sentY=mine.y;
  c.doc("g_p_"+PID).set({name:me,x:Math.round(mine.x),y:Math.round(mine.y),t:now,score:myScore}).catch(e=>lobbyMsg("Senden ging nicht 😿 ("+(e.code||"Fehler")+")"))}
function startGame(){const c=gameCol();if(!c){lobbyMsg("Erst einen Raum erstellen oder beitreten");return}audio();
  c.doc("g_state").set({seed:(Math.random()*2**31)|0,start:Date.now()+3500,by:RT().me,k:{},bh:{}}).catch(e=>lobbyMsg("Start ging nicht 😿 ("+(e.code||"Fehler")+")"))}

/* ---------- UI ---------- */
function lobbyMsg(t){$("gMsg").textContent=t}
function partnerOnline(){return !!their.pid&&Date.now()-their.seen<7000}
const partnerName=()=>their.name||"dein Schatz";
function updLobby(){const t=gameTime(),run=state&&t>-4&&t<DUR&&!ended;
  $("gLobby").classList.toggle("on",!run&&!$("gEnd").classList.contains("on"));
  $("gNoRoom").hidden=!!room;$("gInRoom").hidden=!room;
  if(room){$("gRoomCode").textContent=room;lobbyMsg(partnerOnline()?partnerName()+" ist im Raum! 🐾 Bereit?":"Warte auf deinen Schatz… Code weitergeben 💌")}
  else lobbyMsg("")}
function openGame(){if(!RT().me)return RT().toast&&RT().toast("Erst Namen wählen");
  if(!window.firebase||!firebase.apps||!firebase.apps.length)return RT().toast&&RT().toast("Spiel braucht Internet + euren Code 💞");
  open=true;$("game").classList.add("on");document.body.style.overflow="hidden";resize();
  if(!room){const r=localStorage.getItem("rt_room");if(r&&r.length===3)joinRoom(r);else localStorage.removeItem("rt_room")}else{listen();send(true)}updLobby();SFX.meow();
  cancelAnimationFrame(raf);let last=performance.now();
  const loop=now=>{if(!open)return;const dt=Math.min(.05,(now-last)/1000);last=now;step(dt);draw();raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop)}
function closeGame(){open=false;$("game").classList.remove("on");document.body.style.overflow="";cancelAnimationFrame(raf)}
function resize(){if(G3)return resize3d();const r=cv.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=r.width*dpr;cv.height=r.height*dpr;scale=Math.min(r.width/W,r.height/H);ox=(r.width-W*scale)/2;oy=(r.height-H*scale)/2;
  cx.setTransform(dpr,0,0,dpr,0,0)}
function toWorld(e){if(G3)return toWorld3d(e);const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left-ox)/scale,y:(e.clientY-r.top-oy)/scale}}

/* ---------- Spiel-Logik ---------- */
let shake=0,combo=0,lastBonk=0,banner=null,heartBump=0,wave=1,confetti=false,trailT=0;
const face={me:1,them:1},moving={me:0,them:0};
function step(dt){const t=gameTime(),now=performance.now()/1000;
  parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.g??140)*dt;p.l-=dt*(p.fade||1.3);if(p.spin)p.r=(p.r||0)+p.spin*dt});parts=parts.filter(p=>p.l>0);
  if(heartBump>0)heartBump-=dt;if(banner){banner.l-=dt;if(banner.l<=0)banner=null}
  // eigene Katze folgt dem Finger
  const dx=mine.tx-mine.x,dy=mine.ty-mine.y,d=Math.hypot(dx,dy),sp=300*dt;
  if(d>1){const k=Math.min(1,sp/d);mine.x+=dx*k;mine.y+=dy*k;if(Math.abs(dx)>2)face.me=dx>0?1:-1;moving.me=Math.min(1,moving.me+dt*6)}else moving.me=Math.max(0,moving.me-dt*6);
  mine.x=Math.max(20,Math.min(W-20,mine.x));mine.y=Math.max(76,Math.min(H-24,mine.y));
  if(moving.me>.5&&(trailT-=dt)<=0){trailT=.06;const c=COL[RT().me==="Tatjana"?"Tatjana":"Riebal"];parts.push({x:mine.x+(Math.random()-.5)*14,y:mine.y+24,vx:0,vy:-12,g:0,l:.7,fade:1.6,dot:c.fur})}
  // andere Katze weich hinterher
  const tdx=their.dx-their.x;if(Math.abs(tdx)>2)face.them=tdx>0?1:-1;moving.them=Math.min(1,Math.hypot(tdx,their.dy-their.y)/20);
  their.x+=tdx*Math.min(1,dt*9);their.y+=(their.dy-their.y)*Math.min(1,dt*9);
  send(false);
  if(!state||!state.start)return;
  if(t<0&&t>-4){const n=Math.ceil(-t);if(n!==beeped){beeped=n;SFX.beep()}}
  if(t>=0&&beeped!==0&&beeped!==-2){beeped=-2;SFX.go();SFX.meow();banner={txt:"Los! 🐾",l:1.2};wave=1}
  if(t<0||ended)return;
  const w=t<30?1:t<55?2:3;if(w>wave&&t<BOSS_T-4){wave=w;banner={txt:"WELLE "+w,l:1.6};SFX.beep();tone(660,990,.2,"triangle",.14,.1)}
  if(t>=BOSS_T-4&&bossWarned===0){bossWarned=1;banner={txt:"⚠ BOSS KOMMT!",l:2.2,boss:1};[0,.35,.7].forEach(d=>tone(140,70,.3,"sawtooth",.16,d))}
  if(t>=BOSS_T&&bossWarned===1){bossWarned=2;banner={txt:"👑 BOSS-KAMPF!",l:2,boss:1};shake=.6;tone(90,40,.8,"sawtooth",.2);tone(180,60,.8,"square",.08,.1)}
  // Boss
  if(bossAlive(t)){const b=bossPos(t),meNear=Math.hypot(mine.x-b.x,mine.y-b.y)<62,themNear=partnerOnline()&&Math.hypot(their.x-b.x,their.y-b.y)<84;
    if(meNear&&themNear&&now-lastBossHit>.38){lastBossHit=now;myBossHits++;bossFlash=.15;shake=.15;
      tone(200,60,.15,"square",.14);tone(900,1800,.1,"sine",.12,.04);
      parts.push({x:b.x+(Math.random()-.5)*30,y:b.y-40,vx:(Math.random()-.5)*40,vy:-70,g:0,l:.9,c:"-1",txt:1,big:1});
      for(let i=0;i<6;i++)parts.push({x:b.x,y:b.y,vx:(Math.random()-.5)*240,vy:(Math.random()-.7)*220,l:.8,c:["💥","⭐","✨"][i%3]});
      const c=gameCol();if(c)c.doc("g_state").update({["bh."+PID]:myBossHits}).catch(()=>{})}
    else if(meNear&&!themNear&&now-shieldHint>.9){shieldHint=now;tone(1200,600,.12,"triangle",.1);
      const a=Math.atan2(mine.y-b.y,mine.x-b.x);mine.tx=mine.x=b.x+Math.cos(a)*78;mine.ty=mine.y=b.y+Math.sin(a)*78;
      parts.push({x:b.x,y:b.y-60,vx:0,vy:-30,g:0,l:1.4,c:"🛡️ Nur zu zweit!",txt:1})}
    if(b.d<=76){bossDmgT+=dt;if(bossDmgT>=2){bossDmgT=0;bossDamage++}}else bossDmgT=Math.max(0,bossDmgT-dt)}
  if(t>=BOSS_T&&bossHP()<=0&&!bossDead){bossDead=true;const b=bossPos(t);tone(80,40,.6,"sawtooth",.18);for(let i=0;i<30;i++)parts.push({x:b.x,y:b.y,vx:(Math.random()-.5)*360,vy:(Math.random()-.8)*320,l:1.4,c:["👑","💥","⭐","✨","🐀"][i%5]})}
  if(bossFlash>0)bossFlash-=dt;
  // Ratten hauen
  for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);
    if(Math.hypot(p.x-mine.x,p.y-mine.y)<BONK){localKills[rt.id]=1;myScore++;
      combo=now-lastBonk<1.6?combo+1:1;lastBonk=now;
      tone(260,80,.1,"triangle",.12);if(!muted&&window.TicoSound)TicoSound.squeak(.1+Math.min(.08,combo*.02));
      boom(p.x,p.y,combo);
      const c=gameCol();if(c)c.doc("g_state").update({["k."+rt.id]:RT().me}).catch(()=>{});send(true)}}
  const h=hearts(t);if(h<lastHearts&&false){}if(h<lastHearts){SFX.hurt();shake=.35;heartBump=.5;for(let i=0;i<8;i++)parts.push({x:CX,y:CY-20,vx:(Math.random()-.5)*120,vy:-60-Math.random()*80,l:1,c:"💔"})}lastHearts=h;
  if(h<=0||t>=DUR||bossDead){ended=true;const win=h>0&&bossDead;win?SFX.win():SFX.lose();
    if(win)for(let i=0;i<70;i++){const cols=["#ff5c8a","#7cc4ff","#ffcf40","#b58cff","#7be0a0"];parts.push({x:Math.random()*W,y:-10-Math.random()*120,vx:(Math.random()-.5)*60,vy:40+Math.random()*80,g:60,l:3.5,fade:.8,conf:cols[i%5],spin:(Math.random()-.5)*10})}
    $("gEndT").textContent=win?"SIEG! Tico ist gerettet 👑💖":h<=0?"Oh nein… Tico braucht euch nochmal 😿":"Zeit um – der Rattenkönig hat gewonnen 😿";
    $("gEndS").textContent="Ihr habt "+(myScore+their.score)+" Ratten verjagt ("+RT().me+": "+myScore+", "+partnerName()+": "+their.score+")";
    $("gEnd").classList.add("on");$("gLobby").classList.remove("on");send(true)}
}
function boom(x,y,c){const s=["⭐","✨","💥","🌟"];for(let i=0;i<8;i++)parts.push({x,y,vx:(Math.random()-.5)*220,vy:(Math.random()-.8)*200,l:1,c:s[i%4]});
  parts.push({x,y:y-18,vx:0,vy:-50,g:0,l:1.1,c:c>1?"x"+c+" COMBO!":"POW!",txt:1,big:c>1});
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2;parts.push({x,y,vx:Math.cos(a)*130,vy:Math.sin(a)*130,g:0,l:.45,fade:2.2,dot:"#fff"})}}

/* ---------- Zeichnen ---------- */
let bg=null,bgKey="";
function makeBg(){const dpr=Math.min(2,window.devicePixelRatio||1),k=scale*dpr,key=k.toFixed(3);if(bg&&bgKey===key)return;bgKey=key;
  bg=document.createElement("canvas");bg.width=Math.ceil(W*k);bg.height=Math.ceil(H*k);const b=bg.getContext("2d");b.scale(k,k);
  const save=cx;cx=b;
  const g=b.createLinearGradient(0,0,0,H);g.addColorStop(0,"#b8f0c8");g.addColorStop(1,"#7fcf98");b.fillStyle=g;rr(0,0,W,H,28);b.fill();b.save();rr(0,0,W,H,28);b.clip();
  // Gras-Streifen
  for(let i=0;i<12;i++){b.fillStyle=i%2?"#ffffff10":"#00000008";b.fillRect(0,i*50,W,50)}
  // Grasbüschel
  b.strokeStyle="#5fb57a";b.lineWidth=1.6;b.lineCap="round";const r=rng(7);
  for(let i=0;i<70;i++){const x=r()*W,y=80+r()*(H-90);b.beginPath();b.moveTo(x,y);b.lineTo(x-3,y-7);b.moveTo(x,y);b.lineTo(x+1,y-9);b.moveTo(x,y);b.lineTo(x+4,y-6);b.stroke()}
  // Blumen
  const fl=(x,y,c)=>{b.fillStyle=c;for(let a=0;a<5;a++){b.beginPath();b.arc(x+Math.cos(a*1.26)*4,y+Math.sin(a*1.26)*4,3.4,0,7);b.fill()}b.fillStyle="#ffd84a";b.beginPath();b.arc(x,y,2.6,0,7);b.fill()};
  for(let i=0;i<26;i++){const x=r()*W,y=80+r()*(H-90);if(Math.hypot(x-CX,y-CY)<90)continue;fl(x,y,["#fff","#ffb3cf","#cbb2ff","#ffe2a8"][i%4])}
  // Weg-Ring um Tico
  b.strokeStyle="#f3e2c2";b.lineWidth=18;b.globalAlpha=.55;b.beginPath();b.arc(CX,CY+6,86,0,7);b.stroke();b.globalAlpha=1;
  b.fillStyle="#ffffff30";for(let i=0;i<14;i++){const a=i/14*Math.PI*2;b.beginPath();b.ellipse(CX+Math.cos(a)*86,CY+6+Math.sin(a)*86,5,3,a,0,7);b.fill()}
  // Zaun oben
  for(let x=8;x<W;x+=22){b.fillStyle="#fff7ee";rr(x,62,12,30,4);b.fill();b.beginPath();b.moveTo(x,66);b.lineTo(x+6,58);b.lineTo(x+12,66);b.fill()}
  b.fillStyle="#f0e2d0";b.fillRect(0,72,W,5);b.fillRect(0,84,W,5);
  // Vignette
  const v=b.createRadialGradient(CX,CY,180,CX,CY,460);v.addColorStop(0,"#0000");v.addColorStop(1,"#0003");b.fillStyle=v;b.fillRect(0,0,W,H);
  b.restore();cx=save}
function draw(){if(G3)return draw3d();const rc=cv.getBoundingClientRect();cx.clearRect(0,0,rc.width,rc.height);makeBg();cx.save();
  let sx=0,sy=0;if(shake>0){shake-=1/60;sx=(Math.random()-.5)*8;sy=(Math.random()-.5)*8}
  cx.translate(ox+sx,oy+sy);cx.scale(scale,scale);
  cx.drawImage(bg,0,0,W,H);cx.save();rr(0,0,W,H,28);cx.clip();
  cx.textAlign="center";cx.textBaseline="middle";
  const t=gameTime(),run=state&&t>=0&&!ended,h=state&&t>=0?hearts(t):HEARTS,now=performance.now()/1000;
  // Schutz-Aura
  const pulse=.5+.5*Math.sin(now*3);const au=cx.createRadialGradient(CX,CY,20,CX,CY,78);au.addColorStop(0,"#ff8fb100");au.addColorStop(.75,"#ff8fb1"+(h<=2?"88":"44"));au.addColorStop(1,"#ff8fb100");
  cx.fillStyle=au;cx.beginPath();cx.arc(CX,CY,72+pulse*6,0,7);cx.fill();
  // Korb + Tico
  cx.fillStyle="#d9a066";ell(CX,CY+18,62,24);cx.fill();cx.fillStyle="#ffd6e4";ell(CX,CY+12,54,18);cx.fill();
  cx.strokeStyle="#b97f45";cx.lineWidth=2;for(let i=-3;i<=3;i++){cx.beginPath();cx.moveTo(CX+i*16,CY+26);cx.lineTo(CX+i*16+6,CY+40);cx.stroke()}
  const br=1+Math.sin(now*2.2)*.025;cx.save();cx.translate(CX,CY);cx.scale(br,br);cx.translate(-CX,-CY);drawTico(CX,CY,h);cx.restore();
  // Herz-Leiste
  const hb=heartBump>0?Math.sin(heartBump*30)*4:0;cx.fillStyle="#ffffffcc";rr(CX-62,CY-80+hb,124,26,13);cx.fill();
  cx.font="15px system-ui";let hs="";for(let i=0;i<HEARTS;i++)hs+=i<h?"❤️":"🤍";cx.fillText(hs,CX,CY-66+hb);
  // Ratten + Gefahr
  const offs=[];
  if(run)for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);
    const dc=Math.hypot(p.x-CX,p.y-CY);
    if(dc<120){cx.strokeStyle="rgba(255,60,90,"+(.35+.35*Math.sin(now*14))+")";cx.lineWidth=3;cx.beginPath();cx.arc(p.x,p.y,22,0,7);cx.stroke()}
    if(p.x<0||p.x>W||p.y<70||p.y>H)offs.push(p);else drawRat(p.x,p.y,p.ang,t)}
  if(run&&bossAlive(t)){const b=bossPos(t);cx.save();cx.translate(b.x,b.y);cx.scale(2.6,2.6);cx.translate(-b.x,-b.y);drawRat(b.x,b.y,b.ang+Math.PI,t);cx.restore();
    cx.font="26px system-ui";cx.fillText("👑",b.x,b.y-34);cx.fillStyle="#1a1030";rr(b.x-40,b.y-58,80,8,4);cx.fill();cx.fillStyle="#ff2e63";rr(b.x-40,b.y-58,80*bossHP()/BOSS_HP,8,4);cx.fill()}
  // Katzen
  const me=RT().me,mk=me==="Tatjana"?"Tatjana":"Riebal",ok=mk==="Tatjana"?"Riebal":"Tatjana";
  if(partnerOnline())drawCat(their.x,their.y,COL[ok],partnerName(),false,face.them,moving.them);
  if(me)drawCat(mine.x,mine.y,COL[mk],me,true,face.me,moving.me);
  // Partikel
  parts.forEach(p=>{cx.globalAlpha=Math.max(0,Math.min(1,p.l));
    if(p.dot){cx.fillStyle=p.dot;cx.beginPath();cx.arc(p.x,p.y,3*p.l+1,0,7);cx.fill()}
    else if(p.conf){cx.save();cx.translate(p.x,p.y);cx.rotate(p.r||0);cx.fillStyle=p.conf;cx.fillRect(-4,-2.5,8,5);cx.restore()}
    else if(p.txt){cx.font="900 "+(p.big?22:18)+"px system-ui";cx.lineWidth=4;cx.strokeStyle="#fff";cx.strokeText(p.c,p.x,p.y);cx.fillStyle=p.big?"#b58cff":"#ff3d7f";cx.fillText(p.c,p.x,p.y)}
    else{cx.font="18px system-ui";cx.fillText(p.c,p.x,p.y)}});cx.globalAlpha=1;
  // Warnpfeile am Rand
  offs.forEach(p=>{const x=Math.max(16,Math.min(W-16,p.x)),y=Math.max(104,Math.min(H-16,p.y)),a=Math.atan2(CY-y,CX-x);
    cx.save();cx.translate(x,y);cx.rotate(a);cx.globalAlpha=.6+.4*Math.sin(now*10);cx.fillStyle="#ff4d73";cx.beginPath();cx.moveTo(10,0);cx.lineTo(-7,-8);cx.lineTo(-3,0);cx.lineTo(-7,8);cx.fill();cx.restore()});cx.globalAlpha=1;
  // Low-HP Rand
  if(run&&h<=2){cx.strokeStyle="rgba(255,60,90,"+(.25+.2*Math.sin(now*6))+")";cx.lineWidth=14;rr(0,0,W,H,28);cx.stroke()}
  cx.restore();
  // HUD-Chips
  const chip=(x,w,txt,bgc)=>{cx.fillStyle="#0000001a";rr(x,16,w,34,17);cx.fill();cx.fillStyle=bgc;rr(x,13,w,34,17);cx.fill();cx.fillStyle="#fff";cx.font="900 15px system-ui";cx.fillText(txt,x+w/2,31)};
  cx.textAlign="center";
  chip(12,86,"🐭 "+(myScore+their.score),"#ff5c8a");
  const left=state&&t>=0?Math.max(0,Math.ceil(DUR-t)):DUR;chip(CX-46,92,"⏱ "+left+"s",left<=10&&run?"#ff8a3d":"#b58cff");
  chip(W-98,86,partnerOnline()?"💞 2/2":"🐾 1/2","#4fb3e8");
  // Countdown / Banner
  if(state&&t<0&&t>-4){const n=Math.ceil(-t),f=-t-Math.floor(-t);cx.save();cx.translate(CX,CY-130);const s=1+f*.6;cx.scale(s,s);
    cx.font="900 64px system-ui";cx.lineWidth=8;cx.strokeStyle="#fff";cx.strokeText(n,0,0);cx.fillStyle="#ff5c8a";cx.fillText(n,0,0);cx.restore()}
  if(banner){const a=Math.min(1,banner.l*2);cx.globalAlpha=a;cx.font="900 30px system-ui";cx.lineWidth=7;cx.strokeStyle="#fff";cx.strokeText(banner.txt,CX,CY-140);cx.fillStyle="#ff5c8a";cx.fillText(banner.txt,CX,CY-140);cx.globalAlpha=1}
  cx.restore()}
function rr(x,y,w,h,r){cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()}
function ell(x,y,a,b){cx.beginPath();cx.ellipse(x,y,a,b,0,0,Math.PI*2)}
function line(x1,y1,x2,y2,c,w){cx.strokeStyle=c;cx.lineWidth=w;cx.lineCap="round";cx.beginPath();cx.moveTo(x1,y1);cx.lineTo(x2,y2);cx.stroke()}
function drawTico(x,y,h){cx.save();cx.translate(x,y);
  // Körper liegend
  cx.fillStyle="#fff";ell(14,6,40,22);cx.fill();cx.fillStyle="#222";ell(30,0,16,12);cx.fill();ell(4,16,10,6);cx.fill();
  // Schwanz
  cx.strokeStyle="#222";cx.lineWidth=8;cx.lineCap="round";cx.beginPath();cx.moveTo(50,10);cx.quadraticCurveTo(70,0,62,-14);cx.stroke();
  // Kopf
  cx.fillStyle="#fff";ell(-22,-6,26,23);cx.fill();
  cx.fillStyle="#222";cx.beginPath();cx.moveTo(-44,-16);cx.lineTo(-40,-42);cx.lineTo(-26,-26);cx.fill();
  cx.beginPath();cx.moveTo(-14,-27);cx.lineTo(-2,-42);cx.lineTo(0,-16);cx.fill();
  cx.beginPath();cx.ellipse(-12,-10,13,12,0,0,Math.PI*2);cx.fill();// Fleck übers Auge
  // Pflaster
  cx.save();cx.translate(-30,-22);cx.rotate(-.5);cx.fillStyle="#ffe0b8";rr(-11,-4,22,8,3);cx.fill();cx.fillStyle="#f4b98a";cx.fillRect(-3,-4,6,8);cx.restore();
  // Augen (müde)
  line(-34,-6,-26,-6,"#5a1736",2.5);line(-16,-6,-8,-6,"#fff",2.5);
  cx.fillStyle="#ffb3c7";ell(-22,2,3,2);cx.fill();
  cx.fillStyle="#ffc2d6";ell(-38,4,5,3);cx.fill();ell(-6,4,5,3);cx.fill();
  // Träne wenn verletzt
  if(h<HEARTS){cx.fillStyle="#7cc4ff";ell(-30,2+((performance.now()/300)%1)*6,2,3);cx.fill()}
  cx.restore()}
function drawCat(x,y,c,name,mineFlag,dir,mv){cx.save();cx.translate(x,y);const tt=performance.now()/1000+(mineFlag?0:2);
  const hop=mv>.3?Math.abs(Math.sin(tt*12))*-5:Math.sin(tt*3)*1.5,sq=mv>.3?1+Math.sin(tt*24)*.04:1;
  cx.fillStyle="#0002";ell(0,27,22-(hop<0?-hop:0),6);cx.fill();
  cx.translate(0,hop);cx.scale(dir*(2-sq),sq);
  // Schwanz
  cx.strokeStyle=c.fur;cx.lineWidth=7;cx.lineCap="round";cx.beginPath();cx.moveTo(-14,18);cx.quadraticCurveTo(-30,10,-26+Math.sin(tt*6)*5,-6);cx.stroke();
  // Körper
  cx.fillStyle=c.fur;ell(0,14,18,15);cx.fill();cx.fillStyle="#ffffff55";ell(2,17,10,9);cx.fill();cx.fillStyle=c.fur;
  // Kopf
  ell(0,-8,24,20);cx.fill();
  cx.beginPath();cx.moveTo(-22,-14);cx.lineTo(-18,-36);cx.lineTo(-4,-24);cx.fill();
  cx.beginPath();cx.moveTo(22,-14);cx.lineTo(18,-36);cx.lineTo(4,-24);cx.fill();
  cx.fillStyle="#ffd1dc";cx.beginPath();cx.moveTo(-18,-20);cx.lineTo(-16,-30);cx.lineTo(-9,-24);cx.fill();
  cx.beginPath();cx.moveTo(18,-20);cx.lineTo(16,-30);cx.lineTo(9,-24);cx.fill();
  // Gesicht (blinzeln)
  const blink=(tt%3.4)<.12;
  if(blink){line(-12,-8,-6,-8,"#3b1029",2.2);line(6,-8,12,-8,"#3b1029",2.2)}
  else{cx.fillStyle="#3b1029";ell(-9,-8,3.6,4.8);cx.fill();ell(9,-8,3.6,4.8);cx.fill();cx.fillStyle="#fff";ell(-8,-10,1.4,1.4);cx.fill();ell(10,-10,1.4,1.4);cx.fill()}
  cx.strokeStyle="#3b1029";cx.lineWidth=1.8;cx.beginPath();cx.arc(-3,0,3,0,Math.PI);cx.arc(3,0,3,0,Math.PI);cx.stroke();
  cx.fillStyle="#ffb3c7";ell(-15,1,4,2.5);cx.fill();ell(15,1,4,2.5);cx.fill();
  line(-26,-4,-16,-3,"#ffffffaa",1.2);line(26,-4,16,-3,"#ffffffaa",1.2);
  // Halsband mit Glöckchen
  cx.strokeStyle=c.dark;cx.lineWidth=4;cx.beginPath();cx.arc(0,-4,19,Math.PI*.3,Math.PI*.7);cx.stroke();
  cx.fillStyle="#ffcf40";ell(0,13,4,4);cx.fill();cx.fillStyle="#fff8";ell(-1,12,1.4,1.4);cx.fill();
  // Pfoten
  const pw=mv>.3?Math.sin(tt*24)*3:0;cx.fillStyle="#fff";ell(-8,27+pw,5,3.5);cx.fill();ell(8,27-pw,5,3.5);cx.fill();
  cx.setTransform(cx.getTransform());cx.restore();
  // Name-Schild
  cx.save();cx.translate(x,y);cx.font="900 11px system-ui";cx.textAlign="center";const lbl=name+(mineFlag?" ★":"");const w=cx.measureText(lbl).width+14;
  cx.fillStyle=c.dark;rr(-w/2,34,w,16,8);cx.fill();cx.fillStyle="#fff";cx.fillText(lbl,0,42.5);cx.restore()}
function drawRat(x,y,ang,t){cx.save();cx.translate(x,y);cx.rotate(ang+Math.PI);// schaut zur Mitte
  const w=Math.sin(t*20)*3;
  cx.strokeStyle="#e89aa8";cx.lineWidth=2.5;cx.lineCap="round";cx.beginPath();cx.moveTo(-14,0);cx.quadraticCurveTo(-26,w*2,-32,-4+w);cx.stroke();
  cx.fillStyle="#9b93a6";ell(0,0,15,10);cx.fill();
  ell(13,0,8,7);cx.fill();
  cx.fillStyle="#f7b6c8";ell(8,-8,4,4);cx.fill();ell(8,8,4,4);cx.fill();
  cx.fillStyle="#ff7fa1";ell(21,0,2.5,2.5);cx.fill();
  cx.fillStyle="#2a1830";ell(15,-3,1.6,1.6);cx.fill();ell(15,3,1.6,1.6);cx.fill();
  cx.restore()}


/* ================= 3D-Grafik (three.js) ================= */
let G3=null;const U=10;// 10 Spiel-Pixel = 1 3D-Einheit
const P3=(x,y)=>({x:(x-CX)/U,z:(y-CY)/U});
function setup3d(){const T=window.THREE;if(!T)return;
  try{
  const host=$("game"),c3=document.createElement("canvas");c3.id="g3d";host.insertBefore(c3,cv);
  const ren=new T.WebGLRenderer({canvas:c3,antialias:true,alpha:true});ren.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(38,1,1,400);
  // Licht
  scene.add(new T.HemisphereLight(0xffffff,0x8aa894,.5));
  const sun=new T.DirectionalLight(0xffffff,.75);sun.position.set(-14,40,18);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-26,right:26,top:36,bottom:-36,near:5,far:90});sun.shadow.radius=4;scene.add(sun);
  // Toon-Verlauf
  const gm=new T.DataTexture(new Uint8Array([90,170,255]),3,1,T.RedFormat);gm.minFilter=gm.magFilter=T.NearestFilter;gm.needsUpdate=true;
  const M=(c,o={})=>new T.MeshToonMaterial(Object.assign({color:c,gradientMap:gm},o));
  const sh=m=>{m.castShadow=true;return m};
  const sph=(r,mat,sx=1,sy=1,sz=1)=>{const m=new T.Mesh(new T.SphereGeometry(r,24,16),mat);m.scale.set(sx,sy,sz);return m};
  // Insel
  const hw=W/2/U,hh=H/2/U,rad=2.8,shape=new T.Shape();
  shape.moveTo(-hw+rad,-hh);shape.lineTo(hw-rad,-hh);shape.quadraticCurveTo(hw,-hh,hw,-hh+rad);shape.lineTo(hw,hh-rad);shape.quadraticCurveTo(hw,hh,hw-rad,hh);
  shape.lineTo(-hw+rad,hh);shape.quadraticCurveTo(-hw,hh,-hw,hh-rad);shape.lineTo(-hw,-hh+rad);shape.quadraticCurveTo(-hw,-hh,-hw+rad,-hh);
  const isl=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:3,bevelEnabled:true,bevelSize:.6,bevelThickness:.6,bevelSegments:3}),[M(0x8fd9a4),M(0xc58a5a)]);
  isl.rotation.x=Math.PI/2;isl.position.set(0,-.01,(H/2-CY)/U*0+((H/2)-CY)/U);isl.receiveShadow=true;scene.add(isl);
  // Grasbüschel + Blumen (Instanzen)
  const r=rng(11),dummy=new T.Object3D();
  const grass=new T.InstancedMesh(new T.ConeGeometry(.25,.9,5),M(0x4caf6a),220);
  for(let i=0;i<220;i++){const p=P3(r()*W,80+r()*(H-95));dummy.position.set(p.x,.3,p.z);dummy.rotation.set((r()-.5)*.4,0,(r()-.5)*.4);dummy.scale.setScalar(.7+r()*.6);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix)}
  scene.add(grass);
  const flw=new T.InstancedMesh(new T.SphereGeometry(.4,10,8),M(0xffffff),60),fcols=[0xffffff,0xffb3cf,0xcbb2ff,0xffe2a8];
  for(let i=0;i<60;i++){let x,y;do{x=r()*W;y=90+r()*(H-100)}while(Math.hypot(x-CX,y-CY)<100);const p=P3(x,y);
    dummy.position.set(p.x,.25,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,.6,1);dummy.updateMatrix();flw.setMatrixAt(i,dummy.matrix);flw.setColorAt(i,new T.Color(fcols[i%4]))}
  scene.add(flw);
  // Weg-Ring
  const ring=new T.Mesh(new T.RingGeometry(7.6,9.6,48),M(0xf3e2c2,{transparent:true,opacity:.7}));ring.rotation.x=-Math.PI/2;ring.position.set(0,.03,.6);ring.receiveShadow=true;scene.add(ring);
  // Zaun hinten
  const fence=new T.InstancedMesh(new T.BoxGeometry(1,2.6,.4),M(0xfff7ee),18);
  for(let i=0;i<18;i++){const p=P3(12+i*20.5,80);dummy.position.set(p.x,1.3,p.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();fence.setMatrixAt(i,dummy.matrix)}
  fence.castShadow=true;scene.add(fence);
  for(const yy of [.8,1.8]){const rail=new T.Mesh(new T.BoxGeometry(W/U,.3,.3),M(0xf0e2d0));rail.position.set(0,yy,P3(0,80).z-.3);scene.add(rail)}
  // Körbchen + Tico
  const basket=sh(new T.Mesh(new T.CylinderGeometry(6.2,5.4,1.6,32),M(0xd9a066)));basket.position.set(0,.8,.9);scene.add(basket);
  const cushion=sh(sph(5.6,M(0xffd6e4),1,.28,.62));cushion.position.set(0,1.7,.9);scene.add(cushion);
  let tico=new T.Group();const W1=M(0xffffff),B1=M(0x262626);
  const tb=sh(sph(2.6,W1,1.5,.9,1));tb.position.set(1.2,2.6,1);tico.add(tb);
  const sp1=sph(1.3,B1,1.2,.8,1);sp1.position.set(2.3,3.3,.6);tico.add(sp1);
  const th=sh(sph(2.1,W1));th.position.set(-2.2,3.3,1.2);tico.add(th);
  const patch=sph(1.05,B1);patch.position.set(-1.6,3.7,2.6);patch.scale.set(1,1,.5);tico.add(patch);
  for(const s of [-1,1]){const ear=sh(new T.Mesh(new T.ConeGeometry(.7,1.4,4),B1));ear.position.set(-2.2+s*1.1,5,1);ear.rotation.z=-s*.35;tico.add(ear)}
  const tail=sh(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(4.6,2.6,1),new T.Vector3(6,3.4,1.6),new T.Vector3(5.6,5,2)]),12,.38,8),B1));tico.add(tail);
  const band=new T.Mesh(new T.BoxGeometry(1.8,.5,.3),M(0xffd8b0));band.position.set(-3,4.6,2.3);band.rotation.z=.6;tico.add(band);
  for(const s of [-1,1]){const e=new T.Mesh(new T.BoxGeometry(.6,.12,.1),M(0x5a1736));e.position.set(-2.2+s*.8,3.5,3.2);tico.add(e)}
  const tblush=sph(.3,M(0xffb3c7),1.4,.8,.4);tblush.position.set(-3.4,3,2.9);tico.add(tblush);
  tico.position.z=0;scene.add(tico);
  if(window.makeTico3D){scene.remove(tico);const nt=window.makeTico3D(T,"hurt");nt.userData.base=2.2;nt.scale.setScalar(2.2);nt.position.set(.6,1.7,1.2);nt.rotation.y=-.25;nt.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(nt);tico=nt}
  const aura=new T.Mesh(new T.RingGeometry(6.4,7.4,48),new T.MeshBasicMaterial({color:0xff8fb1,transparent:true,opacity:.35,side:T.DoubleSide}));aura.rotation.x=-Math.PI/2;aura.position.set(0,.06,.6);scene.add(aura);
  // Katzen
  function makeCat(col,dark){const g=new T.Group(),body=new T.Group();g.add(body);const F=M(col),D=M(dark),Wt=M(0xffffff),K=M(0x3b1029);
    const b=sh(sph(1.6,F,1,1,1.05));b.position.y=1.6;body.add(b);
    const belly=sph(1,Wt,1,1,.6);belly.position.set(0,1.5,1);body.add(belly);
    const head=new T.Group();head.position.y=3.8;body.add(head);
    head.add(sh(sph(2,F,1.1,.95,1)));
    for(const s of [-1,1]){const ear=sh(new T.Mesh(new T.ConeGeometry(.7,1.5,4),F));ear.position.set(s*1.25,1.75,0);ear.rotation.z=-s*.3;head.add(ear);
      const inn=new T.Mesh(new T.ConeGeometry(.42,.9,4),M(0xffd1dc));inn.position.set(s*1.22,1.62,.28);inn.rotation.z=-s*.3;head.add(inn)}
    const eyes=[];for(const s of [-1,1]){const e=sph(.3,K,1,1.3,.6);e.position.set(s*.75,.15,1.85);head.add(e);eyes.push(e);
      const hl=sph(.1,Wt);hl.position.set(s*.75+.1,.3,2.02);head.add(hl);
      const bl=sph(.33,M(0xffb3c7),1.3,.7,.3);bl.position.set(s*1.3,-.45,1.7);head.add(bl)}
    const nose=sph(.18,M(0xff7fa1));nose.position.set(0,-.25,2.1);head.add(nose);
    const collar=new T.Mesh(new T.TorusGeometry(1.25,.18,8,24),D);collar.rotation.x=Math.PI/2;collar.position.y=2.75;body.add(collar);
    const bell=sh(sph(.32,M(0xffcf40)));bell.position.set(0,2.5,1.25);body.add(bell);
    const paws=[];for(const s of [-1,1]){const p=sh(sph(.45,Wt,1,.6,1.2));p.position.set(s*.7,.25,.9);body.add(p);paws.push(p)}
    const tl=sh(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,1,-1.3),new T.Vector3(0,2,-2.4),new T.Vector3(0,3.4,-2.2)]),10,.3,8),F));
    const tg=new T.Group();tg.add(tl);body.add(tg);
    g.userData={body,eyes,paws,tg};scene.add(g);return g}
  const cats={Riebal:makeCat(0x7cc4ff,0x3d8fd6),Tatjana:makeCat(0xff7a8f,0xd63a57)};for(const k in cats)cats[k].scale.setScalar(1.35);
  // Ratten-Pool
  const rats3=[];for(let i=0;i<24;i++){const g=new T.Group(),G=M(0x9b93a6),Pk=M(0xf7b6c8),hot=new T.MeshBasicMaterial({color:0xff3d5a,transparent:true,opacity:0});
    const b=sh(sph(1.1,G,1,.75,1.4));b.position.y=.8;g.add(b);
    const h=sh(sph(.7,G,1,.9,1.1));h.position.set(0,1,1.5);g.add(h);
    for(const s of [-1,1]){const e=sph(.38,Pk,1,1,.3);e.position.set(s*.55,1.6,1.2);g.add(e);const ey=sph(.1,M(0x2a1830));ey.position.set(s*.3,1.2,2.1);g.add(ey)}
    const n=sph(.16,M(0xff7fa1));n.position.set(0,.95,2.3);g.add(n);
    const tl=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,.6,-1.4),new T.Vector3(.6,.4,-2.6),new T.Vector3(-.3,.5,-3.6)]),8,.1,6),Pk);g.add(tl);
    const glow=new T.Mesh(new T.RingGeometry(1.6,2.1,24),hot);glow.rotation.x=-Math.PI/2;glow.position.y=.08;g.add(glow);
    g.scale.setScalar(1.3);g.visible=false;g.userData={hot};scene.add(g);rats3.push(g)}
  // Himmel, Nebel, Wasser, Wolken, Bäume, Felsen
  {const c=document.createElement("canvas");c.width=4;c.height=256;const x=c.getContext("2d"),gr=x.createLinearGradient(0,0,0,256);
   gr.addColorStop(0,"#5fb4ff");gr.addColorStop(.55,"#bfe6ff");gr.addColorStop(1,"#ffe7f0");x.fillStyle=gr;x.fillRect(0,0,4,256);scene.background=new T.CanvasTexture(c)}
  scene.fog=new T.Fog(0xcfeaff,90,190);
  const water=new T.Mesh(new T.CircleGeometry(160,48),M(0x49b6e8));water.rotation.x=-Math.PI/2;water.position.y=-5.5;scene.add(water);
  const foam=new T.Mesh(new T.RingGeometry(23,26,48),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.5}));foam.rotation.x=-Math.PI/2;foam.position.set(0,-5.4,-3);foam.scale.set(1,1.55,1);scene.add(foam);
  const clouds=[];for(let i=0;i<9;i++){const cg=new T.Group();for(let k=0;k<4;k++){const b=new T.Mesh(new T.SphereGeometry(2.4+r()*1.8,12,10),M(0xffffff));b.position.set(k*2.6-4,r()*1.2,r()*1.5);cg.add(b)}
    cg.position.set(-70+r()*140,14+r()*14,-90+r()*70);cg.scale.setScalar(1.2+r());scene.add(cg);clouds.push(cg)}
  const deco=(x,y,f)=>{const p=P3(x,y),g=f();g.position.set(p.x,0,p.z);g.traverse(o=>{if(o.isMesh){o.castShadow=true}});scene.add(g)};
  const tree=()=>{const g=new T.Group(),tr=new T.Mesh(new T.CylinderGeometry(.35,.5,2.6,8),M(0x8a5a3b));tr.position.y=1.3;g.add(tr);
    [[2.2,3.4],[1.7,4.9],[1.1,6.1]].forEach(([r0,y0])=>{const c=new T.Mesh(new T.ConeGeometry(r0,2.2,9),M(0x2fa060));c.position.y=y0;g.add(c)});return g};
  const rock=()=>{const g=new T.Group(),m=new T.Mesh(new T.DodecahedronGeometry(1.1),M(0x9aa0aa));m.scale.set(1.3,.7,1);m.position.y=.4;g.add(m);return g};
  const mush=()=>{const g=new T.Group(),st=new T.Mesh(new T.CylinderGeometry(.18,.22,.6,8),M(0xfff4e0));st.position.y=.3;g.add(st);const cap=new T.Mesh(new T.SphereGeometry(.45,12,8,0,Math.PI*2,0,Math.PI/2),M(0xff5a6a));cap.position.y=.6;g.add(cap);return g};
  deco(22,110,tree);deco(338,112,tree);deco(18,585,tree);deco(345,580,tree);deco(330,250,rock);deco(28,420,rock);deco(60,575,mush);deco(300,96,mush);deco(342,420,mush);
  // ---- mehr Details: Hintergrund-Inseln, Wasserfall, Kratzbaum, Büsche, Lichterkette, Schmetterlinge
  const isle=(x,y,z,sc)=>{const g=new T.Group(),top=new T.Mesh(new T.CylinderGeometry(6,4.5,2.4,9),M(0x86d49c));g.add(top);
    const rockB=new T.Mesh(new T.ConeGeometry(4.6,6,9),M(0xb98b62));rockB.rotation.x=Math.PI;rockB.position.y=-4.2;g.add(rockB);
    for(let i=0;i<3;i++){const t=tree();t.position.set(-3+i*3,1.2,(i%2)*1.5-.7);t.scale.setScalar(.7);g.add(t)}
    g.position.set(x,y,z);g.scale.setScalar(sc);scene.add(g);return g};
  const isles=[isle(-46,6,-70,1.4),isle(44,10,-85,1.1),isle(58,-2,-35,.8)];
  const fall=new T.Mesh(new T.PlaneGeometry(4,9),new T.MeshBasicMaterial({color:0xbfe9ff,transparent:true,opacity:.75}));fall.position.set(10,-3.3,P3(0,H).z+1.35);scene.add(fall);
  const fallFoam=new T.Mesh(new T.CircleGeometry(3.4,20),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.6}));fallFoam.rotation.x=-Math.PI/2;fallFoam.position.set(10,-5.35,P3(0,H).z+3.2);scene.add(fallFoam);
  const ctree=new T.Group();{const post=new T.Mesh(new T.CylinderGeometry(.55,.55,6,14),M(0xe7cfa6));post.position.y=3;ctree.add(post);
    for(let i=0;i<6;i++){const rope=new T.Mesh(new T.TorusGeometry(.58,.07,6,16),M(0xcfae7c));rope.rotation.x=Math.PI/2;rope.position.y=1+i*.6;ctree.add(rope)}
    const pl1=new T.Mesh(new T.CylinderGeometry(2,2,.4,20),M(0xf3ead9));pl1.position.y=6.1;ctree.add(pl1);
    const pl2=new T.Mesh(new T.CylinderGeometry(1.4,1.4,.35,18),M(0xf3ead9));pl2.position.set(1.4,3.4,0);ctree.add(pl2);
    const ball=new T.Mesh(new T.SphereGeometry(.4,12,10),M(0xff6b8a));ball.position.set(-1.2,5.2,0);ctree.add(ball);const str=new T.Mesh(new T.CylinderGeometry(.03,.03,.9,4),M(0x888888));str.position.set(-1.2,5.8,0);ctree.add(str);
    const p0=P3(CX+92,CY-62);ctree.position.set(p0.x,0,p0.z);ctree.traverse(o=>{if(o.isMesh)o.castShadow=true});scene.add(ctree)}
  const bush=()=>{const g=new T.Group();for(let i=0;i<4;i++){const b=new T.Mesh(new T.IcosahedronGeometry(.9+r()*.5,0),M(i%2?0x3fae6a:0x56c47c));b.position.set((r()-.5)*2,.6+r()*.5,(r()-.5)*1.4);g.add(b)}
    if(r()<.6){for(let k=0;k<3;k++){const f=new T.Mesh(new T.SphereGeometry(.18,8,6),M([0xff6b8a,0xffd84a,0xffffff][k]));f.position.set((r()-.5)*2,1.4,(r()-.5)*1.4);g.add(f)}}return g};
  [[70,96],[150,96],[220,96],[290,96],[12,300],[350,360],[12,500],[350,520],[120,590],[250,592]].forEach(([x,y])=>deco(x,y,bush));
  const lights=[];for(let i=0;i<17;i++){const p=P3(12+i*20.5,78);const l=new T.Mesh(new T.SphereGeometry(.22,8,6),new T.MeshBasicMaterial({color:[0xffd84a,0xff8fb1,0x7fe1ff][i%3]}));l.position.set(p.x+1,2.9+Math.sin(i*1.3)*.15,p.z);scene.add(l);lights.push(l)}
  const flies=[];for(let i=0;i<5;i++){const g=new T.Group(),wm=new T.MeshBasicMaterial({color:[0xffb3d1,0xffe08a,0xb9a6ff,0x9fe6ff,0xffffff][i],side:T.DoubleSide});
    const w1=new T.Mesh(new T.CircleGeometry(.45,10),wm),w2=w1.clone();w1.position.x=.42;w2.position.x=-.42;const bd=new T.Mesh(new T.CapsuleGeometry(.08,.5,4,6),M(0x333333));bd.rotation.z=Math.PI/2;
    const p1=new T.Group(),p2=new T.Group();p1.add(w1);p2.add(w2);g.add(p1,p2,bd);g.userData={p1,p2,ph:i*1.7,cx:(r()-.5)*28,cz:(r()-.5)*40};scene.add(g);flies.push(g)}
  // Rattenkönig
  const boss=new T.Group();{const G=M(0x6e5a84),Pk=M(0xf7b6c8),gold=M(0xffc93c);
    const b=sh(sph(1.1,G,1,.8,1.35));b.position.y=.9;boss.add(b);const h=sh(sph(.75,G,1,.9,1.1));h.position.set(0,1.15,1.5);boss.add(h);
    for(const s0 of [-1,1]){const e=sph(.42,Pk,1,1,.3);e.position.set(s0*.6,1.8,1.2);boss.add(e);const ey=sph(.13,new T.MeshBasicMaterial({color:0xff2a3d}));ey.position.set(s0*.32,1.35,2.18);boss.add(ey)}
    const n=sph(.17,M(0xff7fa1));n.position.set(0,1.05,2.3);boss.add(n);
    const crown=new T.Group();const base=new T.Mesh(new T.CylinderGeometry(.55,.6,.35,12,1,true),gold);crown.add(base);
    for(let i=0;i<5;i++){const a=i/5*Math.PI*2,c=new T.Mesh(new T.ConeGeometry(.14,.45,6),gold);c.position.set(Math.cos(a)*.55,.38,Math.sin(a)*.55);crown.add(c)}
    const gem=sph(.12,new T.MeshBasicMaterial({color:0x41d1ff}));gem.position.set(0,.05,.6);crown.add(gem);crown.position.set(0,2.05,1.35);crown.rotation.x=-.2;boss.add(crown);
    const tl=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,.6,-1.4),new T.Vector3(.7,.4,-2.8),new T.Vector3(-.4,.6,-3.9)]),10,.14,6),Pk);boss.add(tl);
    boss.scale.setScalar(3);boss.visible=false;scene.add(boss)}
  const shield=new T.Mesh(new T.SphereGeometry(6.2,24,16),new T.MeshBasicMaterial({color:0x6fd8ff,transparent:true,opacity:.22,depthWrite:false}));shield.visible=false;scene.add(shield);
  const bossMats=[];boss.traverse(o=>{if(o.isMesh&&o.material.isMeshToonMaterial&&!bossMats.includes(o.material))bossMats.push(o.material)});
  G3={T,ren,scene,cam,cats,rats3,tico,aura,c3,boss,shield,bossMats,clouds,foam,isles,fall,fallFoam,lights,flies,ray:new T.Raycaster(),plane:new T.Plane(new T.Vector3(0,1,0),0),v:new T.Vector3()};
  }catch(e){G3=null}
}
function resize3d(){const r=cv.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=r.width*dpr;cv.height=r.height*dpr;cx.setTransform(dpr,0,0,dpr,0,0);
  G3.ren.setSize(r.width,r.height,false);Object.assign(G3.c3.style,{width:r.width+"px",height:r.height+"px",left:cv.offsetLeft+"px",top:cv.offsetTop+"px"});
  const cam=G3.cam;cam.aspect=r.width/r.height;cam.updateProjectionMatrix();
  // Kamera so weit weg, dass das ganze Feld sichtbar ist
  const corners=[[0,80],[W,80],[0,H],[W,H]].map(([x,y])=>P3(x,y));
  for(let d=30;d<200;d+=1){cam.position.set(0,d*.84,d*.54+2);cam.lookAt(0,0,1.5);cam.updateMatrixWorld();
    if(corners.every(p=>{const v=G3.v.set(p.x,0,p.z).project(cam);return Math.abs(v.x)<.98&&v.y<.84&&v.y>-.95}))break}
  G3.camBase=cam.position.clone()}
function proj(x,y,h=0){const p=P3(x,y),v=G3.v.set(p.x,h,p.z).project(G3.cam),r=cv.getBoundingClientRect();return{x:(v.x+1)/2*r.width,y:(1-v.y)/2*r.height}}
function toWorld3d(e){const r=cv.getBoundingClientRect(),m={x:(e.clientX-r.left)/r.width*2-1,y:-(e.clientY-r.top)/r.height*2+1};
  G3.ray.setFromCamera(m,G3.cam);const hit=new G3.T.Vector3();if(!G3.ray.ray.intersectPlane(G3.plane,hit))return{x:mine.tx,y:mine.ty};return{x:hit.x*U+CX,y:hit.z*U+CY}}
function poseCat(g,x,y,dirAng,mv,tt,show){g.visible=show;if(!show)return;const p=P3(x,y),u=g.userData;
  g.position.set(p.x,mv>.3?Math.abs(Math.sin(tt*12))*.6:0,p.z);
  let a=g.rotation.y,d=dirAng-a;d=Math.atan2(Math.sin(d),Math.cos(d));g.rotation.y=a+d*.2;
  const sq=mv>.3?1+Math.sin(tt*24)*.05:1+Math.sin(tt*3)*.02;u.body.scale.set(2-sq,sq,2-sq);
  u.tg.rotation.z=Math.sin(tt*6)*.5;
  const bl=(tt%3.4)<.12?.15:1;u.eyes.forEach(e=>e.scale.y=1.3*bl);
  const pw=mv>.3?Math.sin(tt*24)*.25:0;u.paws[0].position.z=.9+pw;u.paws[1].position.z=.9-pw}
const dirs={me:0,them:0};
function draw3d(){const T=G3.T,now=performance.now()/1000,t=gameTime(),run=state&&t>=0&&!ended,h=state&&t>=0?hearts(t):HEARTS;
  // Katzen
  const me=RT().me,mk=me==="Tatjana"?"Tatjana":"Riebal";
  const mdx=mine.tx-mine.x,mdy=mine.ty-mine.y;if(Math.hypot(mdx,mdy)>3)dirs.me=Math.atan2(mdx,mdy);
  const odx=their.dx-their.x,ody=their.dy-their.y;if(Math.hypot(odx,ody)>3)dirs.them=Math.atan2(odx,ody);
  for(const n in G3.cats){const isMe=n===mk,isO=!isMe&&partnerOnline();
    poseCat(G3.cats[n],isMe?mine.x:their.x,isMe?mine.y:their.y,isMe?dirs.me:dirs.them,isMe?moving.me:moving.them,now+(isMe?0:2),isMe||isO)}
  // Tico + Aura
  const br=(G3.tico.userData.base||1)*(1+Math.sin(now*2.2)*.025);G3.tico.scale.set(br,br,br);
  G3.aura.material.color.setHex(h<=2?0xff4d6d:0xff8fb1);G3.aura.material.opacity=.25+.2*(.5+.5*Math.sin(now*3));const as=1+.04*Math.sin(now*3);G3.aura.scale.set(as,as,1);
  // Ratten
  let k=0;const offs=[];
  if(run)for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);
    if(p.x<-10||p.x>W+10||p.y<70||p.y>H+10){offs.push(p);continue}
    const g=G3.rats3[k++];if(!g)break;g.visible=true;const q=P3(p.x,p.y);g.position.set(q.x,Math.abs(Math.sin(t*16+rt.id))*.25,q.z);
    g.rotation.y=Math.atan2(CX-p.x,CY-p.y);g.userData.hot.opacity=Math.hypot(p.x-CX,p.y-CY)<120?.45+.35*Math.sin(now*14):0}
  for(;k<G3.rats3.length;k++)G3.rats3[k].visible=false;
  // Boss
  const ba=state&&t>=0&&bossAlive(t)&&!ended;G3.boss.visible=ba;G3.shield.visible=false;let bp=null,team=false;
  if(ba){bp=bossPos(t);const q=P3(bp.x,bp.y);G3.boss.position.set(q.x,Math.abs(Math.sin(now*6))*.4,q.z);G3.boss.rotation.y=Math.atan2(CX-bp.x,CY-bp.y);
    team=partnerOnline()&&Math.hypot(mine.x-bp.x,mine.y-bp.y)<110&&Math.hypot(their.x-bp.x,their.y-bp.y)<110;
    G3.shield.visible=!team;G3.shield.position.set(q.x,3,q.z);G3.shield.material.opacity=.16+.08*Math.sin(now*5);
    G3.bossMats.forEach(m=>m.emissive&&m.emissive.setHex(bossFlash>0?0xff3030:0x000000))}
  G3.clouds.forEach((c,i)=>{c.position.x+=.01*(1+i%3);if(c.position.x>80)c.position.x=-80});
  G3.foam.material.opacity=.35+.15*Math.sin(now*1.5);
  G3.isles.forEach((g,i)=>{g.position.y+=Math.sin(now*.6+i)*.006});
  G3.fall.material.opacity=.6+.15*Math.sin(now*9);G3.fallFoam.scale.setScalar(1+.08*Math.sin(now*6));
  G3.lights.forEach((l,i)=>{const k=.6+.4*Math.sin(now*3+i*.9);l.scale.setScalar(k)});
  G3.flies.forEach(f=>{const u=f.userData,a=now*.5+u.ph;f.position.set(u.cx+Math.cos(a)*6,3+Math.sin(a*2.3)*1.2,u.cz+Math.sin(a*1.3)*5);f.rotation.y=-a;
    const fl=Math.sin(now*22+u.ph)*1.1;u.p1.rotation.y=fl;u.p2.rotation.y=-fl});
  // Kamera-Wackeln
  const cb=G3.camBase;if(cb){let sx=0,sy=0;if(shake>0){shake-=1/60;sx=(Math.random()-.5)*.8;sy=(Math.random()-.5)*.8}G3.cam.position.set(cb.x+sx,cb.y+sy,cb.z)}
  G3.ren.render(G3.scene,G3.cam);
  // ---- 2D-Overlay ----
  const rc=cv.getBoundingClientRect();cx.clearRect(0,0,rc.width,rc.height);cx.textAlign="center";cx.textBaseline="middle";
  // Namensschilder
  const tag=(x,y,c,txt)=>{const p=proj(x,y,0);cx.font="900 11px system-ui";const w=cx.measureText(txt).width+14;cx.fillStyle=c;rr(p.x-w/2,p.y+8,w,16,8);cx.fill();cx.fillStyle="#fff";cx.fillText(txt,p.x,p.y+16.5)};
  if(partnerOnline())tag(their.x,their.y,COL[mk==="Tatjana"?"Riebal":"Tatjana"].dark,partnerName());
  if(me)tag(mine.x,mine.y,COL[mk].dark,me+" ★");
  // Partikel
  parts.forEach(p=>{cx.globalAlpha=Math.max(0,Math.min(1,p.l));
    if(p.conf){const sx=p.x/W*rc.width,sy=p.y/H*rc.height;cx.save();cx.translate(sx,sy);cx.rotate(p.r||0);cx.fillStyle=p.conf;cx.fillRect(-5,-3,10,6);cx.restore();return}
    const s=proj(p.x,p.y,p.dot?.3:3);
    if(p.dot){cx.fillStyle=p.dot;cx.beginPath();cx.arc(s.x,s.y,3*p.l+1,0,7);cx.fill()}
    else if(p.txt){cx.font="900 "+(p.big?24:20)+"px system-ui";cx.lineWidth=5;cx.strokeStyle="#fff";cx.strokeText(p.c,s.x,s.y);cx.fillStyle=p.big?"#b58cff":"#ff3d7f";cx.fillText(p.c,s.x,s.y)}
    else{cx.font="20px system-ui";cx.fillText(p.c,s.x,s.y)}});cx.globalAlpha=1;
  // Warnpfeile
  offs.forEach(p=>{const s=proj(p.x,p.y,0),c=proj(CX,CY,0),x=Math.max(18,Math.min(rc.width-18,s.x)),y=Math.max(70,Math.min(rc.height-18,s.y)),a=Math.atan2(c.y-y,c.x-x);
    cx.save();cx.translate(x,y);cx.rotate(a);cx.globalAlpha=.6+.4*Math.sin(now*10);cx.fillStyle="#ff4d73";cx.beginPath();cx.moveTo(12,0);cx.lineTo(-8,-9);cx.lineTo(-3,0);cx.lineTo(-8,9);cx.fill();cx.restore()});cx.globalAlpha=1;
  if(run&&h<=2){cx.strokeStyle="rgba(255,60,90,"+(.25+.2*Math.sin(now*6))+")";cx.lineWidth=14;cx.strokeRect(0,0,rc.width,rc.height)}
  // ===== HUD im Spiele-Stil =====
  const slab=(x,y,w,hh,fill,sk=-.18)=>{cx.save();cx.translate(x,y);cx.transform(1,0,sk,1,0,0);cx.fillStyle="#0006";cx.fillRect(3,4,w,hh);cx.fillStyle=fill;cx.fillRect(0,0,w,hh);cx.restore()};
  const txt=(t0,x,y,size,fill="#fff",al="center")=>{cx.textAlign=al;cx.font="italic 900 "+size+"px system-ui";cx.lineWidth=Math.max(3,size/5);cx.strokeStyle="#1a1030";cx.lineJoin="round";cx.strokeText(t0,x,y);cx.fillStyle=fill;cx.fillText(t0,x,y)};
  const RW=rc.width,ST=(document.getElementById("gSafe")||{}).offsetHeight||0;cx.save();cx.translate(0,ST);
  // Tico-Leben
  slab(12,12,Math.min(128,RW*.32),40,"#1a1030dd");txt("TICO",22,24,13,"#ffd84a","left");
  const bw=Math.min(104,RW*.27),seg=bw/HEARTS;for(let i=0;i<HEARTS;i++){const on=i<h,c=h<=2?"#ff3b5c":"#4dff88";
    cx.save();cx.translate(22+i*seg,33);cx.transform(1,0,-.18,1,0,0);cx.fillStyle=on?c:"#ffffff22";cx.fillRect(0,0,seg-3,11);cx.restore()}
  // Zeit
  const left=state&&t>=0?Math.max(0,Math.ceil(DUR-t)):DUR,mm=Math.floor(left/60)+":"+String(left%60).padStart(2,"0");
  txt(mm,RW/2,32,30,left<=15&&run?"#ff5c5c":"#fff");
  // Ratten + Team
  slab(RW-118,12,106,40,"#1a1030dd");txt("🐀 "+(myScore+their.score),RW-66,25,15,"#fff");txt(partnerOnline()?"TEAM 2/2":"SOLO 1/2",RW-66,42,11,partnerOnline()?"#4dff88":"#ffb84d");
  // Boss-Balken
  if(ba){const BW=Math.min(300,RW-40),bx=(RW-BW)/2;txt("👑 RATTENKÖNIG",RW/2,68,15,"#ffd84a");
    slab(bx,78,BW,14,"#1a1030dd");const f=bossHP()/BOSS_HP;cx.save();cx.translate(bx+2,80);cx.transform(1,0,-.18,1,0,0);
    const gr=cx.createLinearGradient(0,0,BW,0);gr.addColorStop(0,"#ff2e63");gr.addColorStop(1,"#ff9a3c");cx.fillStyle=gr;cx.fillRect(0,0,(BW-4)*f,10);cx.restore();
    const bs=proj(bp.x,bp.y,8);txt(team?"⚔️ ANGRIFF!":"🛡️ Nur zu zweit!",bs.x,bs.y-8,team?16:13,team?"#4dff88":"#7fe1ff")}
  // Countdown / Banner
  cx.restore();const mid=rc.height*.3;
  if(state&&t<0&&t>-4){const n=Math.ceil(-t),f=-t-Math.floor(-t);cx.save();cx.translate(RW/2,mid);const sc=1+f*.6;cx.scale(sc,sc);txt(n,0,0,72,"#ffd84a");cx.restore()}
  if(banner){const al=Math.min(1,banner.l*2);cx.globalAlpha=al;const bh2=56;slab(-20,mid-bh2/2,RW+40,bh2,banner.boss?"#c0143cee":"#6a2cffee",0);
    txt(banner.txt,RW/2,mid+2,banner.boss?30:28,"#fff");cx.globalAlpha=1}
}

if(/debug/.test(location.search))window.__g={their,mine,get state(){return state},killAll(){rats.forEach(r=>localKills[r.id]=1)},bossPos:()=>bossPos(gameTime()),bossHP:()=>bossHP()};
/* ---------- Start ---------- */
function init(){cv=$("gCanvas");if(!cv)return;cx=cv.getContext("2d");setup3d();
  const go=e=>{e.preventDefault();audio();const p=toWorld(e);mine.tx=p.x;mine.ty=p.y};
  cv.addEventListener("pointerdown",e=>{cv.setPointerCapture?.(e.pointerId);go(e)});
  cv.addEventListener("pointermove",e=>{if(e.buttons||e.pointerType==="touch")go(e)});
  $("gOpen").onclick=openGame;$("gClose").onclick=closeGame;
  $("gStart").onclick=startGame;
  $("gCreate").onclick=()=>joinRoom(String(100+Math.floor(Math.random()*900)));
  $("gJoin").onclick=()=>joinRoom($("gCode").value);$("gCode").onkeydown=e=>{if(e.key==="Enter")joinRoom($("gCode").value)};
  $("gLeave").onclick=leaveRoom;
  $("gShare").onclick=async()=>{const t="Komm in meine Tico-Lobby! Code: "+room;try{if(navigator.share)await navigator.share({text:t});else{await navigator.clipboard.writeText(room);lobbyMsg("Code kopiert 📋")}}catch{}};$("gAgain").onclick=startGame;$("gBack").onclick=()=>{$("gEnd").classList.remove("on");updLobby()};
  $("gMute").onclick=()=>{muted=!muted;$("gMute").textContent=muted?"🔇":"🔊"};
  addEventListener("resize",()=>open&&resize());
  setInterval(()=>open&&updLobby(),1500)}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",init):init();
})();
