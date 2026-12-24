// Shot-local time only. Remotion can evaluate samples in any order.
import type { Pose } from "./clips";
export type Move = { from: number; to: number; arc?: number; push?: number };
export type Reaction = { at: number; x: number; y: number; strength?: number; eyesOnly?: boolean };

function ramp(u: number) {
  const t = Math.max(0, Math.min(1, u));
  return t*t*(3-2*t);
}

export function moveProgress(m: Move, f: number) {
  return ramp((f-m.from)/(m.to-m.from));
}

// Eyes acquire a target, then the head turns, then the upper body settles.
// Quantize pupil offsets to bound the face texture cache across subframes.
export function react(p: Pose, r: Reaction, f: number, base?: [number, number]): [number, number] | undefined {
  const t = f-r.at;
  if (t < 0) return base;
  const eyes = ramp(t/3);
  const turn = ramp((t-2)/9);
  const settle = ramp((t-7)/10);
  const weight = r.eyesOnly ? 0 : (r.strength ?? 1);
  const add = (key: string, v: number) => { if (v) p[key]=(p[key]??0)+weight*v; };
  if (weight) {
    add("headYaw", r.x*(19*turn-3*settle));
    add("headPitch", r.y*12*turn+2*(turn-settle));
    add("headRoll", -r.x*3*settle);
    add("torsoPitch", (1.8+2*r.y)*settle);
    add("hairSway", -.3*r.x*(turn-settle));
  }
  const pupil = (v: number, start: number) =>
    Math.round(100*(start*(1-eyes)+v*eyes*(.05-.02*weight*turn)))/100;
  return [pupil(r.x,base?.[0]??0),pupil(r.y,base?.[1]??0)];
}
