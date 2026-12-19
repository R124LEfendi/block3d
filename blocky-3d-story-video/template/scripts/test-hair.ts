import assert from "node:assert/strict";
import * as THREE from "three";
import { buildHair } from "../src/engine/avatar/hair";
import { HAIR_STYLES } from "../src/schema/cast";
import { assertCrown, checkHair } from "./hair-check";

for (const style of HAIR_STYLES) {
  checkHair({ extra: { hair: { style, color: "#231A27" } } });
}

// These cuts used to be boxes, a faceted ball or a smooth cap without locks.
for (const style of ["sidePart", "bob", "long", "ponytail", "bun"] as const) {
  const hair = buildHair(style, "#51342B");
  const tips = hair.getObjectByName("hairTips");
  assert.ok(tips instanceof THREE.Mesh, style + " needs layered locks");
  assert.equal(tips.morphTargetInfluences?.length, 2, style + " needs lift and sway");
  hair.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    assert.ok(!(mesh.geometry instanceof THREE.BoxGeometry), style + " has a box");
    const bounds = new THREE.Box3().setFromObject(mesh);
    assert.ok(Number.isFinite(bounds.max.y), style + " has invalid coordinates");
  });
}

// The old H05 dome covered the centre but exposed a ring at its outer edge.
const bad = new THREE.Group();
const dome = new THREE.Mesh(new THREE.SphereGeometry(.66, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2));
dome.scale.y = .36 / .66;
dome.position.y = .92;
bad.add(dome);
assert.throws(() => assertCrown(bad, "H05"), /GAGAL rambut H05 r=0\.4/);
const ring = new THREE.Mesh(new THREE.RingGeometry(.15, .75, 48));
ring.rotation.x = -Math.PI / 2;
ring.position.y = 1.4;
bad.clear().add(ring);
assert.throws(() => assertCrown(bad, "ring"), /GAGAL rambut ring r=0 sektor/);
console.log(`OK · ${HAIR_STYLES.length} styles including bald exemption · rejected old H05 and open centre`);
