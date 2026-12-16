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
let shake=0,combo=0,lastBonk=0,banner=null,heartBump=0,wave=1,confetti=false,trailT=0;
const face={me:1,them:1},moving={me:0,them:0};
function step(dt){const t=gameTime(),now=performance.now()/1000;
  parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.g??140)*dt;p.l-=dt*(p.fade||1.3);if(p.spin)p.r=(p.r||0)+p.spin*dt});parts=parts.filter(p=>p.l>0);
  if(heartBump>0)heartBump-=dt;if(banner){banner.l-=dt;if(banner.l<=0)banner=null}
  // eigene Katze folgt dem Finger
  const dx=mine.tx-mine.x,dy=mine.ty-mine.y,d=Math.hypot(dx,dy),sp=300*dt;
  if(d>1){const k=Math.min(1,sp/d);mine.x+=dx*k;mine.y+=dy*k;if(Math.abs(dx)>2)face.me=dx>0?1:-1;moving.me=Math.min(1,moving.me+dt*6)}else moving.me=Math.max(0,moving.me-dt*6);
  mine.x=Math.max(20,Math.min(W-20,mine.x));mine.y=Math.max(76,Math.min(H-24,mine.y));
  if(moving.me>.5&&(trailT-=dt)<=0){trailT=.06;const c=COL[RT().me]||COL.Riebal;parts.push({x:mine.x+(Math.random()-.5)*14,y:mine.y+24,vx:0,vy:-12,g:0,l:.7,fade:1.6,dot:c.fur})}
  // andere Katze weich hinterher
  const tdx=their.dx-their.x;if(Math.abs(tdx)>2)face.them=tdx>0?1:-1;moving.them=Math.min(1,Math.hypot(tdx,their.dy-their.y)/20);
  their.x+=tdx*Math.min(1,dt*9);their.y+=(their.dy-their.y)*Math.min(1,dt*9);
  send(false);
  if(!state||!state.start)return;
  if(t<0&&t>-4){const n=Math.ceil(-t);if(n!==beeped){beeped=n;SFX.beep()}}
  if(t>=0&&beeped!==0&&beeped!==-2){beeped=-2;SFX.go();SFX.meow();banner={txt:"Los! 🐾",l:1.2};wave=1}
  if(t<0||ended)return;
  const w=t<30?1:t<60?2:3;if(w>wave){wave=w;banner={txt:"Welle "+w+" 🐀💨",l:1.6};SFX.beep();tone(660,990,.2,"triangle",.14,.1)}
  // Ratten hauen
  for(const rt of rats){if(rt.s>t||rt.reach<=t||isKilled(rt.id))continue;const p=ratPos(rt,t);
    if(Math.hypot(p.x-mine.x,p.y-mine.y)<BONK){localKills[rt.id]=1;myScore++;
      combo=now-lastBonk<1.6?combo+1:1;lastBonk=now;
      tone(300,90,.12,"square",.11);tone(1400+combo*180,2400+combo*220,.09,"sine",.12,.05);
      boom(p.x,p.y,combo);
      const c=gameCol();if(c)c.doc("state").update({["k."+rt.id]:RT().me}).catch(()=>{});send(true)}}
  const h=hearts(t);if(h<lastHearts){SFX.hurt();shake=.35;heartBump=.5;for(let i=0;i<8;i++)parts.push({x:CX,y:CY-20,vx:(Math.random()-.5)*120,vy:-60-Math.random()*80,l:1,c:"💔"})}lastHearts=h;
  if(h<=0||t>=DUR){ended=true;const win=h>0;win?SFX.win():SFX.lose();
    if(win)for(let i=0;i<70;i++){const cols=["#ff5c8a","#7cc4ff","#ffcf40","#b58cff","#7be0a0"];parts.push({x:Math.random()*W,y:-10-Math.random()*120,vx:(Math.random()-.5)*60,vy:40+Math.random()*80,g:60,l:3.5,fade:.8,conf:cols[i%5],spin:(Math.random()-.5)*10})}
    $("gEndT").textContent=win?"Tico ist gerettet! 💖":"Oh nein… Tico braucht euch nochmal 😿";
    $("gEndS").textContent="Ihr habt "+(myScore+their.score)+" Ratten verjagt ("+RT().me+": "+myScore+", "+RT().other()+": "+their.score+")";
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
function draw(){const rc=cv.getBoundingClientRect();cx.clearRect(0,0,rc.width,rc.height);makeBg();cx.save();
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
  // Katzen
  const me=RT().me,o=RT().other?RT().other():"";
  if(o&&partnerOnline())drawCat(their.x,their.y,COL[o]||COL.Tatjana,o,false,face.them,moving.them);
  if(me)drawCat(mine.x,mine.y,COL[me]||COL.Riebal,me,true,face.me,moving.me);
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
