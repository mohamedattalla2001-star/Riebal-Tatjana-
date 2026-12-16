/* Katzen-Rettung – 2 Spieler online (Firebase), Tico beschützen */
(function(){
const W=360,H=600,CX=180,CY=330,DUR=90,HEARTS=5,BONK=36;
const COL={Riebal:{fur:"#7cc4ff",dark:"#3d8fd6",name:"Riebal"},Tatjana:{fur:"#ff7a8f",dark:"#d63a57",name:"Tatjana"}};
const $=id=>document.getElementById(id);
const RT=()=>window.RT||{};
let cv,cx,scale=1,ox=0,oy=0,raf=0,open=false;
let mine={x:120,y:470,tx:120,ty:470},their={x:240,y:470,dx:240,dy:470,t:0,score:0};
let state=null,rats=[],kills={},localKills={},myScore=0,lastSend=0,sentX=-1,sentY=-1,unsub=null,parts=[],ended=false,lastHearts=HEARTS,beeped=-1,muted=false;

/* ---------- Sound (WebAudio, alles selbst erzeugt) ---------- */
let ac=null;
function audio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch{}}if(ac&&ac.state==="suspended")ac.resume();return ac}
function tone(f1,f2,dur,type="sine",vol=.18,delay=0){const a=audio();if(!a||muted)return;
  const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;
  o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(a.destination);o.start(t);o.stop(t+dur+.05)}
const SFX={
  meow(){tone(620,880,.12,"triangle",.16);tone(880,520,.28,"triangle",.14,.11)},
  bonk(){tone(300,90,.12,"square",.12);tone(1600,2600,.09,"sine",.12,.05)},
  hurt(){tone(420,180,.35,"sawtooth",.09);tone(300,140,.4,"triangle",.1,.05)},
  beep(){tone(880,880,.12,"sine",.15)},go(){tone(1320,1320,.25,"sine",.18)},
  win(){[523,659,784,1047].forEach((f,i)=>tone(f,f,.22,"triangle",.16,i*.13))},
  lose(){[523,440,349].forEach((f,i)=>tone(f,f*.97,.3,"triangle",.14,i*.2))}
};

/* ---------- Ratten: aus Seed berechnet, bei beiden gleich ---------- */
function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function makeRats(seed){const r=rng(seed),out=[];let t=2.5,i=0;
  while(t<DUR-3){const ang=r()*Math.PI*2,sp=Math.min(115,42+i*1.4)+r()*15,R=380,d=R-46;
    out.push({id:i,s:t,ang,sp,R,reach:t+d/sp,wig:r()*6});
    t+=Math.max(.7,2.1-i*.04)+r()*.5;i++}
  return out}
function ratPos(rt,t){const d=Math.min(rt.R-46,(t-rt.s)*rt.sp),dist=rt.R-d,side=Math.sin((t-rt.s)*rt.wig)*8;
  const ca=Math.cos(rt.ang),sa=Math.sin(rt.ang);return{x:CX+ca*dist-sa*side,y:CY+sa*dist+ca*side,ang:rt.ang}}
const isKilled=id=>kills[id]!==undefined||localKills[id];
function gameTime(){return state&&state.start?(Date.now()-state.start)/1000:-1}
function hearts(t){let h=HEARTS;for(const rt of rats){if(rt.reach<=t&&!isKilled(rt.id))h--}return Math.max(0,h)}

/* ---------- Firebase ---------- */
const gameCol=()=>RT().base?RT().base.collection("game"):null;
function listen(){const c=gameCol();if(!c||unsub)return;
  unsub=c.onSnapshot(snap=>{snap.docChanges().forEach(ch=>{const id=ch.doc.id,v=ch.doc.data()||{};
      if(id==="state"){const fresh=!state||state.seed!==v.seed||state.start!==v.start;
        state={seed:+v.seed||0,start:+v.start||0,by:String(v.by||"")};kills=v.k&&typeof v.k==="object"?v.k:{};
        if(fresh){rats=state.seed?makeRats(state.seed):[];localKills={};myScore=0;ended=gameTime()>=DUR;lastHearts=HEARTS;beeped=gameTime()>1?-2:-1;parts=[];$("gEnd").classList.remove("on")}}
      else if(id==="p_"+RT().other().toLowerCase()){their.dx=+v.x||240;their.dy=+v.y||470;their.t=+v.t||0;their.score=+v.score||0}
    });updLobby()},e=>{lobbyMsg("Keine Verbindung zum Spiel 😿 ("+(e.code||"Fehler")+")")})}
function send(force){const c=gameCol(),me=RT().me;if(!c||!me)return;const now=Date.now();
  const moved=Math.abs(mine.x-sentX)+Math.abs(mine.y-sentY)>3;
  if(!force&&(now-lastSend<(moved?160:2500)))return;lastSend=now;sentX=mine.x;sentY=mine.y;
  c.doc("p_"+me.toLowerCase()).set({x:Math.round(mine.x),y:Math.round(mine.y),t:now,score:myScore}).catch(()=>{})}
function startGame(){const c=gameCol();if(!c)return;audio();
  c.doc("state").set({seed:(Math.random()*2**31)|0,start:Date.now()+3500,by:RT().me,k:{}}).catch(e=>lobbyMsg("Start ging nicht 😿 ("+(e.code||"Fehler")+")"))}

/* ---------- UI ---------- */
function lobbyMsg(t){$("gMsg").textContent=t}
function partnerOnline(){return Date.now()-their.t<6000}
function updLobby(){const t=gameTime(),run=state&&t>-4&&t<DUR&&!ended;
  $("gLobby").classList.toggle("on",!run&&!$("gEnd").classList.contains("on"));
  const o=RT().other?RT().other():"dein Schatz";
  lobbyMsg(partnerOnline()?o+" ist da! 🐾 Bereit?":"Warte auf "+o+"… (Spiel auf ihrem Handy öffnen)")}
function openGame(){if(!RT().me)return RT().toast&&RT().toast("Erst Namen wählen");
  if(!RT().base)return RT().toast&&RT().toast("Spiel braucht Internet + euren Code 💞");
  open=true;$("game").classList.add("on");document.body.style.overflow="hidden";resize();listen();send(true);updLobby();SFX.meow();
  cancelAnimationFrame(raf);let last=performance.now();
  const loop=now=>{if(!open)return;const dt=Math.min(.05,(now-last)/1000);last=now;step(dt);draw();raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop)}
function closeGame(){open=false;$("game").classList.remove("on");document.body.style.overflow="";cancelAnimationFrame(raf)}
function resize(){const r=cv.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=r.width*dpr;cv.height=r.height*dpr;scale=Math.min(r.width/W,r.height/H);ox=(r.width-W*scale)/2;oy=(r.height-H*scale)/2;
  cx.setTransform(dpr,0,0,dpr,0,0)}
function toWorld(e){const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left-ox)/scale,y:(e.clientY-r.top-oy)/scale}}

/* ---------- Spiel-Logik ---------- */
function step(dt){const t=gameTime();
  parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=140*dt;p.l-=dt*1.3});parts=parts.filter(p=>p.l>0);
  // eigene Katze folgt dem Finger
  const dx=mine.tx-mine.x,dy=mine.ty-mine.y,d=Math.hypot(dx,dy),sp=290*dt;
  if(d>1){const k=Math.min(1,sp/d);mine.x+=dx*k;mine.y+=dy*k}
  mine.x=Math.max(20,Math.min(W-20,mine.x));mine.y=Math.max(70,Math.min(H-20,mine.y));
  // andere Katze weich hinterher
  their.x+=(their.dx-their.x)*Math.min(1,dt*9);their.y+=(their.dy-their.y)*Math.min(1,dt*9);
  send(false);
  if(!state||!state.start)return;
  // Countdown
  if(t<0&&t>-4){const n=Math.ceil(-t);if(n!==beeped){beeped=n;SFX.beep()}}
  if(t>=0&&beeped!==0&&beeped!==-2){beeped=-2;SFX.go();SFX.meow()}
  if(t<0||ended)return;
  // Ratten hauen
  for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);
    if(Math.hypot(p.x-mine.x,p.y-mine.y)<BONK){localKills[rt.id]=1;myScore++;SFX.bonk();boom(p.x,p.y);
      const c=gameCol();if(c)c.doc("state").update({["k."+rt.id]:RT().me}).catch(()=>{});send(true)}}
  const h=hearts(t);if(h<lastHearts){SFX.hurt();shake=.35;for(let i=0;i<8;i++)parts.push({x:CX,y:CY-20,vx:(Math.random()-.5)*120,vy:-60-Math.random()*80,l:1,c:"💔"})}lastHearts=h;
  if(h<=0||t>=DUR){ended=true;const win=h>0;win?SFX.win():SFX.lose();
    $("gEndT").textContent=win?"Tico ist gerettet! 💖":"Oh nein… Tico braucht euch nochmal 😿";
    $("gEndS").textContent="Ihr habt "+(myScore+their.score)+" Ratten verjagt ("+RT().me+": "+myScore+", "+RT().other()+": "+their.score+")";
    $("gEnd").classList.add("on");$("gLobby").classList.remove("on");send(true)}
}
let shake=0;
function boom(x,y){const s=["⭐","✨","💥","🌟"];for(let i=0;i<7;i++)parts.push({x,y,vx:(Math.random()-.5)*200,vy:(Math.random()-.8)*180,l:1,c:s[i%4]});parts.push({x,y:y-18,vx:0,vy:-40,l:1.2,c:"POW!",txt:1})}

/* ---------- Zeichnen ---------- */
function draw(){const r=cv.getBoundingClientRect();cx.clearRect(0,0,r.width,r.height);cx.save();
  let sx=0,sy=0;if(shake>0){shake-=1/60;sx=(Math.random()-.5)*8;sy=(Math.random()-.5)*8}
  cx.translate(ox+sx,oy+sy);cx.scale(scale,scale);
  // Wiese
  const g=cx.createRadialGradient(CX,CY,30,CX,CY,420);g.addColorStop(0,"#c8f5c8");g.addColorStop(1,"#8fd6a0");
  cx.fillStyle=g;rr(0,0,W,H,26);cx.fill();cx.save();rr(0,0,W,H,26);cx.clip();
  cx.font="16px system-ui";cx.textAlign="center";cx.textBaseline="middle";
  [[40,120],[310,150],[60,520],[300,540],[180,140],[90,330],[280,330],[150,560]].forEach(([x,y],i)=>cx.fillText(i%2?"🌸":"🌼",x,y));
  // Kissen + Tico
  cx.fillStyle="#ffd6e4";ell(CX,CY+14,58,22);cx.fill();
  const t=gameTime(),h=state&&t>=0?hearts(t):HEARTS;
  drawTico(CX,CY,h);
  // Herzen
  cx.font="18px system-ui";let hs="";for(let i=0;i<HEARTS;i++)hs+=i<h?"❤️":"🤍";cx.fillText(hs,CX,CY-62);
  // Ratten
  if(state&&t>=0&&!ended)for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);drawRat(p.x,p.y,p.ang,t)}
  // Katzen
  const me=RT().me,o=RT().other?RT().other():"";
  if(o&&partnerOnline())drawCat(their.x,their.y,COL[o]||COL.Tatjana,o,false);
  if(me)drawCat(mine.x,mine.y,COL[me]||COL.Riebal,me,true);
  // Partikel
  parts.forEach(p=>{cx.globalAlpha=Math.max(0,Math.min(1,p.l));if(p.txt){cx.font="900 18px system-ui";cx.fillStyle="#ff3d7f";cx.fillText(p.c,p.x,p.y)}else{cx.font="18px system-ui";cx.fillText(p.c,p.x,p.y)}});cx.globalAlpha=1;
  cx.restore();
  // HUD
  cx.fillStyle="#ffffffdd";rr(10,10,W-20,44,16);cx.fill();cx.fillStyle="#5a1736";cx.font="800 15px system-ui";
  cx.textAlign="left";cx.fillText("🐭 "+(myScore+their.score),24,32);
  cx.textAlign="center";const left=state&&t>=0?Math.max(0,Math.ceil(DUR-t)):DUR;cx.fillText("⏱ "+left+" s",CX,32);
  cx.textAlign="right";cx.fillText(partnerOnline()?"💞 zu zweit":"🐾 allein",W-24,32);
  if(state&&t<0&&t>-4){cx.textAlign="center";cx.font="900 64px system-ui";cx.fillStyle="#ff5c8a";cx.fillText(Math.ceil(-t),CX,CY-120)}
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
function drawCat(x,y,c,name,mineFlag){cx.save();cx.translate(x,y);const bob=Math.sin(performance.now()/180+(mineFlag?0:2))*2;cx.translate(0,bob);
  cx.fillStyle="#0002";ell(0,26,22,6);cx.fill();
  // Körper
  cx.fillStyle=c.fur;ell(0,14,18,15);cx.fill();
  // Kopf
  ell(0,-8,24,20);cx.fill();
  cx.beginPath();cx.moveTo(-22,-14);cx.lineTo(-18,-36);cx.lineTo(-4,-24);cx.fill();
  cx.beginPath();cx.moveTo(22,-14);cx.lineTo(18,-36);cx.lineTo(4,-24);cx.fill();
  cx.fillStyle="#ffd1dc";cx.beginPath();cx.moveTo(-18,-20);cx.lineTo(-16,-30);cx.lineTo(-9,-24);cx.fill();
  cx.beginPath();cx.moveTo(18,-20);cx.lineTo(16,-30);cx.lineTo(9,-24);cx.fill();
  // Gesicht
  cx.fillStyle="#3b1029";ell(-9,-8,3.5,4.5);cx.fill();ell(9,-8,3.5,4.5);cx.fill();
  cx.fillStyle="#fff";ell(-8,-10,1.3,1.3);cx.fill();ell(10,-10,1.3,1.3);cx.fill();
  cx.strokeStyle="#3b1029";cx.lineWidth=1.8;cx.beginPath();cx.arc(-3,0,3,0,Math.PI);cx.arc(3,0,3,0,Math.PI);cx.stroke();
  cx.fillStyle="#ffb3c7";ell(-15,1,4,2.5);cx.fill();ell(15,1,4,2.5);cx.fill();
  line(-26,-4,-16,-3,"#ffffffaa",1.2);line(26,-4,16,-3,"#ffffffaa",1.2);
  // Halsband mit Glöckchen
  cx.strokeStyle=c.dark;cx.lineWidth=4;cx.beginPath();cx.arc(0,-4,19,Math.PI*.3,Math.PI*.7);cx.stroke();
  cx.fillStyle="#ffcf40";ell(0,13,4,4);cx.fill();
  // Pfoten
  cx.fillStyle="#fff";ell(-8,27,5,3.5);cx.fill();ell(8,27,5,3.5);cx.fill();
  // Name
  cx.font="800 11px system-ui";cx.textAlign="center";cx.fillStyle=c.dark;cx.fillText(name+(mineFlag?" (du)":""),0,40);
  cx.restore()}
function drawRat(x,y,ang,t){cx.save();cx.translate(x,y);cx.rotate(ang+Math.PI);// schaut zur Mitte
  const w=Math.sin(t*20)*3;
  cx.strokeStyle="#e89aa8";cx.lineWidth=2.5;cx.lineCap="round";cx.beginPath();cx.moveTo(-14,0);cx.quadraticCurveTo(-26,w*2,-32,-4+w);cx.stroke();
  cx.fillStyle="#9b93a6";ell(0,0,15,10);cx.fill();
  ell(13,0,8,7);cx.fill();
  cx.fillStyle="#f7b6c8";ell(8,-8,4,4);cx.fill();ell(8,8,4,4);cx.fill();
  cx.fillStyle="#ff7fa1";ell(21,0,2.5,2.5);cx.fill();
  cx.fillStyle="#2a1830";ell(15,-3,1.6,1.6);cx.fill();ell(15,3,1.6,1.6);cx.fill();
  cx.restore()}

/* ---------- Start ---------- */
function init(){cv=$("gCanvas");if(!cv)return;cx=cv.getContext("2d");
  const go=e=>{e.preventDefault();audio();const p=toWorld(e);mine.tx=p.x;mine.ty=p.y};
  cv.addEventListener("pointerdown",e=>{cv.setPointerCapture?.(e.pointerId);go(e)});
  cv.addEventListener("pointermove",e=>{if(e.buttons||e.pointerType==="touch")go(e)});
  $("gOpen").onclick=openGame;$("gClose").onclick=closeGame;
  $("gStart").onclick=startGame;$("gAgain").onclick=startGame;$("gBack").onclick=()=>{$("gEnd").classList.remove("on");updLobby()};
  $("gMute").onclick=()=>{muted=!muted;$("gMute").textContent=muted?"🔇":"🔊"};
  addEventListener("resize",()=>open&&resize());
  setInterval(()=>open&&updLobby(),1500)}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",init):init();
})();
