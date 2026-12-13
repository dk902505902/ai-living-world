import { WorldRegionId } from './GameStateTypes';

/**
 * Zero-dependency Web Audio API procedural sound effects, region ambience,
 * and weather audio (rain, wind, thunder) synthesizer.
 * Unlocks cleanly on first user gesture on mobile Chrome/Safari and strictly respects mute/volume.
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;
  private environment: WorldRegionId = 'dungeon';

  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;

  private weatherGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private weatherRainLevel = 0;
  private weatherWindLevel = 0;
  private birdTimer = 2.8;

  setConfig(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncAmbientGain();
    this.syncWeatherGain();
  }

  setEnvironment(env: WorldRegionId): void {
    this.environment = env;
    this.syncAmbientFilter();
    this.syncAmbientGain();
    this.syncWeatherGain();
  }

  setWeatherAudio(rainLevel: number, windLevel: number): void {
    this.weatherRainLevel = Math.max(0, Math.min(1, rainLevel));
    this.weatherWindLevel = Math.max(0, Math.min(1, windLevel));
    this.syncWeatherGain();
  }

  unlock(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.ensureAmbientLoop();
  }

  private ensureAmbientLoop(): void {
    if (!this.ctx || this.ambientSource) return;

    const length = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Soft pink-ish noise buffer for organic wind, rain, and cavern air
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.2;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    // Parallel weather rain/wind channel sharing the same noise buffer
    const wFilter = this.ctx.createBiquadFilter();
    wFilter.type = 'highpass';
    wFilter.frequency.value = 780;

    const wGain = this.ctx.createGain();
    wGain.gain.value = 0.0001;

    source.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(this.ctx.destination);

    source.start();

    this.ambientSource = source;
    this.ambientFilter = filter;
    this.ambientGain = gain;
    this.weatherFilter = wFilter;
    this.weatherGain = wGain;
    this.syncAmbientFilter();
    this.syncAmbientGain();
    this.syncWeatherGain();
  }

  private syncAmbientFilter(): void {
    if (!this.ctx || !this.ambientFilter) return;
    const now = this.ctx.currentTime;
    const targetFreq =
      this.environment === 'forest' ? 520 : this.environment === 'village' ? 390 : 145;
    this.ambientFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
  }

  private syncAmbientGain(): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const base =
      this.environment === 'forest' ? 0.052 : this.environment === 'village' ? 0.036 : 0.032;
    const target = this.enabled && this.volume > 0.01 ? base * this.volume : 0.0001;
    this.ambientGain.gain.setTargetAtTime(target, now, 0.25);
  }

  private syncWeatherGain(): void {
    if (!this.ctx || !this.weatherGain || !this.weatherFilter) return;
    const now = this.ctx.currentTime;
    const outdoor = this.environment !== 'dungeon';
    const intensity = outdoor
      ? Math.max(this.weatherRainLevel * 0.14, this.weatherWindLevel * 0.045)
      : 0;
    const target = this.enabled && this.volume > 0.01 && intensity > 0.003 ? intensity * this.volume : 0.0001;
    const freq = this.weatherRainLevel > 0.2 ? 980 : 420;
    this.weatherFilter.frequency.setTargetAtTime(freq, now, 0.35);
    this.weatherGain.gain.setTargetAtTime(target, now, 0.35);
  }

  /**
   * Distant low-frequency thunder rumble synchronized with Thunderstorm lightning.
   */
  playThunder(strength = 0.8): void {
    if (
      this.environment === 'dungeon' ||
      !this.enabled ||
      this.volume <= 0.01 ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const dur = 1.6 + Math.random() * 0.8;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.5);
      last = (last + 0.06 * (Math.random() * 2 - 1)) / 1.06;
      ch[i] = last * 3.2 * env;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160 + strength * 90, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32 * strength * this.volume, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  /**
   * Drives subtle periodic outdoor bird calls during calm daylight outdoors.
   */
  updateAmbience(dt: number, isCalmDaylight = true): void {
    if (
      this.environment === 'dungeon' ||
      !isCalmDaylight ||
      this.weatherRainLevel > 0.25 ||
      !this.enabled ||
      this.volume <= 0.01 ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = (this.environment === 'village' ? 7.0 : 4.5) + Math.random() * 6.0;
      this.playBirdChirp();
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = Math.random() > 0.45 ? [2150, 2680] : [1880, 2320, 2050];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.095;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.06);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.02 * this.volume, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  playFootstep(surface: 'stone' | 'grass' = 'stone'): void {
    if (!this.enabled || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (surface === 'grass') {
      const len = Math.floor(this.ctx.sampleRate * 0.06);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900 + Math.random() * 350;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      return;
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 95 + Math.random() * 28;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.065);

    gain.gain.setValueAtTime(0.09 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playGateOpen(): void {
    this.unlock();
    if (!this.enabled || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.55);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22 * this.volume, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  playSwordSlash(): void {
    this.unlock();
    if (!this.enabled || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.16);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(360, now + 0.15);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  playWoodThump(): void {
    if (!this.enabled || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);

    gain.gain.setValueAtTime(0.26 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playInteractChime(kind: 'flame' | 'relic'): void {
    this.unlock();
    if (!this.enabled || this.volume <= 0.01 || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const notes = kind === 'flame' ? [220, 330] : [392, 523.25, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'flame' ? 'sawtooth' : 'sine';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime((kind === 'flame' ? 0.1 : 0.16) * this.volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  dispose(): void {
    try {
      this.ambientSource?.stop();
    } catch {
      // ignore
    }
    this.ambientSource = null;
    this.ambientFilter = null;
    this.ambientGain = null;
    this.weatherFilter = null;
    this.weatherGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
