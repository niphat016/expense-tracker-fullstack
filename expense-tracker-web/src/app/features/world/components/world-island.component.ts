import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WorldCollectible, WorldCompanion, WorldRegion } from '../models/world.models';
import { WorldSfxService } from '../services/world-sfx.service';

interface Zone3D {
  code: string;
  x: number;
  y: number;
  z: number;
}

@Component({
  selector: 'app-world-island',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      #stageEl
      class="island-stage"
      [ngClass]="'tod-' + timeOfDay"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)">

      @if (renderError(); as errMsg) {
        <div class="island-fallback">
          <div style="font-size:34px;">🏝️</div>
          <p class="fallback-title">ไม่สามารถแสดงผลฉาก 3D ได้ชั่วคราว</p>
          <p class="fallback-sub">{{ errMsg }}</p>
          <button type="button" (click)="retryRender()" class="fallback-btn">โหลดฉากใหม่</button>
        </div>
      } @else {
        <canvas #glCanvas class="gl-canvas" role="img" aria-label="ฉากเกาะลอยฟ้า 3D Spendly World"></canvas>

        <!-- Single Selected Zone Floating Badge -->
        <div class="overlay-layer">
          @if (selectedBadge(); as badge) {
            <div class="selected-badge" [style.left.px]="badge.sx" [style.top.px]="badge.sy">
              {{ badge.label }}
            </div>
          }
          @if (speechBubble(); as sb) {
            <div class="comp-speech" [style.left.px]="sb.sx" [style.top.px]="sb.sy">
              {{ sb.text }}
            </div>
          }
        </div>
      }

      <!-- Camera Zoom / Reset Controls -->
      <div class="zoom-rack" (pointerdown)="$event.stopPropagation()">
        <button type="button" (click)="zoomIn()" aria-label="ซูมเข้า" class="zoom-btn">+</button>
        <button type="button" (click)="zoomOut()" aria-label="ซูมออก" class="zoom-btn">−</button>
        <button type="button" (click)="resetCamera()" aria-label="รีเซ็ตมุมกล้อง" class="zoom-btn zoom-reset">1:1</button>
      </div>

      <!-- Zone Detail Bottom Sheet / Game Card -->
      @if (showInfoCard() && selectedRegion; as region) {
        <div class="zone-popup-card" [class.embedded]="embedded" (pointerdown)="$event.stopPropagation()">
          <div class="zone-popup-head">
            <div style="min-width:0;flex:1;">
              <div class="zone-title-row">
                <span class="zone-dot" [style.backgroundColor]="region.themeColor"></span>
                <h3 class="zone-title">{{ region.nameTh }}</h3>
                <span class="zone-badge" [class.unlocked]="region.isUnlocked">
                  {{ region.isUnlocked ? 'ปลดล็อกแล้ว' : 'ยังไม่ปลดล็อก' }}
                </span>
              </div>
              <p class="zone-desc">{{ region.descriptionTh }}</p>
            </div>
            <button type="button" (click)="closeInfoCard()" aria-label="ปิดรายละเอียดโซน" class="zone-close-btn">✕</button>
          </div>

          @if (!region.isUnlocked) {
            <div class="zone-lock-hint">🔒 เงื่อนไข: {{ region.unlockRequirementTh }}</div>
          }

          @for (lm of region.landmarks; track lm.code) {
            <div class="landmark-box">
              <div class="landmark-row">
                <span class="landmark-name">{{ lm.nameTh }}</span>
                <span class="landmark-stage">ขั้น {{ lm.stage }}/{{ lm.maxStage }}</span>
              </div>
              <div class="landmark-sub">{{ lm.stageLabelTh }} • {{ lm.linkedMetricTh }}</div>
              <div class="lm-track">
                <div class="lm-fill" [style.width.%]="lm.progressPercent"></div>
              </div>
            </div>
          }

          <div class="zone-actions">
            @for (item of zoneDiscoverables(region.code); track item.code) {
              <button type="button" (click)="onDiscoverAction(item)" class="mini-action-btn gold">
                ✨ สำรวจเก็บ {{ item.nameTh }} (+45 XP)
              </button>
            }
            @if (region.isUnlocked) {
              <button type="button" (click)="openQuests.emit()" class="mini-action-btn">
                📜 ดูภารกิจประจำเกาะ
              </button>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host{display:block;width:100%;height:100%}
    .island-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;background:linear-gradient(180deg,#0E5A7A 0%,#148578 55%,#062825 100%);transition:background .6s}
    .island-stage.tod-sunset{background:linear-gradient(180deg,#3B1654 0%,#B44318 55%,#062825 100%)}
    .island-stage.tod-night{background:linear-gradient(180deg,#050918 0%,#0E2244 60%,#062825 100%)}
    .gl-canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}
    .overlay-layer{position:absolute;inset:0;pointer-events:none;z-index:15;overflow:hidden}
    .selected-badge,.comp-speech{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,.4)}
    .selected-badge{padding:4px 10px;border-radius:999px;background:rgba(16,185,129,.95);color:#062825;font-size:11px;border:1px solid #ECFDF5}
    .comp-speech{padding:5px 10px;border-radius:12px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:10.5px}
    .island-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:linear-gradient(180deg,#0D4A42,#062825)}
    .fallback-title{margin:0;font-size:14px;font-weight:800;color:#ECFDF5}.fallback-sub{margin:0;font-size:12px;color:#A7F3D0;max-width:280px}
    .fallback-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .zoom-rack{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:20;display:flex;flex-direction:column;gap:5px}
    .zoom-btn{width:32px;height:32px;border-radius:10px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.35);color:#ECFDF5;font-size:15px;font-weight:800;cursor:pointer}
    .zoom-reset{font-size:10px;color:#6EE7B7}
    .zone-popup-card{position:absolute;left:12px;right:12px;bottom:84px;max-width:420px;margin:0 auto;z-index:25;border-radius:18px;background:rgba(11,17,32,.93);border:1px solid rgba(16,185,129,.45);padding:12px;display:flex;flex-direction:column;gap:7px}
    .zone-popup-card.embedded{bottom:calc(154px + env(safe-area-inset-bottom,0px))}
    .zone-popup-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
    .zone-title-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.zone-dot{width:8px;height:8px;border-radius:999px;flex-shrink:0}.zone-title{margin:0;font-size:14px;font-weight:800;color:#fff}
    .zone-badge{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:#1E293B;color:#94A3B8}.zone-badge.unlocked{background:rgba(16,185,129,.18);color:#6EE7B7}
    .zone-desc{margin:3px 0 0;font-size:11px;color:#CBD5E1}.zone-lock-hint{font-size:11px;color:#FDE68A;background:rgba(245,158,11,.15);border-radius:10px;padding:6px 10px}
    .zone-close-btn{width:26px;height:26px;border-radius:999px;background:#0F172A;border:1px solid #334155;color:#CBD5E1;font-size:12px;cursor:pointer;flex-shrink:0}
    .landmark-box{background:rgba(15,23,42,.88);border:1px solid #1E293B;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:4px}
    .landmark-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px}
    .landmark-name{font-weight:700;color:#6EE7B7}.landmark-stage{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,.15);color:#6EE7B7}
    .landmark-sub{font-size:10.5px;color:#94A3B8}.lm-track{height:6px;border-radius:999px;background:#1E293B;overflow:hidden}.lm-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#10B981,#F4C76A)}
    .zone-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
    .mini-action-btn{flex:1;min-width:125px;padding:7px 10px;border-radius:10px;border:1px solid rgba(16,185,129,.45);background:rgba(16,185,129,.16);color:#6EE7B7;font-size:11px;font-weight:800;cursor:pointer}
    .mini-action-btn.gold{border-color:#FDE68A;background:linear-gradient(90deg,#F4C76A,#F59E0B);color:#062825}
  `]
})
export class WorldIslandComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('glCanvas', { static: false }) canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('stageEl', { static: false }) stageRef?: ElementRef<HTMLDivElement>;

  private readonly ngZone = inject(NgZone);
  private readonly sfx = inject(WorldSfxService);

  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() collectibles: WorldCollectible[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Input() companion: WorldCompanion | null = null;
  @Input() timeOfDay: 'day' | 'sunset' | 'night' = 'day';
  @Input() embedded = false;
  @Input() burstTrigger = 0;
  @Output() selectRegion = new EventEmitter<string>();
  @Output() discoverCollectible = new EventEmitter<string>();
  @Output() openQuests = new EventEmitter<void>();

  readonly showInfoCard = signal(false);
  readonly renderError = signal<string | null>(null);
  readonly selectedBadge = signal<{ label: string; sx: number; sy: number } | null>(null);
  readonly speechBubble = signal<{ text: string; sx: number; sy: number } | null>(null);

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private resizeObs: ResizeObserver | null = null;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private destroyed = false;
  private reducedMotion = false;

  private sunLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private windowMat: THREE.MeshStandardMaterial | null = null;
  private grassMesh: THREE.Mesh | null = null;
  private windmillBlades: THREE.Group | null = null;
  private crystalGroup: THREE.Group | null = null;
  private satelliteGroup: THREE.Group | null = null;
  private targetRing: THREE.Mesh | null = null;
  private companionGroup: THREE.Group | null = null;
  private companionBodyMat: THREE.MeshStandardMaterial | null = null;
  private companionScarfMesh: THREE.Mesh | null = null;
  private companionCrownMesh: THREE.Mesh | null = null;
  private orbGroup: THREE.Group | null = null;
  private burstPoints: THREE.Points | null = null;
  private burstLife = 0;
  private readonly cloudGroups: THREE.Group[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly interactiveMeshes: THREE.Object3D[] = [];
  private readonly walkPos = new THREE.Vector3(-2.5, 0.25, 2.2);
  private readonly walkTarget = new THREE.Vector3(-2.5, 0.25, 2.2);
  private isWalking = false;
  private compJump = 0;
  private arrivalMsg: string | null = null;
  private speechText: string | null = null;
  private speechUntil = 0;
  private downX = 0;
  private downY = 0;

  private readonly zones3D: Zone3D[] = [
    { code: 'emerald-village', x: -4.2, y: 0.25, z: 2.2 },
    { code: 'savings-forest', x: -3.8, y: 0.25, z: -2.8 },
    { code: 'crystal-lake', x: 0.5, y: 0.22, z: 1.8 },
    { code: 'achievement-mountain', x: 0.2, y: 0.25, z: -4.4 },
    { code: 'dream-district', x: 4.1, y: 0.25, z: -2.4 },
    { code: 'adventure-harbor', x: 4.5, y: 0.25, z: 2.8 },
    { code: 'collectors-garden', x: -1.6, y: 0.25, z: 4.6 },
    { code: 'future-expansion', x: 6.4, y: 3.3, z: -5.4 }
  ];

  private readonly onVisibilityChange = () => {
    if (document.hidden) this.stopLoop();
    else if (!this.destroyed && !this.renderError()) this.startLoop();
  };

  ngOnInit(): void {
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.ngZone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      setTimeout(() => this.initThree(), 0);
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['timeOfDay']) this.applyTimeOfDayLighting();
    if (changes['companion']) this.updateCompanionAppearance();
    if (changes['collectibles']) this.rebuildOrbs();
    if (changes['selectedCode'] && !changes['selectedCode'].firstChange) {
      this.focusZone(this.selectedCode, false);
    }
    if (changes['burstTrigger'] && !changes['burstTrigger'].firstChange && this.burstTrigger > 0) {
      this.triggerBurst();
      this.showSpeech('เย้! ได้รับ Emerald XP แล้ว ✨');
      this.compJump = 1;
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopLoop();
    if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    this.resizeObs?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.disposeThree();
  }

  retryRender(): void {
    this.renderError.set(null);
    this.ngZone.runOutsideAngular(() => setTimeout(() => this.initThree(), 0));
  }

  zoneDiscoverables(regionCode: string): WorldCollectible[] {
    return this.collectibles.filter((c) => c.regionCode === regionCode && c.canDiscover);
  }

  onDiscoverAction(item: WorldCollectible): void {
    this.focusZone(item.regionCode, false);
    this.discoverCollectible.emit(item.code);
  }

  closeInfoCard(): void {
    this.sfx.playTap();
    this.showInfoCard.set(false);
  }

  zoomIn(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.multiplyScalar(0.84);
    if (dir.length() >= 8) this.camera.position.copy(this.controls.target).add(dir);
  }

  zoomOut(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.multiplyScalar(1.18);
    if (dir.length() <= 26) this.camera.position.copy(this.controls.target).add(dir);
  }

  resetCamera(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    this.camera.position.set(11.5, 10.2, 13.5);
    this.controls.target.set(0, 0.6, 0);
    this.controls.update();
  }

  onPointerDown(ev: PointerEvent): void {
    this.downX = ev.clientX;
    this.downY = ev.clientY;
  }

  onPointerUp(ev: PointerEvent): void {
    if (Math.hypot(ev.clientX - this.downX, ev.clientY - this.downY) > 8) return;
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.camera || !this.scene) return;

    const rect = canvas.getBoundingClientRect();
    this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.interactiveMeshes, true);
    if (hits.length === 0) return;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      if (obj.userData['isCompanion']) {
        this.sfx.playTap();
        this.compJump = 1;
        this.showSpeech('สวัสดี! แตะพื้นเพื่อให้ฉันเดินสำรวจได้นะ 🌿');
        return;
      }
      if (obj.userData['collectibleCode']) {
        const code = String(obj.userData['collectibleCode']);
        const item = this.collectibles.find((c) => c.code === code);
        if (item) this.onDiscoverAction(item);
        return;
      }
      if (obj.userData['regionCode']) {
        const code = String(obj.userData['regionCode']);
        this.focusZone(code, true);
        return;
      }
      obj = obj.parent;
    }

    if (hits[0].object === this.grassMesh) {
      const pt = hits[0].point;
      this.walkTarget.set(
        THREE.MathUtils.clamp(pt.x, -7.2, 7.2),
        0.25,
        THREE.MathUtils.clamp(pt.z, -7.2, 7.2)
      );
      this.isWalking = true;
      this.arrivalMsg = 'สำรวจจุดนี้เรียบร้อย ✨';
      this.sfx.playStep();
      if (this.targetRing) {
        this.targetRing.position.set(this.walkTarget.x, 0.28, this.walkTarget.z);
        this.targetRing.visible = true;
      }
      this.showSpeech('กำลังเดินไปสำรวจ... 🐾');
    }
  }

  private focusZone(code: string, openCard: boolean): void {
    const z = this.zones3D.find((item) => item.code === code);
    const reg = this.regions.find((r) => r.code === code);
    if (z) {
      const destX = code === 'future-expansion' ? 4.8 : z.x * 0.82;
      const destZ = code === 'future-expansion' ? -3.8 : z.z * 0.82;
      this.walkTarget.set(destX, 0.25, destZ);
      this.isWalking = true;
      this.arrivalMsg = reg ? `ถึง${reg.nameTh}แล้ว ✨` : 'ถึงจุดหมายแล้ว ✨';
      if (this.targetRing) {
        this.targetRing.position.set(z.x, z.y + 0.06, z.z);
        this.targetRing.visible = true;
      }
    }
    if (openCard) {
      this.sfx.playCardOpen();
      this.selectRegion.emit(code);
      this.showInfoCard.set(true);
    }
  }

  private showSpeech(msg: string): void {
    this.speechText = msg;
    this.speechUntil = Date.now() + 2800;
  }

  private initThree(): void {
    if (this.destroyed) return;
    try {
      const canvas = this.canvasRef?.nativeElement;
      const stage = this.stageRef?.nativeElement;
      if (!canvas || !stage) return;

      const w = Math.max(300, stage.clientWidth);
      const h = Math.max(360, stage.clientHeight);

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      this.renderer = renderer;

      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
      camera.position.set(11.5, 10.2, 13.5);
      this.camera = camera;

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.minPolarAngle = 0.25;
      controls.minDistance = 8;
      controls.maxDistance = 26;
      controls.target.set(0, 0.6, 0);
      controls.update();
      this.controls = controls;

      const hemi = new THREE.HemisphereLight(0xcffafe, 0x062825, 0.95);
      scene.add(hemi);
      this.hemiLight = hemi;

      const sun = new THREE.DirectionalLight(0xfff7ed, 1.45);
      sun.position.set(10, 18, 12);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 45;
      sun.shadow.bias = -0.0005;
      const d = 12;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      scene.add(sun);
      this.sunLight = sun;

      this.windowMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.35,
        roughness: 0.3
      });

      this.buildIsland(scene);
      this.buildClouds(scene);
      this.buildCompanion(scene);
      this.rebuildOrbs();
      this.applyTimeOfDayLighting();

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObs = new ResizeObserver(() => {
          if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
          this.resizeRafId = requestAnimationFrame(() => this.handleResize());
        });
        this.resizeObs.observe(stage);
      }

      if (this.reducedMotion) renderer.render(scene, camera);
      else this.startLoop();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเริ่มต้น WebGL 3D ได้';
      this.ngZone.run(() => this.renderError.set(msg));
    }
  }

  private buildClouds(scene: THREE.Scene): void {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: true, opacity: 0.88 });
    const puffGeo = new THREE.DodecahedronGeometry(0.95, 1);
    const spots = [
      [-8, 6.4, -6], [4, 7.2, -9], [-3, 5.8, 7]
    ];
    for (const [cx, cy, cz] of spots) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.position.set(0.9, -0.15, 0.2);
      p2.scale.setScalar(0.75);
      const p3 = new THREE.Mesh(puffGeo, cloudMat);
      p3.position.set(-0.85, -0.18, -0.1);
      p3.scale.setScalar(0.7);
      cg.add(p1, p2, p3);
      scene.add(cg);
      this.cloudGroups.push(cg);
    }
  }

  private buildIsland(scene: THREE.Scene): void {
    const group = new THREE.Group();
    scene.add(group);

    // Sculpted 3D Rocky Cliff + Outcrop Boulders
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x334155, flatShading: true, roughness: 0.92 });
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(9.1, 6.2, 12), cliffMat);
    cliff.rotation.x = Math.PI;
    cliff.position.y = -3.4;
    group.add(cliff);

    const boulderGeo = new THREE.DodecahedronGeometry(0.9, 0);
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8 + 0.3;
      const b = new THREE.Mesh(boulderGeo, cliffMat);
      b.position.set(Math.cos(ang) * 7.8, -1.3 - (i % 2) * 0.6, Math.sin(ang) * 7.8);
      b.scale.set(1.2, 0.9, 1.0);
      group.add(b);
    }

    // Warm Soil Rim & Lush Grass Plateau
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(9.45, 9.0, 0.72, 28),
      new THREE.MeshStandardMaterial({ color: 0x85522d, roughness: 0.88 })
    );
    soil.position.y = -0.35;
    soil.receiveShadow = true;
    group.add(soil);

    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(9.35, 9.35, 0.36, 32),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.8 })
    );
    grass.position.y = 0.08;
    grass.receiveShadow = true;
    group.add(grass);
    this.grassMesh = grass;
    this.interactiveMeshes.push(grass);

    // Cobblestone Stepping Path
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
    const stoneGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.08, 8);
    const pathCoords = [
      [-3.4, 2.0], [-2.5, 1.8], [-1.5, 1.9], [1.6, 1.6], [2.6, 1.2], [3.3, 0.2], [3.7, -1.0]
    ];
    for (const [px, pz] of pathCoords) {
      const st = new THREE.Mesh(stoneGeo, stoneMat);
      st.position.set(px, 0.25, pz);
      st.receiveShadow = true;
      group.add(st);
    }

    // Crystal Lake & Waterfall
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.15 });
    const lakeRim = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.16, 8, 28), new THREE.MeshStandardMaterial({ color: 0x94a3b8, flatShading: true }));
    lakeRim.rotation.x = Math.PI / 2;
    lakeRim.position.set(0.5, 0.26, 1.8);
    group.add(lakeRim);

    const lake = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.12, 24), waterMat);
    lake.position.set(0.5, 0.24, 1.8);
    group.add(lake);

    const wf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.6, 0.28), waterMat);
    wf.position.set(0.5, -2.0, 8.95);
    group.add(wf);

    // Detailed Wooden Bridge with Railings
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 1.25), woodMat);
    deck.position.set(0.5, 0.36, 4.3);
    deck.castShadow = true;
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.08), woodMat);
    rail1.position.set(0.5, 0.68, 3.72);
    const rail2 = rail1.clone();
    rail2.position.z = 4.88;
    group.add(deck, rail1, rail2);

    // Multi-Layer Fluffy & Pine Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x059669, flatShading: true });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x34d399, flatShading: true });
    const pineSpots = [[-6.4, 0.5], [-5.4, -4.5], [5.9, -0.3], [-2.8, -5.2]];
    for (const [tx, tz] of pineSpots) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0.25, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.85, 8), trunkMat);
      trunk.position.y = 0.42;
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.4, 8), leafMat1);
      c1.position.y = 1.3;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.1, 8), leafMat2);
      c2.position.y = 2.0;
      c2.castShadow = true;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.85, 8), leafMat2);
      c3.position.y = 2.6;
      tg.add(trunk, c1, c2, c3);
      group.add(tg);
    }

    // Fluffy Rounded Trees
    const roundSpots = [[2.4, 5.6], [-5.8, 3.4]];
    for (const [rx, rz] of roundSpots) {
      const rg = new THREE.Group();
      rg.position.set(rx, 0.25, rz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 8), trunkMat);
      tr.position.y = 0.45;
      tr.castShadow = true;
      const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), leafMat1);
      p1.position.set(0, 1.3, 0);
      p1.castShadow = true;
      const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), leafMat2);
      p2.position.set(0.35, 1.55, 0.25);
      rg.add(tr, p1, p2);
      group.add(rg);
    }

    // Selection Target Ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4c76a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-4.2, 0.3, 2.2);
    group.add(ring);
    this.targetRing = ring;

    this.buildLandmarks(group);
  }

  private buildLandmarks(group: THREE.Group): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    // 1. Emerald Village Composite Cozy Cottage (Foundation + Walls + Gable Roof + Chimney + Door + Lit Windows)
    const village = new THREE.Group();
    village.position.set(-4.2, 0.25, 2.2);
    village.userData['regionCode'] = 'emerald-village';
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.65), stoneMat);
    plinth.position.y = 0.09;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.05, 1.4), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }));
    wall.position.y = 0.7;
    wall.castShadow = true;
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x047857, flatShading: true });
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.65), roofMat);
    roofL.position.set(-0.46, 1.5, 0);
    roofL.rotation.z = 0.62;
    roofL.castShadow = true;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.65), roofMat);
    roofR.position.set(0.46, 1.5, 0);
    roofR.rotation.z = -0.62;
    roofR.castShadow = true;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 0.28), stoneMat);
    chimney.position.set(0.45, 1.75, -0.35);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.08), woodMat);
    door.position.set(-0.25, 0.48, 0.71);
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), this.windowMat!);
    win1.position.set(0.38, 0.72, 0.71);
    village.add(plinth, wall, roofL, roofR, chimney, door, win1);
    group.add(village);
    this.interactiveMeshes.push(village);

    // 2. Savings Forest Elder Tree (Layered Puffs + Golden Acorns)
    const forest = new THREE.Group();
    forest.position.set(-3.8, 0.25, -2.8);
    forest.userData['regionCode'] = 'savings-forest';
    const fTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.48, 1.5, 8), woodMat);
    fTrunk.position.y = 0.75;
    fTrunk.castShadow = true;
    const fMat1 = new THREE.MeshStandardMaterial({ color: 0x059669, flatShading: true });
    const fMat2 = new THREE.MeshStandardMaterial({ color: 0x34d399, flatShading: true });
    const fc1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), fMat1);
    fc1.position.set(0, 1.95, 0);
    fc1.castShadow = true;
    const fc2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), fMat2);
    fc2.position.set(0.55, 2.25, 0.35);
    const fc3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), fMat2);
    fc3.position.set(-0.55, 2.15, -0.3);
    const acornMat = new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xd97706, emissiveIntensity: 0.3 });
    const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), acornMat);
    a1.position.set(0.75, 1.45, 0.45);
    const a2 = a1.clone();
    a2.position.set(-0.65, 1.5, 0.4);
    forest.add(fTrunk, fc1, fc2, fc3, a1, a2);
    group.add(forest);
    this.interactiveMeshes.push(forest);

    // 3. Crystal Lake Sanctuary (Pedestal + Main Gem + Orbiting Shards)
    const lakeZone = new THREE.Group();
    lakeZone.position.set(0.5, 0.22, 1.8);
    lakeZone.userData['regionCode'] = 'crystal-lake';
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.45, 8), stoneMat);
    ped.position.y = 0.22;
    const cGroup = new THREE.Group();
    cGroup.position.y = 1.25;
    const gemMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 0.5, flatShading: true });
    const mainGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), gemMat);
    mainGem.scale.set(0.85, 1.35, 0.85);
    mainGem.castShadow = true;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), gemMat);
    shard.position.set(0.95, 0.1, 0);
    const shard2 = shard.clone();
    shard2.position.set(-0.95, -0.1, 0);
    cGroup.add(mainGem, shard, shard2);
    this.crystalGroup = cGroup;
    lakeZone.add(ped, cGroup);
    group.add(lakeZone);
    this.interactiveMeshes.push(lakeZone);

    // 4. Achievement Mountain (3 Clustered Peaks + Snow + Lighthouse)
    const mtn = new THREE.Group();
    mtn.position.set(0.2, 0.25, -4.4);
    mtn.userData['regionCode'] = 'achievement-mountain';
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true });
    const pMain = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.3, 7), rockMat);
    pMain.position.y = 1.65;
    pMain.castShadow = true;
    const pSide1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.1, 6), rockMat);
    pSide1.position.set(-1.35, 1.05, 0.55);
    const pSide2 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.9, 6), rockMat);
    pSide2.position.set(1.3, 0.95, 0.45);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.25, 7), snowMat);
    snow.position.y = 2.75;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xf4c76a, emissiveIntensity: 0.7 }));
    beacon.position.y = 3.55;
    mtn.add(pMain, pSide1, pSide2, snow, beacon);
    group.add(mtn);
    this.interactiveMeshes.push(mtn);

    // 5. Dream District Windmill (Stone Base + Tower + Balcony + Rotating 4-Sail Blades)
    const dream = new THREE.Group();
    dream.position.set(4.1, 0.25, -2.4);
    dream.userData['regionCode'] = 'dream-district';
    const dBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.4, 10), stoneMat);
    dBase.position.y = 0.2;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.85, 2.1, 10), new THREE.MeshStandardMaterial({ color: 0xfff9ed }));
    tower.position.y = 1.4;
    tower.castShadow = true;
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.1), this.windowMat!);
    dWin.position.set(0, 1.15, 0.74);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.95, 10), new THREE.MeshStandardMaterial({ color: 0x6366f1, flatShading: true }));
    cap.position.y = 2.9;
    const blades = new THREE.Group();
    blades.position.set(0, 2.05, 0.76);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (Math.PI / 2) * i;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.06), woodMat);
      spar.position.y = 0.6;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.82, 0.03), sailMat);
      cloth.position.set(0.18, 0.7, 0.02);
      arm.add(spar, cloth);
      blades.add(arm);
    }
    this.windmillBlades = blades;
    dream.add(dBase, tower, dWin, cap, blades);
    group.add(dream);
    this.interactiveMeshes.push(dream);

    // 6. Adventure Harbor (Planked Pier + Mooring Posts + Sailboat)
    const harbor = new THREE.Group();
    harbor.position.set(4.5, 0.25, 2.8);
    harbor.userData['regionCode'] = 'adventure-harbor';
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 1.1), woodMat);
    pier.position.y = 0.1;
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), woodMat);
    post1.position.set(-0.85, 0.3, 0.45);
    const post2 = post1.clone();
    post2.position.set(0.85, 0.3, 0.45);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.55), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    hull.position.set(0.15, 0.32, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.35, 6), woodMat);
    mast.position.set(0.15, 1.0, 0);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.15, 3), new THREE.MeshStandardMaterial({ color: 0x2dd4bf, flatShading: true }));
    sail.position.set(0.15, 1.05, 0);
    harbor.add(pier, post1, post2, hull, mast, sail);
    group.add(harbor);
    this.interactiveMeshes.push(harbor);

    // 7. Collectors' Garden (Stone Planter + Translucent Glass Dome + Blooms)
    const garden = new THREE.Group();
    garden.position.set(-1.6, 0.25, 4.6);
    garden.userData['regionCode'] = 'collectors-garden';
    const gBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.22, 0.22, 18), stoneMat);
    gBase.position.y = 0.11;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.55, roughness: 0.15 })
    );
    dome.position.y = 0.22;
    const bloom1 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf472b6 }));
    bloom1.position.set(-0.3, 0.42, 0.2);
    const bloom2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    bloom2.position.set(0.32, 0.4, -0.15);
    garden.add(gBase, dome, bloom1, bloom2);
    group.add(garden);
    this.interactiveMeshes.push(garden);

    // 8. Future Expansion Satellite Island + Golden Sky Pavilion
    const sat = new THREE.Group();
    sat.position.set(6.4, 3.2, -5.4);
    sat.userData['regionCode'] = 'future-expansion';
    const sBase = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.6, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, flatShading: true }));
    sBase.rotation.x = Math.PI;
    sBase.position.y = -0.8;
    const sTop = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0x0f766e }));
    const pavFloor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 1.2), stoneMat);
    pavFloor.position.y = 0.22;
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.75, 4), new THREE.MeshStandardMaterial({ color: 0xf4c76a, flatShading: true }));
    pavRoof.rotation.y = Math.PI / 4;
    pavRoof.position.y = 1.25;
    sat.add(sBase, sTop, pavFloor, pavRoof);
    for (const [px, pz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.75, 6), stoneMat);
      col.position.set(px, 0.65, pz);
      sat.add(col);
    }
    this.satelliteGroup = sat;
    group.add(sat);
    this.interactiveMeshes.push(sat);
  }

  private buildCompanion(scene: THREE.Scene): void {
    const g = new THREE.Group();
    g.position.copy(this.walkPos);
    g.userData['isCompanion'] = true;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.48 });
    this.companionBodyMat = bodyMat;
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff9ed, roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x062825, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), bodyMat);
    body.position.y = 0.42;
    body.castShadow = true;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), creamMat);
    belly.position.set(0, 0.4, 0.18);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 8), bodyMat);
    tail.position.set(0, 0.38, -0.45);
    tail.rotation.x = -0.9;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), bodyMat);
    head.position.y = 0.96;
    head.castShadow = true;

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), creamMat);
    snout.position.set(0, 0.89, 0.28);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), darkMat);
    eyeL.position.set(-0.14, 1.0, 0.3);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), bodyMat);
    earL.position.set(-0.22, 1.32, 0);
    const earR = earL.clone();
    earR.position.x = 0.22;

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.7;
    this.companionScarfMesh = scarf;

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 6, 14), new THREE.MeshStandardMaterial({ color: 0x34d399 }));
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 1.28;
    this.companionCrownMesh = crown;

    g.add(body, belly, tail, head, snout, eyeL, eyeR, earL, earR, scarf, crown);
    scene.add(g);
    this.companionGroup = g;
    this.interactiveMeshes.push(g);
    this.updateCompanionAppearance();
  }

  private updateCompanionAppearance(): void {
    if (this.companionBodyMat) {
      const color =
        this.companion?.skinCode === 'golden-meadow'
          ? 0xf4c76a
          : this.companion?.skinCode === 'aurora-spirit'
            ? 0x2dd4bf
            : 0x10b981;
      this.companionBodyMat.color.setHex(color);
    }
    if (this.companionScarfMesh) {
      this.companionScarfMesh.visible = this.companion?.accessoryCode === 'explorer-scarf';
    }
    if (this.companionCrownMesh) {
      this.companionCrownMesh.visible = this.companion?.accessoryCode === 'leaf-crown';
    }
  }

  private rebuildOrbs(): void {
    if (!this.scene) return;
    if (this.orbGroup) {
      this.scene.remove(this.orbGroup);
      this.orbGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
    const og = new THREE.Group();
    const orbGeo = new THREE.OctahedronGeometry(0.35);
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xf59e0b, emissiveIntensity: 0.7 });
    for (const c of this.collectibles) {
      if (!c.canDiscover) continue;
      const z = this.zones3D.find((item) => item.code === c.regionCode);
      if (!z) continue;
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.position.set(z.x + 0.85, z.y + 1.9, z.z + 0.65);
      m.userData['collectibleCode'] = c.code;
      og.add(m);
      this.interactiveMeshes.push(m);
    }
    this.orbGroup = og;
    this.scene.add(og);
  }

  private triggerBurst(): void {
    if (!this.scene) return;
    if (this.burstPoints) {
      this.scene.remove(this.burstPoints);
      this.burstPoints.geometry.dispose();
      (this.burstPoints.material as THREE.Material).dispose();
    }
    const count = 28;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = this.walkPos.x + (Math.random() - 0.5) * 1.6;
      pos[i * 3 + 1] = this.walkPos.y + 1.0 + Math.random() * 1.4;
      pos[i * 3 + 2] = this.walkPos.z + (Math.random() - 0.5) * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xf4c76a, size: 0.25 });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.burstPoints = pts;
    this.burstLife = 45;
  }

  private applyTimeOfDayLighting(): void {
    if (!this.sunLight || !this.hemiLight) return;
    if (this.timeOfDay === 'sunset') {
      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.intensity = 1.3;
      this.hemiLight.intensity = 0.7;
      if (this.windowMat) this.windowMat.emissiveIntensity = 0.9;
    } else if (this.timeOfDay === 'night') {
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.65;
      this.hemiLight.intensity = 0.45;
      if (this.windowMat) this.windowMat.emissiveIntensity = 1.4;
    } else {
      this.sunLight.color.setHex(0xfff7ed);
      this.sunLight.intensity = 1.45;
      this.hemiLight.intensity = 0.95;
      if (this.windowMat) this.windowMat.emissiveIntensity = 0.25;
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || this.destroyed || document.hidden) return;
    const loop = (t: number) => {
      if (this.destroyed || document.hidden) {
        this.rafId = null;
        return;
      }
      try {
        this.animate(t * 0.001);
        this.controls?.update();
        if (this.renderer && this.scene && this.camera) {
          this.renderer.render(this.scene, this.camera);
          this.updateOverlays();
        }
        this.rafId = requestAnimationFrame(loop);
      } catch (err: unknown) {
        this.stopLoop();
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างเรนเดอร์ 3D';
        this.ngZone.run(() => this.renderError.set(msg));
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private animate(sec: number): void {
    if (this.windmillBlades) this.windmillBlades.rotation.z = sec * 1.1;
    if (this.crystalGroup) {
      this.crystalGroup.rotation.y = sec * 0.85;
      this.crystalGroup.position.y = 1.25 + Math.sin(sec * 2.2) * 0.14;
    }
    if (this.satelliteGroup) this.satelliteGroup.position.y = 3.2 + Math.sin(sec * 1.4) * 0.2;
    if (this.orbGroup) {
      for (const c of this.orbGroup.children) c.rotation.y = sec * 1.8;
    }
    for (let i = 0; i < this.cloudGroups.length; i++) {
      const cg = this.cloudGroups[i];
      cg.position.x += 0.006 * (i + 1);
      if (cg.position.x > 16) cg.position.x = -16;
    }

    if (this.isWalking) {
      const dist = this.walkPos.distanceTo(this.walkTarget);
      if (dist < 0.08) {
        this.walkPos.copy(this.walkTarget);
        this.isWalking = false;
        this.compJump = 1;
        if (this.arrivalMsg) {
          this.showSpeech(this.arrivalMsg);
          this.arrivalMsg = null;
        }
      } else {
        this.walkPos.lerp(this.walkTarget, 0.075);
        this.companionGroup?.lookAt(this.walkTarget.x, this.walkPos.y, this.walkTarget.z);
      }
    }
    if (this.compJump > 0.01) this.compJump *= 0.88;
    else this.compJump = 0;

    if (this.companionGroup) {
      const walkHop = this.isWalking ? Math.abs(Math.sin(sec * 12)) * 0.28 : Math.sin(sec * 3) * 0.04;
      this.companionGroup.position.set(this.walkPos.x, this.walkPos.y + walkHop + this.compJump * 0.65, this.walkPos.z);
    }

    if (this.burstPoints && this.burstLife > 0) {
      this.burstLife--;
      this.burstPoints.position.y += 0.025;
      if (this.burstLife === 0 && this.scene) {
        this.scene.remove(this.burstPoints);
        this.burstPoints.geometry.dispose();
        (this.burstPoints.material as THREE.Material).dispose();
        this.burstPoints = null;
      }
    }
  }

  private updateOverlays(): void {
    const stage = this.stageRef?.nativeElement;
    if (!stage || !this.camera) return;
    const w = stage.clientWidth;
    const h = stage.clientHeight;

    const z = this.zones3D.find((item) => item.code === this.selectedCode);
    const reg = this.regions.find((r) => r.code === this.selectedCode);
    if (z && reg) {
      const v = new THREE.Vector3(z.x, z.y + 2.8, z.z).project(this.camera);
      const sx = Math.round((v.x * 0.5 + 0.5) * w);
      const sy = Math.round((-v.y * 0.5 + 0.5) * h);
      const cur = this.selectedBadge();
      if (!cur || Math.abs(cur.sx - sx) > 2 || Math.abs(cur.sy - sy) > 2 || cur.label !== reg.nameTh) {
        this.ngZone.run(() => this.selectedBadge.set({ label: reg.nameTh, sx, sy }));
      }
    }

    if (this.speechText && Date.now() < this.speechUntil && this.companionGroup) {
      const v = new THREE.Vector3(this.walkPos.x, this.walkPos.y + 1.9, this.walkPos.z).project(this.camera);
      const sx = Math.round((v.x * 0.5 + 0.5) * w);
      const sy = Math.round((-v.y * 0.5 + 0.5) * h);
      this.ngZone.run(() => this.speechBubble.set({ text: this.speechText!, sx, sy }));
    } else if (this.speechBubble()) {
      this.ngZone.run(() => this.speechBubble.set(null));
    }
  }

  private handleResize(): void {
    const stage = this.stageRef?.nativeElement;
    if (!stage || !this.renderer || !this.camera) return;
    const w = Math.max(300, stage.clientWidth);
    const h = Math.max(360, stage.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private disposeThree(): void {
    this.controls?.dispose();
    this.controls = null;
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
