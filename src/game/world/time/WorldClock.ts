export type DayPhase =
  | 'sunrise'
  | 'morning'
  | 'noon'
  | 'afternoon'
  | 'sunset'
  | 'evening'
  | 'night'
  | 'late_night';

export interface WorldClockSnapshot {
  dayCount: number;
  timeMinutes: number;
  hours: number;
  minutes: number;
  formattedTime: string;
  phase: DayPhase;
  phaseLabel: string;
  isNight: boolean;
  timeScale: number;
}

const MINUTES_PER_DAY = 1440;

const PHASE_LABELS: Record<DayPhase, string> = {
  sunrise: 'Sunrise',
  morning: 'Morning',
  noon: 'Noon',
  afternoon: 'Afternoon',
  sunset: 'Sunset',
  evening: 'Evening',
  night: 'Night',
  late_night: 'Late Night',
};

export function resolveDayPhase(hours: number): DayPhase {
  if (hours >= 5 && hours < 7) return 'sunrise';
  if (hours >= 7 && hours < 11) return 'morning';
  if (hours >= 11 && hours < 14) return 'noon';
  if (hours >= 14 && hours < 17.5) return 'afternoon';
  if (hours >= 17.5 && hours < 19.5) return 'sunset';
  if (hours >= 19.5 && hours < 21.5) return 'evening';
  if (hours >= 21.5 || hours < 1) return 'night';
  return 'late_night';
}

/**
 * Continuous world clock driving the Day/Night cycle across connected outdoor regions.
 * Default speed: 1 in-game minute per real second = 24 real-world minutes per full day.
 */
export class WorldClock {
  private timeMinutes: number;
  private dayCount: number;
  private timeScale: number;

  constructor(initialMinutes = 9.5 * 60, initialDay = 1, timeScale = 1.0) {
    this.timeMinutes = ((initialMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    this.dayCount = Math.max(1, Math.floor(initialDay));
    this.timeScale = Math.max(0, Math.min(30, timeScale));
  }

  update(dtSeconds: number): void {
    if (dtSeconds <= 0 || this.timeScale <= 0) return;
    // 1.0 scale => 1 in-game minute per 1 real second => 1440s = 24 real minutes per day
    this.timeMinutes += dtSeconds * this.timeScale;
    while (this.timeMinutes >= MINUTES_PER_DAY) {
      this.timeMinutes -= MINUTES_PER_DAY;
      this.dayCount += 1;
    }
  }

  setTimeMinutes(minutes: number, dayCount?: number): void {
    this.timeMinutes = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (typeof dayCount === 'number' && Number.isFinite(dayCount)) {
      this.dayCount = Math.max(1, Math.floor(dayCount));
    }
  }

  setTimeHours(hours: number): void {
    this.setTimeMinutes(hours * 60);
  }

  setTimeScale(scale: number): void {
    this.timeScale = Math.max(0, Math.min(30, scale));
  }

  getTimeScale(): number {
    return this.timeScale;
  }

  getTimeMinutes(): number {
    return this.timeMinutes;
  }

  getDayCount(): number {
    return this.dayCount;
  }

  getNormalizedTime(): number {
    return this.timeMinutes / MINUTES_PER_DAY;
  }

  getSnapshot(): WorldClockSnapshot {
    const totalMins = Math.floor(this.timeMinutes);
    const hours = Math.floor(totalMins / 60) % 24;
    const minutes = totalMins % 60;
    const exactHours = this.timeMinutes / 60;
    const phase = resolveDayPhase(exactHours);
    const formattedTime = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    const isNight = phase === 'night' || phase === 'late_night' || phase === 'evening';

    return {
      dayCount: this.dayCount,
      timeMinutes: this.timeMinutes,
      hours,
      minutes,
      formattedTime,
      phase,
      phaseLabel: PHASE_LABELS[phase],
      isNight,
      timeScale: this.timeScale,
    };
  }
}
