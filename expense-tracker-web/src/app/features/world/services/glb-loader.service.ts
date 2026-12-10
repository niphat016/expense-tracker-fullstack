import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

@Injectable({ providedIn: 'root' })
export class GlbLoaderService {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<THREE.Group>>();

  async loadGlbModel(url: string, targetHeight?: number): Promise<THREE.Group> {
    const key = `${url}|${targetHeight ?? 'raw'}`;
    let pending = this.cache.get(key);
    if (!pending) {
      pending = this.fetchAndNormalize(url, targetHeight).catch((err) => {
        this.cache.delete(key);
        throw err;
      });
      this.cache.set(key, pending);
    }
    const template = await pending;
    return template.clone(true);
  }

  private async fetchAndNormalize(url: string, targetHeight?: number): Promise<THREE.Group> {
    const gltf = await this.loader.loadAsync(url);
    const root = gltf.scene;
    root.updateMatrixWorld(true);

    if (targetHeight && targetHeight > 0) {
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = targetHeight / Math.max(0.01, size.y);
      root.scale.multiplyScalar(scale);
      root.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(root);
      root.position.y -= scaledBox.min.y;
      root.updateMatrixWorld(true);
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
        if (std.emissiveMap) std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        if (typeof std.roughness === 'number' && std.roughness < 0.35) std.roughness = 0.72;
        if (typeof std.metalness === 'number' && std.metalness > 0.25) std.metalness = 0.05;
        std.needsUpdate = true;
      }
    });

    return root;
  }

  async disposeAll(): Promise<void> {
    const entries = Array.from(this.cache.values());
    this.cache.clear();
    const settled = await Promise.allSettled(entries);
    for (const res of settled) {
      if (res.status !== 'fulfilled') continue;
      res.value.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            const std = m as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.emissiveMap?.dispose();
            m.dispose();
          }
        }
      });
    }
  }
}
