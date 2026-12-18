import type {
  ClockTuple,
  StoryProject,
  StorySample,
  StoryShot,
  Vec3Tuple,
} from '../types/story';
import { DEFAULT_STUDIO_STATE, type StudioState } from '../types/studio';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function ease(t: number, mode: StoryShot['camera']['easing'] = 'smooth'): number {
  const u = clamp01(t);
  switch (mode) {
    case 'linear':
      return u;
    case 'easeOut':
      return 1 - Math.pow(1 - u, 3);
    case 'easeInOut':
      return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    case 'smooth':
    default:
      return u * u * (3 - 2 * u);
  }
}

export function getProjectDuration(project: StoryProject): number {
  return project.shots.reduce((acc, s) => acc + s.duration, 0);
}

export function getShotStartTimes(project: StoryProject): number[] {
  const starts: number[] = [];
  let acc = 0;
  for (const shot of project.shots) {
    starts.push(acc);
    acc += shot.duration;
  }
  return starts;
}

export function sampleStoryFrame(project: StoryProject, rawTime: number): StorySample {
  const duration = getProjectDuration(project);
  const time = Math.min(duration, Math.max(0, Number.isFinite(rawTime) ? rawTime : 0));

  let shotIndex = 0;
  let shotStart = 0;
  for (let i = 0; i < project.shots.length; i++) {
    const s = project.shots[i];
    if (time < shotStart + s.duration || i === project.shots.length - 1) {
      shotIndex = i;
      break;
    }
    shotStart += s.duration;
  }

  const shot = project.shots[shotIndex];
  const localTime = Math.min(shot.duration, Math.max(0, time - shotStart));
  const progress = shot.duration > 0 ? clamp01(localTime / shot.duration) : 0;
  const camU = ease(progress, shot.camera.easing);

  const camera = {
    position: lerpVec3(shot.camera.startPos, shot.camera.endPos, camU),
    target: lerpVec3(shot.camera.startTarget, shot.camera.endTarget, camU),
    fov: lerp(shot.camera.fov, shot.camera.endFov ?? shot.camera.fov, camU),
  };

  let character = null;
  let actorVisible = false;
  let actorPos: Vec3Tuple = [0, 0, 0];
  let actorRotY = 0;
  let expression = DEFAULT_STUDIO_STATE.expression;
  let clip = DEFAULT_STUDIO_STATE.clip;
  let animSpeed = 1;

  if (shot.actor) {
    character = project.characters[shot.actor.characterId] ?? null;
    actorVisible = character !== null;
    const endPos = shot.actor.endPos ?? shot.actor.startPos;
    // Linear root travel matches the constant-cadence walk cycle
    actorPos = lerpVec3(shot.actor.startPos, endPos, progress);
    actorRotY = lerp(shot.actor.startRotY, shot.actor.endRotY ?? shot.actor.startRotY, camU);
    expression =
      shot.actor.expressionAfter && progress >= shot.actor.expressionAfter.at
        ? shot.actor.expressionAfter.expression
        : shot.actor.expression;
    clip = shot.actor.clip;
    animSpeed = shot.actor.animSpeed;
  }

  let clockTime: ClockTuple | null = null;
  if (shot.clockStart) {
    const startMins = shot.clockStart[0] * 60 + shot.clockStart[1];
    const endTuple = shot.clockEnd ?? shot.clockStart;
    const endMins = endTuple[0] * 60 + endTuple[1];
    const curMins = lerp(startMins, endMins, progress);
    const h = Math.floor(curMins / 60);
    const m = curMins - h * 60;
    clockTime = [h, m];
  }

  // Active narrator subtitle with soft 0.24s fade envelope
  let subtitle: StorySample['subtitle'] = null;
  const subFade = 0.24;
  for (const line of shot.narration) {
    if (localTime >= line.startLocal && localTime <= line.endLocal) {
      const fadeInA = clamp01((localTime - line.startLocal) / subFade);
      const fadeOutA = clamp01((line.endLocal - localTime) / subFade);
      subtitle = {
        id: line.id,
        text: line.text,
        opacity: Math.min(fadeInA, fadeOutA),
      };
      break;
    }
  }

  // Optional opening / closing title card
  let titleCard: StorySample['titleCard'] = null;
  if (shot.titleCard) {
    const tc = shot.titleCard;
    if (localTime >= tc.startLocal && localTime <= tc.endLocal) {
      const fd = tc.fadeDuration ?? 0.65;
      // Keep opening title fully visible immediately at t = 0 for a crisp thumbnail/landing frame
      const inA = tc.startLocal === 0 && shotIndex === 0 ? 1 : clamp01((localTime - tc.startLocal) / fd);
      const outA = tc.endLocal >= shot.duration && shotIndex === project.shots.length - 1
        ? 1
        : clamp01((tc.endLocal - localTime) / fd);
      titleCard = {
        title: tc.title,
        subtitle: tc.subtitle,
        eyebrow: tc.eyebrow,
        opacity: Math.min(inA, outA),
        placement: tc.placement ?? 'center',
      };
    }
  }

  // Transitions: fade-to-black & crisp pale flash
  let fadeBlack = 0;
  if (shot.fadeIn && shot.fadeIn > 0 && localTime < shot.fadeIn) {
    fadeBlack = Math.max(fadeBlack, 1 - ease(localTime / shot.fadeIn, 'easeOut'));
  }
  if (shot.fadeOut && shot.fadeOut > 0) {
    const hold = Math.max(0, shot.fadeOutHold ?? 0);
    const remain = shot.duration - hold - localTime;
    if (remain <= 0) {
      fadeBlack = 1;
    } else if (remain < shot.fadeOut) {
      fadeBlack = Math.max(fadeBlack, 1 - ease(remain / shot.fadeOut, 'smooth'));
    }
  }

  let flashWhite = 0;
  if (shot.flashIn && shot.flashIn > 0 && localTime < shot.flashIn) {
    flashWhite = 0.27 * (1 - ease(localTime / shot.flashIn, 'easeOut'));
  }

  return {
    time,
    duration,
    shot,
    shotIndex,
    shotStart,
    localTime,
    progress,
    character,
    actorVisible,
    actorPos,
    actorRotY,
    expression,
    clip,
    animSpeed,
    camera,
    clockTime,
    clockLabel: shot.clockLabel ?? null,
    subtitle,
    titleCard,
    fadeBlack: clamp01(fadeBlack),
    flashWhite: clamp01(flashWhite),
  };
}

export function storySampleToStudioState(sample: StorySample, audioEnabled = false): StudioState {
  const { shot, character } = sample;
  const c = character ?? DEFAULT_STUDIO_STATE;
  return {
    ...DEFAULT_STUDIO_STATE,
    skin: c.skin,
    hairStyle: c.hairStyle,
    hairColor: c.hairColor,
    expression: sample.expression,
    outfit: c.outfit,
    outfitPrimary: c.outfitPrimary,
    outfitAccent: c.outfitAccent,
    outfitPants: c.outfitPants,
    accessories: { ...c.accessories },
    clip: sample.clip,
    playing: true,
    animSpeed: sample.animSpeed,
    turntable: false,
    look: shot.look,
    sunAzimuth: shot.sunAzimuth ?? 0,
    rimIntensity: shot.rimIntensity ?? 1.4,
    exposure: (shot.exposure ?? 1.06) * 0.88,
    godRays: shot.godRays ?? false,
    weather: shot.weather,
    weatherIntensity: shot.weatherIntensity ?? 0.4,
    windSpeed: shot.windSpeed ?? 0.3,
    audioEnabled,
    setId: shot.setId,
    featuredBuilding: shot.featuredBuilding,
  };
}

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds + 0.0001));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSrtTime(seconds: number): string {
  const msTotal = Math.max(0, Math.round(seconds * 1000));
  const hrs = Math.floor(msTotal / 3_600_000);
  const mins = Math.floor((msTotal % 3_600_000) / 60_000);
  const secs = Math.floor((msTotal % 60_000) / 1000);
  const ms = msTotal % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function generateSrt(project: StoryProject): string {
  const starts = getShotStartTimes(project);
  const blocks: string[] = [];
  let seq = 1;
  project.shots.forEach((shot, idx) => {
    const base = starts[idx];
    for (const line of shot.narration) {
      blocks.push(
        `${seq}\n${formatSrtTime(base + line.startLocal)} --> ${formatSrtTime(base + line.endLocal)}\n${line.text}`,
      );
      seq += 1;
    }
  });
  return `${blocks.join('\n\n')}\n`;
}

export function generateScriptText(project: StoryProject): string {
  const starts = getShotStartTimes(project);
  const total = getProjectDuration(project);
  const lines: string[] = [
    `${project.title.toUpperCase()}`,
    `${project.subtitle} (${project.genre})`,
    `Total duration: ${formatTimecode(total)} (${project.shots.length} shots · Narrator monologue only)`,
    '',
    'PREMISE',
    project.premise,
    '',
    '====================================================================',
    'NARRATOR SCRIPT & SHOT LIST',
    '====================================================================',
    '',
  ];

  project.shots.forEach((shot, idx) => {
    const s = starts[idx];
    const e = s + shot.duration;
    lines.push(
      `[${String(shot.index).padStart(2, '0')}] ${shot.shortTitle}  (${formatTimecode(s)} – ${formatTimecode(e)})`,
    );
    lines.push(`Location: ${shot.locationLabel}`);
    lines.push(`Visual  : ${shot.visualNote}`);
    if (shot.bellCue) lines.push('Audio   : Tower bell toll');
    else if (shot.tickCue) lines.push('Audio   : Slow clock tick');
    for (const cue of shot.narration) {
      lines.push(`Narrator (${formatTimecode(s + cue.startLocal)}): "${cue.text}"`);
    }
    lines.push('');
  });

  return lines.join('\n');
}
