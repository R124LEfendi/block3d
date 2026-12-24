import { hairGuides, type GuidedStyle } from "./hairGuides";
import * as THREE from "three";
import { rng } from "../core/rng";

type Point = [number, number, number];
const tau = Math.PI * 2;
const V = THREE.Vector3;

// Fine variations follow each lock's UVs, so they remain attached when the head
// turns. Mipmaps fade them to a single tone on distant characters.
let fibres: THREE.DataTexture | undefined;
function strandTexture() {
  if (fibres) return fibres;
  const width = 1024, height = 128;
  const pixels = new Uint8Array(width * height * 4);
  const rand = rng(4873);
  const tones = Array.from({length: 220}, () => (rand() - 0.5) * 74);
  for (let y = 0; y < height; y++) {
    const t = y / height;
    for (let x = 0; x < width; x++) {
      const a = tau * x / width;
      const u = a + .044 * Math.sin(5 * t + 3 * a) + .018 * Math.sin(8 * t - 6 * a);
      const k = u / tau * tones.length + tones.length;
      const f = k % 1, i = Math.floor(k);
      const fine = THREE.MathUtils.lerp(tones[i % tones.length], tones[(i+1) % tones.length], f);
      const value = 172 + fine + 6 * Math.cos(u*59) + 7 * Math.sin(u*131 + 3*t) + 6 * Math.sin(212*u);
      const idx = (y*width + x)*4;
      const warmth = 8*Math.sin(79*u) + .19*fine;
      pixels[idx] = Math.min(255,value+warmth);
      pixels[idx+1] = Math.min(255,value);
      pixels[idx+2] = Math.min(255,value-warmth);
      pixels[idx+3] = 255;
    }
  }
  fibres = new THREE.DataTexture(pixels, width, height);
  fibres.wrapS = THREE.RepeatWrapping;
  fibres.generateMipmaps = true;
  fibres.minFilter = THREE.LinearMipmapLinearFilter;
  fibres.magFilter = THREE.LinearFilter;
  fibres.anisotropy = 4;
  fibres.needsUpdate = true;
  return fibres;
}

// The hairline is higher above the brows and descends around the ears and nape.
function baseHair() {
  const dome = new THREE.SphereGeometry(1, 48, 20, 0, tau, 0, Math.PI * .62);
  const p = dome.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const t = Math.acos(Math.min(1, p.getY(i))) / (Math.PI * .62);
    const angle = Math.atan2(x, z);
    const front = THREE.MathUtils.smoothstep(Math.cos(angle), -.68, .68);
    const edge = .36 + .69*front + .02*Math.sin(5*angle);
    const r = .665 - .08*THREE.MathUtils.smoothstep(t, .87, 1);
    p.setXYZ(i, x*r, 1.48 - (1.48-edge)*Math.pow(t,1.85), z*r);
  }
  dome.computeVertexNormals();
  return dome;
}

export function layeredHair(style: GuidedStyle | "curly" | "spikyTop" | "curtain" | "wavyFringe" | "windswept" | "twinTails", color: string) {
  const hair = new THREE.Group();
  const feathered = style === "twinTails" ||  style === "curtain" || style === "wavyFringe" || style === "windswept";
  const guided = !feathered && style !== "spikyTop" && style !== "curly";
  const curly = style === "curly";
  const tint = new THREE.Color(color);
  const base = new THREE.Mesh(baseHair(), new THREE.MeshStandardMaterial({color:tint, roughness:.86}));
  base.castShadow = true;
  hair.add(base);
  const rand = rng(curly ? 805 : 417);
  const positions: number[] = [], uv: number[] = [], colors: number[] = [], indices: number[] = [];
  const lift: number[] = [], sway: number[] = [];
  const segments = feathered || guided ? 44 : 28, sides = 16;

  // Sweep a tapering cross-section along a guide. Parallel transport keeps the
  // strand direction continuous around bends. All locks share one draw call.
  let flatten = false;
  // Separate stream preserves the original haircut and animation when adding wisps.
  const detail = rng(9127);
  const layers = rng(814);
  function lock(radius: number, ...points: Point[]) {
    sweep(radius, points, false);
    if (radius < .065) return;
    // Overlapping ribbons hug the main lock. Offset sideways and stagger the tips.
    const side = layers() < .5 ? -1 : 1;
    for (const sign of [side,-side]) {
      const height = (.46+.26*layers())*radius;
      const spread = sign*(.27+.38*layers())*radius;
      const drop = (.08-layers()*.31)*radius;
      const guide = points.map(([x,y,z],i):Point => {
        const t=i/(points.length-1);
        const offset = new V(x,y-1,z).normalize().multiplyScalar(height*Math.sin(t*2.6))
          .addScaledVector(new V(z,0,-x).normalize(),spread*Math.sin(t*2));
        return [x+offset.x,y+offset.y+drop*t*t,z+offset.z];
      });
      sweep(radius*(.18+.11*layers()),guide,true);
    }
    if (layers() > .32) return;
    const end = points[points.length-1];
    const root = points[points.length-2];
    const offset = new V(end[0],end[1]-1,end[2]).normalize().multiplyScalar(radius*.42)
      .addScaledVector(new V(end[2],0,-end[0]).normalize(),side*radius*.73);
    sweep(.006+.004*layers(),[root,[end[0]+offset.x,end[1]+offset.y,end[2]+offset.z]],true);
  }
  function sweep(radius: number, points: Point[], fine: boolean) {
    const nodes = points.map(p => new V(...p));
    const first = nodes[0], last = nodes[nodes.length-1];
    // A single quadratic arc has no inflection. Keep small tips close to the chord.
    const middle = first.clone().lerp(last,.5);
    const bend = nodes.length === 2 ? new V(last.x,last.y-1,last.z)
      : nodes[Math.floor(nodes.length/2)].clone().sub(middle);
    const axis = last.clone().sub(first).normalize();
    bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    const path = radius < .06 && (!fine || nodes.length === 2)
      ? new THREE.QuadraticBezierCurve3(first,middle.addScaledVector(bend,.19*first.distanceTo(last)),last)
      : new THREE.CatmullRomCurve3(nodes);
    const steps = fine ? 14 : segments;
    const frames = path.computeFrenetFrames(steps, false);
    const start = positions.length / 3;
    const random = fine ? detail : rand;
    const shift = random(), tone = 1.19 + 1.04*random();
    const pigment = tint.clone().offsetHSL((detail()-.5)*.043,(detail()-.5)*.11, (detail()-.4)*.056);
    if (fine && radius < .012) pigment.lerp(new THREE.Color("#ffdda9"),.045);
    for (let i=0; i<=steps; i++) {
      const t=i/steps, center=path.getPointAt(t);
      const width = radius * (.015 + Math.pow(Math.sin(Math.PI * t), curly ? .52 : .68) * (1.31-.64*t));
      const sheen = Math.exp(-Math.pow((t-.39-.06*shift)/.075,2));
      const hue = pigment.clone().multiplyScalar((1+.3*sheen)*tone*(feathered || guided ? 1.35 : 1)*(.66+.53*Math.sin(t*Math.PI)));
      const outward = new V(center.x,center.y-1,center.z).normalize();
      outward.addScaledVector(frames.tangents[i],-outward.dot(frames.tangents[i])).normalize();
      for (let j=0; j<=sides; j++) {
        const a=tau*j/sides;
        const r=width*(1+.033*Math.sin(a*4 + t*3 + shift*tau));
        const point = center.clone().addScaledVector(frames.normals[i], r*Math.cos(a))
          .addScaledVector(frames.binormals[i], r*Math.sin(a));
        if (flatten && radius > .012) point.addScaledVector(outward,-.48*(point.dot(outward)-center.dot(outward)));
        positions.push(point.x, point.y, point.z);
        // Pin roots, let free ends lag behind each gesture.
        const weight = t*t*(.65+.35*shift)*(curly ? .75 : 1);
        lift.push(0, .092*weight, .018*weight);
        sway.push(.082*weight, 0, 0);
        colors.push(hue.r,hue.g,hue.b);
        uv.push(j/sides+shift,t);
        if (i && j) {
          const d=start+i*(sides+1)+j, b=d-sides-1;
          indices.push(b-1,b,d, b-1,d,d-1);
        }
      }
    }
  }

  if (guided) {
    flatten = true;
    hairGuides(style, lock, rand);
  } else {
    // Feathered temples and layered sides, shared by both silhouettes.
    for (const sign of [-1,1]) {
      for(let i=0; i<8; i++) {
        const a=1.05+i*.28;
        const radial = (r:number, y:number, da:number):Point => [sign*r*Math.sin(a+da), y, r*Math.cos(a+da)];
        const bottom = .61 - .28*i/7 + .115*rand();
        const sweep = .13+.19*rand();
        lock(.095+.026*rand(),radial(.44,1.28,.17),radial(.59,1.1,.04),radial(.61,.84,.11),radial(.616,bottom,sweep));
      }
    }
    if (feathered) {
      flatten = true;
      // Vary part, fall and curl independently. Small wisps break up the outline.
      const wavy = style === "wavyFringe" || style === "windswept";
      const part = style === "windswept" ? -.32 : wavy ? -.17 : .035;
      if (style === "windswept") {
        for (let i=0;i<16;i++) {
          const t=i/15;
          lock(.045+.05*rand(),[-.33,1.39,.16-t*.46],[-.12,1.55,.48-t*.87],
            [.28,1.55+.13*rand(),.57-t*1.06],[.61,1.32+.16*rand(),.51-t*.99],
            [.66+.19*rand(),1.12+.33*rand(),.54-t*1.03]);
        }
      }
      if (style === "twinTails") {
        for (const s of [-1,1]) for (let i=0;i<14;i++) {
          const a=tau*i/14, x=.14*Math.cos(a), z=.17*Math.sin(a);
          lock(.107,[s*.39,1.22,-.26],[s*.65,1.32,-.37],
            [s*(.86+x),1.25+x,-.4+z],[s*(.92+x),.76,-.43+z],
            [s*(.8+x),.24,-.54+z],[s*(.93+x),-.13-.32*rand(),-.48+z]);
        }
      }
      for (const sign of [-1,1]) {
        for (let i=0;i<10;i++) {
          const a = .77 + i*.247;
          const fall = .91 + .23*rand() - i*.047;
          const bend = .22*rand() - .06;
          const p = (r:number,y:number,da:number):Point =>
            [part*(1-r)+sign*r*Math.sin(a+da),y,r*Math.cos(a+da)];
          lock(.149+.045*rand(),p(.03,1.36,0),p(.27,1.54-.07*i/10,-.24),
            p(.56,1.37+.08*rand(),-.15),p(.67,fall+.17,0),p(.73+.11*rand(),fall,bend));
          lock(.03+.028*rand(),p(.32,1.43,-.2),p(.58,1.42,-.08),
            p(.695,fall+.22,.05),p(.82+.045*rand(),fall+.17*rand(),bend+.16));
        }
        for(let i=0;i<4;i++) {
          const h = 1.55+.085*rand();
          lock(.014+.016*rand(),[part,1.41,.15],[part+sign*.16,h,.21-i*.12],
            [sign*.39,h-.05,.25-i*.12],[sign*(.5+.13*rand()),h-.04-.17*rand(),.21-i*.12]);
        }
      }
      if (!wavy) {
        lock(.018,[-.14,1.48,.29],[-.29,1.6,.33],[-.48,1.5,.38],[-.59,1.47,.34]);
        lock(.021,[.04,1.42,.33],[.22,1.54,.46],[.41,1.36,.59],[.54,1.16,.54],[.7,1.13,.39]);
        for(const s of [-1,1]) {
          lock(.158,[part,1.36,.14],[s*.18,1.5,.36],[s*.37,1.31,.54],[s*.51,1.09,.48],[s*.73,1.03,.32]);
          lock(.11,[part,1.4,.28],[s*.14,1.4,.52],[s*.23,1.21,.655],[s*.36,1.02,.59],[s*.52,.96,.48]);
          lock(.062,[part,1.36,.42],[s*.08,1.27,.625],[s*.105,1.09,.69],[s*.2,.91,.64]);
          lock(.021,[s*.04,1.39,.49],[s*.19,1.34,.651],[s*.28,1.14,.68],[s*.46,1.02,.55]);
        }
        lock(.031,[.07,1.36,.51],[.03,1.18,.68],[-.034,1.02,.69],[-.12,.95,.67]);
      } else {
        lock(.159,[-.23,1.32,.29],[.06,1.52,.35],[.32,1.39,.56],[.51,1.2,.53],[.72,1.28,.38]);
        lock(.137,[-.19,1.33,.27],[-.38,1.41,.42],[-.45,1.2,.54],[-.58,1.03,.46],[-.7,1.09,.36]);
        for (let i=0;i<5;i++) {
          const x=i*.176-.35, y=[1.03,.96,1.02,.94,1.06][i], z=.68-.58*x*x;
          const curl=[-.07,-.1,.085,.13,.14][i];
          lock(.105+.025*rand(),[part,1.36,.31],[x-.5*curl,1.34+.065*rand(),z-.13],
            [x+.28*curl,1.17,z],[x+.16*curl,y+.023,z+.02],[x+curl,y+.016,z]);
          lock(.018,[x-.09,1.31,z-.08],[x+.41*curl,1.23,z+.072],[x-.2*curl,y+.06,z+.097],[x+.82*curl,y-.028,z+.02]);
        }
      }
    } else if (!curly) {
      // Side part, long swept crest, then progressively shorter pieces behind it.
      for (let i=0;i<6;i++) {
        const z=.31-i*.145, lift=.14*Math.cos((i-1)*.6);
        lock(.205, [.46,1.05,z], [.26,1.34+lift,z+.05], [-.19,1.39+lift,z+.03],
          [-.57,1.19+lift,z], [-.72+.045*i,1.31+lift-.054*i,z-.07-.009*i]);
      }
      lock(.175,[.42,1.08,.35],[.24,1.35,.51],[-.14,1.28,.58],[-.49,1.13,.47],[-.72,1.15,.42]);
      lock(.108,[.33,1.18,.46],[.16,1.21,.6],[-.17,1.11,.63],[-.42,.99,.54]);
      lock(.055,[.19,1.17,.6],[.06,1.1,.64],[-.21,1.02,.635],[-.31,.94,.59]);
      lock(.13,[.32,1.18,.31],[.45,1.23,.45],[.59,1.06,.38],[.62,.83,.25]);
      lock(.075,[.36,1.23,.39],[.38,1.1,.54],[.52,1.01,.44],[.58,.83,.32]);
      lock(.093,[.24,1.36,.18],[.09,1.59,.15],[-.24,1.65,.12],[-.53,1.53,.05]);
    } else {
      // Loose C-shaped curls in staggered rows. Stems tuck into the scalp.
      for(let row=0;row<3;row++) {
        const count=[12,9,5][row], radius=[.53,.39,.18][row];
        for(let i=0;i<count;i++) {
          const a=tau*(i+.36*row)/count, dir=i%3===0?-1:1;
          const h=[1.12,1.34,1.48][row]+.09*(rand()-.5);
          const point=(side:number,y:number,depth:number):Point=>[
            (radius+depth)*Math.sin(a)+side*dir*Math.cos(a),h+y,
            (radius+depth)*Math.cos(a)-side*dir*Math.sin(a)];
          lock(.118+.035*rand(),point(-.16,-.09,-.16),point(-.115,.09,-.025),
            point(.08,.115,.04),point(.14,-.026,.093),point(.048,-.095-.05*rand(),.11),point(-.042,-.052-.05*rand(),.12));
        }
      }
      lock(.083,[.17,1.25,.55],[.08,1.15,.667],[.09,1.02,.69],[.18,.99,.643],[.22,1.04,.63]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [lift,sway].map(values=>new THREE.Float32BufferAttribute(values,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Match the two sides of the UV seam to avoid a hard highlight on every curl.
  const normal = geo.attributes.normal;
  for (let i=0; i<normal.count; i+=sides+1) {
    const n = new V().fromBufferAttribute(normal,i).add(new V().fromBufferAttribute(normal,i+sides)).normalize();
    for (const j of [i,i+sides]) normal.setXYZ(j,n.x,n.y,n.z);
  }
  const strands = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors:true, map:strandTexture(), roughness:.61,
  }));
  strands.name = "hairTips";
  strands.castShadow = true;
  hair.add(strands);
  return hair;
}
