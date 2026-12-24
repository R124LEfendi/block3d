import * as T from "three";

// A walkable lane between two blocks. The gap opens onto a second street.
export function market06(scene:T.Scene){
 const cream='#fff1cd',wood='#744438',ink='#193944',mint='#36a49d';
 const cube=new T.BoxGeometry();
 const materials=new Map<string,T.MeshStandardMaterial>();
 function box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,parent:T.Object3D=scene){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}));
  const m=new T.Mesh(cube,materials.get(color));m.scale.set(w,h,d);m.position.set(x,y,z);
  m.castShadow=m.receiveShadow=true;parent.add(m);return m;
 }
 box(0,-.27,0,135,.4,150,'#646e79');
 for(const s of [-1,1]){
  box(s*16,-.1,1,24,.2,53,'#d7bd98');
  for(let j=-9;j<=9;j++)box(s*4.15,.025,j*2.8,.34,.18,2.76,j%2?cream:'#374553');
  for(let i=-2;i<=2;i++){
   const g=new T.Group();scene.add(g);g.position.set(s*12,0,i*11.7);g.rotation.y=-s*Math.PI/2;
   const b=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>box(x,y,z,w,h,d,c,g);
   const wall=['#f49c63','#ffc965','#7fc9b4','#ee9473','#fbc899'][i+2],accent=(i+s+4)%2?mint:'#c84e36';
   const h=10.8+(i+2)%2*2;
   b(0,h/2,-.6,10.6,h,7.2,wall);
   b(0,2.5,3.07,9.7,4.8,.24,ink);
   for(const x of [-4.7,-2.2,.36,2.4,4.7])b(x,2.5,3.3,.16,5,.22,cream);
   for(const x of [-3.5,-1,1.4,3.5]){
    b(x,3,3.21,2,3,.06,'#36636a');
    b(x,3.5,3.27,1.55,.1,.04,'#9bd2cc');
   }
   b(0,5.4,3.3,11,.33,1,cream);
   for(let k=0;k<14;k++){
    const c=k%2?accent:cream;
    b(k*.75-4.87,5.01,4.26,.75,.16,2.3,c).rotation.x=.24;
    b(k*.75-4.87,4.58,5.34,.75,.36,.12,c);
   }
   for(const x of [-4.86,4.86])b(x,2.25,5.1,.18,4.5,.18,wood);
   for(const x of [-3,0,3]){
    b(x,8,3.05,2.2,3.4,.21,cream);
    b(x,8,3.18,1.92,3.05,.1,ink);
    b(x,8,3.25,.1,3.12,.09,cream);b(x,8.55,3.25,2,.12,.1,cream);
    b(x,6.33,3.39,2.55,.25,.84,wood);
    b(x,6.65,3.45,2,.4,.6,'#548944');
   }
   for(const side of [-1,1]){
    b(side*2.73,h+.67,0,5.99,.32,9.8,'#a44630').rotation.z=-side*.29;
    for(let k=0;k<7;k++)b(side*5.33,1+k*1.42,0,.12,.14,7.6,cream);
   }
   b(0,h+1.51,0,.36,.35,9.88,wood);
   b(-2,1,4.15,4,2,1.25,wood);
   for(let k=0;k<5;k++)b(k*.75-3.5,2.21,4.15,.67,.5,.88,['#ee6641','#fcca32','#89ac51'][k%3]);
  }
 }
 for(let j=-8;j<=8;j++)box(0,-.06,j*3.5,.15,.04,1.55,cream);
 for(const end of [-1,1])for(let i=-5;i<=5;i++){
  const h=12+((i+6)*7)%15;
  box(i*9,h/2,end*36,8.9,h,10,i%2?'#da8662':'#f4c892');
  for(let j=3;j<h;j+=3)for(const x of [-2,0,2])box(i*9+x,j,end*30.9,1.18,1.8,.2,ink);
 }
 for(const [x,z] of [[-5,-9],[5,8],[5,-16],[-5,14],[-2,-26],[3,-26]]){
  box(x,2.8,z,.55,5.6,.55,wood);
  for(let j=0;j<6;j++){
   const m=new T.Mesh(new T.DodecahedronGeometry(2.18),new T.MeshStandardMaterial({color:j%2?'#599945':'#80ad43'}));
   m.position.set(x+Math.cos(j*2)*1.36,6+j*.46,z+Math.sin(j*2)*1.46);
   m.castShadow=true;scene.add(m);
  }
 }
}
