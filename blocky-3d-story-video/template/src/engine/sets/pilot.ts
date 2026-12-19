import {finish} from './finish';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {VfxBuilder} from '../vfx';

type Parent=T.Object3D;
function part(o:Parent,g:T.BufferGeometry,c:string,x:number,y:number,z:number) {
 const m=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.66}));
 m.castShadow=m.receiveShadow=true; m.position.set(x,y,z);o.add(m);return m;
}
function box(o:Parent,c:string,x:number,y:number,z:number,w:number,h:number,d:number){
 return part(o,new T.BoxGeometry(w,h,d),c,x,y,z);
}
function ball(o:Parent,c:string,x:number,y:number,z:number,r:number){
 return part(o,new T.SphereGeometry(r,18,12),c,x,y,z);
}
function disc(o:Parent,c:string,x:number,y:number,z:number,r:number,d:number){
 return part(o,new T.CylinderGeometry(r,r,d,28),c,x,y,z);
}
const cream='#fff0c8',red='#ed4036',navy='#1d2944', gold='#ffb916', wood='#925134';
export function kampung(scene:T.Scene){
 const g=new T.Group();
 box(g,'#92b364',0,-.24,0,100,.4,90);
 box(g,'#cdad86',0,-.09,4,65,.18,16);
 for(let i=-10;i<=10;i++)for(let j=-3;j<=10;j++)
  box(g,['#e7bc8c','#dbae81','#e2b885'][Math.abs(i+3*j)%3],i*1.7+(j%2)*.85,.003,j*1.15,1.67,.01,1.125);
 for(let i=-25;i<=25;i++){
  box(g,'#99634f',i*.49,.65,-3.55,.41,1.31,.22);
  box(g,'#ffdeb0',i*.49,1.22,-3.55,.44,.13,.24);
 }
 box(g,'#73808e',0,-.08,-7,65,.16,6);
 for(let i=-10;i<=10;i++){
  box(g,cream,3*i,.01,-7,1.5,.025,.13);
  box(g,i%2?navy:cream,3*i,.1,-4,3,.25,.36);
 }
 for(let i=-3;i<=3;i++){
  const x=i*9;
  box(g,['#68b8ae','#ebbc82','#93b7da','#e6a18b'][Math.abs(i)%4],x,3,-14,8.6,6,7);
  for(let j=0;j<11;j++) box(g,j%2?'#ae7457':'#ce8d68',x,.12+j*.19,-10.48,8.58,.15,.12);
  for(const h of [4.7,5,5.3])box(g,cream,x,h,-10.46,1.7,.12,.23);
  box(g,wood,x,2,-10.42,1.9,4,.2);
  for(const s of [-1,1]){
   box(g,cream,x+2.6*s,3,-10.35,2.15,2.6,.18);
   for(const k of [-1,1]) box(g,'#33556a',x+2.6*s+k*.47,3,-10.18,.81,2.3,.16);
   box(g,'#b64a2c',x,6.85,-14+s*2,9,.34,5).rotation.x=s*.4;
   for(let j=-10;j<=10;j++)box(g,'#df623a',x+j*.43,7.05,-14+s*2,.1,.14,5).rotation.x=s*.4;
  }
  box(g,wood,x+4,3,-9,.5,6,.52);
  for(let k=0;k<23;k++){
   const a=k*2.4;
   ball(g,['#56973c','#86b943','#478945'][k%3],x+4+Math.sin(a)*1.9,5.65+k*.116,-8.6+Math.cos(a)*1.9,.67);
  }
  for(let k=0;k<4;k++)ball(g,['#589156','#599f4a','#88bd52','#387856'][k],x+4+Math.sin(k*2)*1.3,5.6+k*.66,-9,1.85);
 }
 for(const x of [-8,8]){
  disc(g,cream,x,4,-2,.08,8);
  box(g,red,x+.85,7.65,-2,1.72,.59,.08);box(g,'#ffffff',x+.85,7.07,-2,1.72,.59,.08);
 }
 for(let i=-13;i<=13;i++){
  const y=6.1+i*i*.011;
  box(g,navy,i*.63,y,-2,.68,.036,.03).rotation.z=i*.034;
  part(g,new T.ConeGeometry(.33,.64,4),[red,cream,'#ffce49','#18a6b3'][Math.abs(i)%4],i*.63,y-.34,-2).rotation.x=Math.PI;
 }
 // Batch the scenery once per shot.
 const geo=g.children.map(child=>{
  const m=child as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  m.updateMatrix();const a=m.geometry.applyMatrix4(m.matrix);
  const rgb=new Float32Array(a.attributes.position.count*3);
  for(let j=0;j<rgb.length;j+=3)m.material.color.toArray(rgb,j);
  a.setAttribute('color',new T.BufferAttribute(rgb,3));m.material.dispose();return a;
 });
 const mesh=finish(mergeGeometries(geo));
 mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
}
function car(g:Parent,long:boolean) {
 const w=long?10:5, paint=long?'#293260':'#dc5935';
 box(g,paint,0,1,0,w,1.14,2.7);box(g,paint,0,2,0,w-2,1.24,2.48);
 for(let s of [-1,1]){
  for(let i=0;i<(long?5:2);i++)box(g,'#abedff',(i-(long?2:.5))*1.5,2,s*1.26,1.34,.91,.04);
  box(g,cream,0,.84,s*1.37,w,.085,.06);
  for(let k of [-1,1]){
   const x=k*(w/2-1);
   disc(g,'#16172b',x,.62,s*1.35,.63,.25).rotation.x=Math.PI/2;
   disc(g,cream,x,.62,s*1.51,.34,.05).rotation.x=Math.PI/2;
  }
 }
}
export const pilotProps:VfxBuilder=(p)=>{
 const object=new T.Group(),g=new T.Group();object.add(g);
 const [x,y,z]=p.pos; g.position.set(x,y,z);g.rotation.y=p.yaw??0;
 const update:((t:number)=>void)[]=[];
 const rise=(n:number)=>T.MathUtils.smoothstep(n,0,1);
 const wheel=(o:Parent,x:number,z:number)=>{
  const w=disc(o,red,x,.4,z,.4,.18);w.rotation.x=Math.PI/2;
  box(w,cream,0,.11*Math.sign(z),0,.48,.03,.09);
  update.push(t=>w.rotation.y=-t*(p.dx??0)/.4);
 };
 switch(p.kind){
 case 'shell':{
  const h=1.05,r=.82;
  for(const s of [-1,1]){
   const geo=new T.SphereGeometry(1,48,18,0,2*Math.PI,s>0?0:Math.PI/2,Math.PI/2);
   const a=geo.attributes.position;
   for(let j=0;j<a.count;j++){
    const q=a.getY(j),scale=r*(1-.15*q);
    const rim=(Math.round(j%49)%4<2?1:-1)*.105;
    a.setXYZ(j,scale*a.getX(j),h*q+rim*Math.pow(1-Math.abs(q),4),scale*a.getZ(j));
   }
   geo.computeVertexNormals();
   const m=part(g,geo,gold,0,0,0);m.material.side=T.DoubleSide;m.material.roughness=.23;
   if(s>0)update.push(t=>{
    const f=p.hatch?rise((t-.04)*2.25):0;
    m.position.set(f*1.47,f*1.65-f*f*4.1,0);m.rotation.z=-f*2.2;
   });
  }
  for(let i=0;i<4;i++){
   const star=new T.Group();g.add(star); star.position.set((i%2?1:-1)*(.63+i*.09),.88-i*.37,.43);
   for(const k of [-1,1])box(star,'#ffffcb',0,0,0,.05,.41,.05).rotation.z=k*.78;
   update.push(t=>star.scale.setScalar(p.hatch?0:Math.pow(Math.sin(t*5+i),4)));
  }
  update.push(t=>{g.rotation.z=p.tap ? .11*Math.sin(4*Math.PI*t):.014*Math.sin(t*5)});
  break;
 }
 case 'stand':
  box(g,wood,0,-1.06,0,2.1,2.08,1.85);
  for(let j=0;j<4;j++)box(g,'#d38845',0,-.12-j*.54,0,2.33,.21,2.05);
  break;
 case 'cash':{
  box(g,navy,0,0,0,3,.5,1.65);
  const lid=new T.Group();g.add(lid);lid.position.set(0,.19,-.76);
  box(lid,navy,0,.81,0,3,1.64,.17);box(lid,'#743952',0,.8,.1,2.73,1.34,.05);
  for(let i=-1;i<=1;i++)for(const s of [-1,1]){
   box(g,'#47ae66',i*.92,.27,s*.32,.82,.21,.58);box(g,cream,i*.92,.29,s*.32,.18,.22,.59);
  }
  for(const s of [-1,1])box(g,gold,s*.94,0,.84,.21,.23,.06);
  update.push(t=>lid.rotation.x=(p.close?rise(t*2):1-rise(t*3))*1.89-.52);
  break;
 }
 case 'limo': case 'car':car(g,p.kind==='limo');break;
 case 'toy':
  box(g,'#c98845',0,.56,0,3.45,.19,1.74);
  for(const s of [-1,1]){
   box(g,'#eeb568',0,.94,s*.84,3.6,.78,.12);box(g,'#ca8038',s*1.74,.94,0,.12,.78,1.66);
   box(g,cream,0,1.28,s*.92,3.58,.11,.05);
   for(const k of [-1,1])wheel(g,k*1.12,s*.99);
  }
  if(p.rope){
   const a=new T.Vector3(1.8,.93,0),b=new T.Vector3(...p.rope),d=b.clone().sub(a);
   const cord=disc(g,wood,0,0,0,.046,d.length());cord.position.lerpVectors(a,b,.5);
   cord.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
  }
  break;
 case 'whistle':
  disc(g,'#f5c533',0,0,0,.32,.27).rotation.x=Math.PI/2;
  box(g,gold,.33,.14,0,.6,.25,.24);box(g,navy,.34,.25,0,.14,.05,.19);
  disc(g,navy,0,0,.15,.16,.035).rotation.x=Math.PI/2;
  for(let i of [-1,1])box(g,navy,i*.29,.91,-.05,.055,1.67,.06).rotation.z=-i*.34;
  break;
 case 'bakso':
  part(g,new T.CylinderGeometry(1.49,.78,.9,48),'#d9eeeb',0,0,0);
  disc(g,'#da6630',0,.43,0,1.39,.04);
  disc(g,'#10a6b7',0,.33,0,1.43,.095);
  for(let i=0;i<10;i++){
   const a=i*Math.PI/4;
   ball(g,i%2?'#af6943':'#bc8059',i<8?Math.cos(a)*1.04:(i===8?-.35:.35),.54,i<8?Math.sin(a)*1.04:0,.31);
  }
  for(let i=0;i<19;i++)box(g,'#5b9730',Math.sin(i*3)*.64,.49,Math.cos(i*5)*.62,.16,.07,.11).rotation.y=i;
  for(const s of [-1,1])box(g,cream,s*1.25,1.01,-.4,.12,1.82,.12).rotation.z=-s*.54;
  break;
 case 'parking':
  disc(g,navy,0,2,0,.09,4);box(g,cream,0,4,0,1.72,1.72,.15);box(g,'#165eb0',0,4,.09,1.58,1.58,.05);
  box(g,cream,-.29,4,.14,.19,1.15,.04);box(g,cream,.27,4.23,.14,.18,.66,.04);
  for(const j of [4.49,3.97])box(g,cream,0,j,.14,.7,.16,.04);
  break;
 default:throw Error('Unknown prop '+p.kind);
 }
 return {object,update(f){
  const t=T.MathUtils.clamp((f+(p.offset??0))/p.frames,0,1);
  g.position.x=x+(p.dx??0)*t;g.position.z=z+(p.dz??0)*t;
  for(const animate of update)animate(t);
 }};
};
