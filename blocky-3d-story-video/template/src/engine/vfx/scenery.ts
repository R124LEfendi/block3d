import * as T from "three";
import { softDiscTexture } from "../tex/textures";
import { surfaceMaps } from "../tex/surfaces";
import { rng } from "../core/rng";
import type { VfxBuilder } from "./index";

// Additive scenery for a street or a wash room. Ground y=0, camera on +Z.
export const scenery: VfxBuilder = (p) => {
  const object = new T.Group();
  const updates: ((f: number) => void)[] = [];
  const random = rng(584);
  const surface = surfaceMaps();
  const disc = softDiscTexture();
  const navy = "#152439",
    warm = "#ffbd68",
    ice = "#8cedff";
  const cube = new T.BoxGeometry(),
    leaf = new T.DodecahedronGeometry(1, 0);
  function box(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    parent = object,
    geo: T.BufferGeometry = cube,
  ) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, roughness: 0.64 }));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function lit(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    const m = box(c, x, y, z, w, h, d);
    m.material.emissive.set(c);
    m.material.emissiveIntensity = 0.68;
    return m;
  }
  function halo(c: string, x: number, y: number, z: number, size: number) {
    const m = new T.Sprite(
      new T.SpriteMaterial({
        map: disc,
        color: c,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.31,
        depthWrite: false,
      }),
    );
    m.position.set(x, y, z);
    m.scale.setScalar(size);
    object.add(m);
  }
  function lamp(c: string, x: number, y: number, z: number, intensity: number) {
    const m = new T.PointLight(c, intensity, 13);
    m.position.set(x, y, z);
    object.add(m);
    return m;
  }
  function sign(text: string, x: number, y: number, z: number, w: number, h: number, bg: string) {
    const el = document.createElement("canvas");
    el.width = 768;
    el.height = 128;
    const ctx = el.getContext("2d")!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 768, 128);
    ctx.strokeStyle = "#ffd790";
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, 750, 110);
    ctx.fillStyle = "#fff4ce";
    ctx.font = "bold 78px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, 384, 91, 700);
    const map = new T.CanvasTexture(el);
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    m.position.set(x, y, z);
    object.add(m);
  }

  if (p.place === "laundry") {
    lamp(ice, -2, 6, 2, 9);
    lamp("#ff936f", 3.7, 5, 5.8, 10);
    for (const side of [-1, 1]) {
      const x = side * 2.67;
      box("#214b69", x, 3.3, 0.63, 0.11, 6.54, 0.16);
      lit(ice, x, 4, 0.73, 0.04, 4.8, 0.07);
      // Stacks alternate between warm cotton and cool linen.
      for (let i = 0; i < 4; i++) {
        const towel = box(
          ["#e26656", "#f5ca82", "#468fa0", "#fcf4db"][i],
          x + side * 0.45,
          6.67 + i * 0.31,
          -0.42,
          2.32 - i * 0.11,
          0.29,
          1.68,
        );
        towel.rotation.y = 0.09 * Math.sin(i);
        towel.material.map = surface("denim");
        box("#ffead4", x + side * 0.9, 6.67 + i * 0.31, 0.53, 0.11, 0.29, 0.04);
      }
      for (let i = 0; i < 2; i++) {
        const bx = side * (1.12 + 0.68 * i);
        box(i ? "#ff9368" : "#41bdb3", bx, 7, -0.32, 0.54, 1, 0.56);
        box(navy, bx, 7.61, -0.32, 0.33, 0.23, 0.36);
        box("#f9eed1", bx, 6.98, -0.02, 0.44, 0.4, 0.05);
        box(i ? "#fc8e49" : "#128e8d", bx, 6.98, 0.02, 0.21, 0.21, 0.02).rotation.z = 0.78;
      }
      const bx = side * 2.94,
        bz = 3.18;
      for (const y of [0.16, 0.57, 1, 1.43]) box("#e77a45", bx, y, bz, 2.03, 0.15, 1.4);
      for (let i = -4; i <= 4; i++) box("#ffab61", bx + i * 0.23, 0.8, bz + 0.67, 0.105, 1.3, 0.09);
      for (const end of [-1, 1])
        for (let i = -2; i <= 2; i++) box("#fe9856", bx + end * 0.97, 0.8, bz + i * 0.27, 0.12, 1.3, 0.11);
      for (let i = 0; i < 6; i++)
        box(
          i % 2 ? "#9dd4ff" : "#ffe3a2",
          bx + random() - 0.5,
          1.43 + random() * 0.22,
          bz,
          0.51,
          0.37,
          0.51,
          object,
          leaf,
        );
    }
    sign("WASH  •  DRY", 0, 10.25, -2.54, 6.2, 1.02, "#205e78");
    if (p.freeze) {
      const flash = lamp("#9befff", 0, 5, 7, 0);
      updates.push((f) => {
        flash.intensity = 12 * Math.exp(-Math.pow((f - 6) / 4, 2));
      });
    }
  } else if (p.place === "street") {
    // Two roof slopes and narrow eaves read as houses against the sky.
    for (let j = -2; j <= 2; j++) {
      const x = j * 6,
        y = 6 + (j % 2 === 0 ? 0 : 1.12);
      if (y > 6) box("#394a70", x, 6.5, -5, 5.94, 1.12, 4);
      for (const s of [-1, 1]) {
        const roof = box(j % 2 ? "#753c48" : "#ad533b", x + s * 1.59, y + 0.55, -5, 3.55, 0.23, 5.25);
        roof.rotation.z = -s * 0.4;
      }
      box(navy, x, y, -2.83, 6.45, 0.23, 0.68);
      for (let k = 0; k < 4; k++) box("#804644", x, y + 0.2 + k * 0.245, -2.91, 5.1 - 1.21 * k, 0.26, 0.13);
    }
    for (const side of [-1, 1]) {
      const x = side * 4.13;
      box("#563937", x, 2.4, -0.97, 0.45, 4.8, 0.46);
      const crown = new T.Group();
      object.add(crown);
      crown.position.set(x, 3.64, -0.97);
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        box(
          ["#11474b", "#216855", "#4d8757"][i % 3],
          Math.sin(a) * 1.21,
          1.43 + i * 0.18,
          Math.cos(a) * 0.82,
          1.18,
          1.06,
          1.13,
          crown,
          leaf,
        );
      }
      updates.push((f) => {
        crown.rotation.z = 0.045 * Math.sin(f * 0.048 + side) + 0.012 * Math.sin(f * 0.12);
      });
      if (!p.day) {
        halo(warm, side * 3, 6.87, 1.24, 2.78);
        if (p.wet) {
          // Broken bands of reflected light. Batch them in a single draw call.
          const bands = new T.InstancedMesh(
            cube,
            new T.MeshBasicMaterial({
              color: side > 0 ? warm : ice,
              transparent: true,
              opacity: 0.38,
              depthWrite: false,
            }),
            64,
          );
          const m = new T.Matrix4();
          for (let i = 0; i < 64; i++) {
            const u = random();
            m.makeScale(0.05 + random() * 0.84, 0.004, 0.018 + 0.09 * random());
            m.setPosition(side * (2.7 - u * 0.86) + (random() - 0.5) * 1.48, 0.022 + i * 0.0001, 1 + u * 9);
            bands.setMatrixAt(i, m);
          }
          object.add(bands);
        }
      }
    }
    if (p.school) {
      for (const s of [-1, 1]) {
        box("#b94f37", s * 4, 3.76, 0.88, 0.85, 7.52, 1.08);
        box("#f1d298", s * 4, 7.39, 0.88, 1.09, 0.29, 1.31);
      }
      sign(p.schoolName ?? "SD NUSANTARA", 0, 7.42, 1.48, 7.52, 1.04, "#193f55");
    }
    if (p.shop) {
      sign(p.shopName ?? "WARUNG BU SARI", 0, 7, 5.64, 7.5, 1.13, "#8f3723");
      for (let i = -4; i <= 4; i++) lit(warm, i * 0.92, 6.17, 5.54, 0.15, 0.23, 0.16);
      lamp(warm, -2, 5, 6, 23);
    }
    if (!p.day) {
      lamp("#71baff", -4.2, 4.9, 1.8, 12);
      if (p.traffic) {
        const sweep = lamp("#ffcf90", 0, 1.38, 5, 0);
        updates.push((f) => {
          const t = T.MathUtils.clamp(f / 43, 0, 1);
          sweep.position.x = -8 + 16 * t;
          sweep.intensity = 12 * Math.sin(Math.PI * t) ** 2;
        });
      }
    }
    if (p.wet) {
      const spray = new T.InstancedMesh(leaf, new T.MeshBasicMaterial({ color: "#9fdbff" }), 96);
      spray.frustumCulled = false;
      object.add(spray);
      const m = new T.Matrix4();
      updates.push((f) => {
        for (let i = 0; i < 96; i++) {
          const k = Math.floor(i / 4),
            u = ((f + 7 * k) % 21) / 21,
            a = i * 2.37;
          m.makeScale(0.017, 0.052 * (1 - u), 0.017);
          m.setPosition(
            4 * Math.sin(k * 7.11) + 0.32 * u * Math.cos(a),
            0.036 + 0.92 * u * (1 - u),
            2 + (k % 8) + 0.32 * u * Math.sin(a),
          );
          spray.setMatrixAt(i, m);
        }
        spray.instanceMatrix.needsUpdate = true;
      });
    }
  } else throw new Error("scenery.place must be laundry or street");
  return {
    object,
    update(f) {
      for (const tick of updates) tick(f + (p.offset ?? 0));
    },
  };
};
