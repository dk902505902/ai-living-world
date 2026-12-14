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
    sky: 0x7aaad4,
    fog: 0xaabed4,
    hemiSky: 0xc9d2e6,
    hemiGround: 0x3f4c3d,
    direct: 0xffd79a,
    directIntensity: 1.75,
    hemiIntensity: 0.88,
    fillIntensity: 0.36,
    envIntensity: 0.56,
  },
  {
    hour: 18.15,
    sky: 0x5c4778,
    fog: 0x6b5280,
    hemiSky: 0x8a7bb8,
    hemiGround: 0x2e2544,
    direct: 0xff9b6e,
    directIntensity: 1.38,
    hemiIntensity: 0.72,
    fillIntensity: 0.34,
    envIntensity: 0.42,
  },
  {
    hour: 19.0,
    sky: 0x2b2954,
    fog: 0x353263,
    hemiSky: 0x686ca8,
    hemiGround: 0x24203b,
    direct: 0xff9874,
    directIntensity: 0.96,
    hemiIntensity: 0.62,
    fillIntensity: 0.34,
    envIntensity: 0.34,
  },
  {
    hour: 20.4,
    sky: 0x1a2042,
    fog: 0x232b54,
    hemiSky: 0x4f609c,
    hemiGround: 0x181a30,
    direct: 0x90b0eb,
    directIntensity: 0.62,
    hemiIntensity: 0.5,
    fillIntensity: 0.24,
    envIntensity: 0.3,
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
    skyColor: new THREE.Color(0x3a3466),
    fogColor: new THREE.Color(0x453e72),
    hemiSkyColor: new THREE.Color(0x7476b0),
    hemiGroundColor: new THREE.Color(0x282340),
    directLightColor: new THREE.Color(0xff9a72),
    directLightIntensity: 1.15,
    hemiIntensity: 0.66,
    fillIntensity: 0.34,
    envIntensity: 0.38,
    lightDir: new THREE.Vector3(-0.62, 0.52, 0.46).normalize(),
    sunDir: new THREE.Vector3(-0.62, 0.52, 0.46).normalize(),
    moonDir: new THREE.Vector3(0.62, -0.52, -0.46).normalize(),
    sunElevation: 0.12,
    nightFactor: 0.72,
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
    const sunZ = 0.42;
    this.state.sunDir.set(sunX, sunY, sunZ).normalize();
    this.state.moonDir.set(-sunX, -sunY, -0.28).normalize();
    this.state.sunElevation = this.state.sunDir.y;

    // Smooth golden-hour & dusk ramp: lanterns ignite richly starting around 17:15
    this.state.nightFactor = 1 - THREE.MathUtils.smoothstep(sunY, -0.06, 0.24);

    // Oblique angled sun/moon direction for crisp diorama shadows on rooftops, stairs, and facades
    if (sunY >= -0.22) {
      this.state.lightDir.set(sunX, Math.max(0.42, sunY), sunZ).normalize();
    } else {
      this.state.lightDir.set(-sunX, Math.max(0.45, -sunY), 0.36).normalize();
    }

    return this.state;
  }
}
