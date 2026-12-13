import * as THREE from 'three';

/**
 * Tracks GPU resources (geometries, materials, textures) allocated by the game engine
 * so unmount or quality reconfiguration cleans up reliably without memory leaks.
 */
export class ResourceTracker {
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();

  trackGeometry<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  trackMaterial<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  trackTexture<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  trackObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.Line) {
        if (child.geometry) {
          this.geometries.add(child.geometry);
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m) {
            this.materials.add(m);
            this.trackMaterialTextures(m);
          }
        }
      }
    });
  }

  private trackMaterialTextures(mat: THREE.Material): void {
    const record = mat as unknown as Record<string, unknown>;
    const texKeys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap'];
    for (const key of texKeys) {
      const value = record[key];
      if (value instanceof THREE.Texture) {
        this.textures.add(value);
      }
    }
  }

  disposeTextures(): void {
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.clear();
  }

  disposeAll(): void {
    for (const geo of this.geometries) {
      geo.dispose();
    }
    this.geometries.clear();

    for (const mat of this.materials) {
      mat.dispose();
    }
    this.materials.clear();

    this.disposeTextures();
  }
}
