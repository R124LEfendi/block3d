import type { ClipId } from '../../types/studio';

export interface ArticulatedPose {
  pelvisY: number;
  pelvisX: number;
  pelvisYaw: number;
  pelvisRoll: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  lShoulderPitch: number;
  lShoulderRoll: number;
  lShoulderYaw: number;
  lElbowPitch: number;
  rShoulderPitch: number;
  rShoulderRoll: number;
  rShoulderYaw: number;
  rElbowPitch: number;
  lHipPitch: number;
  lHipRoll: number;
  lKneePitch: number;
  rHipPitch: number;
  rHipRoll: number;
  rKneePitch: number;
  scaleY: number;
  scaleXZ: number;
  castGlow: number;
}

export function createZeroPose(): ArticulatedPose {
  return {
    pelvisY: 0,
    pelvisX: 0,
    pelvisYaw: 0,
    pelvisRoll: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    lShoulderPitch: 0,
    lShoulderRoll: 0,
    lShoulderYaw: 0,
    lElbowPitch: 0,
    rShoulderPitch: 0,
    rShoulderRoll: 0,
    rShoulderYaw: 0,
    rElbowPitch: 0,
    lHipPitch: 0,
    lHipRoll: 0,
    lKneePitch: 0,
    rHipPitch: 0,
    rHipRoll: 0,
    rKneePitch: 0,
    scaleY: 1,
    scaleXZ: 1,
    castGlow: 0,
  };
}

export const POSE_KEYS = Object.keys(createZeroPose()) as (keyof ArticulatedPose)[];

const sin = Math.sin;
const cos = Math.cos;

/**
 * Evaluates a smooth continuous procedural pose (angles in degrees) at time `t` (seconds).
 * Writes directly into `out` to avoid per-frame allocations.
 */
export function evaluateClip(clip: ClipId, t: number, out: ArticulatedPose): void {
  for (const k of POSE_KEYS) out[k] = 0;
  out.scaleY = 1;
  out.scaleXZ = 1;

  // Natural continuous breathing baseline
  const breath = sin(t * 2.1);

  switch (clip) {
    case 'idle': {
      const sway = sin(t * 0.9);
      const glance = sin(t * 0.55) * 0.65 + sin(t * 1.25) * 0.35;
      out.pelvisY = breath * 0.035;
      out.pelvisX = sway * 0.05;
      out.pelvisRoll = sway * 1.6;
      out.torsoPitch = 1.5 + breath * 1.8;
      out.torsoYaw = -sway * 3.5;
      out.torsoRoll = -sway * 1.8;
      out.headPitch = -breath * 1.5 + sin(t * 0.7) * 2.2;
      out.headYaw = glance * 9;
      out.headRoll = sway * 3.2;
      out.lShoulderPitch = -3 + sin(t * 1.05 + 0.4) * 3.5;
      out.lShoulderRoll = 8 + breath * 2.2;
      out.lElbowPitch = 12 + breath * 3;
      out.rShoulderPitch = 2 - sin(t * 1.05) * 3.5;
      out.rShoulderRoll = 8 + breath * 2.2;
      out.rElbowPitch = 14 - breath * 2.5;
      out.lHipPitch = -2;
      out.lHipRoll = 2.5;
      out.rHipPitch = 2;
      out.rHipRoll = 2.5;
      break;
    }

    case 'walk': {
      const w = t * 5.2;
      const stride = sin(w);
      const bob = Math.abs(cos(w));
      const lLift = Math.max(0, -cos(w));
      const rLift = Math.max(0, cos(w));

      out.pelvisY = bob * 0.14 - 0.06;
      out.pelvisX = stride * 0.08;
      out.pelvisYaw = -stride * 9;
      out.pelvisRoll = -stride * 3.6;

      out.torsoPitch = 6 + bob * 2.2;
      out.torsoYaw = stride * 12;
      out.torsoRoll = stride * 3.4;

      out.headPitch = -4 - bob * 1.6;
      out.headYaw = -stride * 4.5;
      out.headRoll = -stride * 2;

      // Counter-swinging arms with delayed elbow bend
      out.lShoulderPitch = -stride * 32;
      out.lShoulderRoll = 7;
      out.lElbowPitch = 16 + Math.max(0, -sin(w - 0.5)) * 22;

      out.rShoulderPitch = stride * 32;
      out.rShoulderRoll = 7;
      out.rElbowPitch = 16 + Math.max(0, sin(w - 0.5)) * 22;

      // Expressive articulated stride legs
      out.lHipPitch = stride * 34;
      out.lKneePitch = lLift * 44;
      out.rHipPitch = -stride * 34;
      out.rKneePitch = rLift * 44;
      break;
    }

    case 'run': {
      const w = t * 9.4;
      const stride = sin(w);
      const flight = Math.abs(cos(w));
      const lLift = Math.max(0, -cos(w - 0.25));
      const rLift = Math.max(0, cos(w - 0.25));

      out.pelvisY = flight * 0.28 - 0.08;
      out.pelvisX = stride * 0.09;
      out.pelvisYaw = -stride * 15;
      out.pelvisRoll = -stride * 5.2;

      out.torsoPitch = 20 + flight * 4;
      out.torsoYaw = stride * 20;
      out.torsoRoll = stride * 4.8;

      out.headPitch = -14 - flight * 2;
      out.headYaw = -stride * 7;

      out.lShoulderPitch = -stride * 62 - 6;
      out.lShoulderRoll = 11;
      out.lElbowPitch = 58 + Math.max(0, -stride) * 32;

      out.rShoulderPitch = stride * 62 - 6;
      out.rShoulderRoll = 11;
      out.rElbowPitch = 58 + Math.max(0, stride) * 32;

      out.lHipPitch = stride * 56;
      out.lKneePitch = lLift * 78 + 8;
      out.rHipPitch = -stride * 56;
      out.rKneePitch = rLift * 78 + 8;

      const squash = (flight - 0.5) * 0.07;
      out.scaleY = 1 + squash;
      out.scaleXZ = 1 - squash * 0.5;
      break;
    }

    case 'wave': {
      const wave = sin(t * 7.2);
      const sway = sin(t * 1.8);
      out.pelvisY = breath * 0.04 + Math.abs(wave) * 0.03;
      out.pelvisX = -0.08 + sway * 0.04;
      out.torsoPitch = -3;
      out.torsoYaw = -8;
      out.torsoRoll = -7 + sway * 2.5;
      out.headPitch = -4;
      out.headYaw = 10;
      out.headRoll = 10 + wave * 3.5;

      out.rShoulderPitch = 148 + wave * 5;
      out.rShoulderRoll = 42 + wave * 18;
      out.rElbowPitch = 26 + wave * 28;

      out.lShoulderPitch = 6;
      out.lShoulderRoll = 14 + breath * 2;
      out.lElbowPitch = 22;

      out.lHipRoll = 3;
      out.rHipRoll = 4;
      break;
    }

    case 'talk': {
      const beatA = sin(t * 3.6);
      const beatB = sin(t * 5.4 + 1.1);
      const nod = sin(t * 4.2 + 0.4);
      out.pelvisY = breath * 0.03;
      out.pelvisX = beatA * 0.05;
      out.torsoPitch = 3 + nod * 2.5;
      out.torsoYaw = beatA * 9;
      out.torsoRoll = -beatA * 3;
      out.headPitch = nod * 6.5;
      out.headYaw = -beatA * 5 + sin(t * 1.3) * 7;
      out.headRoll = beatA * 4.5;

      out.lShoulderPitch = 26 + Math.max(0, beatA) * 32;
      out.lShoulderRoll = 16 + Math.max(0, beatB) * 14;
      out.lElbowPitch = 46 + beatB * 20;

      out.rShoulderPitch = 28 + Math.max(0, -beatA) * 36;
      out.rShoulderRoll = 16 + Math.max(0, -beatB) * 16;
      out.rElbowPitch = 50 - beatB * 18;

      out.lHipRoll = 2.5;
      out.rHipRoll = 2.5;
      break;
    }

    case 'heroPose': {
      out.pelvisY = breath * 0.03;
      out.pelvisYaw = -8;
      out.torsoPitch = -6 + breath * 2.2;
      out.torsoYaw = 10;
      out.headPitch = -5 - breath * 1.2;
      out.headYaw = -12;
      out.headRoll = 3;

      // Confident proud heroic stance (broad shoulders, angled relaxed arms, lifted chest)
      out.lShoulderPitch = -10;
      out.lShoulderRoll = 22 + breath * 1.8;
      out.lShoulderYaw = -6;
      out.lElbowPitch = 20;

      out.rShoulderPitch = 8;
      out.rShoulderRoll = 24 + breath * 1.8;
      out.rShoulderYaw = 6;
      out.rElbowPitch = 28;

      out.lHipPitch = 8;
      out.lHipRoll = 12;
      out.lKneePitch = 6;
      out.rHipPitch = -10;
      out.rHipRoll = 11;
      break;
    }

    case 'cheer': {
      const w = t * 6.8;
      const hop = Math.max(0, sin(w));
      const hopSq = hop * hop;
      const alt = sin(w * 0.5);

      out.pelvisY = hopSq * 0.56 - (1 - hop) * 0.06;
      out.torsoPitch = -4 + hop * 5;
      out.torsoRoll = alt * 6;
      out.headPitch = -10 + hop * 4;
      out.headRoll = -alt * 5;

      out.lShoulderPitch = 152 + alt * 18;
      out.lShoulderRoll = 26 + hop * 12;
      out.lElbowPitch = 18 - hop * 10;

      out.rShoulderPitch = 152 - alt * 18;
      out.rShoulderRoll = 26 + hop * 12;
      out.rElbowPitch = 18 - hop * 10;

      out.lHipPitch = hopSq * 18;
      out.lHipRoll = 6;
      out.lKneePitch = (1 - hop) * 18 + hopSq * 24;
      out.rHipPitch = hopSq * 18;
      out.rHipRoll = 6;
      out.rKneePitch = (1 - hop) * 18 + hopSq * 24;

      out.scaleY = 1 + (hopSq - 0.35) * 0.12;
      out.scaleXZ = 1 - (hopSq - 0.35) * 0.06;
      break;
    }

    case 'jump': {
      const period = 1.65;
      const p = (t % period) / period;
      let y = 0;
      let crouch = 0;
      let tuck = 0;
      let armUp = 0;

      if (p < 0.22) {
        // Anticipation crouch
        const k = sin((p / 0.22) * Math.PI * 0.5);
        crouch = k;
        y = -k * 0.34;
        armUp = -k * 0.6;
      } else if (p < 0.72) {
        // Parabolic airborne arc
        const k = (p - 0.22) / 0.5;
        y = sin(k * Math.PI) * 1.45;
        tuck = sin(k * Math.PI);
        armUp = sin(k * Math.PI * 0.85) * 1.25;
      } else {
        // Cushioned recovery landing
        const k = (p - 0.72) / 0.28;
        crouch = sin(k * Math.PI) * 0.75;
        y = -crouch * 0.28;
        armUp = (1 - k) * 0.25;
      }

      out.pelvisY = y;
      out.torsoPitch = crouch * 18 - tuck * 8;
      out.headPitch = -crouch * 10 + tuck * 8;
      out.lShoulderPitch = armUp * 115;
      out.lShoulderRoll = 14 + tuck * 26;
      out.lElbowPitch = 28 + tuck * 18;
      out.rShoulderPitch = armUp * 115;
      out.rShoulderRoll = 14 + tuck * 26;
      out.rElbowPitch = 28 + tuck * 18;
      out.lHipPitch = crouch * 32 + tuck * 44;
      out.lKneePitch = crouch * 52 + tuck * 64;
      out.rHipPitch = crouch * 32 + tuck * 44;
      out.rKneePitch = crouch * 52 + tuck * 64;

      const stretch = tuck * 0.08 - crouch * 0.1;
      out.scaleY = 1 + stretch;
      out.scaleXZ = 1 - stretch * 0.55;
      break;
    }

    case 'shrug': {
      const cycle = (sin(t * 2.1 - Math.PI / 2) + 1) * 0.5;
      const hold = Math.min(1, cycle * 1.45);
      out.pelvisY = -hold * 0.06 + breath * 0.025;
      out.torsoPitch = -hold * 4;
      out.torsoRoll = hold * 3;
      out.headPitch = hold * 5;
      out.headRoll = -hold * 12;
      out.headYaw = hold * 5;
      out.lShoulderPitch = hold * 34;
      out.lShoulderRoll = 10 + hold * 44;
      out.lElbowPitch = 14 + hold * 46;
      out.rShoulderPitch = hold * 34;
      out.rShoulderRoll = 10 + hold * 44;
      out.rElbowPitch = 14 + hold * 46;
      out.lHipRoll = 4;
      out.rHipRoll = 4;
      break;
    }

    case 'cast': {
      const period = 2.8;
      const p = (t % period) / period;
      const gather = p < 0.55 ? sin((p / 0.55) * Math.PI * 0.5) : 1;
      const release = p >= 0.55 ? sin(((p - 0.55) / 0.45) * Math.PI) : 0;
      const pulse = sin(t * 14) * 0.15 + 0.85;

      out.pelvisY = -gather * 0.14 + release * 0.34;
      out.torsoPitch = -gather * 10 + release * 16;
      out.torsoYaw = sin(t * 3) * 4;
      out.headPitch = -release * 10 - gather * 4;

      out.lShoulderPitch = gather * 82 + release * 58;
      out.lShoulderRoll = 18 + gather * 28 - release * 14;
      out.lElbowPitch = 58 * gather - 42 * release;

      out.rShoulderPitch = gather * 82 + release * 58;
      out.rShoulderRoll = 18 + gather * 28 - release * 14;
      out.rElbowPitch = 58 * gather - 42 * release;

      out.lHipPitch = gather * 14;
      out.lHipRoll = 10;
      out.lKneePitch = gather * 18;
      out.rHipPitch = -gather * 12;
      out.rHipRoll = 10;
      out.castGlow = (gather * 0.55 + release * 1.1) * pulse;
      break;
    }
  }
}
