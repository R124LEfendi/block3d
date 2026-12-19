import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { evalTrack } from "./core/ease";
import { shotsFile, type ShotSpec } from "../schema/shots";
import { contactShadow } from "./looks";

const loaded = new Map<string, GLTF>();
export async function preloadModels(props: unknown, url: (name: string) => string) {
  const ids = new Set(shotsFile.parse(props).shots.flatMap(s => s.models?.map(m => m.id) ?? []));
  await Promise.all([...ids].map(async id => {
    if (loaded.has(id)) return;
    const asset = await new GLTFLoader().loadAsync(url('models/' + id + '.glb'));
    loaded.set(id, asset);
  }));
}

export function placeModel(scene: THREE.Scene, spec: NonNullable<ShotSpec["models"]>[number], wearer?: import("./avatar/build").Avatar) {
  const source = loaded.get(spec.id);
  if (!source) throw Error("GLB belum dimuat: " + spec.id);
  const model = clone(source.scene);
  model.traverse(node => {
    if (node instanceof THREE.Mesh) node.castShadow = node.receiveShadow = true;
  });
  if(spec.wearer) {
    if(!wearer || spec.id!=="gal-b-slippers-3604") throw Error("Invalid slipper attachment");
    const feet:THREE.Mesh[]=[];
    model.traverse(o=>{if(o instanceof THREE.Mesh) feet.push(o)});
    if(feet.length!==2) throw Error("Expected one mesh per foot");
    feet.sort((a,b)=>a.position.x-b.position.x).forEach((m,i)=>{
      const geo=m.geometry.clone().center();
      geo.computeBoundingBox();
      const size=geo.boundingBox!.getSize(new THREE.Vector3());
      const shoe=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:(i===0)===(spec.wearer==="hero")?"#ff3537":"#1484fa"}));
      shoe.scale.set(.99/size.x,spec.height/size.y,1.72/size.z);
      shoe.position.set(0,-2+spec.height/2,.29);
      shoe.castShadow=true;
      wearer.footAnchor(i===0?"R":"L").add(shoe);
    });
    return ()=>{};
  }
  const bounds = new THREE.Box3().setFromObject(model, true);
  const height = bounds.max.y - bounds.min.y;
  if (!(height > 0)) throw Error("GLB tanpa tinggi: " + spec.id);
  const group = new THREE.Group();
  const scale = spec.height / height;
  model.position.sub(bounds.getCenter(new THREE.Vector3()).setY(bounds.min.y));
  const base = new THREE.Group();
  base.add(model);
  base.scale.setScalar(scale);
  group.add(base);
  if (spec.shadow) group.add(contactShadow(spec.shadow, 0.55));
  scene.add(group);
  // Rotate the leaf and handle about the authored origin of the leaf.
  const pivot = new THREE.Group();
  if (spec.hinge) {
    const parts = spec.hinge.nodes.map(name => {
      const node = model.getObjectByName(name);
      if (!node) throw Error(spec.id + ": node tidak ditemukan " + name);
      return node;
    });
    model.add(pivot);
    pivot.position.copy(model.worldToLocal(parts[0].getWorldPosition(new THREE.Vector3())));
    parts.forEach(node => pivot.attach(node));
  }
  const mixer = new THREE.AnimationMixer(model);
  if (spec.clip) {
    const clip = THREE.AnimationClip.findByName(source.animations, spec.clip);
    if (!clip) throw Error(spec.id + ": klip tidak ditemukan " + spec.clip);
    mixer.clipAction(clip).play();
  }
  const paths = [0,1,2].map(i => spec.path?.map(k => ({ f:k.f, v:k.pos[i], ease:k.ease ?? "linear" })));
  return (f: number) => {
    group.position.set(...spec.pos);
    paths.forEach((keys, i) => { if (keys) group.position.setComponent(i, evalTrack(keys, f)); });
    group.rotation.y = THREE.MathUtils.degToRad(spec.yaw ?? 0);
    if (spec.tilt) group.rotation.z = THREE.MathUtils.degToRad(evalTrack(spec.tilt, f));
    if (spec.hinge) pivot.rotation.y = THREE.MathUtils.degToRad(evalTrack(spec.hinge.keys, f));
    if (spec.clip) mixer.setTime(Math.max(0, f + (spec.offset ?? 0)) * (spec.speed ?? 1) / 30);
  };
}
