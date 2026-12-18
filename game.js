/* Katzen-Rettung – 2 Spieler online (Firebase), Tico beschützen */
(function(){
const W=2400,H=2400,CX=1200,CY=1200,DUR=36000,HEARTS=6,BONK=36,PAUSE=10;let mbDead=false,BOSS_HP=45,MB_HP=25,KILL_GOAL=200,MB_KILLS=100;
// Level: mehr Ratten nötig, schnellere Ratten, stärkere Bosse, mehr Bosse mit Fähigkeiten
const LEVELS=[{goal:150,spd:1,hpM:1,eb:["gift"],nm:"Leicht"},{goal:200,spd:1.08,hpM:1.15,eb:["blitz"],nm:"Normal"},{goal:250,spd:1.15,hpM:1.3,eb:["brut"],rage:1,nm:"Schwer"},
  {goal:300,spd:1.22,hpM:1.5,eb:["blitz"],rage:1,nm:"Profi"},{goal:350,spd:1.3,hpM:1.8,eb:["brut"],rage:1,nm:"Albtraum"}];
const LVN=()=>Math.max(1,Math.min(LEVELS.length,+(state&&state.lvl)||1)),LV=()=>LEVELS[LVN()-1];
function applyLevel(){const L=LV();KILL_GOAL=L.goal;MB_KILLS=Math.round(L.goal*.35);BOSS_HP=Math.round(45*L.hpM);MB_HP=Math.round(25*L.hpM)}
const bestLvl=()=>{try{return Math.max(1,+localStorage.getItem("rt_tico_lvl")||1)}catch(e){return 1}};
let pickLvl=1;try{pickLvl=Math.min(bestLvl(),+localStorage.getItem("rt_tico_pick")||bestLvl())}catch(e){}
// Elite-Bosse mit Fähigkeiten
const EBT={gift:{n:"Giftmutter",c:"#6dff7a",hex:0x3f9a4a,hp:30,ico:"☠",sub:"Giftpfützen!",ap:14,minD:60},
  blitz:{n:"Blitzratte",c:"#ffe14a",hex:0x8a6cff,hp:24,ico:"⚡",sub:"Weicht dem Sprint aus!",ap:20,minD:50},
  brut:{n:"Brutkönigin",c:"#ffa24a",hex:0xb8572e,hp:40,ico:"🛡",sub:"Schild & heilt sich",ap:11,minD:70}};
let myEh={},ebAng=[],ebFx={},ebDmgT={},poison=[],bolts=[];
const ebList=()=>LV().eb;
const ebAt=i=>i===0?NS(5)+6:1e9;
function ebHits(i){return sumMap(state&&state.eh&&state.eh[i],myEh[i]||0)}
function ebHeal(i,t){return ebList()[i]==="brut"?Math.floor(Math.max(0,t-ebAt(i))/9)*3:0}
function ebMax(i){return Math.round(EBT[ebList()[i]].hp*LV().hpM)}
function ebHP(i,t){return Math.max(0,Math.min(ebMax(i),ebMax(i)-ebHits(i)+ebHeal(i,t)))}
function ebAlive(i,t){return t>=ebAt(i)&&ebHits(i)<ebMax(i)+ebHeal(i,t)&&isNight(t)}
function ebShield(i,t){return ebList()[i]==="brut"&&((t-ebAt(i))%9)>6}
function ebPos(i,t){if(BS["e"+i])return{x:BS["e"+i].x,y:BS["e"+i].y,d:999};const T0=ticoPos(),ty=ebList()[i],B=EBT[ty],e=t-ebAt(i);let a=(ebAng[i]||0)+e*.15,d=Math.max(B.minD,360-B.ap*e+7*ebHits(i));
  if(ty==="blitz"){a=(ebAng[i]||0)+Math.floor(e/6)*1.9+e*.08}
  return{x:Math.max(40,Math.min(W-40,T0.x+Math.cos(a)*d)),y:Math.max(40,Math.min(H-40,T0.y+Math.sin(a)*d*.9)),d}}
const BOSS_T=1e9,MB_T=1e9,MISSION_T=0,MISSION_END=1e9;// (alte Namen, nicht mehr zeitgesteuert)
const COL={Riebal:{fur:"#7cc4ff",dark:"#3d8fd6",name:"Riebal"},Tatjana:{fur:"#ff7a8f",dark:"#d63a57",name:"Tatjana"}};
const $=id=>document.getElementById(id);
const RT=()=>window.RT||{};
let cv,cx,scale=1,ox=0,oy=0,raf=0,open=false;
var dirs={me:0,them:0};let mine={x:CX-60,y:CY+120,tx:CX-60,ty:CY+120,z:0,vz:0},their={x:CX+60,y:CY+120,dx:CX+60,dy:CY+120,z:0,dz:0,t:0,score:0},sentZ=0;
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

/* ---------- Ratten: Zeitplan aus Seed (bei beiden gleich), Bewegung jagt Tico/euch ---------- */
function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
// Typen: 0 Ratte · 1 Panzer (3 Treffer) · 2 Flitzer · 3 Spucker · 4 Jäger (verfolgt euch) · 5 Bomber (explodiert)
const RTYPE=[{hp:2,sp:1,sc:1.3,n:"Zombie-Ratte",fur:0x5f7d52,eye:0x9dff6a},{hp:4,sp:.7,sc:1.55,n:"Panzerratte",fur:0x58606f,eye:0xff5050},{hp:1,sp:1.6,sc:1.05,n:"Flitzer",fur:0x9a3b3b,eye:0xffe14a},{hp:2,sp:.8,sc:1.35,n:"Spuckratte",fur:0x6b4a8a,eye:0xd66bff},
  {hp:3,sp:1,sc:1.4,n:"Jäger",fur:0x26262f,eye:0xff2020},{hp:1,sp:1.15,sc:1.2,n:"Kriecher",fur:0x4caf50,eye:0x111111},{hp:2,sp:1.1,sc:1.25,n:"Springer",fur:0x7b5bd6,eye:0x8fe8ff},{hp:3,sp:.85,sc:1.4,n:"Nager",fur:0x6b4a2f,eye:0xffa040}];
let mbAng=0,houseSeq=[0,3,6];
function makeRats(seed){const r=rng(seed),out=[];let i=0;
  for(let n=1;n<=40;n++){const t0=NS(n),cnt=Math.min(70,Math.round((5+5*(n-1))*(.8+.2*LVN())));
    for(let k=0;k<cnt;k++){const roll=r(),pool=[0,0,2];if(n>=2)pool.push(1,7);if(n>=3)pool.push(3,6,0);if(n>=4)pool.push(4,5);if(n>=6)pool.push(5,6,1);const ty=pool[Math.floor(roll*pool.length)];
      const a=r()*Math.PI*2,d=520+r()*380,x=Math.max(30,Math.min(W-30,CX+Math.cos(a)*d)),y=Math.max(30,Math.min(H-30,CY+Math.sin(a)*d));
      out.push({id:i++,s:t0+2+k*(45/cnt),ang:a,sp:(70+r()*25+n*3)*RTYPE[ty].sp,wig:r()*6,ty,hp:RTYPE[ty].hp+(n>=5?1:0),x,y,gone:false,hold:0,fuse:0})}}const r2=rng(seed+7);bossAng=r2()*Math.PI*2;mbAng=r2()*Math.PI*2;houseSeq=pickHouses(r2);ebAng=[0,1,2,3,4].map(()=>r2()*Math.PI*2);
  return out}
const SAFE_N=3;// so viele Sicherheitsplätze nacheinander
const HOUSES=[[170,200],[CX,150],[W-170,200],[W-150,CY],[W-170,H-200],[CX,H-150],[170,H-200],[150,CY]];
function pickHouses(r){const out=[];let last=null;for(let k=0;k<SAFE_N;k++){let best=0,bs=-1;for(let j=0;j<HOUSES.length;j++){if(out.includes(j))continue;const d=last===null?1:Math.hypot(HOUSES[j][0]-HOUSES[last][0],HOUSES[j][1]-HOUSES[last][1]);const sc=d*(.6+r()*.8);if(sc>bs){bs=sc;best=j}}out.push(best);last=best}return out}
const SV=()=>+(state&&state.saved)||0,safeDone=()=>true;
// Stadt: 12×12 Raster; jedes Feld ein Haus (Dächer zum Springen) oder ein freier Platz
const CELL=200,NC=12;
const CITY=(()=>{const r=rng(4242),out=[],plaza=new Set(),ar=[];const key=(i,j)=>i+","+j;
  for(const [i,j] of [[5,5],[5,6],[6,5],[6,6]])plaza.add(key(i,j));// Start in der Mitte
  // 3 Boss-Plätze (je 2×2 Felder) + 9 Kampf-Plätze (je 1 Feld)
  const bossC=[[1,1],[9,2],[5,9]];bossC.forEach(([i,j],k)=>{for(const [a,b2] of [[0,0],[1,0],[0,1],[1,1]])plaza.add(key(i+a,j+b2));ar.push({x:(i+1)*CELL,y:(j+1)*CELL,r:230,k:"b"+(k+1)})});
  const gangC=[[3,3],[8,4],[2,6],[10,7],[7,8],[3,10],[9,10],[6,2],[1,8]];gangC.forEach(([i,j],k)=>{plaza.add(key(i,j));ar.push({x:i*CELL+CELL/2,y:j*CELL+CELL/2,r:130,k:"g",n:k})});
  for(let i=0;i<NC;i++)for(let j=0;j<NC;j++){if(plaza.has(key(i,j)))continue;const x0=i*CELL,y0=j*CELL;
    if(r()<.12){// zwei kleine Häuser
      const z1=40+Math.floor(r()*5)*20,z2=40+Math.floor(r()*5)*20;out.push({x:x0+28,y:y0+28,w:66,h:144,z:z1,k:"b",c:Math.floor(r()*4)});out.push({x:x0+106,y:y0+28,w:66,h:144,z:z2,k:"b",c:Math.floor(r()*4)})}
    else{const w=118+Math.floor(r()*4)*14,h=118+Math.floor(r()*4)*14,x=Math.round(x0+(CELL-w)/2+(r()-.5)*16),y=Math.round(y0+(CELL-h)/2+(r()-.5)*16),z=40+Math.floor(r()*8)*20;
      out.push({x,y,w,h,z,k:"b",c:Math.floor(r()*4)});
      if(z>=100&&r()<.55){const side=Math.floor(r()*4),cs=40,cx1=side===0?x-cs:side===1?x+w:x+w/2-cs/2,cy1=side===2?y-cs:side===3?y+h:y+h/2-cs/2;out.push({x:Math.round(cx1),y:Math.round(cy1),w:cs,h:cs,z:34,k:"c"})}}}
  // Fische: auf Dächern (oft hoch) und ein paar auf der Straße
  const fish=[];const bl=out.filter(o=>o.k==="b");for(let k=0;k<200&&fish.length<34;k++){const o=bl[Math.floor(r()*bl.length)];if(fish.some(f=>f.o===o))continue;fish.push({o,x:o.x+o.w/2,y:o.y+o.h/2,z:o.z})}
  for(let k=0;k<8;k++){const i=Math.floor(r()*NC),j=Math.floor(r()*NC);fish.push({x:i*CELL+(r()<.5?6:CELL-6),y:j*CELL+CELL/2,z:0})}
  return{obs:out,ar,fish:fish.map(f=>({x:Math.round(f.x),y:Math.round(f.y),z:f.z}))}})();
const OBS=[],ARENAS=[],FISH=[];
// ===== Überleben & Bauen (wie Minecraft) =====
const BSZ=40,DAYLEN=180,NIGHT_AT=110,RESPAWN=150;// Blockgröße, Tageslänge, Nachtbeginn (s), Nachwachsen
const NS=n=>(n-1)*DAYLEN+NIGHT_AT;// Beginn von Nacht n
const dayOf=t=>Math.floor(Math.max(0,t)/DAYLEN)+1,isNight=t=>t>=0&&(t%DAYLEN)>=NIGHT_AT;
const BT={w:{n:"Holz",e:"🪵",cost:{wood:1},hp:8},s:{n:"Stein",e:"🪨",cost:{stone:1},hp:16},b:{n:"Ziegel",e:"🧱",cost:{stone:2},hp:30},l:{n:"Laterne",e:"🏮",cost:{wood:1,crystal:1},hp:6},t:{n:"Turm",e:"🗼",cost:{wood:6,stone:6,crystal:1},hp:30}};
BT.e={n:"Bett",e:"🛏️",cost:{wood:6,berry:2},hp:8};
const TOOLS={s1:{n:"Holzschwert",e:"🗡️",cost:{wood:5},slot:"sword",v:1,d:"+1 Schaden"},s2:{n:"Steinschwert",e:"⚔️",cost:{wood:2,stone:5},slot:"sword",v:2,d:"+2 Schaden"},s3:{n:"Kristallschwert",e:"🔱",cost:{wood:2,crystal:3},slot:"sword",v:4,d:"+4 Schaden"},
  p1:{n:"Holzspitzhacke",e:"⛏️",cost:{wood:4},slot:"pick",v:1,d:"schneller abbauen"},p2:{n:"Steinspitzhacke",e:"⚒️",cost:{wood:2,stone:4},slot:"pick",v:2,d:"viel schneller abbauen"},
  a1:{n:"Lederrüstung",e:"🦺",cost:{wood:3,berry:3},slot:"armor",v:.2,d:"−20 % Schaden"},a2:{n:"Kristallrüstung",e:"🛡️",cost:{stone:6,crystal:4},slot:"armor",v:.45,d:"−45 % Schaden"}};
let gear={sword:0,pick:0,armor:0},food=20,foodT=0,spawnPt=null,deadUntil=0;
const BORD=["w","s","b","l","t","e"],INVN={wood:"🪵",stone:"🪨",berry:"🫐",crystal:"💎"};
let inv={wood:0,stone:0,berry:0,crystal:0},selB=null,blkHit={},bIdx={},bVer=0,hvHit={},dawnDone={},lastBlStr="";
const bKey=(i,j,k)=>i+"_"+j+"_"+k;
function rebuildBlocks(){bIdx={};const bl=(state&&state.bl)||{};for(const key in bl){const v=bl[key];if(!v||!BT[v])continue;const [i,j,l]=key.split("_").map(Number);const c=i+"_"+j;(bIdx[c]||(bIdx[c]=[])).push({key,i,j,k:l,ty:v,x:i*BSZ,y:j*BSZ,w:BSZ,h:BSZ,z0:l*BSZ,z:l*BSZ+BSZ})}bVer++}
function nearBlocks(x,y,r){const out=[],i0=Math.floor((x-r)/BSZ),i1=Math.floor((x+r)/BSZ),j0=Math.floor((y-r)/BSZ),j1=Math.floor((y+r)/BSZ);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const a=bIdx[i+"_"+j];if(a)for(const b of a)out.push(b)}return out}
const blockAt=(i,j,k)=>(bIdx[i+"_"+j]||[]).find(b=>b.k===k);
// Rohstoffe: Bäume (Holz), Felsen (Stein), Beerenbüsche (Heilen), Kristalle (selten)
const RES=(()=>{const r=rng(777),out=[];const add=(ty,n,minD)=>{for(let k=0,c=0;k<n*30&&c<n;k++){const x=80+r()*(W-160),y=80+r()*(H-160);if(Math.hypot(x-CX,y-CY)<minD)continue;if(out.some(o=>Math.hypot(o.x-x,o.y-y)<60))continue;out.push({ty,x:Math.round(x),y:Math.round(y),s:.85+r()*.5,c:r()});c++}};
  add("tree",95,170);add("rock",60,170);add("berry",30,140);add("crystal",14,500);return out})();
const RESD={tree:{hits:3,give:{wood:3},n:"Holz"},rock:{hits:4,give:{stone:3},n:"Stein"},berry:{hits:1,give:{berry:2},n:"Beeren"},crystal:{hits:5,give:{crystal:1},n:"Kristall"}};
function lvlOf(z){return Math.max(0,Math.round(z/BSZ))}
function aimCell(){const d=dirs.me,ax=mine.x+Math.sin(d)*BSZ*1.05,ay=mine.y+Math.cos(d)*BSZ*1.05;return{i:Math.floor(ax/BSZ),j:Math.floor(ay/BSZ)}}
function placeTarget(){const c=aimCell(),pl=lvlOf(mine.z);let k=pl;while(k<=pl+2&&blockAt(c.i,c.j,k))k++;if(k>pl+2||k>14)return null;
  // nicht in die eigene Katze bauen
  const cx0=c.i*BSZ+BSZ/2,cy0=c.j*BSZ+BSZ/2;if(Math.abs(cx0-mine.x)<BSZ*.5+12&&Math.abs(cy0-mine.y)<BSZ*.5+12&&k*BSZ<mine.z+30&&k*BSZ+BSZ>mine.z)return null;return{i:c.i,j:c.j,k}}
function breakTarget(){const c=aimCell(),pl=lvlOf(mine.z),col=(bIdx[c.i+"_"+c.j]||[]).filter(b=>b.k<=pl+2).sort((a,b)=>b.k-a.k);return col[0]||null}
const canPay=ty=>Object.entries(BT[ty].cost).every(([k,v])=>inv[k]>=v);
function setBlock(key,v){state.bl=Object.assign({},state.bl,{[key]:v});upd({["bl."+key]:v});rebuildBlocks()}
function placeBlock(){const t=gameTime();if(!state||t<0||ended||ko)return;if(!selB){toast2("Wähle unten erst einen Block");return}
  const tg=placeTarget();if(!tg){toast2("Hier geht nichts hin");tone(160,120,.08,"square",.05);return}
  if(!canPay(selB)){toast2("Zu wenig: "+Object.entries(BT[selB].cost).map(([k,v])=>v+INVN[k]).join(" "));tone(160,120,.08,"square",.05);return}
  if(selB==="t"&&tg.k>0){toast2("Turm nur auf den Boden");return}
  for(const [k,v] of Object.entries(BT[selB].cost))inv[k]-=v;const key=bKey(tg.i,tg.j,tg.k);setBlock(key,selB);if(selB==="e"){spawnPt={i:tg.i,j:tg.j,k:tg.k+1};toast2("🛏️ Hier wachst du nach dem Tod auf")}
  if(selB==="t"){const v={x:tg.i*BSZ+BSZ/2,y:tg.j*BSZ+BSZ/2,t:+t.toFixed(2),by:PID,l:3,p:1};state.tw=Object.assign({},state.tw,{[key]:v});upd({["tw."+key]:v})}
  tone(330+tg.k*40,260,.07,"square",.08);castFx.push({c:"#ffffff",t:performance.now()/1000,r:26,x:tg.i*BSZ+BSZ/2,y:tg.j*BSZ+BSZ/2});updHot()}
function breakBlock(b,byRat){const ty=b.ty;setBlock(b.key,"");delete blkHit[b.key];if(ty==="t"){state.tw=Object.assign({},state.tw,{[b.key]:{}});upd({["tw."+b.key]:{}})}
  for(let k=0;k<10;k++)parts.push({x:b.x+BSZ/2,y:b.y+BSZ/2,vx:(Math.random()-.5)*160,vy:-60-Math.random()*90,l:.6,fade:2,dot:ty==="w"?"#a77445":ty==="l"?"#ffd27a":"#9a98a8"});
  tone(byRat?140:220,90,.12,"square",.09);if(!byRat){const c=BT[ty].cost;for(const k in c)inv[k]+=k==="crystal"?0:Math.max(1,Math.floor(c[k]/2)||1);updHot()}}
function hitBlock(b,n){blkHit[b.key]=(blkHit[b.key]||0)+n;if(Math.random()<.5)parts.push({x:b.x+BSZ/2,y:b.y+BSZ/2,vx:(Math.random()-.5)*60,vy:-40,g:0,l:.4,fade:2,dot:"#ffcf9a"});
  if(blkHit[b.key]>=BT[b.ty].hp)breakBlock(b,true)}
function mineAct(){const t=gameTime(),now=performance.now()/1000;if(!state||t<0||ended||ko)return;
  const b=breakTarget();if(b&&(!selB||true)){breakBlock(b,false);return}
  let bi=-1,bd=62;RES.forEach((r0,i)=>{if(!resUp(i,t))return;const d=Math.hypot(r0.x-mine.x,r0.y-mine.y);if(d<bd&&mine.z<40){bd=d;bi=i}});
  if(bi<0){toast2("Geh zu einem Baum, Felsen, Busch oder Kristall");return}
  const r0=RES[bi],D=RESD[r0.ty];hvHit[bi]=(hvHit[bi]||0)+1+(r0.ty!=="berry"?gear.pick:0);dirs.me=Math.atan2(r0.x-mine.x,r0.y-mine.y);shake=Math.max(shake,.08);
  for(let k=0;k<5;k++)parts.push({x:r0.x,y:r0.y-10,vx:(Math.random()-.5)*120,vy:-60-Math.random()*60,l:.5,fade:2,dot:r0.ty==="tree"?"#5fae6a":r0.ty==="rock"?"#9a98a8":r0.ty==="berry"?"#ff5d8f":"#8fe8ff"});
  tone(r0.ty==="tree"?240:r0.ty==="rock"?420:700,180,.06,"square",.08);
  if(hvHit[bi]>=D.hits){hvHit[bi]=0;state.hv=Object.assign({},state.hv,{[bi]:+t.toFixed(1)});upd({["hv."+bi]:+t.toFixed(1)});
    for(const k in D.give)inv[k]+=D.give[k];
    parts.push({x:r0.x,y:r0.y-30,vx:0,vy:-50,g:0,l:1,c:"+"+Object.entries(D.give).map(([k,v])=>v+" "+INVN[k]).join(" "),txt:1,big:1});tone(660,1320,.12,"triangle",.1);updHot()}}
let t2T=0;function toast2(x){banner={txt:x,l:1.3}}
function eat(){if(inv.berry<=0){toast2("Keine Beeren – sammle welche 🫐");return}if(food>=20){toast2("Du bist satt");return}inv.berry--;food=Math.min(20,food+5);hp=Math.min(st.maxHp,hp+8);tone(520,300,.1,"square",.08);tone(420,260,.1,"square",.08,.12);parts.push({x:mine.x,y:mine.y-30,vx:0,vy:-50,g:0,l:.8,c:"🫐 +Hunger",txt:1});updHot()}
function renderCraft(){const el=document.getElementById("gCraftL");if(!el)return;el.innerHTML=Object.entries(TOOLS).map(([id,T0])=>{const have=gear[T0.slot]>=T0.v,ok=Object.entries(T0.cost).every(([k,v])=>inv[k]>=v);
  return `<button data-cr="${id}" class="${have?"have":ok?"":"no"}"><b>${T0.e}</b><span>${T0.n}<small>${have?"✓ hast du":T0.d+" · "+Object.entries(T0.cost).map(([k,v])=>v+INVN[k]).join(" ")}</small></span></button>`}).join("")}
function craft(id){const T0=TOOLS[id];if(!T0||gear[T0.slot]>=T0.v)return;if(!Object.entries(T0.cost).every(([k,v])=>inv[k]>=v)){toast2("Zu wenig Material");return}
  for(const [k,v] of Object.entries(T0.cost))inv[k]-=v;gear[T0.slot]=T0.v;recalcStats(Math.max(0,gameTime()));tone(500,1000,.15,"triangle",.1);toast2(T0.e+" "+T0.n+" hergestellt!");renderCraft();updHot()}
function updHot(){const el=document.getElementById("gHot");if(!el)return;{const eb=document.getElementById("gEat");if(eb)eb.querySelector("small").textContent=inv.berry+"🫐"}el.querySelectorAll("[data-b]").forEach(b=>{const ty=b.dataset.b,ok=canPay(ty);b.classList.toggle("sel",selB===ty);b.classList.toggle("no",!ok);
    b.querySelector("small").textContent=Object.entries(BT[ty].cost).map(([k,v])=>v+INVN[k]).join("")})}
// Nacht/Tag: Ratten kommen nachts; bei Sonnenaufgang verbrennen sie
function stepSurvival(t,now,dt){const n=dayOf(t),ph=t%DAYLEN;
  if(isNight(t)&&!dawnDone["n"+n]){dawnDone["n"+n]=1;banner={txt:"🌙 Nacht "+n+" – die Ratten kommen!",l:2.4,boss:1};tone(110,55,.9,"sawtooth",.12);shake=.25}
  if(n>1&&ph<NIGHT_AT&&!dawnDone["d"+n]){dawnDone["d"+n]=1;let burnt=0;for(const rt of rats)if(ratActive(rt,t)){rt.gone=true;burnt++;for(let k=0;k<4;k++)parts.push({x:rt.x,y:rt.y,vx:(Math.random()-.5)*50,vy:-60-Math.random()*40,l:.9,c:k%2?"🔥":"💨"})}
    banner={txt:"☀️ Tag "+n+" – Nacht überlebt!"+(burnt?" "+burnt+" Ratten verbrennen":""),l:2.4};tone(660,1320,.4,"triangle",.14);hp=Math.min(st.maxHp,hp+40);if(!ended)openUpgrade(now)}
  if(mbAlive(t))bossChase("mb",{x:CX+700,y:CY,r:99999},70,dt);if(ebAlive(0,t))bossChase("e0",{x:CX-700,y:CY,r:99999},ebList()[0]==="blitz"?110:78,dt);if(bossAlive(t))bossChase("k",{x:CX,y:CY-800,r:99999},62,dt)}
const resUp=(i,t)=>{const h=state&&state.hv&&state.hv[i];return h===undefined||h===null||t-h>=RESPAWN};
const arAt=i=>state&&state.ar&&state.ar[i]!==undefined?+state.ar[i]:null;
let arSpawned={},arDoneFx={},BS={},fishFx={};
function arenaRats(i,t0){const A=ARENAS[i],r=rng(9000+i*31+(state?state.seed:0)),out=[],L=LV();let n=A.k==="g"?Math.round((6+A.n*.6)*(.8+.25*LVN())):A.k==="b3"?10:5;
  for(let k=0;k<n;k++){const roll=r();let ty=0;if(roll<.18)ty=2;else if(roll<.34)ty=1;else if(A.n>1&&roll<.46)ty=3;else if(A.n>3&&roll<.58)ty=4;else if(A.n>5&&roll<.66)ty=5;
    const a=r()*Math.PI*2,d=A.r+60+r()*80;out.push({id:10000+i*100+k,s:t0+.6+k*.5,ang:a,sp:(80+r()*30)*RTYPE[ty].sp,wig:r()*6,ty,hp:Math.max(1,Math.round(RTYPE[ty].hp*(L.hpM>1.2?2:1))),x:A.x+Math.cos(a)*d,y:A.y+Math.sin(a)*d,gone:false,hold:0,fuse:0,ar:i})}
  for(const rt of out)solid(rt,0,14);return out}
function arenaDone(i){const A=ARENAS[i];if(arAt(i)===null)return false;
  if(A.k==="b1")return mbDead||(state.mbAt&&mbHP()<=0);if(A.k==="b2")return ebHits(0)>=ebMax(0)+ebHeal(0,gameTime());if(A.k==="b3")return bossDead;
  return rats.filter(rt=>rt.ar===i).every(rt=>isKilled(rt.id)||rt.gone)}
const arLocked=i=>ARENAS[i].k==="b3"&&!(arenaDone(ARENAS.findIndex(a=>a.k==="b1"))&&arenaDone(ARENAS.findIndex(a=>a.k==="b2")));
// Bosse laufen auf ihrem Platz der nächsten Katze hinterher
function bossChase(key,A,sp,dt){const b=BS[key]||(BS[key]={x:A.x,y:A.y});let best=null,bd=1e9;const ppl=[{x:mine.x,y:mine.y,z:mine.z,ok:!ko}];if(partnerOnline())ppl.push({x:their.x,y:their.y,z:their.z||0,ok:!their.ko});
  for(const p of ppl){if(!p.ok||p.z>40)continue;const d=Math.hypot(p.x-b.x,p.y-b.y);if(d<bd&&Math.hypot(p.x-A.x,p.y-A.y)<A.r+260){bd=d;best=p}}
  const tx=best?best.x:A.x,ty=best?best.y:A.y,dx=tx-b.x,dy=ty-b.y,d=Math.hypot(dx,dy);if(d>(best?55:4)){b.x+=dx/d*sp*dt;b.y+=dy/d*sp*dt}
  const ox=b.x-A.x,oy=b.y-A.y,od=Math.hypot(ox,oy);if(od>A.r+60){b.x=A.x+ox/od*(A.r+60);b.y=A.y+oy/od*(A.r+60)}return b}
function stepArenas(t,now,dt){
  ARENAS.forEach((A,i)=>{const t0=arAt(i);
    if(t0===null){if(!ko&&!arLocked(i)&&Math.hypot(mine.x-A.x,mine.y-A.y)<A.r&&mine.z<60){const tt=+t.toFixed(2);state.ar=Object.assign({},state.ar,{[i]:tt});upd({["ar."+i]:tt});
        if(A.k==="b1"){state.mbAt=tt+1;upd({mbAt:tt+1})}else if(A.k==="b2"){state.eb=Object.assign({},state.eb,{0:tt+1});upd({"eb.0":tt+1})}else if(A.k==="b3"){state.bossAt=tt+2;upd({bossAt:tt+2})}
        banner={txt:A.k==="g"?"⚔️ Hinterhalt! Ratten-Bande!":A.k==="b3"?"FINALE: RATTENKÖNIG":"👹 BOSSKAMPF!",l:2,boss:1};shake=.4;tone(90,40,.6,"sawtooth",.16)}
      else if(arLocked(i)&&Math.hypot(mine.x-A.x,mine.y-A.y)<A.r&&now>(arDoneFx.lk||0)){arDoneFx.lk=now+4;banner={txt:"🔒 Erst die 2 anderen Bosse besiegen",l:1.6}}
      return}
    if(!arSpawned[i]){arSpawned[i]=1;rats.push(...arenaRats(i,t0))}
    if(A.k==="b1"&&mbAlive(t))bossChase("mb",A,72,dt);if(A.k==="b2"&&ebAlive(0,t))bossChase("e0",A,ebList()[0]==="blitz"?115:80,dt);if(A.k==="b3"&&bossAlive(t))bossChase("k",A,62,dt);
    if(!arDoneFx[i]&&t>t0+3&&arenaDone(i)){arDoneFx[i]=1;if(A.k==="g"){banner={txt:"Kampf gewonnen! ✨",l:1.6};hp=Math.min(st.maxHp,hp+30);tone(660,1320,.3,"triangle",.14);if(!ended)openUpgrade(now)}}});
  // Fische einsammeln
  FISH.forEach((f,i)=>{if(state.fi&&state.fi[i])return;if(Math.hypot(mine.x-f.x,mine.y-f.y)<34&&Math.abs((mine.z||0)-f.z)<40){state.fi=Object.assign({},state.fi,{[i]:1});upd({["fi."+i]:1});hp=Math.min(st.maxHp,hp+15);
    const n=Object.keys(state.fi).length;tone(880,1760,.15,"sine",.12);parts.push({x:f.x,y:f.y,vx:0,vy:-50,g:0,l:1,c:"🐟 "+n+"/"+FISH.length,txt:1,big:1});for(let k=0;k<10;k++)parts.push({x:f.x,y:f.y,vx:(Math.random()-.5)*160,vy:-40-Math.random()*100,l:.7,fade:2,dot:"#ffd35a"});
    if(n%6===0&&!ended)openUpgrade(now)}})}
// Boden-/Dachhöhe unter einem Punkt (für Füße auf Höhe z)
function groundAt(x,y,z){let g=0;for(const b of nearBlocks(x,y,6))if(x>b.x-6&&x<b.x+b.w+6&&y>b.y-6&&y<b.y+b.h+6&&z>=b.z-12&&b.z>g)g=b.z;for(const o of OBS)if(x>o.x-4&&x<o.x+o.w+4&&y>o.y-4&&y<o.y+o.h+4&&z>=o.z-10&&o.z>g)g=o.z;return g}
// aus Wänden herausschieben; gibt zurück ob eine Wand berührt wurde (für Wandsprung)
function solid(p,z,rad){let wall=null;const L=OBS.length?OBS.concat(nearBlocks(p.x,p.y,rad+4)):nearBlocks(p.x,p.y,rad+4);for(const o of L){if(z>=o.z-10)continue;if(o.z0&&z+30<=o.z0)continue;const nx=Math.max(o.x,Math.min(o.x+o.w,p.x)),ny=Math.max(o.y,Math.min(o.y+o.h,p.y));let dx=p.x-nx,dy=p.y-ny,d=Math.hypot(dx,dy);
    if(d>=rad)continue;if(d<.01){const l=p.x-o.x,rr=o.x+o.w-p.x,t=p.y-o.y,b=o.y+o.h-p.y,m=Math.min(l,rr,t,b);if(m===l){dx=-1;dy=0}else if(m===rr){dx=1;dy=0}else if(m===t){dx=0;dy=-1}else{dx=0;dy=1}d=0;
      p.x=m===l?o.x-rad:m===rr?o.x+o.w+rad:p.x;p.y=m===t?o.y-rad:m===b?o.y+o.h+rad:p.y}else{p.x=nx+dx/d*rad;p.y=ny+dy/d*rad;dx/=d;dy/=d}wall={nx:dx,ny:dy,o}}return wall}
const housePos=(k)=>{const h=HOUSES[houseSeq[Math.min(SAFE_N-1,k===undefined?SV():k)]]||HOUSES[0];return{x:h[0],y:h[1]}};
// Power-ups: 🗡️ Stahlkrallen · 🐟 Fisch · ⚡ Blitzpfoten · ❤️ Tico-Herz
const PK=[{e:"🗡️",n:"Stahlkrallen"},{e:"🐟",n:"Fisch +40 HP"},{e:"⚡",n:"Blitzpfoten"},{e:"❤️",n:"Tico +1 Herz"}];
function makePickups(seed){const r=rng(seed+99),out=[];let t=7,i=0;
  while(t<DUR-6){const a=r()*Math.PI*2,d=110+r()*160,v=r();out.push({id:i++,t,a,d,x:null,y:null,ty:v<.3?0:v<.58?1:v<.8?2:3});t+=7+r()*4}
  return out}
function pkPlace(pk){if(pk.x===null){const T0=mine;pk.x=Math.max(40,Math.min(W-40,T0.x+Math.cos(pk.a)*pk.d));pk.y=Math.max(40,Math.min(H-40,T0.y+Math.sin(pk.a)*pk.d));solid(pk,0,22)}return pk}
/* ---------- Tico: kann getragen werden (Position synchron) ---------- */
let ticoSent=0;
function ticoPos(){const tc=state&&state.tico;if(tc&&tc.c===PID&&carrying)return{x:mine.x,y:mine.y-6,c:PID};
  if(tc&&tc.c&&tc.c===their.pid&&partnerOnline())return{x:their.x,y:their.y-6,c:tc.c};
  if(safeDone()){const h=housePos(SAFE_N-1);return{x:h.x,y:h.y,c:""}}
  return tc&&tc.x!==undefined?{x:+tc.x,y:+tc.y,c:tc.c||""}:{x:CX,y:CY,c:""}}
const isHost=()=>!state||!state.host||state.host===PID||!partnerOnline();
const shieldOn=()=>{const sh=(state&&state.sh)||{};const n=Date.now();for(const k in sh)if(+sh[k]>n)return true;return false};
/* ---------- Bosse ---------- */
function sumMap(m,mineV){let n=0;m=m||{};for(const k in m)if(k!==PID)n+=+m[k]||0;return n+Math.max(mineV,+m[PID]||0)}
function bossHits(){return sumMap(state&&state.bh,myBossHits)}
const bossHP=()=>Math.max(0,BOSS_HP-bossHits());
const bossAt=()=>NS(7)+6;
function bossAlive(t){return t>=bossAt()&&bossHP()>0&&isNight(t)}
function bossPos(t){if(BS.k)return{x:BS.k.x,y:BS.k.y,d:999};const T0=ticoPos(),R0=340,d=Math.max(74,Math.min(R0,R0-24*(t-bossAt())+12*bossHits())),a=bossAng+(t-bossAt())*.22;
  return{x:T0.x+Math.cos(a)*d,y:T0.y+Math.sin(a)*d*.9,d,ang:a}}
let myMb=0;const mbHits=()=>sumMap(state&&state.mb,myMb),mbHP=()=>Math.max(0,MB_HP-mbHits());
const mbAt=()=>NS(3)+6;
function mbAlive(t){return t>=mbAt()&&mbHP()>0&&!(state&&state.mbx)&&isNight(t)}
function mbPos(t){if(BS.mb)return{x:BS.mb.x,y:BS.mb.y,d:999};const T0=ticoPos(),e=t-mbAt(),dash=Math.floor(e/5)*34+((e%5)>4.3?((e%5)-4.3)/.7*34:0),d=Math.max(36,330-15*e-dash+9*mbHits()),a=mbAng+Math.sin(e*.4)*.35;
  return{x:T0.x+Math.cos(a)*d,y:T0.y+Math.sin(a)*d*.9,d,ang:a,charging:(e%5)>4.3}}
function ratPos(rt){return{x:rt.x,y:rt.y,ang:Math.atan2(rt.y-ticoPos().y,rt.x-ticoPos().x)}}
const isKilled=id=>kills[id]!==undefined||localKills[id];
const ratActive=(rt,t)=>rt.s<=t&&!rt.gone&&!isKilled(rt.id)&&rt.x!==null&&isNight(t);
const UPG_T=[];// keine Zwangspausen mehr (Upgrades nach Kämpfen)
let pausedNow=false;
function gameTime(){if(!state||!state.start)return -1;let t=(Date.now()-state.start)/1000;pausedNow=false;if(t<0)return t;
  for(const u of UPG_T){if(t<=u)break;if(t<u+PAUSE){pausedNow=true;pauseLeft=u+PAUSE-t;return u}t-=PAUSE}return t}
let pauseLeft=0;
const pkTaken=id=>(state&&state.pk&&state.pk[id]!==undefined)||localPk[id];
function hearts(t){const s=state||{};let h=HEARTS-Object.keys(s.td||{}).length-(+s.bd||0);for(const pk of pickups)if(pk.ty===3&&pkTaken(pk.id))h++;h+=Math.min(SAFE_N,+s.saved||0);return Math.max(0,Math.min(HEARTS,h))}
/* ---------- Kämpfer-Werte (lokal): Leben, K.O., Buffs, Skills, Upgrades ---------- */
let hungerT=0,pickups=[],localPk={},hp=100,ko=false,koUntil=0,revive=0,invuln=0,buff={claws:0,bolt:0},dash=0,cds=[0,0,0],ratHits={},hitCd={},biteCd=0,shots=[],shotCd={},slamT=0,slam=null,mbSlamT=0,mbSlam=null;
const clawLvl=()=>Math.min(9,1+Math.floor(myScore/12));
let ult=0,carrying=false,upgIdx=0,upgOpen=null,st=null,mbHitCd=0,reachedFx={};
function baseStats(){return{maxHp:100,dmg:1+(typeof gear!=="undefined"?gear.sword:0),reach:0,spd:1,cd:1,ult:1,steal:0,thorns:false,magnet:0}}
const SKILLS={Riebal:[{e:"🌀",n:"Wirbel",cd:7,c:"#6ad7ff",ic:"swirl",r:95,d:"Fläche"},{e:"😋",n:"Vielfraß",cd:14,c:"#ffb347",ic:"fangs",r:115,d:"Fläche · heilt"},{e:"🛡️",n:"Team-Schild",cd:22,c:"#ffd35a",ic:"shield",r:60,d:"Euch beide 5 s"}],
  Tatjana:[{e:"😾",n:"Schrei",cd:12,c:"#ff6fa3",ic:"scream",r:160,d:"Große Fläche"},{e:"⚡",n:"Sprint",cd:6,c:"#b58cff",ic:"bolt",aim:1,d:"Ziehen = Richtung"},{e:"💚",n:"Heilen",cd:16,c:"#5dffa0",ic:"heal",r:46,d:"+45 Leben"}]};
const ULT={n:"Katzensturm",c:"#ff7a3d",ic:"claw",r:420,d:"Alles in der Nähe"};
const ICONS={swirl:'<path d="M12 12.5a1.2 1.2 0 1 1 1.3-1.4 2.8 2.8 0 1 1-3.6 3.4 4.6 4.6 0 1 1 7.3-4.6 6.6 6.6 0 1 1-11.4 5"/>',
  fangs:'<path d="M3.5 9.5c2.5 7 14.5 7 17 0"/><path d="M3.5 9.5c3-2 14-2 17 0"/><path d="M8 10.3l1.3 3.6 1.2-3.3M13.5 10.6l1.2 3.3 1.3-3.6"/>',
  shield:'<path d="M12 2.8l7.5 3v5.6c0 5-3.4 8.6-7.5 10-4.1-1.4-7.5-5-7.5-10V5.8z"/><circle cx="12" cy="13.5" r="2"/><circle cx="9.3" cy="9.8" r="1"/><circle cx="12" cy="8.8" r="1"/><circle cx="14.7" cy="9.8" r="1"/>',
  scream:'<path d="M3 9.5v5h3.5l5 4v-13l-5 4z"/><path d="M15 9a4 4 0 0 1 0 6M17.8 6.3a8 8 0 0 1 0 11.4M20.5 3.8a11.5 11.5 0 0 1 0 16.4"/>',
  bolt:'<path d="M13.5 2L4.5 13.5h6.5L10 22l9.5-12.5H13z"/>',
  heal:'<path d="M12 20.5s-8-4.8-8-10.6A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.3c0 5.8-8 10.6-8 10.6z"/><path d="M12 10.5v5.5M9.3 13.2h5.4"/>',
  claw:'<path d="M6 3.5c2.6 4.6 3.2 10 1.8 16.5M11.3 2.5c2.8 5.6 3.3 11.5 1.5 18.5M16.6 3.5c2.6 4.6 3.1 10 1.6 16.5"/>'};
let climbAt=-9,camDrag=null,jumps=1,onGround=true,coyote=0,wallHit=null,wallT=-9,wallKick=null,slamming=false,flipT=-9,jumpQ=0,dashQ=0,camYaw=0,camDragT=-9,rollCd=0,rollDir={x:0,y:1};
let joy={id:0,vx:0,vy:0,m:0},aim=null,castFx=[],wasReady=[1,1,1,1],ticoUnderAttack=-9,ticoHurt=-9;const BITE_T=1.6;
const mySK=()=>SKILLS[RT().me==="Tatjana"?"Tatjana":"Riebal"];
const UPG=[{e:"🗡️",n:"Schärfere Krallen",d:"+1 Schaden pro Kratzer",f:s=>s.dmg++},{e:"🐾",n:"Lange Pfoten",d:"+12 Reichweite",f:s=>s.reach+=12},
  {e:"👟",n:"Flinke Pfoten",d:"+15 % Tempo",f:s=>s.spd*=1.15},{e:"❤️",n:"Dickes Fell",d:"+30 Max-Leben & voll heilen",f:s=>{s.maxHp+=30},p:()=>{hp=st.maxHp}},
  {e:"⏱️",n:"Schnelle Skills",d:"−20 % Abklingzeit",f:s=>s.cd*=.8},{e:"🔥",n:"Wut-Lader",d:"Ultimate lädt 50 % schneller",f:s=>s.ult*=1.5},
  {e:"🩸",n:"Lebensraub",d:"+4 Leben pro Ratte",f:s=>s.steal+=4},{e:"🌵",n:"Dornenfell",d:"Wer dich beißt, fällt um",f:s=>s.thorns=true},{e:"🧲",n:"Magnet",d:"Power-ups von weiter weg",f:s=>s.magnet+=45}];
const UPG_LIFE=60,TW_COST=20,TW_MAX=2,TW_LIFE=60,TW_R=190,TW_RATE=1.9;
// Stufen: je höher, desto schneller/stärker; Stufe 5 hält für immer und verteidigt Tico allein
const TWL=[{c:20,rate:1.9,dmg:1,r:190,n:1,life:60,col:0xff7fae},{c:15,rate:1.35,dmg:1,r:210,n:1,life:75,col:0x6ad7ff},{c:25,rate:1,dmg:2,r:230,n:2,life:90,col:0xb58cff},{c:35,rate:.7,dmg:2,r:255,n:2,life:120,col:0xffb347,boss:1},{c:50,rate:.42,dmg:3,r:285,n:3,life:1e9,col:0xffd35a,boss:1}];let bones=0,activeUp=[],towerCd={},towerShots=[];
// Upgrades laufen ab: Werte jedes Mal frisch aus den aktiven Upgrades berechnen
function recalcStats(t){const keep=[];for(const a of activeUp){if(t<a.until)keep.push(a);else banner={txt:UPG[a.k].e+" "+UPG[a.k].n+" abgelaufen",l:1.4}}activeUp=keep;Object.assign(st,baseStats());for(const a of activeUp)UPG[a.k].f(st);if(hp>st.maxHp)hp=st.maxHp}
const towers=t=>Object.entries((state&&state.tw)||{}).map(([id,v])=>{const l=Math.max(1,Math.min(5,+v.l||1));return{id,x:+v.x,y:+v.y,t0:+v.t,by:String(v.by||""),l,p:!!v.p,L:TWL[l-1]}}).filter(w=>t>=w.t0&&(w.p||t<w.t0+w.L.life));
const nearMyTower=t=>{let b=null,bd=95;for(const w of towers(t))if(w.by===PID){const d=Math.hypot(w.x-mine.x,w.y-mine.y);if(d<bd){bd=d;b=w}}return b};
const myTowers=t=>towers(t).filter(w=>w.by===PID).length;
function buildTower(){const t=gameTime();if(!state||t<0||ended||ko||carrying)return;
  const nw=nearMyTower(t);if(nw){if(nw.l>=5){banner={txt:"Wachhaus ist schon auf Max!",l:1.2};return}const c=TWL[nw.l].c;if(bones<c){banner={txt:"Noch "+(c-bones)+" 🦴 fürs Upgrade",l:1.2};tone(160,120,.08,"square",.05);return}
    bones-=c;const nl=nw.l+1,tt=+t.toFixed(2);state.tw=Object.assign({},state.tw,{[nw.id]:Object.assign({},state.tw[nw.id],{l:nl,t:tt})});upd({["tw."+nw.id+".l"]:nl,["tw."+nw.id+".t"]:tt});
    banner={txt:nl>=5?"Wachhaus MAX – verteidigt Tico allein!":"Wachhaus Stufe "+nl+"!",l:1.6};tone(440,880,.15,"square",.1);setTimeout(()=>tone(660,1320,.2,"square",.1),130);castFx.push({c:"#"+TWL[nl-1].col.toString(16).padStart(6,"0"),t:performance.now()/1000,r:TWL[nl-1].r,x:nw.x,y:nw.y});
    for(let k=0;k<14;k++)parts.push({x:nw.x,y:nw.y,vx:(Math.random()-.5)*220,vy:-80-Math.random()*120,l:.9,c:["⬆️","✨","🔨"][k%3]});return}
  if(myTowers(t)>=TW_MAX){banner={txt:"Höchstens "+TW_MAX+" Wachhäuser gleichzeitig",l:1.2};return}
  if(bones<TW_COST){banner={txt:"Noch "+(TW_COST-bones)+" 🦴 – Ratten killen!",l:1.2};tone(160,120,.08,"square",.05);return}
  const T0=ticoPos();let dx=mine.x-T0.x,dy=mine.y-T0.y,L=Math.hypot(dx,dy);if(L<10){dx=1;dy=0;L=1}const tp={x:Math.max(30,Math.min(W-30,T0.x+dx/L*62)),y:Math.max(30,Math.min(H-30,T0.y+dy/L*62))};solid(tp,0,24);const x=tp.x,y=tp.y;
  bones-=TW_COST;const id=PID.slice(0,4)+Date.now().toString(36),v={x:Math.round(x),y:Math.round(y),t:+t.toFixed(2),by:PID,l:1};state.tw=Object.assign({},state.tw,{[id]:v});upd({["tw."+id]:v});
  banner={txt:"Wachhaus gebaut! 🔨",l:1.3};tone(330,660,.15,"square",.1);setTimeout(()=>tone(440,880,.15,"square",.1),120);castFx.push({c:"#ffd27a",t:performance.now()/1000,r:60,x,y});for(let k=0;k<12;k++)parts.push({x,y,vx:(Math.random()-.5)*200,vy:-60-Math.random()*120,l:.8,c:["🪵","🔨","✨"][k%3]})}
function stepTowers(t,now){for(const w of towers(t)){if(w.by!==PID&&!(isHost()&&!partnerOnline()))continue;if((towerCd[w.id]||0)>now)continue;const L=w.L;
    const tg=[];for(const rt of rats){if(rt.x===null||rt.gone||!ratActive(rt,t))continue;const d=Math.hypot(rt.x-w.x,rt.y-w.y);if(d<L.r)tg.push([d,rt])}tg.sort((a,b)=>a[0]-b[0]);
    let shot=0;const col="#"+L.col.toString(16).padStart(6,"0");
    for(const [,rt] of tg.slice(0,L.n)){shot++;towerAim[w.id]=Math.atan2(rt.x-w.x,rt.y-w.y);towerShots.push({x0:w.x,y0:w.y,x1:rt.x,y1:rt.y,t:now,c:col,big:w.l>=4});ratHits[rt.id]=(ratHits[rt.id]||0)+L.dmg;if(ratHits[rt.id]>=rt.hp)killRat(rt,{x:rt.x,y:rt.y},now)}
    // ab Stufe 4 schießt es auch auf Bosse (nicht auf den König)
    if(L.boss&&shot<L.n){if(mbAlive(t)){const b=mbPos(t);if(Math.hypot(b.x-w.x,b.y-w.y)<L.r){shot++;myMb+=1;upd({["mb."+PID]:myMb});towerShots.push({x0:w.x,y0:w.y,x1:b.x,y1:b.y,t:now,c:col,big:1})}}
      ebList().forEach((ty,i)=>{if(shot>=L.n||!ebAlive(i,t)||ebShield(i,t))return;const b=ebPos(i,t);if(Math.hypot(b.x-w.x,b.y-w.y)<L.r){shot++;myEh[i]=(myEh[i]||0)+1;upd({["eh."+i+"."+PID]:myEh[i]});towerShots.push({x0:w.x,y0:w.y,x1:b.x,y1:b.y,t:now,c:col,big:1})}})}
    if(!shot){towerCd[w.id]=now+.3;continue}towerCd[w.id]=now+L.rate;tone(700+w.l*90,300,.07,"triangle",.05)}}
let towerAim={};
function resetFighter(){st=baseStats();camYaw=Math.PI;dirs.me=0;mine.z=0;mine.vz=0;onGround=true;jumps=1;slamming=false;bones=0;activeUp=[];towerCd={};towerShots=[];hp=100;ko=false;koUntil=0;revive=0;invuln=0;buff={claws:0,bolt:0};dash=0;cds=[0,0,0];ratHits={};hitCd={};biteCd=0;shots=[];shotCd={};slamT=0;slam=null;mbSlamT=0;mbSlam=null;localPk={};
  ult=0;carrying=false;upgIdx=0;upgOpen=null;myMb=0;mbHitCd=0;reachedFx={};const u=$("gUp");if(u)u.classList.remove("on")}
resetFighter();
function hurtMe(n,x,y){const now=performance.now()/1000;if(ko||invuln>now||dash>now||ended||shieldOn())return;n=Math.max(1,Math.round(n*(1-gear.armor)));hp=Math.max(0,hp-n);shake=Math.max(shake,.18);tone(220,110,.12,"sawtooth",.1);
  parts.push({x:mine.x,y:mine.y-30,vx:(Math.random()-.5)*30,vy:-60,g:0,l:.9,c:"-"+n,txt:1,hurt:1});
  if(hp<=0)die(now)}
function die(now){ko=true;koUntil=now+4;revive=0;mine.tx=mine.x;mine.ty=mine.y;banner={txt:"Du bist gestorben!",l:3,boss:1};SFX.hurt();send(true)}
function upd(o){const c=gameCol();if(c)c.doc("g_state").update(o).catch(()=>{})}
function dropTico(){if(!carrying)return;carrying=false;const p0={x:mine.x,y:mine.y};solid(p0,0,26);const p={x:Math.round(p0.x),y:Math.round(p0.y)};upd({tico:{x:p.x,y:p.y,c:""}});state.tico={x:p.x,y:p.y,c:""};$("gCarry").textContent="🫳 Tico tragen"}
function toggleCarry(){const t=gameTime();if(!state||t<0||ended)return;if(carrying){dropTico();return}if(mine.z>20){banner={txt:"Spring erst runter zu Tico",l:1.2};return}
  if(ko||safeDone())return;const T0=ticoPos();if(T0.c&&T0.c!==PID)return;if(Math.hypot(T0.x-mine.x,T0.y-mine.y)>55){banner={txt:"Geh näher zu Tico",l:1};return}
  carrying=true;state.tico={x:mine.x,y:mine.y,c:PID};upd({tico:{x:Math.round(mine.x),y:Math.round(mine.y),c:PID}});tone(660,990,.15,"triangle",.12);$("gCarry").textContent="⬇️ Absetzen"}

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
        const O=x=>x&&typeof x==="object"?x:{};state={seed:+v.seed||0,start:+v.start||0,by:String(v.by||""),host:String(v.host||""),lvl:+v.lvl||1,bl:O(v.bl),hv:O(v.hv),ar:O(v.ar),fi:O(v.fi),eb:O(v.eb),eh:O(v.eh),mbAt:+v.mbAt||0,bossAt:+v.bossAt||0,tw:O(v.tw),bh:O(v.bh),pk:O(v.pk),td:O(v.td),bd:+v.bd||0,sh:O(v.sh),mb:O(v.mb),mbx:+v.mbx||0,saved:+v.saved||0,sm:+v.sm||0,
          tico:carrying&&state&&state.tico&&state.tico.c===PID?state.tico:(v.tico&&typeof v.tico==="object"?{x:+v.tico.x||CX,y:+v.tico.y||CY,c:String(v.tico.c||"")}:{x:CX,y:CY,c:""})};kills=v.k&&typeof v.k==="object"?v.k:{};
        applyLevel();rebuildBlocks();if(fresh){inv={wood:0,stone:0,berry:0,crystal:0};gear={sword:0,pick:0,armor:0};food=20;foodT=0;spawnPt=null;selB=null;blkHit={};hvHit={};dawnDone={};myEh={};poison=[];bolts=[];arSpawned={};arDoneFx={};BS={};rats=state.seed?makeRats(state.seed):[];pickups=state.seed?makePickups(state.seed):[];resetFighter();mbDead=false;wave=1;localKills={};myScore=0;myBossHits=0;bossDamage=0;bossDmgT=0;bossDead=false;bossWarned=0;ended=gameTime()>=DUR;lastHearts=HEARTS;beeped=gameTime()>1?-2:-1;parts=[];$("gEnd").classList.remove("on")}}
      else if(id.startsWith("g_p_")&&id!=="g_p_"+PID&&ch.type!=="removed"){
        const fresh=ch.doc.metadata.hasPendingWrites?false:(now-(+v.t||0)<60000||!their.pid);
        if(fresh&&(!their.pid||their.pid===id.slice(4)||now-their.seen>8000)){their.pid=id.slice(4);their.name=String(v.name||"Schatz");their.dx=+v.x||240;their.dy=+v.y||470;their.dz=+v.z||0;their.score=+v.score||0;their.hp=v.hp===undefined?100:+v.hp;their.ko=!!v.ko;
          if(ch.type!=="added"||now-(+v.t||0)<15000)their.seen=now}}
    });updLobby()},e=>{lobbyMsg("Keine Verbindung zum Spiel 😿 ("+(e.code||"Fehler")+")")})}
function send(force){const c=gameCol(),me=RT().me;if(!c||!me)return;const now=Date.now();
  const moved=Math.abs(mine.x-sentX)+Math.abs(mine.y-sentY)+Math.abs((mine.z||0)-(sentZ||0))>3;
  if(!force&&(now-lastSend<(moved?160:2000)))return;lastSend=now;sentX=mine.x;sentY=mine.y;sentZ=mine.z||0;
  c.doc("g_p_"+PID).set({name:me,x:Math.round(mine.x),y:Math.round(mine.y),z:Math.round(mine.z||0),t:now,score:myScore,hp:Math.round(hp),ko:ko}).catch(e=>lobbyMsg("Senden ging nicht 😿 ("+(e.code||"Fehler")+")"))}
function startGame(){const c=gameCol();if(!c){lobbyMsg("Erst einen Raum erstellen oder beitreten");return}audio();
  c.doc("g_state").set({seed:(Math.random()*2**31)|0,start:Date.now()+3500,by:RT().me,host:PID,lvl:pickLvl,bl:{},hv:{},ar:{},fi:{},eb:{},eh:{},k:{},tw:{},bh:{},pk:{},td:{},bd:0,sh:{},mb:{},mbx:0,saved:0,sm:0,tico:{x:CX,y:CY,c:""}}).catch(e=>lobbyMsg("Start ging nicht 😿 ("+(e.code||"Fehler")+")"))}

/* ---------- UI ---------- */
function lobbyMsg(t){$("gMsg").textContent=t}
function partnerOnline(){return !!their.pid&&Date.now()-their.seen<7000}
const partnerName=()=>their.name||"dein Schatz";
function updLobby(){const t=gameTime(),run=state&&t>-4&&t<DUR&&!ended;
  $("gLobby").classList.toggle("on",!run&&!$("gEnd").classList.contains("on"));
  $("gNoRoom").hidden=!!room;$("gInRoom").hidden=!room;
  if(room){$("gRoomCode").textContent=room;lobbyMsg(partnerOnline()?partnerName()+" ist im Raum! 🐾 Bereit?":"Warte auf deinen Schatz… Code weitergeben 💌")}
  else lobbyMsg("")}
function renderLvls(){const el=$("gLvls");if(!el)return;const b=bestLvl();pickLvl=Math.min(pickLvl,b);
  el.innerHTML=LEVELS.map((L,i)=>'<button data-lv="'+(i+1)+'"'+(i+1>b?' disabled':'')+(i+1===pickLvl?' class="on"':'')+'>'+(i+1>b?'🔒':'Lv'+(i+1))+'<small>'+L.nm+'</small></button>').join('')}
function openGame(){renderLvls();if(!RT().me)return RT().toast&&RT().toast("Erst Namen wählen");
  if(!window.firebase||!firebase.apps||!firebase.apps.length)return RT().toast&&RT().toast("Spiel braucht Internet + euren Code 💞");
  open=true;$("game").classList.add("on");document.body.style.overflow="hidden";resize();
  if(!room){const r=localStorage.getItem("rt_room");if(r&&r.length===3)joinRoom(r);else localStorage.removeItem("rt_room")}else{listen();send(true)}updLobby();SFX.meow();
  cancelAnimationFrame(raf);let last=performance.now();
  const loop=now=>{if(!open)return;applyRot();const dt=Math.min(.05,(now-last)/1000);last=now;step(dt);draw();raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop)}
function tryLand(){const d=document.documentElement;try{if(!document.fullscreenElement&&d.requestFullscreen&&matchMedia('(pointer:coarse)').matches)d.requestFullscreen({navigationUI:'hide'}).then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})).catch(()=>{})}catch(e){}}
function closeGame(){setTimeout(applyRot,0);try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}open=false;$("game").classList.remove("on");document.body.style.overflow="";cancelAnimationFrame(raf)}
function resize(){if(G3)return resize3d();const r={width:cv.clientWidth,height:cv.clientHeight},dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=r.width*dpr;cv.height=r.height*dpr;scale=Math.min(r.width/W,r.height/H);ox=(r.width-W*scale)/2;oy=(r.height-H*scale)/2;
  cx.setTransform(dpr,0,0,dpr,0,0)}
function toWorld(e){if(G3)return toWorld3d(e);const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left-ox)/scale,y:(e.clientY-r.top-oy)/scale}}

/* ---------- Spiel-Logik ---------- */
let shake=0,combo=0,lastBonk=0,banner=null,heartBump=0,wave=1,confetti=false,trailT=0;
const face={me:1,them:1},moving={me:0,them:0};
function step(dt){const t=gameTime(),now=performance.now()/1000;updSkills(now,t);
  parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.g??140)*dt;p.l-=dt*(p.fade||1.3);if(p.spin)p.r=(p.r||0)+p.spin*dt});parts=parts.filter(p=>p.l>0);
  if(heartBump>0)heartBump-=dt;if(banner){banner.l-=dt;if(banner.l<=0)banner=null}
  // Pause für die Upgrade-Wahl (für beide gleich lang)
  if(state&&pausedNow&&!ended){if(upgIdx<UPG_T.length&&t>=UPG_T[upgIdx]){upgIdx++;openUpgrade(now)}if(upgOpen){upgOpen.until=now+pauseLeft;$("gUpT").textContent="⏸ Pause – weiter in "+Math.ceil(pauseLeft)+" s"}mine.tx=mine.x;mine.ty=mine.y;return}
  if(upgOpen&&now>upgOpen.until)pickUpgrade(Math.floor(Math.random()*3));
  if(state&&t>=0&&!ended){recalcStats(t);stepSurvival(t,now,dt);stepTowers(t,now)}
  // ---- Steuerung: Joystick relativ zur Kamera, Springen, Doppelsprung, Wandsprung, Rolle, Stampfer ----
  const cy0=Math.cos(camYaw),sy0=Math.sin(camYaw);let jx=0,jy=0;
  if(!ko&&joy.id&&joy.m>0){jx=joy.vx*joy.m;jy=joy.vy*joy.m}else if(!ko&&joy.km){jx=joy.kx;jy=joy.ky}
  const wdx=jx*cy0+jy*sy0,wdy=-jx*sy0+jy*cy0;// Bildschirm -> Welt
  if(jx||jy){mine.tx=mine.x+wdx*80;mine.ty=mine.y+wdy*80}else{mine.tx=mine.x;mine.ty=mine.y}
  if(ko){mine.tx=mine.x;mine.ty=mine.y}
  // Rolle / Stampfer
  if(dashQ){dashQ=0;if(!ko&&now>rollCd){if(!onGround&&mine.z>18&&!carrying){slamming=true;mine.vz=-950;tone(500,80,.25,"sawtooth",.1)}
      else{dash=now+.32;rollCd=now+.85;const L=Math.hypot(wdx,wdy);rollDir=L>.1?{x:wdx/L,y:wdy/L}:{x:Math.sin(dirs.me),y:Math.cos(dirs.me)};flipT=now;tone(300,900,.12,"triangle",.08);
        for(let k=0;k<8;k++)parts.push({x:mine.x,y:mine.y,vx:(Math.random()-.5)*80,vy:(Math.random()-.5)*80,g:0,l:.4,fade:2,dot:"#ffffff"})}}}
  // Sprung
  if(jumpQ){jumpQ=0;if(!ko){const JV=st.jump||400;
    if(onGround||now-coyote<.12){mine.vz=JV;onGround=false;jumps=carrying?0:1;coyote=0;tone(500,820,.1,"sine",.08);for(let k=0;k<6;k++)parts.push({x:mine.x+(Math.random()-.5)*20,y:mine.y+14,vx:(Math.random()-.5)*60,vy:-20,g:0,l:.5,fade:2,dot:"#d9e2ff"})}
    else if(wallHit&&now-wallT<.18&&!carrying){mine.vz=JV;wallKick={x:wallHit.nx*320,y:wallHit.ny*320,t:now};jumps=1;flipT=now;tone(700,1200,.12,"triangle",.09);banner&&0;parts.push({x:mine.x,y:mine.y-20,vx:0,vy:-40,g:0,l:.7,c:"Wandsprung!",txt:1})}
    else if(jumps>0){mine.vz=JV*.9;jumps--;flipT=now;tone(800,1400,.12,"triangle",.09);for(let k=0;k<10;k++){const a=k/10*6.28;parts.push({x:mine.x,y:mine.y,vx:Math.cos(a)*90,vy:Math.sin(a)*90,g:0,l:.4,fade:2,dot:"#bfe8ff"})}}}}
  let sp=300*dt*(joy.id&&joy.m>0?.45+.55*joy.m:1)*st.spd*(buff.bolt>now?1.45:1)*(carrying?.7:1);
  let mvx=mine.tx-mine.x,mvy=mine.ty-mine.y;const d=Math.hypot(mvx,mvy);
  if(dash>now){mvx=rollDir.x;mvy=rollDir.y;sp=300*dt*2.3*st.spd}else if(d>1){mvx/=d;mvy/=d;sp=Math.min(sp,d)}else{mvx=mvy=0}
  if(slamming){mvx=mvy=0}
  if(mvx||mvy){mine.x+=mvx*sp;mine.y+=mvy*sp;dirs.me=Math.atan2(mvx,mvy);if(Math.abs(mvx)>.1)face.me=mvx>0?1:-1;moving.me=Math.min(1,moving.me+dt*6)}else moving.me=Math.max(0,moving.me-dt*6);
  if(wallKick&&now-wallKick.t<.3){const k=1-(now-wallKick.t)/.3;mine.x+=wallKick.x*dt*k;mine.y+=wallKick.y*dt*k}
  mine.x=Math.max(20,Math.min(W-20,mine.x));mine.y=Math.max(20,Math.min(H-20,mine.y));
  let climbing=false;{const wh=solid(mine,mine.z,15);if(wh){wallHit=wh;wallT=now}
    // Katze klettert: in die Wand drücken = hoch
    const inL=Math.hypot(wdx,wdy);if(wh&&inL>.3&&!carrying&&!ko&&!slamming&&(wdx*wh.nx+wdy*wh.ny)/inL<-.45){climbing=true;onGround=false;mine.vz=Math.max(mine.vz,250*(st.spd||1));jumps=1;dirs.me=Math.atan2(-wh.nx,-wh.ny);climbAt=now;
      if(Math.random()<.25)parts.push({x:mine.x-wh.nx*10,y:mine.y-wh.ny*10,vx:(Math.random()-.5)*30,vy:10,g:0,l:.4,fade:2,dot:"#c9b8ff"})}
    else if(now-climbAt<.08&&mine.vz>0){mine.vz=Math.max(mine.vz,330)}}
  // Schwerkraft & Landung
  {const g0=groundAt(mine.x,mine.y,mine.z);
    if(!onGround||mine.z>g0+1){if(onGround){onGround=false;coyote=now;jumps=carrying?0:1}if(!climbing)mine.vz-=1250*dt;mine.z+=mine.vz*dt;
      const g1=groundAt(mine.x,mine.y,mine.z-mine.vz*dt);if(mine.z<=g1){const fall=-mine.vz;mine.z=g1;mine.vz=0;onGround=true;jumps=1;
        if(slamming||fall>700){const R0=slamming?115:60;slamming=false;shake=Math.max(shake,slamming?.5:.3);castFx.push({c:"#ffd27a",t:now,r:R0,x:mine.x,y:mine.y});tone(90,40,.35,"sawtooth",.18);
          for(let k=0;k<14;k++){const a=k/14*6.28;parts.push({x:mine.x,y:mine.y,vx:Math.cos(a)*200,vy:Math.sin(a)*140,g:0,l:.5,fade:2,dot:"#e8dcc0"})}
          if(g1<5){let n=0;for(const rt of rats)if(rt.x!==null&&!rt.gone&&ratActive(rt,t)&&Math.hypot(rt.x-mine.x,rt.y-mine.y)<R0){killRat(rt,{x:rt.x,y:rt.y},now);n++}if(n>1)parts.push({x:mine.x,y:mine.y-40,vx:0,vy:-50,g:0,l:1,c:n+"× Stampfer!",txt:1,big:1})}}
        else if(fall>250)for(let k=0;k<5;k++)parts.push({x:mine.x+(Math.random()-.5)*24,y:mine.y+12,vx:(Math.random()-.5)*70,vy:-15,g:0,l:.45,fade:2,dot:"#d9e2ff"})}}
    else{mine.z=g0;mine.vz=0}}
  if(moving.me>.5&&(trailT-=dt)<=0){trailT=.06;const c=COL[RT().me==="Tatjana"?"Tatjana":"Riebal"];parts.push({x:mine.x+(Math.random()-.5)*14,y:mine.y+24,vx:0,vy:-12,g:0,l:.7,fade:1.6,dot:c.fur})}
  their.z+=((their.dz||0)-(their.z||0))*Math.min(1,dt*10);
  const tdx=their.dx-their.x;if(Math.abs(tdx)>2)face.them=tdx>0?1:-1;moving.them=Math.min(1,Math.hypot(tdx,their.dy-their.y)/20);
  their.x+=tdx*Math.min(1,dt*9);their.y+=(their.dy-their.y)*Math.min(1,dt*9);
  send(false);
  if(!state||!state.start)return;
  if(t<0&&t>-4){const n=Math.ceil(-t);if(n!==beeped){beeped=n;SFX.beep()}}
  if(t>=0&&beeped!==0&&beeped!==-2){beeped=-2;SFX.go();SFX.meow();banner={txt:"Los! 🐾",l:1.2};wave=1}
  if(t<0||ended)return;
  // Tragen: Position senden
  if(carrying&&Date.now()-ticoSent>160){ticoSent=Date.now();upd({tico:{x:Math.round(mine.x),y:Math.round(mine.y),c:PID}})}
  const T0=ticoPos();
  // Ansagen / Phasen
  // Ziele: 200 Ratten, Tico in Sicherheit, Boss besiegen
  const kills=myScore+(partnerOnline()?their.score:0);
  const w=t<mbAt()?1:!mbDead&&mbAlive(t)?2:t<bossAt()?3:4;if(w>wave){wave=w;banner={txt:["","","MINI-BOSS!","WEITER SO!","FINALE: RATTENKÖNIG"][w],l:2,boss:w===2||w===4};SFX.beep();tone(660,990,.2,"triangle",.14,.1);if(w===2||w===4){shake=.5;tone(90,40,.8,"sawtooth",.2)}}
  // ---- Ratten bewegen ----
  const ppl=[{x:mine.x,y:mine.y,me:1,ok:!ko}];if(partnerOnline())ppl.push({x:their.x,y:their.y,me:0,ok:!their.ko});
  const lvl=1+Math.floor(myScore/12),reach=BONK+st.reach+(buff.claws>now?16:0)+(lvl-1)*3,dmg=st.dmg+(buff.claws>now?2:0);
  for(const rt of rats){if(rt.s>t||rt.gone||isKilled(rt.id))continue;
    if(rt.x===null){const e=Math.max(0,t-rt.s),R=420,trav=Math.min(e*rt.sp,R-80);const SC=safeDone()?mine:T0;rt.x=Math.max(10,Math.min(W-10,SC.x+Math.cos(rt.ang)*(R-trav)));rt.y=Math.max(10,Math.min(H-10,SC.y+Math.sin(rt.ang)*(R-trav)))}
    // festgebissen: hängt an Tico und nagt
    if(rt.bite!==undefined){const a=rt.ang+t*.4;rt.x=T0.x+Math.cos(a)*30;rt.y=T0.y+Math.sin(a)*24;rt.dir=Math.atan2(T0.x-rt.x,T0.y-rt.y);ticoUnderAttack=now;
      if((rt.bfx||0)<now){rt.bfx=now+.35;parts.push({x:T0.x+(Math.random()-.5)*40,y:T0.y-20-Math.random()*20,vx:(Math.random()-.5)*60,vy:-70,g:0,l:.7,c:Math.random()<.5?"💢":"🦷"});tone(180+Math.random()*80,120,.05,"square",.04)}
      if(shieldOn()){rt.gone=true;localKills[rt.id]=1;parts.push({x:T0.x,y:T0.y-30,vx:0,vy:-40,g:0,l:1,c:"🛡️ Geblockt!",txt:1});continue}
      if(t-rt.bite>=BITE_T){rt.gone=true;ticoHurt=now;shake=Math.max(shake,.3);for(let i=0;i<6;i++)parts.push({x:T0.x,y:T0.y-20,vx:(Math.random()-.5)*120,vy:-60-Math.random()*80,l:1,c:"💔"});SFX.hurt();
        {state.td=Object.assign({},state.td,{[rt.id]:1});if(isHost())upd({["td."+rt.id]:1})};continue}}
    let tx=T0.x,ty=T0.y;
    const anyUp=ppl.some(p=>p.ok);
    if(rt.bite===undefined&&((rt.ty===4||rt.ty===5)&&anyUp||safeDone())){let best=null,bd2=1e9;for(const p of ppl){if(!p.ok)continue;const q=Math.hypot(p.x-rt.x,p.y-rt.y);if(q<bd2){bd2=q;best=p}}if(best){tx=best.x;ty=best.y}}
    {let lx=0,ly=0;for(const b of nearBlocks(rt.x,rt.y,110))if(b.ty==="l"){const d=Math.hypot(rt.x-b.x-20,rt.y-b.y-20)||1;if(d<110){lx+=(rt.x-b.x-20)/d;ly+=(rt.y-b.y-20)/d}}if(lx||ly){tx=rt.x+lx*200;ty=rt.y+ly*200}}
    const vx=tx-rt.x,vy=ty-rt.y,dd=Math.hypot(vx,vy)||1;let spd=rt.sp*LV().spd;
    if(rt.ty===3){if(dd<150&&rt.hold<7){rt.hold+=dt;spd=0}}
    if(rt.ty===5&&rt.fuse>0){spd=0;rt.fuse-=dt;if(rt.fuse<=0){rt.gone=true;localKills[rt.id]=1;shake=.3;tone(90,30,.4,"sawtooth",.16);
      for(let i=0;i<14;i++)parts.push({x:rt.x,y:rt.y,vx:(Math.random()-.5)*300,vy:(Math.random()-.8)*260,l:.8,c:["💥","🔥","💨"][i%3]});
      if(Math.hypot(mine.x-rt.x,mine.y-rt.y)<58)hurtMe(25,rt.x,rt.y);for(const b of nearBlocks(rt.x,rt.y,70))if(Math.hypot(b.x+20-rt.x,b.y+20-rt.y)<75&&b.k<2)hitBlock(b,99);
      if(!safeDone()&&!shieldOn()&&Math.hypot(T0.x-rt.x,T0.y-rt.y)<60){ticoHurt=now;{state.td=Object.assign({},state.td,{[rt.id]:1});if(isHost())upd({["td."+rt.id]:1})}}continue}}
    if(rt.bite===undefined){if(rt.x!==null&&(rt.sc=(rt.sc||0)+1)%2===0){const wl=solid(rt,rt.ty===6?44:0,12);if(wl&&wl.o&&wl.o.key){rt.gn=(rt.gn||0)+dt*2*(rt.ty===7?3:rt.ty===1?1.5:1);rt.hopT=now;if(rt.gn>1){rt.gn=0;hitBlock(wl.o,1)}}}const side=Math.sin((t-rt.s)*rt.wig)*.35;rt.x+=(vx/dd+(-vy/dd)*side)*spd*dt;rt.y+=(vy/dd+(vx/dd)*side)*spd*dt;rt.dir=Math.atan2(vx,vy);
    // Tico erreicht? -> festbeißen (Bomber zünden direkt an Tico)
    if(!safeDone()&&Math.hypot(T0.x-rt.x,T0.y-rt.y)<36){
      if(rt.ty===5){if(rt.fuse<=0&&!anyUp){rt.fuse=.9;rt.atTico=1}}
      else if(rt.ty<4||!anyUp){rt.bite=t;rt.ang=Math.atan2(rt.y-T0.y,rt.x-T0.x);if(!reachedFx[rt.id]){reachedFx[rt.id]=1;tone(240,160,.15,"sawtooth",.08);if(now-(window.__atkB||0)>6){window.__atkB=now;banner={txt:"Tico wird angegriffen!",l:1.4,boss:1}}}}}}
    const dm=Math.hypot(rt.x-mine.x,rt.y-mine.y);
    // Kratzen (beim Tragen nicht)
    if(!ko&&!carrying&&mine.z<34&&dm<reach&&(hitCd[rt.id]||0)<=now){hitCd[rt.id]=now+.28;ratHits[rt.id]=(ratHits[rt.id]||0)+dmg;
      parts.push({x:rt.x,y:rt.y,l:.35,fade:2.8,g:0,vx:0,vy:0,slash:Math.random()*6});
      if(ratHits[rt.id]>=rt.hp)killRat(rt,{x:rt.x,y:rt.y},now);else{tone(520,260,.08,"square",.1);parts.push({x:rt.x,y:rt.y-24,vx:0,vy:-40,g:0,l:.7,c:"🛡️ "+(rt.hp-ratHits[rt.id]),txt:1})}}
    if(isKilled(rt.id))continue;
    // Beißen: Panzer, Spucker, Jäger
    if(!ko&&mine.z<22&&(rt.ty===1||rt.ty===3||rt.ty===4)&&dm<30&&biteCd<=now){biteCd=now+.75;if(st.thorns){killRat(rt,{x:rt.x,y:rt.y},now)}else hurtMe(rt.ty===4?12:10,rt.x,rt.y)}
    // Bomber zündet in der Nähe von euch
    if(rt.ty===5&&rt.fuse<=0){for(const p of ppl)if(p.ok&&Math.hypot(p.x-rt.x,p.y-rt.y)<42){rt.fuse=.9;tone(1200,1200,.08,"square",.08);break}}
    // Spucker schießen
    if(rt.ty===3&&spd===0&&!ko&&dm<270&&(shotCd[rt.id]||0)<=now){shotCd[rt.id]=now+2.2;const a=Math.atan2(mine.y-rt.y,mine.x-rt.x);shots.push({x:rt.x,y:rt.y,vx:Math.cos(a)*170,vy:Math.sin(a)*170,l:2.6});tone(300,600,.1,"sine",.06)}}
  shots.forEach(sh=>{sh.x+=sh.vx*dt;sh.y+=sh.vy*dt;sh.l-=dt;if(Math.hypot(sh.x-mine.x,sh.y-mine.y)<20){sh.l=0;hurtMe(14,sh.x,sh.y);for(let i=0;i<5;i++)parts.push({x:sh.x,y:sh.y,vx:(Math.random()-.5)*120,vy:-Math.random()*90,l:.6,dot:"#7dff6a"})}});shots=shots.filter(x=>x.l>0);
  // ---- Mini-Boss: Panzerkoloss (jeder kann ihn hauen) ----
  if(mbAlive(t)){const b=mbPos(t);
    if(!ko&&!carrying&&Math.hypot(mine.x-b.x,mine.y-b.y)<62&&now>mbHitCd){mbHitCd=now+.35;myMb+=st.dmg;bossFlash=.12;tone(200,60,.12,"square",.12);parts.push({x:b.x,y:b.y-40,vx:(Math.random()-.5)*40,vy:-70,g:0,l:.9,c:"-"+st.dmg,txt:1,big:1});upd({["mb."+PID]:myMb})}
    if(!mbSlam&&now>mbSlamT)mbSlam={t0:now};if(mbSlam&&now-mbSlam.t0>1){if(Math.hypot(mine.x-b.x,mine.y-b.y)<95)hurtMe(15,b.x,b.y);shake=Math.max(shake,.25);tone(80,40,.3,"sawtooth",.15);mbSlam=null;mbSlamT=now+4.2}
    if(b.d<=40&&isHost()&&!state.mbx){upd({mbx:1,bd:(+state.bd||0)+2});state.mbx=1;banner={txt:"Koloss hat Tico erwischt!",l:2,boss:1}}}
  // ---- Elite-Bosse (je nach Level) ----
  ebList().forEach((ty,i)=>{const B=EBT[ty],th=Math.round(KILL_GOAL*(i+1)/(ebList().length+1)*.92);
    if(!ebAlive(i,t)){if(t>=ebAt(i)&&!ebFx[i+"d"]){ebFx[i+"d"]=1;const b=ebPos(i,t);banner={txt:B.n+" besiegt! 💪",l:1.8};for(let k=0;k<22;k++)parts.push({x:b.x,y:b.y,vx:(Math.random()-.5)*340,vy:(Math.random()-.8)*300,l:1.1,c:["💥","⭐",B.ico][k%3]});tone(120,40,.5,"sawtooth",.16);bones+=8}return}
    const b=ebPos(i,t),e=t-ebAt(i),dMe=Math.hypot(mine.x-b.x,mine.y-b.y);
    if(!ebFx[i]){ebFx[i]=1;banner={txt:B.n+": "+B.sub,l:2.2,boss:1};shake=.4;tone(90,40,.7,"sawtooth",.18)}
    // hauen
    if(!ko&&!carrying&&dMe<64&&now>(ebFx[i+"h"]||0)){ebFx[i+"h"]=now+.35;
      if(ebShield(i,t)){parts.push({x:b.x,y:b.y-50,vx:0,vy:-40,g:0,l:.8,c:"🛡️ Schild!",txt:1});tone(1200,900,.06,"triangle",.06)}
      else{myEh[i]=(myEh[i]||0)+st.dmg;bossFlash=.12;tone(200,60,.12,"square",.12);parts.push({x:b.x,y:b.y-40,vx:(Math.random()-.5)*40,vy:-70,g:0,l:.9,c:"-"+st.dmg,txt:1,big:1});upd({["eh."+i+"."+PID]:myEh[i]})}}
    // Fähigkeiten
    if(ty==="gift"&&dMe<520&&now>(ebFx[i+"a"]||0)){ebFx[i+"a"]=now+4.5;for(let k=0;k<3;k++){const a=Math.random()*7,r0=k?30+Math.random()*70:0;poison.push({x:mine.x+Math.cos(a)*r0+(mine.tx-mine.x)*.5,y:mine.y+Math.sin(a)*r0+(mine.ty-mine.y)*.5,t0:now,r:44})}tone(300,120,.3,"sine",.08)}
    if(ty==="blitz"&&dMe<420&&now>(ebFx[i+"a"]||0)){ebFx[i+"a"]=now+5;const a=Math.atan2(mine.y-b.y,mine.x-b.x);bolts.push({x:b.x,y:b.y,a,t0:now,L:380,hit:0});tone(1500,1500,.5,"square",.04)}
    if(ty==="brut"&&ebShield(i,t)&&!ebFx[i+"s"+Math.floor(e/9)]){ebFx[i+"s"+Math.floor(e/9)]=1;parts.push({x:b.x,y:b.y-60,vx:0,vy:-30,g:0,l:1.2,c:"🛡️ +3 ❤️",txt:1});tone(400,800,.3,"sine",.1)}
    // an Tico: knabbert alle 3 s ein Herz weg
    if(b.d<=EBT[ty].minD+4&&!safeDone()){ebDmgT[i]=(ebDmgT[i]||0)+dt;ticoUnderAttack=now;if(ebDmgT[i]>=3){ebDmgT[i]=0;ticoHurt=now;if(isHost())upd({bd:(+state.bd||0)+1})}}});
  // Giftpfützen: 0,9 s Warnung, dann 4 s giftig
  poison=poison.filter(p=>now-p.t0<4.9);for(const p of poison)if(now-p.t0>.9&&Math.hypot(mine.x-p.x,mine.y-p.y)<p.r&&now>(ebFx.pz||0)){ebFx.pz=now+.4;hurtMe(5,p.x,p.y)}
  // Blitz-Sprint: 0,9 s Warnlinie, dann Treffer auf der Linie
  bolts=bolts.filter(z=>now-z.t0<1.3);for(const z of bolts)if(!z.hit&&now-z.t0>.9){z.hit=1;shake=Math.max(shake,.25);tone(100,1600,.2,"sawtooth",.12);
    const ux=Math.cos(z.a),uy=Math.sin(z.a),px=mine.x-z.x,py=mine.y-z.y,along=px*ux+py*uy,perp=Math.abs(-px*uy+py*ux);if(along>-20&&along<z.L&&perp<30)hurtMe(22,mine.x,mine.y)}
  else mbSlam=null;
  if(t>=mbAt()&&mbHP()<=0&&!mbDead){mbDead=true;banner={txt:"Koloss besiegt! 💪",l:1.8};const b=mbPos(t);for(let i=0;i<24;i++)parts.push({x:b.x,y:b.y,vx:(Math.random()-.5)*340,vy:(Math.random()-.8)*300,l:1.3,c:["💥","⭐","✨","🛡️"][i%4]})}
  // ---- Rattenkönig: nur zu zweit ----
  if(bossAlive(t)){const b=bossPos(t),meNear=Math.hypot(mine.x-b.x,mine.y-b.y)<62,themNear=partnerOnline()&&Math.hypot(their.x-b.x,their.y-b.y)<84;
    if(meNear&&themNear&&!carrying&&now-lastBossHit>.38){lastBossHit=now;myBossHits+=st.dmg;bossFlash=.15;shake=.15;tone(200,60,.15,"square",.14);tone(900,1800,.1,"sine",.12,.04);
      parts.push({x:b.x+(Math.random()-.5)*30,y:b.y-40,vx:(Math.random()-.5)*40,vy:-70,g:0,l:.9,c:"-"+st.dmg,txt:1,big:1});upd({["bh."+PID]:myBossHits})}
    else if(meNear&&!themNear&&now-shieldHint>.9){shieldHint=now;tone(1200,600,.12,"triangle",.1);const a=Math.atan2(mine.y-b.y,mine.x-b.x);mine.tx=mine.x=b.x+Math.cos(a)*78;mine.ty=mine.y=b.y+Math.sin(a)*78;
      parts.push({x:b.x,y:b.y-60,vx:0,vy:-30,g:0,l:1.4,c:"🛡️ Nur zu zweit!",txt:1})}
    const rage=LV().rage&&bossHP()<BOSS_HP/2;if(rage&&!ebFx.rage){ebFx.rage=1;banner={txt:"Der König ist WÜTEND!",l:1.8,boss:1};shake=.5}
    if(!slam&&now>slamT)slam={t0:now,r:rage?165:120};if(slam&&now-slam.t0>1.1){if(Math.hypot(mine.x-b.x,mine.y-b.y)<slam.r)hurtMe(rage?24:18,b.x,b.y);shake=Math.max(shake,.3);tone(70,40,.4,"sawtooth",.18);slam=null;slamT=now+(rage?2:3.4)}
    if(b.d<=76){bossDmgT+=dt;if(bossDmgT>=2.5){bossDmgT=0;if(isHost())upd({bd:(+state.bd||0)+1})}}else bossDmgT=Math.max(0,bossDmgT-dt)}else slam=null;
  if(t>=bossAt()&&bossHP()<=0&&!bossDead){bossDead=true;const b=bossPos(t);tone(80,40,.6,"sawtooth",.18);for(let i=0;i<30;i++)parts.push({x:b.x,y:b.y,vx:(Math.random()-.5)*360,vy:(Math.random()-.8)*320,l:1.4,c:["👑","💥","⭐","✨","🐀"][i%5]})}
  if(bossFlash>0)bossFlash-=dt;
  // ---- Rettungsmission: Tico ins Haus tragen ----
  if(!safeDone()){const hpz=housePos();
    if(carrying&&Math.hypot(mine.x-hpz.x,mine.y-hpz.y)<60){carrying=false;const n=SV()+1;state.saved=n;state.tico={x:hpz.x,y:hpz.y,c:""};const shU=Date.now()+6000;state.sh=Object.assign({},state.sh,{[PID]:shU});
      upd({saved:n,tico:{x:hpz.x,y:hpz.y,c:""},["sh."+PID]:shU});banner={txt:n<SAFE_N?"Platz "+n+"/"+SAFE_N+" geschafft!":"Tico ist sicher!",l:2.4};setTimeout(()=>{if(!ended&&n<SAFE_N)banner={txt:"Weiter zum nächsten Haus",l:1.8}},2300);SFX.win();
      for(let i=0;i<30;i++)parts.push({x:hpz.x,y:hpz.y,vx:(Math.random()-.5)*300,vy:(Math.random()-.9)*260,l:1.4,c:["💖","🏠","✨","⭐"][i%4]});$("gCarry").textContent="🫳 Tico tragen"}
  }
  // Power-ups einsammeln (Magnet-Upgrade vergrößert den Radius)
  if(!ko)for(const pk of pickups){if(t<pk.t||t>pk.t+12||pkTaken(pk.id))continue;pkPlace(pk);if(Math.hypot(pk.x-mine.x,pk.y-mine.y)<30+st.magnet){localPk[pk.id]=1;
    if(pk.ty===0)buff.claws=now+12;else if(pk.ty===1)hp=Math.min(st.maxHp,hp+40);else if(pk.ty===2)buff.bolt=now+9;
    banner={txt:PK[pk.ty].n,l:1.3};tone(880,1760,.18,"triangle",.14);tone(1320,2200,.15,"sine",.1,.08);
    for(let i=0;i<12;i++){const a2=i/12*Math.PI*2;parts.push({x:pk.x,y:pk.y,vx:Math.cos(a2)*120,vy:Math.sin(a2)*120,g:0,l:.6,fade:1.8,dot:"#ffe07a"})}
    upd({["pk."+pk.id]:RT().me});send(true)}}
  // K.O. & Wiederbeleben
  if(ko){if(now>koUntil){ko=false;hp=st.maxHp;food=Math.max(food,14);const sp=spawnPt&&blockAt(spawnPt.i,spawnPt.j,spawnPt.k)&&blockAt(spawnPt.i,spawnPt.j,spawnPt.k).ty==="e"?spawnPt:null;
      mine.x=mine.tx=sp?sp.i*BSZ+BSZ/2:CX;mine.y=mine.ty=sp?sp.j*BSZ+BSZ/2+BSZ:CY+60;mine.z=sp?sp.k*BSZ:0;mine.vz=0;invuln=now+3;banner={txt:sp?"Im Bett aufgewacht 🛏️":"Am Startplatz wiederbelebt",l:1.6};tone(660,1320,.3,"triangle",.14);send(true)}}
  // Hunger wie in Minecraft
  if(!ko&&t>=0){foodT+=dt*(dash>now||!onGround?1.6:moving.me>.5?1.2:1);if(foodT>=24){foodT=0;food=Math.max(0,food-1)}
    hungerT=(hungerT||0)+dt;if(hungerT>=3){hungerT=0;if(food>=16&&hp<st.maxHp)hp=Math.min(st.maxHp,hp+5);else if(food<=0){hp=Math.max(0,hp-5);parts.push({x:mine.x,y:mine.y-30,vx:0,vy:-50,g:0,l:.8,c:"Hunger!",txt:1,hurt:1});if(hp<=0)die(now)}}}
  const h=hearts(t);if(h<lastHearts){SFX.hurt();shake=.35;heartBump=.5}lastHearts=h;
  const won=bossDead;
  if(bossDead&&!safeDone()&&!ended&&now>(window.__nagT||0)){window.__nagT=now+6;banner={txt:"Bringt Tico noch ins Haus!",l:2}}
  if(won){ended=true;const win=won;if(win){try{if(LVN()>=bestLvl()&&LVN()<LEVELS.length)localStorage.setItem("rt_tico_lvl",String(LVN()+1))}catch(e){}pickLvl=Math.min(bestLvl(),LVN()+1);renderLvls()}win?SFX.win():SFX.lose();if(carrying)dropTico();
    if(win)for(let i=0;i<70;i++){const cols=["#ff5c8a","#7cc4ff","#ffcf40","#b58cff","#7be0a0"];parts.push({x:Math.random()*W,y:-10-Math.random()*120,vx:(Math.random()-.5)*60,vy:40+Math.random()*80,g:60,l:3.5,fade:.8,conf:cols[i%5],spin:(Math.random()-.5)*10})}
    $("gEndT").textContent=win?"SIEG in Level "+LVN()+"! 👑💖"+(LVN()<LEVELS.length?" Level "+(LVN()+1)+" frei!":""):h<=0?"Oh nein… Tico braucht euch nochmal 😿":"Zeit um 😿";
    $("gEndS").textContent="Ihr habt "+(myScore+their.score)+" Ratten verjagt ("+RT().me+": "+myScore+", "+partnerName()+": "+their.score+")"+(safeDone()?" · Tico gerettet 🏠":" · Tico "+SV()+"/"+SAFE_N+" Plätze");
    $("gEnd").classList.add("on");$("gLobby").classList.remove("on");$("gUp").classList.remove("on");send(true)}
}
function killRat(rt,p,now){if(isKilled(rt.id))return;localKills[rt.id]=1;rt.gone=true;myScore++;bones++;ult=Math.min(100,ult+6*st.ult);if(st.steal)hp=Math.min(st.maxHp,hp+st.steal);
  const lvBefore=1+Math.floor((myScore-1)/12),lvNow=1+Math.floor(myScore/12);
  combo=now-lastBonk<1.6?combo+1:1;lastBonk=now;tone(260,80,.1,"triangle",.12);if(!muted&&window.TicoSound)TicoSound.squeak(.1+Math.min(.08,combo*.02));boom(p.x,p.y,combo);
  if(lvNow>lvBefore){banner={txt:"Krallen Level "+lvNow+"!",l:1.6};tone(523,1046,.3,"triangle",.16)}
  upd({["k."+rt.id]:RT().me});send(true)}
function killArea(x,y,r,hits,now,t){let n=0;for(const rt of rats){if(!ratActive(rt,t))continue;if(Math.hypot(rt.x-x,rt.y-y)<r){ratHits[rt.id]=(ratHits[rt.id]||0)+hits;if(ratHits[rt.id]>=rt.hp){killRat(rt,{x:rt.x,y:rt.y},now);n++}}}return n}
function skFx(i,col,r0,x,y){const now=performance.now()/1000;castFx.push({c:col,t:now,r:r0||0,x,y});const b=document.querySelector('#gSkills [data-sk="'+i+'"]');if(b){b.classList.remove("cast");void b.offsetWidth;b.classList.add("cast")}if(navigator.vibrate)try{navigator.vibrate(i===3?[30,40,60]:25)}catch(e){}}
function useSkill(i,dir){const now=performance.now()/1000,t=gameTime();if(!state||t<0||ended||ko)return;
  if(i===3){if(ult<100)return;ult=0;skFx(3,ULT.c,260,mine.x,mine.y);banner={txt:"KATZENSTURM!",l:1.8};shake=.6;tone(100,1600,.6,"sawtooth",.16);
    for(const rt of rats)if(ratActive(rt,t)&&Math.hypot(rt.x-mine.x,rt.y-mine.y)<420)killRat(rt,{x:rt.x,y:rt.y},now);
    if(mbAlive(t)&&Math.hypot(mbPos(t).x-mine.x,mbPos(t).y-mine.y)<450){myMb+=6;upd({["mb."+PID]:myMb})}if(bossAlive(t)){myBossHits+=4;upd({["bh."+PID]:myBossHits})}
    ebList().forEach((ty,i)=>{if(ebAlive(i,t)&&!ebShield(i,t)&&Math.hypot(ebPos(i,t).x-mine.x,ebPos(i,t).y-mine.y)<450){myEh[i]=(myEh[i]||0)+5;upd({["eh."+i+"."+PID]:myEh[i]})}});
    for(let k=0;k<40;k++)parts.push({x:Math.random()*W,y:80+Math.random()*(H-100),vx:0,vy:-60,g:0,l:1,c:["⚡","🔥","✨","🐾"][k%4]});return}
  if(carrying||cds[i]>now)return;const me=RT().me==="Tatjana"?"Tatjana":"Riebal",sk=SKILLS[me][i];cds[i]=now+sk.cd*st.cd;{const T0=ticoPos();skFx(i,sk.c,sk.tico?70:sk.aim?0:sk.r,sk.tico?T0.x:mine.x,sk.tico?T0.y:mine.y)}
  if(me==="Riebal"){
    if(i===0){parts.push({x:mine.x,y:mine.y,l:.5,fade:2,g:0,vx:0,vy:0,ring:95});tone(180,900,.25,"sawtooth",.12);shake=.15;killArea(mine.x,mine.y,95,2,now,t)}
    else if(i===1){const n=killArea(mine.x,mine.y,115,99,now,t);hp=Math.min(st.maxHp,hp+4*n);tone(300,120,.3,"triangle",.14);for(let k=0;k<10;k++)parts.push({x:mine.x+(Math.random()-.5)*60,y:mine.y,vx:0,vy:-60,g:0,l:.9,c:["😋","🍗","💥"][k%3]});banner={txt:n?"Mampf! "+n+" Ratten":"Mampf…",l:1}}
    else{upd({["sh."+PID]:Date.now()+6500});state.sh=Object.assign({},state.sh,{[PID]:Date.now()+6500});tone(523,1046,.3,"sine",.14);banner={txt:"Team-Schild aktiv!",l:1.2}}}
  else{
    if(i===0){parts.push({x:mine.x,y:mine.y,l:.6,fade:1.6,g:0,vx:0,vy:0,ring:160});tone(900,200,.4,"sawtooth",.16);shake=.3;killArea(mine.x,mine.y,160,2,now,t);
      if(mbAlive(t)&&Math.hypot(mbPos(t).x-mine.x,mbPos(t).y-mine.y)<180){myMb+=3;upd({["mb."+PID]:myMb})}for(let k=0;k<8;k++)parts.push({x:mine.x,y:mine.y-20,vx:(Math.random()-.5)*200,vy:-80,g:0,l:.8,c:"😾"})}
    else if(i===1){dash=now+2.2;tone(400,1600,.2,"sine",.12);if(dir){const L=Math.hypot(dir.x,dir.y)||1;mine.tx=Math.max(30,Math.min(W-30,mine.x+dir.x/L*300));mine.ty=Math.max(30,Math.min(H-30,mine.y+dir.y/L*300))}
      for(let k=0;k<8;k++)parts.push({x:mine.x,y:mine.y,vx:(Math.random()-.5)*60,vy:(Math.random()-.5)*60,g:0,l:.5,fade:2,dot:"#b58cff"})}
    else{hp=Math.min(st.maxHp,hp+45);tone(523,784,.25,"triangle",.14);for(let k=0;k<10;k++)parts.push({x:mine.x+(Math.random()-.5)*30,y:mine.y,vx:0,vy:-50-Math.random()*40,g:0,l:1,c:"💚"})}}}
function openUpgrade(now){const pool=UPG.map((u,i)=>i).filter(i=>!/Skills|Ultimate/.test(UPG[i].n+UPG[i].d)).sort(()=>Math.random()-.5).slice(0,3);upgOpen={until:now+9,pool};$("gUpT").textContent="Hält "+UPG_LIFE+" s";
  $("gUpList").innerHTML=pool.map((k,j)=>`<button data-up="${j}"><i>${UPG[k].e}</i><b>${UPG[k].n}</b><small>${UPG[k].d}</small></button>`).join("");$("gUp").classList.add("on");tone(523,1046,.25,"triangle",.14)}
function pickUpgrade(j){if(!upgOpen)return;const k=upgOpen.pool[j],t=Math.max(0,gameTime());activeUp.push({k,until:t+UPG_LIFE});recalcStats(t);if(UPG[k].p)UPG[k].p();upgOpen=null;$("gUp").classList.remove("on");banner={txt:UPG[k].e+" "+UPG[k].n,l:1.4};tone(784,1568,.2,"triangle",.14)}

function boom(x,y,c){const s=["⭐","✨","💥","🌟"];for(let i=0;i<8;i++)parts.push({x,y,vx:(Math.random()-.5)*220,vy:(Math.random()-.8)*200,l:1,c:s[i%4]});
  parts.push({x,y:y-18,vx:0,vy:-50,g:0,l:1.1,c:c>1?"x"+c+" COMBO!":"POW!",txt:1,big:c>1});
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2;parts.push({x,y,vx:Math.cos(a)*130,vy:Math.sin(a)*130,g:0,l:.45,fade:2.2,dot:"#fff"})}}

let skillsFor="";
function buildSkills(){const sk=mySK(),me=RT().me;skillsFor=me;
  document.querySelectorAll("#gSkills [data-sk]").forEach(b=>{const i=+b.dataset.sk,d=i===3?ULT:sk[i];b.style.setProperty("--c",d.c);b.setAttribute("aria-label",d.n);
    b.innerHTML='<svg class="rg" viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="46" pathLength="100"/><circle class="prg" cx="50" cy="50" r="46" pathLength="100"/></svg><svg class="ic" viewBox="0 0 24 24">'+ICONS[d.ic]+'</svg><b></b>'})}
function updSkills(now,t){const el=$("gSkills");if(!el)return;const run=state&&t>=0&&!ended;el.classList.toggle("on",!!run);{const hb=$("gHot");if(hb.classList.contains("on")!==!!run){hb.classList.toggle("on",!!run);updHot()}if(run&&(now-(hb._t||0))>.5){hb._t=now;updHot()}}
  {const db=$("gDash"),air=!onGround&&mine.z>18&&!carrying;if(db.dataset.m!==(air?"a":"g")){db.dataset.m=air?"a":"g";db.innerHTML=air?'<svg viewBox="0 0 24 24"><path d="M12 3v13M6 11l6 6 6-6M4 21h16"/></svg>':'<svg viewBox="0 0 24 24"><path d="M5 6l6 6-6 6M12 6l6 6-6 6"/></svg>'}
   db.classList.toggle("cd",now<rollCd);$("gJump").classList.toggle("dj",!onGround&&jumps>0)}
  const G=$("game"),inGame=!!(state&&state.start&&t>-5&&!ended);G.classList.toggle("run",inGame);G.classList.toggle("portrait",innerHeight>innerWidth);$("gJoy").classList.toggle("on",!!run);if(!run){if(aim)endAim(false);return}
  const sk=mySK(),me=RT().me;if(skillsFor!==me)buildSkills();
  el.querySelectorAll("[data-sk]").forEach(b=>{const i=+b.dataset.sk,prg=b.querySelector(".prg"),lab=b.querySelector("b");let frac,ready,txt;
    if(i===3){frac=ult/100;ready=ult>=100&&!ko;txt=ready?"":Math.floor(ult)+"%"}
    else{const left=Math.max(0,cds[i]-now);frac=1-left/(sk[i].cd*st.cd);ready=left<=0&&!ko&&!carrying;txt=left>0?(left<3?left.toFixed(1):Math.ceil(left)):""}
    prg.style.strokeDashoffset=String(100-100*Math.max(0,Math.min(1,frac)));lab.textContent=txt;
    b.classList.toggle("ready",ready);b.classList.toggle("cd",i<3&&frac<1);b.classList.toggle("lock",i<3&&(carrying||ko));
    if(ready&&!wasReady[i]){b.classList.remove("flash");void b.offsetWidth;b.classList.add("flash");tone(i===3?660:880,i===3?1320:1320,.12,"sine",.06)}wasReady[i]=ready?1:0});
  const T0=ticoPos(),cb=$("gCarry"),near=Math.hypot(T0.x-mine.x,T0.y-mine.y)<55&&!safeDone()&&(!T0.c||T0.c===PID);cb.classList.toggle("on",carrying||(near&&!ko));
  const nw=!carrying&&!ko?nearMyTower(t):null,bb=$("gBuild"),bNear=nw||Math.hypot(T0.x-mine.x,T0.y-mine.y)<130&&!carrying&&!ko&&!T0.c;bb.classList.toggle("on",!!bNear);
  if(nw){const mx=nw.l>=5,c=mx?0:TWL[nw.l].c;bb.classList.toggle("no",mx||bones<c);bb.innerHTML='<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg><span>Wachhaus Lv'+nw.l+(mx?" MAX":" → "+(nw.l+1))+'<small>'+(mx?"verteidigt allein":bones+" / "+c+" 🦴")+'</small></span>'}
  else if(bNear){const ok=bones>=TW_COST&&myTowers(t)<TW_MAX;bb.classList.toggle("no",!ok);bb.innerHTML='<svg viewBox="0 0 24 24"><path d="M4 21V10l8-6 8 6v11z"/><path d="M9 21v-6h6v6"/><path d="M12 4V1.5"/></svg><span>Wachhaus<small>'+(myTowers(t)>=TW_MAX?"max. "+TW_MAX:bones+" / "+TW_COST+" 🦴")+'</small></span>'}}
// Halten = Vorschau am Boden, Loslassen = auslösen, auf ✕ ziehen = abbrechen
function startAim(b,e){const i=+b.dataset.sk,now=performance.now()/1000;
  const ok=i===3?ult>=100:cds[i]<=now&&!carrying;if(ko)return;
  if(!ok){b.classList.remove("cast");void b.offsetWidth;b.classList.add("cast");tone(160,120,.08,"square",.05);return}
  try{b.setPointerCapture(e.pointerId)}catch(_){}
  const r=b.getBoundingClientRect(),c0=toLocal(r.left+r.width/2,r.top+r.height/2);aim={i,b,x0:c0.x,y0:c0.y,dx:0,dy:0,cancel:false,t:now};b.classList.add("hold");
  const d=i===3?ULT:mySK()[i],nm=$("gSkName");nm.innerHTML=d.n+"<i>"+d.d+"</i>";nm.style.borderColor=d.c;nm.classList.add("on");$("gSkCx").classList.add("on");tone(520,620,.06,"sine",.05)}
function moveAim(e){if(!aim)return;const q=toLocal(e.clientX,e.clientY);aim.dx=q.x-aim.x0;aim.dy=q.y-aim.y0;
  const c=$("gSkCx").getBoundingClientRect();aim.cancel=Math.hypot(e.clientX-(c.left+c.width/2),e.clientY-(c.top+c.height/2))<44;$("gSkCx").classList.toggle("hot",aim.cancel)}
function endAim(fire){if(!aim)return;const a=aim;aim=null;a.b.classList.remove("hold");$("gSkName").classList.remove("on");$("gSkCx").classList.remove("on","hot");
  if(fire&&!a.cancel){const dir=Math.hypot(a.dx,a.dy)>18?scr2w(a.dx,a.dy):scr2w(0,-1);useSkill(a.i,dir)}}
function scr2w(x,y){const c=Math.cos(camYaw),s0=Math.sin(camYaw);return{x:x*c+y*s0,y:-x*s0+y*c}}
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
function draw(){if(G3)return draw3d();const rc={width:cv.clientWidth,height:cv.clientHeight};cx.clearRect(0,0,rc.width,rc.height);makeBg();cx.save();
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
  if(run)for(const rt of rats){if(!ratActive(rt,t))continue;const p=ratPos(rt,t);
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
/* ===== Neues Design: „Mondnacht-Garten“ – Nacht, Laternen, Glühwürmchen, Magie-Schild ===== */
function glowTex(T,inner,outer,size=128){const c=document.createElement("canvas");c.width=c.height=size;const x=c.getContext("2d"),g=x.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);
  g.addColorStop(0,inner);g.addColorStop(.25,inner);g.addColorStop(1,outer);x.fillStyle=g;x.fillRect(0,0,size,size);const t=new T.CanvasTexture(c);return t}
function setup3d(){const T=window.THREE;if(!T)return;const inObs=(x,y,m)=>OBS.some(o=>x>o.x-m&&x<o.x+o.w+m&&y>o.y-m&&y<o.y+o.h+m);
  try{if(T.ColorManagement)T.ColorManagement.legacyMode=false;
  const host=$("game"),c3=document.createElement("canvas");c3.id="g3d";host.insertBefore(c3,cv);
  const ren=new T.WebGLRenderer({canvas:c3,antialias:true,alpha:false,powerPreference:"high-performance"});ren.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=1.15;ren.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,1,500);
  const r=rng(11),dummy=new T.Object3D();
  const S=(c,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:.75,metalness:0},o));
  const sh=m=>{m.castShadow=true;m.receiveShadow=true;return m};
  const sph=(rr,mat,sx=1,sy=1,sz=1,seg=28)=>{const m=new T.Mesh(new T.SphereGeometry(rr,seg,Math.round(seg*.7)),mat);m.scale.set(sx,sy,sz);return m};
  // Himmel: tiefes Nachtblau → Violett am Horizont
  {const c=document.createElement("canvas");c.width=4;c.height=512;const x=c.getContext("2d"),gr=x.createLinearGradient(0,0,0,512);
   gr.addColorStop(0,"#050817");gr.addColorStop(.45,"#121a44");gr.addColorStop(.75,"#2b2260");gr.addColorStop(1,"#4a2f6e");x.fillStyle=gr;x.fillRect(0,0,4,512);
   const bg=new T.CanvasTexture(c);bg.encoding=T.sRGBEncoding;scene.background=bg}
  scene.fog=new T.Fog(0x1b1745,55,190);
  // Licht: Mond (kühl) + Himmel + warme Laternen
  const hemi=new T.HemisphereLight(0x8fa8ff,0x1a1230,.55);scene.add(hemi);
  const moonL=new T.DirectionalLight(0xc9d6ff,1.25);moonL.position.set(-22,42,-14);moonL.castShadow=true;moonL.shadow.mapSize.set(1024,1024);
  Object.assign(moonL.shadow.camera,{left:-26,right:26,top:36,bottom:-36,near:5,far:110});moonL.shadow.bias=-.0006;scene.add(moonL.target);moonL.shadow.radius=5;scene.add(moonL);
  // Sterne
  {const n=700,pos=new Float32Array(n*3);for(let i=0;i<n;i++){const a=r()*Math.PI*2,e=.08+r()*1.2,R=300;pos[i*3]=Math.cos(a)*Math.cos(e)*R;pos[i*3+1]=Math.sin(e)*R*.9+10;pos[i*3+2]=Math.sin(a)*Math.cos(e)*R}
   const gg=new T.BufferGeometry();gg.setAttribute("position",new T.BufferAttribute(pos,3));
   const st=new T.Points(gg,new T.PointsMaterial({color:0xffffff,size:1.4,sizeAttenuation:true,transparent:true,opacity:.85,fog:false,map:glowTex(T,"#ffffff","rgba(255,255,255,0)",32),depthWrite:false}));scene.add(st)}
  // Mond mit Halo
  const moon=new T.Sprite(new T.SpriteMaterial({map:glowTex(T,"#fff8e6","rgba(255,240,210,0)",256),fog:false,depthWrite:false}));moon.scale.set(60,60,1);moon.position.set(-70,95,-230);scene.add(moon);
  const moonCore=new T.Mesh(new T.CircleGeometry(7,40),new T.MeshBasicMaterial({color:0xfff6dc,fog:false}));moonCore.position.set(-70,95,-229);scene.add(moonCore);
  // Spielfeld-Insel mit Grastextur
  const hw=W/2/U,hh=H/2/U,rad=3,shape=new T.Shape();
  shape.moveTo(-hw+rad,-hh);shape.lineTo(hw-rad,-hh);shape.quadraticCurveTo(hw,-hh,hw,-hh+rad);shape.lineTo(hw,hh-rad);shape.quadraticCurveTo(hw,hh,hw-rad,hh);
  shape.lineTo(-hw+rad,hh);shape.quadraticCurveTo(-hw,hh,-hw,hh-rad);shape.lineTo(-hw,-hh+rad);shape.quadraticCurveTo(-hw,-hh,-hw+rad,-hh);
  const grassTex=(()=>{const c=document.createElement("canvas");c.width=c.height=512;const x=c.getContext("2d");x.fillStyle="#2f6b4a";x.fillRect(0,0,512,512);
    for(let i=0;i<9000;i++){const v=r();x.fillStyle=v<.33?"#3b7d55":v<.66?"#285c40":"#4a8f62";x.fillRect(r()*512,r()*512,2,3+r()*5)}
    for(let i=0;i<40;i++){x.fillStyle="rgba(20,50,35,.25)";x.beginPath();x.arc(r()*512,r()*512,20+r()*50,0,7);x.fill()}
    const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(.09,.09);t.anisotropy=4;return t})();
  const isl=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:4,bevelEnabled:true,bevelSize:.8,bevelThickness:.8,bevelSegments:4}),[S(0xffffff,{map:grassTex,roughness:.95}),S(0x4a3a35,{roughness:1})]);
  isl.rotation.x=Math.PI/2;isl.position.set(0,-.01,((H/2)-CY)/U);isl.receiveShadow=true;scene.add(isl);
  // Steinplatz rund um Tico (Mosaik-Textur)
  const plazaTex=(()=>{const c=document.createElement("canvas");c.width=c.height=512;const x=c.getContext("2d");x.fillStyle="#6d6a7e";x.fillRect(0,0,512,512);
    for(let ring=0;ring<9;ring++){const r0=40+ring*26,n=10+ring*6;for(let k=0;k<n;k++){const a0=k/n*Math.PI*2+ring*.3,a1=(k+1)/n*Math.PI*2+ring*.3;
      x.beginPath();x.arc(256,256,r0+24,a0+.015,a1-.015);x.arc(256,256,r0+2,a1-.015,a0+.015,true);x.closePath();const l=118+((k*37+ring*11)%30);x.fillStyle=`rgb(${l},${l-4},${l+14})`;x.fill()}}
    x.fillStyle="#8b86a3";x.beginPath();x.arc(256,256,40,0,7);x.fill();
    const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return t})();
  const plaza=new T.Mesh(new T.CircleGeometry(10.2,64),S(0xffffff,{map:plazaTex,roughness:.6}));plaza.rotation.x=-Math.PI/2;plaza.position.set(0,.04,.6);plaza.receiveShadow=true;scene.add(plaza);
  const curb=sh(new T.Mesh(new T.TorusGeometry(10.2,.35,10,80),S(0x8d88a6,{roughness:.5})));curb.rotation.x=Math.PI/2;curb.position.set(0,.12,.6);scene.add(curb);
  // magische Runen am Boden (leuchtender Kreis)
  const runeTex=(()=>{const c=document.createElement("canvas");c.width=c.height=512;const x=c.getContext("2d");x.strokeStyle="#9fe8ff";x.lineWidth=5;
    x.beginPath();x.arc(256,256,236,0,7);x.stroke();x.lineWidth=2;x.beginPath();x.arc(256,256,214,0,7);x.stroke();
    x.font="28px serif";x.fillStyle="#bff1ff";x.textAlign="center";x.textBaseline="middle";const sym="✦✧❖✶✷✸✹✺";
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2;x.save();x.translate(256+Math.cos(a)*225,256+Math.sin(a)*225);x.rotate(a+Math.PI/2);x.fillText(sym[i%8],0,0);x.restore()}
    return new T.CanvasTexture(c)})();
  const runes=new T.Mesh(new T.PlaneGeometry(15,15),new T.MeshBasicMaterial({map:runeTex,transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false}));
  runes.rotation.x=-Math.PI/2;runes.position.set(0,.09,.6);scene.add(runes);
  // Gras (Instanzen, dunkle Halme) außerhalb des Platzes
  const grass=new T.InstancedMesh(new T.ConeGeometry(.18,1,4),S(0x3f8f5e,{roughness:.9}),4200);let gi=0;
  for(let i=0;i<8000&&gi<4200;i++){const x=r()*W,y=84+r()*(H-98);if(Math.hypot(x-CX,y-CY)<112)continue;const p=P3(x,y);
    dummy.position.set(p.x,.4,p.z);dummy.rotation.set((r()-.5)*.5,r()*3,(r()-.5)*.5);dummy.scale.set(1,.6+r()*.9,1);dummy.updateMatrix();grass.setMatrixAt(gi++,dummy.matrix)}
  grass.count=gi;scene.add(grass);
  // Leuchtpilze & Blüten
  const glowF=new T.InstancedMesh(new T.SphereGeometry(.28,10,8),new T.MeshBasicMaterial({color:0xffffff}),220),fcols=[0x8ff3ff,0xff9fd2,0xc8a8ff,0xffe08a];
  for(let i=0;i<220;i++){let x,y;do{x=r()*W;y=30+r()*(H-60)}while(Math.hypot(x-CX,y-CY)<118);const p=P3(x,y);
    dummy.position.set(p.x,.28,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,.7,1);dummy.updateMatrix();glowF.setMatrixAt(i,dummy.matrix);glowF.setColorAt(i,new T.Color(fcols[i%4]))}
  scene.add(glowF);
  // Laternen (nur ein paar mit echtem Licht – schont das Handy)
  const lanterns=[],lampMat=new T.MeshBasicMaterial({color:0xffc56b}),halo=new T.SpriteMaterial({map:glowTex(T,"rgba(255,200,110,1)","rgba(255,160,60,0)"),blending:T.AdditiveBlending,depthWrite:false,transparent:true});
  const lantern=(x,y,light)=>{const g=new T.Group(),p=P3(x,y),iron=S(0x23202e,{metalness:.6,roughness:.4});
    const pole=sh(new T.Mesh(new T.CylinderGeometry(.16,.22,5,10),iron));pole.position.y=2.5;g.add(pole);
    const cap=sh(new T.Mesh(new T.ConeGeometry(.75,.6,4),iron));cap.position.y=5.9;cap.rotation.y=Math.PI/4;g.add(cap);
    const glass=new T.Mesh(new T.BoxGeometry(.8,.95,.8),lampMat);glass.position.y=5.15;g.add(glass);
    const hs=new T.Sprite(halo);hs.scale.set(5.5,5.5,1);hs.position.y=5.15;g.add(hs);
    if(light){const pl=new T.PointLight(0xffb15c,1.4,26,1.6);pl.position.y=5;g.add(pl);g.userData.pl=pl}
    g.position.set(p.x,0,p.z);scene.add(g);lanterns.push(g);return g};
  [[CX-120,CY-120,1],[CX+120,CY+120,1],[CX+120,CY-120,0],[CX-120,CY+120,0],[300,400,0],[W-300,400,0],[300,H-400,0],[W-300,H-400,0],[CX,300,0],[CX,H-300,0],[250,CY,0],[W-250,CY,0],[CX-400,CY-500,0],[CX+400,CY+500,0]].forEach(([x,y,l])=>{if(!inObs(x,y,20))lantern(x,y,!!l)});
  // Bäume: runde, stilisierte Kronen
  const tree=(s=1,col=0x2d6a55)=>{const g=new T.Group(),tr=sh(new T.Mesh(new T.CylinderGeometry(.32,.55,3,8),S(0x3b2a26)));tr.position.y=1.5;g.add(tr);
    const leaf=S(col,{flatShading:true,roughness:.85});[[0,4.2,0,2.3],[.9,3.4,.4,1.6],[-.9,3.6,-.3,1.7],[0,5.4,.2,1.5]].forEach(([x,y,z,rr])=>{const m=sh(new T.Mesh(new T.IcosahedronGeometry(rr,1),leaf));m.position.set(x,y,z);g.add(m)});
    g.scale.setScalar(s);return g};
  const place=(x,y,g,ry=0)=>{const p=P3(x,y);g.position.set(p.x,0,p.z);g.rotation.y=ry;scene.add(g);return g};
  const rock=(s)=>{const m=sh(new T.Mesh(new T.DodecahedronGeometry(1,0),S(0x6e6a80,{flatShading:true,roughness:.9})));m.scale.set(1.3*s,.75*s,s);m.position.y=.45*s;const g=new T.Group();g.add(m);return g};
  const bush=()=>{const g=new T.Group(),m=S(0x2f7457,{flatShading:true});for(let i=0;i<4;i++){const b=sh(new T.Mesh(new T.IcosahedronGeometry(.8+r()*.5,0),m));b.position.set((r()-.5)*2,.6+r()*.4,(r()-.5)*1.3);g.add(b)}return g};
  const freeSpot=(minD)=>{for(let k=0;k<40;k++){const x=60+r()*(W-120),y=60+r()*(H-120);if(Math.hypot(x-CX,y-CY)<minD||inObs(x,y,30))continue;if(HOUSES.some(([hx,hy])=>Math.hypot(x-hx,y-hy)<90))continue;return[x,y]}return[40,40]};
  const resM=RES.map(o=>{let g;if(o.ty==="tree")g=tree(o.s*1.15,o.c<.5?0x2d6a55:0x3d7a3a);else if(o.ty==="rock")g=rock(.9+o.s*.6);
      else if(o.ty==="berry"){g=bush();const bm=new T.MeshStandardMaterial({color:0xff3d7f,emissive:0x881040,roughness:.4});for(let k=0;k<7;k++){const b=new T.Mesh(new T.SphereGeometry(.22,8,6),bm);b.position.set((Math.sin(k*2.3))*1.1,.9+(k%3)*.3,Math.cos(k*2.3)*.8);g.add(b)}}
      else{g=new T.Group();const cm=new T.MeshStandardMaterial({color:0x8fe8ff,emissive:0x2aa8d8,emissiveIntensity:.9,metalness:.3,roughness:.15,flatShading:true});for(let k=0;k<4;k++){const c=sh(new T.Mesh(new T.OctahedronGeometry(.7+k*.15,0),cm));c.scale.y=2.2;c.position.set(Math.sin(k*1.7)*.6,1.3+k*.1,Math.cos(k*1.7)*.6);c.rotation.z=(k-1.5)*.25;g.add(c)}
        const gl=new T.Sprite(new T.SpriteMaterial({map:glowTex(T,"rgba(140,230,255,1)","rgba(60,160,255,0)"),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));gl.scale.set(7,7,1);gl.position.y=1.6;g.add(gl)}
      return place(o.x,o.y,g,o.c*6)});
  for(let i=0;i<40;i++){const[x,y]=freeSpot(130);place(x,y,bush(),r()*6)}
  // Blöcke im Pixel-Look (Instanzen je Sorte)
  const pix=(fn)=>{const c=document.createElement("canvas");c.width=c.height=16;const g=c.getContext("2d");fn(g);const tx=new T.CanvasTexture(c);tx.magFilter=T.NearestFilter;tx.minFilter=T.NearestFilter;tx.encoding=T.sRGBEncoding;return tx};
  const rnd=rng(55),px=(g,x,y,c)=>{g.fillStyle=c;g.fillRect(x,y,1,1)};
  const texW=pix(g=>{for(let y=0;y<16;y++)for(let x=0;x<16;x++)px(g,x,y,["#a0703f","#93653a","#ad7a46","#8a5c33"][Math.floor(rnd()*4)]);g.fillStyle="#5e3d22";for(const y of [3,7,11,15])g.fillRect(0,y,16,1);for(const [x,y] of [[4,0],[11,4],[6,8],[13,12]])g.fillRect(x,y,1,3)});
  const texS=pix(g=>{for(let y=0;y<16;y++)for(let x=0;x<16;x++)px(g,x,y,["#8e8e96","#7d7d86","#9d9da6","#6f6f78"][Math.floor(rnd()*4)])});
  const texB=pix(g=>{g.fillStyle="#cfc6bf";g.fillRect(0,0,16,16);for(let r0=0;r0<4;r0++)for(let c0=0;c0<3;c0++){const ox=(r0%2)*4;g.fillStyle=["#a8483a","#9a3f33","#b5503f"][Math.floor(rnd()*3)];g.fillRect((c0*8+ox)%16,r0*4,7,3);if((c0*8+ox)%16+7>16)g.fillRect(0,r0*4,((c0*8+ox)%16+7)-16,3)}});
  const texE=pix(g=>{g.fillStyle="#7a5232";g.fillRect(0,0,16,16);g.fillStyle="#d9363e";g.fillRect(1,1,14,10);g.fillStyle="#f2f2f2";g.fillRect(1,1,14,4);g.fillStyle="#b52a31";for(let x=1;x<15;x+=3)g.fillRect(x,6,1,5)});
  const texL=pix(g=>{g.fillStyle="#3a2c22";g.fillRect(0,0,16,16);g.fillStyle="#ffd36b";g.fillRect(3,3,10,10);g.fillStyle="#fff2b8";g.fillRect(5,5,6,6);g.fillStyle="#3a2c22";g.fillRect(7,3,2,10);g.fillRect(3,7,10,2)});
  const blkGeo=new T.BoxGeometry(BSZ/U,BSZ/U,BSZ/U),blkInst={};
  for(const [ty,tex] of [["w",texW],["s",texS],["b",texB],["l",texL],["e",texE]]){const m=new T.MeshStandardMaterial({map:tex,roughness:.85,emissive:ty==="l"?0xffc04a:0,emissiveMap:ty==="l"?tex:null,emissiveIntensity:ty==="l"?1.1:0});
    const im=new T.InstancedMesh(blkGeo,m,3000);im.count=0;im.castShadow=im.receiveShadow=true;im.frustumCulled=false;scene.add(im);blkInst[ty]=im}
  const ghost=new T.Mesh(blkGeo,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.28,depthWrite:false}));ghost.visible=false;scene.add(ghost);
  const ghostE=new T.LineSegments(new T.EdgesGeometry(blkGeo),new T.LineBasicMaterial({color:0xffffff}));ghost.add(ghostE);
  const brk=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(BSZ/U+.08,BSZ/U+.08,BSZ/U+.08)),new T.LineBasicMaterial({color:0xff5c7a}));brk.visible=false;scene.add(brk);
  // Weg vom Startplatz zu den Häusern (helle Steine)
  {const stones=new T.InstancedMesh(new T.CylinderGeometry(.9,.9,.12,8),S(0x8d88a6,{roughness:.7}),400);let si=0;
   for(const [hx,hy] of HOUSES){const n=48;for(let k=1;k<n&&si<400;k++){const f=k/n,x=CX+(hx-CX)*f+(r()-.5)*14,y=CY+(hy-CY)*f+(r()-.5)*14;if(Math.hypot(x-CX,y-CY)<110)continue;const q=P3(x,y);dummy.position.set(q.x,.05,q.z);dummy.rotation.set(0,r()*3,0);dummy.scale.setScalar(.7+r()*.5);dummy.updateMatrix();stones.setMatrixAt(si++,dummy.matrix)}}
   stones.count=si;stones.receiveShadow=true;scene.add(stones)}
  // ---- Stadtviertel: Häuser mit Dächern zum Draufspringen, Kisten als Stufen ----
  const bld=[];{const wallC=[0x4a3f63,0x3d4a66,0x5a4458,0x3f5560],winTex=(()=>{const c=document.createElement("canvas");c.width=64;c.height=64;const g=c.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,64,64);
      for(let yy=0;yy<4;yy++)for(let xx=0;xx<4;xx++){g.fillStyle=Math.random()<.45?"#ffcf7a":"#1d2238";g.fillRect(4+xx*16,4+yy*16,9,10)}const t2=new T.CanvasTexture(c);t2.wrapS=t2.wrapT=T.RepeatWrapping;t2.encoding=T.sRGBEncoding;return t2})();
    const crateM=S(0x9a6a40,{roughness:.85}),crateM2=S(0x7a5232,{roughness:.9}),roofM=S(0x2a2540,{roughness:.9}),edgeM=S(0xb9a6d8,{roughness:.6});
    for(const o of OBS){const w=o.w/U,d=o.h/U,hh=o.z/U,q=P3(o.x+o.w/2,o.y+o.h/2);
      if(o.k==="b"){const tex=winTex.clone();tex.needsUpdate=true;tex.repeat.set(Math.max(1,Math.round(w/3)),Math.max(1,Math.round(hh/3)));
        const m=new T.MeshStandardMaterial({color:wallC[o.c],roughness:.85,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:.55,transparent:true,opacity:1});
        const b=sh(new T.Mesh(new T.BoxGeometry(w,hh,d),m));b.position.set(q.x,hh/2,q.z);scene.add(b);
        const roof=sh(new T.Mesh(new T.BoxGeometry(w+.3,.35,d+.3),roofM));roof.position.set(q.x,hh+.17,q.z);scene.add(roof);
        const rim=new T.Mesh(new T.BoxGeometry(w+.5,.5,d+.5),edgeM);rim.position.set(q.x,hh+.02,q.z);rim.scale.set(1,1,1);scene.add(rim);
        // Dachdeko: Wassertank / Lüfter
        if(w>11){const tank=sh(new T.Mesh(new T.CylinderGeometry(1.1,1.1,2.2,12),S(0x6b5b7d)));tank.position.set(q.x+w/4,hh+1.4,q.z-d/4);scene.add(tank)}
        bld.push({o,m,parts:[b,roof,rim]})}
      else{const b=sh(new T.Mesh(new T.BoxGeometry(w,hh,d),o.z>40?crateM2:crateM));b.position.set(q.x,hh/2,q.z);scene.add(b);
        const band=new T.Mesh(new T.BoxGeometry(w+.06,.3,d+.06),S(0x4a3222));band.position.set(q.x,hh*.5,q.z);scene.add(band)}}}
  // Wasser rundherum, dunkel & spiegelnd + Mondspiegelung
  const water=new T.Mesh(new T.CircleGeometry(520,64),S(0x0f1d44,{roughness:.18,metalness:.35}));water.rotation.x=-Math.PI/2;water.position.y=-5.5;scene.add(water);
  const shine=new T.Mesh(new T.PlaneGeometry(10,90),new T.MeshBasicMaterial({map:glowTex(T,"rgba(255,240,210,.55)","rgba(255,240,210,0)"),transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
  shine.rotation.x=-Math.PI/2;shine.rotation.z=-.3;shine.position.set(-26,-5.4,-80);scene.add(shine);
  // Ferne Inseln als Silhouetten
  const isles=[];[[-170,-2,-200,2.4],[160,-3,-210,2],[190,-4,-40,1.6],[-195,-4,-10,1.8]].forEach(([x,y,z,s])=>{const g=new T.Group(),m=S(0x15183a,{roughness:1});
    const top=new T.Mesh(new T.CylinderGeometry(7,5,3,9),m);g.add(top);for(let i=0;i<3;i++){const t=tree(.8,0x141836);t.traverse(o=>{if(o.isMesh)o.material=m});t.position.set(-3+i*3,1.5,(i%2)*1.5);g.add(t)}
    g.position.set(x,y,z);g.scale.setScalar(s);scene.add(g);isles.push(g)});
  // Glühwürmchen (Partikel)
  const NF=260,fpos=new Float32Array(NF*3),fdat=[];for(let i=0;i<NF;i++){fdat.push({x:(r()-.5)*W/U,z:(r()-.5)*H/U,y:.8+r()*5,p:r()*7,s:.3+r()*.6})}
  const fg=new T.BufferGeometry();fg.setAttribute("position",new T.BufferAttribute(fpos,3));
  const flies=new T.Points(fg,new T.PointsMaterial({color:0xfff2a0,size:1.1,map:glowTex(T,"rgba(255,245,170,1)","rgba(255,220,90,0)",64),transparent:true,blending:T.AdditiveBlending,depthWrite:false}));scene.add(flies);
  // Körbchen + Tico + Magie-Kuppel
  const basket=sh(new T.Mesh(new T.CylinderGeometry(5.6,5,1.4,40),S(0x8a5a3c,{roughness:.8})));basket.position.set(0,.75,.9);const ticoRoot=new T.Group();scene.add(ticoRoot);ticoRoot.add(basket);
  const cushion=sh(sph(5,S(0xe9e4ff,{roughness:.95}),1,.26,.6));cushion.position.set(0,1.55,.9);ticoRoot.add(cushion);
  let tico=new T.Group();
  if(window.makeTico3D){tico=window.makeTico3D(T,"sit");tico.userData.base=1.9;tico.scale.setScalar(1.9);tico.position.set(0,1.75,1);tico.rotation.y=0;{const hd=tico.userData.head;if(hd){hd.rotation.x=-.42;const band=new T.Mesh(new T.BoxGeometry(1.5,.36,.2),S(0xf6dcc0,{roughness:.9}));band.position.set(.55,.95,1.05);band.rotation.set(-.35,.2,-.55);hd.add(band);const cross=new T.Mesh(new T.BoxGeometry(.3,.3,.22),S(0xe8b7a0));cross.position.copy(band.position);cross.rotation.copy(band.rotation);hd.add(cross)}}tico.traverse(o=>{if(o.isMesh)o.castShadow=true});ticoRoot.add(tico)}
  const dome=new T.Mesh(new T.SphereGeometry(8,40,24,0,Math.PI*2,0,Math.PI/2),new T.MeshBasicMaterial({color:0x7fe3ff,transparent:true,opacity:.12,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
  dome.position.set(0,0,.6);ticoRoot.add(dome);
  const domeRim=new T.Mesh(new T.TorusGeometry(8,.12,8,80),new T.MeshBasicMaterial({color:0x9ff0ff,transparent:true,opacity:.8,blending:T.AdditiveBlending}));domeRim.rotation.x=Math.PI/2;domeRim.position.set(0,.2,.6);ticoRoot.add(domeRim);
  const ticoLight=new T.PointLight(0x8fe8ff,1.1,22,1.8);ticoLight.position.set(0,6,1);ticoRoot.add(ticoLight);
  // Sicheres Haus (Rettungsmission)
  const house=new T.Group();{const wall=sh(new T.Mesh(new T.BoxGeometry(5,3.6,4.4),S(0xffe9f2,{roughness:.8})));wall.position.y=1.8;house.add(wall);
    const roof=sh(new T.Mesh(new T.ConeGeometry(4.4,2.6,4),S(0xff7fae,{roughness:.6})));roof.position.y=4.9;roof.rotation.y=Math.PI/4;house.add(roof);
    const door=new T.Mesh(new T.PlaneGeometry(1.4,2.2),new T.MeshBasicMaterial({color:0xffd27a}));door.position.set(0,1.1,2.21);house.add(door);
    const win1=new T.Mesh(new T.PlaneGeometry(.9,.9),new T.MeshBasicMaterial({color:0xfff1a8}));win1.position.set(-1.6,2.4,2.21);house.add(win1);const win2=win1.clone();win2.position.x=1.6;house.add(win2);
    const beacon=new T.Mesh(new T.RingGeometry(4,4.8,40),new T.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}));beacon.rotation.x=-Math.PI/2;beacon.position.y=.1;house.add(beacon);house.userData.beacon=beacon;
    const hl=new T.PointLight(0xffc27a,1.2,18,1.8);hl.position.set(0,3,3);house.add(hl);house.visible=false;scene.add(house)}
  // geschaffte Plätze: kleine Fahnen
  const flags=[];for(let k=0;k<SAFE_N;k++){const g=new T.Group(),pole=sh(new T.Mesh(new T.CylinderGeometry(.12,.12,5,8),S(0xeeeeff,{metalness:.4})));pole.position.y=2.5;g.add(pole);
    const fl=new T.Mesh(new T.PlaneGeometry(2.2,1.3),new T.MeshStandardMaterial({color:0xff7fae,side:T.DoubleSide,emissive:0x661a33}));fl.position.set(1.1,4.3,0);g.add(fl);g.userData.fl=fl;
    const ring=new T.Mesh(new T.RingGeometry(2.6,3,32),new T.MeshBasicMaterial({color:0x7dffb0,transparent:true,opacity:.6,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.08;g.add(ring);g.visible=false;scene.add(g);flags.push(g)}
  // Wachhäuser (Holzturm mit langsamer Wollknäuel-Schleuder)
  const towers3=[];for(let k=0;k<6;k++){const g=new T.Group(),wood=S(0x9b6a45,{roughness:.85,flatShading:true});
    for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const leg=sh(new T.Mesh(new T.BoxGeometry(.35,3.2,.35),wood));leg.position.set(x,1.6,z);g.add(leg)}
    const deck=sh(new T.Mesh(new T.BoxGeometry(2.8,.35,2.8),S(0xb57d52,{roughness:.8})));deck.position.y=3.3;g.add(deck);
    const hut=sh(new T.Mesh(new T.BoxGeometry(2.2,1.6,2.2),S(0xffe9f2,{roughness:.8})));hut.position.y=4.3;g.add(hut);
    const roof=sh(new T.Mesh(new T.ConeGeometry(2.1,1.4,4),S(0xff7fae,{roughness:.6})));roof.position.y=5.8;roof.rotation.y=Math.PI/4;g.add(roof);
    const head=new T.Group();head.position.y=4.5;const barrel=sh(new T.Mesh(new T.CylinderGeometry(.28,.36,2,10),S(0x4a3a55,{metalness:.5,roughness:.4})));barrel.rotation.x=Math.PI/2;barrel.position.z=1.3;head.add(barrel);
    const ball=new T.Mesh(new T.SphereGeometry(.32,10,8),S(0xff9fc2));ball.position.z=2.3;head.add(ball);g.add(head);g.userData.head=head;
    const b2=sh(new T.Mesh(new T.CylinderGeometry(.22,.3,1.8,10),S(0x4a3a55,{metalness:.5,roughness:.4})));b2.rotation.x=Math.PI/2;b2.position.set(.55,.35,1.2);head.add(b2);const b3=b2.clone();b3.position.x=-.55;head.add(b3);g.userData.b2=b2;g.userData.b3=b3;
    roof.material=roof.material.clone();g.userData.roof=roof;
    const gem=new T.Mesh(new T.OctahedronGeometry(.55,0),new T.MeshBasicMaterial({color:0xfff1a8}));gem.position.y=7.2;g.add(gem);const gh=new T.Sprite(new T.SpriteMaterial({map:glowTex(T,"rgba(255,230,140,1)","rgba(255,200,80,0)"),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));gh.scale.set(4,4,1);gh.position.y=7.2;g.add(gh);g.userData.gem=gem;g.userData.gh=gh;
    const rg=new T.Mesh(new T.RingGeometry(1-.02,1,48),new T.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.18,depthWrite:false}));rg.rotation.x=-Math.PI/2;rg.position.y=.06;g.add(rg);g.userData.rg=rg;
    g.visible=false;scene.add(g);towers3.push(g)}
  const aura=domeRim;
  // Spieler-Katzen (glatt, mit Leuchtring am Boden)
  function makeCat(col,dark,ringCol){const g=new T.Group(),body=new T.Group();g.add(body);const F=S(col,{roughness:.55}),D=S(dark,{roughness:.5}),Wt=S(0xffffff,{roughness:.6}),K=S(0x14101f,{roughness:.2});
    const ring=new T.Mesh(new T.RingGeometry(1.9,2.5,40),new T.MeshBasicMaterial({color:ringCol,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=.06;g.add(ring);
    const b=sh(new T.Mesh(new T.CapsuleGeometry(1.25,1.1,8,20),F));b.rotation.x=Math.PI/2.4;b.position.set(0,1.55,-.15);body.add(b);
    const belly=sph(.95,Wt,1,1.05,.55);belly.position.set(0,1.45,.85);body.add(belly);
    const head=new T.Group();head.position.set(0,3.55,.45);body.add(head);
    head.add(sh(sph(1.75,F,1.12,.95,1)));
    const muzzle=sph(.75,Wt,1.25,.8,.7);muzzle.position.set(0,-.45,1.35);head.add(muzzle);
    for(const s of [-1,1]){const ear=sh(new T.Mesh(new T.ConeGeometry(.62,1.3,16),F));ear.position.set(s*1.05,1.55,-.05);ear.rotation.z=-s*.32;head.add(ear);
      const inn=new T.Mesh(new T.ConeGeometry(.36,.8,16),S(0xffc2d4));inn.position.set(s*1.02,1.45,.22);inn.rotation.z=-s*.32;head.add(inn)}
    const eyes=[];for(const s of [-1,1]){const e=sph(.32,K,1,1.25,.6,20);e.position.set(s*.68,.18,1.55);head.add(e);eyes.push(e);
      const hl=sph(.1,new T.MeshBasicMaterial({color:0xffffff}),1,1,1,10);hl.position.set(s*.68+.12,.36,1.75);head.add(hl)}
    const nose=sph(.16,S(0xff86a8,{roughness:.3}));nose.position.set(0,-.2,1.98);head.add(nose);
    const collar=new T.Mesh(new T.TorusGeometry(1.05,.16,10,32),D);collar.rotation.x=Math.PI/2;collar.position.set(0,2.55,.35);body.add(collar);
    const bell=sh(sph(.28,S(0xffcf40,{metalness:.9,roughness:.25})));bell.position.set(0,2.35,1.4);body.add(bell);
    const paws=[];for(const s of [-1,1]){const p=sh(sph(.42,Wt,1,.6,1.2));p.position.set(s*.65,.25,.95);body.add(p);paws.push(p)}
    const tl=sh(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,1.2,-1.5),new T.Vector3(0,2.2,-2.5),new T.Vector3(.2,3.5,-2.3),new T.Vector3(.5,4,-1.8)]),16,.26,10),F));
    const tg=new T.Group();tg.add(tl);body.add(tg);
    g.userData={body,eyes,paws,tg,ring};scene.add(g);return g}
  const cats={Riebal:makeCat(0x6fb6ff,0x2f6fd0,0x4fa8ff),Tatjana:makeCat(0xff7f9a,0xd63a63,0xff5c8a)};for(const k in cats)cats[k].scale.setScalar(1.35);
  // Ratten: dunkles Fell, rot glühende Augen
  const ratFur=S(0x4b4558,{roughness:.85}),ratPink=S(0xd98aa0,{roughness:.6}),ratEye=new T.MeshBasicMaterial({color:0xff2f4f});
  const rats3=[];for(let i=0;i<60;i++){const fur=ratFur.clone(),eyeM=new T.MeshBasicMaterial({color:0xff2f4f});const g=new T.Group(),hot=new T.MeshBasicMaterial({color:0xff3d5a,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false});
    const b=sh(sph(1.05,fur,1,.75,1.45));b.position.y=.8;g.add(b);
    const h=sh(sph(.68,fur,1,.9,1.25));h.position.set(0,1,1.55);g.add(h);
    for(const s of [-1,1]){const e=sph(.34,ratPink,1,1,.3,14);e.position.set(s*.52,1.6,1.25);g.add(e);const ey=sph(.16,eyeM,1,1,1,10);ey.position.set(s*.3,1.22,2.15);g.add(ey)}
    const n=sph(.14,ratPink,1,1,1,10);n.position.set(0,.95,2.4);g.add(n);
    const tl=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,.6,-1.4),new T.Vector3(.6,.4,-2.6),new T.Vector3(-.3,.5,-3.6)]),10,.09,6),ratPink);g.add(tl);
    const glow=new T.Mesh(new T.RingGeometry(1.5,2.1,28),hot);glow.rotation.x=-Math.PI/2;glow.position.y=.08;g.add(glow);
    const helm=sh(new T.Mesh(new T.SphereGeometry(.85,20,12,0,Math.PI*2,0,Math.PI/2),S(0x9aa3b5,{metalness:.85,roughness:.3})));helm.position.set(0,1.25,1.45);helm.scale.set(1,.8,1.1);g.add(helm);
    const plate=sh(new T.Mesh(new T.SphereGeometry(1.12,20,12,0,Math.PI*2,0,Math.PI/2.2),S(0x7d8699,{metalness:.8,roughness:.35})));plate.position.y=.85;plate.scale.set(1,.8,1.45);g.add(plate);
    const sack=new T.Mesh(new T.SphereGeometry(.6,16,12),new T.MeshStandardMaterial({color:0x6dff5a,emissive:0x2f9a20,roughness:.3}));sack.position.set(0,1.6,-.6);g.add(sack);
    const band=new T.Mesh(new T.TorusGeometry(.62,.16,8,20),S(0xff2f4f,{roughness:.5}));band.position.set(0,1.05,1.15);band.rotation.x=Math.PI/2.4;g.add(band);
    const bomb=new T.Group();const bb=new T.Mesh(new T.SphereGeometry(.75,16,12),S(0x1d1b24,{roughness:.35,metalness:.3}));bomb.add(bb);
    const fz=new T.Mesh(new T.SphereGeometry(.22,8,8),new T.MeshBasicMaterial({color:0xffb020}));fz.position.y=.9;bomb.add(fz);bomb.position.set(0,2,-.7);g.add(bomb);
    g.scale.setScalar(1.3);g.visible=false;g.userData={hot,helm,plate,sack,band,bomb,fz,eyeM,fur,body:b};scene.add(g);rats3.push(g)}
  // Power-up-Pool (Emoji-Sprites mit Lichtschein)
  const pkTex=PK.map(x=>{const c=document.createElement("canvas");c.width=c.height=128;const g2=c.getContext("2d");g2.font="88px system-ui";g2.textAlign="center";g2.textBaseline="middle";g2.fillText(x.e,64,70);const t2=new T.CanvasTexture(c);t2.encoding=T.sRGBEncoding;return t2});
  const pk3=[];for(let i=0;i<3;i++){const g=new T.Group(),sp=new T.Sprite(new T.SpriteMaterial({map:pkTex[0],depthWrite:false}));sp.scale.set(3.4,3.4,1);sp.position.y=2.2;g.add(sp);
    const gl=new T.Sprite(new T.SpriteMaterial({map:glowTex(T,"rgba(255,230,120,.9)","rgba(255,200,80,0)"),blending:T.AdditiveBlending,depthWrite:false}));gl.scale.set(6,6,1);gl.position.y=2.2;g.add(gl);
    const rg=new T.Mesh(new T.RingGeometry(1.3,1.7,32),new T.MeshBasicMaterial({color:0xffe07a,transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}));rg.rotation.x=-Math.PI/2;rg.position.y=.08;g.add(rg);
    g.visible=false;g.userData={sp,pkTex};scene.add(g);pk3.push(g)}
  // Rattenkönig
  const boss=new T.Group();{const G=S(0x5a4a78,{roughness:.7}),Pk=S(0xc77d95),gold=S(0xffc340,{metalness:1,roughness:.25,emissive:0x3a2600});
    const cape=new T.Mesh(new T.ConeGeometry(1.15,1.6,24,1,true),S(0x5a0f24,{side:T.DoubleSide,roughness:.6}));cape.position.set(0,1.05,-.6);boss.add(cape);
    const b=sh(sph(1.1,G,1,.8,1.35));b.position.y=.95;boss.add(b);const h=sh(sph(.75,G,1,.9,1.15));h.position.set(0,1.2,1.5);boss.add(h);
    for(const s0 of [-1,1]){const e=sph(.4,Pk,1,1,.3);e.position.set(s0*.6,1.85,1.2);boss.add(e);const ey=sph(.14,new T.MeshBasicMaterial({color:0xff1f3d}));ey.position.set(s0*.32,1.4,2.2);boss.add(ey)}
    const crown=new T.Group();const base=new T.Mesh(new T.CylinderGeometry(.55,.62,.35,16,1,true),gold);crown.add(base);
    for(let i=0;i<5;i++){const a=i/5*Math.PI*2,c=new T.Mesh(new T.ConeGeometry(.14,.5,8),gold);c.position.set(Math.cos(a)*.56,.4,Math.sin(a)*.56);crown.add(c)}
    const gem=sph(.13,new T.MeshBasicMaterial({color:0xff2f6f}));gem.position.set(0,.05,.62);crown.add(gem);crown.position.set(0,2.1,1.35);crown.rotation.x=-.2;boss.add(crown);
    const tl=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0,.6,-1.4),new T.Vector3(.7,.4,-2.8),new T.Vector3(-.4,.6,-3.9)]),12,.14,6),Pk);boss.add(tl);
    const evil=new T.Sprite(new T.SpriteMaterial({map:glowTex(T,"rgba(255,40,90,.7)","rgba(120,0,60,0)"),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));evil.scale.set(6,6,1);evil.position.y=1.2;boss.add(evil);
    boss.scale.setScalar(3);boss.visible=false;scene.add(boss)}
  const mboss=boss.clone(true);mboss.children.forEach(c=>{if(c.type==="Group")c.visible=false});
  {const helm=new T.Mesh(new T.SphereGeometry(.85,20,12,0,Math.PI*2,0,Math.PI/2),S(0x8d96aa,{metalness:.9,roughness:.3}));helm.position.set(0,1.45,1.45);helm.scale.set(1,.8,1.1);mboss.add(helm);
   const armor=new T.Mesh(new T.SphereGeometry(1.15,20,12,0,Math.PI*2,0,Math.PI/2.2),S(0x6f7890,{metalness:.85,roughness:.35}));armor.position.y=.95;armor.scale.set(1,.85,1.45);mboss.add(armor)}
  mboss.scale.setScalar(2.4);mboss.visible=false;scene.add(mboss);
  const elites=[];for(let k=0;k<4;k++){const e=boss.clone(true);e.children.forEach(c=>{if(c.type==="Group")c.visible=false});const body=[];
    e.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();if(o.material.color&&o.material.color.getHex()===0x5a4a78)body.push(o.material)}if(o.isSprite){o.material=o.material.clone();e.userData.glow=o.material}});
    const bub=new T.Mesh(new T.SphereGeometry(1.9,24,16),new T.MeshBasicMaterial({color:0xffc27a,transparent:true,opacity:.28,depthWrite:false}));bub.position.y=1.1;bub.visible=false;e.add(bub);
    e.userData.body=body;e.userData.bub=bub;e.scale.setScalar(2.2);e.visible=false;scene.add(e);elites.push(e)}
  const shield=new T.Mesh(new T.IcosahedronGeometry(6.3,2),new T.MeshBasicMaterial({color:0x6fd8ff,wireframe:true,transparent:true,opacity:.35,blending:T.AdditiveBlending,depthWrite:false}));shield.visible=false;scene.add(shield);
  const bossMats=[];boss.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial&&!bossMats.includes(o.material))bossMats.push(o.material)});
  const arM=[],fishM=[];
  ARENAS.forEach((A,i)=>{const g=new T.Group(),q=P3(A.x,A.y),col=A.k==="g"?0xff4d6d:A.k==="b3"?0xffcf40:0xb36bff;
    const ring=new T.Mesh(new T.RingGeometry(A.r/U-.5,A.r/U,64),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.08;g.add(ring);
    const fill=new T.Mesh(new T.CircleGeometry(A.r/U,48),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.08,depthWrite:false}));fill.rotation.x=-Math.PI/2;fill.position.y=.05;g.add(fill);
    const beam=new T.Mesh(new T.CylinderGeometry(1.2,1.2,60,16,1,true),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.18,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));beam.position.y=30;g.add(beam);
    g.position.set(q.x,0,q.z);g.userData={ring,fill,beam};scene.add(g);arM.push(g)});
  {const fm=new T.MeshStandardMaterial({color:0xffc93c,emissive:0xff9d00,emissiveIntensity:.7,metalness:.6,roughness:.3});const glowF2=new T.SpriteMaterial({map:glowTex(T,"rgba(255,215,90,1)","rgba(255,160,0,0)"),blending:T.AdditiveBlending,depthWrite:false,transparent:true});
    FISH.forEach(f=>{const g=new T.Group(),body=new T.Mesh(new T.SphereGeometry(.9,14,10),fm);body.scale.set(1.5,.85,.55);g.add(body);const tail=new T.Mesh(new T.ConeGeometry(.75,1.1,4),fm);tail.rotation.z=Math.PI/2;tail.position.x=-1.7;g.add(tail);
      const gl=new T.Sprite(glowF2);gl.scale.set(5,5,1);g.add(gl);const q=P3(f.x,f.y);g.position.set(q.x,f.z/U+2.2,q.z);scene.add(g);fishM.push(g)})}
  G3={hemi,T,ren,scene,cam,bld,arM,fishM,resM,blkInst,ghost,brk,blkVer:-1,cats,pk3,mboss,elites,moonL,flags,towers3,ticoRoot,house,basket,cushion,rats3,tico,aura,dome,runes,ticoLight,c3,boss,shield,bossMats,isles,lanterns,flies,fdat,water,ray:new T.Raycaster(),plane:new T.Plane(new T.Vector3(0,1,0),0),v:new T.Vector3()};
  }catch(e){console.warn(e);G3=null}
}
function resize3d(){const r={width:cv.clientWidth,height:cv.clientHeight},dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=r.width*dpr;cv.height=r.height*dpr;cx.setTransform(dpr,0,0,dpr,0,0);
  G3.ren.setSize(r.width,r.height,false);Object.assign(G3.c3.style,{width:r.width+"px",height:r.height+"px",left:cv.offsetLeft+"px",top:cv.offsetTop+"px"});
  const cam=G3.cam,asp=r.width/r.height;cam.aspect=asp;cam.fov=asp>1?55:70;cam.near=.5;cam.far=400;cam.clearViewOffset();cam.updateProjectionMatrix();G3.camBase=true}
function proj(x,y,h=0,any){const p=P3(x,y),v=G3.v.set(p.x,h,p.z).project(G3.cam);if(v.z>1){if(!any)return{x:-9999,y:-9999,b:1};return{x:(1-(v.x+1)/2)*cv.clientWidth,y:cv.clientHeight*2,b:1}}return{x:(v.x+1)/2*cv.clientWidth,y:(1-v.y)/2*cv.clientHeight}}
// Bildschirm-Punkt -> Punkt im (evtl. um 90° gedrehten) Spiel
function toLocal(x,y){return rotOn?{x:y,y:innerWidth-x}:{x,y}}
let rotOn=false,lastCW=0,lastCH=0;
// Spiel immer quer: hält man das Handy hochkant, wird das ganze Spiel um 90° gedreht
function applyRot(){const G=$("game"),want=open&&innerHeight>innerWidth;G.classList.toggle("land",want||innerWidth>innerHeight);if(want!==rotOn||want&&(G.style.width!==innerHeight+"px"||G.style.height!==innerWidth+"px")){rotOn=want;G.classList.toggle("rot",want);
  if(want)Object.assign(G.style,{width:innerHeight+"px",height:innerWidth+"px",transform:"translateX("+innerWidth+"px) rotate(90deg)"});else Object.assign(G.style,{width:"",height:"",transform:""})}
  if(cv.clientWidth!==lastCW||cv.clientHeight!==lastCH){lastCW=cv.clientWidth;lastCH=cv.clientHeight;if(lastCW&&lastCH)resize()}}
function toWorld3d(e){const q=toLocal(e.clientX,e.clientY),m={x:q.x/cv.clientWidth*2-1,y:-q.y/cv.clientHeight*2+1};
  G3.ray.setFromCamera(m,G3.cam);const hit=new G3.T.Vector3();if(!G3.ray.ray.intersectPlane(G3.plane,hit))return{x:mine.tx,y:mine.ty};return{x:hit.x*U+CX,y:hit.z*U+CY}}
function poseCat(g,x,y,dirAng,mv,tt,show){g.visible=show;if(!show)return;const p=P3(x,y),u=g.userData;
  g.position.set(p.x,0,p.z);u.body.position.y=mv>.3?Math.abs(Math.sin(tt*12))*.45:0;
  let a=g.rotation.y,d=dirAng-a;d=Math.atan2(Math.sin(d),Math.cos(d));g.rotation.y=a+d*.2;
  const sq=mv>.3?1+Math.sin(tt*24)*.05:1+Math.sin(tt*3)*.02;u.body.scale.set(2-sq,sq,2-sq);
  u.tg.rotation.z=Math.sin(tt*5)*.45;u.ring.material.opacity=.55+.3*Math.sin(tt*4);
  const bl=(tt%3.4)<.12?.15:1;u.eyes.forEach(e=>e.scale.y=1.25*bl);
  const pw=mv>.3?Math.sin(tt*24)*.25:0;u.paws[0].position.z=.95+pw;u.paws[1].position.z=.95-pw}

/* ---------- HUD-Helfer (Glas-Look) ---------- */
function rrect(x,y,w,h,r){cx.beginPath();cx.moveTo(x+r,y);cx.arcTo(x+w,y,x+w,y+h,r);cx.arcTo(x+w,y+h,x,y+h,r);cx.arcTo(x,y+h,x,y,r);cx.arcTo(x,y,x+w,y,r);cx.closePath()}
function glass(x,y,w,h,r=16){cx.save();cx.shadowColor="rgba(0,0,0,.35)";cx.shadowBlur=18;cx.shadowOffsetY=6;rrect(x,y,w,h,r);cx.fillStyle="rgba(14,16,38,.62)";cx.fill();cx.restore();
  rrect(x+.5,y+.5,w-1,h-1,r);cx.strokeStyle="rgba(255,255,255,.14)";cx.lineWidth=1;cx.stroke();
  const g=cx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,"rgba(255,255,255,.08)");g.addColorStop(.5,"rgba(255,255,255,0)");rrect(x,y,w,h,r);cx.fillStyle=g;cx.fill()}
const HF='"SF Pro Rounded","Fredoka",system-ui,-apple-system,sans-serif';
function label(t0,x,y,size,col="#fff",al="center",wt=800,ls=0){cx.textAlign=al;cx.textBaseline="middle";cx.font=wt+" "+size+"px "+HF;if("letterSpacing" in cx)cx.letterSpacing=ls+"px";cx.fillStyle=col;cx.fillText(t0,x,y);if("letterSpacing" in cx)cx.letterSpacing="0px"}
function heartPath(x,y,s){cx.beginPath();cx.moveTo(x,y+s*.35);cx.bezierCurveTo(x,y,x-s*.5,y,x-s*.5,y+s*.3);cx.bezierCurveTo(x-s*.5,y+s*.6,x,y+s*.75,x,y+s*.95);cx.bezierCurveTo(x,y+s*.75,x+s*.5,y+s*.6,x+s*.5,y+s*.3);cx.bezierCurveTo(x+s*.5,y,x,y,x,y+s*.35);cx.closePath()}
function draw3d(){const T=G3.T,now=performance.now()/1000,t=gameTime(),run=state&&t>=0&&!ended,h=state&&t>=0?hearts(t):HEARTS;
  const me=RT().me,mk=me==="Tatjana"?"Tatjana":"Riebal";
  const mdx=mine.tx-mine.x,mdy=mine.ty-mine.y;if(Math.hypot(mdx,mdy)>3)dirs.me=Math.atan2(mdx,mdy);
  const odx=their.dx-their.x,ody=their.dy-their.y;if(Math.hypot(odx,ody)>3)dirs.them=Math.atan2(odx,ody);
  for(const n in G3.cats){const isMe=n===mk,isO=!isMe&&partnerOnline();
    poseCat(G3.cats[n],isMe?mine.x:their.x,isMe?mine.y:their.y,isMe?dirs.me:dirs.them,isMe?moving.me:moving.them,now+(isMe?0:2),isMe||isO);
    const gC=G3.cats[n];gC.position.y=((isMe?mine.z:their.z)||0)/U;const ub=gC.userData.body;
    if(isMe){const fl=now-flipT;ub.rotation.x=fl<.45?fl/.45*Math.PI*2:now-climbAt<.12?-1.15:0;if(!onGround&&!slamming)ub.scale.y*=1.06;if(slamming)ub.rotation.x=Math.PI*.15}
    if(gC.userData.ring)gC.userData.ring.visible=isMe?onGround:(their.z||0)<3}
  // Tico + Kuppel (kann getragen werden)
  const TP=ticoPos(),tq=P3(TP.x,TP.y),carried=!!TP.c;G3.ticoRoot.position.set(tq.x,carried?2.2:0,tq.z-(carried?.6:0));G3.basket.visible=G3.cushion.visible=G3.dome.visible=G3.aura.visible=!carried;
  G3.ticoRoot.visible=false;G3.aura.visible=false;G3.house.visible=false;
  // Blöcke neu aufbauen, wenn sich etwas geändert hat
  if(G3.blkVer!==bVer){G3.blkVer=bVer;const cnt={w:0,s:0,b:0,l:0,e:0},M=new T.Matrix4();for(const c in bIdx)for(const b of bIdx[c]){const im=G3.blkInst[b.ty];if(!im)continue;const q=P3(b.x+BSZ/2,b.y+BSZ/2);M.makeTranslation(q.x,(b.z0+BSZ/2)/U,q.z);im.setMatrixAt(cnt[b.ty]++,M)}
    for(const ty in G3.blkInst){G3.blkInst[ty].count=cnt[ty];G3.blkInst[ty].instanceMatrix.needsUpdate=true}}
  G3.resM.forEach((g,i)=>{g.visible=!state||resUp(i,t<0?0:t);if(g.visible&&hvHit[i])g.rotation.z=Math.sin(now*40)*.03*hvHit[i]});
  {const pt=run&&selB&&!ko?placeTarget():null;G3.ghost.visible=!!pt;if(pt){const q=P3(pt.i*BSZ+BSZ/2,pt.j*BSZ+BSZ/2);G3.ghost.position.set(q.x,(pt.k*BSZ+BSZ/2)/U,q.z);G3.ghost.material.color.setHex(canPay(selB)?0xffffff:0xff5c7a)}
   const bt=run&&!ko?breakTarget():null;G3.brk.visible=!!bt&&!pt;if(bt){const q=P3(bt.x+BSZ/2,bt.y+BSZ/2);G3.brk.position.set(q.x,(bt.z0+BSZ/2)/U,q.z)}}
  // Tag & Nacht
  {const ph=t<0?0:t%DAYLEN,nf=t<0?0:ph<NIGHT_AT-8?(ph<6&&t>DAYLEN?1-ph/6:0):ph<NIGHT_AT?(ph-(NIGHT_AT-8))/8:1;G3.nf=nf;
    G3.ren.toneMappingExposure=1.55-.45*nf;G3.hemi.intensity=1.05-.5*nf;G3.hemi.color.setRGB(.85-.3*nf,.9-.2*nf,1);G3.moonL.intensity=1.9-.7*nf;G3.moonL.color.setRGB(1,.93-.1*nf+.05,.82+.18*nf);
    const fc=G3.scene.fog.color;fc.setRGB(.55*(1-nf)+.105*nf,.75*(1-nf)+.09*nf,.95*(1-nf)+.27*nf);
    if(!G3.skyN)G3.skyN=G3.scene.background;if(nf<.5){if(!G3.skyD)G3.skyD=new T.Color();G3.skyD.copy(fc);G3.scene.background=G3.skyD}else G3.scene.background=G3.skyN}
  G3.arM.forEach((g,i)=>{const A=ARENAS[i],done=state&&arenaDone(i),act=state&&arAt(i)!==null&&!done,lk=state&&arLocked(i);g.visible=!!state&&!done;if(!g.visible)return;const u=g.userData,pu=.5+.5*Math.sin(now*3+i);
    u.ring.material.opacity=act?.9:.45+.2*pu;u.fill.material.opacity=act?.16:.06;u.beam.visible=!act;u.beam.material.opacity=lk?.05:.12+.1*pu;u.ring.material.color.setHex(lk?0x777799:A.k==="g"?0xff4d6d:A.k==="b3"?0xffcf40:0xb36bff)});
  G3.fishM.forEach((g,i)=>{const on=!!state&&!(state.fi&&state.fi[i]);g.visible=on;if(on){g.rotation.y=now*1.8+i;g.position.y=FISH[i].z/U+2.2+Math.sin(now*2.5+i)*.35}});if(G3.house.visible){const hq=P3(housePos().x,housePos().y),fin=safeDone();G3.house.position.set(hq.x,0,hq.z);G3.house.scale.setScalar(SV()>=SAFE_N-1?1:.75);G3.house.userData.beacon.material.opacity=fin?.3:.5+.4*Math.sin(now*5);G3.house.userData.beacon.scale.setScalar(fin?1:1+.08*Math.sin(now*5))}
  G3.flags.forEach((g,k)=>{const on=!!state&&k<SV()&&k<SAFE_N-1;g.visible=on;if(on){const q=P3(housePos(k).x,housePos(k).y);g.position.set(q.x,0,q.z);g.userData.fl.rotation.y=Math.sin(now*3+k)*.3}});
  {const tws=state&&t>=0?towers(t):[];G3.towers3.forEach((g,k)=>{const w=tws[k];g.visible=!!w;if(!w)return;const q=P3(w.x,w.y),age=t-w.t0;g.position.set(q.x,0,q.z);const ud=g.userData,sc=(1.2+.12*w.l)*Math.min(1,age*3);g.scale.setScalar(sc);ud.roof.material.color.setHex(w.L.col);ud.b2.visible=ud.b3.visible=w.l>=3;
    ud.gem.visible=ud.gh.visible=w.l>=5;if(w.l>=5){ud.gem.rotation.y=now*2;ud.gem.position.y=ud.gh.position.y=7.2+Math.sin(now*3)*.3}const rr=w.L.r/U/sc;ud.rg.scale.set(rr,rr,1);ud.rg.material.color.setHex(w.L.col);
    const a=towerAim[w.id];if(a!==undefined){const h=g.userData.head;let d=a-h.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));h.rotation.y+=d*.25}})}
  const br=(G3.tico.userData.base||1)*(1+Math.sin(now*2.2)*.025);G3.tico.scale.set(br,br,br);
  const danger=h<=2&&run,shOn=shieldOn();G3.dome.material.color.setHex(shOn?0xffd35a:danger?0xff4d6d:0x7fe3ff);if(shOn)G3.dome.material.opacity=.22;G3.aura.material.color.setHex(danger?0xff7a90:0x9ff0ff);
  G3.dome.material.opacity=.08+.06*(.5+.5*Math.sin(now*2.5));G3.runes.rotation.z=now*.15;G3.runes.material.opacity=.4+.2*Math.sin(now*2);
  G3.ticoLight.color.setHex(danger?0xff6080:0x8fe8ff);G3.ticoLight.intensity=1+.25*Math.sin(now*3);
  // Ratten
  let k=0;const offs=[],hpPips=[];
  if(run)for(const rt of rats){if(!ratActive(rt,t))continue;const p={x:rt.x,y:rt.y};
    if(p.x<-10||p.x>W+10||p.y<70||p.y>H+10){offs.push(p);continue}
    const g=G3.rats3[k++];if(!g)break;g.visible=true;const q=P3(p.x,p.y);g.position.set(q.x,Math.abs(Math.sin(t*16+rt.id))*.25,q.z);
    g.rotation.y=rt.dir||0;g.userData.hot.opacity=Math.hypot(p.x-TP.x,p.y-TP.y)<120&&rt.ty<4?.5+.35*Math.sin(now*14):0;
    const u=g.userData,ty=rt.ty||0;u.helm.visible=u.plate.visible=ty===1&&(ratHits[rt.id]||0)<rt.hp;u.sack.visible=ty===3;u.band.visible=ty===4;u.bomb.visible=ty===5;g.scale.setScalar(RTYPE[ty].sc);u.fur.color.setHex(RTYPE[ty].fur);u.eyeM.color.setHex(RTYPE[ty].eye);u.body.rotation.z=Math.sin(now*7+rt.id)*.12;
    if(ty===6&&now-(rt.hopT||0)<.3)g.position.y+=2.5;if(rt.gn>0)g.position.y+=Math.abs(Math.sin(now*30))*.2;
    if(ty===5){const blink=rt.fuse>0?(Math.sin(now*40)>0):(Math.sin(now*6)>0);u.fz.material.color.setHex(blink?0xff3020:0xffb020);u.bomb.scale.setScalar(rt.fuse>0?1+.25*(1-rt.fuse/.9):1)}
    if(ty===3)u.sack.scale.setScalar(1+.12*Math.sin(now*6+rt.id));
    if(rt.hp>1&&(ratHits[rt.id]||0)>0)hpPips.push({p,left:rt.hp-(ratHits[rt.id]||0),max:rt.hp})}
  for(;k<G3.rats3.length;k++)G3.rats3[k].visible=false;
  // Boss
  const ba=state&&t>=0&&bossAlive(t)&&!ended;G3.boss.visible=!!ba;G3.shield.visible=false;let bp=null,team=false;
  if(ba){bp=bossPos(t);const q=P3(bp.x,bp.y);G3.boss.position.set(q.x,Math.abs(Math.sin(now*6))*.4,q.z);G3.boss.rotation.y=Math.atan2(TP.x-bp.x,TP.y-bp.y);
    team=partnerOnline()&&Math.hypot(mine.x-bp.x,mine.y-bp.y)<110&&Math.hypot(their.x-bp.x,their.y-bp.y)<110;
    G3.shield.visible=!team;G3.shield.position.set(q.x,3,q.z);G3.shield.rotation.set(now*.3,now*.5,0);G3.shield.material.opacity=.25+.12*Math.sin(now*5);
    G3.bossMats.forEach(m=>m.emissive&&m.emissive.setHex(bossFlash>0?0xff3030:0x000000))}
  // Mini-Boss
  const els=[];G3.elites.forEach((g,k)=>{const ty=ebList()[k],on=!!(state&&t>=0&&!ended&&ty&&ebAlive(k,t));g.visible=on;if(!on)return;const b=ebPos(k,t),q=P3(b.x,b.y),B=EBT[ty];els.push({k,ty,b});
    g.position.set(q.x,Math.abs(Math.sin(now*(ty==="blitz"?9:4)))*.5,q.z);g.rotation.y=Math.atan2(mine.x-b.x,mine.y-b.y);g.userData.body.forEach(m=>{m.color.setHex(B.hex);m.emissive&&m.emissive.setHex(bossFlash>0?0xff3030:0)});
    if(g.userData.glow)g.userData.glow.color.set(B.c);g.userData.bub.visible=ebShield(k,t)});
  const ma=state&&t>=0&&mbAlive(t)&&!ended;G3.mboss.visible=!!ma;let mp=null;
  if(ma){mp=mbPos(t);const q=P3(mp.x,mp.y);G3.mboss.position.set(q.x,Math.abs(Math.sin(now*(mp.charging?14:5)))*.5,q.z);G3.mboss.rotation.y=Math.atan2(TP.x-mp.x,TP.y-mp.y)}
  // Power-ups
  let pi=0;if(run)for(const pk of pickups){if(t<pk.t||t>pk.t+10||pkTaken(pk.id))continue;const g=G3.pk3[pi++];if(!g)break;const q=P3(pk.x,pk.y);g.visible=true;g.position.set(q.x,Math.sin(now*3+pk.id)*.35,q.z);
    g.userData.sp.material.map=g.userData.pkTex[pk.ty];g.userData.sp.material.opacity=t>pk.t+7?(.5+.5*Math.sin(now*14)):1;g.children[2].scale.setScalar(1+.15*Math.sin(now*4))}
  for(;pi<G3.pk3.length;pi++)G3.pk3[pi].visible=false;
  // K.O.-Pose
  for(const n in G3.cats){const isMe=n===mk,down=isMe?ko:their.ko,u=G3.cats[n].userData;u.body.rotation.z=down?Math.PI/2.2:0;u.ring.material.color.setHex(down?0xff4d6d:(n==="Riebal"?0x4fa8ff:0xff5c8a))}
  // Umgebung animieren
  const fp=G3.flies.geometry.attributes.position;G3.fdat.forEach((f,i)=>{const a=now*f.s+f.p;fp.setXYZ(i,f.x+Math.sin(a)*2.5,f.y+Math.sin(a*1.7)*.8,f.z+Math.cos(a*.8)*2.5)});fp.needsUpdate=true;
  G3.flies.material.opacity=.7+.3*Math.sin(now*2);
  G3.lanterns.forEach((l,i)=>{if(l.userData.pl)l.userData.pl.intensity=1.4+.15*Math.sin(now*7+i*2)+.1*Math.sin(now*13+i)});
  G3.isles.forEach((g,i)=>{g.position.y+=Math.sin(now*.5+i)*.004});
  if(G3.camBase){let sx=0,sy=0;if(shake>0){shake-=1/60;sx=(Math.random()-.5)*.8;sy=(Math.random()-.5)*.8}
    // Kamera hinter der Katze (dritte Person); folgt langsam der Laufrichtung, wenn du sie nicht selbst drehst
    const f=P3(mine.x,mine.y),fy=(mine.z||0)/U;if(!G3.foc)G3.foc={x:f.x,z:f.z,y:fy};
    if(moving.me>.5&&now-camDragT>1.4&&!(dash>now)){const want=Math.atan2(-Math.sin(dirs.me),-Math.cos(dirs.me));let dd=want-camYaw;dd=Math.atan2(Math.sin(dd),Math.cos(dd));if(Math.abs(dd)<2.6)camYaw+=dd*Math.min(1,1/60*1.1)}
    G3.foc.x+=(f.x-G3.foc.x)*.25;G3.foc.z+=(f.z-G3.foc.z)*.25;G3.foc.y+=(fy-G3.foc.y)*.12;const F=G3.foc,DST=carrying?27:24,PIT=.44;
    const ox=Math.sin(camYaw)*DST*Math.cos(PIT),oz=Math.cos(camYaw)*DST*Math.cos(PIT),oy=DST*Math.sin(PIT)+2.5;
    G3.cam.position.set(F.x+ox+sx,F.y+oy+sy,F.z+oz);G3.cam.lookAt(F.x,F.y+3.2,F.z);
    G3.moonL.position.set(F.x-22,42,F.z-14);G3.moonL.target.position.set(F.x,0,F.z);
    // Häuser zwischen Kamera und Katze durchsichtig
    const cxw=CX+(F.x+ox)*U,cyw=CY+(F.z+oz)*U;for(const B of G3.bld){const o=B.o;let hit=false;for(let k=1;k<=6;k++){const px=mine.x+(cxw-mine.x)*k/6,py=mine.y+(cyw-mine.y)*k/6;if(px>o.x-8&&px<o.x+o.w+8&&py>o.y-8&&py<o.y+o.h+8){hit=true;break}}
      const want=hit?.28:1;if(Math.abs(B.m.opacity-want)>.01){B.m.opacity+=(want-B.m.opacity)*.25;B.m.depthWrite=B.m.opacity>.9}}
    // Bäume/Felsen, die zwischen Kamera und Katze stehen, ausblenden
    {const sx0=cxw-mine.x,sy0=cyw-mine.y,L2=sx0*sx0+sy0*sy0||1;G3.resM.forEach((g,i)=>{if(!g.visible)return;const o=RES[i];const u=((o.x-mine.x)*sx0+(o.y-mine.y)*sy0)/L2;if(u<.02||u>1.05)return;const px=mine.x+sx0*u-o.x,py=mine.y+sy0*u-o.y;if(px*px+py*py<46*46)g.visible=false})}}
  G3.ren.render(G3.scene,G3.cam);
  // ===== 2D-Overlay =====
  let RW=cv.clientWidth,RH=cv.clientHeight;cx.clearRect(0,0,RW,RH);
  // Skill-Vorschau am Boden (beim Halten) + Wirkungswellen
  const gring=(x,y,r0,h=.3)=>{cx.beginPath();const pts=[];for(let i=0;i<=48;i++){const a=i/48*Math.PI*2,q=proj(x+Math.cos(a)*r0,y+Math.sin(a)*r0,h);if(q.b){cx.beginPath();return}pts.push(q)}pts.forEach((q,i)=>i?cx.lineTo(q.x,q.y):cx.moveTo(q.x,q.y));cx.closePath()};
  if(aim){const d=aim.i===3?ULT:mySK()[aim.i],col=aim.cancel?"#ff2e63":d.c,pul=.5+.5*Math.sin(now*8);cx.save();
    if(d.aim){const L=Math.hypot(aim.dx,aim.dy),wv=scr2w(L>18?aim.dx/L:0,L>18?aim.dy/L:-1),ux=wv.x,uy=wv.y,ex=mine.x+ux*300,ey=mine.y+uy*300,a0=proj(mine.x,mine.y,.3),a1=proj(ex,ey,.3);
      const w=16,nx=-(a1.y-a0.y),ny=a1.x-a0.x,nl=Math.hypot(nx,ny)||1,ox2=nx/nl*w,oy2=ny/nl*w;
      cx.beginPath();cx.moveTo(a0.x+ox2,a0.y+oy2);cx.lineTo(a1.x+ox2*.4,a1.y+oy2*.4);cx.lineTo(a1.x-ox2*.4,a1.y-oy2*.4);cx.lineTo(a0.x-ox2,a0.y-oy2);cx.closePath();
      const g=cx.createLinearGradient(a0.x,a0.y,a1.x,a1.y);g.addColorStop(0,col+"10");g.addColorStop(1,col+"88");cx.fillStyle=g;cx.fill();
      cx.beginPath();cx.moveTo(a1.x+(a1.x-a0.x)/(Math.hypot(a1.x-a0.x,a1.y-a0.y)||1)*26,a1.y+(a1.y-a0.y)/(Math.hypot(a1.x-a0.x,a1.y-a0.y)||1)*26);cx.lineTo(a1.x+ox2*1.3,a1.y+oy2*1.3);cx.lineTo(a1.x-ox2*1.3,a1.y-oy2*1.3);cx.closePath();cx.fillStyle=col;cx.shadowColor=col;cx.shadowBlur=14;cx.fill()}
    else{const T0=ticoPos(),x=d.tico?T0.x:mine.x,y=d.tico?T0.y:mine.y,r0=d.tico?70:Math.min(d.r,300);
      gring(x,y,r0);cx.fillStyle=col+"22";cx.fill();cx.setLineDash([10,8]);cx.lineDashOffset=-now*40;cx.strokeStyle=col;cx.lineWidth=3;cx.shadowColor=col;cx.shadowBlur=12;cx.stroke();cx.setLineDash([]);
      gring(x,y,r0*(.35+.6*((now*1.2)%1)));cx.strokeStyle=col+"66";cx.lineWidth=2;cx.stroke();
      if(d.r&&!d.tico&&aim.i!==3)for(const rt of rats)if(rt.x!==null&&!rt.gone&&ratActive(rt,t)&&Math.hypot(rt.x-x,rt.y-y)<r0){const q=proj(rt.x,rt.y,1.5);cx.beginPath();cx.arc(q.x,q.y,7+pul*3,0,7);cx.strokeStyle=col;cx.lineWidth=2;cx.stroke()}}
    cx.restore()}
  for(const p of poison){const a=now-p.t0,warn=a<.9;cx.save();gring(p.x,p.y,p.r*(warn?.6+.4*a/.9:1));
    if(warn){cx.setLineDash([6,6]);cx.strokeStyle="#6dff7a";cx.lineWidth=2.5;cx.stroke();cx.setLineDash([])}else{cx.globalAlpha=Math.min(1,(4.9-a)*1.5);cx.fillStyle="rgba(80,230,90,.38)";cx.fill();cx.strokeStyle="#6dff7a";cx.lineWidth=2;cx.shadowColor="#6dff7a";cx.shadowBlur=12;cx.stroke();
      if(Math.random()<.3)parts.push({x:p.x+(Math.random()-.5)*p.r,y:p.y+(Math.random()-.5)*p.r*.7,vx:0,vy:-30,g:0,l:.6,fade:2,dot:"#9dff8a"})}cx.restore()}
  for(const z of bolts){const a=now-z.t0,ex=z.x+Math.cos(z.a)*z.L,ey=z.y+Math.sin(z.a)*z.L,ux=-Math.sin(z.a)*30,uy=Math.cos(z.a)*30;cx.save();
    const c0=proj(z.x+ux,z.y+uy,.3),c1=proj(ex+ux,ey+uy,.3),c2=proj(ex-ux,ey-uy,.3),c3=proj(z.x-ux,z.y-uy,.3);if(c0.b||c1.b||c2.b||c3.b){cx.restore();continue}cx.beginPath();cx.moveTo(c0.x,c0.y);cx.lineTo(c1.x,c1.y);cx.lineTo(c2.x,c2.y);cx.lineTo(c3.x,c3.y);cx.closePath();
    if(a<.9){cx.fillStyle="rgba(255,46,99,"+(.12+.25*(a/.9))+")";cx.fill();cx.strokeStyle="#ff2e63";cx.setLineDash([10,8]);cx.lineWidth=2;cx.stroke()}else{cx.globalAlpha=1-(a-.9)/.4;cx.fillStyle="#ffe14a";cx.shadowColor="#ffe14a";cx.shadowBlur=24;cx.fill()}cx.restore()}
  if(ba&&LV().rage&&bossHP()<BOSS_HP/2){const b=bossPos(t);cx.save();gring(b.x,b.y,70+6*Math.sin(now*10));cx.strokeStyle="rgba(255,60,40,.8)";cx.lineWidth=4;cx.shadowColor="#ff3c28";cx.shadowBlur=20;cx.stroke();cx.restore()}
  // Tico wird angegriffen: rot pulsierender Ring
  if(state&&now-ticoUnderAttack<.4&&!safeDone()){const T1=ticoPos(),pu=.5+.5*Math.sin(now*14);cx.save();gring(T1.x,T1.y,52+pu*8);cx.fillStyle="rgba(255,46,99,"+(.12+.12*pu)+")";cx.fill();cx.strokeStyle="#ff2e63";cx.lineWidth=3;cx.shadowColor="#ff2e63";cx.shadowBlur=16;cx.stroke();cx.restore()}
  towerShots=towerShots.filter(f=>now-f.t<.3);for(const f of towerShots){const k=(now-f.t)/.3,q=proj(f.x0+(f.x1-f.x0)*k,f.y0+(f.y1-f.y0)*k,4.5-3*k);cx.beginPath();cx.arc(q.x,q.y,f.big?8:6,0,7);cx.fillStyle=f.c||"#ff9fc2";cx.shadowColor=f.c||"#ff9fc2";cx.shadowBlur=10;cx.fill();cx.shadowBlur=0}
  if(state&&t>=0)for(const w of towers(t)){const q=proj(w.x,w.y,7.6+w.l*.9),inf=w.l>=5||w.p,f=inf?1:1-(t-w.t0)/w.L.life,bw=40,col="#"+w.L.col.toString(16).padStart(6,"0");
    rrect(q.x-bw/2,q.y,bw,15,7.5);cx.fillStyle="rgba(14,16,38,.78)";cx.fill();label("Lv"+w.l+(inf?" ∞":""),q.x,q.y+5,9,col,"center",900);rrect(q.x-bw/2+4,q.y+10,(bw-8)*f,3,1.5);cx.fillStyle=f<.25?"#ff5c7a":col;cx.fill()}
  castFx=castFx.filter(f=>now-f.t<.7);for(const f of castFx){const k=(now-f.t)/.7;if(f.r){cx.save();gring(f.x,f.y,f.r*(.3+.8*k));cx.strokeStyle=f.c;cx.globalAlpha=1-k;cx.lineWidth=8*(1-k)+1;cx.shadowColor=f.c;cx.shadowBlur=18;cx.stroke();cx.restore()}}
  // Namensschilder
  const tag=(x,y,c,txt,zz)=>{const p=proj(x,y,zz||0);cx.font="800 11px "+HF;const w=cx.measureText(txt).width+18;rrect(p.x-w/2,p.y+10,w,19,9.5);cx.fillStyle="rgba(14,16,38,.7)";cx.fill();
    cx.beginPath();cx.arc(p.x-w/2+9,p.y+19.5,3.5,0,7);cx.fillStyle=c;cx.fill();label(txt,p.x+4,p.y+20,11,"#fff")};
  const hpBar=(x,y,v,koF,prog,zz)=>{const p=proj(x,y,zz||0);const w=44;rrect(p.x-w/2,p.y+32,w,6,3);cx.fillStyle="rgba(0,0,0,.5)";cx.fill();
    if(koF){rrect(p.x-w/2,p.y+32,w*(prog||0),6,3);cx.fillStyle="#ffd84a";cx.fill();label("K.O.",p.x,p.y-38,13,"#ff6b85","center",900)}
    else{rrect(p.x-w/2,p.y+32,w*Math.max(0,v)/100,6,3);cx.fillStyle=v>50?"#4dff9a":v>25?"#ffd84a":"#ff4d6d";cx.fill()}};
  if(partnerOnline()){tag(their.x,their.y,COL[mk==="Tatjana"?"Riebal":"Tatjana"].fur,partnerName(),(their.z||0)/U);hpBar(their.x,their.y,their.hp??100,their.ko,0,(their.z||0)/U)}
  if(me){tag(mine.x,mine.y,COL[mk].fur,"Du · Lv"+clawLvl(),(mine.z||0)/U);hpBar(mine.x,mine.y,hp,ko,revive,(mine.z||0)/U);
    const bf=[];if(buff.claws>now)bf.push("🗡️");if(buff.bolt>now)bf.push("⚡");if(dash>now)bf.push("💨");if(bf.length){const p=proj(mine.x,mine.y,6);cx.font="16px system-ui";cx.textAlign="center";cx.fillText(bf.join(" "),p.x,p.y-30)}}
  // Panzer-Anzeige
  hpPips.forEach(o=>{const p=proj(o.p.x,o.p.y,4.5);for(let i=0;i<o.max;i++){cx.beginPath();cx.arc(p.x+(i-(o.max-1)/2)*9,p.y,3.2,0,7);cx.fillStyle=i<o.left?"#cfd6e6":"rgba(255,255,255,.2)";cx.fill()}});
  // Schleim-Schüsse
  shots.forEach(sh=>{const p=proj(sh.x,sh.y,1.5);cx.save();cx.shadowColor="#6dff5a";cx.shadowBlur=12;cx.beginPath();cx.arc(p.x,p.y,6,0,7);cx.fillStyle="#9dff7a";cx.fill();cx.restore()});
  // Boss-Stampfer-Warnung
  if(slam){const f=Math.min(1,(now-slam.t0)/1.1),b=bossPos(t);cx.save();cx.beginPath();for(let i=0;i<=32;i++){const a=i/32*Math.PI*2,q=proj(b.x+Math.cos(a)*(slam.r||120),b.y+Math.sin(a)*(slam.r||120),.2);i?cx.lineTo(q.x,q.y):cx.moveTo(q.x,q.y)}
    cx.fillStyle="rgba(255,40,80,"+(.12+.25*f)+")";cx.fill();cx.strokeStyle="rgba(255,90,120,"+(.5+.5*f)+")";cx.lineWidth=2+3*f;cx.stroke();cx.restore()}
  // Partikel
  parts.forEach(p=>{cx.globalAlpha=Math.max(0,Math.min(1,p.l));
    if(p.ring){const rr2=p.ring*(1.2-p.l*.4);cx.beginPath();for(let i=0;i<=32;i++){const a=i/32*Math.PI*2,q=proj(p.x+Math.cos(a)*rr2,p.y+Math.sin(a)*rr2,.4);i?cx.lineTo(q.x,q.y):cx.moveTo(q.x,q.y)}cx.strokeStyle="#8fe8ff";cx.lineWidth=5*p.l+1;cx.stroke();return}
    if(p.slash!==undefined){const q=proj(p.x,p.y,2);cx.save();cx.translate(q.x,q.y);cx.rotate(p.slash);cx.strokeStyle="#fff";cx.lineCap="round";for(let i=-1;i<=1;i++){cx.lineWidth=3;cx.beginPath();cx.moveTo(-16,i*7-8);cx.lineTo(16,i*7+8);cx.stroke()}cx.restore();return}
    if(p.conf){const sx=p.x/W*RW,sy=p.y/H*RH;cx.save();cx.translate(sx,sy);cx.rotate(p.r||0);cx.fillStyle=p.conf;cx.fillRect(-5,-3,10,6);cx.restore();return}
    const s=proj(p.x,p.y,p.dot?.3:3);
    if(p.dot){cx.fillStyle=p.dot;cx.beginPath();cx.arc(s.x,s.y,3*p.l+1,0,7);cx.fill()}
    else if(p.txt){cx.save();cx.shadowColor=p.hurt?"#ff2040":p.big?"#b58cff":"#ff3d7f";cx.shadowBlur=14;label(p.c,s.x,s.y,p.big?22:17,"#fff","center",900);cx.restore()}
    else{cx.font="20px system-ui";cx.textAlign="center";cx.fillText(p.c,s.x,s.y)}});cx.globalAlpha=1;
  // Warnpfeile am Rand
  offs.forEach(p=>{const s=proj(p.x,p.y,0),c=proj(CX,CY,0),x=Math.max(20,Math.min(RW-20,s.x)),y=Math.max(90,Math.min(RH-20,s.y)),a=Math.atan2(c.y-y,c.x-x);
    cx.save();cx.translate(x,y);cx.rotate(a);cx.globalAlpha=.65+.35*Math.sin(now*10);cx.shadowColor="#ff3d5a";cx.shadowBlur=10;cx.fillStyle="#ff4d6d";cx.beginPath();cx.moveTo(12,0);cx.lineTo(-8,-9);cx.lineTo(-3,0);cx.lineTo(-8,9);cx.fill();cx.restore()});cx.globalAlpha=1;
  // Gefahr-Vignette
  if(run&&h<=2){const g=cx.createRadialGradient(RW/2,RH/2,Math.min(RW,RH)*.35,RW/2,RH/2,Math.max(RW,RH)*.75);g.addColorStop(0,"rgba(255,40,80,0)");g.addColorStop(1,"rgba(255,40,80,"+(.28+.14*Math.sin(now*5))+")");cx.fillStyle=g;cx.fillRect(0,0,RW,RH)}
  // --- HUD oben ---
  const gs=document.getElementById("gSafe")||{},ST=gs.offsetHeight||0,SL=gs.offsetWidth>1?gs.offsetWidth:0,SR=(document.getElementById("gSafeR")||{}).offsetWidth||0;cx.save();cx.translate(SL,ST);RW-=SL+SR;
  const pad=12,cw=Math.min(132,RW*.34);
  // Herzen & Hunger (wie Minecraft)
  glass(pad,pad,cw,52);{const hs=Math.min(15,(cw-24)/10);cx.font=hs+"px system-ui";cx.textAlign="left";cx.textBaseline="middle";
    const row=(y,val,full,empty)=>{for(let k=0;k<10;k++){const x=pad+12+k*hs,v=val-k*2;cx.globalAlpha=.28;cx.fillText(empty,x,y);cx.globalAlpha=1;if(v>=2)cx.fillText(full,x,y);else if(v>=1){cx.save();cx.beginPath();cx.rect(x,y-hs,hs/2,hs*2);cx.clip();cx.fillText(full,x,y);cx.restore()}}};
    row(pad+16,Math.ceil(hp/5),"❤️","🖤");row(pad+37,food,"🍗","🦴")}
  // Ring: Fische
  const kills=myScore+(partnerOnline()?their.score:0),tcx=RW/2,tcy=pad+28,tr=26,nightNow=isNight(t),dn=dayOf(t),kf=t<0?0:nightNow?((t%DAYLEN)-NIGHT_AT)/(DAYLEN-NIGHT_AT):(t%DAYLEN)/NIGHT_AT;
  cx.save();cx.shadowColor="rgba(0,0,0,.35)";cx.shadowBlur=16;cx.beginPath();cx.arc(tcx,tcy,tr+6,0,7);cx.fillStyle="rgba(14,16,38,.62)";cx.fill();cx.restore();
  cx.beginPath();cx.arc(tcx,tcy,tr,0,7);cx.strokeStyle="rgba(255,255,255,.12)";cx.lineWidth=4;cx.stroke();
  cx.beginPath();cx.arc(tcx,tcy,tr,-Math.PI/2,-Math.PI/2+Math.PI*2*kf);cx.strokeStyle=nightNow?"#9a7bff":"#ffd35a";cx.lineCap="round";cx.lineWidth=4;cx.stroke();cx.lineCap="butt";
  label(nightNow?"🌙":"☀️",tcx,tcy-5,14,"#fff","center",900);label((nightNow?"Nacht ":"Tag ")+dn,tcx,tcy+11,9,"rgba(255,255,255,.8)","center",800);
  // Punkte + Team
  glass(RW-pad-cw,pad,cw,52);label("RATTEN",RW-pad-cw+14,pad+16,10,"rgba(255,255,255,.6)","left",800,1.5);
  label(String(myScore+their.score),RW-pad-14,pad+16,15,"#fff","right",900);
  const on2=partnerOnline();cx.beginPath();cx.arc(RW-pad-cw+18,pad+36,4,0,7);cx.fillStyle=on2?"#4dff9a":"#ffb84d";cx.fill();
  label(on2?"Team komplett":"Warte auf Partner",RW-pad-cw+28,pad+36.5,11,on2?"rgba(255,255,255,.85)":"#ffcf8a","left",700);
  // Mini-Boss-Leiste
  // Boss-Leisten (kompakt; im Querformat rechts als Spalte)
  const LSB=RW>RH,bars=[];if(ma)bars.push({n:"🛡 PANZERKOLOSS",c:"#cfd6e6",f:mbHP()/MB_HP,fc:"#9aa8c8"});if(ba)bars.push({n:"👑 RATTENKÖNIG",c:"#ffcf6b",f:bossHP()/BOSS_HP,fc:"#ff2e63",g:1});
  els.forEach(E=>{const B=EBT[E.ty];bars.push({n:B.ico+" "+B.n.toUpperCase(),c:B.c,f:ebHP(E.k,t)/ebMax(E.k),fc:ebShield(E.k,t)?"#ffe7a8":B.c})});
  bars.forEach((B,j)=>{const BW=LSB?196:Math.min(280,RW-2*pad-52),bx=LSB?RW-pad-58-BW:pad,by=LSB?pad+104+j*30:pad+66+j*30;glass(bx,by,BW,26,12);
    label(B.n,bx+10,by+13,9,B.c,"left",800,.8);const x0=bx+BW*.5,wd=BW*.5-10;rrect(x0,by+10,wd,7,3.5);cx.fillStyle="rgba(255,255,255,.12)";cx.fill();
    if(B.f>0){rrect(x0,by+10,wd*Math.min(1,B.f),7,3.5);if(B.g){const g=cx.createLinearGradient(x0,0,x0+wd,0);g.addColorStop(0,"#ff2e63");g.addColorStop(1,"#ffb14a");cx.fillStyle=g}else cx.fillStyle=B.fc;cx.fill()}});
  // Ziele + Pfeil zum sicheren Haus
  if(state&&t>=0&&!ended){const by=LSB?pad+66:pad+66+bars.length*30,ok="✅",no="⬜";const OW=Math.min(420,RW-2*pad-52),ox0=RW>RH?(RW-OW)/2:pad;glass(ox0,by,OW,30,14);
    const gA=ARENAS.map((A,i)=>i).filter(i=>ARENAS[i].k==="g"),gD=gA.filter(i=>arenaDone(i)).length,bA=ARENAS.map((A,i)=>i).filter(i=>/b[12]/.test(ARENAS[i].k)),bD=bA.filter(i=>arenaDone(i)).length;
    const nxt=t<mbAt()?"Koloss: Nacht 3":t<ebAt(0)?"Boss: Nacht 5":!bossDead?"👑 König: Nacht 7":"";
    const tx="🪵"+inv.wood+"  🪨"+inv.stone+"  🫐"+inv.berry+"  💎"+inv.crystal+(nxt?"   ·   "+nxt:"");
    label(tx,ox0+OW/2,by+15.5,OW<300?10.5:11.5,"#fff","center",800);
    cx.restore();cx.save();
    const pointTo=(wx,wy,col,ico)=>{const q=proj(wx,wy,1,true),m=24;if(!q.b&&q.x>m&&q.x<RW-m&&q.y>by+ST+40&&q.y<RH-90)return;const c0={x:RW/2,y:RH/2},ang=Math.atan2(q.y-c0.y,q.x-c0.x);
      const ex=Math.max(m,Math.min(RW-m,c0.x+Math.cos(ang)*RW)),ey=Math.max(by+ST+50,Math.min(RH-100,c0.y+Math.sin(ang)*RH));
      cx.save();cx.translate(ex,ey);cx.rotate(ang);cx.beginPath();cx.moveTo(14,0);cx.lineTo(-6,-10);cx.lineTo(-6,10);cx.closePath();cx.fillStyle=col;cx.shadowColor=col;cx.shadowBlur=10;cx.fill();cx.restore();label(ico,ex-Math.cos(ang)*20,ey-Math.sin(ang)*20,14,"#fff")};
    {let bi=-1,bdd=1e9;ARENAS.forEach((A,i)=>{if(A.k!=="g"||arenaDone(i))return;const d=Math.hypot(A.x-mine.x,A.y-mine.y);if(d<bdd&&d>A.r){bdd=d;bi=i}});if(bi>=0)pointTo(ARENAS[bi].x,ARENAS[bi].y,"#ff4d6d","⚔️");
      ARENAS.forEach((A,i)=>{if(A.k==="g"||arenaDone(i)||arLocked(i)||arAt(i)!==null)return;pointTo(A.x,A.y,A.k==="b3"?"#ffcf40":"#b36bff",A.k==="b3"?"👑":"👹")})}
    if(!safeDone()){const hz=housePos();if(carrying&&!proj(hz.x,hz.y,1).b){const a0=proj(mine.x,mine.y,1),a1=proj(hz.x,hz.y,1);cx.setLineDash([8,8]);cx.lineDashOffset=-now*30;cx.strokeStyle="rgba(255,210,122,.8)";cx.lineWidth=3;cx.beginPath();cx.moveTo(a0.x,a0.y);cx.lineTo(a1.x,a1.y);cx.stroke();cx.setLineDash([])}
      pointTo(hz.x,hz.y,"#ffd27a","🏠");if(!carrying&&!TP.c)pointTo(TP.x,TP.y,now-ticoUnderAttack<.4?"#ff2e63":"#ff8fb8","🐱")}
    if(ma){const q=mbPos(t);pointTo(q.x,q.y,"#9aa8c8","🛡")}
    if(ba)pointTo(bp.x,bp.y,"#ff2e63","👑");for(const E of els)pointTo(E.b.x,E.b.y,EBT[E.ty].c,EBT[E.ty].ico);
    // Mini-Karte
    const LS=RW>RH,MW=84,MH=MW*H/W,mx=pad,my=LS?pad+62:by+40;cx.globalAlpha=.9;rrect(mx-3,my-3,MW+6,MH+6,8);cx.fillStyle="rgba(14,16,38,.6)";cx.fill();rrect(mx,my,MW,MH,6);cx.fillStyle="rgba(63,143,94,.45)";cx.fill();
    const mp=(x,y,c,r0)=>{cx.beginPath();cx.arc(mx+x/W*MW,my+y/H*MH,r0,0,7);cx.fillStyle=c;cx.fill()};
    for(const rt of rats)if(rt.x!==null&&!rt.gone&&ratActive(rt,t))mp(rt.x,rt.y,"rgba(255,90,90,.75)",1.2);
    for(let k=0;k<SV()&&k<SAFE_N;k++){const hk=housePos(k);mp(hk.x,hk.y,"#7dffb0",2.6)}if(!safeDone()){const hz=housePos();mp(hz.x,hz.y,"#ffd27a",3.8)}
    for(const w of towers(t))mp(w.x,w.y,"#ff9fc2",2)
    cx.fillStyle="rgba(20,18,40,.55)";for(const o of OBS)if(o.k==="b")cx.fillRect(mx+o.x/W*MW,my+o.y/H*MH,o.w/W*MW,o.h/H*MH);
    ARENAS.forEach((A,i)=>{if(arenaDone(i))return;mp(A.x,A.y,arLocked(i)?"#777799":A.k==="g"?"#ff4d6d":A.k==="b3"?"#ffcf40":"#b36bff",A.k==="g"?2.4:3.4)});
    FISH.forEach((f,i)=>{if(!(state.fi&&state.fi[i]))mp(f.x,f.y,"#ffd35a",1.2)});if(partnerOnline())mp(their.x,their.y,"#c79bff",2.6);mp(mine.x,mine.y,"#fff",2.6);
    if(ma){const q=mbPos(t);mp(q.x,q.y,"#9aa8c8",3.5)}if(ba)mp(bp.x,bp.y,"#ff2e63",4);for(const E of els)mp(E.b.x,E.b.y,EBT[E.ty].c,3.5);cx.globalAlpha=1;
    let cy2=my+MH+10;
    for(const a of activeUp){const u=UPG[a.k],f=Math.max(0,(a.until-t)/UPG_LIFE);rrect(mx,cy2,MW,26,9);cx.fillStyle="rgba(14,16,38,.72)";cx.fill();
      rrect(mx+3,cy2+21,(MW-6)*f,3,1.5);cx.fillStyle=f<.2?"#ff5c7a":"#8fe8ff";cx.fill();label(u.e,mx+13,cy2+11.5,13,"#fff");label(Math.ceil(a.until-t)+"s",mx+MW-8,cy2+11.5,11,f<.2?"#ff8fa3":"#fff","right",800);cy2+=31}
    cx.restore();cx.save();cx.translate(SL,ST)}
  // Schild-Anzeige
  if(shieldOn()){const p0=proj(TP.x,TP.y,9);cx.restore();cx.save();label("🛡️ Schild",p0.x,p0.y,12,"#ffd35a","center",900);cx.restore();cx.save();cx.translate(SL,ST)}
  // Boss-Leiste
  if(ba){
    const bs=proj(bp.x,bp.y,8);cx.restore();cx.save();
    const tt=team?"ANGRIFF!":"Nur zu zweit!";cx.font="800 12px "+HF;const tw=cx.measureText(tt).width+22;rrect(bs.x-tw/2,bs.y-22,tw,22,11);cx.fillStyle=team?"rgba(31,207,122,.9)":"rgba(70,180,255,.85)";cx.fill();label(tt,bs.x,bs.y-10.5,12,"#fff")}
  cx.restore();
  if(now-ticoHurt<.5){const k=(now-ticoHurt)/.5,g=cx.createRadialGradient(RW/2,RH/2,Math.min(RW,RH)*.3,RW/2,RH/2,Math.max(RW,RH)*.75);g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(1,"#ff2e63");cx.globalAlpha=(1-k)*.7;cx.fillStyle=g;cx.fillRect(0,0,RW,RH);cx.globalAlpha=1}
  for(const f of castFx){const k=(now-f.t)/.7;if(k>.5)continue;const g=cx.createRadialGradient(RW/2,RH/2,Math.min(RW,RH)*.35,RW/2,RH/2,Math.max(RW,RH)*.75);g.addColorStop(0,"rgba(0,0,0,0)");g.addColorStop(1,f.c);cx.globalAlpha=(.5-k)*.9;cx.fillStyle=g;cx.fillRect(0,0,RW,RH);cx.globalAlpha=1}
  // Countdown / Banner
  const mid=RH*.34;
  if(state&&t<0&&t>-4){const n=Math.ceil(-t),f=-t-Math.floor(-t);cx.save();cx.globalAlpha=Math.min(1,f*2.5);cx.translate(RW/2,mid);const sc=.8+f*.5;cx.scale(sc,sc);
    cx.shadowColor="#8fe8ff";cx.shadowBlur=30;label(String(n),0,0,84,"#fff","center",900);cx.restore()}
  if(banner){const al=Math.min(1,banner.l*2.2),txt=banner.txt.replace(/[^\wäöüÄÖÜß!? ]/g,"").trim()||banner.txt,bwid=Math.min(RW-40,300);cx.globalAlpha=al;
    glass(RW/2-bwid/2,mid-30,bwid,60,18);const g=cx.createLinearGradient(RW/2-bwid/2,0,RW/2+bwid/2,0);g.addColorStop(0,banner.boss?"#ff2e63":"#8fe8ff");g.addColorStop(1,banner.boss?"#ffb14a":"#c08bff");
    rrect(RW/2-bwid/2+18,mid+20,bwid-36,3,1.5);cx.fillStyle=g;cx.fill();cx.font="900 24px "+HF;const fs=Math.max(13,Math.min(24,24*(bwid-36)/(cx.measureText(txt).width+1)));label(txt,RW/2,mid-2,fs,"#fff","center",900,1);cx.globalAlpha=1}
}

if(/debug/.test(location.search))window.__g={their,mine,get state(){return state},killAll(){rats.forEach(r=>localKills[r.id]=1)},bossPos:()=>bossPos(gameTime()),bossHP:()=>bossHP(),get hp(){return hp},set hp(v){hp=v},get ko(){return ko},useSkill,
  sim(t,lv){state={seed:7,start:Date.now()-t*1000,by:'',host:PID,lvl:lv||1,bl:{},hv:{},ar:{},fi:{},eb:{},eh:{},mbAt:0,bossAt:0,tw:{},bh:{},pk:{},td:{},bd:0,sh:{},mb:{},mbx:0,saved:0,sm:0,tico:{x:CX,y:CY,c:""}};kills={};applyLevel();rebuildBlocks();inv={wood:20,stone:20,berry:0,crystal:3};dawnDone={};arSpawned={};arDoneFx={};BS={};rats=makeRats(7);pickups=makePickups(7);resetFighter();myEh={};localKills={};rats.forEach(r=>{if(r.s<t-6)localKills[r.id]=1});ended=false;bossDead=false;mbDead=false;lastHearts=HEARTS;beeped=-2;wave=1;upgIdx=UPG_T.filter(x=>x<=t).length;$('gEnd').classList.remove('on');$('gLobby').classList.remove('on')},
  get ult(){return ult},set ult(v){ult=v},toggleCarry,pickUpgrade,openUpgrade:()=>openUpgrade(performance.now()/1000),get carrying(){return carrying},ticoPos,get state(){return state},setScore(n){myScore=n},set bones(v){bones=v},get bones(){return bones},buildTower,get activeUp(){return activeUp},housePos:()=>housePos(),OBS,arenas:ARENAS,place:()=>placeBlock(),mineA:()=>mineAct(),set dir(v){dirs.me=v},get inv(){return inv},blocksN:()=>Object.values(state.bl||{}).filter(Boolean).length,RES,ratsN:()=>rats.filter(r=>ratActive(r,gameTime())).length,OBS,jump(){jumpQ=1},dash(){dashQ=1},set yaw(v){camYaw=v},get onG(){return onGround},get poison(){return poison},get bolts(){return bolts},ebHP:(i)=>ebHP(i,gameTime()),pull:()=>{const T0=ticoPos(),t=gameTime();rats.filter(r=>r.x!==null&&!r.gone&&!isKilled(r.id)&&r.s<=t).slice(0,4).forEach((r,i)=>{r.x=T0.x+Math.cos(i*1.6)*45;r.y=T0.y+Math.sin(i*1.6)*45})},dbg:()=>{const T0=ticoPos(),t=gameTime();return rats.filter(r=>r.x!==null&&!r.gone&&!isKilled(r.id)&&r.s<=t).map(r=>[r.id,r.ty,Math.round(Math.hypot(r.x-T0.x,r.y-T0.y)),r.bite===undefined?null:+(t-r.bite).toFixed(1)]).sort((a,b)=>a[2]-b[2]).slice(0,6)},get myScore(){return myScore},gt:()=>gameTime(),paused:()=>pausedNow,get bossDead(){return bossDead},get ended(){return ended}};
/* ---------- Start ---------- */
function init(){cv=$("gCanvas");if(!cv)return;cx=cv.getContext("2d");setup3d();
  const go=e=>{e.preventDefault();audio();const p=toWorld(e);mine.tx=p.x;mine.ty=p.y};
  // Joystick: linke Bildschirmhälfte = Steuerkreuz (taucht unter dem Finger auf), rechts tippen = hinlaufen
  const J=$("gJoy"),JR=46;
  const joyAt=(x,y)=>{J.style.left=(x-56)+"px";J.style.top=(y-56)+"px";J.style.bottom="auto"};
  const joyHome=()=>{J.style.left="";J.style.top="";J.style.bottom="";J.querySelector("i").style.transform=""};
  const joyMove=e=>{const q=toLocal(e.clientX,e.clientY),dx=q.x-joy.x0,dy=q.y-joy.y0,L=Math.hypot(dx,dy),k=L>JR?JR/L:1;J.querySelector("i").style.transform="translate("+dx*k+"px,"+dy*k+"px)";const m=Math.min(1,L/JR);joy.vx=L?dx/L:0;joy.vy=L?dy/L:0;joy.m=m<.18?0:m};
  cv.addEventListener("pointerdown",e=>{cv.setPointerCapture?.(e.pointerId);audio();tryLand();const r=cv.getBoundingClientRect();
    const q=toLocal(e.clientX,e.clientY);if(!joy.id&&q.x<cv.clientWidth*.5){joy={id:e.pointerId,x0:q.x,y0:q.y,vx:0,vy:0,m:0};joyAt(q.x,q.y);J.classList.add("act");e.preventDefault();return}
    // rechte Hälfte: wischen = Kamera drehen
    e.preventDefault();camDrag={id:e.pointerId,x:q.x,y:q.y}});
  cv.addEventListener("pointermove",e=>{if(joy.id===e.pointerId){e.preventDefault();joyMove(e);return}
    if(camDrag&&camDrag.id===e.pointerId){e.preventDefault();const q=toLocal(e.clientX,e.clientY);camYaw-=(q.x-camDrag.x)*.0085;camDrag.x=q.x;camDrag.y=q.y;camDragT=performance.now()/1000}});
  const joyEnd=e=>{if(camDrag&&camDrag.id===e.pointerId){camDrag=null;return}if(joy.id!==e.pointerId)return;joy={id:0,vx:0,vy:0,m:0};J.classList.remove("act");joyHome();mine.tx=mine.x;mine.ty=mine.y};
  cv.addEventListener("pointerup",joyEnd);cv.addEventListener("pointercancel",joyEnd);
  // Tastatur (PC): WASD / Pfeile
  const keys={};addEventListener("keydown",e=>{if(!open)return;const k=e.key.toLowerCase();if(!keys[k]){if(k===" "){jumpQ=1;e.preventDefault()}if(k==="shift")dashQ=1;if(k==="f")placeBlock();if(k==="r")mineAct();if(k==="e"&&0)eat();if(k==="x")eat();if(k==="c"){renderCraft();$("gCraft").classList.toggle("on")}if(/^[1-6]$/.test(k)){const ty=BORD[+k-1];selB=selB===ty?null:ty;updHot()}if(k==="q")camYaw+=.35;if(k==="e")camYaw-=.35}keys[k]=1});addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=0});
  setInterval(()=>{if(!open||joy.id)return;const x=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),y=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);if(x||y){const L=Math.hypot(x,y);joy.kx=x/L;joy.ky=y/L;joy.km=1}else if(joy.km){joy.km=0;mine.tx=mine.x;mine.ty=mine.y}},30);
  $("gLvls").addEventListener("click",e=>{const b=e.target.closest("[data-lv]");if(!b||b.disabled)return;pickLvl=+b.dataset.lv;try{localStorage.setItem("rt_tico_pick",String(pickLvl))}catch(_){}renderLvls()});
  $("gOpen").onclick=openGame;$("gClose").onclick=closeGame;
  $("gStart").onclick=startGame;
  $("gCreate").onclick=()=>joinRoom(String(100+Math.floor(Math.random()*900)));
  $("gJoin").onclick=()=>joinRoom($("gCode").value);$("gCode").onkeydown=e=>{if(e.key==="Enter")joinRoom($("gCode").value)};
  $("gLeave").onclick=leaveRoom;
  $("gShare").onclick=async()=>{const t="Komm in meine Tico-Lobby! Code: "+room;try{if(navigator.share)await navigator.share({text:t});else{await navigator.clipboard.writeText(room);lobbyMsg("Code kopiert 📋")}}catch{}};$("gAgain").onclick=startGame;$("gBack").onclick=()=>{renderLvls();$("gEnd").classList.remove("on");updLobby()};
  $("gBuild").addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();audio();buildTower()});
  $("gCarry").addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();audio();toggleCarry()});
  $("gUpList").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-up]");if(!b)return;e.preventDefault();e.stopPropagation();pickUpgrade(+b.dataset.up)});
  const act=(id,fn)=>{const b=$(id);b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();audio();fn();b.classList.remove("cast");void b.offsetWidth;b.classList.add("cast")});b.addEventListener("contextmenu",e=>e.preventDefault())};
  act("gJump",()=>{jumpQ=1});act("gDash",()=>{dashQ=1});act("gMine",()=>mineAct());act("gPut",()=>placeBlock());act("gEat",()=>eat());act("gCraftB",()=>{renderCraft();$("gCraft").classList.toggle("on")});
  $("gCraft").addEventListener("pointerdown",e=>{e.stopPropagation();const b=e.target.closest("[data-cr]");if(b)craft(b.dataset.cr);else if(e.target.closest("#gCraftX"))$("gCraft").classList.remove("on")});
  document.querySelectorAll("#gHot [data-b]").forEach(b=>b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();audio();selB=selB===b.dataset.b?null:b.dataset.b;tone(700,700,.04,"square",.05);updHot();if(selB)banner={txt:BT[selB].e+" "+BT[selB].n+" – ＋ zum Setzen",l:1}}));
  document.querySelectorAll("#gSkills [data-sk]").forEach(b=>{b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();audio();startAim(b,e)});
    b.addEventListener("pointermove",e=>{e.preventDefault();moveAim(e)});b.addEventListener("pointerup",e=>{e.preventDefault();e.stopPropagation();endAim(true)});b.addEventListener("pointercancel",()=>endAim(false));b.addEventListener("contextmenu",e=>e.preventDefault())});
  $("gMute").onclick=()=>{muted=!muted;$("gMute").textContent=muted?"🔇":"🔊"};
  addEventListener("resize",()=>{if(open){applyRot();resize()}});addEventListener("orientationchange",()=>setTimeout(()=>{if(open){applyRot();resize()}},250));
  setInterval(()=>open&&updLobby(),1500)}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",init):init();
})();
