import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  afterNextRender,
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

export type RoomModalType = 'quests' | 'collections' | 'companion' | 'achievements';

@Component({
  selector: 'app-world-island',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      #stageEl
      class="island-stage"
      [ngClass]="'tod-' + timeOfDay">

      @if (renderError(); as errMsg) {
        <div class="island-fallback">
          <div style="font-size:34px;">🏝️</div>
          <p class="fallback-title">ไม่สามารถแสดงผลฉาก 3D ได้ชั่วคราว</p>
          <p class="fallback-sub">{{ errMsg }}</p>
          <button type="button" (click)="retryRender()" class="fallback-btn">โหลดฉากใหม่</button>
        </div>
      } @else {
        <canvas #glCanvas class="gl-canvas" role="img" aria-label="ฉากเกาะลอยฟ้า 3D Spendly World"></canvas>

        <!-- Single Selected Zone Floating Badge or Speech Bubble (Direct DOM refs, zero Signal churn in rAF) -->
        <div class="overlay-layer">
          <div #badgeEl class="selected-badge" style="display:none;"></div>
          <div #speechEl class="comp-speech" style="display:none;"></div>
        </div>
      }

      <!-- House Interior Top Exit & Quick Room Bar -->
      @if (inHouse()) {
        <div class="house-bar" [class.embedded]="embedded" (pointerdown)="$event.stopPropagation()">
          <button type="button" (click)="exitHouse()" class="house-exit-btn">← ออกจากบ้าน</button>
          <div class="house-title-pill">🏠 บ้านมรกตแสนอบอุ่น</div>
        </div>

        <div class="room-quick-bar" [class.embedded]="embedded" (pointerdown)="$event.stopPropagation()">
          <button type="button" (click)="handleRoomAction('desk')" class="room-btn">📒 โต๊ะบัญชี</button>
          <button type="button" (click)="handleRoomAction('piggy')" class="room-btn">🐷 กระปุกออม</button>
          <button type="button" (click)="handleRoomAction('wardrobe')" class="room-btn">🧥 ตู้เสื้อผ้า</button>
          <button type="button" (click)="handleRoomAction('shelf')" class="room-btn">🏺 ชั้นสะสม</button>
        </div>
      }

      <!-- Camera Zoom / Reset Controls -->
      <div class="zoom-rack" (pointerdown)="$event.stopPropagation()">
        <button type="button" (click)="zoomIn()" aria-label="ซูมเข้า" class="zoom-btn">+</button>
        <button type="button" (click)="zoomOut()" aria-label="ซูมออก" class="zoom-btn">−</button>
        <button type="button" (click)="resetCamera()" aria-label="รีเซ็ตมุมกล้อง" class="zoom-btn zoom-reset">1:1</button>
      </div>

      <!-- Zone Detail Bottom Sheet / Game Card -->
      @if (!inHouse() && showInfoCard() && selectedRegion; as region) {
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
            @if (region.code === 'emerald-village') {
              <button type="button" (click)="enterHouse()" class="mini-action-btn gold">
                🏠 เข้าบ้าน
              </button>
            }
            @for (item of zoneDiscoverables(region.code); track item.code) {
              <button type="button" (click)="onDiscoverAction(item)" class="mini-action-btn gold">
                ✨ สำรวจเก็บ {{ item.nameTh }} (+45 XP)
              </button>
            }
            @if (region.isUnlocked) {
              <button type="button" (click)="openQuests.emit()" class="mini-action-btn">
                📜 ดูภารกิจ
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
    .gl-canvas{display:block;width:100%;height:100%;touch-action:none;outline:none;pointer-events:auto;position:relative;z-index:1}
    .overlay-layer{position:absolute;inset:0;pointer-events:none;z-index:15;overflow:hidden}
    .selected-badge,.comp-speech{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,.4)}
    .selected-badge{padding:4px 10px;border-radius:999px;background:rgba(16,185,129,.95);color:#062825;font-size:11px;border:1px solid #ECFDF5;max-width:144px;overflow:hidden;text-overflow:ellipsis}
    .comp-speech{padding:5px 10px;border-radius:12px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:10.5px;max-width:184px;overflow:hidden;text-overflow:ellipsis}
    .house-bar{position:absolute;top:58px;left:10px;right:10px;z-index:26;display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none}
    .house-bar.embedded{top:102px}
    .house-exit-btn{pointer-events:auto;padding:7px 12px;border-radius:12px;border:1px solid #6EE7B7;background:rgba(6,40,37,.92);color:#ECFDF5;font-size:12px;font-weight:800;cursor:pointer}
    .house-title-pill{padding:6px 12px;border-radius:999px;background:rgba(11,17,32,.85);border:1px solid rgba(244,199,106,.45);color:#FDE68A;font-size:11.5px;font-weight:800}
    .room-quick-bar{position:absolute;left:10px;right:10px;bottom:84px;z-index:25;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:auto}
    .room-quick-bar.embedded{bottom:calc(168px + env(safe-area-inset-bottom,0px))}
    .room-btn{padding:6px 10px;border-radius:12px;border:1px solid rgba(16,185,129,.45);background:rgba(11,17,32,.88);color:#ECFDF5;font-size:11px;font-weight:700;cursor:pointer}
    .island-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:linear-gradient(180deg,#0D4A42,#062825)}
    .fallback-title{margin:0;font-size:14px;font-weight:800;color:#ECFDF5}.fallback-sub{margin:0;font-size:12px;color:#A7F3D0;max-width:280px}
    .fallback-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .zoom-rack{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:20;display:flex;flex-direction:column;gap:5px;pointer-events:auto}
    .zoom-btn{width:32px;height:32px;border-radius:10px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.35);color:#ECFDF5;font-size:15px;font-weight:800;cursor:pointer}
    .zoom-reset{font-size:10px;color:#6EE7B7}
    .zone-popup-card{position:absolute;left:12px;right:12px;bottom:84px;max-width:420px;margin:0 auto;z-index:25;border-radius:18px;background:rgba(11,17,32,.93);border:1px solid rgba(16,185,129,.45);padding:12px;display:flex;flex-direction:column;gap:7px;pointer-events:auto}
    .zone-popup-card.embedded{bottom:calc(168px + env(safe-area-inset-bottom,0px))}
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
    .mini-action-btn{flex:1;min-width:115px;padding:7px 10px;border-radius:10px;border:1px solid rgba(16,185,129,.45);background:rgba(16,185,129,.16);color:#6EE7B7;font-size:11px;font-weight:800;cursor:pointer}
    .mini-action-btn.gold{border-color:#FDE68A;background:linear-gradient(90deg,#F4C76A,#F59E0B);color:#062825}
  `]
})
export class WorldIslandComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('glCanvas', { static: false }) canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('stageEl', { static: false }) stageRef?: ElementRef<HTMLDivElement>;
  @ViewChild('badgeEl', { static: false }) badgeRef?: ElementRef<HTMLDivElement>;
  @ViewChild('speechEl', { static: false }) speechRef?: ElementRef<HTMLDivElement>;

  private readonly ngZone = inject(NgZone);
  private readonly injector = inject(Injector);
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
  @Output() openRoomModal = new EventEmitter<RoomModalType>();

  readonly inHouse = signal(false);
  readonly showInfoCard = signal(false);
  readonly renderError = signal<string | null>(null);

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private resizeObs: ResizeObserver | null = null;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private postResizeTimer1: ReturnType<typeof setTimeout> | null = null;
  private postResizeTimer2: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private initialized = false;
  private reducedMotion = false;

  private sunLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private windowMat: THREE.MeshStandardMaterial | null = null;
  private islandGroup: THREE.Group | null = null;
  private roomGroup: THREE.Group | null = null;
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
  private interactiveMeshes: THREE.Object3D[] = [];
  private readonly walkPos = new THREE.Vector3(-2.4, 0.25, 3.8);
  private readonly walkTarget = new THREE.Vector3(-2.4, 0.25, 3.8);
  private isWalking = false;
  private compJump = 0;
  private arrivalMsg: string | null = null;
  private speechText: string | null = null;
  private speechUntil = 0;
  private downX = 0;
  private downY = 0;

  // Realistic Terrain Positions: Mountain back, Lake center-right, Harbor on water edge, Cottage front-left
  private readonly zones3D: Zone3D[] = [
    { code: 'emerald-village', x: -3.4, y: 0.25, z: 3.6 },
    { code: 'savings-forest', x: -4.8, y: 0.25, z: -2.5 },
    { code: 'crystal-lake', x: 0.8, y: 0.22, z: 1.6 },
    { code: 'achievement-mountain', x: -0.5, y: 0.25, z: -5.2 },
    { code: 'dream-district', x: 4.2, y: 0.25, z: -2.4 },
    { code: 'adventure-harbor', x: 2.6, y: 0.24, z: 2.2 },
    { code: 'collectors-garden', x: -1.8, y: 0.25, z: 5.4 },
    { code: 'future-expansion', x: 6.4, y: 3.3, z: -5.4 }
  ];

  private readonly boundPointerDown = (ev: PointerEvent) => this.onPointerDown(ev);
  private readonly boundPointerUp = (ev: PointerEvent) => this.onPointerUp(ev);

  private readonly onVisibilityChange = () => {
    if (document.hidden) this.stopLoop();
    else if (!this.destroyed && !this.renderError()) this.startLoop();
  };

  ngAfterViewInit(): void {
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const stage = this.stageRef?.nativeElement;
    this.ngZone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      if (stage) {
        stage.addEventListener('pointerdown', this.boundPointerDown, { passive: true });
        stage.addEventListener('pointerup', this.boundPointerUp, { passive: true });
      }
      this.initTimer = setTimeout(() => this.initThree(), 0);
    });
    afterNextRender(
      () => {
        this.ngZone.runOutsideAngular(() => {
          this.handleResize();
          if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
          }
        });
      },
      { injector: this.injector }
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['timeOfDay']) this.applyTimeOfDayLighting();
    if (changes['companion']) this.updateCompanionAppearance();
    if (changes['collectibles'] && !this.inHouse()) this.rebuildOrbs();
    if (changes['selectedCode'] && !changes['selectedCode'].firstChange && !this.inHouse()) {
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
    if (this.initTimer) clearTimeout(this.initTimer);
    if (this.postResizeTimer1) clearTimeout(this.postResizeTimer1);
    if (this.postResizeTimer2) clearTimeout(this.postResizeTimer2);
    if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    this.resizeObs?.disconnect();
    const stage = this.stageRef?.nativeElement;
    if (stage) {
      stage.removeEventListener('pointerdown', this.boundPointerDown);
      stage.removeEventListener('pointerup', this.boundPointerUp);
    }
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

  enterHouse(): void {
    if (!this.scene || !this.camera || !this.controls) return;
    this.sfx.playCardOpen();
    this.showInfoCard.set(false);
    this.inHouse.set(true);
    this.clearIslandGroup();
    this.buildHouseInterior(this.scene);
    this.walkPos.set(0, 0.12, 1.4);
    this.walkTarget.set(0, 0.12, 1.4);
    this.isWalking = false;
    this.camera.position.set(6.5, 6.8, 7.5);
    this.controls.target.set(0, 0.9, 0);
    this.controls.update();
    this.showSpeech('ยินดีต้อนรับเข้าสู่บ้านมรกต! 🏠');
  }

  exitHouse(): void {
    if (!this.scene || !this.camera || !this.controls) return;
    this.sfx.playTap();
    this.inHouse.set(false);
    this.clearRoomGroup();
    this.buildIsland(this.scene);
    this.buildClouds(this.scene);
    this.rebuildOrbs();
    this.walkPos.set(-2.4, 0.25, 3.8);
    this.walkTarget.set(-2.4, 0.25, 3.8);
    this.isWalking = false;
    this.resetCamera();
    this.showSpeech('กลับมาสูดอากาศบนเกาะกันเถอะ 🌿');
  }

  handleRoomAction(action: string): void {
    this.sfx.playCardOpen();
    this.compJump = 1;
    switch (action) {
      case 'desk':
        this.showSpeech('เปิดโต๊ะสมุดบัญชีและภารกิจประจำวัน! 📒');
        this.openRoomModal.emit('quests');
        break;
      case 'piggy':
        this.showSpeech('ตรวจดูความสำเร็จการออมของเรา! 🐷');
        this.openRoomModal.emit('achievements');
        break;
      case 'wardrobe':
        this.showSpeech('มาเลือกชุดใหม่กันเถอะ! 🧥');
        this.openRoomModal.emit('companion');
        break;
      default:
        this.showSpeech('ชมของสะสมในสมุดบันทึก! 🏺');
        this.openRoomModal.emit('collections');
        break;
    }
  }

  zoomIn(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.multiplyScalar(0.84);
    if (dir.length() >= 6) this.camera.position.copy(this.controls.target).add(dir);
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
    if (this.inHouse()) {
      this.camera.position.set(6.5, 6.8, 7.5);
      this.controls.target.set(0, 0.9, 0);
    } else {
      this.camera.position.set(11.5, 10.2, 13.5);
      this.controls.target.set(0, 0.6, 0);
    }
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
        this.showSpeech(this.inHouse() ? 'แตะเฟอร์นิเจอร์ในห้องเพื่อใช้งานได้เลย!' : 'สวัสดี! แตะพื้นเพื่อให้ฉันเดินสำรวจได้นะ 🌿');
        return;
      }
      if (obj.userData['roomAction']) {
        const action = String(obj.userData['roomAction']);
        this.ngZone.run(() => this.handleRoomAction(action));
        return;
      }
      if (obj.userData['collectibleCode']) {
        const code = String(obj.userData['collectibleCode']);
        const item = this.collectibles.find((c) => c.code === code);
        if (item) this.ngZone.run(() => this.onDiscoverAction(item));
        return;
      }
      if (obj.userData['regionCode']) {
        const code = String(obj.userData['regionCode']);
        this.ngZone.run(() => this.focusZone(code, true));
        return;
      }
      obj = obj.parent;
    }

    if (hits[0].object === this.grassMesh && !this.inHouse()) {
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
    if (this.destroyed || this.initialized) return;
    try {
      const canvas = this.canvasRef?.nativeElement;
      const stage = this.stageRef?.nativeElement;
      if (!canvas || !stage) {
        this.initTimer = setTimeout(() => this.initThree(), 40);
        return;
      }
      this.initialized = true;

      const w = Math.max(300, stage.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390));
      const h = Math.max(360, stage.clientHeight || (typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.72) : 540));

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
      controls.minDistance = 6;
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

      this.handleResize();
      requestAnimationFrame(() => this.handleResize());
      this.postResizeTimer1 = setTimeout(() => {
        this.handleResize();
        try { window.dispatchEvent(new Event('resize')); } catch {}
      }, 100);
      this.postResizeTimer2 = setTimeout(() => {
        this.handleResize();
      }, 300);

      if (this.reducedMotion) renderer.render(scene, camera);
      else this.startLoop();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเริ่มต้น WebGL 3D ได้';
      this.ngZone.run(() => this.renderError.set(msg));
    }
  }

  private disposeGroupObjects(g: THREE.Group | null): void {
    if (!g || !this.scene) return;
    this.scene.remove(g);
    g.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
  }

  private clearIslandGroup(): void {
    this.disposeGroupObjects(this.islandGroup);
    this.islandGroup = null;
    this.windmillBlades = null;
    this.crystalGroup = null;
    this.satelliteGroup = null;
    this.targetRing = null;
    this.grassMesh = null;
    for (const c of this.cloudGroups) this.disposeGroupObjects(c);
    this.cloudGroups.length = 0;
    this.disposeGroupObjects(this.orbGroup);
    this.orbGroup = null;
    this.interactiveMeshes = this.companionGroup ? [this.companionGroup] : [];
  }

  private clearRoomGroup(): void {
    this.disposeGroupObjects(this.roomGroup);
    this.roomGroup = null;
    this.interactiveMeshes = this.companionGroup ? [this.companionGroup] : [];
  }

  private buildHouseInterior(scene: THREE.Scene): void {
    const room = new THREE.Group();
    this.roomGroup = room;
    scene.add(room);

    // Warm Wooden Plank Floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.24, 6.8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 })
    );
    floor.receiveShadow = true;
    room.add(floor);

    // Cozy Emerald Center Rug
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.7, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.9 })
    );
    rug.position.set(0, 0.14, 0.4);
    rug.receiveShadow = true;
    room.add(rug);

    // Back & Left Cozy Cream Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 0.22), wallMat);
    backWall.position.set(0, 1.8, -3.3);
    backWall.receiveShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 6.8), wallMat);
    leftWall.position.set(-3.3, 1.8, 0);
    leftWall.receiveShadow = true;

    // Sunlit Window on Back Wall
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.08), this.windowMat!);
    win.position.set(0, 2.0, -3.18);
    room.add(backWall, leftWall, win);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });

    // 1. Desk (โต๊ะสมุดบัญชี -> Quests)
    const desk = new THREE.Group();
    desk.position.set(-1.9, 0.12, -2.1);
    desk.userData['roomAction'] = 'desk';
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.95), woodMat);
    dTop.position.y = 0.82;
    dTop.castShadow = true;
    const dLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.85), woodMat);
    dLeg1.position.set(-0.72, 0.41, 0);
    const dLeg2 = dLeg1.clone();
    dLeg2.position.x = 0.72;
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.35), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
    book.position.set(0, 0.93, 0);
    desk.add(dTop, dLeg1, dLeg2, book);
    room.add(desk);
    this.interactiveMeshes.push(desk);

    // 2. Emerald Piggy Bank (กระปุกออมสิน -> Achievements)
    const piggy = new THREE.Group();
    piggy.position.set(1.8, 0.12, 1.4);
    piggy.userData['roomAction'] = 'piggy';
    const pMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.35 });
    const pBody = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), pMat);
    pBody.scale.set(1.2, 0.95, 0.95);
    pBody.position.y = 0.48;
    pBody.castShadow = true;
    const pSnout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.15, 10), pMat);
    pSnout.rotation.z = Math.PI / 2;
    pSnout.position.set(0.5, 0.46, 0);
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    coin.rotation.x = Math.PI / 2;
    coin.position.set(0, 0.94, 0);
    piggy.add(pBody, pSnout, coin);
    room.add(piggy);
    this.interactiveMeshes.push(piggy);

    // 3. Wardrobe (ตู้เสื้อผ้า -> Companion)
    const wardrobe = new THREE.Group();
    wardrobe.position.set(-2.4, 0.12, 1.2);
    wardrobe.userData['roomAction'] = 'wardrobe';
    const wBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.0, 1.3), woodMat);
    wBox.position.y = 1.0;
    wBox.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    knob.position.set(0.5, 1.05, 0.18);
    wardrobe.add(wBox, knob);
    room.add(wardrobe);
    this.interactiveMeshes.push(wardrobe);

    // 4. Display Shelf (ชั้นวางของสะสม -> Collections)
    const shelf = new THREE.Group();
    shelf.position.set(2.1, 0.12, -2.2);
    shelf.userData['roomAction'] = 'shelf';
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.65, 0.55), woodMat);
    sFrame.position.y = 0.82;
    sFrame.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 0.4 }));
    gem.position.set(-0.28, 1.75, 0);
    const trophy = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    trophy.position.set(0.28, 1.75, 0);
    shelf.add(sFrame, gem, trophy);
    room.add(shelf);
    this.interactiveMeshes.push(shelf);
  }

  private buildClouds(scene: THREE.Scene): void {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9, transparent: true, opacity: 0.88 });
    const puffGeo = new THREE.DodecahedronGeometry(0.9, 1);
    const spots = [[-8, 6.4, -6], [4, 7.2, -9], [-3, 5.8, 7]];
    for (const [cx, cy, cz] of spots) {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.position.set(0.85, -0.15, 0.2);
      p2.scale.setScalar(0.75);
      const p3 = new THREE.Mesh(puffGeo, cloudMat);
      p3.position.set(-0.8, -0.18, -0.1);
      p3.scale.setScalar(0.7);
      cg.add(p1, p2, p3);
      scene.add(cg);
      this.cloudGroups.push(cg);
    }
  }

  private buildIsland(scene: THREE.Scene): void {
    const group = new THREE.Group();
    this.islandGroup = group;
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

    // Soil Rim & Grass Plateau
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

    // Cobblestone Path leading directly to the front Cottage Door
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 });
    const stoneGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.08, 8);
    const pathCoords = [
      [-3.4, 4.9], [-2.8, 5.1], [-2.0, 5.2], [-1.0, 5.1], [-0.1, 5.2], [1.8, 4.9], [2.8, 4.0], [3.6, 1.4], [4.0, -0.8]
    ];
    for (const [px, pz] of pathCoords) {
      const st = new THREE.Mesh(stoneGeo, stoneMat);
      st.position.set(px, 0.25, pz);
      st.receiveShadow = true;
      group.add(st);
    }

    // Crystal Lake + Stream Channel + Waterfall
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.15 });
    const lakeRim = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.16, 8, 28), new THREE.MeshStandardMaterial({ color: 0x94a3b8, flatShading: true }));
    lakeRim.rotation.x = Math.PI / 2;
    lakeRim.position.set(0.8, 0.26, 1.6);
    group.add(lakeRim);

    const lake = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.12, 26), waterMat);
    lake.position.set(0.8, 0.24, 1.6);
    group.add(lake);

    const stream = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 5.2), waterMat);
    stream.position.set(0.8, 0.25, 6.4);
    group.add(stream);

    const wf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.6, 0.28), waterMat);
    wf.position.set(0.8, -2.0, 8.95);
    group.add(wf);

    // Wooden Bridge spanning directly OVER the Water Stream!
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.25), woodMat);
    deck.position.set(0.8, 0.42, 5.2);
    deck.castShadow = true;
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.08), woodMat);
    rail1.position.set(0.8, 0.72, 4.62);
    const rail2 = rail1.clone();
    rail2.position.z = 5.78;
    group.add(deck, rail1, rail2);

    // Tall Multi-Tier Pine Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x059669, flatShading: true });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x34d399, flatShading: true });
    const pineSpots = [[-6.4, 0.5], [-5.8, -4.4], [6.0, -0.2], [-3.4, -5.6]];
    for (const [tx, tz] of pineSpots) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0.25, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.95, 8), trunkMat);
      trunk.position.y = 0.48;
      trunk.castShadow = true;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.5, 8), leafMat1);
      c1.position.y = 1.4;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.2, 8), leafMat2);
      c2.position.y = 2.15;
      c2.castShadow = true;
      const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 8), leafMat2);
      c3.position.y = 2.8;
      tg.add(trunk, c1, c2, c3);
      group.add(tg);
    }

    // Selection Target Ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.12, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4c76a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-3.4, 0.3, 3.6);
    group.add(ring);
    this.targetRing = ring;

    this.buildLandmarks(group);
  }

  private buildLandmarks(group: THREE.Group): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    // 1. Emerald Village Cottage (Cozy Scale 0.72, Front-Left with Cobblestone Entry)
    const village = new THREE.Group();
    village.position.set(-3.4, 0.25, 3.6);
    village.scale.setScalar(0.72);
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

    // 2. Savings Forest Elder Tree (Large & Lush behind Cottage)
    const forest = new THREE.Group();
    forest.position.set(-4.8, 0.25, -2.5);
    forest.userData['regionCode'] = 'savings-forest';
    const fTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 1.6, 8), woodMat);
    fTrunk.position.y = 0.8;
    fTrunk.castShadow = true;
    const fMat1 = new THREE.MeshStandardMaterial({ color: 0x059669, flatShading: true });
    const fMat2 = new THREE.MeshStandardMaterial({ color: 0x34d399, flatShading: true });
    const fc1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2, 1), fMat1);
    fc1.position.set(0, 2.05, 0);
    fc1.castShadow = true;
    const fc2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 1), fMat2);
    fc2.position.set(0.55, 2.35, 0.35);
    const fc3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 1), fMat2);
    fc3.position.set(-0.55, 2.25, -0.3);
    const acornMat = new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xd97706, emissiveIntensity: 0.3 });
    const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), acornMat);
    a1.position.set(0.75, 1.55, 0.45);
    forest.add(fTrunk, fc1, fc2, fc3, a1);
    group.add(forest);
    this.interactiveMeshes.push(forest);

    // 3. Crystal Lake Sanctuary (Center-Right Water)
    const lakeZone = new THREE.Group();
    lakeZone.position.set(0.8, 0.22, 1.6);
    lakeZone.userData['regionCode'] = 'crystal-lake';
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.65, 0.4, 8), stoneMat);
    ped.position.y = 0.2;
    const cGroup = new THREE.Group();
    cGroup.position.y = 1.1;
    const gemMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x0891b2, emissiveIntensity: 0.5, flatShading: true });
    const mainGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), gemMat);
    mainGem.scale.set(0.85, 1.35, 0.85);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), gemMat);
    shard.position.set(0.8, 0.1, 0);
    cGroup.add(mainGem, shard);
    this.crystalGroup = cGroup;
    lakeZone.add(ped, cGroup);
    group.add(lakeZone);
    this.interactiveMeshes.push(lakeZone);

    // 4. Achievement Mountain (Tallest Backdrop at Back-Center)
    const mtn = new THREE.Group();
    mtn.position.set(-0.5, 0.25, -5.2);
    mtn.scale.setScalar(1.28);
    mtn.userData['regionCode'] = 'achievement-mountain';
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x475569, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true });
    const pMain = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.4, 7), rockMat);
    pMain.position.y = 1.7;
    pMain.castShadow = true;
    const pSide1 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 6), rockMat);
    pSide1.position.set(-1.35, 1.1, 0.55);
    const pSide2 = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.0, 6), rockMat);
    pSide2.position.set(1.3, 1.0, 0.45);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.25, 7), snowMat);
    snow.position.y = 2.82;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xf4c76a, emissiveIntensity: 0.7 }));
    beacon.position.y = 3.6;
    mtn.add(pMain, pSide1, pSide2, snow, beacon);
    group.add(mtn);
    this.interactiveMeshes.push(mtn);

    // 5. Dream District Windmill (Smaller Cozy Scale 0.78)
    const dream = new THREE.Group();
    dream.position.set(4.2, 0.25, -2.4);
    dream.scale.setScalar(0.78);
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

    // 6. Adventure Harbor (Right on Crystal Lake Shoreline -> Sailboat floats on Water!)
    const harbor = new THREE.Group();
    harbor.position.set(2.6, 0.24, 2.2);
    harbor.scale.setScalar(0.75);
    harbor.userData['regionCode'] = 'adventure-harbor';
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.0), woodMat);
    pier.position.set(0.45, 0.1, 0);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), woodMat);
    post1.position.set(-0.35, 0.3, 0.42);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 0.52), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    hull.position.set(-0.85, 0.2, -0.35);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 6), woodMat);
    mast.position.set(-0.85, 0.85, -0.35);
    const sail = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.05, 3), new THREE.MeshStandardMaterial({ color: 0x2dd4bf, flatShading: true }));
    sail.position.set(-0.85, 0.92, -0.35);
    harbor.add(pier, post1, hull, mast, sail);
    group.add(harbor);
    this.interactiveMeshes.push(harbor);

    // 7. Collectors' Garden (Cozy Scale 0.78)
    const garden = new THREE.Group();
    garden.position.set(-1.8, 0.25, 5.4);
    garden.scale.setScalar(0.78);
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
    garden.add(gBase, dome, bloom1);
    group.add(garden);
    this.interactiveMeshes.push(garden);

    // 8. Future Expansion Satellite Island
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

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), bodyMat);
    body.position.y = 0.38;
    body.castShadow = true;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), creamMat);
    belly.position.set(0, 0.36, 0.16);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8), bodyMat);
    tail.position.set(0, 0.34, -0.4);
    tail.rotation.x = -0.9;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14), bodyMat);
    head.position.y = 0.88;
    head.castShadow = true;

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), creamMat);
    snout.position.set(0, 0.82, 0.25);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), darkMat);
    eyeL.position.set(-0.13, 0.92, 0.27);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.13;

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 6), bodyMat);
    earL.position.set(-0.2, 1.22, 0);
    const earR = earL.clone();
    earR.position.x = 0.2;

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.65;
    this.companionScarfMesh = scarf;

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), new THREE.MeshStandardMaterial({ color: 0x34d399 }));
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 1.18;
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
    if (this.companionScarfMesh) this.companionScarfMesh.visible = this.companion?.accessoryCode === 'explorer-scarf';
    if (this.companionCrownMesh) this.companionCrownMesh.visible = this.companion?.accessoryCode === 'leaf-crown';
  }

  private rebuildOrbs(): void {
    if (!this.scene || this.inHouse()) return;
    this.disposeGroupObjects(this.orbGroup);
    const og = new THREE.Group();
    const orbGeo = new THREE.OctahedronGeometry(0.32);
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xf59e0b, emissiveIntensity: 0.7 });
    for (const c of this.collectibles) {
      if (!c.canDiscover) continue;
      const z = this.zones3D.find((item) => item.code === c.regionCode);
      if (!z) continue;
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.position.set(z.x + 0.75, z.y + 1.8, z.z + 0.6);
      m.userData['collectibleCode'] = c.code;
      og.add(m);
      this.interactiveMeshes.push(m);
    }
    this.orbGroup = og;
    this.scene.add(og);
  }

  private triggerBurst(): void {
    if (!this.scene) return;
    this.disposeGroupObjects(this.burstPoints as unknown as THREE.Group);
    if (this.burstPoints) this.scene.remove(this.burstPoints);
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
      this.crystalGroup.position.y = 1.1 + Math.sin(sec * 2.2) * 0.14;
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

    const badgeEl = this.badgeRef?.nativeElement;
    if (badgeEl) {
      if (this.inHouse()) {
        badgeEl.style.display = 'none';
      } else {
        const z = this.zones3D.find((item) => item.code === this.selectedCode);
        const reg = this.regions.find((r) => r.code === this.selectedCode);
        if (z && reg) {
          const v = new THREE.Vector3(z.x, z.y + 2.6, z.z).project(this.camera);
          const sx = Math.round((v.x * 0.5 + 0.5) * w);
          const sy = Math.round((-v.y * 0.5 + 0.5) * h);
          const cx = Math.max(76, Math.min(Math.max(76, w - 76), sx));
          const cy = Math.max(124, Math.min(Math.max(124, h - 170), sy));
          badgeEl.style.display = 'block';
          badgeEl.style.left = `clamp(76px, ${cx}px, calc(100% - 76px))`;
          badgeEl.style.top = `${cy}px`;
          if (badgeEl.textContent !== reg.nameTh) badgeEl.textContent = reg.nameTh;
        } else {
          badgeEl.style.display = 'none';
        }
      }
    }

    const speechEl = this.speechRef?.nativeElement;
    if (speechEl) {
      if (this.speechText && Date.now() < this.speechUntil && this.companionGroup) {
        const v = new THREE.Vector3(this.walkPos.x, this.walkPos.y + 1.85, this.walkPos.z).project(this.camera);
        const sx = Math.round((v.x * 0.5 + 0.5) * w);
        const sy = Math.round((-v.y * 0.5 + 0.5) * h);
        const cx = Math.max(96, Math.min(Math.max(96, w - 96), sx));
        const cy = Math.max(124, Math.min(Math.max(124, h - 180), sy));
        speechEl.style.display = 'block';
        speechEl.style.left = `clamp(96px, ${cx}px, calc(100% - 96px))`;
        speechEl.style.top = `${cy}px`;
        if (speechEl.textContent !== this.speechText) speechEl.textContent = this.speechText;
      } else {
        speechEl.style.display = 'none';
      }
    }
  }

  private handleResize(): void {
    const stage = this.stageRef?.nativeElement;
    if (!stage || !this.renderer || !this.camera) return;
    const w = Math.max(300, stage.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390));
    const h = Math.max(360, stage.clientHeight || (typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.72) : 540));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.controls?.update();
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
