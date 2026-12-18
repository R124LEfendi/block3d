import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, statSync } from 'node:fs';

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2] ?? 'src/projects/story.local.ts';
const { default: project } = await import(pathToFileURL(resolve(file)).href);
const voice = 'en-US-ChristopherNeural';
const pitch = '-14Hz';
const dir = process.argv[3] ?? 'portrait/audio';
mkdirSync(dir, {recursive:true});
const rate = 24000;
const length = project.shots.reduce((sum, shot) => sum + shot.duration, 0);
const track = Buffer.alloc(Math.round(length * rate) * 2);
let previousEnd = 0;
let time = 0;
for (const shot of project.shots) {
  for (const line of shot.narration) {
    const key = createHash('sha256').update(JSON.stringify([voice,pitch,line.text])).digest('hex').slice(0,12);
    const path = dir + '/' + key + '.mp3';
    if (!existsSync(path) || !statSync(path).size) {
      execFileSync('edge-tts', ['--voice',voice,'--pitch='+pitch,'--text',line.text,'--write-media',path], {stdio:'inherit'});
    }
    // Measure speech without encoder padding and Edge's trailing silence.
    const trim = 'silenceremove=start_periods=1:start_threshold=-53dB:start_silence=0.04,areverse,silenceremove=start_periods=1:start_threshold=-53dB:start_silence=0.08,areverse';
    const pcm = execFileSync('ffmpeg',['-v','error','-i',path,'-af',trim,'-ar','24000','-ac','1','-f','s16le','-']);
    const duration = pcm.length/48000;
    if (duration < 0.4) throw Error('Invalid speech: '+path);
    const slot = line.endLocal-line.startLocal;
    // Use a little of the inter-caption pause for longer phrases.
    const extra = Math.min(0.15, Math.max(0, (duration - slot) / 2));
    const tempo = Math.max(0.90, duration / (slot + 2 * extra - 0.07));
    const speech = execFileSync('ffmpeg', ['-v','error','-f','s16le','-ar',String(rate),'-ac','1','-i','pipe:0','-af','atempo='+tempo,'-f','s16le','pipe:1'], {input:pcm});
    const seconds = speech.length / (2 * rate);
    const start = Math.max(previousEnd + 0.12, time + line.startLocal + (slot - seconds)/2);
    const offset = Math.round(start * rate) * 2;
    previousEnd = start + seconds;
    if (previousEnd > time + shot.duration || offset + speech.length > track.length) throw Error('Voice overrun: '+line.id);
    speech.copy(track,offset);
    console.log(line.id,start.toFixed(2),previousEnd.toFixed(2),tempo.toFixed(2));
  }
  time += shot.duration;
}
const output = dir+'/narration.wav';
execFileSync('ffmpeg',['-y','-v','error','-f','s16le','-ar',String(rate),'-ac','1','-i','pipe:0','-af','loudnorm=I=-16:TP=-2:LRA=8','-ar','48000',output],{input:track});
if (Math.abs(statSync(output).size - length * 96000) > 1024) throw Error('Unexpected WAV duration');
