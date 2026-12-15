import { Injectable, inject, signal } from '@angular/core';
import * as THREE from 'three';
import { FISH_CATALOG, FishSpeciesConfig } from './fishing.config';
import { GlbLoaderService } from '../services/glb-loader.service';

/**
 * Generates and caches crisp studio-lit 3D PNG thumbnails for every fish species
 * from the real GLB models (fish-a.glb, fish-b.glb, crab.glb) tinted by species color.
 * Uses a single tiny offscreen WebGLRenderer and disposes it immediately after rendering!
 */
@Injectable({ providedIn: 'root' })
export class FishThumbnailService {
  private readonly glbLoader = inject(GlbLoaderService);
  readonly thumbs = signal<Record<string, string>>({});
  private initialized = false;

  ensureLoaded(): void {
    if (this.initialized || typeof document === 'undefined') return;
    this.initialized = true;
    void this.renderAllSpecies();
  }

  getThumb(speciesId: string): string | null {
    if (!this.initialized) this.ensureLoaded();
    return this.thumbs()[speciesId] ?? null;
  }

  private async renderAllSpecies(): Promise<void> {
    try {
      const [fishA, fishB, crab] = await Promise.all([
        this.glbLoader.loadGlbModel('/assets/world/models/animals/fish-a.glb', 1.25).catch(() => null),
        this.glbLoader.loadGlbModel('/assets/world/models/animals/fish-b.glb', 1.25).catch(() => null),
        this.glbLoader.loadGlbModel('/assets/world/models/animals/crab.glb', 1.15).catch(() => null)
      ]);
      if (!fishA && !fishB) return;

      const size = 160;
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(size, size);
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.22;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
      camera.position.set(0, 0.14, 2.55);
      camera.lookAt(0, 0, 0);

      const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 1.45);
      const key = new THREE.DirectionalLight(0xfffbeb, 1.85);
      key.position.set(2.4, 3.2, 3.4);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
      rim.position.set(-2.5, 1.5, -2.0);
      scene.add(hemi, key, rim);

      const out: Record<string, string> = {};

      for (const sp of FISH_CATALOG) {
        const base =
          sp.id === 'blue-swimming-crab' && crab
            ? crab
            : sp.modelFile === 'fish-b.glb' && fishB
              ? fishB
              : fishA ?? fishB;
        if (!base) continue;

        const clone = this.makeTintedClone(base, sp);
        clone.updateMatrixWorld(true);
        // Center bounding box cleanly in frame and measure actual world axes
        const box = new THREE.Box3().setFromObject(clone);
        const center = box.getCenter(new THREE.Vector3());
        const bSize = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(bSize.x, bSize.y, bSize.z, 0.01);
        const fit = 1.92 / maxDim;
        clone.scale.multiplyScalar(fit);
        clone.position.set(-center.x * fit, -center.y * fit, -center.z * fit);

        const pivot = new THREE.Group();
        pivot.add(clone);
        if (sp.id === 'blue-swimming-crab') {
          pivot.rotation.set(0.42, 0.25, 0);
        } else if (bSize.z > bSize.x) {
          // Fish body lies along Z -> rotate ~82 deg so full broadside head-to-tail faces camera!
          pivot.rotation.set(0.06, Math.PI * 0.46, 0);
        } else {
          // Fish body already lies along X -> slight 12 deg 3/4 angle so full broadside shows!
          pivot.rotation.set(0.06, 0.22, 0);
        }
        scene.add(pivot);

        renderer.render(scene, camera);
        out[sp.id] = renderer.domElement.toDataURL('image/png');
        scene.remove(pivot);
      }

      renderer.dispose();
      this.thumbs.set(out);
    } catch {
      // Non-fatal: UI gracefully falls back to emoji if offscreen WebGL unavailable
    }
  }

  private makeTintedClone(template: THREE.Group, sp: FishSpeciesConfig): THREE.Group {
    const clone = template.clone(true);
    const tint = new THREE.Color(sp.tintHex);
    const isLeg = sp.rarity === 'legendary';
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        const orig = m.material;
        const patch = (mat: THREE.Material) => {
          const c = mat.clone();
          if (c instanceof THREE.MeshStandardMaterial) {
            c.color.lerp(tint, 0.58);
            c.roughness = 0.38;
            c.metalness = isLeg ? 0.32 : 0.1;
            if (isLeg) {
              c.emissive = new THREE.Color(0xfbbf24);
              c.emissiveIntensity = 0.35;
            }
          }
          return c;
        };
        m.material = Array.isArray(orig) ? orig.map(patch) : patch(orig);
      }
    });
    return clone;
  }
}
