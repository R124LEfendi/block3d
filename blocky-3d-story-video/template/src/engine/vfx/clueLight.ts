import * as T from "three";
import type { VfxBuilder } from "./index";
import { clueParams } from "../../schema/shots";

// Positions and targets are world coordinates. A grip replaces only the source.
export const clueLight: VfxBuilder = (input) => {
  const p = clueParams.parse(input);
  const object = new T.Group();
  const torch = p.mode === "torch";
  const light = new T.SpotLight(p.color ?? (torch ? "#ffe8bc" : "#bbebff"),
    0, p.range ?? 24, (p.angle ?? (torch ? 14 : 22))*Math.PI/180, .57, 2);
  light.castShadow = p.shadow ?? true;
  light.shadow.mapSize.set(512,512);
  light.shadow.bias = -.00025;
  light.shadow.normalBias = .012;
  light.shadow.camera.near = .08;
  object.add(light, light.target);
  const keys=p.keys, target=new T.Vector3(), origin=new T.Vector3();
  return {object, update(frame) {
    let j=1;
    while(j<keys.length-1 && keys[j].f<frame) j++;
    const a=keys[j-1], b=keys[j];
    const t=T.MathUtils.smoothstep(frame,a.f,b.f);
    light.position.set(0,0,0);
    if (!p.grip) light.position.fromArray(a.from!).lerp(origin.fromArray(b.from!),t);
    light.target.position.fromArray(a.to).lerp(target.fromArray(b.to),t).sub(object.position);
    const power=T.MathUtils.lerp(a.power,b.power,t);
    light.intensity=light.position.distanceToSquared(light.target.position)<.001 ? 0 : power;
  }};
};
