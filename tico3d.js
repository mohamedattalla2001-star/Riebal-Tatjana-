/* Tico in 3D – weiß, getigerte Kappe + Ohren, rosa Nase, grüne Augen, Ringelschwanz */
window.makeTico3D=function(T,pose){
  pose=pose||"sit";
  const gm=new T.DataTexture(new Uint8Array([95,175,255]),3,1,T.RedFormat);gm.minFilter=gm.magFilter=T.NearestFilter;gm.needsUpdate=true;
  const M=(c,o)=>new T.MeshToonMaterial(Object.assign({color:c,gradientMap:gm},o||{}));
  // Tiger-Muster als Textur
  function tabby(rings){const c=document.createElement("canvas");c.width=256;c.height=256;const x=c.getContext("2d");
    x.fillStyle="#6e6155";x.fillRect(0,0,256,256);
    for(let i=0;i<14;i++){x.fillStyle=i%2?"#2f2721":"#4f443a";const y=i*19+((i*7)%9);x.beginPath();
      for(let k=0;k<=256;k+=16){x.lineTo(k,y+Math.sin(k*.05+i)*5)}for(let k=256;k>=0;k-=16){x.lineTo(k,y+8+Math.sin(k*.06+i)*4)}x.fill()}
    for(let i=0;i<400;i++){x.fillStyle=Math.random()<.5?"#a8987f55":"#2e261f44";x.fillRect(Math.random()*256,Math.random()*256,2,6)}
    const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;if(rings){t.rotation=Math.PI/2;t.repeat.set(1,1)}return t}
  function ringTex(){const c=document.createElement("canvas");c.width=256;c.height=32;const x=c.getContext("2d");
    for(let i=0;i<8;i++){x.fillStyle=i%2?"#2a221d":"#6e6152";x.fillRect(i*32,0,32,32)}
    x.fillStyle="#1f1915";x.fillRect(224,0,32,32);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;return t}
  const WH=M(0xffffff),TAB=M(0xffffff,{map:tabby()}),PINK=M(0xffb6c6),NOSE=M(0xff9fb4),DARK=M(0x231a17),GREEN=M(0x6f8f3a);
  const S=(r,m,sx,sy,sz)=>{const o=new T.Mesh(new T.SphereGeometry(r,32,24),m);o.scale.set(sx||1,sy||1,sz||1);o.castShadow=true;return o};
  const g=new T.Group(),body=new T.Group(),head=new T.Group();g.add(body);
  // ---------- Kopf ----------
  head.add(S(1.5,WH,1.12,1,1));
  // getigerte Kappe (obere Kopfhälfte, Mitte vorne frei wie bei Tico)
  const cap=new T.Mesh(new T.SphereGeometry(1.52,32,24,0,Math.PI*2,0,Math.PI*.42),TAB);cap.scale.set(1.12,1,1);cap.rotation.x=-.22;cap.castShadow=true;head.add(cap);
  // weißer Streifen auf der Stirn
  const blaze=new T.Mesh(new T.SphereGeometry(1.535,16,12,-.25,.5,Math.PI*.18,Math.PI*.3),WH);blaze.scale.set(1.12,1,1);blaze.rotation.set(-.22,-Math.PI/2,0);head.add(blaze);
  // Flecken über den Augen
  for(const s of [-1,1]){const p=S(.42,TAB,1.3,.7,.5);p.position.set(s*.72,.52,1.18);p.rotation.z=s*.35;head.add(p)}
  // Ohren
  for(const s of [-1,1]){const e=new T.Mesh(new T.ConeGeometry(.62,1.3,4),TAB);e.position.set(s*1.0,1.38,.0);e.rotation.set(0,s*.6,-s*.32);e.castShadow=true;head.add(e);
    const i=new T.Mesh(new T.ConeGeometry(.36,.85,4),PINK);i.position.set(s*.97,1.28,.24);i.rotation.set(0,s*.6,-s*.32);head.add(i)}
  // Augen (grün)
  const eyes=[];for(const s of [-1,1]){const eg=new T.Group();eg.position.set(s*.55,.1,1.3);
    const iris=S(.34,GREEN,1,1.12,.5);eg.add(iris);const pup=S(.2,DARK,1,1.3,.5);pup.position.z=.08;eg.add(pup);
    const hl=S(.07,WH);hl.position.set(.08,.12,.2);eg.add(hl);const hl2=S(.035,WH);hl2.position.set(-.07,-.06,.2);eg.add(hl2);
    const lid=new T.Mesh(new T.TorusGeometry(.22,.04,6,12,Math.PI),DARK);lid.position.z=.12;lid.rotation.z=Math.PI;lid.visible=false;eg.add(lid);
    eg.userData.lid=lid;eg.userData.open=[iris,pup,hl,hl2];head.add(eg);eyes.push(eg)}
  // Schnauze + Nase + Mund
  const muz=S(.5,WH,1.25,.8,.7);muz.position.set(0,-.38,1.22);head.add(muz);
  const nose=S(.13,NOSE,1.4,.9,.8);nose.position.set(0,-.18,1.62);head.add(nose);
  const mouth=new T.Group();for(const s of [-1,1]){const m=new T.Mesh(new T.TorusGeometry(.1,.025,6,10,Math.PI),M(0x7a4a55));m.position.set(s*.1,-.36,1.6);m.rotation.z=Math.PI;mouth.add(m)}head.add(mouth);
  const tongue=S(.08,M(0xff7d98),1,.6,.6);tongue.position.set(0,-.48,1.6);tongue.visible=false;head.add(tongue);
  for(const s of [-1,1]){const b=S(.2,M(0xffb3c6),1.4,.7,.4);b.position.set(s*.92,-.3,1.18);head.add(b)}
  // Schnurrhaare
  for(const s of [-1,1])for(let k=0;k<3;k++){const w=new T.Mesh(new T.CylinderGeometry(.012,.012,1.1,4),M(0xdddddd));w.position.set(s*1.05,-.32+k*.08,1.25);w.rotation.z=Math.PI/2+s*(k-1)*.15;head.add(w)}
  // ---------- Körper ----------
  const torso=S(1.25,WH,1,1.1,1);torso.position.y=1.2;body.add(torso);
  const back=S(.5,TAB,1.3,.6,.8);back.position.set(.55,2.0,-.55);back.rotation.z=-.4;body.add(back);
  const paws=[];
  function leg(x,y,z,len,rx,rz){const l=new T.Group();l.position.set(x,y,z);const c=new T.Mesh(new T.CapsuleGeometry(.3,len,6,12),WH);c.position.y=-len/2;c.castShadow=true;l.add(c);
    const p=S(.34,WH,1,.75,1.2);p.position.set(0,-len-.05,.1);l.add(p);const pad=S(.12,PINK,1,.6,.6);pad.position.set(0,-len-.08,.45);l.add(pad);l.rotation.set(rx||0,0,rz||0);body.add(l);return l}
  // Schwanz (Ringel)
  const tailPts=[new T.Vector3(0,.6,-1.1),new T.Vector3(.5,.4,-2),new T.Vector3(1.6,.5,-2.2),new T.Vector3(2.3,1.2,-1.6)];
  function tail(pts){const tube=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.24,10),M(0xffffff,{map:ringTex()}));tube.castShadow=true;return tube}
  head.position.set(0,3.2,.25);body.add(head);
  let tl;
  if(pose==="sit"||pose==="wave"||pose==="peek"){
    paws.push(leg(-.5,1.1,.75,.9,0,.05),leg(.5,1.1,.75,.9,0,-.05));
    for(const s of [-1,1]){const h=S(.62,WH,1,.8,1.3);h.position.set(s*.85,.45,0);body.add(h);const f=S(.32,WH,1,.6,1.3);f.position.set(s*.85,.12,.75);body.add(f)}
    tl=tail([new T.Vector3(0,.4,-1),new T.Vector3(1,.25,-1.2),new T.Vector3(1.7,.3,-.2),new T.Vector3(1.5,.35,.8)]);body.add(tl);
    if(pose==="wave"){paws[1].position.set(.75,2.0,.6);paws[1].rotation.set(-.6,0,-2.4);head.rotation.z=.12;tongue.visible=false}
  }else if(pose==="back"){// auf dem Rücken, Bauch nach oben, Pfoten in der Luft
    torso.scale.set(1,.85,1.5);torso.position.set(0,.95,0);back.visible=false;
    const belly=S(.9,WH,1,.5,1.3);belly.position.set(0,1.75,.1);body.add(belly);
    for(const [x,z,y] of [[-.75,1.2,2.3],[.8,1.0,2.0]]){const a=new T.Mesh(new T.CapsuleGeometry(.28,.8,6,12),WH);a.position.set(x,y-.4,z);a.rotation.set(.5,0,x>0?-.5:.5);a.castShadow=true;body.add(a);
      const pw=S(.34,WH);pw.position.set(x*1.25,y+.15,z+.2);body.add(pw);const pd=S(.16,PINK,1,.4,1);pd.position.set(x*1.25,y+.45,z+.2);body.add(pd);paws.push(pw)}
    for(const x of [-.8,.8]){const a=new T.Mesh(new T.CapsuleGeometry(.3,1,6,12),WH);a.position.set(x*1.1,.9,-1.6);a.rotation.set(-1.1,0,x>0?-.4:.4);a.castShadow=true;body.add(a);
      const pw=S(.36,WH,1,.8,1.2);pw.position.set(x*1.35,1.6,-2.1);body.add(pw)}
    tl=tail([new T.Vector3(.4,.5,-1.6),new T.Vector3(1.4,.3,-1.9),new T.Vector3(2.2,.3,-1.2),new T.Vector3(2.6,.4,-.2)]);body.add(tl);
    head.position.set(0,1.15,2.1);head.rotation.set(-1.15,0,.35);tongue.visible=true;
  }else if(pose==="sleep"||pose==="hurt"){// eingerollt
    torso.scale.set(1.5,.8,1.05);torso.position.set(.6,.85,0);back.position.set(1.1,1.5,-.3);
    for(const s of [-1,1]){const f=S(.34,WH,1.4,.6,1);f.position.set(-.4+s*.3,.25,1.1);body.add(f)}
    tl=tail([new T.Vector3(2.2,.5,-.3),new T.Vector3(2.4,.4,.8),new T.Vector3(1.4,.35,1.5),new T.Vector3(.2,.35,1.6)]);body.add(tl);
    head.position.set(-1.1,1.35,.6);head.scale.setScalar(.92);head.rotation.set(.15,.35,.2);
    eyes.forEach(e=>{e.userData.open.forEach(o=>o.visible=false);e.userData.lid.visible=true;e.userData.lid.rotation.z=0});
    if(pose==="hurt"){const band=new T.Mesh(new T.BoxGeometry(1.1,.34,.14),M(0xffd9b5));band.position.set(-.5,.95,1.05);band.rotation.set(-.3,0,.5);head.add(band);const dot=new T.Mesh(new T.BoxGeometry(.3,.3,.16),M(0xf2b48a));dot.position.copy(band.position);dot.rotation.copy(band.rotation);head.add(dot);
      for(const c of [[-.25,0],[.25,0]]){}}
  }
  if(pose==="peek"){body.children.forEach(c=>{if(c!==head)c.visible=false});for(const x of [-.75,.75]){const pw=S(.42,WH,1.1,.75,1.2);pw.position.set(x,2.05,1.1);body.add(pw);for(const k of [-.15,0,.15]){const t=S(.07,M(0xe8e0e0));t.position.set(x+k,2.15,1.6);body.add(t)}}}
  // Comic-Umriss (damit Tico auch auf Weiß gut aussieht)
  const OL=new T.MeshBasicMaterial({color:0x1d1a1a,side:T.BackSide}),list=[];
  g.traverse(o=>{if(o.isMesh&&o.visible&&o.geometry&&!o.userData.noOl){const p=o.geometry.parameters||{};const r=p.radius||p.radiusBottom||1;if(r>.15&&o.geometry.type!=="TubeGeometry"&&o.geometry.type!=="TorusGeometry")list.push(o)}});
  list.forEach(o=>{const ol=new T.Mesh(o.geometry,OL);ol.scale.setScalar(1.045);ol.userData.noOl=true;o.add(ol)});
  if(tl&&tl.visible){const ol=new T.Mesh(new T.TubeGeometry(tl.geometry.parameters.path,24,.29,10),OL);tl.parent.add(ol)}
  g.userData={head,eyes,tail:tl,body,tongue,paws};
  return g};
