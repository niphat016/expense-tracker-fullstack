import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface AnimatedGlbResult {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
}

interface CachedTemplate {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
}

export class CharacterAnimController {
  readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private currentKey: string | null = null;

  constructor(
    private readonly root: THREE.Object3D,
    animations: THREE.AnimationClip[],
    clipMap: {
      idle: string;
      idleAlt?: string;
      walk?: string;
      run?: string;
      wave?: string;
      thumbsUp?: string;
      pull?: string;
      sit?: string;
      sitAlt?: string;
    }
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    const register = (key: string, wanted?: string) => {
      if (!wanted) return;
      const clip = this.findClip(animations, wanted);
      if (clip) this.actions.set(key, this.mixer.clipAction(clip));
    };
    register('idle', clipMap.idle);
    register('idleAlt', clipMap.idleAlt);
    register('walk', clipMap.walk);
    register('run', clipMap.run);
    register('wave', clipMap.wave);
    register('thumbsUp', clipMap.thumbsUp);
    register('pull', clipMap.pull);
    register('sit', clipMap.sit);
    register('sitAlt', clipMap.sitAlt);
    this.play('idle', 1);
  }

  private findClip(animations: THREE.AnimationClip[], name: string): THREE.AnimationClip | null {
    const exact = THREE.AnimationClip.findByName(animations, name);
    if (exact) return exact;
    const lower = name.toLowerCase();
    return (
      animations.find((c) => c.name.toLowerCase() === lower) ??
      animations.find((c) => c.name.toLowerCase().includes(lower)) ??
      null
    );
  }

  play(key: string, timeScale = 1): void {
    const targetKey = this.actions.has(key) ? key : this.actions.has('idle') ? 'idle' : null;
    if (!targetKey) return;
    const nextAction = this.actions.get(targetKey)!;
    nextAction.timeScale = timeScale;
    if (this.currentKey === targetKey) return;
    const prevAction = this.currentKey ? this.actions.get(this.currentKey) : null;
    nextAction.reset().play();
    if (prevAction && prevAction !== nextAction) {
      nextAction.crossFadeFrom(prevAction, 0.22, true);
    }
    this.currentKey = targetKey;
  }

  setTimeScale(timeScale: number): void {
    if (!this.currentKey) return;
    const action = this.actions.get(this.currentKey);
    if (action) action.timeScale = timeScale;
  }

  has(key: string): boolean {
    return this.actions.has(key);
  }

  update(deltaSec: number): void {
    this.mixer.update(deltaSec);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.currentKey = null;
  }
}

@Injectable({ providedIn: 'root' })
export class GlbLoaderService {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<CachedTemplate>>();

  async loadGlbModel(url: string, targetHeight?: number, maxSpan?: number): Promise<THREE.Group> {
    const template = await this.getTemplate(url, targetHeight, maxSpan);
    return template.root.clone(true);
  }

  async loadAnimatedGlbModel(url: string, targetHeight?: number, maxSpan?: number): Promise<AnimatedGlbResult> {
    const template = await this.getTemplate(url, targetHeight, maxSpan);
    const cloned = SkeletonUtils.clone(template.root) as THREE.Group;
    return {
      scene: cloned,
      animations: template.animations,
      size: template.size.clone()
    };
  }

  private getTemplate(url: string, targetHeight?: number, maxSpan?: number): Promise<CachedTemplate> {
    const key = `${url}|${targetHeight ?? 'raw'}|${maxSpan ?? 'none'}`;
    let pending = this.cache.get(key);
    if (!pending) {
      pending = this.fetchAndNormalize(url, targetHeight, maxSpan).catch((err) => {
        this.cache.delete(key);
        throw err;
      });
      this.cache.set(key, pending);
    }
    return pending;
  }

  private async fetchAndNormalize(url: string, targetHeight?: number, maxSpan?: number): Promise<CachedTemplate> {
    const gltf = await this.loader.loadAsync(url);
    const root = gltf.scene;
    root.updateMatrixWorld(true);

    const preBox = new THREE.Box3().setFromObject(root);
    const preSize = new THREE.Vector3();
    preBox.getSize(preSize);
    if (preSize.z > preSize.y * 1.15) {
      let fixedRot = false;
      root.traverse((obj) => {
        if (Math.abs(obj.rotation.x - Math.PI / 2) < 0.08 && Math.abs(obj.rotation.y) < 0.08 && Math.abs(obj.rotation.z) < 0.08) {
          obj.rotation.x = 0;
          fixedRot = true;
        }
      });
      if (fixedRot) root.updateMatrixWorld(true);
    }

    let size = new THREE.Vector3();
    const box = new THREE.Box3().setFromObject(root);
    box.getSize(size);

    if ((targetHeight && targetHeight > 0) || (maxSpan && maxSpan > 0)) {
      let scale = targetHeight && targetHeight > 0 ? targetHeight / Math.max(0.01, size.y) : Infinity;
      if (maxSpan && maxSpan > 0) {
        const horiz = Math.max(0.01, size.x, size.z);
        scale = Math.min(scale, maxSpan / horiz);
      }
      if (!Number.isFinite(scale)) scale = 1;
      root.scale.multiplyScalar(scale);
      root.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(root);
      scaledBox.getSize(size);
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
        if (std.transparent || std.alphaTest > 0) {
          std.alphaTest = Math.max(std.alphaTest || 0, 0.5);
          std.transparent = false;
          std.side = THREE.DoubleSide;
        }
        if (typeof std.roughness === 'number' && std.roughness < 0.35) std.roughness = 0.72;
        if (typeof std.metalness === 'number' && std.metalness > 0.25) std.metalness = 0.05;
        std.needsUpdate = true;
      }
      const firstMat = mats[0] as THREE.MeshStandardMaterial | undefined;
      if (firstMat && firstMat.alphaTest > 0 && firstMat.map) {
        obj.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: firstMat.map,
          alphaTest: firstMat.alphaTest
        });
      }
    });

    return { root, animations: gltf.animations ?? [], size };
  }

  async disposeAll(): Promise<void> {
    const entries = Array.from(this.cache.values());
    this.cache.clear();
    const settled = await Promise.allSettled(entries);
    for (const res of settled) {
      if (res.status !== 'fulfilled') continue;
      res.value.root.traverse((obj) => {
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
