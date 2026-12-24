// Hair and hats: separate meshes sitting on the head (head: radius 0.6, height 1.2, origin at the chin).
import { layeredHair } from "./locks";
import * as THREE from "three";

export type HairStyle = "sidePart" | "bob" | "long" | "ponytail" | "tufts" | "bun" | "curly" | "spikyTop" | "curtain" | "wavyFringe" | "bald" | "beanie" | "rainHat" | "windswept" | "twinTails" | "baseballCap" | "bucketHat" | "beret";

const cap = (r: number, h: number, seg = 9) => {
  // faceted dome covering the top of the head
  const g = new THREE.SphereGeometry(r, seg, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, h / r, 1);
  return g;
};
const add = (grp: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, p: [number, number, number], rot: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p); m.rotation.set(...rot); m.scale.set(...s);
  m.castShadow = true;
  grp.add(m);
  return m;
};

export const buildHair = (style: HairStyle, color: string) => {
  // Legacy H05 projects must use a full crown even when rendered from saved props.
  if (style === "tufts") return layeredHair("spikyTop", color);
  if (style !== "bald" && style !== "beanie" && style !== "rainHat" && style !== "baseballCap" && style !== "bucketHat" && style !== "beret") return layeredHair(style, color);
  const grp = new THREE.Group();
  if (style === "bald") return grp;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true });
  const R = 0.66;
  switch (style) {
    case "baseballCap":
      mat.flatShading = false;
      add(grp, cap(.71,.58,40), mat,[0,.96,0]);
      add(grp,new THREE.CylinderGeometry(.7,.71,.13,40),mat,[0,.96,0]);
      add(grp,new THREE.SphereGeometry(1,36,12),mat,[0,.92,.62],[.11,0,0],[.61,.045,.54]);
      add(grp,new THREE.SphereGeometry(.065,16,10),mat,[0,1.54,0]);
      break;
    case "bucketHat":
      mat.flatShading = false;
      add(grp,new THREE.CylinderGeometry(.61,.74,.52,40),mat,[0,1.22,0]);
      add(grp,new THREE.CylinderGeometry(.72,.96,.15,40),mat,[0,.91,0]);
      add(grp,new THREE.CylinderGeometry(.73,.75,.065,40),new THREE.MeshStandardMaterial({color:"#efe4ca"}),[0,1.02,0]);
      break;
    case "beret":
      mat.flatShading = false;
      add(grp,new THREE.CylinderGeometry(.69,.68,.18,40),mat,[0,1,0]);
      add(grp,new THREE.SphereGeometry(1,40,20),mat,[-.07,1.22,0],[0,0,.16],[.84,.32,.76]);
      add(grp,new THREE.CylinderGeometry(.034,.05,.12,12),mat,[-.13,1.55,0]);
      break;
    case "rainHat": // a domed hat with a wide brim, lower at the back
      mat.flatShading = false;
      add(grp, cap(R + 0.04, 0.6, 20), mat, [0, 0.8, 0]);
      add(grp, new THREE.CylinderGeometry(R + 0.42, R + 0.5, 0.09, 24), mat, [0, 0.82, -0.06], [-0.12, 0, 0]);
      break;
    case "beanie": // H11
      mat.flatShading = false;
      add(grp, cap(R + 0.03, 0.62, 20), mat, [0, 1.01, 0]);
      add(grp, new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.2, 20), mat, [0, 1.04, 0]);
      break;
  }
  return grp;
};
