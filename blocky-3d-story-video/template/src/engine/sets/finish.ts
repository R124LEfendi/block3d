import * as T from 'three';
import {noiseCanvas, toTexture} from '../tex/textures';

// World-aligned UVs keep the grain size consistent across planks and blocks.
export function finish(geo:T.BufferGeometry) {
 const {uv,position:p,normal:n}=geo.attributes;
 for(let i=0;i<p.count;i++){
  const floor=Math.abs(n.getY(i))>.6;
  uv.setXY(i,(Math.abs(n.getX(i))>.65?p.getZ(i):p.getX(i))/3,
    floor?p.getZ(i)/3:p.getY(i)*1.6);
 }
 const map=toTexture(noiseCanvas({size:256,seed:63,dark:'#c2b7aa',light:'#ffffff',baseCells:23,octaves:4,contrast:1.15,grain:.18}));
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,map,roughness:.95}));
 mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}
