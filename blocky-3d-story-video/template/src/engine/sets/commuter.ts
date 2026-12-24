import * as T from 'three';
import {Avatar} from '../avatar/build';
import {vfx} from '../vfx';

// Metres are not implied. Front = -Z. All cameras share these coordinates.
export const places=[
 ['violin',-1,4],['reader',1,4],['nurse',-1,8],['courier',1,8],
 ['florist',-1,12],['hero',1,12]
] as const;
vfx.add('commuter',p=>{
 const object=new T.Group(),shell=new T.Group();object.add(shell);
 const blue='#19334c', body='#cfdcd9', aqua='#1b9999', amber='#ffb134', rust='#dc582f';
 const geo=new T.BoxGeometry();
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:string,parent:T.Object3D=object){
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:c}));
  m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
 }
 function glass(x:number,y:number,z:number,w:number,h:number,d:number,parent:T.Object3D=object){
  const m=box(x,y,z,w,h,d,'#579fbd',parent);m.material.transparent=true;
  m.material.opacity=.22;m.material.depthWrite=false;m.castShadow=false;
 }
 function light(x:number,y:number,z:number,w:number,h:number,d:number,c:string,parent:T.Object3D=object){
  const m=box(x,y,z,w,h,d,c,parent);m.material.emissive.set(c);m.castShadow=false;
 }
 const doors:T.Group[]=[];
 const n=Number(p.line||0);
 const cut=p.cutaway;
 box(0,-.24,10,10.5,.46,34,blue);
 box(0,.005,10,10.32,.04,33.85,'#42596a');
 box(0,4,26.92,10.5,8,.2,body);
 if(!cut){
  box(0,8.2,10,10.8,.5,34.3,body);
  for(let j=0;j<6;j++){
   box(0,8.52,3+4*j,4.6,.25,2.95,'#7493a1');
   for(let i=-3;i<=3;i++)box(0,8.67,3+4*j+i*.32,3.8,.05,.082,blue);
  }
 }
 // Divider with cab window. Ticket scanner is on the passenger side.
 box(0,1.3,0,10.4,2.6,.23,blue);
 box(0,7,0,10.4,2,.23,blue);
 for(const s of [-1,1]){
  box(s*4.63,4.3,0,1.16,3.4,.22,body);
  box(s*1.72,4.3,0,.16,3.4,.22,body);
 }
 glass(0,4.3,0,8.21,3.4,.08);
 box(0,6.92,.17,3.95,1.25,.21,'#0b1521');
 const digits=String(p.count??'13');
 for(let i=0;i<digits.length;i++){
  const seg=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'][Number(digits[i])];
  if(digits[i]===' ')continue;
  for(const [j,[x,y]] of [[0,.39],[.22,.2],[.22,-.2],[0,-.39],[-.22,-.2],[-.22,.2],[0,0]].entries())
   if(seg.includes('abcdefg'[j]))light((i-(digits.length-1)/2)*.72+x,6.92+y,.30,x?.07:.49,x?.41:.068,.04,amber);
 }
 // Driver looks down the track from a fixed seat in front of the divider.
 box(0,1.25,-6.87,10.4,2.5,.22,blue);
 box(0,7.36,-6.87,10.4,1.28,.22,blue);
 glass(0,4.6,-6.87,9.98,4.21,.09);
 box(0,4.65,-6.88,.12,4.25,.24,blue);
 box(0,1.4,-5.9,9.9,2.8,1.64,blue);
 for(const x of [-3,-1,1,3]){
  box(x,3.15,-6,1.6,.94,.12,'#112232').rotation.x=-.27;
  light(x,3.23,-5.89,1.26,.52,.05,'#26b3c5');
  for(let j=-1;j<=1;j++)box(x+j*.36,2.88,-5.42,.21,.14,.22,j?amber:rust);
 }
 box(1.55,2.24,-2.79,2.63,2.08,.48,blue);
 box(1.55,1.51,-3.4,2.63,.31,1.91,blue);
 const driver=new Avatar(p.driver,'worried');driver.root.position.set(1.55,.43,-3.72);
 driver.root.rotation.y=Math.PI;driver.root.scale.setScalar(.84);object.add(driver.root);
 for(const s of [-1,1]){
  const wall=s===1&&cut?new T.Group():shell;
  for(const z of [-4,7.5,23.5]){
   const length=z===-4?6:z===7.5?17:7;
   box(s*5.2,1.33,z,.22,2.66,length,body,wall);
   box(s*5.2,7.21,z,.22,1.64,length,blue,wall);
   box(s*5.35,2.1,z,.08,.47,length,rust,wall);
   glass(s*5.2,4.51,z,.08,3.81,length,wall);
  }
  for(const z of [-6.84,-1,2,6,10,14,16,20,24,26.85])box(s*5.21,4.53,z,.28,3.86,.23,blue,wall);
  // Doors are in the gap between the two seat banks.
  for(const k of [-1,1]){
   const leaf=new T.Group();wall.add(leaf);if(s===1)doors.push(leaf);
   const z=18+k;
   box(s*5.13,3.68,z,.17,7.33,1.95,aqua,leaf);
   box(s*5.13,4.56,z,.22,3.12,1.49,blue,leaf);
   box(s*5.13,4.56,z,.24,2.87,1.26,'#37718a',leaf);
   box(s*5.13,2.61,z,.22,.15,1.91,amber,leaf);
  }
  box(s*5.13,7.66,18,.22,.72,4,body,wall);
  box(s*4.7,.04,18,1,.04,4,amber);
  for(const z of [4,8,12,23]){
   if(z!==23)box(s*4.04,.77,z,2,1.47,3.97,blue);
   else for(const k of [-1,1])box(s*4.04,.77,z+k*1.8,2,1.47,.18,blue);
   box(s*4,1.55,z,2.18,.23,3.96,aqua);
   box(s*4.86,2.38,z,.31,1.64,3.97,'#136274');
   box(s*4.82,3.23,z,.39,.09,3.99,'#95e0cf');
   box(s*2.91,.04,z,.063,.025,3.99,amber);
  }
  for(const z of [1.94,14,21,25])box(s*2.75,3.97,z,.115,7.94,.115,amber);
  if(!cut){
   box(s*1.54,6.66,13,.11,.11,24,body);
   for(let j=0;j<6;j++){
    const z=3+4*j;
    light(s*2.65,7.91,z,.66,.05,3.51,'#fff4ce');
    box(s*1.54,7.3,z,.09,1.28,.09,body);
    if(j<4)for(const dz of [-.83,.83]){
     box(s*1.54,6.22,z+dz,.078,.83,.08,blue);
     const ring=new T.Mesh(new T.TorusGeometry(.174,.041,8,18),new T.MeshStandardMaterial({color:amber}));
     ring.position.set(s*1.54,5.66,z+dz);object.add(ring);
    }
   }
  }
  light(s*3.86,1.22,-7.02,1.24,.37,.1,'#fff4cf');
  box(s*3.22,-2.02,7,.24,.22,100,'#798b91');
  for(const z of [-3.4,-1,21,23.4]){
   const wheel=new T.Mesh(new T.CylinderGeometry(.78,.78,.58,18),new T.MeshStandardMaterial({color:'#192430'}));
   wheel.rotation.z=Math.PI/2;wheel.position.set(s*3.22,-1.18,z);object.add(wheel);
  }
 }
 box(0,-2.41,8,64,.42,106,'#283440');
 for(let i=-17;i<25;i++)box(0,-2.16,i*1.86,8,.13,.46,'#524c49');
 box(11.61,-1,8,12,2,74,'#7d939a');box(6.27,.034,8,.44,.055,74,amber);
 for(let j=-4;j<=4;j++){
  box(15,6,j*8,1,12,1,blue);box(15,3.2,j*8,1.05,.75,1.05,rust);
  light(16,6,j*8,1.41,.45,1.4,'#efd19c');
 }
 box(16.9,5,8,.42,12,74,'#536778');
 // Station envelope and service hatch above the vacant platform-side seat.
 if(!cut){
  box(-10,5,9,.4,16,94,'#152236');
  box(2,13,10,32,.55,86,'#192634');
  for(let j=-4;j<=5;j++){
   box(-9.66,5,7*j,.4,14,.68,'#344658');
   light(-9.35,6.14,7*j,.17,.21,3.54,'#c4e9ff');
   light(10,12.58,7*j,.67,.09,5.6,'#fff5d9');
  }
  for(const z of [-33,45])box(2,5,z,33,16,.45,'#0a1424');
  for(const x of [-1,1])light(x*3.51,7.94,-3.6,.48,.1,4,'#efe3c2');
 }
 for(const z of [21.42,23.89])box(5.06,4.13,z,.14,2.55,.11,blue,shell);
 for(const y of [2.88,5.38])box(5.06,y,22.66,.21,.13,2.63,blue,shell);
 const latch=box(5,3.92,23.53,.13,.42,.09,amber,shell);
 for(const s of [-1,1]){
  box(s*4.97,4.73,-6.87,.4,4.85,.39,blue);
  box(s*3.88,1.23,-7.01,1.74,.65,.14,'#091928');
  light(s*3.88,1.23,-7.11,1.31,.32,.11,'#fff4cc');
  box(s*4.95,1.93,-7,.49,.47,.16,rust);
 }
 box(0,1.93,-7,9.6,.47,.16,rust);
 box(0,.11,-7.15,9.98,.39,.58,blue);
 box(0,7.36,-7.04,4.54,.92,.13,'#102137');
 for(let i=-3;i<=3;i++)light(i*.52,7.39,-7.12,.36,.22,.08,amber);
 if(n){
  // Six ticket holders, shown on the driver's monitor.
  for(const [x,y] of [[0,.17],[-.12,.085],[0,0],[-.12,-.085],[.12,-.085],[0,-.17]])
   box(-1+x,3.23+y,-5.82,x?.04:.26,x?.18:.031,.026,blue);
 }
 if(n===32){
  const cv=document.createElement('canvas');cv.width=512;cv.height=128;
  const ctx=cv.getContext('2d')!;ctx.fillStyle='#ffdf22';ctx.fillRect(0,0,512,128);ctx.fillStyle='#14233a';ctx.font='bold 60px sans-serif';ctx.textAlign='center';ctx.fillText('MAPLE ST.',256,88);
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(1.69,.51),new T.MeshBasicMaterial({map:tex}));
  sign.rotation.y=-Math.PI/2;sign.position.set(4.91,4.17,22.6);object.add(sign);
 }
 const riders=places.map(([id,side,z])=>{
  const a=new Avatar(p.cast[id],id==='nurse'?'happyArcs':'worried');
  a.root.scale.setScalar(.82);a.root.position.set(side*3.91,.44,z);a.root.rotation.y=-side*Math.PI/2;
  object.add(a.root);
  const luggage=new T.Group();object.add(luggage);const first=object.children.length;
  const x=side*(id==='courier'||id==='nurse'?2.36:2.99);
  if(id==='reader'){
   for(const k of [-1,1])box(x,2.54,z+k*.42,.09,.88,.86,'#ffebbb').rotation.y=k*.36;
  }
  if(id==='courier'||id==='nurse'){
   box(x,2.54,z,1.02,1.05,1.77,id==='courier'?rust:'#8a573c');
   const hinge=new T.Group();hinge.position.set(x+side*.52,3.09,z);
   object.add(hinge);box(-side*.52,0,0,1.04,.11,1.81,blue,hinge);
   for(const k of [-1,1])box(x-side*.53,2.54,z+k*.59,.046,1.05,.088,blue);
   box(x-side*.53,2.56,z,.07,.33,.66,body);
  }
  if(id==='violin'){
   for(const y of [2.38,2.93]){
    const m=new T.Mesh(new T.SphereGeometry(y<2.5?.42:.32,16,10),new T.MeshStandardMaterial({color:'#ce6a34'}));
    m.position.set(x,y,z);m.scale.x=.42;object.add(m);
   }
   box(x+.19,3.16,z,.16,1.78,.12,blue);
  }
  if(id==='florist'){
   for(let i=-2;i<=2;i++){
    box(-3.8,2.09,13.49+i*.12,.046,.86,.045,'#4c9852');
    const flower=new T.Mesh(new T.SphereGeometry(.17,10,8),new T.MeshStandardMaterial({color:i%2?amber:'#ff7295'}));
    flower.position.set(-3.8,2.56-.06*Math.abs(i),13.49+i*.18);object.add(flower);
   }
  }
  for(const prop of object.children.slice(first))luggage.add(prop);
  const ticket=box(0,-.29,0,.73,.77,.055,'#ffffff');
  a.handAnchor('L').add(ticket);
  box(0,.14,0,.86,.11,1.1,aqua,ticket);
  return {a,side,id,z,luggage,ticket};
 });
 function extra(id:string,x:number,y:number,z:number,scale:number,rot:number){
  const a=new Avatar(p.cast[id],'worried');a.root.position.set(x,y,z);a.root.scale.setScalar(scale);
  a.root.rotation.y=rot;object.add(a.root);return a;
 }
 const flash=n===35||n===52;
 const mom=flash?extra('mother',7,0,18,.98,1.57):null;
 const baby=flash?extra('boySleep',8.1,2.46,18,.46,1.57):null;
 if(baby){baby.root.rotation.order='YXZ';baby.root.rotation.z=1.18;baby.setExpression('deadpan')}
 const reflection=n===61?extra('hero',4.55,0,20.94,.82,1.57):null;
 const mirror=n===21||n===24?extra('florist',-6.43,.44,12,.82,1.57):null;
 const boy=n>=37&&n<=57&&!flash&&n!==38&&n!==39&&n!==55&&n!==56?extra('boy',5.41,2.15,22.67,.56,-1.57):null;
 for(const ghost of [mirror,boy,reflection])ghost?.root.traverse(m=>{
  if(m instanceof T.Mesh){const multi=Array.isArray(m.material);m.material=(Array.isArray(m.material)?m.material:[m.material]).map(mat=>{
   const tint=mat.clone();tint.color?.multiply(new T.Color('#8edeff'));return tint;
  });if(!multi)m.material=m.material[0];}
 });
 const staff=n>=55&&n<=56?extra('attendant',6.45,.03,22.65,.92,-1.57):null;
 const hatch=new T.Group();object.add(hatch);
 glass(5,4.13,22.66,.06,2.39,2.28,hatch);
 box(5,4.13,23.76,.12,2.38,.065,blue,hatch);
 const sleeve=box(4.91,3.19,13.44,.52,1.28,.54,'#ffd321');
 const palm=box(0,.61,0,.85,.34,.91,'#e8ad74',sleeve);
 box(0,.88,0,.56,1.1,.26,'#e8ad74',palm);
 sleeve.visible=n===5||n===6;
 const pass=box(4.98,4.2,22.6,.07,1.37,1.8,'#ffdf22');
 pass.visible=n===31||n===32;
 for(let i=0;i<6;i++)box(-.51,.32,-.38+i*.15,.22,.22,.04,blue,pass);
 for(let i=0;i<3;i++)box(-.51,.03-i*.13,0,.24,.042,.73,blue,pass);
 const coat=box(3.42,.57,22.59,.46,.94,1.21,'#ffcf15');
 for(const s of [-1,1])box(0,.15,s*.62,.93,.75,.27,'#ffd527',coat).rotation.x=s*.18;
 box(0,.45,0,.89,.22,.68,amber,coat);
 coat.visible=[44,46,47,54,56].includes(n);
 function notch(parent:T.Object3D,x:number,y:number,z:number){
  const m=new T.Mesh(new T.ConeGeometry(.27,.52,3),new T.MeshBasicMaterial({color:'#172437'}));
  m.rotation.y=.52;m.position.set(x,y,z);parent.add(m);
 }
 const rip=new T.Group();object.add(rip);notch(rip,0,0,0);
 if(boy)notch(boy.root,.48,2.76,.56);
 const beam=new T.PointLight('#fff3c1',0,8);object.add(beam);
 const fill=new T.HemisphereLight('#deeeff','#c9a5b4',.64);object.add(fill);
 const ease=(u:number)=>{u=Math.max(0,Math.min(u,1));return u*u*(3-2*u)};
 return {object,update(f){
  const t=((p.start||0)+(p.samples?.[Math.round(f)]??f))/30;
  const go=(at:number,len=.7)=>ease((t-at)/len);
  const open=flash?1:go(128.72,1)-go(135.04,1);
  doors.forEach((leaf,i)=>leaf.position.z=(i?1:-1)*1.96*open);
  hatch.position.z=-2.22*(go(120.67,1.37)-go(126.53));
  latch.position.z=23.53+hatch.position.z;
  sleeve.position.y=2.16+1.19*go(9.74,1);
  pass.scale.y=.06+1.31*go(69.7,2.1);
  beam.position.set(4,4.2,19+7*go(94.8,3.4));beam.intensity=n===42?6:0;
  const turn=go(138.9,1.5);
  driver.root.rotation.y=Math.PI+1.16*turn;
  driver.setExpression(t>139?'nervous':'worried',{blink:t%4<.105,mouth:((t>64.8&&t<67.5)||(t>144.46&&t<145.78))&&Math.sin(t*23)>0?'o':undefined});
  driver.setPose({'L.hipPitch':90,'R.hipPitch':90,'L.shoulderPitch':74,'R.shoulderPitch':71+28*(go(5)-go(9)),headYaw:37*turn});
  if(reflection){
   const u=go(132.24,1.25);
   reflection.root.position.z=21.77-1.95*u;
   reflection.root.visible=u<.95;
   reflection.setPose({'R.hipPitch':26*Math.sin(t*10),'L.hipPitch':-26*Math.sin(t*10)});
  }
  if(mirror){
   const h=go(55.34);mirror.root.position.y=.44-.44*h;mirror.root.scale.setScalar(.82+.17*h);
   mirror.root.position.x=-6.43-.14*h;
   mirror.setPose({'L.shoulderRoll':75*h,'R.shoulderRoll':75*h,'L.hipPitch':90*(1-h),'R.hipPitch':90*(1-h)});
  }
  if(mom&&baby){
   mom.root.position.x=6.25+(t-(n===35?78.22:112.7))*.53;
   baby.root.position.x=mom.root.position.x+1.57;baby.root.position.z=16.95;baby.root.position.y=2.58;
   mom.setPose({'L.shoulderPitch':53,'R.shoulderPitch':54,'R.shoulderRoll':-9,'L.shoulderRoll':-9,headPitch:13,'L.hipPitch':16*Math.sin(t*9),'R.hipPitch':-16*Math.sin(t*9)});
  }
  staff?.setPose({'R.shoulderPitch':75*go(120.65),'L.shoulderPitch':73*go(122.36)});
  if(boy){
   boy.root.position.y=2.05+.59*go(106.8);
   boy.root.position.z=22.68+.56*(go(109.55)-go(115));
   boy.root.scale.setScalar(.56*(1-go(126.35,1)));
   boy.setPose({'L.shoulderPitch':41*(go(90.47)-go(95)),'R.shoulderRoll':(142+18*Math.sin(t*10))*go(124.5),headPitch:17*(go(90.4)-go(95))});
   boy.setExpression(t>124?'bigHappy':'worried',{blink:t%3.8<.1});
  }
  coat.position.set(3.42+2.51*go(122.64,1.47),.57+3.17*go(105.4,1.28)-.39*go(122.78),22.59);
  rip.visible=coat.visible;rip.position.copy(coat.position).add(new T.Vector3(-.27,-.17,.31));
  riders.forEach(({a,side,id,z,luggage,ticket},i)=>{
   const hero=id==='hero',flower=id==='florist';
   const stand=flower?go(48.46)-go(55.99):hero?go(89.7):0;
   const exit=hero?132.56:125.79+(4-i)*.67;
   const elapsed=Math.max(0,t-exit);
   const walk=Math.min(1,elapsed/(hero?2.42:5.42));
   const rise=Math.max(stand,go(exit-.52,.47));
   const show=go(67.82+i*.045,.46)-go(69.14);
   ticket.visible=show>.05;ticket.rotation.x=1.88;ticket.position.y=-.49;
   const step=Math.sin((hero?t:elapsed)*10)*29;
   const pitch=90*(1-rise);
   const reach=hero?go(105.3)-go(123.8):0;
   const knock=hero&&n===54?18*Math.sin((t-117.6)*13)*(1-go(118.7)):0;
   const stride=hero&&((t>90&&t<92.6)||(t>127.7&&t<130.4))||walk>0&&walk<1;
   let x=side*(3.91-1.76*rise),zz=z;
   if(hero){
    zz+=10.67*go(90,2.52)-4.67*go(127.7,2.7);
    x-=.96*(go(108)-go(115));x+=1.11*(go(117.63)-go(127));
   }
   if(walk){
    const lane=side*1.23;
    const across=hero?walk:Math.max(0,(walk-.54)/.46);
    if(!hero){
     x+=(lane-x)*ease(walk*7);zz+=(18-zz)*Math.min(1,walk/.54);
    }
    x+=(12-x)*across;
   }
   a.root.visible=!flash&&walk<1&&!(hero&&[40,42,44,46,48,49,53,55,56,57].includes(n));
   luggage.visible=!flash&&walk===0&&!(hero&&rise>.2);
   luggage.position.y=flower?1.38*(go(53.64)-go(55.99)):0;
   if(id==='courier')luggage.children[1].rotation.z=-1.32*(go(86.47,.65)-go(89.1));
   if(id==='nurse')luggage.position.y=.47*(go(88.3)-go(90));
   if(flower)luggage.position.x=1.55*(go(53.64)-go(55.99));
   if(flower)a.root.scale.setScalar(.82+.17*stand);
   a.root.position.set(x,.44*(1-rise)-.83*(hero?go(100.4)-go(105.5):0),zz);
   a.root.rotation.y=walk?1.57*(hero?1:ease((walk-.48)*12)):hero?-1.57+1.57*go(89.8,.48)+1.57*go(92,.48)+1.57*(go(127.5,.35)-go(130.15,.36)):-side*1.57;
   const search=id==='courier'?go(86.4)-go(88.3):id==='nurse'?go(88.2)-go(90.5):0;
   a.setPose({'L.hipPitch':pitch+(stride?step:0),'R.hipPitch':pitch-(stride?step:0),
    'L.shoulderRoll':flower?14*stand:0,'R.shoulderRoll':flower?129*stand:0,'L.shoulderPitch':18+105*show+61*reach+38*search,'R.shoulderPitch':18+61*reach+34*search+knock,
    headPitch:id==='nurse'&&t<57?19:search*27+2*Math.sin(t*2+i),headYaw:side*11*Math.sin(t*.85+i),
    torsoPitch:search*18+(hero?26*(go(100.4)-go(105.6)):0)});
   a.setExpression(id==='nurse'&&t<57?'deadpan':hero&&(n===6||n===23)?'nervous':t>128?'blank':t<10?'blank':'worried',{blink:(t+i*.67)%4.2<.11,look:[0,0]});
  });
 }};
});
