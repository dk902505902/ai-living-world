import * as THREE from 'three';

export interface CelestialLightingState {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  directLightColor: THREE.Color;
  directLightIntensity: number;
  hemiIntensity: number;
  fillIntensity: number;
  envIntensity: number;
  /** Direction vector pointing FROM world center TOWARD the active sun or moon */
  lightDir: THREE.Vector3;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  sunElevation: number;
  /** 0 during full daylight, 1 at deep night (used for stars, lanterns, moonlight) */
  nightFactor: number;
}

interface TimeKeyframe {
  hour: number;
  sky: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  direct: number;
  directIntensity: number;
  hemiIntensity: number;
  fillIntensity: number;
  envIntensity: number;
}

const KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0.0,
    sky: 0x0b1226,
    fog: 0x101933,
    hemiSky: 0x2f4478,
    hemiGround: 0x0e1421,
    direct: 0x8eb4f0,
    directIntensity: 0.52,
    hemiIntensity: 0.42,
    fillIntensity: 0.16,
    envIntensity: 0.25,
  },
  {
    hour: 4.5,
    sky: 0x151e38,
    fog: 0x1e2845,
    hemiSky: 0x45598a,
    hemiGround: 0x171c28,
    direct: 0x9bb7e8,
    directIntensity: 0.48,
    hemiIntensity: 0.45,
    fillIntensity: 0.18,
    envIntensity: 0.28,
  },
  {
    hour: 6.0,
    sky: 0xdd8d6e,
    fog: 0xe6a687,
    hemiSky: 0xffc79e,
    hemiGround: 0x453b34,
    direct: 0xffa663,
    directIntensity: 1.35,
    hemiIntensity: 0.78,
    fillIntensity: 0.34,
    envIntensity: 0.52,
  },
  {
    hour: 8.5,
    sky: 0x7cb9e8,
    fog: 0x9bcbe6,
    hemiSky: 0xaad8ff,
    hemiGround: 0x3b5933,
    direct: 0xfff0cf,
    directIntensity: 1.88,
    hemiIntensity: 1.0,
    fillIntensity: 0.42,
    envIntensity: 0.65,
  },
  {
    hour: 12.5,
    sky: 0x67b0eb,
    fog: 0x96cbe8,
    hemiSky: 0xc2e3ff,
    hemiGround: 0x436339,
    direct: 0xfff8e6,
    directIntensity: 2.15,
    hemiIntensity: 1.12,
    fillIntensity: 0.46,
    envIntensity: 0.72,
  },
  {
    hour: 16.5,
    sky: 0x83b6db,
    fog: 0xb6c8d6,
    hemiSky: 0xd9d8c7,
    hemiGround: 0x465634,
    direct: 0xffe0a8,
    directIntensity: 1.78,
    hemiIntensity: 0.94,
    fillIntensity: 0.38,
    envIntensity: 0.62,
  },
  {
    hour: 18.5,
    sky: 0xc96f55,
    fog: 0xd98766,
    hemiSky: 0xffa87a,
    hemiGround: 0x3c2c2a,
    direct: 0xff8a47,
    directIntensity: 1.25,
    hemiIntensity: 0.72,
    fillIntensity: 0.3,
    envIntensity: 0.48,
  },
  {
    hour: 20.3,
    sky: 0x1d2648,
    fog: 0x263157,
    hemiSky: 0x4e649e,
    hemiGround: 0x181c2b,
    direct: 0x8cb2eb,
    directIntensity: 0.58,
    hemiIntensity: 0.48,
    fillIntensity: 0.2,
    envIntensity: 0.32,
  },
  {
    hour: 24.0,
    sky: 0x0b1226,
    fog: 0x101933,
    hemiSky: 0x2f4478,
    hemiGround: 0x0e1421,
    direct: 0x8eb4f0,
    directIntensity: 0.52,
    hemiIntensity: 0.42,
    fillIntensity: 0.16,
    envIntensity: 0.25,
  },
];

/**
 * Zero-allocation keyframe interpolator computing smooth sun/moon trajectories,
 * sky/fog palettes, ambient hemisphere tones, and moonlight across 24 hours.
 */
export class CelestialLighting {
  private readonly cA = new THREE.Color();
  private readonly cB = new THREE.Color();

  readonly state: CelestialLightingState = {
    skyColor: new THREE.Color(0x7cb9e8),
    fogColor: new THREE.Color(0x9bcbe6),
    hemiSkyColor: new THREE.Color(0xaad8ff),
    hemiGroundColor: new THREE.Color(0x3b5933),
    directLightColor: new THREE.Color(0xfff0cf),
    directLightIntensity: 1.9,
    hemiIntensity: 1.0,
    fillIntensity: 0.42,
    envIntensity: 0.65,
    lightDir: new THREE.Vector3(0.5, 0.78, 0.38).normalize(),
    sunDir: new THREE.Vector3(0.5, 0.78, 0.38).normalize(),
    moonDir: new THREE.Vector3(-0.5, -0.78, -0.38).normalize(),
    sunElevation: 0.78,
    nightFactor: 0,
  };

  evaluate(timeMinutes: number): CelestialLightingState {
    const hours = ((timeMinutes / 60) % 24 + 24) % 24;

    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (hours >= KEYFRAMES[i].hour && hours <= KEYFRAMES[i + 1].hour) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(0.001, k1.hour - k0.hour);
    const rawT = THREE.MathUtils.clamp((hours - k0.hour) / span, 0, 1);
    // Smoothstep easing prevents harsh linear bends at sunrise/sunset
    const t = rawT * rawT * (3 - 2 * rawT);

    const lerpColor = (target: THREE.Color, hexA: number, hexB: number) => {
      this.cA.setHex(hexA);
      this.cB.setHex(hexB);
      target.copy(this.cA).lerp(this.cB, t);
    };

    lerpColor(this.state.skyColor, k0.sky, k1.sky);
    lerpColor(this.state.fogColor, k0.fog, k1.fog);
    lerpColor(this.state.hemiSkyColor, k0.hemiSky, k1.hemiSky);
    lerpColor(this.state.hemiGroundColor, k0.hemiGround, k1.hemiGround);
    lerpColor(this.state.directLightColor, k0.direct, k1.direct);

    this.state.directLightIntensity = THREE.MathUtils.lerp(k0.directIntensity, k1.directIntensity, t);
    this.state.hemiIntensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, t);
    this.state.fillIntensity = THREE.MathUtils.lerp(k0.fillIntensity, k1.fillIntensity, t);
    this.state.envIntensity = THREE.MathUtils.lerp(k0.envIntensity, k1.envIntensity, t);

    // Sun rises in East (+X) at 06:00, peaks at 12:00, sets in West (-X) at 18:00
    const sunAngle = ((hours - 6) / 24) * Math.PI * 2;
    const sunX = Math.cos(sunAngle);
    const sunY = Math.sin(sunAngle);
    const sunZ = 0.34;
    this.state.sunDir.set(sunX, sunY, sunZ).normalize();
    this.state.moonDir.set(-sunX, -sunY, -0.28).normalize();
    this.state.sunElevation = this.state.sunDir.y;

    // Smooth night factor: 0 when sun > +0.18, 1 when sun < -0.12
    this.state.nightFactor = 1 - THREE.MathUtils.smoothstep(sunY, -0.12, 0.18);

    // Use sun direction in day, moon direction at night (clamped above horizon for clean shadows)
    if (sunY >= -0.02) {
      this.state.lightDir.set(sunX, Math.max(0.24, sunY), sunZ).normalize();
    } else {
      this.state.lightDir.set(-sunX, Math.max(0.28, -sunY), 0.28).normalize();
    }

    return this.state;
  }
}
