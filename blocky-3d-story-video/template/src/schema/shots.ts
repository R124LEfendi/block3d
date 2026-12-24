// Data contract for a video's shots (shots.json). An agent authors this file; it never edits engine code.
// Frames inside a shot are local (0 = the shot's first frame). Camera keys may start before 0 so that a whip-in is
// already moving on the first frame.
import { z } from "zod";
import { castFile } from "./cast";

const v3 = z.tuple([z.number(), z.number(), z.number()]);
export const clueParams = z.object({
  type:z.literal("clueLight"), mode:z.enum(["torch","platform"]),
  color:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  range:z.number().min(1).max(100).optional(), angle:z.number().min(3).max(55).optional(),
  shadow:z.boolean().optional(),
  grip:z.object({actor:z.number().int().nonnegative(),side:z.enum(["L","R"])}).strict().optional(),
  keys:z.array(z.object({f:z.number().int().nonnegative(),from:v3.optional(),to:v3,
    power:z.number().min(0).max(500)}).strict()).min(2)
}).strict().superRefine((p,ctx)=>{
  p.keys.forEach((k,i)=>{
    if(i && k.f-p.keys[i-1].f<6) ctx.addIssue({code:"custom",path:["keys",i],message:"Separate light keys by at least 6 frames"});
    if(!!k.from===!!p.grip) ctx.addIssue({code:"custom",path:["keys",i],message:"Use a grip or key sources, never both"});
  });
});
const camKey = z.object({ f: z.number(), pos: v3, target: v3, ease: z.string().optional() }).strict();
const shake = z.object({
  f0: z.number(), f1: z.number(), ampDeg: z.tuple([z.number(), z.number()]),
  mode: z.enum(["alt", "random"]).optional(), decay: z.number().optional(), bursts: z.number().optional(),
}).strict();

export const actorSpec = z.object({
  /** key in the cast file */
  character: z.string(),
  stair: z.object({from:z.number(),to:z.number(),rise:z.number().positive(),frames:z.number().positive()}).optional(),
  lift: z.tuple([z.number(), z.number(), z.number().positive()]).optional(), // start height, end height, duration frames
  pos: z.tuple([z.number(), z.number()]), // x, z on the ground
  yaw: z.number().optional(), // degrees; 0 faces +Z
  /** clips layered in start order: a later clip overrides the channels it animates */
  clips: z.array(z.object({ clip: z.string(), at: z.number() }).strict()).optional(),
  /** face decal swaps: the expression shown from local frame f on */
  faces: z.array(z.object({ f: z.number(), v: z.string() }).strict()).optional(),
  /** travel across the ground: positions at local frames (linear in between). Walk and run clips step in time with the distance covered */
  path: z.array(z.object({ f: z.number(), pos: z.tuple([z.number(), z.number()]) }).strict()).optional(),
  /** local frame ranges in which this character is speaking: the mouth moves */
  talk: z.array(z.tuple([z.number(), z.number()])).optional(),
  /** where the eyes look, as an offset of the pupils (x: + = to the viewer's right, y: + = down; about -0.05..0.05) */
  look: z.tuple([z.number(), z.number()]).optional(),
  /** false = never blink (default: blinks every 2.5 to 4 seconds) */
  reaction: z.object({
    at: z.number().int().nonnegative(), x: z.number().min(-1).max(1), y: z.number().min(-1).max(1),
    eyesOnly: z.boolean().optional(), strength: z.number().min(0).max(1).optional(),
  }).strict().optional(),
  blink: z.boolean().optional(),
  contactShadow: z.number().min(0).max(1).optional(),
  /** item carried in the right hand */
  prop: z.enum(["spear"]).optional(),
  propColor: z.string().optional(),
}).strict();

const sceneryParams = z.discriminatedUnion("place", [
  z.object({
    type: z.literal("scenery"), place: z.literal("street"),
    day: z.boolean().optional(), wet: z.boolean().optional(), traffic: z.boolean().optional(),
    school: z.boolean().optional(), shop: z.boolean().optional(), offset: z.number().int().nonnegative().optional(),
    schoolName: z.string().trim().min(1).max(22).optional(), shopName: z.string().trim().min(1).max(22).optional(),
    freeze: z.literal(false).optional(),
  }).strict(),
  z.object({
    type: z.literal("scenery"), place: z.literal("laundry"),
    freeze: z.boolean().optional(), offset: z.number().int().nonnegative().optional(),
    day: z.literal(false).optional(), school: z.literal(false).optional(), shop: z.literal(false).optional(),
    wet: z.literal(false).optional(), traffic: z.literal(false).optional(),
  }).strict(),
]);

export const shotSpec = z.object({
  id: z.string(),
  frames: z.number().int().positive(),
  set: z.string(),
  setParams: z.record(z.unknown()).optional(),
  look: z.string(),
  actors: z.array(actorSpec),
  models: z.array(z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]+$/),
    tilt: z.array(z.object({f:z.number(),v:z.number(),ease:z.string().optional()}).strict()).min(1).optional(),
    wearer: z.string().optional(), height: z.number().positive(), pos: v3, yaw: z.number().optional(),
    path: z.array(z.object({ f: z.number(), pos: v3, ease: z.string().optional() }).strict()).min(2).optional(),
    clip: z.string().optional(), speed: z.number().positive().optional(), offset: z.number().optional(),
    shadow: z.number().positive().optional(),
    hinge: z.object({
      nodes: z.array(z.string()).min(1),
      keys: z.array(z.object({ f: z.number(), v: z.number(), ease: z.string().optional() }).strict()).min(1),
    }).strict().optional(),
  }).strict()).optional(),
  camera: z.object({
    move: z.object({
      from: z.number().int().nonnegative(), to: z.number().int().positive(),
      arc: z.number().min(-25).max(25).optional(), push: z.number().min(-.3).max(.3).optional(),
    }).strict().refine(m => m.to > m.from && !!(m.arc || m.push), "Camera move requires a duration and travel").optional(),
    fov: z.number().min(10).max(100).optional(), keys: z.array(camKey).min(1), shake: z.array(shake).optional(), roll: z.number().optional() }).strict(),
  /** where the sun's shadow box sits and how wide it is (studs). Default: around the first actor, 14 studs */
  shadow: z.object({ focus: v3, extent: z.number().positive() }).strict().optional(),
  /** effects: { type: "embers" | "flame" | "fireballs" | "rain" | "steam" | "water", ...parameters } */
  vfx: z.array(z.object({ type: z.string() }).passthrough().superRefine((fx, ctx) => {
    if (fx.type === "clueLight") {
      const light = clueParams.safeParse(fx);
      if (!light.success) for(const issue of light.error.issues) ctx.addIssue(issue);
      return;
    }
    if (fx.type !== "scenery") return;
    const result = sceneryParams.safeParse(fx);
    if (!result.success) {
      for (const issue of result.error.issues) ctx.addIssue(issue);
    } else if (result.data.school && result.data.shop) {
      ctx.addIssue({code: "custom", message: "Choose a school or shop per shot"});
    }
  })).optional(),
  crowds: z.array(z.object({
    palette: z.enum(["fire", "water"]), count: z.number().int().min(1).max(2000), area: z.tuple([z.number(), z.number(), z.number(), z.number()]),
    facing: z.number().optional(), cheer: z.number().min(0).max(1).optional(), spears: z.number().min(0).max(1).optional(), seed: z.number().optional(),
    mood: z.string().optional(), walk: z.number().min(0).max(1).optional(), walkDir: z.number().optional(), bothWays: z.boolean().optional(), speed: z.number().optional(), run: z.boolean().optional(),
  }).strict()).optional(),
  /** per-shot overrides of the look preset (merged per top-level key: sky, fog, lights, post) */
  lookOverrides: z.record(z.unknown()).optional(),
  /** "auto" (default) blurs frames where the camera turns or travels fast; "off"; or explicit local frame ranges */
  motionBlur: z.union([z.literal("auto"), z.literal("off"), z.array(z.tuple([z.number(), z.number()]))]).optional(),
  /** local frame shown on the shot's first frame (default 0). Storyboards use it to show one chosen frame per shot */
  startAt: z.number().optional(),
}).strict();

export const shotsFile = z.object({ fps: z.literal(30), width: z.number().int(), height: z.number().int(), shots: z.array(shotSpec).min(1),
  /** the characters of this video (same format as cast.json); optional */
  cast: castFile.optional() }).strict();
export type ShotSpec = z.infer<typeof shotSpec>;
export type ShotsFile = z.infer<typeof shotsFile>;
