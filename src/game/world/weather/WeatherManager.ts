import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { GRAPHICS_PRESETS, GraphicsQuality } from '../../rendering/GraphicsConfig';
import { CelestialLightingState } from '../time/CelestialLighting';
import { RainSystem } from './RainSystem';
import { SnowSystem } from './SnowSystem';
import { StormSystem } from './StormSystem';
import { WeatherTransition } from './WeatherTransition';
import { WEATHER_PROFILES, WeatherProfile, WeatherSnapshot, WeatherType } from './WeatherTypes';
import { WindSystem } from './WindSystem';

export interface OutdoorWeatherVisualModifiers {
  wetness: number;
  snowCoverage: number;
  frozenFactor: number;
  nightFactor: number;
  lightningFlash: number;
}

export interface OutdoorRegionAtmosphereHooks {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
  applyOutdoorSurfaceWeather?: (mods: OutdoorWeatherVisualModifiers) => void;
}

/**
 * Coordinates the full outdoor weather simulation (Sunny, Cloudy, Rain, Thunderstorm,
 * Snow, Frozen), gradual transitions, wind, rain/snow particles, clouds/lightning,
 * and combined Day/Night + Weather lighting application onto active outdoor regions.
 */
export class WeatherManager {
  readonly root = new THREE.Group();
  readonly transition: WeatherTransition;
  readonly wind = new WindSystem();
  readonly rain: RainSystem;
  readonly snow: SnowSystem;
  readonly storm: StormSystem;

  private quality: GraphicsQuality;
  private blended: WeatherProfile = { ...WEATHER_PROFILES.sunny };
  private readonly tmpSky = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpTint = new THREE.Color();
  private readonly tmpDirect = new THREE.Color();
  private readonly tmpHemiSky = new THREE.Color();

  constructor(
    tracker: ResourceTracker,
    quality: GraphicsQuality,
    initialWeather: WeatherType = 'sunny',
    deterministicSeed: number | null = null
  ) {
    this.quality = quality;
    this.root.name = 'WeatherSimulation';
    this.transition = new WeatherTransition(initialWeather, deterministicSeed);
    this.rain = new RainSystem(tracker, quality);
    this.snow = new SnowSystem(tracker, quality);
    this.storm = new StormSystem(tracker);

    this.root.add(this.rain.mesh, this.snow.points, this.storm.cloudGroup);
    this.recomputeBlendedProfile();
  }

  setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.rain.setQuality(quality);
    this.snow.setQuality(quality);
  }

  setWeather(target: WeatherType, instant = false): void {
    this.transition.transitionTo(target, instant, instant ? 0 : 7.0);
    this.recomputeBlendedProfile();
  }

  setAutoCycleEnabled(enabled: boolean): void {
    this.transition.setAutoCycleEnabled(enabled);
  }

  getCloudCover(): number {
    return this.blended.cloudCover;
  }

  getSnapshot(): WeatherSnapshot {
    const active = WEATHER_PROFILES[this.transition.getTo()];
    const intensity = Math.max(
      this.blended.rainRate,
      this.blended.snowRate,
      this.blended.frozenFactor,
      this.blended.cloudCover * 0.65
    );
    return {
      current: this.transition.getTo(),
      target: this.transition.getTo(),
      transitionProgress: this.transition.getProgress(),
      label: active.label,
      description: active.description,
      intensity: Number(intensity.toFixed(2)),
      windStrength: Number(this.wind.strength.toFixed(2)),
      wetness: Number(this.blended.wetness.toFixed(2)),
      snowCoverage: Number(this.blended.snowCoverage.toFixed(2)),
      frozenFactor: Number(this.blended.frozenFactor.toFixed(2)),
      cloudCover: Number(this.blended.cloudCover.toFixed(2)),
      lightningFlash: Number(this.storm.lightningFlash.toFixed(2)),
      autoCycleEnabled: this.transition.isAutoCycleEnabled(),
    };
  }

  private recomputeBlendedProfile(): void {
    const a = WEATHER_PROFILES[this.transition.getFrom()];
    const b = WEATHER_PROFILES[this.transition.getTo()];
    const t = this.transition.getProgress();
    const s = t * t * (3 - 2 * t);

    this.blended.type = b.type;
    this.blended.label = b.label;
    this.blended.description = b.description;
    this.blended.cloudCover = THREE.MathUtils.lerp(a.cloudCover, b.cloudCover, s);
    this.blended.rainRate = THREE.MathUtils.lerp(a.rainRate, b.rainRate, s);
    this.blended.snowRate = THREE.MathUtils.lerp(a.snowRate, b.snowRate, s);
    this.blended.windStrength = THREE.MathUtils.lerp(a.windStrength, b.windStrength, s);
    this.blended.sunMultiplier = THREE.MathUtils.lerp(a.sunMultiplier, b.sunMultiplier, s);
    this.blended.fogMultiplier = THREE.MathUtils.lerp(a.fogMultiplier, b.fogMultiplier, s);
    this.blended.wetness = THREE.MathUtils.lerp(a.wetness, b.wetness, s);
    this.blended.snowCoverage = THREE.MathUtils.lerp(a.snowCoverage, b.snowCoverage, s);
    this.blended.frozenFactor = THREE.MathUtils.lerp(a.frozenFactor, b.frozenFactor, s);
    this.blended.skyTintWeight = THREE.MathUtils.lerp(a.skyTintWeight, b.skyTintWeight, s);
    this.blended.skyTintHex = s >= 0.5 ? b.skyTintHex : a.skyTintHex;
  }

  update(params: {
    dt: number;
    elapsed: number;
    isOutdoor: boolean;
    scene: THREE.Scene;
    celestial: CelestialLightingState;
    outdoorRegion: OutdoorRegionAtmosphereHooks | null;
    playerX: number;
    playerY: number;
    playerZ: number;
    onThunder?: (strength: number) => void;
  }): void {
    const { dt, elapsed, isOutdoor, scene, celestial, outdoorRegion, playerX, playerY, playerZ } =
      params;

    this.transition.update(dt);
    this.recomputeBlendedProfile();
    this.wind.update(elapsed, this.blended.windStrength);

    const stormIntensity =
      this.transition.getTo() === 'thunderstorm'
        ? this.transition.getProgress()
        : this.transition.getFrom() === 'thunderstorm'
          ? 1 - this.transition.getProgress()
          : 0;

    const flash = this.storm.update(
      dt,
      isOutdoor,
      this.blended.cloudCover,
      stormIntensity,
      celestial.nightFactor,
      playerX,
      playerZ,
      this.wind,
      params.onThunder
    );

    this.rain.update(dt, this.blended.rainRate, isOutdoor, playerX, playerY, playerZ, this.wind);
    this.snow.update(
      dt,
      elapsed,
      this.blended.snowRate,
      isOutdoor,
      playerX,
      playerY,
      playerZ,
      this.wind
    );

    if (!isOutdoor || !outdoorRegion) return;

    // Combine Day/Night sky + Weather overcast/storm/snow tint + Lightning brightness surge
    this.tmpTint.setHex(this.blended.skyTintHex);
    // Keep night weather dark instead of brightening midnight with daylight cloud tint
    const nightDarken = THREE.MathUtils.lerp(1.0, 0.26, celestial.nightFactor);
    this.tmpTint.multiplyScalar(nightDarken);

    this.tmpSky.copy(celestial.skyColor).lerp(this.tmpTint, this.blended.skyTintWeight);
    this.tmpFog.copy(celestial.fogColor).lerp(this.tmpTint, this.blended.skyTintWeight * 0.9);

    if (flash > 0.01) {
      this.tmpSky.lerp(new THREE.Color(0xdceaff), flash * 0.65);
      this.tmpFog.lerp(new THREE.Color(0xdceaff), flash * 0.52);
    }

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.tmpSky);
    } else {
      scene.background = this.tmpSky.clone();
    }

    const qualityFogMult = GRAPHICS_PRESETS[this.quality].outdoorFogMultiplier;
    const baseFog = 0.0058 * this.blended.fogMultiplier * qualityFogMult;
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this.tmpFog);
      scene.fog.density = baseFog;
    } else {
      scene.fog = new THREE.FogExp2(this.tmpFog.getHex(), baseFog);
    }

    // Apply directional sun/moonlight + weather attenuation + lightning flash boost
    const dirDist = 38;
    outdoorRegion.sunLight.position.set(
      playerX + celestial.lightDir.x * dirDist,
      playerY + celestial.lightDir.y * dirDist,
      playerZ + celestial.lightDir.z * dirDist
    );
    outdoorRegion.sunLight.target.position.set(playerX, playerY, playerZ);
    outdoorRegion.sunLight.target.updateMatrixWorld();

    this.tmpDirect.copy(celestial.directLightColor);
    if (this.blended.frozenFactor > 0.05) {
      this.tmpDirect.lerp(new THREE.Color(0xc5e3ff), this.blended.frozenFactor * 0.45);
    }
    if (flash > 0.01) {
      this.tmpDirect.lerp(new THREE.Color(0xeef6ff), flash * 0.85);
    }
    outdoorRegion.sunLight.color.copy(this.tmpDirect);
    outdoorRegion.sunLight.intensity =
      celestial.directLightIntensity * this.blended.sunMultiplier + flash * 2.4;

    this.tmpHemiSky.copy(celestial.hemiSkyColor).lerp(this.tmpTint, this.blended.skyTintWeight * 0.45);
    if (this.blended.frozenFactor > 0.05) {
      this.tmpHemiSky.lerp(new THREE.Color(0xa6d4ff), this.blended.frozenFactor * 0.35);
    }
    outdoorRegion.hemiLight.color.copy(this.tmpHemiSky);
    outdoorRegion.hemiLight.groundColor.copy(celestial.hemiGroundColor);
    outdoorRegion.hemiLight.intensity =
      celestial.hemiIntensity * THREE.MathUtils.lerp(1.0, 0.72, this.blended.cloudCover) +
      flash * 0.75;

    outdoorRegion.fillLight.intensity = celestial.fillIntensity * this.blended.sunMultiplier;
    scene.environmentIntensity =
      celestial.envIntensity * THREE.MathUtils.lerp(1.0, 0.7, this.blended.cloudCover) +
      flash * 0.3;

    outdoorRegion.applyOutdoorSurfaceWeather?.({
      wetness: this.blended.wetness,
      snowCoverage: this.blended.snowCoverage,
      frozenFactor: this.blended.frozenFactor,
      nightFactor: celestial.nightFactor,
      lightningFlash: flash,
    });
  }
}
