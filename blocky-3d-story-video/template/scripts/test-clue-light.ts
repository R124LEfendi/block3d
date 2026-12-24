import assert from 'node:assert/strict';
import * as T from 'three';
import {clueLight} from '../src/engine/vfx/clueLight';
import {clueParams} from '../src/schema/shots';
const keys=[0,1].map(x=>({f:30*x,from:[x,1,4],to:[2*x,1,0],power:40*x}));
const spec={type:'clueLight',mode:'platform',keys};
const scene=clueLight(spec,0);
const camera=new T.PerspectiveCamera();
const spot=scene.object.children[0] as T.SpotLight;
for(const f of [30,75,15,0,15,-1]){
 scene.update(f,camera);
 const t=T.MathUtils.smoothstep(f,0,30);
 assert.equal(spot.intensity,40*t);
 assert.equal(spot.target.position.x,2*t);
 assert.equal(spot.position.x,t);
}
const grip={actor:0,side:'R'};
const torch=clueLight({...spec,grip,keys:keys.map(({from,...k})=>k)},0);
torch.object.position.set(-2,3,5);
torch.update(15,camera);
assert.deepEqual((torch.object.children[0] as T.SpotLight).target.getWorldPosition(new T.Vector3()).toArray(),[1,1,0]);
for(const bad of [{keys:[]},{grip},{keys:keys.slice().reverse()},{angle:85},{keys:[keys[0],{...keys[1],f:3}]},{follow:1}])
 assert.equal(clueParams.safeParse({...spec,...bad}).success,false);
console.log('OK · moving source, grip, seek, bounds, invalid light keys');
