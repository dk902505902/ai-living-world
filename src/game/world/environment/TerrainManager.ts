import * as THREE from 'three';
import { ResourceTracker } from '../../core/ResourceTracker';
import { WorldBounds } from '../../physics/CollisionSystem';
import { InteractableDef } from '../DungeonMapData';

export interface ForestLandmarkInfo {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  kind: 'entrance' | 'bridge' | 'shrine' | 'hollow' | 'ruins' | 'crossroads';
}

export const FOREST_PLAYER_SPAWN = { x: 0, z: 24.4, yaw: Math.PI };

export const FOREST_DUNGEON_RETURN = {
  x: 0,
  z: 28.1,
  width: 4.4,
  triggerZ: 27.3,
};

export const FOREST_VILLAGE_GATE = {
  x: 4.0,
  z: -56.2,
  width: 5.0,
  triggerZ: -55.2,
  returnSpawnX: 4.0,
  returnSpawnZ: -51.8,
};

export const FOREST_WORLD_BOUNDS: WorldBounds = {
  minX: -54,
  maxX: 54,
  minZ: -58,
  maxZ: 29.2,
};

export const FOREST_CAMERA_BOUNDS = {
  minX: -48,
  maxX: 48,
  minZ: -52,
  maxZ: 25.5,
};

export const FOREST_LANDMARKS: ForestLandmarkInfo[] = [
  {
    id: 'vault_entrance',
    name: 'Ancient Vault Entrance',
    subtitle: 'Threshold of the Underground Sanctum',
    x: 0,
    z: 27.8,
    radius: 9.5,
    kind: 'entrance',
  },
  {
    id: 'crossroads',
    name: 'Whispering Crossroads',
    subtitle: 'Sunlit Forest Trail Junction',
    x: 0,
    z: 6.0,
    radius: 8.5,
    kind: 'crossroads',
  },
  {
    id: 'timber_bridge',
    name: 'Timber Stream Bridge',
    subtitle: 'Crossing over Brookwater Stream',
    x: 0,
    z: -12.0,
    radius: 8.5,
    kind: 'bridge',
  },
  {
    id: 'elder_hollow',
    name: 'Elder Tree Hollow',
    subtitle: 'Western Sanctuary of Moss & Roots',
    x: -28.0,
    z: 2.0,
    radius: 12.0,
    kind: 'hollow',
  },
  {
    id: 'sunlit_wayshrine',
    name: 'Sunlit Wayshrine',
    subtitle: 'Eastern Ring of Standing Stones',
    x: 28.0,
    z: 4.0,
    radius: 12.0,
    kind: 'shrine',
  },
  {
    id: 'starlight_ruins',
    name: 'Starlight Ruin Arch',
    subtitle: 'Northern Overlook of the Old Builders',
    x: 4.0,
    z: -40.0,
    radius: 13.0,
    kind: 'ruins',
  },
  {
    id: 'village_gate_north',
    name: 'Oakridge Village Road Gate',
    subtitle: 'Northern Timber Arch to Oakridge Village',
    x: 4.0,
    z: -55.5,
    radius: 9.0,
    kind: 'entrance',
  },
];

export const FOREST_INTERACTABLES: InteractableDef[] = [
  {
    id: 'forest_dungeon_entrance',
    type: 'door',
    title: 'Ancient Dungeon Entrance',
    actionLabel: 'Enter Dungeon',
    discoveredText: 'Descending back into the Sanctum of Awakening.',
    x: 0,
    z: 27.1,
    rotationY: Math.PI,
    radius: 0.2,
    interactRange: 3.1,
    isRelic: false,
  },
  {
    id: 'forest_signpost',
    type: 'pedestal',
    title: 'Crossroads Waypost',
    actionLabel: 'Read Signpost',
    discoveredText: 'North: Timber Bridge & Starlight Ruins. West: Elder Tree Hollow. East: Sunlit Wayshrine. South: Ancient Dungeon.',
    x: 2.3,
    z: 6.2,
    rotationY: -0.4,
    radius: 0.45,
    interactRange: 2.6,
    isRelic: false,
  },
  {
    id: 'forest_wayshrine_cairn',
    type: 'shrine',
    title: 'Sunlit Wayshrine Cairn',
    actionLabel: 'Attune Wayshrine',
    discoveredText: 'Warm amber resonance hums through the standing stones — an ancient marker guiding travelers out of the vaults.',
    x: 28.0,
    z: 4.0,
    rotationY: 0,
    radius: 0.85,
    interactRange: 2.8,
    isRelic: true,
  },
  {
    id: 'forest_elder_plaque',
    type: 'shrine',
    title: 'Elder Hollow Stone',
    actionLabel: 'Read Carving',
    discoveredText: 'Beneath the Elder Tree lies a mossy vow: "Roots remember every kingdom before the stone is laid."',
    x: -25.4,
    z: 4.4,
    rotationY: 0.65,
    radius: 0.65,
    interactRange: 2.6,
    isRelic: true,
  },
  {
    id: 'forest_starlight_sundial',
    type: 'beacon',
    title: 'Starlight Ruin Sundial',
    actionLabel: 'Examine Sundial',
    discoveredText: 'Carved brass rings align with the mountain ridge — a skyward compass left behind by the dungeon builders.',
    x: 4.0,
    z: -40.0,
    rotationY: 0,
    radius: 0.95,
    interactRange: 3.0,
    isRelic: true,
  },
  {
    id: 'forest_village_gate',
    type: 'door',
    title: 'Road to Oakridge Village',
    actionLabel: 'Enter Oakridge Village',
    discoveredText: 'Following the cobblestone road north into Oakridge Village.',
    x: 4.0,
    z: -54.8,
    rotationY: 0,
    radius: 0.25,
    interactRange: 3.3,
    isRelic: false,
  },
];

/** Center Z coordinate of the winding forest stream at a given world X. */
export function getStreamCenterZ(x: number): number {
  return -12.0 + Math.sin(x * 0.078) * 3.8 + Math.cos(x * 0.032) * 1.4;
}

/** True when (x, z) lies on the walkable Timber Stream Bridge deck. */
export function isOnForestBridge(x: number, z: number): boolean {
  return Math.abs(x) <= 2.65 && z >= -16.6 && z <= -7.4;
}

/** Minimum distance from (x, z) to any of the main dirt forest trails. */
export function getDistanceToForestPath(x: number, z: number): number {
  const segDist = (ax: number, az: number, bx: number, bz: number): number => {
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq <= 0.0001) return Math.hypot(x - ax, z - az);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq));
    return Math.hypot(x - (ax + t * vx), z - (az + t * vz));
  };

  return Math.min(
    // Main South-to-North spine (Dungeon Entrance -> Crossroads -> Bridge -> Starlight Ruins -> Village Gate)
    segDist(0, 27.5, 0, 6),
    segDist(0, 6, 0, -16),
    segDist(0, -16, 4, -40),
    segDist(4, -40, 4, -56.5),
    // West branch to Elder Tree Hollow
    segDist(0, 6, -15, 5),
    segDist(-15, 5, -28, 2),
    // East branch to Sunlit Wayshrine
    segDist(0, 6, 15, 6),
    segDist(15, 6, 28, 4)
  );
}

/** True when (x, z) lies within halfWidth meters of any main forest trail. */
export function isOnForestPath(x: number, z: number, halfWidth = 2.8): boolean {
  return getDistanceToForestPath(x, z) < halfWidth;
}

/**
 * Pure deterministic ground height function for the Whispering Forest.
 * Shared across terrain mesh generation, player grounding, camera elevation, and props.
 */
export function getForestTerrainHeight(x: number, z: number): number {
  // Natural rolling hills across the valley
  let h =
    Math.sin(x * 0.048) * Math.cos(z * 0.045) * 1.25 +
    Math.sin(x * 0.11 + z * 0.07) * 0.42 +
    Math.cos((x - z) * 0.035) * 0.65;

  // Gently rise toward the northern Starlight Ruin overlook
  if (z < -18) {
    const northFactor = THREE.MathUtils.clamp((-18 - z) / 36, 0, 1);
    h += northFactor * northFactor * 2.1;
  }

  // Flatten the southern courtyard outside the Ancient Dungeon Entrance so transition is level
  const entranceDist = Math.hypot(x, z - 25.0);
  const entranceFlat = THREE.MathUtils.smoothstep(entranceDist, 5.5, 14.5);
  h *= entranceFlat;

  // Carve the gentle stream channel running East-West
  const streamZ = getStreamCenterZ(x);
  const distToStream = Math.abs(z - streamZ);
  if (distToStream < 6.5) {
    const carve = 1 - THREE.MathUtils.smoothstep(distToStream, 1.8, 6.5);
    h = THREE.MathUtils.lerp(h, -1.05, carve * 0.92);
  }

  // Smooth clearing plateaus at major landmarks
  const flattenAt = (lx: number, lz: number, targetY: number, innerR: number, outerR: number) => {
    const d = Math.hypot(x - lx, z - lz);
    if (d < outerR) {
      const f = 1 - THREE.MathUtils.smoothstep(d, innerR, outerR);
      h = THREE.MathUtils.lerp(h, targetY, f);
    }
  };
  flattenAt(28, 4, 0.85, 4.5, 11.0);
  flattenAt(-28, 2, 0.65, 4.5, 11.0);
  flattenAt(4, -40, 2.25, 5.5, 12.5);
  flattenAt(4, -55, 2.1, 4.8, 9.5);

  // Raise walkable deck & gentle ramps on the Timber Stream Bridge
  if (Math.abs(x) <= 2.9 && z >= -17.6 && z <= -6.4) {
    const rampNorth = THREE.MathUtils.smoothstep(z, -17.6, -15.2);
    const rampSouth = 1 - THREE.MathUtils.smoothstep(z, -8.8, -6.4);
    const bridgeBlend = Math.min(rampNorth, rampSouth);
    const archCurve = Math.cos(((z + 12.0) / 4.6) * (Math.PI * 0.5));
    const bridgeDeckY = 0.42 + Math.max(0, archCurve) * 0.34;
    if (Math.abs(x) <= 2.45) {
      return THREE.MathUtils.lerp(h, bridgeDeckY, bridgeBlend);
    }
  }

  // Rising natural perimeter cliffs outside playable bounds
  const edgeX = Math.max(0, Math.abs(x) - 48);
  const edgeZ = Math.max(0, z > 27 ? z - 27 : Math.max(0, -52 - z));
  const edge = Math.max(edgeX, edgeZ);
  if (edge > 0) {
    h += Math.min(9.5, edge * edge * 0.085);
  }

  return h;
}

export function getForestLocationInfo(x: number, z: number): {
  id: string;
  name: string;
  subtitle: string;
  nearbyLandmarks: string[];
} {
  let active = {
    id: 'whispering_woods',
    name: 'Whispering Forest',
    subtitle: 'Sunlit Ancient Woodland',
  };

  let bestDist = Infinity;
  const ranked: Array<{ name: string; dist: number }> = [];

  for (const lm of FOREST_LANDMARKS) {
    const dist = Math.hypot(x - lm.x, z - lm.z);
    ranked.push({ name: lm.name, dist });
    if (dist <= lm.radius && dist < bestDist) {
      bestDist = dist;
      active = { id: lm.id, name: lm.name, subtitle: lm.subtitle };
    }
  }

  if (bestDist === Infinity) {
    if (getDistanceToForestPath(x, z) < 3.4) {
      active = {
        id: 'forest_pathway',
        name: 'Northern Forest Trail',
        subtitle: 'Winding Woodland Path',
      };
    } else if (x < -10) {
      active = {
        id: 'west_woods',
        name: 'Western Mossy Woods',
        subtitle: 'Dense Pine & Boulder Glade',
      };
    } else if (x > 10) {
      active = {
        id: 'east_woods',
        name: 'Eastern Sunlit Glade',
        subtitle: 'Meadow Trail to the Wayshrine',
      };
    }
  }

  ranked.sort((a, b) => a.dist - b.dist);
  const nearbyLandmarks = ranked
    .filter((r) => r.dist <= 32)
    .slice(0, 3)
    .map((r) => r.name);

  return {
    ...active,
    nearbyLandmarks,
  };
}

/**
 * Generates a subtle procedural grass/earth detail canvas texture (no external downloads).
 */
function createForestGroundDetailTexture(size = 256): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#d8e0d0';
  ctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Organic soil & grass micro-grain
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.5;
    const shade = 195 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgb(${shade - 8}, ${shade + 4}, ${shade - 14})`;
    ctx.fillRect(x, y, r, r);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the 3D Whispering Forest terrain mesh, winding stream water surface,
 * and distant atmospheric mountain silhouette ring.
 */
export class TerrainManager {
  readonly root = new THREE.Group();
  readonly terrainMaterial: THREE.MeshStandardMaterial;
  readonly waterMaterial: THREE.MeshStandardMaterial;
  private readonly waterMesh: THREE.Mesh;

  constructor(tracker: ResourceTracker) {
    this.root.name = 'ForestTerrain';

    // 1. Heightmapped vertex-colored forest terrain
    const width = 144;
    const depth = 132;
    const segX = 68;
    const segZ = 62;
    const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    // Center around z = -12 so playable Z [-58..30] has generous border cliffs
    geo.translate(0, 0, -12);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cMeadow = new THREE.Color(0x557d42);
    const cDeepMoss = new THREE.Color(0x3a5d36);
    const cPath = new THREE.Color(0x9b8059);
    const cBank = new THREE.Color(0x7c7058);
    const cCliff = new THREE.Color(0x636973);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      // Sample terrain without bridge deck boost so the stream bed dips cleanly under the bridge
      let y = getForestTerrainHeight(vx, vz);
      if (isOnForestBridge(vx, vz)) {
        y = -1.05;
      }
      pos.setY(i, y);

      const pathDist = getDistanceToForestPath(vx, vz);
      const streamDist = Math.abs(vz - getStreamCenterZ(vx));
      const noise = Math.sin(vx * 0.21) * Math.cos(vz * 0.19) * 0.5 + 0.5;

      tmp.copy(cMeadow).lerp(cDeepMoss, noise * 0.65);

      if (pathDist < 2.8) {
        const pathFactor = 1 - THREE.MathUtils.smoothstep(pathDist, 1.1, 2.8);
        tmp.lerp(cPath, pathFactor * 0.88);
      }

      if (streamDist < 4.5) {
        const bankFactor = 1 - THREE.MathUtils.smoothstep(streamDist, 1.5, 4.5);
        tmp.lerp(cBank, bankFactor * 0.75);
      }

      if (y > 2.9) {
        const rockFactor = THREE.MathUtils.smoothstep(y, 2.9, 5.8);
        tmp.lerp(cCliff, rockFactor * 0.9);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const rawDetailTex = createForestGroundDetailTexture(256);
    const detailTex = rawDetailTex ? tracker.trackTexture(rawDetailTex) : null;
    this.terrainMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: detailTex,
        roughness: 0.92,
        metalness: 0.02,
      })
    );

    const terrainMesh = new THREE.Mesh(geo, this.terrainMaterial);
    terrainMesh.receiveShadow = true;
    this.root.add(terrainMesh);

    // 2. Winding forest stream ribbon
    const waterGeo = new THREE.PlaneGeometry(126, 6.2, 44, 2);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position;
    for (let i = 0; i < wPos.count; i++) {
      const wx = wPos.getX(i);
      const localZ = wPos.getZ(i);
      wPos.setZ(i, getStreamCenterZ(wx) + localZ);
    }
    waterGeo.computeVertexNormals();

    this.waterMaterial = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x3b8ea8,
        emissive: 0x113646,
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.25,
        transparent: true,
        opacity: 0.86,
      })
    );

    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    this.waterMesh.position.y = -0.32;
    this.waterMesh.receiveShadow = true;
    this.root.add(this.waterMesh);

    // 3. Distant horizon mountain peaks (low-poly atmospheric silhouette ring)
    this.buildDistantMountains(tracker);

    tracker.trackObject(this.root);
  }

  private buildDistantMountains(tracker: ResourceTracker): void {
    const mountainGroup = new THREE.Group();
    mountainGroup.name = 'DistantMountains';

    const rockMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x56647a,
        roughness: 0.95,
        metalness: 0.02,
        flatShading: true,
      })
    );

    const snowCapMat = tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xcfdbe8,
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true,
      })
    );

    const peakCount = 18;
    for (let i = 0; i < peakCount; i++) {
      const angle = (i / peakCount) * Math.PI * 2;
      const dist = 88 + (i % 3) * 14;
      const px = Math.cos(angle) * dist;
      const pz = -12 + Math.sin(angle) * dist;
      const height = 24 + ((i * 11) % 19);
      const radius = 16 + ((i * 7) % 11);

      const peak = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6), rockMat);
      peak.position.set(px, height * 0.42 - 3, pz);
      peak.rotation.y = i * 0.7;
      mountainGroup.add(peak);

      if (height > 31) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.36, height * 0.34, 6), snowCapMat);
        cap.position.set(px, height * 0.76 - 3, pz);
        cap.rotation.y = i * 0.7;
        mountainGroup.add(cap);
      }
    }

    this.root.add(mountainGroup);
  }

  update(elapsed: number): void {
    // Gentle vertical shimmer on stream surface
    this.waterMesh.position.y = -0.32 + Math.sin(elapsed * 1.9) * 0.025;
  }
}
