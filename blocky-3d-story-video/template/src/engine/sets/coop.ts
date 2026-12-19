import {finish} from './finish';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Painted timber, tiled eaves and a flagstone path. Batch the static scenery.
export function coop(scene: T.Scene) {
  const shapes: T.BufferGeometry[] = [];
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:string,roll=0) {
    const mesh = new T.BoxGeometry(w,h,d).rotateZ(roll).translate(x,y,z);
    const tint = new T.Color(c);
    const colors = new Float32Array(mesh.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) tint.toArray(colors,i);
    mesh.setAttribute('color', new T.BufferAttribute(colors,3));
    shapes.push(mesh);
  }
  const cream='#ffedbb', oak='#8f4b32', dark='#512f35';
  box(0,-.17,3,50,.3,45,'#96b050');
  for(let i=-5;i<=8;i++) for(let j=-5;j<=5;j++) {
    const x=j*2.1+(i%2)*1.05;
    if(Math.abs(x)<5.5) box(x,-.045,i*1.27,2.06,.09,1.23,['#deac71','#e6bf87','#f2d39f','#e7b97f'][Math.abs(j*17+i*3)%4]);
  }
  box(0,4,-6,22,9,.4,'#422837');
  for(let k=-4;k<=4;k++) box(k*1.8,3,-5.7,1.72,7,.2,'#683833');
  for(const s of [-1,1]) {
    for(let i=0;i<17;i++) box(s*6.9,.27+i*.56,-.45,10,.54,.56,['#217c7d','#2c8b85','#238885'][i%3]);
    for(const x of [2.24,6.5,10]) box(s*x,4,-.08,.32,9,.4,cream);
    box(s*6, .35,0,8,.68,.42,oak);
    for(const y of [1,6.96]) box(s*6,y,.06,8,.23,.38,cream);
    box(s*4.4,4,.08,3.1,3.4,.25,dark);
    for(const a of [-1,1]) for(const b of [-1,1])
      box(s*4.4+a*.65,4+b*.73,.22,1.15,1.28,.12,b===1?'#78becd':'#40748b');
    box(s*4.4,2.35,.3,3.65,.28,.68,cream);
    for(let n=0;n<3;n++) {
      const x=s*(3.15+n*1.65),z=.85+(n%2)*.4;
      box(x,.51,z,1.15,1,1.1,'#b14a31');
      box(x,.95,z,1.34,.26,1.25,'#ee8243');
      for(let k=-2;k<=2;k++){
        const h=1.8+.3*Math.cos(k+n*3);
        box(x+k*.21,h-.53,z,.13,1.07,.16,'#62983f',-k*.22);
        box(x+k*.19,1.32,z+.14,.34,.75,.41,k%2?'#9cbe44':'#548a44',-k*.43);
        if(k%2===0) {
          box(x+k*.24,h,z+.17,.51,.48,.4,n%2?'#ff5966':'#ffbc2a',k*.3);
          box(x+k*.24,h,z+.38,.19,.19,.08,cream);
        }
      }
    }
    for(let i=0;i<40;i++) box(s*(5.6+(i%4)*.58),.14,2+i*.32,.13,.38,.15,'#618f37',Math.sin(i));
  }
  box(0,8,-.45,6,2.43,.55,'#23636a');
  // Layered roof and orchard beyond the facade.
  for(let r=0;r<5;r++) for(let x=-20;x<=20;x++) {
    box(x*.62,8+r*.34,.12-r*.4,.6,.45,.62,(r+x)%2?'#a53329':'#c74728');
  }
  for(const side of [-1,1]) for(let i=0;i<6;i++) {
    const x=side*(12+i*1.9), z=-3-i;
    box(x,2,z,1.2,7,1.2,oak);
    for(let k=0;k<3;k++) box(x+k-1,4.2+i%3+k*1.4,z,5.8-k,3,4,['#528740','#7aa64b','#aec145'][k],.12*k);
  }
  for(let x=-9;x<=9;x++) {
    box(x,1,-4.9,.96,1.5,.88,x%2?'#c28038':'#dfa74a');
    box(x+.24,1,-4.44,.08,1.4,.04,oak);
  }
  // Paving joints and scattered grain
  for(let i=0;i<50;i++) {
    const t=i*2.4, r=1.7+(i%11)*.3;
    box(Math.cos(t)*r,.015,4+Math.sin(t)*r,.095,.045,.15,i%2?'#f9cd51':'#cc8e3b',.1);
  }
  for(let i=-8;i<=8;i++){
    box(i*.91,2.5,-2.5,.87,4.98,.35,i%2?'#a96636':'#985931');
    for(const h of [.4,3.9])box(i*.91,h,-2.29,.11,.11,.1,dark);
  }
  for(const h of [.68,4.21])box(0,h,-2.27,15,.19,.17,oak);
  for(const s of [-1,1]) box(s*1.95,2.44,-2.2,5.2,.27,.17,oak,s*.73);
  box(0,7.07,0,24,.24,.69,cream);
  for(let i=-18;i<=18;i++) box(i*.62,7.58,.36,.6,.65,1.68,i%2?'#c8432c':'#de5c32');
  // A little egg emblem over the gate.
  box(0,7.15,1.23,1.65,1.32,.16,dark);
  box(0,7.15,1.34,.75,.89,.1,cream);
  box(0,7.56,1.34,.48,.32,.1,cream);
  box(0,7.08,1.42,.41,.39,.1,'#ffa523');
  const mesh = finish(mergeGeometries(shapes));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
