/**
 * Lightweight wind vector & gust simulator affecting rain slant, snow swirl,
 * cloud drift speed, and ambient audio intensity.
 */
export class WindSystem {
  dirX = 0.65;
  dirZ = 0.42;
  strength = 0.16;
  gust = 0;

  update(elapsed: number, targetStrength: number): void {
    const slowShift = Math.sin(elapsed * 0.08) * 0.45;
    this.dirX = Math.cos(0.55 + slowShift);
    this.dirZ = Math.sin(0.55 + slowShift);

    const gustWave = Math.max(0, Math.sin(elapsed * 0.72) * Math.sin(elapsed * 1.43));
    this.gust = gustWave * targetStrength * 0.55;
    this.strength = targetStrength + this.gust;
  }
}
