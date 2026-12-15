import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type HumanAnimState = 'idle' | 'walk' | 'run';

export interface LoadedHumanAvatar {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<HumanAnimState, THREE.AnimationAction>>;
  setAnimState: (state: HumanAnimState) => void;
  update: (dt: number) => void;
}

const gltfCache = new Map<string, Promise<GLTF | null>>();
let loaderInstance: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!loaderInstance) loaderInstance = new GLTFLoader();
  return loaderInstance;
}

export function loadCachedGLTF(url: string): Promise<GLTF | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = gltfCache.get(url);
  if (existing) return existing;

  const p = new Promise<GLTF | null>((resolve) => {
    getLoader().load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null)
    );
  });
  gltfCache.set(url, p);
  return p;
}

/**
 * Retargets Soldier.glb's Idle/Walk/Run AnimationClips onto another Mixamo or ReadyPlayerMe rig
 * by keeping only quaternion tracks (so bone-scale differences never distort Hips position)
 * and optionally stripping the "mixamorig:" prefix.
 */
function retargetClip(
  clip: THREE.AnimationClip,
  stripMixamoPrefix: boolean
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;
    if (track.name.includes('Hips.')) continue;
    const cloned = track.clone();
    if (stripMixamoPrefix) {
      cloned.name = cloned.name.replace('mixamorig:', '');
    }
    tracks.push(cloned);
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

export interface HumanAvatarOptions {
  url: string;
  targetHeight?: number;
  facingRotationY?: number;
  stripMixamoPrefix?: boolean;
  useSoldierAnimations?: boolean;
}

/**
 * Loads a real rigged human .glb character, normalizes its height to `targetHeight`,
 * grounds its feet at y = 0, and binds smooth Idle / Walk / Run skeletal animations.
 */
export async function createHumanAvatar(
  opts: HumanAvatarOptions
): Promise<LoadedHumanAvatar | null> {
  const [gltf, soldierGltf] = await Promise.all([
    loadCachedGLTF(opts.url),
    opts.useSoldierAnimations ? loadCachedGLTF('/models/Soldier.glb') : Promise.resolve(null),
  ]);
  if (!gltf) return null;

  const model = SkeletonUtils.clone(gltf.scene) as THREE.Group;
  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
    }
  });

  // Normalize height & ground feet at y = 0
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const rawHeight = Math.max(0.01, box.max.y - box.min.y);
  const targetH = opts.targetHeight ?? 1.78;
  const scale = targetH / rawHeight;

  const wrapper = new THREE.Group();
  model.scale.multiplyScalar(scale);
  model.rotation.y = opts.facingRotationY ?? 0;
  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBox.min.y;
  wrapper.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions: Partial<Record<HumanAnimState, THREE.AnimationAction>> = {};

  const sourceAnims =
    opts.useSoldierAnimations && soldierGltf
      ? soldierGltf.animations
      : gltf.animations;

  const findClip = (name: string) =>
    sourceAnims.find((c) => c.name.toLowerCase() === name.toLowerCase());

  const idleClip = findClip('Idle') ?? sourceAnims[0];
  const walkClip = findClip('Walk');
  const runClip = findClip('Run');

  const bindClip = (state: HumanAnimState, clip?: THREE.AnimationClip) => {
    if (!clip) return;
    const finalClip =
      opts.useSoldierAnimations
        ? retargetClip(clip, Boolean(opts.stripMixamoPrefix))
        : clip;
    actions[state] = mixer.clipAction(finalClip);
  };

  bindClip('idle', idleClip);
  bindClip('walk', walkClip);
  bindClip('run', runClip);

  let currentState: HumanAnimState | null = null;
  if (actions.idle) {
    actions.idle.play();
    currentState = 'idle';
  }

  const setAnimState = (next: HumanAnimState) => {
    const resolved: HumanAnimState = actions[next]
      ? next
      : actions.walk && next === 'run'
        ? 'walk'
        : 'idle';
    if (resolved === currentState) return;
    const prevAction = currentState ? actions[currentState] : undefined;
    const nextAction = actions[resolved];
    if (!nextAction) return;

    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, 0.22, true);
    }
    currentState = resolved;
  };

  return {
    group: wrapper,
    mixer,
    actions,
    setAnimState,
    update: (dt: number) => mixer.update(dt),
  };
}
