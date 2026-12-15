import { Injectable, inject } from '@angular/core';
import * as THREE from 'three';
import { ActiveFishingSpotId, FISHING_SPOTS, FishSpeciesConfig, FishingSpotConfig } from './fishing.config';
import { FishingPhase } from './fishing.service';
import { GlbLoaderService } from '../services/glb-loader.service';
import { WorldSfxService } from '../services/world-sfx.service';

export interface FishingCamPreset {
  camPos: [number, number, number];
  camTarget: [number, number, number];
  fov: number;
}

/**
 * Over-the-shoulder low-angle 3D cameras per active fishing spot:
 * Player stands in the left third, water surface fills >= 60% of the viewport,
 * bobber & swimming 3D fish are framed mid-right.
 */
export const FISHING_CAMERA_PRESETS: Record<ActiveFishingSpotId, FishingCamPreset> = {
  lake:      { camPos: [4.0, 2.85, 10.2],  camTarget: [10.4, 0.35, 6.4],  fov: 46 },
  river:     { camPos: [6.7, 2.85, 21.4],  camTarget: [13.0, 0.30, 23.0], fov: 46 },
  harbor:    { camPos: [-0.9, 2.85, 47.2], camTarget: [-2.5, -0.15, 54.4], fov: 48 },
  waterfall: { camPos: [18.8, 3.05, -4.4], camTarget: [12.8, 0.40, 0.8],  fov: 46 },
  deepsea:   { camPos: [-1.5, 3.05, 48.0], camTarget: [-1.8, -0.25, 56.5], fov: 48 }
};

/**
 * Permanent tree-exclusion zones (circle around standPos, waterPos, and sightline midpoint)
 * used during island tree placement so NO tree ever blocks any of the 5 fishing cameras.
 */
export function isPointInFishingExclusionZone(x: number, z: number): boolean {
  for (const spot of FISHING_SPOTS) {
    if (spot.comingSoon) continue;
    const preset = FISHING_CAMERA_PRESETS[spot.id as ActiveFishingSpotId];
    if (!preset) continue;

    // 1. Clear around player standPos
    if (Math.hypot(x - spot.standPos[0], z - spot.standPos[2]) < 3.6) return true;
    // 2. Clear around bobber waterPos
    if (Math.hypot(x - spot.waterPos[0], z - spot.waterPos[2]) < 3.6) return true;
    // 3. Clear along camera -> target sightline corridor (capsule radius 4.0)
    const ax = preset.camPos[0];
    const az = preset.camPos[2];
    const bx = preset.camTarget[0];
    const bz = preset.camTarget[2];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
    const px = ax + dx * t;
    const pz = az + dz * t;
    if (Math.hypot(x - px, z - pz) < 4.2) return true;
    // 4. Clear directly behind/around camera tripod
    if (Math.hypot(x - ax, z - az) < 4.4) return true;
  }
  return false;
}

interface RippleItem {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

@Injectable({ providedIn: 'root' })
export class FishingSceneService {
  private readonly glbLoader = inject(GlbLoaderService);
  private readonly sfx = inject(WorldSfxService);

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private playerGroup: THREE.Object3D | null = null;
  private handSlot: THREE.Object3D | null = null;

  private rootGroup: THREE.Group | null = null;
  private rodGroup: THREE.Group | null = null;
  private rodTipAnchor: THREE.Object3D | null = null;
  private lineObj: THREE.Line | null = null;
  private lineMat: THREE.LineBasicMaterial | null = null;
  private bobberGroup: THREE.Group | null = null;
  private biteBangSprite: THREE.Sprite | null = null;

  private fishGroup: THREE.Group | null = null;
  private fishModelLoadedFor: string | null = null;
  private fishModelLoading = false;
  private ripples: RippleItem[] = [];

  private active = false;
  private currentSpot: FishingSpotConfig | null = null;
  private lastPhase: FishingPhase = 'closed';
  private phaseTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private leapProgress = 0;
  private leapActive = false;
  private rippleAccum = 0;

  // Occlusion safety restore list
  private hiddenOccluding: Array<{ obj: THREE.Object3D; prevVisible: boolean }> = [];
  private raycaster = new THREE.Raycaster();
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();

  // Web Audio context for crisp procedural fishing SFX
  private audioCtx: AudioContext | null = null;

  attach(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    playerGroup: THREE.Object3D,
    handSlot?: THREE.Object3D | null
  ): void {
    this.dispose();
    this.scene = scene;
    this.camera = camera;
    this.playerGroup = playerGroup;
    this.handSlot = handSlot ?? null;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'fishingSceneRoot';
    this.rootGroup.visible = false;
    scene.add(this.rootGroup);

    this.buildRod();
    this.buildLineAndBobber();
    this.buildBiteBangSprite();
    this.attachRodToPlayer();
  }

  rebindPlayer(playerGroup: THREE.Object3D, handSlot?: THREE.Object3D | null): void {
    this.playerGroup = playerGroup;
    this.handSlot = handSlot ?? null;
    this.attachRodToPlayer();
  }

  private buildRod(): void {
    const g = new THREE.Group();
    g.name = 'fishingRodGroup';

    // Handle grip
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.044, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.8 })
    );
    grip.position.y = 0.14;
    g.add(grip);

    // Golden reel drum
    const reel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.055, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.35 })
    );
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0.045, 0.26, 0.03);
    g.add(reel);

    // Tapered rod shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.034, 1.85, 8),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 })
    );
    shaft.position.y = 1.15;
    g.add(shaft);

    // Rod tip anchor (for fishing line origin)
    const tip = new THREE.Object3D();
    tip.name = 'fishingRodTip';
    tip.position.set(0, 2.08, 0);
    g.add(tip);

    g.rotation.set(0.68, 0, -0.1);
    g.visible = this.active;

    this.rodGroup = g;
    this.rodTipAnchor = tip;
  }

  private attachRodToPlayer(): void {
    if (!this.rodGroup) return;
    if (this.rodGroup.parent) this.rodGroup.parent.remove(this.rodGroup);
    if (this.handSlot) {
      // handslot.r is in bone local space; scale cleanly to match normalized 1.0u player
      const worldScale = new THREE.Vector3();
      this.handSlot.getWorldScale(worldScale);
      const invS = worldScale.y > 0.01 ? 1 / worldScale.y : 1;
      this.rodGroup.scale.setScalar(invS * 0.95);
      this.rodGroup.position.set(0, 0, 0);
      this.rodGroup.rotation.set(Math.PI * 0.36, 0, 0);
      this.handSlot.add(this.rodGroup);
    } else if (this.playerGroup) {
      this.rodGroup.scale.setScalar(1);
      this.rodGroup.position.set(0.24, 0.58, 0.16);
      this.rodGroup.rotation.set(0.85, 0, -0.1);
      this.playerGroup.add(this.rodGroup);
    }
  }

  private buildLineAndBobber(): void {
    if (!this.rootGroup) return;

    // 18-point curved fishing line
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 18; i++) pts.push(new THREE.Vector3());
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    this.lineObj = new THREE.Line(lineGeo, this.lineMat);
    this.lineObj.name = 'fishingLine3D';
    this.lineObj.frustumCulled = false;
    this.rootGroup.add(this.lineObj);

    // Red-and-white floating bobber (clearly visible on 3D water surface)
    const bg = new THREE.Group();
    bg.name = 'fishingBobber3D';
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.3, roughness: 0.3 })
    );
    const botHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.026, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.6 })
    );
    antenna.position.y = 0.2;
    bg.add(topHalf, botHalf, antenna);
    this.bobberGroup = bg;
    this.rootGroup.add(bg);
  }

  private buildBiteBangSprite(): void {
    if (!this.rootGroup) return;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#FEF3C7';
      ctx.stroke();
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 78px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 64, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const spr = new THREE.Sprite(mat);
    spr.name = 'fishingBiteBangSprite';
    spr.scale.set(0.68, 0.68, 1);
    spr.visible = false;
    this.biteBangSprite = spr;
    this.rootGroup.add(spr);
  }

  getPresetForSpot(spotId: string): FishingCamPreset {
    return (
      FISHING_CAMERA_PRESETS[spotId as ActiveFishingSpotId] ??
      FISHING_CAMERA_PRESETS.lake
    );
  }

  enterSpot(spot: FishingSpotConfig): void {
    this.active = true;
    this.currentSpot = spot;
    if (this.rootGroup) this.rootGroup.visible = true;
    if (this.rodGroup) this.rodGroup.visible = true;
    if (this.bobberGroup) {
      this.bobberGroup.position.set(spot.waterPos[0], spot.waterPos[1] + 0.04, spot.waterPos[2]);
      this.bobberGroup.visible = false;
    }
    if (this.lineObj) this.lineObj.visible = false;
    if (this.biteBangSprite) this.biteBangSprite.visible = false;
    this.clearFishModel();
    this.checkAndHideOccluding();
  }

  exitSpot(): void {
    this.active = false;
    this.currentSpot = null;
    this.lastPhase = 'closed';
    this.leapActive = false;
    if (this.rootGroup) this.rootGroup.visible = false;
    if (this.rodGroup) this.rodGroup.visible = false;
    if (this.biteBangSprite) this.biteBangSprite.visible = false;
    this.clearFishModel();
    this.restoreOccluding();
  }

  /**
   * Raycast from fishing camera to waterPos & standPos.
   * Any unexpected non-terrain/non-water/non-player mesh blocking the sightline is hidden
   * and guaranteed to be restored on exitSpot() / dispose().
   */
  checkAndHideOccluding(): { blockers: string[] } {
    this.restoreOccluding();
    const blockers: string[] = [];
    if (!this.scene || !this.currentSpot) return { blockers };

    const preset = this.getPresetForSpot(this.currentSpot.id);
    const camV = new THREE.Vector3(...preset.camPos);
    const targets = [
      new THREE.Vector3(...this.currentSpot.waterPos),
      new THREE.Vector3(this.currentSpot.standPos[0], this.currentSpot.standPos[1] + 0.6, this.currentSpot.standPos[2])
    ];

    try {
      for (const tgt of targets) {
        const dir = tgt.clone().sub(camV);
        const dist = dir.length();
        if (dist < 0.2) continue;
        this.raycaster.set(camV, dir.normalize());
        this.raycaster.far = dist - 0.35;
        const hits = this.raycaster.intersectObjects(this.scene.children, true);
        for (const h of hits) {
          const obj = h.object;
          if (!obj.visible) continue;
          const n = (obj.name || obj.parent?.name || '').toLowerCase();
          if (
            n.includes('water') ||
            n.includes('sea') ||
            n.includes('ocean') ||
            n.includes('lake') ||
            n.includes('river') ||
            n.includes('terrain') ||
            n.includes('island') ||
            n.includes('player') ||
            n.includes('fishing') ||
            n.includes('sky') ||
            n.includes('ripple') ||
            obj instanceof THREE.Sprite
          ) {
            continue;
          }
          // Only hide tall scenery/foliage/fog obstructing camera view
          if (n.includes('tree') || n.includes('pine') || n.includes('bush') || n.includes('fog') || n.includes('cloud')) {
            blockers.push(obj.name || obj.parent?.name || 'Unnamed');
            this.hiddenOccluding.push({ obj, prevVisible: obj.visible });
            obj.visible = false;
          }
        }
      }
    } catch {
      // Never leave scene broken
    }
    return { blockers };
  }

  restoreOccluding(): void {
    for (const entry of this.hiddenOccluding) {
      entry.obj.visible = entry.prevVisible;
    }
    this.hiddenOccluding = [];
  }

  private spawnRipple(x: number, y: number, z: number, maxScale = 1.4, color = 0xe0f2fe): void {
    if (!this.rootGroup) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.22, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    mesh.name = 'fishingRippleRing';
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y + 0.04, z);
    this.rootGroup.add(mesh);
    this.ripples.push({ mesh, age: 0, maxAge: 0.85, maxScale });
  }

  private ensureFishModel(species: FishSpeciesConfig): void {
    if (this.fishModelLoadedFor === species.id && this.fishGroup) {
      this.fishGroup.visible = true;
      return;
    }
    if (this.fishModelLoading) return;
    this.clearFishModel();
    this.fishModelLoading = true;
    const url = `/assets/world/models/animals/${species.modelFile}`;
    const targetSize = Math.max(0.45, Math.min(1.35, 0.52 * species.modelScale));
    this.glbLoader
      .loadGlbModel(url, targetSize)
      .then((model) => {
        this.fishModelLoading = false;
        if (!this.rootGroup || !this.active) return;
        const tint = new THREE.Color(species.tintHex);
        const isLeg = species.rarity === 'legendary';
        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const m = child as THREE.Mesh;
            const mat = (m.material as THREE.MeshStandardMaterial)?.clone?.();
            if (mat) {
              mat.color.lerp(tint, 0.45);
              if (isLeg) {
                mat.emissive = new THREE.Color(0xfbbf24);
                mat.emissiveIntensity = 0.55;
              }
              m.material = mat;
            }
          }
        });
        const wrap = new THREE.Group();
        wrap.name = `fishingFish3D_${species.id}`;
        wrap.add(model);
        this.rootGroup.add(wrap);
        this.fishGroup = wrap;
        this.fishModelLoadedFor = species.id;
      })
      .catch(() => {
        this.fishModelLoading = false;
      });
  }

  private clearFishModel(): void {
    if (this.fishGroup && this.fishGroup.parent) {
      this.fishGroup.parent.remove(this.fishGroup);
    }
    this.fishGroup = null;
    this.fishModelLoadedFor = null;
  }

  /**
   * Called every animation frame from WorldIslandComponent's render loop.
   */
  update(params: {
    dt: number;
    elapsed: number;
    phase: FishingPhase;
    spot: FishingSpotConfig;
    shadowProgress: number;
    bobberDriftPx: number;
    waveFakeShake: boolean;
    struggleTension: number;
    struggleProgress: number;
    struggleThrashing: boolean;
    pendingSpecies: FishSpeciesConfig | null;
    caughtSpecies: FishSpeciesConfig | null;
  }): { cameraShakeOffset: THREE.Vector3 } {
    const shakeOut = new THREE.Vector3();
    if (!this.active || !this.rootGroup) return { cameraShakeOffset: shakeOut };

    const { dt, elapsed, phase, spot } = params;
    this.phaseTimer += dt;

    // Phase transition beats (audio + ripples + camera punch)
    if (phase !== this.lastPhase) {
      const prev = this.lastPhase;
      this.lastPhase = phase;
      this.phaseTimer = 0;

      if (phase === 'casting') {
        this.playSfx('plop');
      } else if (phase === 'waiting') {
        this.spawnRipple(spot.waterPos[0], spot.waterPos[1], spot.waterPos[2], 1.5);
        this.playSfx('plop');
      } else if (phase === 'bite') {
        this.spawnRipple(spot.waterPos[0], spot.waterPos[1], spot.waterPos[2], 2.2, 0xfef08a);
        this.playSfx('splash');
        this.shakeTime = 0.28;
        this.shakeIntensity = params.pendingSpecies?.rarity === 'legendary' ? 0.14 : 0.08;
      } else if (phase === 'struggling') {
        this.spawnRipple(spot.waterPos[0], spot.waterPos[1], spot.waterPos[2], 1.9, 0x93c5fd);
      } else if (phase === 'caught' && prev !== 'caught') {
        this.leapActive = true;
        this.leapProgress = 0;
        this.spawnRipple(spot.waterPos[0], spot.waterPos[1], spot.waterPos[2], 2.4, 0xfde68a);
        this.playSfx('catch');
      }
    }

    // Update camera shake
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / 0.28;
      shakeOut.set(
        (Math.random() - 0.5) * this.shakeIntensity * decay,
        (Math.random() - 0.5) * this.shakeIntensity * decay,
        0
      );
    }

    // Update ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.rootGroup.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 0.4 + p * r.maxScale;
        r.mesh.scale.set(s, s, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
      }
    }

    // Bobber position & motion
    const driftWorld = (params.bobberDriftPx || 0) * 0.015;
    let bx = spot.waterPos[0] + driftWorld;
    let by = spot.waterPos[1] + 0.04 + Math.sin(elapsed * 3.6) * 0.03;
    let bz = spot.waterPos[2];

    const showLineAndBobber =
      phase === 'casting' || phase === 'waiting' || phase === 'bite' || phase === 'struggling';

    if (this.bobberGroup) {
      this.bobberGroup.visible = showLineAndBobber;
      if (phase === 'casting') {
        const t = Math.min(1, this.phaseTimer / 0.55);
        const startX = spot.standPos[0];
        const startY = spot.standPos[1] + 1.1;
        const startZ = spot.standPos[2];
        bx = THREE.MathUtils.lerp(startX, spot.waterPos[0], t);
        bz = THREE.MathUtils.lerp(startZ, spot.waterPos[2], t);
        by = THREE.MathUtils.lerp(startY, spot.waterPos[1] + 0.04, t) + Math.sin(t * Math.PI) * 1.4;
      } else if (phase === 'waiting' && params.waveFakeShake) {
        by -= 0.07;
        bx += Math.sin(elapsed * 28) * 0.05;
      } else if (phase === 'bite') {
        by = spot.waterPos[1] - 0.14 + Math.sin(elapsed * 34) * 0.03;
      } else if (phase === 'struggling') {
        // Bobber pulls closer to player as struggleProgress increases!
        const pullT = Math.min(0.72, (params.struggleProgress / 100) * 0.72);
        bx = THREE.MathUtils.lerp(spot.waterPos[0], spot.standPos[0], pullT);
        bz = THREE.MathUtils.lerp(spot.waterPos[2], spot.standPos[2], pullT);
        const thrashAmp = params.struggleThrashing ? 0.24 : 0.08;
        bx += Math.sin(elapsed * 22) * thrashAmp;
        bz += Math.cos(elapsed * 19) * thrashAmp;
        by = spot.waterPos[1] - (params.struggleThrashing ? 0.12 : 0.04);

        this.rippleAccum += dt;
        if (this.rippleAccum > (params.struggleThrashing ? 0.22 : 0.52)) {
          this.rippleAccum = 0;
          this.spawnRipple(bx, spot.waterPos[1], bz, params.struggleThrashing ? 1.7 : 1.0, 0xbae6fd);
        }
      }
      this.bobberGroup.position.set(bx, by, bz);
    }

    // Dynamic rod bend & curved fishing line
    if (this.rodGroup) {
      const tensionNorm = phase === 'struggling' ? params.struggleTension / 100 : phase === 'bite' ? 0.55 : 0;
      const baseRotX = this.handSlot ? Math.PI * 0.36 : 0.85;
      this.rodGroup.rotation.x = baseRotX + tensionNorm * 0.42 + (params.struggleThrashing ? Math.sin(elapsed * 30) * 0.06 : 0);
    }

    if (this.lineObj && this.lineMat && this.rodTipAnchor) {
      this.lineObj.visible = showLineAndBobber;
      if (showLineAndBobber) {
        this.rodTipAnchor.getWorldPosition(this.tmpV1);
        this.tmpV2.set(bx, by + 0.12, bz);
        // Midpoint sags when waiting, snaps taut during struggle
        this.tmpV3.copy(this.tmpV1).lerp(this.tmpV2, 0.5);
        const sag = phase === 'struggling' ? Math.max(0.02, 0.28 * (1 - params.struggleTension / 100)) : 0.48;
        this.tmpV3.y -= sag;

        const posAttr = this.lineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < 18; i++) {
          const t = i / 17;
          const omt = 1 - t;
          const lx = omt * omt * this.tmpV1.x + 2 * omt * t * this.tmpV3.x + t * t * this.tmpV2.x;
          const ly = omt * omt * this.tmpV1.y + 2 * omt * t * this.tmpV3.y + t * t * this.tmpV2.y;
          const lz = omt * omt * this.tmpV1.z + 2 * omt * t * this.tmpV3.z + t * t * this.tmpV2.z;
          posAttr.setXYZ(i, lx, ly, lz);
        }
        posAttr.needsUpdate = true;

        // Line color shifts White -> Yellow -> Red with tension!
        if (phase === 'struggling') {
          if (params.struggleTension >= 72) this.lineMat.color.setHex(0xef4444);
          else if (params.struggleTension >= 45) this.lineMat.color.setHex(0xfacc15);
          else this.lineMat.color.setHex(0xf8fafc);
        } else {
          this.lineMat.color.setHex(0xf8fafc);
        }
      }
    }

    // Floating '!' above player head during bite
    if (this.biteBangSprite && this.playerGroup) {
      this.biteBangSprite.visible = phase === 'bite';
      if (phase === 'bite') {
        const pop = 1 + Math.sin(elapsed * 22) * 0.12;
        this.biteBangSprite.scale.set(0.68 * pop, 0.68 * pop, 1);
        this.biteBangSprite.position.set(
          this.playerGroup.position.x,
          this.playerGroup.position.y + 1.55,
          this.playerGroup.position.z
        );
      }
    }

    // 3D Underwater Fish (swimming toward bobber -> thrashing -> leaping out!)
    const activeSpecies = params.pendingSpecies ?? (this.leapActive ? params.caughtSpecies : null);
    if (activeSpecies && (phase === 'waiting' || phase === 'bite' || phase === 'struggling' || this.leapActive)) {
      this.ensureFishModel(activeSpecies);
      if (this.fishGroup) {
        this.fishGroup.visible = true;
        if (this.leapActive && phase === 'caught') {
          this.leapProgress = Math.min(1, this.leapProgress + dt * 1.45);
          const lt = this.leapProgress;
          const fx = THREE.MathUtils.lerp(spot.waterPos[0], spot.standPos[0], lt * 0.65);
          const fz = THREE.MathUtils.lerp(spot.waterPos[2], spot.standPos[2], lt * 0.65);
          const fy = spot.waterPos[1] + Math.sin(lt * Math.PI) * 2.1;
          this.fishGroup.position.set(fx, fy, fz);
          this.fishGroup.rotation.set(Math.sin(lt * Math.PI) * -0.6, elapsed * 5, 0);
          if (this.leapProgress >= 1) this.leapActive = false;
        } else if (phase === 'waiting') {
          const p = Math.min(1, params.shadowProgress / 100);
          const approachDist = (1 - p) * 2.6 + 0.25;
          const angle = Math.atan2(spot.waterPos[0] - spot.standPos[0], spot.waterPos[2] - spot.standPos[2]);
          const fx = bx + Math.sin(angle + 0.5) * approachDist;
          const fz = bz + Math.cos(angle + 0.5) * approachDist;
          this.fishGroup.position.set(fx, spot.waterPos[1] - 0.16, fz);
          this.fishGroup.lookAt(bx, spot.waterPos[1] - 0.16, bz);
          this.fishGroup.rotation.y += Math.sin(elapsed * 9) * 0.12;
        } else {
          // Bite or Struggling: fish thrashes right at the bobber!
          this.fishGroup.position.set(bx, spot.waterPos[1] - 0.08, bz);
          this.fishGroup.rotation.y = elapsed * (params.struggleThrashing ? 11 : 4.5);
          this.fishGroup.rotation.z = Math.sin(elapsed * 20) * 0.25;
        }
      }
    } else if (this.fishGroup) {
      this.fishGroup.visible = false;
    }

    return { cameraShakeOffset: shakeOut };
  }

  private playSfx(kind: 'plop' | 'splash' | 'catch'): void {
    if (this.sfx.muted()) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === 'plop') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (kind === 'splash') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(180, now + 0.22);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (kind === 'catch') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.09);
        osc.frequency.setValueAtTime(783.99, now + 0.18);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } catch {
      // AudioContext blocked before gesture
    }
  }

  dispose(): void {
    this.restoreOccluding();
    this.clearFishModel();
    for (const r of this.ripples) {
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
    this.ripples = [];
    if (this.rodGroup && this.rodGroup.parent) {
      this.rodGroup.parent.remove(this.rodGroup);
    }
    if (this.rootGroup && this.rootGroup.parent) {
      this.rootGroup.parent.remove(this.rootGroup);
    }
    this.rootGroup = null;
    this.rodGroup = null;
    this.rodTipAnchor = null;
    this.lineObj = null;
    this.lineMat = null;
    this.bobberGroup = null;
    this.biteBangSprite = null;
    this.scene = null;
    this.camera = null;
    this.playerGroup = null;
    this.handSlot = null;
  }
}
