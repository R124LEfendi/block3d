/**
 * Lightweight 100% procedural Web Audio API suspense soundtrack (low drone, clock tick,
 * and bronze tower bell toll) plus optional opt-in English speechSynthesis narration preview.
 * Never activates until the user explicitly toggles audio on.
 */
export class StoryAudioController {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private lastTickSecond = -1;
  private lastBellShotId = '';
  private lastSpokenId = '';
  private cachedVoice: SpeechSynthesisVoice | null = null;

  private ensureInit() {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    // Warm dark mystery drone (detuned low fifth + slow filter)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 180;
    droneFilter.Q.value = 1.2;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    droneFilter.connect(droneGain).connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = 'triangle';
    oscA.frequency.value = 55; // A1

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.value = 82.41; // E2

    const oscC = ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.value = 55.35; // gentle slow beating

    const gainB = ctx.createGain();
    gainB.gain.value = 0.42;
    const gainC = ctx.createGain();
    gainC.gain.value = 0.35;

    oscA.connect(droneFilter);
    oscB.connect(gainB).connect(droneFilter);
    oscC.connect(gainC).connect(droneFilter);

    oscA.start();
    oscB.start();
    oscC.start();

    this.droneGain = droneGain;
    this.droneFilter = droneFilter;
  }

  private pickEnglishVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    if (this.cachedVoice) return this.cachedVoice;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const preferred = ['christopher', 'guy', 'eric', 'roger', 'steffan', 'brian', 'andrew', 'oliver'];
    const male = english.find((v) => preferred.some((name) => v.name.toLowerCase().includes(name)));
    this.cachedVoice = male ?? english[0] ?? null;
    return this.cachedVoice;
  }

  private playTick(accent: boolean) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = accent ? 1120 : 860;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = accent ? 1500 : 1150;
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.22 : 0.14, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(filter).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  private playBronzeBell() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    // Inharmonic bronze tower bell partials
    const partials: [number, number, number][] = [
      [146.83, 0.34, 4.6], // D3 hum
      [293.66, 0.24, 3.6], // D4 prime
      [349.23, 0.18, 2.8], // minor third tierce (haunting character)
      [440.0, 0.11, 2.1], // quint
      [587.33, 0.08, 1.5], // nominal
      [888.0, 0.035, 0.9], // shimmer
    ];

    for (const [freq, amp, decay] of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.996, now + decay);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + decay + 0.1);
    }
  }

  private speakCue(id: string, text: string) {
    if (this.lastSpokenId === id) return;
    this.lastSpokenId = id;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = 1.0;
      utter.pitch = 0.75;
      utter.volume = 0.92;
      const voice = this.pickEnglishVoice();
      if (voice) utter.voice = voice;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on unsupported headless browsers
    }
  }

  stopSpeech() {
    this.lastSpokenId = '';
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  resetCues() {
    this.lastTickSecond = -1;
    this.lastBellShotId = '';
    this.stopSpeech();
  }

  update(params: {
    enabled: boolean;
    playing: boolean;
    voiceEnabled: boolean;
    time: number;
    shotId: string;
    droneLevel: number;
    tickCue: boolean;
    bellCue: boolean;
    subtitle: { id: string; text: string } | null;
  }) {
    const active = params.enabled && params.playing;
    if (active) {
      this.ensureInit();
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
    }

    if (this.ctx && this.master && this.droneGain && this.droneFilter) {
      const now = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(active ? 0.55 : 0, now, active ? 0.25 : 0.18);
      const level = Math.max(0, Math.min(1, params.droneLevel));
      this.droneGain.gain.setTargetAtTime(active ? 0.08 + level * 0.16 : 0, now, 0.45);
      this.droneFilter.frequency.setTargetAtTime(140 + level * 150, now, 0.45);
    }

    if (!active) {
      this.lastTickSecond = -1;
      if (this.lastSpokenId) {
        this.stopSpeech();
      }
      return;
    }

    if (params.bellCue && this.lastBellShotId !== params.shotId) {
      this.lastBellShotId = params.shotId;
      this.playBronzeBell();
    } else if (!params.bellCue && this.lastBellShotId === params.shotId) {
      this.lastBellShotId = '';
    }

    if (params.tickCue) {
      const sec = Math.floor(params.time);
      if (sec !== this.lastTickSecond) {
        this.lastTickSecond = sec;
        this.playTick(sec % 2 === 0);
      }
    } else {
      this.lastTickSecond = -1;
    }

    if (params.voiceEnabled && params.subtitle) {
      this.speakCue(params.subtitle.id, params.subtitle.text);
    } else if (!params.voiceEnabled && this.lastSpokenId) {
      this.stopSpeech();
    }
  }

  dispose() {
    this.stopSpeech();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
