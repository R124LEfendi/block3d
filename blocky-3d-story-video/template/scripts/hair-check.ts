import * as THREE from "three";
import { headGeometry } from "../src/engine/avatar/build";
import { buildHair } from "../src/engine/avatar/hair";
import type { CharacterDef } from "../src/schema/cast";

// Sample the flat crown and the rounded shoulder where skin broke through H05.
const scalp = new THREE.Mesh(headGeometry());
export function assertCrown(hair: THREE.Group, label: string) {
  hair.updateMatrixWorld(true);
  // Moving tips can mask holes at rest. Only permanent coverage counts.
  const cover = hair.children.filter(mesh => mesh.name !== "hairTips");
  const ray = new THREE.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  for (const radius of [0, .08, .16, .24, .32, .36, .4, .44, .48, .5, .52]) {
    for (let i = 0; i < (radius ? 48 : 1); i++) {
      const angle = i * Math.PI / 24;
      ray.ray.origin.set(radius * Math.cos(angle), 3, radius * Math.sin(angle));
      const skin = ray.intersectObject(scalp)[0]?.point.y ?? 1.2;
      const top = ray.intersectObjects(cover, true)[0]?.point.y ?? -Infinity;
      if (top < skin + .005) {
        throw new Error(`GAGAL rambut ${label} r=${radius} sektor=${i}: ${top.toFixed(3)} vs kepala ${skin.toFixed(3)}. Perbaiki penutup kepala dan ulangi HairSheet.`);
      }
    }
  }
}

export function checkHair(cast: Record<string, Pick<CharacterDef, "hair">>) {
  for (const [id, {hair}] of Object.entries(cast)) {
    if (hair.style === "bald") continue;
    assertCrown(buildHair(hair.style, hair.color), id + "/" + hair.style);
  }
}
