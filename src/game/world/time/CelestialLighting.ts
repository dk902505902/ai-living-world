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

/**
 * Rich stylized storybook palette: teal-blue sunny skies, golden-hour amber sunlight,
 * warm olive-green ground bounce, and soft lilac twilight haze between keyframes.
 */
const KEYFRAMES: TimeKeyframe[] = [
  {
    hour: 0.0,
    sky: 0x0a1024,
    fog: 0x0d1730,
    hemiSky: 0x27406e,
    hemiGround: 0x0a1418,
    direct: 0x9fb8e8,
    directIntensity: 0.55,
    hemiIntensity: 0.46,
    fillIntensity: 0.22,
    envIntensity: 0.3,
  },
  {
    hour: 4.5,
    sky: 0x1b2748,
    fog: 0x243255,
    hemiSky: 0x4a608c,
    hemiGround: 0x1b2330,
    direct: 0xa9c4ec,
    directIntensity: 0.5,
    hemiIntensity: 0.5,
    fillIntensity: 0.24,
    envIntensity: 0.34,
  },
  {
    hour: 6.0,
    sky: 0xf0a878,
    fog: 0xf6c49a,
    hemiSky: 0xffcfa0,
    hemiGround: 0x5b4a3c,
    direct: 0xffb070,
    directIntensity: 1.55,
    hemiIntensity: 0.86,
    fillIntensity: 0.4,
    envIntensity: 0.62,
  },
  {
    hour: 8.5,
    sky: 0x58acda,
    fog: 0xb4dcea,
    hemiSky: 0xaededd,
    hemiGround: 0x4a6638,
    direct: 0xfff2d4,
    directIntensity: 2.1,
    hemiIntensity: 0.95,
    fillIntensity: 0.4,
    envIntensity: 0.6,
  },
  {
    hour: 12.5,
    sky: 0x3f9cd6,
    fog: 0xa0d4e8,
    hemiSky: 0xbde6ff,
    hemiGround: 0x476b3a,
    direct: 0xfff8e8,
    directIntensity: 2.45,
    hemiIntensity: 1.0,
    fillIntensity: 0.42,
    envIntensity: 0.62,
  },
  {
    hour: 16.5,
    sky: 0x6aa8d0,
    fog: 0xdccfa8,
    hemiSky: 0xffdca8,
    hemiGround: 0x4c5632,
    direct: 0xffd08a,
    directIntensity: 2.2,
    hemiIntensity: 0.78,
    fillIntensity: 0.34,
    envIntensity: 0.5,
  },
  {
    hour: 17.6,
    sky: 0x74a6c8,
    fog: 0xecc090,
    hemiSky: 0xffcb94,
    hemiGround: 0x3f4429,
    direct: 0xffbe7a,
    directIntensity: 1.95,
    hemiIntensity: 0.62,
    fillIntensity: 0.3,
    envIntensity: 0.4,
  },
  {
    hour: 18.6,
    sky: 0x8a7ba8,
    fog: 0xe2a081,
    hemiSky: 0xc79ab0,
    hemiGround: 0x3a2f42,
    direct: 0xff9a64,
    directIntensity: 1.22,
    hemiIntensity: 0.72,
    fillIntensity: 0.34,
    envIntensity: 0.44,
  },
  {
    hour: 19.6,
    sky: 0x3a3a66,
    fog: 0x4a4268,
    hemiSky: 0x6d6fa8,
    hemiGround: 0x241f38,
    direct: 0xff9070,
    directIntensity: 0.78,
    hemiIntensity: 0.58,
    fillIntensity: 0.3,
    envIntensity: 0.34,
  },
  {
    hour: 20.6,
    sky: 0x121a34,
    fog: 0x182244,
    hemiSky: 0x394a7a,
    hemiGround: 0x121c2c,
    direct: 0x9fb8e8,
    directIntensity: 0.55,
    hemiIntensity: 0.46,
    fillIntensity: 0.24,
    envIntensity: 0.3,
  },
  {
    hour: 24.0,
    sky: 0x0a1024,
    fog: 0x0d1730,
    hemiSky: 0x27406e,
    hemiGround: 0x0a1418,
    direct: 0x9fb8e8,
    directIntensity: 0.55,
    hemiIntensity: 0.46,
    fillIntensity: 0.22,
    envIntensity: 0.3,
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
    skyColor: new THREE.Color(0x86b0cc),
    fogColor: new THREE.Color(0xf0c996),
    hemiSkyColor: new THREE.Color(0xffd2a0),
    hemiGroundColor: new THREE.Color(0x4c4a36),
    directLightColor: new THREE.Color(0xffbe7a),
    directLightIntensity: 1.72,
    hemiIntensity: 0.92,
    fillIntensity: 0.4,
    envIntensity: 0.58,
    lightDir: new THREE.Vector3(-0.62, 0.52, 0.46).normalize(),
    sunDir: new THREE.Vector3(-0.62, 0.52, 0.46).normalize(),
    moonDir: new THREE.Vector3(0.62, -0.52, -0.46).normalize(),
    sunElevation: 0.157,
    nightFactor: 0.27,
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

    // Smooth golden-hour & dusk ramp: lanterns warm up through late afternoon while
    // the sky stays bright enough to read as a sunlit diorama, then deepen after sunset.
    this.state.nightFactor = 1 - THREE.MathUtils.smoothstep(sunY, -0.05, 0.26);

    // Oblique angled sun/moon direction for crisp diorama shadows on rooftops, stairs, and facades
    if (sunY >= -0.22) {
      this.state.lightDir.set(sunX, Math.max(0.42, sunY), sunZ).normalize();
    } else {
      this.state.lightDir.set(-sunX, Math.max(0.45, -sunY), 0.36).normalize();
    }

    return this.state;
  }
}
