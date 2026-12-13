import * as THREE from 'three';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { ResourceTracker } from '../core/ResourceTracker';
import { DUNGEON_TORCHES, TorchPlacement } from '../world/DungeonMapData';

interface TorchVisual {
  def: TorchPlacement;
  flameWorldPos: THREE.Vector3;
  outerFlame: THREE.Mesh;
  coreFlame: THREE.Mesh;
  halo: THREE.Sprite;
  phase: number;
}

/**
 * Manages dungeon atmosphere lighting: cool indigo-violet ambient shadows,
 * selective directional shadow caster, 3D wall torch sconces, animated flames,
 * and mobile-friendly dynamic PointLight pooling (nearest N torches to player).
 */
export class TorchLightingSystem {
  readonly root = new THREE.Group();
  readonly keyShadowLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimFillLight: THREE.DirectionalLight;

  private torches: TorchVisual[] = [];
  private lightPool: THREE.PointLight[] = [];
  private activeLightCount = 6;

  // Pre-allocated sort array to avoid GC in render loop
  private rankedIndices: number[] = [];
  private distCache: number[] = [];

  constructor(
    scene: THREE.Scene,
    materials: MaterialLibrary,
    tracker: ResourceTracker,
    isSoftwareGl: boolean
  ) {
    this.root.name = 'TorchLightingSystem';

    // Cool blue-purple dungeon ambient hemisphere light (signature mystical depth)
    this.hemiLight = new THREE.HemisphereLight(0x5262b8, 0x161224, 0.92);
    this.hemiLight.position.set(0, 20, 0);
    scene.add(this.hemiLight);

    // Subtle cool violet-blue vault rim light for stone silhouette contrast
    this.rimFillLight = new THREE.DirectionalLight(0x6373d1, 0.58);
    this.rimFillLight.position.set(-14, 18, -12);
    scene.add(this.rimFillLight);

    // Primary selective shadow-casting light (warm-neutral overhead angle following player)
    this.keyShadowLight = new THREE.DirectionalLight(0xffcb8c, 0.85);
    this.keyShadowLight.position.set(8, 17, 10);
    this.keyShadowLight.castShadow = !isSoftwareGl;
    this.keyShadowLight.shadow.mapSize.set(1024, 1024);
    this.keyShadowLight.shadow.camera.near = 2;
    this.keyShadowLight.shadow.camera.far = 42;
    const d = 14;
    this.keyShadowLight.shadow.camera.left = -d;
    this.keyShadowLight.shadow.camera.right = d;
    this.keyShadowLight.shadow.camera.top = d;
    this.keyShadowLight.shadow.camera.bottom = -d;
    this.keyShadowLight.shadow.bias = -0.0005;
    this.keyShadowLight.shadow.normalBias = 0.025;
    scene.add(this.keyShadowLight);
    scene.add(this.keyShadowLight.target);

    // Build reusable torch sconce geometries
    const bracketGeo = tracker.trackGeometry(new THREE.BoxGeometry(0.14, 0.34, 0.08));
    const handleGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.04, 0.03, 0.58, 6));
    const cupGeo = tracker.trackGeometry(new THREE.CylinderGeometry(0.13, 0.07, 0.16, 8));
    const outerFlameGeo = tracker.trackGeometry(new THREE.ConeGeometry(0.11, 0.36, 7));
    const coreFlameGeo = tracker.trackGeometry(new THREE.ConeGeometry(0.06, 0.22, 6));

    const haloMat = tracker.trackMaterial(
      new THREE.SpriteMaterial({
        map: materials.torchHaloTexture,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );

    for (let i = 0; i < DUNGEON_TORCHES.length; i++) {
      const t = DUNGEON_TORCHES[i];
      const g = new THREE.Group();
      g.position.set(t.x, t.y, t.z);

      // Orient torch outward along wall normal
      const yaw = Math.atan2(t.normalX, t.normalZ);
      g.rotation.y = yaw;

      const bracket = new THREE.Mesh(bracketGeo, materials.forgedIron);
      g.add(bracket);

      const armGroup = new THREE.Group();
      armGroup.position.set(0, -0.04, 0.08);
      armGroup.rotation.x = 0.42;

      const handle = new THREE.Mesh(handleGeo, materials.woodBarrel);
      handle.position.y = 0.24;
      armGroup.add(handle);

      const cup = new THREE.Mesh(cupGeo, materials.antiqueBrass);
      cup.position.y = 0.54;
      armGroup.add(cup);

      g.add(armGroup);

      // Flame positioned right above angled cup tip
      const flameLocalZ = 0.34;
      const flameLocalY = 0.54;

      const outerFlame = new THREE.Mesh(outerFlameGeo, materials.torchFlameOuter);
      outerFlame.position.set(0, flameLocalY + 0.14, flameLocalZ);
      g.add(outerFlame);

      const coreFlame = new THREE.Mesh(coreFlameGeo, materials.torchFlameCore);
      coreFlame.position.set(0, flameLocalY + 0.09, flameLocalZ);
      g.add(coreFlame);

      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.65, 1.65, 1);
      halo.position.set(0, flameLocalY + 0.14, flameLocalZ);
      g.add(halo);

      this.root.add(g);

      const worldFlame = new THREE.Vector3(
        t.x + t.normalX * 0.48,
        t.y + 0.65,
        t.z + t.normalZ * 0.48
      );

      this.torches.push({
        def: t,
        flameWorldPos: worldFlame,
        outerFlame,
        coreFlame,
        halo,
        phase: i * 1.37,
      });

      this.rankedIndices.push(i);
      this.distCache.push(0);
    }

    // Create fixed pool of 6 real-time PointLights (no shadows on point lights for 4GB mobile speed)
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xff8424, 0, 14.5, 1.65);
      pl.castShadow = false;
      scene.add(pl);
      this.lightPool.push(pl);
    }

    scene.add(this.root);
    tracker.trackObject(this.root);
  }

  configureQuality(
    maxActiveLights: number,
    shadowsEnabled: boolean,
    shadowMapSize: number,
    isSoftwareGl: boolean
  ): void {
    this.activeLightCount = Math.min(this.lightPool.length, Math.max(1, maxActiveLights));

    const allowShadows = shadowsEnabled && !isSoftwareGl;
    this.keyShadowLight.castShadow = allowShadows;
    if (allowShadows && this.keyShadowLight.shadow.mapSize.width !== shadowMapSize) {
      this.keyShadowLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
      this.keyShadowLight.shadow.map?.dispose();
      this.keyShadowLight.shadow.map = null;
    }

    // Turn off unused pool lights immediately
    for (let i = this.activeLightCount; i < this.lightPool.length; i++) {
      this.lightPool[i].intensity = 0;
    }
  }

  update(elapsed: number, playerX: number, playerZ: number): void {
    // Keep shadow frustum tightly centered on the player so shadows stay crisp across the dungeon
    this.keyShadowLight.position.set(playerX + 7.5, 17, playerZ + 9.5);
    this.keyShadowLight.target.position.set(playerX, 0, playerZ);
    this.keyShadowLight.target.updateMatrixWorld();

    // Animate all torch flame meshes & compute distances to player
    for (let i = 0; i < this.torches.length; i++) {
      const tv = this.torches[i];
      const f1 = Math.sin(elapsed * 8.4 + tv.phase);
      const f2 = Math.sin(elapsed * 14.2 + tv.phase * 2.1);
      const flicker = 1.0 + f1 * 0.1 + f2 * 0.06;

      tv.outerFlame.scale.set(0.92 + f1 * 0.08, flicker, 0.92 - f2 * 0.06);
      tv.coreFlame.scale.set(0.95 + f2 * 0.06, 0.95 + f1 * 0.12, 0.95);
      const haloSize = 1.55 + f1 * 0.14 + f2 * 0.08;
      tv.halo.scale.set(haloSize, haloSize, 1);

      const dx = tv.flameWorldPos.x - playerX;
      const dz = tv.flameWorldPos.z - playerZ;
      this.distCache[i] = dx * dx + dz * dz;
    }

    // Sort indices by distance to player (18 elements — tiny insertion sort with zero allocations)
    for (let i = 1; i < this.rankedIndices.length; i++) {
      const key = this.rankedIndices[i];
      const keyDist = this.distCache[key];
      let j = i - 1;
      while (j >= 0 && this.distCache[this.rankedIndices[j]] > keyDist) {
        this.rankedIndices[j + 1] = this.rankedIndices[j];
        j--;
      }
      this.rankedIndices[j + 1] = key;
    }

    // Bind active PointLight pool to the nearest N torches
    for (let p = 0; p < this.activeLightCount; p++) {
      const torch = this.torches[this.rankedIndices[p]];
      const light = this.lightPool[p];
      light.position.copy(torch.flameWorldPos);
      light.color.setHex(torch.def.color);

      const flick =
        1.0 +
        Math.sin(elapsed * 9.5 + torch.phase) * 0.11 +
        Math.sin(elapsed * 17.3 + torch.phase * 1.7) * 0.05;
      light.intensity = torch.def.intensity * flick;
    }
  }
}
