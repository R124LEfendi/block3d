import {Avatar} from "../avatar/build";
import * as T from "three";
import {vfx} from "../vfx";
vfx.add("episode05",p=>{
 const object=new T.Group();
 const steel="#536785", ink="#111a32", ivory="#fff8e7", gold="#ffbf18";
 function part(geo:T.BufferGeometry,c:string,x:number,y:number,z:number){
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,roughness:.65,side:T.DoubleSide}));
  object.add(m);m.castShadow=m.receiveShadow=true;m.position.set(x,y,z);return m;
 }
 const box=(c:string,x:number,y:number,z:number,w:number,h:number,d:number)=>part(new T.BoxGeometry(w,h,d),c,x,y,z);
 box("#24354b",0,-.1,0,100,.2,100);
 if(!p.depth06||!p.locker)box(ink,0,5,-.65,100,36,1);
 const n=Number(p.line);
 function label(text:string,x:number,y:number,z:number,w:number,h:number,color=ivory){
  const c=document.createElement('canvas');c.width=512;c.height=128;
  const ctx=c.getContext('2d')!;ctx.fillStyle=ink;ctx.fillRect(0,0,512,128);
  ctx.fillStyle=color;ctx.font='bold 94px monospace';ctx.textAlign='center';ctx.fillText(text,256,97,480);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));m.position.set(x,y,z);object.add(m);
 }
 for(const x of [-6,0,6])box(ivory,x,7.3,.3,4.9,.11,.2);
 if(p.depth06 && !p.prop && !p.riders){
  const edge=p.locker?12:11;
  box('#35405a',0,11,16,edge*2,.4,33);
  for(const sign of [-1,1]){
   box('#466278',sign*edge,5.4,16,.26,11,33);
   for(let j=0;j<7;j++){
    const z=2.45+j*4.8;
    box(ink,sign*(edge-.2),5,z,.24,5.5,4.45);
    box(p.locker?'#538989':'#284667',sign*(edge-.37),5,z,.12,5.1,4.05);
    box(ivory,sign*(edge-.49),5,z,.1,5.1,.1);
    box('#e49e42',sign*(edge-.65),1.8,z,.15,.15,4.8);
    if(p.locker)box(steel,sign*(edge-1),1,z,1.75,.55,4.4);
    if(p.locker)box(ink,sign*(edge-1),.52,z,.3,1,.45);
    box(steel,0,10.5,z,edge*2,.38,.3);
    box(ivory,sign*4.1,10.2,z,3.8,.14,.36);
   }
  }
 }
 const motion:((u:number)=>void)[]=[];
 if(p.prop==='insidePull'){
  object.clear();
  // The grip object follows the actual hand anchor each frame. The other end
  // is mounted near the inner hinge, away from the swept edge of the panel.
  const rubber=part(new T.TorusGeometry(.23,.066,9,22),gold,0,-.035,0);
  const strap=box('#ffc962',0,0,0,1,.095,.095);
  const end=new T.Vector3(),axis=new T.Vector3(1,0,0);
  return {object,update(f){
   const angle=n===52?1.64*(1-T.MathUtils.smoothstep(f,0,p.frames-1)):1.64;
   end.set(-2.69+.62*Math.cos(angle)+.18*Math.sin(angle),3.06,
    .18+.62*Math.sin(angle)-.18*Math.cos(angle)).sub(object.position);
   strap.position.copy(end).multiplyScalar(.5);
   strap.scale.x=end.length();
   strap.quaternion.setFromUnitVectors(axis,end.normalize());
   rubber.rotation.y=.5;
  }};
 }
 if(p.depth06&&p.locker){
  // Open alcove in the end wall. Keep the outside actor past the latch jamb.
  for(const side of [-1,1]){
   box(ink,side*8,3.5,-.6,10.4,7,1);
   box('#366578',side*2.78,3.5,-2.5,.15,7,5.1);
   box('#94abc1',side*2.81,3.5,.05,.14,7,.24);
  }
  box('#253448',0,3.5,-5,5.6,7,.16);
  box('#344058',0,6.95,-2.5,5.6,.25,5.1);
  box('#65768a',0,-.05,-2.5,5.6,.1,5.1);
  for(let j=0;j<4;j++)box(j%2?'#a44d39':'#437e87',0,.22+j*.43,-4.36,5.2,.4,1);
  box('#213648',0,7.03,.06,5.7,.82,.3);
  label('7',0,7.04,.23,1.14,.71,gold);
  const door=new T.Group();object.add(door);door.position.set(-2.69,0,.18);
  door.add(box('#24787b',2.69,3.48,0,5.36,6.46,.15));
  for(const y of [.65,5.5])for(let j=0;j<3;j++)
   door.add(box(ink,2.69,y+.2*j,.09,3.7,.09,.06));
  for(const side of [-1,1]){
   door.add(box(ink,4.88,3.47,side*.14,.26,1,.15));
   door.add(box('#ffe4ac',4.88,3.47,side*.28,.14,.77,.13));
   for(const x of [.19,5.17])door.add(box('#559897',x,3.48,side*.09,.09,6.19,.05));
  }
  door.add(box(ink,2.69,4.72,.1,.93,.98,.1));
  door.add(box(ivory,2.69,5.04,.18,.56,.09,.04),box(ivory,2.93,4.73,.18,.09,.69,.04));
  motion.push(u=>{
   const open=n===25?1-T.MathUtils.smoothstep(u,.09,.38):n===52?1-T.MathUtils.smoothstep(u,0,1):
    n===45||n===56?T.MathUtils.smoothstep(u,0,.32):
    [22,23,24,46,47,48,49,50,51,57,58,59,60,61].includes(n)?1:0;
   door.rotation.y=-1.64*open;
  });
 }
 if(p.depth06 && p.riders){
  // Longitudinal view. The transverse shots below face a single window bay.
  box('#526983',0,4.2,0,10.6,8.4,.22);
  box('#243548',0,8.32,16,10.6,.25,32);
  box('#304052',0,.001,16,10.6,.04,32);
  for(const side of [-1,1]){
   box(steel,side*1.18,2.95,.17,2.32,5.9,.16);
   box(ink,side*1.18,3.76,.28,1.95,3.05,.07);
   box('#244b67',side*1.18,3.76,.33,1.72,2.78,.06);
   box(gold,side*1.18,1.98,.29,2.31,.12,.05);
   box('#87a2b5',side*5.18,4.12,16,.2,8.24,32);
   box('#163c50',side*4.02,.83,15.3,2.11,1.49,26);
   box('#37aaa4',side*4.02,1.52,15.3,2.21,.24,26);
   box('#1f6878',side*4.85,2.36,15.3,.32,1.78,26);
   box('#92d4c6',side*4.81,3.22,15.3,.36,.17,26);
   box('#e3ac45',side*2.86,.035,15.3,.053,.018,26);
   box('#d7e4e6',side*1.52,6.67,16,.105,.105,31);
   for(let j=0;j<7;j++){
    const z=4.14+j*4.12;
    box(ink,side*5.03,4.78,z,.12,3.36,4.01);
    box('#355475',side*4.96,4.78,z,.04,3.08,3.78);
    box('#ffefd3',side*2.77,8.14,z,.64,.09,3.82);
    box(steel,side*1.52,7.45,z,.086,1.56,.086);
    if(j<5)for(const dz of [-1,1]){
     box('#a7693b',side*1.52,6.26,z+dz,.074,.85,.07);
     part(new T.TorusGeometry(.172,.034,6,20),gold,side*1.52,5.68,z+dz);
    }
   }
  }
  label(n>=20?'06  07':'13',0,6.7,.27,3.15,.8,'#ffb13c');
  for(const [j,c] of p.riders.entries()){
   const side=j%2===0?-1:1;
   const z=3.28+Math.floor(j/2)*4.96;
   const id=p.places[j], asleep=id==='nurse'&&n<30;
   const a=new Avatar(c,asleep?'happyArcs':'worried');
   a.root.scale.setScalar(.82);a.root.position.set(side*3.88,.41,z);
   a.root.rotation.y=-side*Math.PI/2;object.add(a.root);
   let lid:T.Object3D|undefined;
   if(id==='violin'){
    for(const [y,r] of [[2.22,.44],[2.81,.35]]){
     part(new T.SphereGeometry(r,20,12),'#d4793e',-2.91,y,z+.52).scale.x=.45;
    }
    box(ink,-2.72,3.06,z+.52,.12,1.83,.14);
    for(const dz of [-.045,.045])box(ivory,-2.65,2.93,z+.52+dz,.012,1.52,.012);
    box('#bc7031',-2.72,3.96,z+.52,.16,.25,.2);
   }
   if(id==='reader'){
    for(const s of [-1,1])box('#fbdfaa',2.94,2.46,z+s*.41,.11,.98,.89).rotation.y=s*.38;
   }
   if(id==='courier'||id==='nurse'){
    const x=side*2.97;
    box(id==='courier'?'#c5581b':'#9b5843',x,2.49,z,.95,1.04,1.72);
    for(const dz of [-.59,.59])box(ink,x-side*.48,2.5,z+dz,.054,1.03,.105);
    box(ivory,x-side*.5,2.55,z,.048,.39,.73);
    lid=new T.Group();object.add(lid);lid.position.set(x+side*.45,3.05,z);
    lid.add(box(ink,-side*.45,0,0,1,.095,1.76));
   }
   let reflection:Avatar|undefined;
   if(side<0 && n>=11&&n<=18){
    reflection=new Avatar(c,asleep?'happyArcs':'worried');reflection.showOnlyHead();
    reflection.root.scale.setScalar(.56);reflection.root.position.set(-4.66,1.55,z-1.26);
    reflection.root.rotation.y=1.5;object.add(reflection.root);
    const glass=box('#628cae',-4.21,4.65,z-1.26,.035,2.5,1.36);
    glass.material.transparent=true;glass.material.opacity=.29;glass.castShadow=false;
   }
   const flowers=new T.Group();
   if(id==='florist'){
    object.add(flowers);
    for(let k=-2;k<=2;k++){
     flowers.add(box('#51b359',0,.42,k*.11,.05,.88,.05));
     flowers.add(part(new T.SphereGeometry(.187,10,8),k%2?'#ff5f91':gold,0,.91-Math.abs(k)*.056,k*.19));
    }
   }
   const ticket=n===32?box(ivory,0,0,0,.89,.59,.048):null;
   const hand=a.handAnchor('L');
   motion.push(u=>{
    const smooth=T.MathUtils.smoothstep;
    const rise=id==='florist'?(n===15?smooth(u,.08,.66):n===16||n===17||n===18?1:0):0;
    const open=id==='courier'&&n===30?smooth(u,.55,.84):0;
    const lift=n===32?smooth(u,0,.33+j*.045):0;
    if(lid)lid.rotation.z=-side*open*1.32;
    a.root.position.set(side*(3.88-1.66*rise),.41*(1-rise),z+.85*rise);
    const time=p.clock+u*(p.frames-1);
    a.setPose({'L.hipPitch':90*(1-rise),'R.hipPitch':90*(1-rise),'L.shoulderPitch':16+lift*128+rise*58,
     'R.shoulderPitch':16+open*55+rise*62,headPitch:asleep?19:id==='nurse'&&n===30?28:id==='reader'?14:3+Math.sin(time*.045+j)*2,
     headYaw:side*(12+6*Math.sin(time*.027+j))});
    if(reflection)reflection.root.position.y=1.55+(n===18&&id==='florist'?smooth(u,.32,.89)*.85:0);
    if(ticket){hand.getWorldPosition(ticket.position);ticket.position.y+=.21;}
    if(id==='florist')flowers.position.set(-3.91+(n===18?smooth(u,.1,.58)*2:0),1.65+(n===18?smooth(u,.1,.58)*1.06:0),z-1.28);
   });
  }
  return {object,update(f){for(const move of motion)move(f/Math.max(1,p.frames-1))}};
 }
 if(p.prop){
  object.clear();
  if(p.prop==='torch'){

   for(const [z,r,len,c] of [[0,.17,1,ink],[.48,.26,.32,steel],[.65,.23,.06,ivory]] as const)
    part(new T.CylinderGeometry(r,r,len,16),c,0,0,z).rotation.x=Math.PI/2;
   if(n===3){
    // The lens, illuminated mist and spotlight share one local optical axis.
    const lamp=new T.SpotLight(0xffdf95,7,7,.49,.65,2);
    lamp.position.z=.72;lamp.target.position.z=4;
    object.add(lamp,lamp.target);
    const lens=part(new T.SphereGeometry(.235,24,12),ivory,0,0,.68);
    lens.scale.z=.32;lens.material.emissive.set(0xffecaf);
    const mist=new T.Mesh(new T.CylinderGeometry(1,.21,1,48,1,true),
      new T.MeshBasicMaterial({color:0xffdf8b,transparent:true,depthWrite:false,opacity:.42,vertexColors:true,blending:T.AdditiveBlending}));
    const colors=[];
    for(let i=0;i<mist.geometry.attributes.uv.count;i++){
     const fade=1-mist.geometry.attributes.uv.getY(i);
     colors.push(fade,fade,fade);
    }
    mist.geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    mist.rotation.x=Math.PI/2;object.add(mist);
    const aim=new T.Vector3();
    return {object,update(f){
     const u=T.MathUtils.smoothstep(f,0,21);
     aim.set(1.81,3.25+1.48*u+.045*Math.sin(f*.13),2.26);
     object.lookAt(aim);
     const length=Math.max(.1,object.position.distanceTo(aim)-.68);
     mist.scale.y=length;mist.position.z=.68+length/2;
     lamp.intensity=3.6*length*length;
    }};
   }
  }else if(p.prop==='key'){
   part(new T.TorusGeometry(.22,.04,6,18),gold,0,-.13,0);
   box(gold,0,-.58,0,.1,.56,.1);box(gold,.09,-.8,0,.24,.1,.1);
  }else if(p.prop==='bird'){
   part(new T.CylinderGeometry(.29,.11,.56,12),ivory,0,.3,0);
   part(new T.SphereGeometry(.15),gold,0,0,0);
  }else{
   box(gold,0,-.61,0,1,1.18,.4);
   for(const s of [-1,1])box('#e49a18',s*.58,-.52,0,.33,.94,.38).rotation.z=.27*s;
  }
  return {object,update(){}};
 }
 box('#374360',0,12,-.62,90,10,.8);
 for(let i=-7;i<=7;i++){
  box('#637994',i*2,9,-.17,1.93,2,.06);
  box('#233855',i*2,8.98,-.12,1.76,1.79,.04);
  for(let j=0;j<4;j++)box('#d19155',i*2,8.32+j*.37,-.07,1.54,.08,.06);
 }
 if(p.locker){
  for(let i=-10;i<=(p.depth06?36:10);i++)box(i%2?'#95644a':'#af8057',0,.001,i*.86,34,.018,.85);
  for(const x of [-4,4])box(ivory,x,.018,5,.09,.018,10);
  for(const x of [-5.5,5.5])label('GOR  05',x,7.1,.29,2.7,.65,gold);
  if(n===22&&!p.depth06){
   for(let j=0;j<3;j++)box(j%2?'#cd5245':'#3389a3',0,.19+j*.27,1,1.86,.245,1.36);
  }
 }else{
  for(const x of [-4.56,4.56]){
   box(gold,x,3.64,2,.105,7.25,.11);
   for(let j=0;j<4;j++)box(ink,x,3.11+j*.21,2,.125,.105,.13);
  }
  if(!p.depth06)for(let i=-4;i<=4;i++){
   box('#c68959',i,6.13,.58,.06,.86,.08);
   part(new T.TorusGeometry(.173,.035,6,16),gold,i,5.56,.59);
   box('#b16c4c',i,7.64,.3,.96,.43,.06);
  }
  if(p.pairs)for(const [i,c] of p.pairs.entries()){
   for(const side of [0,1]){
    const a=new Avatar(c,'worried');a.root.scale.setScalar(.31);
    a.root.position.set((i-2.5)*1.33,side?3.18:0,side?.83:2.72);object.add(a.root);
   }
  }
  if(n===38){
   const a=new Avatar(p.sleep,'happyArcs');a.root.scale.setScalar(.43);
   a.setPose({'L.shoulderPitch':26,'R.shoulderPitch':20,'L.hipPitch':18,'R.hipPitch':18});a.root.rotation.z=-1.39;a.root.position.set(-1.13,3.07,4.93);object.add(a.root);
  }
  if(n===13){
   for(const [y,r] of [[2.31,.51],[3,.4]]){
    const m=part(new T.SphereGeometry(r,20,14),'#ba5f29',.71,y,4.67);m.scale.z=.4;
   }
   box(ink,.71,3.56,4.86,.15,2.15,.13);
   for(const dx of [-.06,0,.06])box(ivory,.71+dx,3.12,4.94,.01,1.82,.01);
  }
  if(n===14||n===30){
   box('#c87247',.05,1.24,4.12,1.56,2.27,.83);
   for(const x of [-.51,.51])box(ink,x,1.27,4.56,.12,2.27,.09);
   box(gold,0,2.45,4.1,.7,.13,.13);
  }
  if([10,21,56,60].includes(n)){
   for(const s of [-1,1]){
    const panel=new T.Group();object.add(panel);
    panel.add(box('#637690',0,3.2,1.99,2.82,6.32,.12),box(ink,-s*.12,4.25,2.07,2.25,2.81,.12),
      box('#335a73',-s*.12,4.25,2.15,2.03,2.53,.09),box(gold,0,2.46,2.09,2.82,.16,.08));
    motion.push(u=>panel.position.x=s*(1.43+2.6*(n===56?u:n===60?1-u:0)));
   }
  }
 }
 if(p.locker){
  if([13,16,39,40,41].includes(n)){
   box(gold,0,2.08,3.5,.18,1.55,.18);
   part(new T.TorusGeometry(.65,.056,8,32),ivory,0,3.48,3.5).scale.y=1.17;
   for(let i=-4;i<=4;i++){
    const d=Math.sqrt(.42-i*i*.016);
    box(steel,i*.126,3.48,3.5,.018,d*2.3,.018);
    box(steel,0,3.48+i*.149,3.5,d*2,.018,.018);
   }
  }
  if(n===34){
   box('#996038',0,1.42,2,5,.22,2);
   for(const s of [-1,1]){
    box(ink,.55*s,1.57,2,.83,.09,1.54);box('#52d8b7',.55*s,1.63,2,.67,.03,1.29);
    box(ivory,.55*s,1.59,3.26,.05,.05,1);
   }
  }
  if([19,21,22].includes(n)||n===45&&!p.depth06){
   part(new T.CylinderGeometry(.36,.13,.63,12),ivory,0,1.22,3);
   part(new T.SphereGeometry(.155),gold,0,.88,3);
   if(n===19)part(new T.CylinderGeometry(.76,.5,1.3,16,1,true),'#c84822',0,.65,1);
  }
 }else{
  label(n>=61?'00  00':n>=55?'06  06':n>=20?'06  07':'13',0,6.82,.56,3.1,.8,'#ffad52');
  if(n>=62){
   box(steel,0,6.78,.76,3.2,.99,.2);
   for(let i=-7;i<=7;i++)box(ink,i*.19,6.78,.89,.068,.69,.04);
  }
  if(n===22||n===23)box('#a99d84',0,5.56,1.03,3.85,n===22?1.5:2.85,.07);
  if([4,5,6,7,23].includes(n)){
   box(gold,.46,3.67,.61,.45,1.5,.3);
   box('#dca072',.46,4.54,.62,.48,.45,.31);
   for(let i=0;i<4;i++)box('#dca072',.28+i*.12,4.83,.62,.095,i===1?.58:.28,.15);
  }
  if(p.mirror){
   const a=new Avatar(p.mirror,n===14?'blank':'worried');
   a.root.scale.setScalar(.52);a.root.position.set(-1.35,3,.68);if(n===18)motion.push(u=>a.root.position.y=2.34+u*.68);object.add(a.root);
  }
  if(n===32)for(let i=0;i<6;i++)box(ivory,(i%3-1)*1.34,4+Math.floor(i/3)*.94,1,1.12,.62,.08);
  if(n>=33&&n<=35){
   box(gold,0,4.6,.88,3.32,1.32,.08);label(n===33?'...':n===34?'VII':'MAPLE ST',0,4.6,.94,2.97,.76,gold);
  }
  if(n>=26&&n<=28){
   const fog=part(new T.SphereGeometry(.49),ivory,.79,4.27,1.2);
   fog.scale.z=.05;fog.material.transparent=true;fog.material.opacity=.21;motion.push(u=>fog.scale.x=.36+u);
  }
  if(n>=15&&n<=18){
   if(![10,21,56,60].includes(n))for(let i=-2;i<=2;i++){
    box('#288f60',i*.14,2.33,2,.055,1.38,.05).rotation.z=-i*.16;
    part(new T.SphereGeometry(.22),i%2?gold:'#ed477d',i*.24,3-Math.abs(i)*.1,2);
   }
  }
 }
 if(p.locker){
  for(let i=-3;i<=3;i++){
   if(p.depth06&&i===0)continue;
   const x=i*2.25+(p.depth06?Math.sign(i)*1.68:0);
   if(i===0&&[22,23,24,25,45,50,51,52,56,57,58,59,60,61].includes(n)){
    box(ink,x,3.55,0,2.18,6.5,.22);
    const hinge=new T.Group();object.add(hinge);hinge.position.set(-1.08,0,.18);
    hinge.add(box("#277579",1.08,3.55,0,2.16,6.5,.19),box(ivory,1.91,3.53,.14,.11,.68,.13));
    motion.push(u=>hinge.rotation.y=-1.51*(n===25||n===52?1-u:n===45||n===56?u:1));
    label("7",0,6.38,.16,.67,.62);continue;
   }
   box(i===0?"#277579":steel,x,3.55,0,2.18,6.5,.22);
   for(const y of [.7,5.5])for(let k=0;k<3;k++)box(ink,x,y+k*.18,.132,1.43,.069,.055);
   box(ink,x+.76,3.6,.16,.24,.9,.15);box("#aabfba",x+.76,3.65,.29,.11,.55,.12);
   box(ink,x,4.78,.15,.76,.83,.05);
   const seg=["fgbc","afgcd","afgedc","abc","abcdefg","abcdfg","abcdef"][i+3];
   for(const [j,[dx,dy]] of [[0,.29],[.19,.145],[.19,-.145],[0,-.29],[-.19,-.145],[-.19,.145],[0,0]].entries())
    if(seg.includes("abcdefg"[j]))box(ivory,x+dx,4.78+dy,.19,dx?.068:.43,dx?.31:.065,.04);
  }
  if(n<=6||n>=27&&n<=44)for(const sign of [-1,1]){
   const path=new T.CatmullRomCurve3([[.74,.265,-.05],[.73,.243,.27],[.69,.12,.44],[.7,.056,.74],[.72+sign*.23,.08,1.16],[.76+sign*.36,.057,1.48],[.86+sign*.36,.056,1.89]].map(a=>new T.Vector3(...a)));
   part(new T.TubeGeometry(path,32,.048,9,false),sign>0?"#ff4139":ivory,0,0,0);
   const loop=new T.CatmullRomCurve3([[.7,.08,.77],[.7+sign*.45,.19,.51],[.7+sign*.7,.11,.6],[.7+sign*.44,.08,.81],[.7,.08,.77]].map(a=>new T.Vector3(...a)));
   part(new T.TubeGeometry(loop,32,.044,8,false),sign>0?"#ff4139":ivory,0,0,0);
   part(new T.SphereGeometry(.096,14,10),ivory,.7,.105,.77);
   const tip=box("#f0c584",.88+sign*.36,.062,1.98,.10,.11,.24);tip.rotation.y=.24;
  }
 }else{
  box("#607490",0,3.6,0,16,7.2,.2);
  box(ink,0,4.69,.15,8.9,3.7,.22);
  box("#355475",0,4.7,.28,8.65,3.45,.13);
  for(let i=-5;i<=5;i++)box("#486381",i*.81,5,.38,.06,3,.045).rotation.z=-.24;
  if(![10,21,56,60].includes(n))for(let i=-2;i<=2;i++){
   box("#1e6776",i*1.86,2.22,.53,1.82,1.36,.4);
   box("#277084",i*1.86,1.5,1.06,1.8,.3,1.62);
   box(steel,i*1.86,1.23,1.02,1.86,.24,1.65);
   box(ink,i*1.86-.88,.6,.89,.12,1.2,.84);
  }
  // The window silhouette and the abandoned coat share the exact same torn hem.
  for(const [x,y,z] of [[.45,.09,1.71],[.45,3.16,.87]]){
   if(y<1&&(n<44||n>=46)||y>1&&(n<24||n>54||n>=29&&n<=38))continue;
   const first=object.children.length;
   const shape=new T.Shape();
   [[-.69,0],[.12,0],[.34,.39],[.49,0],[.68,0],[.53,.84],[.21,.99],[-.26,.99],[-.54,.83]].forEach(([u,v],i)=>i?shape.lineTo(u,v):shape.moveTo(u,v));
   shape.closePath();
   part(new T.ExtrudeGeometry(shape,{depth:.065,bevelEnabled:false}),gold,x,y,z);
   for(const s of [-1,1])box("#e49a18",x+s*.68,y+.52,z,.28,.81,.15).rotation.z=.42*s;
   box("#703c24",x,y+.49,z+.08,.027,.95,.03);
   for(let i=0;i<3;i++)box(ivory,x-.09,y+.25+i*.24,z+.09,.06,.06,.02);
   if(y>1){
    const boy=new Avatar(p.boy,"worried");
    boy.showOnlyHead();boy.root.scale.setScalar(.51);boy.root.position.set(x,2.08,.65);object.add(boy.root);motion.push(u=>boy.head.rotation.y=.35*(u-.5));
    const group=new T.Group();group.add(...object.children.slice(first));object.add(group);
    if(n===49)motion.push(u=>group.position.x=u-.5);
    if(n===54)motion.push(u=>group.position.z=-1.15*u);
    if(n===47)motion.push(u=>group.position.y=.42*(u-1));
   }
  }
 }
 return {object,update(f){for(const move of motion)move(Math.min(1,f/Math.max(1,p.frames-1)))}};
});
