import { WeatherType } from './WeatherTypes';

/**
 * Natural meteorological transition graph so weather evolves believably
 * (e.g. Sunny -> Cloudy -> Rain -> Thunderstorm -> Rain -> Cloudy -> Sunny,
 * or Cloudy -> Snow -> Frozen -> Cloudy) instead of flipping randomly.
 */
const TRANSITION_GRAPH: Record<WeatherType, Array<{ next: WeatherType; weight: number }>> = {
  sunny: [
    { next: 'sunny', weight: 45 },
    { next: 'cloudy', weight: 55 },
  ],
  cloudy: [
    { next: 'sunny', weight: 32 },
    { next: 'rain', weight: 44 },
    { next: 'snow', weight: 24 },
  ],
  rain: [
    { next: 'cloudy', weight: 48 },
    { next: 'thunderstorm', weight: 32 },
    { next: 'rain', weight: 20 },
  ],
  thunderstorm: [
    { next: 'rain', weight: 78 },
    { next: 'cloudy', weight: 22 },
  ],
  snow: [
    { next: 'frozen', weight: 44 },
    { next: 'cloudy', weight: 40 },
    { next: 'snow', weight: 16 },
  ],
  frozen: [
    { next: 'cloudy', weight: 55 },
    { next: 'snow', weight: 25 },
    { next: 'sunny', weight: 20 },
  ],
};

/**
 * Manages gradual crossfades between weather states and sensible hold durations
 * (90–150 seconds) with optional deterministic PRNG for reproducible tests.
 */
export class WeatherTransition {
  private fromType: WeatherType;
  private toType: WeatherType;
  private progress = 1.0; // 1.0 = fully settled at toType
  private transitionDurationSec = 14.0;
  private holdTimerSec = 115.0;
  private autoCycleEnabled = true;
  private seed: number | null;

  constructor(initial: WeatherType = 'sunny', deterministicSeed: number | null = null) {
    this.fromType = initial;
    this.toType = initial;
    this.seed = deterministicSeed;
  }

  private nextRandom(): number {
    if (this.seed === null) {
      return Math.random();
    }
    this.seed = (this.seed * 48271) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  getFrom(): WeatherType {
    return this.fromType;
  }

  getTo(): WeatherType {
    return this.toType;
  }

  getProgress(): number {
    return this.progress;
  }

  isAutoCycleEnabled(): boolean {
    return this.autoCycleEnabled;
  }

  setAutoCycleEnabled(enabled: boolean): void {
    this.autoCycleEnabled = enabled;
  }

  /**
   * Transitions smoothly (or instantly when instant=true) to a specific weather type.
   */
  transitionTo(target: WeatherType, instant = false, durationSec = 8.0): void {
    if (instant) {
      this.fromType = target;
      this.toType = target;
      this.progress = 1.0;
      this.holdTimerSec = 110 + this.nextRandom() * 45;
      return;
    }

    if (target === this.toType && this.progress >= 0.99) {
      return;
    }

    this.fromType = this.progress >= 0.5 ? this.toType : this.fromType;
    this.toType = target;
    this.progress = 0;
    this.transitionDurationSec = Math.max(2.0, durationSec);
    this.holdTimerSec = 110 + this.nextRandom() * 45;
  }

  pickNextNaturalWeather(): WeatherType {
    const candidates = TRANSITION_GRAPH[this.toType];
    const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
    let roll = this.nextRandom() * totalWeight;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c.next;
    }
    return candidates[0].next;
  }

  update(dt: number): void {
    if (this.progress < 1.0) {
      this.progress = Math.min(1.0, this.progress + dt / this.transitionDurationSec);
      if (this.progress >= 1.0) {
        this.fromType = this.toType;
      }
      return;
    }

    if (!this.autoCycleEnabled) return;

    this.holdTimerSec -= dt;
    if (this.holdTimerSec <= 0) {
      const next = this.pickNextNaturalWeather();
      if (next !== this.toType) {
        this.transitionTo(next, false, 14.0);
      } else {
        this.holdTimerSec = 95 + this.nextRandom() * 45;
      }
    }
  }
}
