import { Injectable, computed, inject, signal } from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ActiveFishingSpotId, FISHING_SPOTS, FishSpeciesConfig, FishingSpotConfig } from './fishing.config';
import { FishingPhase } from './fishing.service';
import { GlbLoaderService } from '../services/glb-loader.service';
import { WorldSfxService } from '../services/world-sfx.service';
import { WorldCollisionService } from '../services/world-collision.service';

export type FishingSceneState =
  | 'WORLD'
  | 'ENTERING'
  | 'FISHING'
  | 'EXITING'
  | 'TRAVELING'
  | 'ARRIVING';

export interface FishingCamPreset {
  camPos: [number, number, number];
  camTarget: [number, number, number];
  fov: number;
}

/**
 * Over-the-shoulder low-angle 3D cameras per active fishing spot.
 */
export const FISHING_CAMERA_PRESETS: Record<ActiveFishingSpotId, FishingCamPreset> = {
  lake:      { camPos: [4.0, 2.85, 10.2],  camTarget: [10.4, 0.35, 6.4],  fov: 46 },
  river:     { camPos: [6.7, 2.85, 21.4],  camTarget: [13.0, 0.30, 23.0], fov: 46 },
  harbor:    { camPos: [-0.9, 2.85, 47.2], camTarget: [-2.5, -0.15, 54.4], fov: 48 },
  waterfall: { camPos: [18.8, 3.05, -4.4], camTarget: [12.8, 0.40, 0.8],  fov: 46 },
  deepsea:   { camPos: [-1.5, 3.05, 48.0], camTarget: [-1.8, -0.25, 56.5], fov: 48 }
};

function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
  return { dist: Math.hypot(x - (ax + dx * t), z - (az + dz * t)), t };
}

/**
 * Permanent tree-exclusion zones around standPos, waterPos, and camera->target corridor.
 */
export function isPointInFishingExclusionZone(x: number, z: number): boolean {
  for (const spot of FISHING_SPOTS) {
    if (spot.comingSoon) continue;
    const preset = FISHING_CAMERA_PRESETS[spot.id as ActiveFishingSpotId];
    if (!preset) continue;
    if (Math.hypot(x - spot.standPos[0], z - spot.standPos[2]) < 3.6) return true;
    if (Math.hypot(x - spot.waterPos[0], z - spot.waterPos[2]) < 3.6) return true;
    const seg = distToSegment(x, z, preset.camPos[0], preset.camPos[2], preset.camTarget[0], preset.camTarget[2]);
    if (seg.dist < 4.2) return true;
    if (Math.hypot(x - preset.camPos[0], z - preset.camPos[2]) < 4.4) return true;
  }
  return false;
}

/**
 * Item 5b: Trim/shorten tall grass inside fishing camera foreground cones at generation time.
 * Returns 0 (omit), 0.45 (short edge framing), or 1.0 (untouched).
 */
export function getFishingGrassScale(x: number, z: number): number {
  let mult = 1.0;
  for (const spot of FISHING_SPOTS) {
    if (spot.comingSoon) continue;
    const preset = FISHING_CAMERA_PRESETS[spot.id as ActiveFishingSpotId];
    if (!preset) continue;
    const seg = distToSegment(x, z, preset.camPos[0], preset.camPos[2], preset.camTarget[0], preset.camTarget[2]);
    // Direct foreground cone right in front of lens -> remove completely
    if (seg.t >= 0 && seg.t <= 0.68 && seg.dist < 2.6) return 0;
    // Outer soft border -> shorten grass to 45% so edges stay framed and natural
    if (seg.t >= 0 && seg.t <= 0.8 && seg.dist < 4.0) mult = Math.min(mult, 0.45);
  }
  return mult;
}

/**
 * Item 5c: Exclude shoreline rocks sitting inside any fishing camera's foreground sightline (e.g. Lake top-left).
 */
export function isPointInFishingRockExclusion(x: number, z: number): boolean {
  for (const spot of FISHING_SPOTS) {
    if (spot.comingSoon) continue;
    const preset = FISHING_CAMERA_PRESETS[spot.id as ActiveFishingSpotId];
    if (!preset) continue;
    const seg = distToSegment(x, z, preset.camPos[0], preset.camPos[2], preset.camTarget[0], preset.camTarget[2]);
    if (seg.dist < 3.2) return true;
    if (Math.hypot(x - preset.camPos[0], z - preset.camPos[2]) < 3.5) return true;
  }
  return false;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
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
  private readonly collision = inject(WorldCollisionService);

  // =========================================================================
  // SINGLE SOURCE OF TRUTH STATE MACHINE
  // WORLD -> ENTERING -> FISHING -> EXITING -> TRAVELING -> ARRIVING -> FISHING
  // =========================================================================
  readonly sceneState = signal<FishingSceneState>('WORLD');
  readonly isTransitioning = computed<boolean>(() => {
    const s = this.sceneState();
    return s === 'ENTERING' || s === 'EXITING' || s === 'TRAVELING' || s === 'ARRIVING';
  });
  readonly travelProgress = signal<number>(0);
  readonly travelSpotName = signal<string>('');
  readonly fadeOverlayAlpha = signal<number>(0);
  readonly confirmSwitchSpot = signal<FishingSpotConfig | null>(null);
  readonly stateTimings = signal<Array<{ state: FishingSceneState; ms: number }>>([]);

  private stateEnteredMs = 0;

  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private playerGroup: THREE.Object3D | null = null;
  private handSlot: THREE.Object3D | null = null;
  private getTerrainHeight: (x: number, z: number) => number = () => 0.35;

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

  // Saved world camera before entering fishing mode
  private savedWorldCam: { pos: THREE.Vector3; target: THREE.Vector3; fov: number } | null = null;

  // Transition & travel state (time-based so background tabs finish cleanly!)
  private currentSpot: FishingSpotConfig | null = null;
  private targetSpot: FishingSpotConfig | null = null;
  private onArrivedCb: (() => void) | null = null;

  private transStartMs = 0;
  private transDurationMs = 700;
  private camFromPos = new THREE.Vector3();
  private camFromTarget = new THREE.Vector3();
  private camFromFov = 45;
  private camToPos = new THREE.Vector3();
  private camToTarget = new THREE.Vector3();
  private camToFov = 46;
  private currentLookTarget = new THREE.Vector3();

  // Polyline travel path (time-based, capped <= 11.5s)
  private travelPoly: Array<{ x: number; z: number; cumDist: number }> = [];
  private travelTotalDist = 0;
  private travelStartMs = 0;
  private travelDurationMs = 5000;
  private travelHeading = 0;

  // Skip fade sub-state (0.25s in -> snap -> 0.25s out + ARRIVING)
  private skipPhase: 'none' | 'fade-in' | 'fade-out' = 'none';
  private skipStartMs = 0;

  private lastPhase: FishingPhase = 'closed';
  private phaseTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private leapProgress = 0;
  private leapActive = false;
  private rippleAccum = 0;

  // Occlusion restore registry (guaranteed restored in restoreWorldState!)
  private hiddenOccluding: Array<{ obj: THREE.Object3D; prevVisible: boolean }> = [];
  private raycaster = new THREE.Raycaster();
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();
  private audioCtx: AudioContext | null = null;

  attach(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls | null,
    playerGroup: THREE.Object3D,
    getTerrainHeight: (x: number, z: number) => number,
    handSlot?: THREE.Object3D | null
  ): void {
    this.dispose();
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.playerGroup = playerGroup;
    this.getTerrainHeight = getTerrainHeight;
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

  private transitionTo(next: FishingSceneState): void {
    const prev = this.sceneState();
    const now = performance.now();
    if (prev !== 'WORLD' && this.stateEnteredMs > 0) {
      const dur = Math.round(now - this.stateEnteredMs);
      this.stateTimings.set([...this.stateTimings().slice(-15), { state: prev, ms: dur }]);
    }
    this.stateEnteredMs = now;
    this.sceneState.set(next);
  }

  getPresetForSpot(spotId: string): FishingCamPreset {
    return FISHING_CAMERA_PRESETS[spotId as ActiveFishingSpotId] ?? FISHING_CAMERA_PRESETS.lake;
  }

  private saveWorldCameraIfNeeded(): void {
    if (!this.savedWorldCam && this.camera && this.controls) {
      this.savedWorldCam = {
        pos: this.camera.position.clone(),
        target: this.controls.target.clone(),
        fov: this.camera.fov
      };
    }
  }

  /**
   * Guaranteed cleanup of ALL hidden/faded scene objects and fishing props.
   * Called in try/finally on EXITING, cancel, exitToWorld, and dispose.
   */
  restoreWorldState(): void {
    try {
      for (const entry of this.hiddenOccluding) {
        entry.obj.visible = entry.prevVisible;
      }
      this.hiddenOccluding = [];
      if (this.rootGroup) this.rootGroup.visible = false;
      if (this.rodGroup) this.rodGroup.visible = false;
      if (this.bobberGroup) this.bobberGroup.visible = false;
      if (this.lineObj) this.lineObj.visible = false;
      if (this.biteBangSprite) this.biteBangSprite.visible = false;
      this.clearFishModel();
    } finally {
      this.hiddenOccluding = [];
    }
  }

  /**
   * Main entry point for traveling to a fishing spot (from WORLD or switching from FISHING!).
   */
  requestTravelToSpot(spot: FishingSpotConfig, onArrived: () => void): void {
    if (this.isTransitioning()) return;
    this.saveWorldCameraIfNeeded();
    this.targetSpot = spot;
    this.onArrivedCb = onArrived;
    this.travelSpotName.set(spot.nameTh);
    this.travelProgress.set(0);
    this.skipPhase = 'none';
    this.fadeOverlayAlpha.set(0);

    const cur = this.sceneState();
    if (cur === 'FISHING') {
      // 2c) EXITING (0.70s): hide fishing HUD & rod, restoreWorldState(), ease from old fishing cam -> follow cam!
      this.restoreWorldState();
      this.setupExitingCameraTransition();
      this.transitionTo('EXITING');
      return;
    }

    // Starting from WORLD: check if already right next to standPos
    const px = this.playerGroup?.position.x ?? 0;
    const pz = this.playerGroup?.position.z ?? 0;
    if (Math.hypot(px - spot.standPos[0], pz - spot.standPos[2]) <= 3.8) {
      this.snapPlayerToSpot(spot);
      this.beginArriving(spot);
    } else {
      this.beginTraveling(spot);
    }
  }

  enterSpotInstant(spot: FishingSpotConfig): void {
    this.saveWorldCameraIfNeeded();
    this.currentSpot = spot;
    this.targetSpot = spot;
    this.snapPlayerToSpot(spot);
    const preset = this.getPresetForSpot(spot.id);
    if (this.camera) {
      this.camera.fov = preset.fov;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(...preset.camPos);
      this.currentLookTarget.set(...preset.camTarget);
      this.camera.lookAt(this.currentLookTarget);
    }
    this.activateFishingVisuals(spot);
    this.transitionTo('FISHING');
  }

  triggerSkipTravel(): void {
    if (this.sceneState() !== 'TRAVELING' || this.skipPhase !== 'none' || !this.targetSpot) return;
    this.skipPhase = 'fade-in';
    this.skipStartMs = performance.now();
  }

  exitToWorld(): void {
    try {
      this.restoreWorldState();
      this.skipPhase = 'none';
      this.fadeOverlayAlpha.set(0);
      this.confirmSwitchSpot.set(null);
      this.currentSpot = null;
      this.targetSpot = null;
      this.onArrivedCb = null;
      this.lastPhase = 'closed';
      this.leapActive = false;

      if (this.savedWorldCam && this.camera && this.controls) {
        this.camera.fov = this.savedWorldCam.fov;
        this.camera.updateProjectionMatrix();
        this.camera.position.copy(this.savedWorldCam.pos);
        this.controls.target.copy(this.savedWorldCam.target);
        this.controls.update();
        this.savedWorldCam = null;
      }
    } finally {
      this.transitionTo('WORLD');
    }
  }

  private setupExitingCameraTransition(): void {
    if (!this.camera || !this.playerGroup) return;
    this.camFromPos.copy(this.camera.position);
    this.camFromTarget.copy(this.currentLookTarget);
    this.camFromFov = this.camera.fov;

    const px = this.playerGroup.position.x;
    const py = this.playerGroup.position.y;
    const pz = this.playerGroup.position.z;
    const toX = this.targetSpot ? this.targetSpot.standPos[0] - px : 0;
    const toZ = this.targetSpot ? this.targetSpot.standPos[2] - pz : 1;
    const heading = Math.atan2(toX, toZ);
    this.travelHeading = heading;

    // Smooth third-person follow camera behind player (0, 4.5, -7)
    this.camToPos.set(px - Math.sin(heading) * 7.0, py + 4.5, pz - Math.cos(heading) * 7.0);
    this.camToTarget.set(px, py + 1.1, pz);
    this.camToFov = 46;
    this.transStartMs = performance.now();
    this.transDurationMs = 700; // 0.70s EXITING
  }

  private beginTraveling(spot: FishingSpotConfig): void {
    const px = this.playerGroup?.position.x ?? 0;
    const pz = this.playerGroup?.position.z ?? 0;
    const sx = spot.standPos[0];
    const sz = spot.standPos[2];

    // Route automatic fishing travel through shared A* walkability grid (never cuts through water/buildings!)
    const pts: Array<[number, number]> = [[px, pz]];
    if (this.collision.isBuilt()) {
      const astar = this.collision.findPath(px, pz, sx, sz, 0.35);
      if (astar.found && astar.path.length > 0) {
        for (const p of astar.path) pts.push(p);
        this.collision.currentPath.set(astar.path);
      }
    }
    if (pts.length === 1) {
      const distToSpot = Math.hypot(px - sx, pz - sz);
      for (const [wx, wz] of spot.pathWaypoints) {
        if (Math.hypot(wx - sx, wz - sz) < distToSpot - 1.2 && Math.hypot(wx - px, wz - pz) > 1.2) {
          pts.push([wx, wz]);
        }
      }
      const last = pts[pts.length - 1];
      if (Math.hypot(last[0] - sx, last[1] - sz) > 0.3) {
        pts.push([sx, sz]);
      }
    }

    this.travelPoly = [];
    let cum = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) {
        cum += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      this.travelPoly.push({ x: pts[i][0], z: pts[i][1], cumDist: cum });
    }
    this.travelTotalDist = Math.max(0.1, cum);
    // Cap travel time strictly <= 11.5s (faster walk on long routes!)
    const sec = Math.max(2.0, Math.min(11.5, this.travelTotalDist / 4.2));
    this.travelDurationMs = sec * 1000;
    this.travelStartMs = performance.now();
    this.travelProgress.set(0);

    if (pts.length >= 2) {
      this.travelHeading = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    }
    this.transitionTo('TRAVELING');
  }

  private beginArriving(spot: FishingSpotConfig): void {
    this.currentSpot = spot;
    this.snapPlayerToSpot(spot);
    const preset = this.getPresetForSpot(spot.id);
    if (this.camera) {
      this.camFromPos.copy(this.camera.position);
      this.camFromTarget.copy(this.currentLookTarget);
      this.camFromFov = this.camera.fov;
    }
    this.camToPos.set(...preset.camPos);
    this.camToTarget.set(...preset.camTarget);
    this.camToFov = preset.fov;
    this.transStartMs = performance.now();
    this.transDurationMs = 880; // 0.88s ARRIVING
    this.transitionTo('ARRIVING');
  }

  private snapPlayerToSpot(spot: FishingSpotConfig): void {
    if (!this.playerGroup) return;
    this.playerGroup.position.set(spot.standPos[0], spot.standPos[1], spot.standPos[2]);
    this.playerGroup.rotation.y = spot.facingYaw;
  }

  private activateFishingVisuals(spot: FishingSpotConfig): void {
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

  /**
   * Checks camera -> waterPos / standPos sightline and hides any unexpected tall foliage/fog blockers.
   */
  checkAndHideOccluding(): { blockers: string[] } {
    for (const entry of this.hiddenOccluding) entry.obj.visible = entry.prevVisible;
    this.hiddenOccluding = [];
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
        if (this.camera) this.raycaster.camera = this.camera;
        this.raycaster.far = dist - 0.35;
        const hits = this.raycaster.intersectObjects(this.scene.children, true);
        for (const h of hits) {
          const obj = h.object;
          if (!obj.visible) continue;
          const n = (obj.name || obj.parent?.name || '').toLowerCase();
          if (n.includes('tree') || n.includes('pine') || n.includes('fog') || n.includes('cloud')) {
            blockers.push(obj.name || obj.parent?.name || 'Unnamed');
            this.hiddenOccluding.push({ obj, prevVisible: obj.visible });
            obj.visible = false;
          }
        }
      }
    } catch {}
    return { blockers };
  }

  private sampleTravelPolyline(progress01: number): { x: number; z: number; heading: number } {
    const targetDist = Math.max(0, Math.min(1, progress01)) * this.travelTotalDist;
    for (let i = 1; i < this.travelPoly.length; i++) {
      const a = this.travelPoly[i - 1];
      const b = this.travelPoly[i];
      if (targetDist <= b.cumDist || i === this.travelPoly.length - 1) {
        const segLen = Math.max(0.001, b.cumDist - a.cumDist);
        const localT = Math.max(0, Math.min(1, (targetDist - a.cumDist) / segLen));
        return {
          x: a.x + (b.x - a.x) * localT,
          z: a.z + (b.z - a.z) * localT,
          heading: Math.atan2(b.x - a.x, b.z - a.z)
        };
      }
    }
    const last = this.travelPoly[this.travelPoly.length - 1];
    return { x: last?.x ?? 0, z: last?.z ?? 0, heading: this.travelHeading };
  }

  /**
   * Main per-frame update called from WorldIslandComponent.animate().
   * Drives EXITING, TRAVELING, ARRIVING, Skip Fade, and FISHING visuals cleanly.
   */
  update(params: {
    dt: number;
    elapsed: number;
    phase: FishingPhase;
    shadowProgress: number;
    bobberDriftPx: number;
    waveFakeShake: boolean;
    struggleTension: number;
    struggleProgress: number;
    struggleThrashing: boolean;
    pendingSpecies: FishSpeciesConfig | null;
    caughtSpecies: FishSpeciesConfig | null;
  }): { playerAnim: 'idle' | 'walk' | 'run' | 'pull' } {
    const state = this.sceneState();
    if (state === 'WORLD' || !this.camera) return { playerAnim: 'idle' };

    const now = performance.now();

    // Handle Skip Fade-Out while ARRIVING
    if (this.skipPhase === 'fade-out') {
      const fp = Math.min(1, (now - this.skipStartMs) / 250);
      this.fadeOverlayAlpha.set(1 - fp);
      if (fp >= 1) {
        this.skipPhase = 'none';
        this.fadeOverlayAlpha.set(0);
      }
    }

    // 1. EXITING (0.70s eased pull-out to follow camera)
    if (state === 'EXITING') {
      const t = Math.min(1, (now - this.transStartMs) / this.transDurationMs);
      const e = easeInOutCubic(t);
      this.camera.position.lerpVectors(this.camFromPos, this.camToPos, e);
      this.currentLookTarget.lerpVectors(this.camFromTarget, this.camToTarget, e);
      this.camera.fov = THREE.MathUtils.lerp(this.camFromFov, this.camToFov, e);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLookTarget);
      if (t >= 1 && this.targetSpot) {
        this.beginTraveling(this.targetSpot);
      }
      return { playerAnim: 'idle' };
    }

    // 2. TRAVELING (time-based walk + smooth damped third-person follow camera)
    if (state === 'TRAVELING' && this.targetSpot && this.playerGroup) {
      if (this.skipPhase === 'fade-in') {
        const fp = Math.min(1, (now - this.skipStartMs) / 250);
        this.fadeOverlayAlpha.set(fp);
        if (fp >= 1) {
          this.snapPlayerToSpot(this.targetSpot);
          const p = this.playerGroup.position;
          this.camera.position.set(p.x - Math.sin(this.targetSpot.facingYaw) * 5.5, p.y + 3.8, p.z - Math.cos(this.targetSpot.facingYaw) * 5.5);
          this.currentLookTarget.set(p.x, p.y + 1.0, p.z);
          this.skipPhase = 'fade-out';
          this.skipStartMs = now;
          this.travelProgress.set(100);
          this.beginArriving(this.targetSpot);
        }
        return { playerAnim: 'idle' };
      }

      const elapsedMs = now - this.travelStartMs;
      const prog = Math.min(1, elapsedMs / Math.max(100, this.travelDurationMs));
      this.travelProgress.set(Math.round(prog * 100));

      const sample = this.sampleTravelPolyline(prog);
      const py = Math.max(0.26, this.getTerrainHeight(sample.x, sample.z));
      this.playerGroup.position.set(sample.x, py, sample.z);
      this.playerGroup.rotation.y = sample.heading;
      this.travelHeading = sample.heading;

      // Damped follow camera (offset 0, 4.5, -7 along travel heading, tau = 0.25s)
      const desiredCam = this.tmpV1.set(
        sample.x - Math.sin(sample.heading) * 7.0,
        py + 4.5,
        sample.z - Math.cos(sample.heading) * 7.0
      );
      const desiredLook = this.tmpV2.set(sample.x, py + 1.15, sample.z);
      const damp = 1 - Math.exp(-params.dt / 0.25);
      this.camera.position.lerp(desiredCam, damp);
      this.currentLookTarget.lerp(desiredLook, damp);
      this.camera.lookAt(this.currentLookTarget);

      if (prog >= 1) {
        this.beginArriving(this.targetSpot);
        return { playerAnim: 'idle' };
      }
      const speedEst = this.travelTotalDist / (this.travelDurationMs / 1000);
      return { playerAnim: speedEst > 4.6 ? 'run' : 'walk' };
    }

    // 3. ARRIVING (0.88s eased zoom into new spot's fishing camera)
    if (state === 'ARRIVING' && this.targetSpot) {
      const t = Math.min(1, (now - this.transStartMs) / this.transDurationMs);
      const e = easeInOutCubic(t);
      this.camera.position.lerpVectors(this.camFromPos, this.camToPos, e);
      this.currentLookTarget.lerpVectors(this.camFromTarget, this.camToTarget, e);
      this.camera.fov = THREE.MathUtils.lerp(this.camFromFov, this.camToFov, e);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.currentLookTarget);
      if (t >= 1) {
        this.activateFishingVisuals(this.targetSpot);
        this.transitionTo('FISHING');
        const cb = this.onArrivedCb;
        this.onArrivedCb = null;
        cb?.();
      }
      return { playerAnim: 'idle' };
    }

    // 4. FISHING (active rod, curved tension line, bobber, 3D fish, ripples, shake)
    if (state === 'FISHING' && this.currentSpot && this.rootGroup) {
      this.updateActiveFishingVisuals(params, this.currentSpot);
      return { playerAnim: params.phase === 'struggling' ? 'pull' : 'idle' };
    }

    return { playerAnim: 'idle' };
  }

  private updateActiveFishingVisuals(
    params: {
      dt: number;
      elapsed: number;
      phase: FishingPhase;
      shadowProgress: number;
      bobberDriftPx: number;
      waveFakeShake: boolean;
      struggleTension: number;
      struggleProgress: number;
      struggleThrashing: boolean;
      pendingSpecies: FishSpeciesConfig | null;
      caughtSpecies: FishSpeciesConfig | null;
    },
    spot: FishingSpotConfig
  ): void {
    const { dt, elapsed, phase } = params;
    this.phaseTimer += dt;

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

    // Apply subtle camera shake around spot preset
    if (this.camera) {
      const preset = this.getPresetForSpot(spot.id);
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        const decay = this.shakeTime / 0.28;
        this.camera.position.set(
          preset.camPos[0] + (Math.random() - 0.5) * this.shakeIntensity * decay,
          preset.camPos[1] + (Math.random() - 0.5) * this.shakeIntensity * decay,
          preset.camPos[2]
        );
      } else {
        this.camera.position.set(...preset.camPos);
      }
      this.currentLookTarget.set(...preset.camTarget);
      this.camera.lookAt(this.currentLookTarget);
    }

    // Ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const p = r.age / r.maxAge;
      if (p >= 1) {
        this.rootGroup?.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const s = 0.4 + p * r.maxScale;
        r.mesh.scale.set(s, s, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
      }
    }

    // Bobber
    const driftWorld = (params.bobberDriftPx || 0) * 0.015;
    let bx = spot.waterPos[0] + driftWorld;
    let by = spot.waterPos[1] + 0.04 + Math.sin(elapsed * 3.6) * 0.03;
    let bz = spot.waterPos[2];
    const showLineAndBobber = phase === 'casting' || phase === 'waiting' || phase === 'bite' || phase === 'struggling';

    if (this.bobberGroup) {
      this.bobberGroup.visible = showLineAndBobber;
      if (phase === 'casting') {
        const t = Math.min(1, this.phaseTimer / 0.55);
        bx = THREE.MathUtils.lerp(spot.standPos[0], spot.waterPos[0], t);
        bz = THREE.MathUtils.lerp(spot.standPos[2], spot.waterPos[2], t);
        by = THREE.MathUtils.lerp(spot.standPos[1] + 1.1, spot.waterPos[1] + 0.04, t) + Math.sin(t * Math.PI) * 1.4;
      } else if (phase === 'waiting' && params.waveFakeShake) {
        by -= 0.07;
        bx += Math.sin(elapsed * 28) * 0.05;
      } else if (phase === 'bite') {
        by = spot.waterPos[1] - 0.14 + Math.sin(elapsed * 34) * 0.03;
      } else if (phase === 'struggling') {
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

    // Item 5d: Fishing rod angled ~45 deg forward with tip over water; bends under tension, lifts on caught!
    if (this.rodGroup) {
      const tensionNorm = phase === 'struggling' ? params.struggleTension / 100 : phase === 'bite' ? 0.45 : 0;
      const baseRotX = Math.PI * 0.25; // ~45 degrees forward over water
      if (phase === 'caught') {
        this.rodGroup.rotation.x = Math.PI * 0.12; // lifted proudly on catch!
      } else {
        this.rodGroup.rotation.x = baseRotX + tensionNorm * 0.38 + (params.struggleThrashing ? Math.sin(elapsed * 30) * 0.06 : 0);
      }
    }

    // Curved fishing line
    if (this.lineObj && this.lineMat && this.rodTipAnchor) {
      this.lineObj.visible = showLineAndBobber;
      if (showLineAndBobber) {
        this.rodTipAnchor.getWorldPosition(this.tmpV1);
        this.tmpV2.set(bx, by + 0.14, bz);
        this.tmpV3.copy(this.tmpV1).lerp(this.tmpV2, 0.5);
        const sag = phase === 'struggling' ? Math.max(0.02, 0.26 * (1 - params.struggleTension / 100)) : 0.46;
        this.tmpV3.y -= sag;

        const posAttr = this.lineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < 18; i++) {
          const t = i / 17;
          const omt = 1 - t;
          posAttr.setXYZ(
            i,
            omt * omt * this.tmpV1.x + 2 * omt * t * this.tmpV3.x + t * t * this.tmpV2.x,
            omt * omt * this.tmpV1.y + 2 * omt * t * this.tmpV3.y + t * t * this.tmpV2.y,
            omt * omt * this.tmpV1.z + 2 * omt * t * this.tmpV3.z + t * t * this.tmpV2.z
          );
        }
        posAttr.needsUpdate = true;

        if (phase === 'struggling') {
          if (params.struggleTension >= 72) this.lineMat.color.setHex(0xef4444);
          else if (params.struggleTension >= 45) this.lineMat.color.setHex(0xfacc15);
          else this.lineMat.color.setHex(0xf8fafc);
        } else {
          this.lineMat.color.setHex(0xf8fafc);
        }
      }
    }

    // Floating '!' above player on bite
    if (this.biteBangSprite && this.playerGroup) {
      this.biteBangSprite.visible = phase === 'bite';
      if (phase === 'bite') {
        const pop = 1 + Math.sin(elapsed * 22) * 0.12;
        this.biteBangSprite.scale.set(0.68 * pop, 0.68 * pop, 1);
        this.biteBangSprite.position.set(this.playerGroup.position.x, this.playerGroup.position.y + 1.55, this.playerGroup.position.z);
      }
    }

    // 3D Underwater Fish
    const activeSpecies = params.pendingSpecies ?? (this.leapActive ? params.caughtSpecies : null);
    if (activeSpecies && (phase === 'waiting' || phase === 'bite' || phase === 'struggling' || this.leapActive)) {
      this.ensureFishModel(activeSpecies);
      if (this.fishGroup) {
        this.fishGroup.visible = true;
        if (this.leapActive && phase === 'caught') {
          this.leapProgress = Math.min(1, this.leapProgress + dt * 1.45);
          const lt = this.leapProgress;
          this.fishGroup.position.set(
            THREE.MathUtils.lerp(spot.waterPos[0], spot.standPos[0], lt * 0.65),
            spot.waterPos[1] + Math.sin(lt * Math.PI) * 2.1,
            THREE.MathUtils.lerp(spot.waterPos[2], spot.standPos[2], lt * 0.65)
          );
          this.fishGroup.rotation.set(Math.sin(lt * Math.PI) * -0.6, elapsed * 5, 0);
          if (this.leapProgress >= 1) this.leapActive = false;
        } else if (phase === 'waiting') {
          const p = Math.min(1, params.shadowProgress / 100);
          const approachDist = (1 - p) * 2.6 + 0.25;
          const angle = Math.atan2(spot.waterPos[0] - spot.standPos[0], spot.waterPos[2] - spot.standPos[2]);
          this.fishGroup.position.set(bx + Math.sin(angle + 0.5) * approachDist, spot.waterPos[1] - 0.16, bz + Math.cos(angle + 0.5) * approachDist);
          this.fishGroup.lookAt(bx, spot.waterPos[1] - 0.16, bz);
          this.fishGroup.rotation.y += Math.sin(elapsed * 9) * 0.12;
        } else {
          this.fishGroup.position.set(bx, spot.waterPos[1] - 0.08, bz);
          this.fishGroup.rotation.y = elapsed * (params.struggleThrashing ? 11 : 4.5);
          this.fishGroup.rotation.z = Math.sin(elapsed * 20) * 0.25;
        }
      }
    } else if (this.fishGroup) {
      this.fishGroup.visible = false;
    }
  }

  private buildRod(): void {
    const g = new THREE.Group();
    g.name = 'fishingRodGroup';
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.044, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.8 })
    );
    grip.position.y = 0.14;
    const reel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.055, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.55, roughness: 0.35 })
    );
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0.045, 0.26, 0.03);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.034, 1.95, 8),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 })
    );
    shaft.position.y = 1.2;
    const tip = new THREE.Object3D();
    tip.name = 'fishingRodTip';
    tip.position.set(0, 2.18, 0);
    g.add(grip, reel, shaft, tip);
    g.rotation.set(Math.PI * 0.25, 0, -0.06);
    g.visible = false;
    this.rodGroup = g;
    this.rodTipAnchor = tip;
  }

  private attachRodToPlayer(): void {
    if (!this.rodGroup) return;
    if (this.rodGroup.parent) this.rodGroup.parent.remove(this.rodGroup);
    if (this.handSlot) {
      const worldScale = new THREE.Vector3();
      this.handSlot.getWorldScale(worldScale);
      const invS = worldScale.y > 0.01 ? 1 / worldScale.y : 1;
      this.rodGroup.scale.setScalar(invS * 0.95);
      this.rodGroup.position.set(0, 0, 0);
      this.rodGroup.rotation.set(Math.PI * 0.25, 0, 0);
      this.handSlot.add(this.rodGroup);
    } else if (this.playerGroup) {
      this.rodGroup.scale.setScalar(1);
      this.rodGroup.position.set(0.24, 0.58, 0.16);
      this.rodGroup.rotation.set(Math.PI * 0.25, 0, -0.08);
      this.playerGroup.add(this.rodGroup);
    }
  }

  private buildLineAndBobber(): void {
    if (!this.rootGroup) return;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 18; i++) pts.push(new THREE.Vector3());
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    this.lineObj = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.lineMat);
    this.lineObj.name = 'fishingLine3D';
    this.lineObj.frustumCulled = false;
    this.rootGroup.add(this.lineObj);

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
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.name = 'fishingBiteBangSprite';
    spr.scale.set(0.68, 0.68, 1);
    spr.visible = false;
    this.biteBangSprite = spr;
    this.rootGroup.add(spr);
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
    const url = species.modelUrl ?? `/assets/world/models/animals/${species.modelFile}`;
    const targetSize = Math.max(0.45, Math.min(1.35, 0.52 * species.modelScale));
    this.glbLoader
      .loadGlbModel(url, targetSize)
      .then((model) => {
        this.fishModelLoading = false;
        if (!this.rootGroup || this.sceneState() !== 'FISHING') return;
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
    if (this.fishGroup && this.fishGroup.parent) this.fishGroup.parent.remove(this.fishGroup);
    this.fishGroup = null;
    this.fishModelLoadedFor = null;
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
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.09);
        osc.frequency.setValueAtTime(783.99, now + 0.18);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.38);
      }
    } catch {}
  }

  dispose(): void {
    try {
      this.restoreWorldState();
      for (const r of this.ripples) {
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
      }
      this.ripples = [];
      if (this.rodGroup && this.rodGroup.parent) this.rodGroup.parent.remove(this.rodGroup);
      if (this.rootGroup && this.rootGroup.parent) this.rootGroup.parent.remove(this.rootGroup);
    } finally {
      this.rootGroup = null;
      this.rodGroup = null;
      this.rodTipAnchor = null;
      this.lineObj = null;
      this.lineMat = null;
      this.bobberGroup = null;
      this.biteBangSprite = null;
      this.scene = null;
      this.camera = null;
      this.controls = null;
      this.playerGroup = null;
      this.handSlot = null;
      this.savedWorldCam = null;
      this.currentSpot = null;
      this.targetSpot = null;
      this.onArrivedCb = null;
      this.sceneState.set('WORLD');
      this.fadeOverlayAlpha.set(0);
    }
  }
}
