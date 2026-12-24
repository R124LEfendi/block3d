import assert from 'node:assert/strict';
import {pupilOffset,drawFace,EXPRESSIONS} from '../src/engine/avatar/faces';

for(const pair of [[.1,-.5],[-.6,.6],[Infinity,0],[NaN,0]] as [number,number][])
  assert.deepEqual(pupilOffset(pair),[0,0]);
for (const gaze of [[0,0],[.05,.05],[-.05,-.05],[.6,-.5]] as [number,number][]) {
  for (const name of ['blank','worried','hollowShock','smug']) {
    const arcs:number[][]=[];
    const g=new Proxy({arc:(...a:number[])=>arcs.push(a),createRadialGradient:()=>({addColorStop(){}})}, {
      get:(obj,k)=>Reflect.get(obj,k)??(()=>{})
    }) as unknown as CanvasRenderingContext2D;
    drawFace(g,1000,EXPRESSIONS[name],{look:gaze});
    for(const x of [330,670]){
      const pupil=arcs.find(([u,,r])=>Math.abs(x-u)<65 && r>=40 && r<=55);
      assert.ok(pupil,name+' pupil missing');
      assert.ok(Math.hypot(pupil[0]-x,pupil[1]-440)+pupil[2]<113,name+' pupil outside eye');
    }
  }
}
console.log('OK · gaze bounds, legacy offsets, both pupils and shock');
