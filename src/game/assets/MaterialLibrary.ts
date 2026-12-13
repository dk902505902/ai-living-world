import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import {
  createContactShadowTexture,
  createRadialGlowTexture,
  createRuneCircleTexture,
  createStoneFloorTextures,
  createStoneWallTextures,
  createWoodTextures,
  PBRTextureSet,
} from '../rendering/ProceduralTextures';

export class MaterialLibrary {
  readonly wallStone: THREE.MeshStandardMaterial;
  readonly wallCap: THREE.MeshStandardMaterial;
  readonly floorStone: THREE.MeshStandardMaterial;
  readonly pillarStone: THREE.MeshStandardMaterial;
  readonly archStone: THREE.MeshStandardMaterial;
  readonly woodBarrel: THREE.MeshStandardMaterial;
  readonly woodCrate: THREE.MeshStandardMaterial;
  readonly forgedIron: THREE.MeshStandardMaterial;
  readonly antiqueBrass: THREE.MeshStandardMaterial;
  readonly clothBanner: THREE.MeshStandardMaterial;
  readonly torchFlameOuter: THREE.MeshBasicMaterial;
  readonly torchFlameCore: THREE.MeshBasicMaterial;
  readonly torchHaloTexture: THREE.CanvasTexture;
  readonly arcaneGlowTexture: THREE.CanvasTexture;
  readonly contactShadowMaterial: THREE.MeshBasicMaterial;
  readonly runeCircleMaterial: THREE.MeshBasicMaterial;
  readonly arcaneCrystal: THREE.MeshStandardMaterial;

  private activeTextureSets: PBRTextureSet[] = [];
  private anisotropy: number;

  constructor(private tracker: ResourceTracker, textureSize: number, anisotropy: number) {
    this.anisotropy = anisotropy;

    const wallSet = createStoneWallTextures(textureSize, anisotropy);
    const floorSet = createStoneFloorTextures(textureSize, anisotropy);
    const woodSet = createWoodTextures(textureSize, anisotropy);
    this.activeTextureSets = [wallSet, floorSet, woodSet];

    this.trackSet(wallSet);
    this.trackSet(floorSet);
    this.trackSet(woodSet);

    this.wallStone = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd0d6ec,
        map: wallSet.map,
        normalMap: wallSet.normalMap,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: wallSet.roughnessMap,
        roughness: 0.9,
        metalness: 0.05,
      })
    );

    this.wallCap = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x0b0d17,
        roughness: 0.95,
        metalness: 0.05,
      })
    );

    this.floorStone = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc2c9e2,
        map: floorSet.map,
        normalMap: floorSet.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: floorSet.roughnessMap,
        roughness: 0.82,
        metalness: 0.08,
      })
    );

    this.pillarStone = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xbcc4df,
        map: wallSet.map,
        normalMap: wallSet.normalMap,
        normalScale: new THREE.Vector2(1.25, 1.25),
        roughness: 0.86,
        metalness: 0.08,
      })
    );

    this.archStone = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xaab4d4,
        map: wallSet.map,
        normalMap: wallSet.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughness: 0.84,
        metalness: 0.1,
      })
    );

    this.woodBarrel = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xc69468,
        map: woodSet.map,
        normalMap: woodSet.normalMap,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.8,
        metalness: 0.04,
      })
    );

    this.woodCrate = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xb48458,
        map: woodSet.map,
        normalMap: woodSet.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.85,
        metalness: 0.04,
      })
    );

    this.forgedIron = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b4052,
        roughness: 0.42,
        metalness: 0.84,
      })
    );

    this.antiqueBrass = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd49b46,
        roughness: 0.3,
        metalness: 0.88,
      })
    );

    this.clothBanner = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x38285c,
        roughness: 0.92,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );

    this.torchFlameOuter = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xff7b1c,
        transparent: true,
        opacity: 0.92,
      })
    );

    this.torchFlameCore = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xfff3b0,
      })
    );

    this.torchHaloTexture = tracker.trackTexture(
      createRadialGlowTexture('rgba(255, 198, 92, 0.9)', 'rgba(255, 108, 22, 0.35)')
    );

    this.arcaneGlowTexture = tracker.trackTexture(
      createRadialGlowTexture('rgba(165, 180, 252, 0.95)', 'rgba(99, 102, 241, 0.32)')
    );

    const shadowTex = tracker.trackTexture(createContactShadowTexture());
    this.contactShadowMaterial = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    );

    const runeTex = tracker.trackTexture(createRuneCircleTexture());
    this.runeCircleMaterial = tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: runeTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.75,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );

    this.arcaneCrystal = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x818cf8,
        emissive: 0x4f46e5,
        emissiveIntensity: 1.4,
        roughness: 0.16,
        metalness: 0.2,
      })
    );
  }

  private trackSet(set: PBRTextureSet): void {
    this.tracker.trackTexture(set.map);
    this.tracker.trackTexture(set.normalMap);
    this.tracker.trackTexture(set.roughnessMap);
  }

  /**
   * Re-bakes procedural stone & wood textures when switching graphics quality preset.
   */
  rebuildForResolution(textureSize: number): void {
    for (const old of this.activeTextureSets) {
      old.map.dispose();
      old.normalMap.dispose();
      old.roughnessMap.dispose();
    }

    const wallSet = createStoneWallTextures(textureSize, this.anisotropy);
    const floorSet = createStoneFloorTextures(textureSize, this.anisotropy);
    const woodSet = createWoodTextures(textureSize, this.anisotropy);
    this.activeTextureSets = [wallSet, floorSet, woodSet];
    this.trackSet(wallSet);
    this.trackSet(floorSet);
    this.trackSet(woodSet);

    const applySet = (mat: THREE.MeshStandardMaterial, set: PBRTextureSet, useRough: boolean) => {
      mat.map = set.map;
      mat.normalMap = set.normalMap;
      if (useRough) mat.roughnessMap = set.roughnessMap;
      mat.needsUpdate = true;
    };

    applySet(this.wallStone, wallSet, true);
    applySet(this.pillarStone, wallSet, false);
    applySet(this.archStone, wallSet, false);
    applySet(this.floorStone, floorSet, true);
    applySet(this.woodBarrel, woodSet, false);
    applySet(this.woodCrate, woodSet, false);
  }
}
