import type { WeatherId } from '../../types/studio';

/** 100% procedural Web Audio API weather ambience synthesizer (zero external files). */
export class ProceduralAmbience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;

  private ensureInit() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Generate 2 seconds of soft pink-ish noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.018) * 1.4;
    }

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    // Wind voice
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 1.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.12;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();

    // Rain / ember hiss voice
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1100;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(master);
    rainSrc.start();

    this.windGain = windGain;
    this.windFilter = windFilter;
    this.rainGain = rainGain;
    this.rainFilter = rainFilter;
  }

  update(enabled: boolean, weather: WeatherId, intensity: number, windSpeed: number, thunderTriggered: boolean) {
    if (enabled) {
      this.ensureInit();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
    }
    if (!this.ctx || !this.master || !this.windGain || !this.windFilter || !this.rainGain || !this.rainFilter) return;

    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(enabled ? 0.35 : 0, now, 0.25);

    const isRain = weather === 'rain' || weather === 'storm';
    const rainTarget = isRain ? (weather === 'storm' ? 0.42 : 0.26) * intensity : weather === 'embers' ? 0.06 : 0;
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.35);
    this.rainFilter.frequency.setTargetAtTime(weather === 'embers' ? 2400 : weather === 'storm' ? 850 : 1250, now, 0.35);

    const windTarget = 0.05 + windSpeed * (weather === 'storm' ? 0.26 : 0.14);
    this.windGain.gain.setTargetAtTime(windTarget, now, 0.3);
    this.windFilter.frequency.setTargetAtTime(200 + windSpeed * 220, now, 0.3);

    if (enabled && thunderTriggered) {
      this.playThunder();
    }
  }

  private playThunder() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime + 0.18;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.8);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 1.8);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
