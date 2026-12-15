import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ResourceTracker } from '../core/ResourceTracker';

export interface ScultaAttachOptions {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  targetHeight?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tracker?: ResourceTracker;
  onAttached?: (group: THREE.Group) => void;
}

const templateCache = new Map<string, Promise<THREE.Group | null>>();
let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
  }
  return sharedLoader;
}

/**
 * Loads and caches a lightweight Sculta-exported .glb model once per URL.
 * Returns null safely in headless Node/SSR environments.
 */
export function loadScultaTemplate(url: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  const existing = templateCache.get(url);
  if (existing) return existing;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    getLoader().load(
      url,
      (gltf) => {
        const scene = gltf.scene;
        scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = false;
          }
        });
        resolve(scene);
      },
      undefined,
      () => resolve(null)
    );
  });

  templateCache.set(url, promise);
  return promise;
}

/**
 * Attaches a cloned Sculta .glb model to a parent Object3D asynchronously.
 * Shares cached geometry/material buffers for low 4GB RAM footprint.
 */
export function attachScultaModel(
  parent: THREE.Object3D,
  url: string,
  opts: ScultaAttachOptions = {}
): void {
  void loadScultaTemplate(url).then((template) => {
    if (!template) return;

    const clone = template.clone(true);
    if (opts.position) {
      clone.position.set(opts.position[0], opts.position[1], opts.position[2]);
    }
    if (opts.rotation) {
      clone.rotation.set(opts.rotation[0], opts.rotation[1], opts.rotation[2]);
    }
    if (opts.targetHeight !== undefined) {
      clone.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(clone);
      const rawH = Math.max(0.01, box.max.y - box.min.y);
      const s = opts.targetHeight / rawH;
      clone.scale.multiplyScalar(s);
      clone.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(clone);
      clone.position.y -= scaledBox.min.y;
    } else if (opts.scale !== undefined) {
      if (typeof opts.scale === 'number') {
        clone.scale.setScalar(opts.scale);
      } else {
        clone.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
      }
    }

    const castShadow = opts.castShadow ?? true;
    const receiveShadow = opts.receiveShadow ?? false;
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;
      }
    });

    parent.add(clone);
    opts.onAttached?.(clone);
  });
}
