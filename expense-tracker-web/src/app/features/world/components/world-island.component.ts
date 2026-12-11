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
  QueryList,
  SimpleChanges,
  ViewChild,
  ViewChildren,
  afterNextRender,
  inject,
  isDevMode,
  signal
} from '@angular/core';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { WorldCollectible, WorldCompanion, WorldQuest, WorldRegion } from '../models/world.models';
import { WorldSfxService } from '../services/world-sfx.service';
import { CharacterAnimController, GlbLoaderService } from '../services/glb-loader.service';

interface Zone3D {
  code: string;
  x: number;
  y: number;
  z: number;
}

const WORLD_HEIGHTS = {
  player: 1.0,
  fox: 0.5,
  villager: 1.0,
  bush: 0.72,
  bushLarge: 0.9,
  flowers: 0.6,
  rockMin: 0.55,
  rockMax: 1.15,
  fence: 0.8,
  prop: 0.65,
  well: 1.2,
  houseA: 3.2,
  houseB: 3.4,
  market: 3.5,
  treeSmall: 4.3,
  treeMed: 5.1,
  treeTall: 5.8,
  windmill: 7.6,
  tower: 9.0,
  hillA: 9.0,
  hillB: 7.5,
  mountainCenter: 37.0,
  mountainSideA: 28.0,
  mountainSideB: 26.0,
  mountainBack: 25.0,
  fountain: 2.2
} as const;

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

        <!-- Single Selected Zone Floating Badge, Quest ! Markers & Speech Bubble -->
        <div class="overlay-layer">
          <div #badgeEl class="selected-badge" style="display:none;"></div>
          <div #speechEl class="comp-speech" style="display:none;"></div>
          @for (z of zones3D; track z.code) {
            <button
              #questMarkerEl
              type="button"
              class="quest-exclaim"
              style="display:none;"
              [attr.data-zone]="z.code"
              [attr.aria-label]="'เปิดภารกิจโซน ' + z.code"
              (pointerdown)="$event.stopPropagation()"
              (click)="onQuestMarkerClick(z.code)">!</button>
          }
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

      <!-- Dev-only Before/After Lighting & Model Toggles -->
      @if (isDev && !photoMode) {
        <div class="debug-bar" (pointerdown)="$event.stopPropagation()">
          <button type="button" class="gfx-debug-btn" (click)="toggleRenderPreset()">
            {{ useNewLighting() ? '✨ กราฟิกใหม่' : '🕰️ กราฟิกเดิม' }} • T{{ autoTier() }} • {{ fpsDisplay() }} FPS • {{ drawCalls() }} DC
          </button>
          <button type="button" class="gfx-debug-btn model-debug-btn" (click)="toggleModelPreset()">
            {{ useGlbTrees() ? '🌲 โมเดลใหม่' : '🌳 โมเดลเดิม' }}
          </button>
        </div>
      }

      <!-- Camera Zoom / Reset Controls -->
      @if (!photoMode) {
        <div class="zoom-rack" (pointerdown)="$event.stopPropagation()">
          <button type="button" (click)="zoomIn()" aria-label="ซูมเข้า" class="zoom-btn">+</button>
          <button type="button" (click)="zoomOut()" aria-label="ซูมออก" class="zoom-btn">−</button>
          <button type="button" (click)="resetCamera()" aria-label="รีเซ็ตมุมกล้อง" class="zoom-btn zoom-reset">1:1</button>
        </div>
      }

      <!-- Zone Detail Bottom Sheet / Game Card -->
      @if (!photoMode && !inHouse() && showInfoCard() && selectedRegion; as region) {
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

          <div class="zone-quests-box">
            <div class="zone-quests-head">📜 ภารกิจประจำจุดนี้</div>
            @for (q of zoneQuests(region.code); track q.code) {
              <div class="zone-quest-row">
                <div style="min-width:0;flex:1;">
                  <div class="zq-title">{{ q.titleTh }}</div>
                  <div class="zq-sub">{{ q.currentProgress }}/{{ q.targetProgress }} • +{{ q.xpReward }} XP</div>
                </div>
                @if (q.canClaim) {
                  <button type="button" (click)="claimQuest.emit(q.code)" class="zq-claim-btn">รับ +{{ q.xpReward }}</button>
                } @else if (q.isClaimed) {
                  <span class="zq-done">สำเร็จแล้ว ✓</span>
                } @else {
                  <span class="zq-prog">กำลังทำ</span>
                }
              </div>
            }
          </div>

          <div class="zone-actions">
            @if (region.code === 'emerald-village') {
              <button type="button" (click)="enterHouse()" class="mini-action-btn gold">
                🏠 เข้าบ้าน
              </button>
            }
            @if (region.code === 'crystal-lake') {
              <button type="button" (click)="playMiniActivity('fish')" class="mini-action-btn gold">
                🎣 ตกปลาพักผ่อน
              </button>
            }
            @if (region.code === 'collectors-garden') {
              <button type="button" (click)="playMiniActivity('garden')" class="mini-action-btn gold">
                🌱 รดน้ำดอกไม้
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
    .island-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;background:linear-gradient(180deg,#38bdf8 0%,#7dd3fc 52%,#a7f3d0 100%);transition:background .6s}
    .island-stage.tod-sunset{background:linear-gradient(180deg,#3B1654 0%,#B44318 55%,#062825 100%)}
    .island-stage.tod-night{background:linear-gradient(180deg,#050918 0%,#0E2244 60%,#062825 100%)}
    .gl-canvas{display:block;width:100%;height:100%;touch-action:none;outline:none;pointer-events:auto;position:relative;z-index:1}
    .overlay-layer{position:absolute;inset:0;pointer-events:none;z-index:15;overflow:hidden}
    .selected-badge,.comp-speech{position:absolute;transform:translate(-50%,-100%);white-space:nowrap;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,.4)}
    .selected-badge{padding:4px 10px;border-radius:999px;background:rgba(16,185,129,.95);color:#062825;font-size:11px;border:1px solid #ECFDF5;max-width:144px;overflow:hidden;text-overflow:ellipsis}
    .comp-speech{padding:5px 10px;border-radius:12px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:10.5px;max-width:184px;overflow:hidden;text-overflow:ellipsis}
    .quest-exclaim{pointer-events:auto;position:absolute;transform:translate(-50%,-100%);width:26px;height:26px;border-radius:999px;border:2px solid #FFFBEB;background:linear-gradient(135deg,#FBBF24,#F59E0B);color:#062825;font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(245,158,11,.65);animation:questBounce 1.2s ease-in-out infinite}
    @keyframes questBounce{0%,100%{margin-top:0}50%{margin-top:-6px}}
    .house-bar{position:absolute;top:58px;left:10px;right:10px;z-index:26;display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none}
    .house-bar.embedded{top:102px}
    .house-exit-btn{pointer-events:auto;padding:7px 12px;border-radius:12px;border:1px solid #6EE7B7;background:rgba(6,40,37,.92);color:#ECFDF5;font-size:12px;font-weight:800;cursor:pointer}
    .house-title-pill{padding:6px 12px;border-radius:999px;background:rgba(11,17,32,.85);border:1px solid rgba(244,199,106,.45);color:#FDE68A;font-size:11.5px;font-weight:800}
    .room-quick-bar{position:absolute;left:10px;right:10px;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:25;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:auto}
    .room-btn{padding:6px 10px;border-radius:12px;border:1px solid rgba(16,185,129,.45);background:rgba(11,17,32,.88);color:#ECFDF5;font-size:11px;font-weight:700;cursor:pointer}
    .island-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:linear-gradient(180deg,#0D4A42,#062825)}
    .fallback-title{margin:0;font-size:14px;font-weight:800;color:#ECFDF5}.fallback-sub{margin:0;font-size:12px;color:#A7F3D0;max-width:280px}
    .fallback-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .zoom-rack{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:20;display:flex;flex-direction:column;gap:5px;pointer-events:auto}
    .zoom-btn{width:32px;height:32px;border-radius:10px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.35);color:#ECFDF5;font-size:15px;font-weight:800;cursor:pointer}
    .zoom-reset{font-size:10px;color:#6EE7B7}
    .debug-bar{position:absolute;left:10px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:32;display:flex;flex-wrap:wrap;gap:6px}
    .gfx-debug-btn{padding:5px 10px;border-radius:999px;border:1px solid rgba(191,228,255,.45);background:rgba(11,17,32,.82);color:#E0F2FE;font-size:10.5px;font-weight:700;cursor:pointer;backdrop-filter:blur(8px)}
    .zone-popup-card{position:absolute;left:12px;right:12px;bottom:calc(88px + env(safe-area-inset-bottom,0px));max-width:420px;margin:0 auto;z-index:25;border-radius:18px;background:rgba(11,17,32,.93);border:1px solid rgba(16,185,129,.45);padding:12px;display:flex;flex-direction:column;gap:7px;pointer-events:auto}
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
    .zone-quests-box{background:rgba(15,23,42,.88);border:1px solid #1E293B;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;max-height:140px;overflow-y:auto}
    .zone-quests-head{font-size:11px;font-weight:800;color:#FDE68A}
    .zone-quest-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;border-top:1px solid rgba(148,163,184,.14)}
    .zq-title{font-size:11.5px;font-weight:700;color:#F1F5F9}.zq-sub{font-size:10px;color:#94A3B8}
    .zq-claim-btn{padding:4px 10px;border-radius:999px;border:0;background:linear-gradient(90deg,#34D399,#F4C76A);color:#062825;font-size:10.5px;font-weight:900;cursor:pointer;flex-shrink:0}
    .zq-done{font-size:10px;font-weight:700;color:#6EE7B7;flex-shrink:0}.zq-prog{font-size:10px;color:#94A3B8;flex-shrink:0}
    .mini-action-btn{flex:1;min-width:115px;padding:7px 10px;border-radius:10px;border:1px solid rgba(16,185,129,.45);background:rgba(16,185,129,.16);color:#6EE7B7;font-size:11px;font-weight:800;cursor:pointer}
    .mini-action-btn.gold{border-color:#FDE68A;background:linear-gradient(90deg,#F4C76A,#F59E0B);color:#062825}
  `]
})
export class WorldIslandComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('glCanvas', { static: false }) canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('stageEl', { static: false }) stageRef?: ElementRef<HTMLDivElement>;
  @ViewChild('badgeEl', { static: false }) badgeRef?: ElementRef<HTMLDivElement>;
  @ViewChild('speechEl', { static: false }) speechRef?: ElementRef<HTMLDivElement>;
  @ViewChildren('questMarkerEl') questMarkerRefs?: QueryList<ElementRef<HTMLButtonElement>>;

  private readonly ngZone = inject(NgZone);
  private readonly injector = inject(Injector);
  private readonly sfx = inject(WorldSfxService);
  private readonly glbLoader = inject(GlbLoaderService);

  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() quests: WorldQuest[] = [];
  @Input() collectibles: WorldCollectible[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Input() companion: WorldCompanion | null = null;
  @Input() timeOfDay: 'day' | 'sunset' | 'night' = 'day';
  @Input() weather: 'clear' | 'rain' | 'wind' | 'snow' = 'clear';
  @Input() quality: 'low' | 'medium' | 'high' = 'medium';
  @Input() photoMode = false;
  @Input() embedded = false;
  @Input() burstTrigger = 0;
  @Output() selectRegion = new EventEmitter<string>();
  @Output() claimQuest = new EventEmitter<string>();
  @Output() discoverCollectible = new EventEmitter<string>();
  @Output() dailyGemCollected = new EventEmitter<number>();
  @Output() openQuests = new EventEmitter<void>();
  @Output() openRoomModal = new EventEmitter<RoomModalType>();

  readonly inHouse = signal(false);
  readonly showInfoCard = signal(false);
  readonly renderError = signal<string | null>(null);
  readonly isDev = isDevMode();
  readonly useNewLighting = signal(true);
  readonly useGlbTrees = signal(true);
  readonly fpsDisplay = signal(60);
  readonly autoTier = signal(4);
  readonly drawCalls = signal(0);
  private fallbackTreeGroup: THREE.Group | null = null;
  private glbTreeGroup: THREE.Group | null = null;
  private fpsFrames = 0;
  private fpsLastMs = 0;
  private lowFpsStreak = 0;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomEnabled = true;
  private readonly windUniform = { value: 0 };
  private fountainSparkles: THREE.Points | null = null;
  private driftingLeaves: THREE.Points | null = null;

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
  private oceanMesh: THREE.Mesh | null = null;
  private oceanUniforms: Record<string, THREE.IUniform> | null = null;
  private skyUniforms: Record<string, THREE.IUniform> | null = null;
  private sunHalo: THREE.Mesh | null = null;
  private readonly lakeRipples: THREE.Mesh[] = [];
  private foamRing: THREE.Mesh | null = null;
  private foamMat: THREE.MeshBasicMaterial | null = null;
  private harborBoat: THREE.Group | null = null;
  private crystalLight: THREE.PointLight | null = null;
  private villageLight: THREE.PointLight | null = null;
  private fireflyPoints: THREE.Points | null = null;
  private starPoints: THREE.Points | null = null;
  private celestialBody: THREE.Mesh | null = null;
  private celestialMat: THREE.MeshBasicMaterial | null = null;
  private weatherPoints: THREE.Points | null = null;
  private weatherMat: THREE.PointsMaterial | null = null;
  private explorerNpc: THREE.Group | null = null;
  private satRing: THREE.Object3D | null = null;
  private campfireLight: THREE.PointLight | null = null;
  private readonly campfireFlames: THREE.Mesh[] = [];
  private readonly dailyGems: THREE.Group[] = [];
  private pendingGemIdx: number | null = null;
  private readonly npcGroups: THREE.Group[] = [];
  private skyFog: THREE.Fog | null = null;
  private lastSec = 0;
  private windmillBlades: THREE.Group | null = null;
  private glbWindmillBlades: THREE.Object3D | null = null;
  private readonly modelSlots: Array<{ fallback: THREE.Object3D; glb: THREE.Object3D | null }> = [];
  private crystalGroup: THREE.Group | null = null;
  private satelliteGroup: THREE.Group | null = null;
  private targetRing: THREE.Mesh | null = null;
  private companionGroup: THREE.Group | null = null;
  private playerFallbackGroup: THREE.Group | null = null;
  private playerGlbModel: THREE.Group | null = null;
  private playerAnimCtrl: CharacterAnimController | null = null;
  private foxGroup: THREE.Group | null = null;
  private foxAnimCtrl: CharacterAnimController | null = null;
  private readonly foxPos = new THREE.Vector3(-5.8, 0.33, 4.0);
  private readonly charAnimControllers: CharacterAnimController[] = [];
  private readonly villagerPatrols: Array<{
    group: THREE.Group;
    fallback: THREE.Group;
    glb: THREE.Group | null;
    anim: CharacterAnimController | null;
    points: [THREE.Vector3, THREE.Vector3];
    progress: number;
    dir: 1 | -1;
    pauseTimer: number;
    speed: number;
    url: string;
  }> = [];
  private companionBodyMat: THREE.MeshStandardMaterial | null = null;
  private companionScarfMesh: THREE.Mesh | null = null;
  private companionCrownMesh: THREE.Mesh | null = null;
  private orbGroup: THREE.Group | null = null;
  private burstPoints: THREE.Points | null = null;
  private burstLife = 0;
  private readonly cloudGroups: THREE.Group[] = [];
  private readonly smokePuffs: THREE.Mesh[] = [];
  private readonly butterflies: THREE.Group[] = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private interactiveMeshes: THREE.Object3D[] = [];
  private readonly walkPos = new THREE.Vector3(-4.2, 0.33, 3.2);
  private readonly walkTarget = new THREE.Vector3(-4.2, 0.33, 3.2);
  private isWalking = false;
  private playerRingMesh: THREE.Mesh | null = null;
  private compJump = 0;
  private arrivalMsg: string | null = null;
  private speechText: string | null = null;
  private speechUntil = 0;
  private downX = 0;
  private downY = 0;

  // 1.7x Expanded Island Zone Coordinates (Total Grass ~97x102 units)
  readonly zones3D: Zone3D[] = [
    { code: 'emerald-village', x: -6.0, y: 0.33, z: 2.0 },
    { code: 'savings-forest', x: -28.0, y: 1.15, z: -16.0 },
    { code: 'crystal-lake', x: 12.5, y: 0.34, z: 4.5 },
    { code: 'achievement-mountain', x: -2.0, y: 1.9, z: -37.0 },
    { code: 'dream-district', x: 25.0, y: 1.25, z: -14.0 },
    { code: 'adventure-harbor', x: 4.0, y: -0.12, z: 46.5 },
    { code: 'collectors-garden', x: -22.0, y: 0.33, z: 14.0 },
    { code: 'future-expansion', x: 18.0, y: 11.5, z: -26.0 }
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
    if (changes['weather']) this.applyWeather();
    if (changes['quality']) this.applyQuality();
    if (changes['companion']) this.updateCompanionAppearance();
    if (changes['collectibles'] && !this.inHouse()) this.rebuildOrbs();
    if (changes['quests'] || changes['regions'] || changes['photoMode'] || changes['selectedCode']) {
      this.updateOverlays();
    }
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

  zoneQuests(regionCode: string): WorldQuest[] {
    if (!this.quests.length) return [];
    const daily = this.quests.filter((q) => q.category === 'daily');
    const weekly = this.quests.filter((q) => q.category === 'weekly');
    const milestone = this.quests.filter((q) => q.category === 'milestone');
    switch (regionCode) {
      case 'emerald-village':
        return daily.length ? daily : this.quests.slice(0, 2);
      case 'savings-forest':
      case 'dream-district':
        return weekly.length ? weekly : this.quests.slice(0, 2);
      case 'achievement-mountain':
      case 'future-expansion':
        return milestone.length ? milestone : this.quests.slice(0, 2);
      case 'crystal-lake':
      case 'adventure-harbor':
        return daily.length ? daily.slice(0, 2) : this.quests.slice(0, 2);
      case 'collectors-garden':
        return weekly.length ? weekly.slice(0, 2) : this.quests.slice(0, 2);
      default:
        return this.quests.slice(0, 2);
    }
  }

  hasPendingQuest(regionCode: string): boolean {
    const reg = this.regions.find((r) => r.code === regionCode);
    if (reg && !reg.isUnlocked) return false;
    return this.zoneQuests(regionCode).some((q) => !q.isClaimed);
  }

  onQuestMarkerClick(regionCode: string): void {
    this.focusZone(regionCode, true);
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

  toggleRenderPreset(): void {
    this.useNewLighting.set(!this.useNewLighting());
    this.applyTimeOfDayLighting();
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
      this.drawCalls.set(this.renderer.info.render.calls);
    }
  }

  toggleModelPreset(): void {
    const next = !this.useGlbTrees();
    this.useGlbTrees.set(next);
    if (this.fallbackTreeGroup) this.fallbackTreeGroup.visible = !next;
    if (this.glbTreeGroup) this.glbTreeGroup.visible = next;
    for (const slot of this.modelSlots) {
      if (slot.glb) {
        slot.glb.visible = next;
        slot.fallback.visible = !next;
      } else {
        slot.fallback.visible = true;
      }
    }
    if (this.playerFallbackGroup) {
      this.playerFallbackGroup.visible = !next || !this.playerGlbModel;
    }
    if (this.playerGlbModel) this.playerGlbModel.visible = next;
    if (this.foxGroup) this.foxGroup.visible = next;
    for (const vp of this.villagerPatrols) {
      if (vp.glb) {
        vp.glb.visible = next;
        vp.fallback.visible = !next;
      } else {
        vp.fallback.visible = true;
      }
    }
    if (this.renderer && this.scene && this.camera) {
      if (this.composer && this.bloomEnabled) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      this.drawCalls.set(this.renderer.info.render.calls);
    }
  }

  playMiniActivity(kind: 'fish' | 'garden'): void {
    this.sfx.playXpReward();
    this.compJump = 1;
    this.triggerBurst();
    if (kind === 'fish') {
      this.walkTarget.set(0.2, 0.34, 4.6);
      this.isWalking = true;
      this.arrivalMsg = 'จับปลาทองมรกตได้ 1 ตัว! 🐟';
      this.showSpeech('กำลังหย่อนเบ็ดที่ทะเลสาบคริสตัล... 🎣');
    } else {
      this.walkTarget.set(-3.5, 0.33, 12.2);
      this.isWalking = true;
      this.arrivalMsg = 'ดอกไม้บานสะพรั่งหอมฟุ้งเลย! 🌸';
      this.showSpeech('กำลังรดน้ำต้นไม้ในสวนสะสม... 🌱');
    }
  }

  captureScreenshot(): boolean {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.renderer || !this.scene || !this.camera) return false;
    try {
      this.renderer.render(this.scene, this.camera);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `spendly-world-${Date.now()}.png`;
      a.click();
      return true;
    } catch {
      return false;
    }
  }

  zoomIn(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.setLength(Math.max(6, dir.length() * 0.78));
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
  }

  zoomOut(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.setLength(Math.min(85, dir.length() * 1.28));
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
  }

  private getDefaultCameraPose(w: number, h: number): { pos: [number, number, number]; target: [number, number, number] } {
    const aspect = w / Math.max(1, h);
    const scale = aspect < 1.0 ? THREE.MathUtils.clamp(1.08 / Math.max(0.4, aspect), 1.35, 2.45) : 1.0;
    return {
      pos: [62.0 * scale, 58.0 * scale, 76.0 * scale],
      target: [0.0, 2.0, 4.0]
    };
  }

  resetCamera(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    if (this.inHouse()) {
      this.camera.position.set(6.5, 6.8, 7.5);
      this.controls.target.set(0, 0.9, 0);
    } else {
      const stage = this.stageRef?.nativeElement;
      const w = stage?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 390);
      const h = stage?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 844);
      const pose = this.getDefaultCameraPose(w, h);
      this.camera.position.set(...pose.pos);
      this.controls.target.set(...pose.target);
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
      if (obj.userData['dailyGemIdx'] !== undefined) {
        const idx = Number(obj.userData['dailyGemIdx']);
        const gem = this.dailyGems[idx];
        if (gem && gem.visible) {
          this.ngZone.run(() => {
            this.sfx.playStep();
            this.pendingGemIdx = idx;
            this.walkTarget.set(gem.position.x, 0.33, gem.position.z);
            this.isWalking = true;
            this.arrivalMsg = null;
            if (this.targetRing) {
              this.targetRing.position.set(gem.position.x, 0.36, gem.position.z);
              this.targetRing.visible = true;
            }
            this.showSpeech('กำลังวิ่งไปเก็บคริสตัล! ✨');
          });
        }
        return;
      }
      if (obj.userData['npcSpeech']) {
        const speech = String(obj.userData['npcSpeech']);
        this.ngZone.run(() => {
          this.sfx.playTap();
          this.compJump = 1;
          this.showSpeech(speech);
        });
        return;
      }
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
        THREE.MathUtils.clamp(pt.x, -20.5, 20.5),
        0.33,
        THREE.MathUtils.clamp(pt.z, -20.5, 20.5)
      );
      this.isWalking = true;
      this.arrivalMsg = 'สำรวจจุดนี้เรียบร้อย ✨';
      this.sfx.playStep();
      if (this.targetRing) {
        this.targetRing.position.set(this.walkTarget.x, 0.36, this.walkTarget.z);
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      this.renderer = renderer;

      const scene = new THREE.Scene();
      const fog = new THREE.Fog(0xcfefff, 68, 245);
      scene.fog = fog;
      this.skyFog = fog;
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 600);
      const initPose = this.getDefaultCameraPose(w, h);
      camera.position.set(...initPose.pos);
      this.camera = camera;

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.minPolarAngle = 0.22;
      controls.minDistance = 2.5;
      controls.maxDistance = 240;
      controls.target.set(...initPose.target);
      controls.update();
      this.controls = controls;

      const hemi = new THREE.HemisphereLight(0xc7d8ff, 0x89c482, 1.25);
      scene.add(hemi);
      this.hemiLight = hemi;

      const sun = new THREE.DirectionalLight(0xffe8c2, 1.75);
      sun.position.set(-22, 30, -18);
      sun.castShadow = true;
      const shadowSize = typeof window !== 'undefined' && window.innerWidth < 768 ? 1024 : 2048;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      sun.shadow.radius = 4;
      sun.shadow.blurSamples = 16;
      sun.shadow.camera.near = 4;
      sun.shadow.camera.far = 145;
      sun.shadow.bias = -0.0012;
      sun.shadow.normalBias = 0.05;
      const d = 54;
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
      this.buildSkyBodies(scene);
      this.buildWeather(scene);
      this.buildNpcs(scene);
      this.buildAmbientLife(scene);
      this.buildDailyGems(scene);
      this.buildCompanion(scene);
      this.rebuildOrbs();
      void this.loadGlbCharacters(scene);
      this.setupPostProcessing(renderer, scene, camera, w, h);
      this.initAutoQuality();
      this.applyTimeOfDayLighting();
      this.applyWeather();
      this.applyQuality();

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

      if (this.reducedMotion) {
        controls.addEventListener('change', () => {
          if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
            this.updateOverlays();
          }
        });
        renderer.render(scene, camera);
        this.updateOverlays();
      } else {
        this.startLoop();
        this.updateOverlays();
      }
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
    this.glbWindmillBlades = null;
    this.modelSlots.length = 0;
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

  private makeProcTex(
    kind: 'grass' | 'water' | 'wood' | 'stucco' | 'roof',
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (kind === 'grass') {
      ctx.fillStyle = '#93e9be';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(134,239,172,0.4)' : 'rgba(52,211,153,0.18)';
        ctx.beginPath();
        ctx.arc((i * 37) % 128, (i * 53) % 128, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'water') {
      const grad = ctx.createLinearGradient(0, 0, 128, 128);
      grad.addColorStop(0, '#22b8fc');
      grad.addColorStop(1, '#14d4ba');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2;
      for (let y = 12; y < 128; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(32, y - 5, 96, y + 5, 128, y);
        ctx.stroke();
      }
    } else if (kind === 'wood') {
      ctx.fillStyle = '#9a5b25';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = 'rgba(69,26,3,0.22)';
      for (let y = 0; y < 128; y += 16) ctx.fillRect(0, y, 128, 2);
    } else if (kind === 'stucco') {
      ctx.fillStyle = '#fef6e4';
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = 'rgba(217,185,140,0.22)';
        ctx.fillRect((i * 29) % 128, (i * 47) % 128, 3, 3);
      }
    } else {
      ctx.fillStyle = '#057a55';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = 'rgba(6,78,59,0.28)';
      for (let y = 0; y < 128; y += 16) {
        ctx.fillRect(0, y, 128, 2);
        for (let x = (y % 32 === 0 ? 0 : 16); x < 128; x += 32) {
          ctx.fillRect(x, y, 2, 16);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  private buildClouds(scene: THREE.Scene): void {
    const g1 = new THREE.SphereGeometry(1.3, 12, 8);
    g1.scale(1.45, 0.78, 1.05);
    const g2 = new THREE.SphereGeometry(1.3, 12, 8);
    g2.scale(1.0, 0.68, 0.85);
    g2.translate(1.25, -0.15, 0.25);
    const g3 = new THREE.SphereGeometry(1.3, 12, 8);
    g3.scale(0.95, 0.65, 0.8);
    g3.translate(-1.15, -0.18, -0.15);
    const mergedCloudGeo = mergeGeometries([g1, g2, g3]) ?? g1;
    g1.dispose();
    g2.dispose();
    g3.dispose();

    const spots: [number, number, number][] = [
      [-30, 22.5, -18],
      [-14, 24.0, -5],
      [6, 22.8, -22],
      [22, 23.4, -10],
      [-20, 22.0, 14],
      [8, 23.2, 12],
      [28, 22.4, 18]
    ];
    for (const [cx, cy, cz] of spots) {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        transparent: true,
        opacity: 0.88
      });
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.userData['cloudMat'] = cloudMat;
      cg.add(new THREE.Mesh(mergedCloudGeo, cloudMat));
      scene.add(cg);
      this.cloudGroups.push(cg);
    }
  }

  private buildIsland(scene: THREE.Scene): void {
    const group = new THREE.Group();
    this.islandGroup = group;
    scene.add(group);

    const makeOrganicGeo = (rTop: number, rBot: number, height: number, segs: number, seed: number) => {
      const geo = new THREE.CylinderGeometry(rTop, rBot, height, segs, 1);
      const pos = geo.attributes['position'];
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const rad = Math.hypot(vx, vz);
        if (rad > 0.01) {
          const ang = Math.atan2(vz, vx);
          const wave = 1 + 0.14 * Math.sin(3 * ang + seed) + 0.08 * Math.cos(5 * ang - seed) + 0.04 * Math.sin(7 * ang);
          pos.setX(i, vx * wave);
          pos.setZ(i, vz * wave);
        }
      }
      geo.computeVertexNormals();
      return geo;
    };

    // 1. Vast Animated ShaderMaterial Ocean
    const oceanGeo = new THREE.PlaneGeometry(760, 760, 72, 72);
    oceanGeo.rotateX(-Math.PI / 2);
    const oUniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x9cead8) },
      uDeepColor: { value: new THREE.Color(0x79b8f2) },
      uFogColor: { value: new THREE.Color(0xcfefff) },
      uFogNear: { value: 68 },
      uFogFar: { value: 210 }
    };
    this.oceanUniforms = oUniforms;
    const oceanMat = new THREE.ShaderMaterial({
      uniforms: oUniforms,
      vertexShader: `
        uniform float uTime;
        varying float vDist;
        varying vec3 vWorldPos;
        varying float vFogDepth;
        void main() {
          vec3 pos = position;
          float wave = sin(pos.x * 0.8 + uTime * 0.4) * cos(pos.z * 0.8 + uTime * 0.35) * 0.15;
          pos.y += wave;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          vDist = length(pos.xz);
          vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying float vDist;
        varying vec3 vWorldPos;
        varying float vFogDepth;
        void main() {
          float depthT = smoothstep(52.0, 175.0, vDist);
          vec3 col = mix(uShallowColor, uDeepColor, depthT);
          float foamBand = 1.0 - smoothstep(53.0, 60.0, vDist);
          float foamPulse = 0.55 + 0.45 * sin(vDist * 2.4 - uTime * 1.6);
          col = mix(col, vec3(0.96, 0.99, 1.0), foamBand * foamPulse * 0.65);
          float spA = sin(vWorldPos.x * 0.95 + vWorldPos.z * 0.41 + uTime * 0.35);
          float spB = sin(vWorldPos.z * 1.13 - vWorldPos.x * 0.53 - uTime * 0.28);
          float sparkle = pow(max(0.0, spA * spB), 16.0) * smoothstep(50.0, 95.0, vDist);
          col += vec3(0.75, 0.92, 1.0) * sparkle * 0.38;
          float horizonFade = smoothstep(95.0, 240.0, vDist);
          col = mix(col, uFogColor, horizonFade);
          float fogFactor = pow(smoothstep(uFogNear, uFogFar, vFogDepth), 0.85);
          col = mix(col, uFogColor, fogFactor);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = -0.55;
    group.add(ocean);
    this.oceanMesh = ocean;

    // Animated Shoreline Foam Ring matching organic island edge
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide
    });
    const foamGeo = new THREE.RingGeometry(54.8, 58.2, 84);
    const fPos = foamGeo.attributes['position'];
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const fy = fPos.getY(i);
      const ang = Math.atan2(-fy, fx);
      const wave = 1 + 0.14 * Math.sin(3 * ang + 0.4) + 0.08 * Math.cos(5 * ang - 0.4) + 0.04 * Math.sin(7 * ang);
      fPos.setX(i, fx * wave);
      fPos.setY(i, fy * wave);
    }
    const foamRing = new THREE.Mesh(foamGeo, foamMat);
    foamRing.rotation.x = -Math.PI / 2;
    foamRing.position.y = -0.46;
    group.add(foamRing);
    this.foamRing = foamRing;
    this.foamMat = foamMat;

    // 2. 1.7x Organic Island Elevation with Bays & Capes
    const sand = new THREE.Mesh(
      makeOrganicGeo(54.0, 57.8, 0.75, 84, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 })
    );
    sand.position.y = -0.35;
    sand.receiveShadow = true;
    group.add(sand);

    const grassTex = this.makeProcTex('grass', 12, 12);
    const grass = new THREE.Mesh(
      makeOrganicGeo(48.6, 51.3, 0.55, 84, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x9beec6, map: grassTex, roughness: 0.85 })
    );
    grass.position.y = 0.05;
    grass.receiveShadow = true;
    group.add(grass);
    this.grassMesh = grass;
    this.interactiveMeshes.push(grass);

    // Tier 2 & 3 Rolling Hills + Mountain Terrace (merged into 1 draw call)
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x86e8b5, map: grassTex, roughness: 0.85 });
    const h1 = makeOrganicGeo(13.0, 15.5, 0.9, 28, 1.2);
    h1.translate(-28.0, 0.7, -16.0);
    const h2 = makeOrganicGeo(10.5, 12.8, 1.0, 28, 2.1);
    h2.translate(25.0, 0.75, -14.0);
    const h3 = makeOrganicGeo(14.0, 17.5, 1.65, 28, 0.8);
    h3.translate(-2.0, 1.08, -37.0);
    const mergedHillsGeo = mergeGeometries([h1, h2, h3]) ?? h1;
    h1.dispose();
    h2.dispose();
    h3.dispose();
    const hillsMesh = new THREE.Mesh(mergedHillsGeo, hillMat);
    hillsMesh.receiveShadow = true;
    group.add(hillsMesh);

    // 3. Continuous Natural River flowing from Mountain -> Crystal Lake -> fading smoothly into Ocean
    const riverMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.oceanUniforms!['uTime']
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          float mouthFade = 1.0 - smoothstep(42.0, 52.0, vWorldPos.z);
          float flow = 0.5 + 0.5 * sin(vWorldPos.z * 1.4 - uTime * 2.2);
          vec3 col = mix(vec3(0.32, 0.80, 0.94), vec3(0.75, 0.96, 1.0), flow * 0.35);
          gl_FragColor = vec4(col, 0.9 * mouthFade);
        }
      `
    });
    // Natural Mossy Stone Rim & Shoreline Reeds around Central Lake (replaces grey torus pipe)
    const lakeStoneGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const lakeStoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, flatShading: true });
    const lakeStoneInst = new THREE.InstancedMesh(lakeStoneGeo, lakeStoneMat, 28);
    lakeStoneInst.receiveShadow = true;
    const lsDummy = new THREE.Object3D();
    let lsIdx = 0;
    for (let i = 0; i < 32 && lsIdx < 28; i++) {
      const a = (i / 32) * Math.PI * 2;
      // Leave small openings where river enters (north-west) and exits (south)
      if (Math.abs(a - Math.PI * 1.45) < 0.22 || Math.abs(a - Math.PI * 0.48) < 0.22) continue;
      const r = 6.22 + (i % 3) * 0.14;
      lsDummy.position.set(12.5 + Math.cos(a) * r, 0.36 + (i % 2) * 0.05, 4.5 + Math.sin(a) * r);
      lsDummy.rotation.set(i * 0.5, a + i * 0.7, (i % 3) * 0.2);
      const sc = 0.8 + (i % 4) * 0.22;
      lsDummy.scale.set(sc * 1.35, sc * 0.65, sc * 1.05);
      lsDummy.updateMatrix();
      lakeStoneInst.setMatrixAt(lsIdx++, lsDummy.matrix);
    }
    lakeStoneInst.count = lsIdx;
    lakeStoneInst.instanceMatrix.needsUpdate = true;

    const reedBlade1 = new THREE.ConeGeometry(0.05, 0.75, 4);
    reedBlade1.translate(0, 0.37, 0);
    const reedBlade2 = new THREE.ConeGeometry(0.045, 0.62, 4);
    reedBlade2.rotateZ(0.22);
    reedBlade2.translate(0.08, 0.31, 0.04);
    const reedBlade3 = new THREE.ConeGeometry(0.045, 0.58, 4);
    reedBlade3.rotateZ(-0.2);
    reedBlade3.translate(-0.07, 0.29, -0.05);
    const reedGeo = mergeGeometries([reedBlade1, reedBlade2, reedBlade3]) ?? reedBlade1;
    reedBlade1.dispose();
    reedBlade2.dispose();
    reedBlade3.dispose();
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 });
    const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, 16);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.15;
      const r = 6.05 + (i % 2) * 0.25;
      lsDummy.position.set(12.5 + Math.cos(a) * r, 0.32, 4.5 + Math.sin(a) * r);
      lsDummy.rotation.set(0, a * 1.7, 0);
      lsDummy.scale.setScalar(0.85 + (i % 3) * 0.2);
      lsDummy.updateMatrix();
      reedInst.setMatrixAt(i, lsDummy.matrix);
    }
    reedInst.instanceMatrix.needsUpdate = true;

    const lake = new THREE.Mesh(
      new THREE.CylinderGeometry(6.1, 6.1, 0.12, 36),
      new THREE.MeshStandardMaterial({
        color: 0x7ef2e6,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.14,
        roughness: 0.12,
        metalness: 0.1
      })
    );
    lake.position.set(12.5, 0.33, 4.5);
    group.add(lakeStoneInst, reedInst, lake);

    // Expanding Water Ripple around Central Lake Fountain (1 mesh)
    const rp = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.28, 32),
      new THREE.MeshBasicMaterial({ color: 0xecfeff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    rp.rotation.x = -Math.PI / 2;
    rp.position.set(12.5, 0.41, 4.5);
    group.add(rp);
    this.lakeRipples.push(rp);

    const riverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.5, 1.15, -26.5),
      new THREE.Vector3(3.2, 0.42, -13.5),
      new THREE.Vector3(11.8, 0.32, 3.5),
      new THREE.Vector3(14.5, 0.32, 18.0),
      new THREE.Vector3(15.2, 0.25, 29.0),
      new THREE.Vector3(16.8, 0.04, 40.5),
      new THREE.Vector3(18.2, -0.52, 51.5)
    ]);
    const riverTubeGeo = new THREE.TubeGeometry(riverCurve, 56, 1.3, 10, false);
    riverTubeGeo.scale(1.0, 0.14, 1.0);
    const riverMesh = new THREE.Mesh(riverTubeGeo, riverMat);
    riverMesh.position.y = 0.27;
    group.add(riverMesh);

    // White Foam at River Mouth meeting the Ocean
    const mouthFoam = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 16),
      new THREE.MeshBasicMaterial({ color: 0xf0f9ff, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
    );
    mouthFoam.rotation.x = -Math.PI / 2;
    mouthFoam.scale.set(1.4, 0.75, 1);
    mouthFoam.position.set(18.0, -0.36, 49.8);
    group.add(mouthFoam);

    // Wooden Bridge spanning over the outlet river (merged 1 DC)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });
    const bridge = new THREE.Group();
    bridge.position.set(14.8, 0.56, 22.0);
    bridge.rotation.y = -0.22;
    const bDeck = new THREE.BoxGeometry(3.1, 0.18, 1.5);
    const bR1 = new THREE.BoxGeometry(3.1, 0.1, 0.1);
    bR1.translate(0, 0.35, 0.68);
    const bR2 = new THREE.BoxGeometry(3.1, 0.1, 0.1);
    bR2.translate(0, 0.35, -0.68);
    const bridgeGeo = mergeGeometries([bDeck, bR1, bR2]) ?? bDeck;
    bDeck.dispose();
    bR1.dispose();
    bR2.dispose();
    bridge.add(new THREE.Mesh(bridgeGeo, woodMat));
    bridge.userData['regionCode'] = 'crystal-lake';
    group.add(bridge);
    this.interactiveMeshes.push(bridge);

    // 4. Winding Cobblestone Roads connecting ALL Zones (Village <-> Lake <-> Garden <-> Harbor <-> Forest <-> Dream)
    const roadPts: [number, number, number][] = [
      // Village (-6, 2) -> Crystal Lake (12.5, 4.5)
      [-2.0, 0.34, 2.5], [1.2, 0.34, 3.2], [4.5, 0.34, 3.8], [7.2, 0.34, 4.2],
      // Village (-6, 2) -> Collector's Garden (-22, 14)
      [-10.0, 0.34, 5.2], [-13.5, 0.34, 7.8], [-17.0, 0.34, 10.5], [-20.0, 0.34, 12.8],
      // Village (-6, 2) -> South Harbor Bay (4, 46.5)
      [-5.5, 0.34, 9.5], [-4.0, 0.34, 15.0], [-2.0, 0.34, 21.5], [0.2, 0.34, 28.0],
      [2.0, 0.34, 34.5], [3.2, 0.34, 40.5], [3.8, 0.25, 44.5],
      // Village (-6, 2) -> Savings Forest NW (-28, -16)
      [-11.5, 0.34, -2.5], [-16.0, 0.45, -6.5], [-20.5, 0.75, -10.5], [-24.5, 1.0, -13.5],
      // Crystal Lake (12.5, 4.5) -> Dream District NE (25, -14)
      [16.0, 0.34, 0.5], [19.0, 0.55, -4.0], [21.8, 0.85, -8.5], [23.8, 1.1, -11.8]
    ];
    const roadGeo = new THREE.CylinderGeometry(0.58, 0.66, 0.09, 8);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.88 });
    const roadInst = new THREE.InstancedMesh(roadGeo, roadMat, roadPts.length);
    roadInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    roadPts.forEach(([x, y, z], idx) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, idx * 0.5, 0);
      dummy.scale.setScalar(1.0 + (idx % 3) * 0.14);
      dummy.updateMatrix();
      roadInst.setMatrixAt(idx, dummy.matrix);
    });
    roadInst.instanceMatrix.needsUpdate = true;
    group.add(roadInst);

    // Dense 3D Ground Grass Tufts across the Island Plains (520 tufts in 1 InstancedMesh)
    const gb1 = new THREE.ConeGeometry(0.065, 0.44, 4);
    gb1.rotateZ(0.22);
    gb1.translate(0.06, 0.21, 0);
    const gb2 = new THREE.ConeGeometry(0.06, 0.38, 4);
    gb2.rotateZ(-0.26);
    gb2.translate(-0.07, 0.18, 0.04);
    const gb3 = new THREE.ConeGeometry(0.06, 0.42, 4);
    gb3.rotateX(0.24);
    gb3.translate(0, 0.2, 0.07);
    const gb4 = new THREE.ConeGeometry(0.055, 0.34, 4);
    gb4.rotateX(-0.25);
    gb4.translate(0.02, 0.16, -0.07);
    const grassTuftGeo = mergeGeometries([gb1, gb2, gb3, gb4]) ?? gb1;
    gb1.dispose();
    gb2.dispose();
    gb3.dispose();
    gb4.dispose();
    const grassTuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const grassTuftMax = 520;
    const grassTuftInst = new THREE.InstancedMesh(grassTuftGeo, grassTuftMat, grassTuftMax);
    grassTuftInst.receiveShadow = true;
    const grassShades = [
      new THREE.Color(0x4ade80),
      new THREE.Color(0x6ee7b7),
      new THREE.Color(0x34d399),
      new THREE.Color(0x86efac)
    ];
    let gtCount = 0;
    for (let i = 0; i < 820 && gtCount < grassTuftMax; i++) {
      const ang = i * 2.39996;
      const rNorm = Math.sqrt(((i * 73) % 1000) / 1000) * 0.88;
      const mod = 1 + 0.14 * Math.sin(3 * ang + 0.55) + 0.08 * Math.cos(5 * ang - 0.8) + 0.04 * Math.sin(7 * ang);
      const gx = Math.cos(ang) * 48.6 * rNorm * mod;
      const gz = Math.sin(ang) * 51.3 * rNorm * mod;
      if (Math.hypot(gx + 6.0, gz - 2.0) < 8.4) continue; // Keep Village plaza tidy
      if (Math.hypot(gx - 12.5, gz - 4.5) < 6.9) continue; // Outside Lake
      if (Math.hypot(gx + 2.0, gz + 37.0) < 13.5) continue; // Outside Mountain base
      if (Math.abs(gx - (12.0 + (gz - 4.5) * 0.14)) < 2.2 && gz > -20 && gz < 48) continue; // Outside River
      const gy =
        Math.hypot(gx + 28.0, gz + 16.0) < 9.5
          ? 1.12
          : Math.hypot(gx - 25.0, gz + 14.0) < 7.8
            ? 1.22
            : 0.33;
      const gScale = 0.8 + ((i * 29) % 45) * 0.012;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, ((i * 137.5) % 360) * (Math.PI / 180), 0);
      dummy.scale.set(gScale, gScale * (0.9 + (i % 3) * 0.15), gScale);
      dummy.updateMatrix();
      grassTuftInst.setMatrixAt(gtCount, dummy.matrix);
      grassTuftInst.setColorAt(gtCount, grassShades[i % grassShades.length]);
      gtCount++;
    }
    grassTuftInst.count = gtCount;
    grassTuftInst.instanceMatrix.needsUpdate = true;
    if (grassTuftInst.instanceColor) grassTuftInst.instanceColor.needsUpdate = true;
    group.add(grassTuftInst);

    // 5. Trees concentrated in NW Savings Forest + Foothills + Outer Rim (35 trees: 66% green/round/birch, 23% pine, 9% maple)
    const treeSpots: [number, number, number, number][] = [
      // Dense NW Savings Forest Cape (-28, -16)
      [-24.5, 1.15, -13.5, 1.05], [-31.0, 1.15, -14.0, 1.1], [-27.5, 1.15, -19.5, 1.0], [-33.5, 1.15, -18.5, 1.15],
      [-22.5, 1.15, -18.0, 0.95], [-34.5, 1.0, -11.5, 1.05], [-26.0, 1.15, -10.8, 0.9], [-30.0, 1.15, -22.5, 1.1],
      [-37.5, 0.33, -15.0, 1.0], [-35.0, 0.33, -6.5, 0.95], [-21.0, 1.15, -22.5, 1.05], [-24.0, 0.8, -25.0, 1.0],
      // Mountain Foothills & Outer Island Perimeter (leaving center village & garden/farm open)
      [-15.5, 1.2, -31.0, 1.05], [-10.5, 1.4, -34.0, 1.1], [8.5, 1.4, -33.5, 1.05], [15.5, 1.2, -29.5, 1.0],
      [22.5, 1.1, -24.0, 1.05], [32.0, 0.8, -18.0, 1.0], [35.5, 0.33, -9.5, 0.95], [38.0, 0.33, 2.0, 1.0],
      [35.0, 0.33, 14.0, 0.95], [31.5, 0.33, 24.5, 1.0], [23.0, 0.33, 33.5, 0.95], [-38.0, 0.33, 3.0, 1.0],
      [-37.5, 0.33, 14.5, 0.95], [-33.0, 0.33, 25.0, 1.0], [-25.0, 0.33, 34.0, 0.95], [-15.0, 0.33, 38.5, 1.0],
      [13.0, 0.33, 37.0, 0.95], [27.0, 0.33, 8.0, 0.9], [19.5, 0.33, 24.0, 0.95], [-17.5, 0.33, 29.0, 0.9],
      [-8.0, 0.33, 33.5, 0.95], [29.5, 1.25, -8.5, 1.0], [-32.0, 0.33, -1.0, 0.95]
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.25, 1.15, 12);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xb47b48, roughness: 0.85 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    trunkInst.castShadow = true;

    const puffGeo = new THREE.SphereGeometry(0.88, 14, 12);
    const puffMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
    puffMat.onBeforeCompile = (shader) => {
      shader.uniforms['uWindTime'] = this.windUniform;
      shader.vertexShader = `uniform float uWindTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float wPhase = dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(0.7, 0.9));
         float wFactor = max(0.0, position.y + 0.5);
         transformed.x += sin(uWindTime * 1.8 + wPhase) * 0.05 * wFactor;
         transformed.z += cos(uWindTime * 1.5 + wPhase) * 0.03 * wFactor;`
      );
    };
    const puffInst1 = new THREE.InstancedMesh(puffGeo, puffMat, treeSpots.length);
    const puffInst2 = new THREE.InstancedMesh(puffGeo, puffMat, treeSpots.length);
    const puffInst3 = new THREE.InstancedMesh(puffGeo, puffMat, treeSpots.length);
    puffInst1.castShadow = true;
    puffInst2.castShadow = true;
    puffInst3.castShadow = true;

    const treePalette = [
      new THREE.Color(0x4ade80), // Mint green
      new THREE.Color(0x6ee7b7), // Pastel emerald
      new THREE.Color(0xfda4af), // Cherry blossom pink
      new THREE.Color(0x34d399), // Meadow green
      new THREE.Color(0xfcd34d), // Golden yellow
      new THREE.Color(0x4ade80),
      new THREE.Color(0xfbcfe8), // Soft sakura pink
      new THREE.Color(0xfde68a)  // Soft gold
    ];

    treeSpots.forEach(([x, y, z, s], idx) => {
      const col = treePalette[idx % treePalette.length];
      dummy.position.set(x, y + 0.58 * s, z);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 1.85 * s, z);
      dummy.scale.set(s * 1.15, s * 0.95, s * 1.15);
      dummy.updateMatrix();
      puffInst1.setMatrixAt(idx, dummy.matrix);
      puffInst1.setColorAt(idx, col);

      dummy.position.set(x - 0.55 * s, y + 1.6 * s, z + 0.35 * s);
      dummy.scale.set(s * 0.85, s * 0.8, s * 0.85);
      dummy.updateMatrix();
      puffInst2.setMatrixAt(idx, dummy.matrix);
      puffInst2.setColorAt(idx, col);

      dummy.position.set(x + 0.52 * s, y + 1.65 * s, z - 0.32 * s);
      dummy.scale.set(s * 0.82, s * 0.78, s * 0.82);
      dummy.updateMatrix();
      puffInst3.setMatrixAt(idx, dummy.matrix);
      puffInst3.setColorAt(idx, col);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    puffInst1.instanceMatrix.needsUpdate = true;
    puffInst2.instanceMatrix.needsUpdate = true;
    puffInst3.instanceMatrix.needsUpdate = true;
    if (puffInst1.instanceColor) puffInst1.instanceColor.needsUpdate = true;
    if (puffInst2.instanceColor) puffInst2.instanceColor.needsUpdate = true;
    if (puffInst3.instanceColor) puffInst3.instanceColor.needsUpdate = true;
    const fallbackTreeGroup = new THREE.Group();
    fallbackTreeGroup.add(trunkInst, puffInst1, puffInst2, puffInst3);
    this.fallbackTreeGroup = fallbackTreeGroup;
    group.add(fallbackTreeGroup);

    // Smooth River-Worn Rocks (1.7x Island)
    const rockSpots: [number, number, number, number][] = [
      [-42.0, 0.0, 22.0, 1.05], [-34.0, 0.0, 32.0, 0.9], [40.0, 0.0, 16.0, 1.12], [38.0, 0.0, -22.0, 0.95],
      [-38.0, 0.0, -28.0, 1.15], [22.0, 0.0, 38.0, 0.8], [-18.0, 0.0, 40.0, 0.95], [12.5, 0.34, 12.2, 0.65],
      [6.5, 0.34, 4.5, 0.7], [19.0, 0.34, 2.5, 0.75], [-14.0, 1.85, -30.0, 1.15], [10.0, 1.85, -31.0, 1.05]
    ];
    const rockGeo = new THREE.IcosahedronGeometry(0.65, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    rockSpots.forEach(([x, y, z, s], idx) => {
      dummy.position.set(x, y + 0.25 * s, z);
      dummy.rotation.set(idx * 0.4, idx * 0.9, 0);
      dummy.scale.set(s * 1.2, s * 0.78, s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(idx, dummy.matrix);
    });
    rockInst.instanceMatrix.needsUpdate = true;
    fallbackTreeGroup.add(rockInst);

    // 90 Scattered Bushes & Flowers across the Grass Plains, Tree Bases, Village Rim & Riverbank (InstancedMesh)
    const flowerSpots: [number, number, number, number][] = [];
    const bushGeo = new THREE.SphereGeometry(1, 10, 8);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const flowerCount = 90;
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, flowerCount);
    const flowerColors = [new THREE.Color(0xffffff), new THREE.Color(0xfda4af), new THREE.Color(0xfde047), new THREE.Color(0xddd6fe)];
    for (let idx = 0; idx < flowerCount; idx++) {
      const ang = idx * 2.39996;
      const rad = 10.0 + ((idx * 17) % 300) * 0.1;
      let fx = Math.cos(ang) * rad;
      let fz = Math.sin(ang) * rad;
      // Concentrate extra blooms around Collector's Garden (-22, 14)
      if (idx % 3 === 0) {
        fx = -22.0 + Math.cos(ang) * (3.2 + (idx % 5) * 1.4);
        fz = 14.0 + Math.sin(ang) * (3.2 + (idx % 5) * 1.4);
      }
      const inLake = Math.hypot(fx - 12.5, fz - 4.5) < 7.2;
      const inVillage = Math.hypot(fx + 6.0, fz - 2.0) < 8.0;
      const inMtn = Math.hypot(fx + 2.0, fz + 37.0) < 12.0;
      if (inLake || inVillage || inMtn) {
        fx = -22.0 + (idx % 6) * 2.4;
        fz = 18.0 + ((idx * 3) % 5) * 1.5;
      }
      const fy = Math.hypot(fx + 28.0, fz + 16.0) < 9.5 ? 1.12 : 0.33;
      const s = 0.85 + ((idx * 19) % 31) * 0.01;
      flowerSpots.push([fx, fy, fz, s]);
      const pScale = 0.24 + (idx % 4) * 0.04;
      dummy.position.set(fx, fy + 0.12, fz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pScale * 1.2, pScale * 0.8, pScale * 1.2);
      dummy.updateMatrix();
      bushInst.setMatrixAt(idx, dummy.matrix);
      bushInst.setColorAt(idx, flowerColors[idx % flowerColors.length]);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    fallbackTreeGroup.add(bushInst);

    void this.loadGlbNature(group, treeSpots, rockSpots, flowerSpots, fallbackTreeGroup);

    // Selection Target Ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.45, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4c76a, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-6.0, 0.37, 2.0);
    group.add(ring);
    this.targetRing = ring;

    this.buildLandmarks(group);
  }

  private loadGlbNature(
    parentGroup: THREE.Group,
    treeSpots: [number, number, number, number][],
    rockSpots: [number, number, number, number][],
    flowerSpots: [number, number, number, number][],
    fallbackGroup: THREE.Group
  ): Promise<void> {
    return this.loadGlbNatureInternal(parentGroup, treeSpots, rockSpots, flowerSpots, fallbackGroup);
  }

  private async loadGlbNatureInternal(
    parentGroup: THREE.Group,
    treeSpots: [number, number, number, number][],
    rockSpots: [number, number, number, number][],
    flowerSpots: [number, number, number, number][],
    fallbackGroup: THREE.Group
  ): Promise<void> {
    const kayBase = '/assets/world/models/medieval-kaykit';
    const qBase = '/assets/world/models/nature-quaternius';
    const treeSpecs: { url: string; targetHeight: number }[] = [
      { url: `${kayBase}/tree-single-A.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${qBase}/tree-round-a.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${qBase}/tree-round-b.glb`, targetHeight: WORLD_HEIGHTS.treeTall },
      { url: `${qBase}/tree-maple-a.glb`, targetHeight: WORLD_HEIGHTS.treeMed }
    ];
    const rockSpecs: { url: string; targetHeight: number }[] = [
      { url: `${qBase}/rock-a.glb`, targetHeight: 1.0 }
    ];
    const foliageSpecs: { url: string; targetHeight: number }[] = [
      { url: `${qBase}/bush-flowers.glb`, targetHeight: WORLD_HEIGHTS.bushLarge },
      { url: `${qBase}/flowers-a.glb`, targetHeight: WORLD_HEIGHTS.flowers },
      { url: `${qBase}/flowers-b.glb`, targetHeight: WORLD_HEIGHTS.flowers },
      { url: `${qBase}/bush.glb`, targetHeight: WORLD_HEIGHTS.bush }
    ];

    // Keepout: R >= 8.5 around village (-6, 2), R >= 9.5 around lake (12.5, 4.5), R >= 6 around garden (-22, 14)
    const safeTreeSpots: [number, number, number, number][] = [];
    for (const [tx, ty, tz, ts] of treeSpots) {
      let x = tx;
      let z = tz;
      const dVillage = Math.hypot(x + 6.0, z - 2.0);
      if (dVillage < 9.5) {
        const ang = Math.atan2(z - 2.0, x + 6.0) || 0.8;
        x = -6.0 + Math.cos(ang) * 9.8;
        z = 2.0 + Math.sin(ang) * 9.8;
      }
      const dLake = Math.hypot(x - 12.5, z - 4.5);
      if (dLake < 10.0) {
        const ang = Math.atan2(z - 4.5, x - 12.5) || -0.6;
        x = 12.5 + Math.cos(ang) * 10.2;
        z = 4.5 + Math.sin(ang) * 10.2;
      }
      const dGarden = Math.hypot(x + 22.0, z - 14.0);
      if (dGarden < 6.5) {
        const ang = Math.atan2(z - 14.0, x + 22.0) || 2.1;
        x = -22.0 + Math.cos(ang) * 6.8;
        z = 14.0 + Math.sin(ang) * 6.8;
      }
      safeTreeSpots.push([x, ty, z, ts]);
    }

    const allSpecs = [...treeSpecs, ...rockSpecs, ...foliageSpecs];
    const loaded = await Promise.allSettled(allSpecs.map((s) => this.glbLoader.loadGlbModel(s.url, s.targetHeight)));
    if (this.destroyed || this.inHouse() || this.islandGroup !== parentGroup) return;

    let anyFailed = false;
    const glbGroup = new THREE.Group();
    const dummy = new THREE.Object3D();
    const childMat = new THREE.Matrix4();
    const instMat = new THREE.Matrix4();

    const addInstancedGroup = (
      specs: { url: string; targetHeight: number }[],
      offset: number,
      spots: [number, number, number, number][],
      pickType: (spot: [number, number, number, number], idx: number) => number,
      useSpotScale: boolean,
      castShadows: boolean
    ) => {
      specs.forEach((spec, typeIdx) => {
        const res = loaded[offset + typeIdx];
        if (res.status !== 'fulfilled') {
          anyFailed = true;
          console.warn('[SpendlyWorld] Failed to load nature GLB, keeping fallback:', spec.url, res.reason);
          return;
        }
        const indices = spots
          .map((s, idx) => ({ s, idx }))
          .filter(({ s, idx }) => pickType(s, idx) === typeIdx)
          .map(({ idx }) => idx);
        if (indices.length === 0) return;

        const root = res.value;
        root.updateMatrixWorld(true);
        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const inst = new THREE.InstancedMesh(obj.geometry, obj.material, indices.length);
          inst.castShadow = castShadows;
          inst.receiveShadow = true;
          if (castShadows && obj.customDepthMaterial) inst.customDepthMaterial = obj.customDepthMaterial;
          childMat.copy(obj.matrixWorld);

          indices.forEach((spotIdx, i) => {
            const [x, y, z, spotScale] = spots[spotIdx];
            const scale = useSpotScale ? spotScale : 0.85 + ((spotIdx * 37) % 31) * 0.01;
            const rotY = ((spotIdx * 137.5) % 360) * (Math.PI / 180);
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            instMat.multiplyMatrices(dummy.matrix, childMat);
            inst.setMatrixAt(i, instMat);
          });
          inst.instanceMatrix.needsUpdate = true;
          glbGroup.add(inst);
        });
      });
    };

    // Tree mix: 0..11 single-A, 12..23 round-a (68.6% green/round), 24..31 pine (22.9%), 32..34 maple (8.6%)
    addInstancedGroup(
      treeSpecs,
      0,
      safeTreeSpots,
      (_, idx) => (idx < 12 ? 0 : idx < 24 ? 1 : idx < 32 ? 2 : 3),
      false,
      true
    );
    addInstancedGroup(rockSpecs, treeSpecs.length, rockSpots, () => 0, true, false);
    addInstancedGroup(
      foliageSpecs,
      treeSpecs.length + rockSpecs.length,
      flowerSpots,
      (_, idx) => idx % foliageSpecs.length,
      true,
      false
    );

    if (glbGroup.children.length > 0) {
      this.glbTreeGroup = glbGroup;
      glbGroup.visible = this.useGlbTrees();
      parentGroup.add(glbGroup);
      if (!anyFailed) {
        fallbackGroup.visible = !this.useGlbTrees();
      }
      if (this.renderer && this.scene && this.camera) {
        this.renderer.shadowMap.needsUpdate = true;
        if (this.composer && this.bloomEnabled) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
        if (this.isDev) this.drawCalls.set(this.renderer.info.render.calls);
      }
    }
  }

  private async loadVillagePropsInstanced(village: THREE.Group): Promise<void> {
    const kay = '/assets/world/models/medieval-kaykit';
    // KayKit wooden props (fences, barrels, crates) via InstancedMesh (3 draw calls)
    const propSpecs: Array<{ url: string; targetHeight: number; spots: [number, number, number][] }> = [
      {
        url: `${kay}/fence-wood-straight.glb`,
        targetHeight: WORLD_HEIGHTS.fence,
        spots: [[4.5, 5.2, 0.2], [-4.8, 6.2, -0.25], [7.8, 2.0, 1.35], [-8.0, 1.5, 1.5], [1.5, -7.8, 0.1]]
      },
      {
        url: `${kay}/barrel.glb`,
        targetHeight: WORLD_HEIGHTS.prop,
        spots: [[-6.2, -1.8, 0.4], [-6.5, -1.2, 1.1], [5.8, -2.8, -0.3], [2.6, 5.8, 0.8], [-4.8, 4.4, 0.2]]
      },
      {
        url: `${kay}/crate-A-big.glb`,
        targetHeight: WORLD_HEIGHTS.prop,
        spots: [[-6.2, -3.0, 0.3], [5.5, -4.0, 0.5], [-1.8, -6.5, -0.4], [3.2, 5.4, 0.9]]
      }
    ];

    const loaded = await Promise.allSettled(propSpecs.map((p) => this.glbLoader.loadGlbModel(p.url, p.targetHeight)));
    if (this.destroyed || this.inHouse()) return;

    const propsGroup = new THREE.Group();
    const dummy = new THREE.Object3D();
    const childMat = new THREE.Matrix4();
    const instMat = new THREE.Matrix4();

    propSpecs.forEach((spec, idx) => {
      const res = loaded[idx];
      if (res.status !== 'fulfilled') {
        console.warn('[SpendlyWorld] Failed to load village prop GLB:', spec.url, res.reason);
        return;
      }
      const root = res.value;
      root.updateMatrixWorld(true);
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const inst = new THREE.InstancedMesh(obj.geometry, obj.material, spec.spots.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        childMat.copy(obj.matrixWorld);
        spec.spots.forEach(([px, pz, rotY], i) => {
          dummy.position.set(px, 0, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          instMat.multiplyMatrices(dummy.matrix, childMat);
          inst.setMatrixAt(i, instMat);
        });
        inst.instanceMatrix.needsUpdate = true;
        propsGroup.add(inst);
      });
    });

    if (propsGroup.children.length > 0) {
      propsGroup.visible = this.useGlbTrees();
      this.modelSlots.push({ fallback: new THREE.Group(), glb: propsGroup });
      village.add(propsGroup);
    }
  }

  private getZoneMarkerOffsets(code: string): { badgeY: number; questY: number } {
    switch (code) {
      case 'achievement-mountain':
        return { badgeY: 16.0, questY: 27.0 };
      case 'future-expansion':
        return { badgeY: 2.6, questY: 3.2 };
      case 'emerald-village':
        return { badgeY: 5.5, questY: 7.2 };
      case 'savings-forest':
        return { badgeY: 6.2, questY: 8.2 };
      case 'dream-district':
        return { badgeY: 9.8, questY: 11.5 };
      default:
        return { badgeY: 2.6, questY: 3.8 };
    }
  }

  private attachGlbToGroup(
    group: THREE.Group,
    url: string,
    fallbackBuilder: () => THREE.Object3D,
    options?: {
      targetHeight?: number;
      position?: [number, number, number];
      rotationY?: number;
      castShadow?: boolean;
      onGlbLoaded?: (model: THREE.Group) => void;
    }
  ): THREE.Group {
    const slot = new THREE.Group();
    if (options?.position) slot.position.set(options.position[0], options.position[1], options.position[2]);
    if (typeof options?.rotationY === 'number') slot.rotation.y = options.rotationY;

    const fallback = fallbackBuilder();
    slot.add(fallback);
    const slotRecord: { fallback: THREE.Object3D; glb: THREE.Object3D | null } = { fallback, glb: null };
    this.modelSlots.push(slotRecord);
    group.add(slot);

    void this.glbLoader
      .loadGlbModel(url, options?.targetHeight)
      .then((model) => {
        if (this.destroyed) return;
        if (options?.castShadow === false) {
          model.traverse((obj) => {
            if (obj instanceof THREE.Mesh) obj.castShadow = false;
          });
        }
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        if (Math.abs(box.min.y) > 0.001) {
          model.position.y -= box.min.y;
          model.updateMatrixWorld(true);
        }
        slot.add(model);
        slotRecord.glb = model;
        const useNew = this.useGlbTrees();
        model.visible = useNew;
        fallback.visible = !useNew;
        options?.onGlbLoaded?.(model);
        if (this.renderer && this.scene && this.camera) {
          this.renderer.shadowMap.needsUpdate = true;
          if (this.composer && this.bloomEnabled) this.composer.render();
          else this.renderer.render(this.scene, this.camera);
          if (this.isDev) this.drawCalls.set(this.renderer.info.render.calls);
        }
      })
      .catch((err) => {
        console.warn('[World] Failed to load building GLB, keeping fallback:', url, err);
      });

    return slot;
  }

  private buildLandmarks(group: THREE.Group): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, map: this.makeProcTex('wood', 2, 2), roughness: 0.82 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, map: this.makeProcTex('stucco', 2, 2), roughness: 0.8 });
    const roofTerracotta = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.72 });
    const roofPeach = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.72 });
    const roofSky = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.72 });

    const makeCottage = (cx: number, cz: number, rotY: number, scale: number, roofKind: 'terracotta' | 'peach' | 'sky' = 'terracotta', withSmoke = false) => {
      const c = new THREE.Group();
      c.position.set(cx, 0, cz);
      c.rotation.y = rotY;
      c.scale.setScalar(scale);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.2, 1.7), stoneMat);
      plinth.position.y = 0.1;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.05, 1.4), wallMat);
      wall.position.y = 0.72;
      wall.castShadow = true;
      const rMat = roofKind === 'peach' ? roofPeach : roofKind === 'sky' ? roofSky : roofTerracotta;
      const roofL = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.72), rMat);
      roofL.position.set(-0.46, 1.52, 0);
      roofL.rotation.z = 0.62;
      roofL.castShadow = true;
      const roofR = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.72), rMat);
      roofR.position.set(0.46, 1.52, 0);
      roofR.rotation.z = -0.62;
      roofR.castShadow = true;
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.75, 12), stoneMat);
      chimney.position.set(0.45, 1.78, -0.35);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.08), woodMat);
      door.position.set(-0.25, 0.5, 0.71);
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.06), woodMat);
      winFrame.position.set(0.38, 0.74, 0.7);
      const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.08), this.windowMat!);
      win1.position.set(0.38, 0.74, 0.72);
      c.add(plinth, wall, roofL, roofR, chimney, door, winFrame, win1);
      if (withSmoke) {
        const smokeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.6, roughness: 1 });
        for (let i = 0; i < 3; i++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + i * 0.04, 10, 10), smokeMat);
          puff.position.set(0.45, 2.3 + i * 0.38, -0.35);
          c.add(puff);
          this.smokePuffs.push(puff);
        }
      }
      return c;
    };

    // 1. Emerald Village Cluster (Center of Island, Open R=8 Plaza, home-A/B, market, well, windmill on rim)
    const village = new THREE.Group();
    village.position.set(-6.0, 0.33, 2.0);
    village.userData['regionCode'] = 'emerald-village';
    const kay = '/assets/world/models/medieval-kaykit';
    const villageBuildings: Array<{
      url: string;
      x: number;
      z: number;
      height: number;
      rotY?: number;
      fallbackScale: number;
      roof: 'terracotta' | 'peach' | 'sky';
    }> = [
      { url: `${kay}/home-A.glb`, x: -0.6, z: -7.8, height: WORLD_HEIGHTS.houseA, fallbackScale: 0.94, roof: 'terracotta' },
      { url: `${kay}/home-B.glb`, x: 6.8, z: -4.0, height: WORLD_HEIGHTS.houseB, fallbackScale: 0.88, roof: 'terracotta' },
      { url: `${kay}/market.glb`, x: -7.5, z: -2.4, height: WORLD_HEIGHTS.market, fallbackScale: 0.9, roof: 'peach' },
      { url: `${kay}/home-A.glb`, x: -6.2, z: 5.8, height: WORLD_HEIGHTS.houseA, fallbackScale: 0.84, roof: 'sky' },
      { url: `${kay}/home-B.glb`, x: 3.6, z: 7.0, height: WORLD_HEIGHTS.houseB, fallbackScale: 0.86, roof: 'peach' },
      { url: `${kay}/well.glb`, x: 0.4, z: -0.4, height: WORLD_HEIGHTS.well, rotY: 0.35, fallbackScale: 0.5, roof: 'sky' }
    ];
    for (const h of villageBuildings) {
      const facePlazaRot = h.rotY ?? Math.atan2(-h.x, -h.z);
      this.attachGlbToGroup(
        village,
        h.url,
        () => makeCottage(0, 0, 0, h.fallbackScale, h.roof, h.roof === 'terracotta'),
        { targetHeight: h.height, position: [h.x, 0, h.z], rotationY: facePlazaRot, castShadow: !h.url.includes('well.glb') }
      );
    }
    // Focal Windmill on rim of Emerald Village (7.6 units = 2.4x house)
    this.attachGlbToGroup(
      village,
      `${kay}/windmill.glb`,
      () => makeCottage(0, 0, 0, 1.15, 'terracotta'),
      {
        targetHeight: WORLD_HEIGHTS.windmill,
        position: [7.8, 0, -7.2],
        rotationY: -0.45,
        onGlbLoaded: (model) => {
          const blades = model.getObjectByName('building_windmill_top_fan_green');
          if (blades) this.glbWindmillBlades = blades;
        }
      }
    );
    // KayKit wooden props (fences, barrels, crates) via InstancedMesh
    void this.loadVillagePropsInstanced(village);

    // Instanced Signposts along main paths (2 draw calls total)
    const signCoords: [number, number, number, number][] = [
      [1.2, 0.33, 3.8, 0.4],
      [-10.0, 0.33, 5.2, -0.3],
      [-4.0, 0.33, 15.0, -0.7]
    ];
    const pDummy = new THREE.Object3D();
    const signPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6), woodMat, signCoords.length);
    const signBoardInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.26, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 }),
      signCoords.length
    );
    signCoords.forEach(([sx, sy, sz, srot], idx) => {
      pDummy.position.set(sx, sy + 0.45, sz);
      pDummy.rotation.set(0, srot, 0);
      pDummy.scale.setScalar(1);
      pDummy.updateMatrix();
      signPostInst.setMatrixAt(idx, pDummy.matrix);
      pDummy.position.set(sx, sy + 0.78, sz);
      pDummy.updateMatrix();
      signBoardInst.setMatrixAt(idx, pDummy.matrix);
    });
    signPostInst.instanceMatrix.needsUpdate = true;
    signBoardInst.instanceMatrix.needsUpdate = true;
    group.add(signPostInst, signBoardInst);

    // Instanced Pathway Lanterns (2 draw calls total)
    const lanternSpots: [number, number, number][] = [
      [-2.0, 0.33, 2.5], [4.5, 0.33, 3.8], [-13.5, 0.33, 7.8],
      [-2.0, 0.33, 21.5], [-11.5, 0.33, -2.5], [19.0, 0.55, -4.0]
    ];
    const lanPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 1.05, 8), woodMat, lanternSpots.length);
    const lanBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 10, 8), this.windowMat!, lanternSpots.length);
    lanternSpots.forEach(([lx, ly, lz], idx) => {
      pDummy.position.set(lx, ly + 0.52, lz);
      pDummy.rotation.set(0, 0, 0);
      pDummy.scale.setScalar(1);
      pDummy.updateMatrix();
      lanPostInst.setMatrixAt(idx, pDummy.matrix);
      pDummy.position.set(lx, ly + 1.1, lz);
      pDummy.updateMatrix();
      lanBulbInst.setMatrixAt(idx, pDummy.matrix);
    });
    lanPostInst.instanceMatrix.needsUpdate = true;
    lanBulbInst.instanceMatrix.needsUpdate = true;
    group.add(lanPostInst, lanBulbInst);

    // Soft Night PointLights for Village & Crystal Lake
    const vLight = new THREE.PointLight(0xfbbf24, 0, 22, 1.5);
    vLight.position.set(-6.0, 2.8, 2.0);
    group.add(vLight);
    this.villageLight = vLight;

    const cLight = new THREE.PointLight(0x38bdf8, 0.35, 18, 1.5);
    cLight.position.set(12.5, 2.5, 4.5);
    group.add(cLight);
    this.crystalLight = cLight;

    group.add(village);
    this.interactiveMeshes.push(village);

    // 2. Savings Forest Elder Spirit Tree (NW Cape End of Island)
    const forest = new THREE.Group();
    forest.position.set(-28.0, 1.15, -16.0);
    forest.userData['regionCode'] = 'savings-forest';
    const buildFallbackElderTree = () => {
      const fg = new THREE.Group();
      fg.scale.setScalar(1.35);
      const fTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 1.9, 14), woodMat);
      fTrunk.position.y = 0.95;
      fTrunk.castShadow = true;
      const fMat1 = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.78 });
      const fMat2 = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.75 });
      const fc1 = new THREE.Mesh(new THREE.SphereGeometry(1.35, 18, 14), fMat1);
      fc1.position.set(0, 2.35, 0);
      fc1.castShadow = true;
      const fc2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), fMat2);
      fc2.position.set(0.6, 2.65, 0.4);
      const fc3 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), fMat2);
      fc3.position.set(-0.6, 2.55, -0.35);
      const acornMat = new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xd97706, emissiveIntensity: 0.35 });
      const a1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), acornMat);
      a1.position.set(0.8, 1.7, 0.5);
      fg.add(fTrunk, fc1, fc2, fc3, a1);
      return fg;
    };
    this.attachGlbToGroup(
      forest,
      '/assets/world/models/nature-quaternius/tree-round-a.glb',
      buildFallbackElderTree,
      { targetHeight: WORLD_HEIGHTS.treeTall * 1.3, position: [0, 0, 0] }
    );
    group.add(forest);
    this.interactiveMeshes.push(forest);

    // 3. Crystal Lake Sanctuary (Next to Emerald Village — Natural Stone Pedestal + Glowing Crystal)
    const lakeZone = new THREE.Group();
    lakeZone.position.set(12.5, 0.34, 4.5);
    lakeZone.scale.setScalar(1.35);
    lakeZone.userData['regionCode'] = 'crystal-lake';
    const pedBottom = new THREE.DodecahedronGeometry(0.95, 0);
    pedBottom.scale(1.25, 0.48, 1.15);
    pedBottom.translate(0, 0.2, 0);
    const pedMid = new THREE.DodecahedronGeometry(0.66, 0);
    pedMid.scale(1.1, 0.55, 1.0);
    pedMid.rotateY(0.6);
    pedMid.translate(0, 0.54, 0);
    const pedGeo = mergeGeometries([pedBottom, pedMid]) ?? pedBottom;
    pedBottom.dispose();
    pedMid.dispose();
    const pedMesh = new THREE.Mesh(
      pedGeo,
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, flatShading: true })
    );
    pedMesh.receiveShadow = true;
    const cGroup = new THREE.Group();
    cGroup.position.y = 1.45;
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      flatShading: true
    });
    const mainGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.68), gemMat);
    mainGem.scale.set(0.82, 1.45, 0.82);
    const shard1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), gemMat);
    shard1.position.set(0.85, 0.1, 0.15);
    shard1.rotation.z = -0.35;
    const shard2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), gemMat);
    shard2.position.set(-0.78, -0.05, -0.2);
    shard2.rotation.z = 0.4;
    cGroup.add(mainGem, shard1, shard2);
    this.crystalGroup = cGroup;
    lakeZone.add(pedMesh, cGroup);
    group.add(lakeZone);
    this.interactiveMeshes.push(lakeZone);

    // 4. Achievement Mountain Range (3 Peaks on back rim <= 20% area + 2 gentle hills)
    const mtn = new THREE.Group();
    mtn.position.set(-2.0, 1.9, -37.0);
    mtn.userData['regionCode'] = 'achievement-mountain';
    const mtnRockMat = new THREE.MeshStandardMaterial({ color: 0xa5b4fc, roughness: 0.85 });
    const mtnDarkMat = new THREE.MeshStandardMaterial({ color: 0xb8a99a, roughness: 0.88 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.75 });
    const buildFallbackMtn = () => {
      const fg = new THREE.Group();
      const pMain = new THREE.Mesh(new THREE.ConeGeometry(5.6, 11.2, 8), mtnRockMat);
      pMain.position.y = 5.4;
      pMain.castShadow = true;
      const snowMain = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.4, 8), snowMat);
      snowMain.position.y = 8.9;
      const pLeft = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.2, 7), mtnDarkMat);
      pLeft.position.set(-4.6, 3.9, 1.4);
      pLeft.castShadow = true;
      const snowL = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.0, 7), snowMat);
      snowL.position.set(-4.6, 6.6, 1.4);
      const pRight = new THREE.Mesh(new THREE.ConeGeometry(4.0, 7.6, 7), mtnDarkMat);
      pRight.position.set(4.5, 3.6, 1.1);
      pRight.castShadow = true;
      const snowR = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.7, 7), snowMat);
      snowR.position.set(4.5, 6.1, 1.1);
      const pBack = new THREE.Mesh(new THREE.ConeGeometry(3.4, 6.4, 7), mtnRockMat);
      pBack.position.set(1.8, 3.1, -2.5);
      pBack.castShadow = true;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xf4c76a, emissive: 0xf4c76a, emissiveIntensity: 0.85 })
      );
      beacon.position.y = 11.4;
      fg.add(pMain, snowMain, pLeft, snowL, pRight, snowR, pBack, beacon);
      return fg;
    };
    this.attachGlbToGroup(mtn, `${kay}/mountain-A-grass-trees.glb`, buildFallbackMtn, { targetHeight: 26.0, position: [0, -0.4, 0] });
    this.attachGlbToGroup(mtn, `${kay}/mountain-B-grass-trees.glb`, () => new THREE.Group(), { targetHeight: 19.5, position: [-10.0, -0.6, 1.5], rotationY: 0.4, castShadow: false });
    this.attachGlbToGroup(mtn, `${kay}/mountain-C-grass-trees.glb`, () => new THREE.Group(), { targetHeight: 18.0, position: [10.0, -0.6, 1.2], rotationY: -0.5, castShadow: false });
    this.attachGlbToGroup(mtn, `${kay}/hills-A-trees.glb`, () => new THREE.Group(), { targetHeight: 7.8, position: [-7.5, -1.5, 11.0], rotationY: 0.3, castShadow: false });
    this.attachGlbToGroup(mtn, `${kay}/hills-B-trees.glb`, () => new THREE.Group(), { targetHeight: 6.8, position: [6.5, -1.5, 9.5], rotationY: -0.4, castShadow: false });
    group.add(mtn);
    this.interactiveMeshes.push(mtn);

    // 5. Dream District Tower (9.0) + Cottage on NE Hill
    const dream = new THREE.Group();
    dream.position.set(25.0, 1.25, -14.0);
    dream.userData['regionCode'] = 'dream-district';
    const buildFallbackDream = () => {
      const dg = new THREE.Group();
      const dBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 0.45, 20), stoneMat);
      dBase.position.y = 0.22;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 2.6, 20), wallMat);
      tower.position.y = 1.65;
      tower.castShadow = true;
      const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.1), this.windowMat!);
      dWin.position.set(0, 1.4, 0.9);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.15, 20), new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.65 }));
      cap.position.y = 3.5;
      cap.castShadow = true;
      const blades = new THREE.Group();
      blades.position.set(0, 2.45, 0.92);
      const sailMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (Math.PI / 2) * i;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.4, 0.06), woodMat);
        spar.position.y = 0.72;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.03), sailMat);
        cloth.position.set(0.22, 0.85, 0.02);
        arm.add(spar, cloth);
        blades.add(arm);
      }
      this.windmillBlades = blades;
      dg.add(dBase, tower, dWin, cap, blades, makeCottage(-2.4, 1.2, 0.4, 0.72, 'sky'));
      return dg;
    };
    this.attachGlbToGroup(dream, `${kay}/tower-A.glb`, buildFallbackDream, { targetHeight: WORLD_HEIGHTS.tower, position: [0, 0, 0], rotationY: -0.35 });
    this.attachGlbToGroup(dream, `${kay}/home-B.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.houseB, position: [-3.4, 0, 1.8], rotationY: 0.45, castShadow: false });
    group.add(dream);
    this.interactiveMeshes.push(dream);

    // 6. Adventure Harbor (South Bay opposite Mountains — Kenney Pirate CC0 GLB + fallback)
    const kenneyPirate = '/assets/world/models/kenney-pirate';
    const harbor = new THREE.Group();
    harbor.position.set(4.0, -0.12, 46.5);
    harbor.rotation.y = 0.1;
    harbor.userData['regionCode'] = 'adventure-harbor';
    const buildFallbackPier = () => {
      const pGroup = new THREE.Group();
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 4.2), woodMat);
      pier.position.set(0, 0.14, 1.2);
      const postGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.95, 8);
      const postInst = new THREE.InstancedMesh(postGeo, woodMat, 8);
      const hDummy = new THREE.Object3D();
      let pIdx = 0;
      for (let pz = -0.3; pz <= 2.8; pz += 1.05) {
        for (const px of [-0.65, 0.65]) {
          hDummy.position.set(px, -0.18, pz);
          hDummy.updateMatrix();
          postInst.setMatrixAt(pIdx++, hDummy.matrix);
        }
      }
      postInst.instanceMatrix.needsUpdate = true;
      pGroup.add(pier, postInst);
      return pGroup;
    };
    const buildFallbackBoat = () => {
      const bGroup = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.2, 8, 12), wallMat);
      hull.rotation.x = Math.PI / 2;
      hull.scale.set(1.05, 1.0, 0.52);
      const cabinGeo = new THREE.BoxGeometry(0.6, 0.32, 0.65);
      cabinGeo.translate(0, 0.25, -0.22);
      const mastGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.85, 8);
      mastGeo.translate(0, 1.05, 0.08);
      const woodBoatGeo = mergeGeometries([cabinGeo, mastGeo]) ?? cabinGeo;
      cabinGeo.dispose();
      mastGeo.dispose();
      const sail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.82, 1.45, 10, 1, false, 0, Math.PI * 0.72),
        new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.6, side: THREE.DoubleSide })
      );
      sail.position.set(0, 1.1, 0.12);
      bGroup.add(hull, new THREE.Mesh(woodBoatGeo, woodMat), sail);
      return bGroup;
    };
    this.attachGlbToGroup(harbor, `${kenneyPirate}/structure-platform-dock.glb`, buildFallbackPier, {
      targetHeight: 1.45,
      position: [0, -0.18, 1.1],
      rotationY: 0,
      castShadow: false
    });
    this.harborBoat = this.attachGlbToGroup(harbor, `${kenneyPirate}/ship-small.glb`, buildFallbackBoat, {
      targetHeight: 3.4,
      position: [2.25, -0.22, 3.4],
      rotationY: 0.45
    });
    group.add(harbor);
    this.interactiveMeshes.push(harbor);

    // 7. Collectors' Garden & Flower/Farm Meadow beside Village
    const garden = new THREE.Group();
    garden.position.set(-22.0, 0.33, 14.0);
    garden.scale.setScalar(1.05);
    garden.userData['regionCode'] = 'collectors-garden';
    const gBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.24, 18), stoneMat);
    gBase.position.y = 0.12;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xa7f3d0, transparent: true, opacity: 0.55, roughness: 0.15 })
    );
    dome.position.y = 0.24;
    garden.add(gBase, dome);
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/nature-quaternius/flowers-a.glb',
      () => {
        const fg = new THREE.Group();
        const bloom1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf472b6 }));
        bloom1.position.set(0, 0.24, 0);
        const bloom2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
        bloom2.position.set(0.75, 0.21, -0.45);
        fg.add(bloom1, bloom2);
        return fg;
      },
      { targetHeight: 0.75, position: [-0.35, 0.24, 0.25], castShadow: false }
    );
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/nature-quaternius/flowers-b.glb',
      () => new THREE.Group(),
      { targetHeight: 0.7, position: [0.4, 0.24, -0.2], castShadow: false }
    );
    group.add(garden);
    this.interactiveMeshes.push(garden);

    // 8. Future Expansion Sky Island (Layered Floating Rock + Grass + GLB Tree + Glowing Crystal + Orbiting Shards)
    const sat = new THREE.Group();
    sat.position.set(18.0, 11.5, -26.0);
    sat.scale.setScalar(1.25);
    sat.userData['regionCode'] = 'future-expansion';
    const rockLayer1 = new THREE.DodecahedronGeometry(2.1, 0);
    rockLayer1.scale(1.15, 0.58, 1.0);
    rockLayer1.translate(0, -0.38, 0);
    const rockLayer2 = new THREE.DodecahedronGeometry(1.3, 0);
    rockLayer2.scale(0.95, 0.9, 0.9);
    rockLayer2.rotateY(0.7);
    rockLayer2.translate(0.15, -1.15, -0.1);
    const rockLayer3 = new THREE.DodecahedronGeometry(0.65, 0);
    rockLayer3.translate(-0.15, -1.85, 0.1);
    const sRockGeo = mergeGeometries([rockLayer1, rockLayer2, rockLayer3]) ?? rockLayer1;
    rockLayer1.dispose();
    rockLayer2.dispose();
    rockLayer3.dispose();
    const sRockMesh = new THREE.Mesh(
      sRockGeo,
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, flatShading: true })
    );
    const sGrassCap = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.28, 0.34, 14),
      new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.85, flatShading: true })
    );
    sGrassCap.position.y = 0.08;
    const skyCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45),
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.7,
        flatShading: true
      })
    );
    skyCrystal.scale.set(0.8, 1.55, 0.8);
    skyCrystal.position.set(0.85, 0.85, 0.45);
    sat.add(sRockMesh, sGrassCap, skyCrystal);
    this.attachGlbToGroup(
      sat,
      '/assets/world/models/nature-quaternius/tree-round-a.glb',
      () => new THREE.Group(),
      { targetHeight: 3.1, position: [-0.45, 0.25, -0.25], castShadow: false }
    );
    const satRing = new THREE.Group();
    const miniRockMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88, flatShading: true });
    const mrInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.28, 0), miniRockMat, 5);
    const mrDummy = new THREE.Object3D();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      mrDummy.position.set(Math.cos(a) * 3.1, -0.25 + (i % 2) * 0.45, Math.sin(a) * 3.1);
      mrDummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      mrDummy.scale.set(1.2, 0.75, 0.95);
      mrDummy.updateMatrix();
      mrInst.setMatrixAt(i, mrDummy.matrix);
    }
    mrInst.instanceMatrix.needsUpdate = true;
    satRing.add(mrInst);
    sat.add(satRing);
    this.satRing = satRing;
    this.satelliteGroup = sat;
    group.add(sat);
    this.interactiveMeshes.push(sat);

    // Beach Campfire on Lower Sandy Shore
    const camp = new THREE.Group();
    camp.position.set(-14.0, 0.06, 44.0);
    const cStoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
    const cStoneInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), cStoneMat, 6);
    const cDummy = new THREE.Object3D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      cDummy.position.set(Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52);
      cDummy.updateMatrix();
      cStoneInst.setMatrixAt(i, cDummy.matrix);
    }
    cStoneInst.instanceMatrix.needsUpdate = true;
    camp.add(cStoneInst);
    const log1Geo = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8);
    log1Geo.rotateZ(Math.PI / 2);
    log1Geo.rotateY(0.6);
    log1Geo.translate(0, 0.1, 0);
    const log2Geo = new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8);
    log2Geo.rotateZ(Math.PI / 2);
    log2Geo.rotateY(-0.6);
    log2Geo.translate(0, 0.1, 0);
    const logsGeo = mergeGeometries([log1Geo, log2Geo]) ?? log1Geo;
    log1Geo.dispose();
    log2Geo.dispose();
    const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 8), flameMat1);
    f1.position.y = 0.36;
    this.campfireFlames.push(f1);
    const cfLight = new THREE.PointLight(0xfb923c, 1.2, 8, 1.5);
    cfLight.position.y = 0.8;
    this.campfireLight = cfLight;
    camp.add(new THREE.Mesh(logsGeo, woodMat), f1, cfLight);
    camp.userData['regionCode'] = 'adventure-harbor';
    group.add(camp);
    this.interactiveMeshes.push(camp);
  }

  private buildSkyBodies(scene: THREE.Scene): void {
    // Gradient Sky Dome (#CFEFFF horizon -> #5AA9F0 zenith)
    const sUniforms: Record<string, THREE.IUniform> = {
      uTopColor: { value: new THREE.Color(0x5aa9f0) },
      uHorizonColor: { value: new THREE.Color(0xcfefff) }
    };
    this.skyUniforms = sUniforms;
    const skyGeo = new THREE.SphereGeometry(290, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: sUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying float vY;
        void main() {
          vY = normalize(position).y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        varying float vY;
        void main() {
          float h = smoothstep(0.0, 0.85, clamp(vY * 1.1, 0.0, 1.0));
          gl_FragColor = vec4(mix(uHorizonColor, uTopColor, h), 1.0);
        }
      `
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Glowing Sun aligned with DirectionalLight (-22, 30, -18)
    const celMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
    const cel = new THREE.Mesh(new THREE.SphereGeometry(3.2, 18, 14), celMat);
    cel.position.set(-58, 79, -47);
    scene.add(cel);
    this.celestialBody = cel;
    this.celestialMat = celMat;

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xffe8c2, transparent: true, opacity: 0.28 })
    );
    halo.position.copy(cel.position);
    scene.add(halo);
    this.sunHalo = halo;

    const starCount = 90;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const ang = (i / starCount) * Math.PI * 2 + (i % 7) * 0.4;
      const rad = 45 + (i % 6) * 14;
      starPos[i * 3] = Math.cos(ang) * rad;
      starPos[i * 3 + 1] = 18 + (i % 8) * 4.5;
      starPos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xfef9c3, size: 0.45, transparent: true, opacity: 0.9 });
    const stars = new THREE.Points(starGeo, starMat);
    stars.visible = false;
    scene.add(stars);
    this.starPoints = stars;
  }

  private buildWeather(scene: THREE.Scene): void {
    const count = 120;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = ((i * 19) % 44) - 22;
      pos[i * 3 + 1] = ((i * 13) % 18) + 1;
      pos[i * 3 + 2] = ((i * 23) % 44) - 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.24, transparent: true, opacity: 0.78 });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    scene.add(pts);
    this.weatherPoints = pts;
    this.weatherMat = mat;
  }

  private applyWeather(): void {
    if (!this.weatherPoints || !this.weatherMat) return;
    if (this.weather === 'rain') {
      this.weatherMat.color.setHex(0xbae6fd);
      this.weatherMat.size = 0.24;
      this.weatherPoints.visible = this.quality !== 'low';
    } else if (this.weather === 'snow') {
      this.weatherMat.color.setHex(0xffffff);
      this.weatherMat.size = 0.34;
      this.weatherPoints.visible = this.quality !== 'low';
    } else {
      this.weatherPoints.visible = false;
    }
    this.applyTimeOfDayLighting();
  }

  private applyQuality(): void {
    if (!this.renderer) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (this.quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (this.quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
    }
    this.applyWeather();
  }

  private buildNpcs(scene: THREE.Scene): void {
    this.villagerPatrols.length = 0;
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 });
    const configs: Array<{
      start: [number, number, number];
      end: [number, number, number];
      shirt: number;
      hat: number;
      speech: string;
      url: string;
      pauseTimer: number;
      speed: number;
      progress: number;
    }> = [
      {
        start: [-7.5, 0.33, 0.5],
        end: [-3.2, 0.33, 4.2],
        shirt: 0x0ea5e9,
        hat: 0xfbbf24,
        speech: 'ลุงประมง: วันนี้น้ำใส ปลาชุมน่าดูเลยนะ! 🎣',
        url: '/assets/world/models/characters/rogue.glb',
        pauseTimer: 0.4,
        speed: 0.95,
        progress: 0.15
      },
      {
        start: [-2.0, 0.33, 2.5],
        end: [5.5, 0.33, 4.0],
        shirt: 0xf472b6,
        hat: 0xfde047,
        speech: 'นักเวทสวนดอกไม้: ดอกไม้กำลังบานรับแสงแดดเลย 🌸',
        url: '/assets/world/models/characters/mage.glb',
        pauseTimer: 2.1,
        speed: 0.85,
        progress: 0.65
      },
      {
        start: [-10.0, 0.33, 5.2],
        end: [-17.5, 0.33, 10.8],
        shirt: 0x10b981,
        hat: 0x047857,
        speech: 'นักสำรวจ: เดินชมสวนดอกไม้และท่าเรือกันเถอะ! 🧭',
        url: '/assets/world/models/characters/rogue.glb',
        pauseTimer: 1.2,
        speed: 0.9,
        progress: 0.4
      }
    ];

    for (const cfg of configs) {
      const g = new THREE.Group();
      const startVec = new THREE.Vector3(...cfg.start);
      const endVec = new THREE.Vector3(...cfg.end);
      g.position.lerpVectors(startVec, endVec, cfg.progress);
      g.userData['npcSpeech'] = cfg.speech;

      const fallback = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.22, 0.38, 6, 10),
        new THREE.MeshStandardMaterial({ color: cfg.shirt, roughness: 0.7 })
      );
      body.position.y = 0.42;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), skinMat);
      head.position.y = 0.92;
      const hat = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.22, 12),
        new THREE.MeshStandardMaterial({ color: cfg.hat, roughness: 0.75 })
      );
      hat.position.y = 1.14;
      fallback.add(body, head, hat);
      g.add(fallback);

      scene.add(g);
      this.npcGroups.push(g);
      this.interactiveMeshes.push(g);
      this.villagerPatrols.push({
        group: g,
        fallback,
        glb: null,
        anim: null,
        points: [startVec, endVec],
        progress: cfg.progress,
        dir: 1,
        pauseTimer: cfg.pauseTimer,
        speed: cfg.speed,
        url: cfg.url
      });
    }
    this.explorerNpc = this.npcGroups[2] ?? null;
  }

  private buildAmbientLife(scene: THREE.Scene): void {
    // 1. Night Fireflies around trees & Crystal Lake
    const count = 28;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rad = 4 + (i % 5) * 3.2;
      pos[i * 3] = Math.cos(ang) * rad;
      pos[i * 3 + 1] = 0.9 + (i % 4) * 0.65;
      pos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfef08a,
      size: 0.28,
      transparent: true,
      opacity: 0.9
    });
    const pts = new THREE.Points(geo, mat);
    pts.visible = false;
    scene.add(pts);
    this.fireflyPoints = pts;

    // 2. Daytime Butterflies (4) merged 1 draw call per butterfly
    const wingColors = [0xfda4af, 0xfde047, 0xa5f3fc, 0xddd6fe];
    const wLGeo = new THREE.CircleGeometry(0.16, 6);
    wLGeo.rotateX(-Math.PI / 2);
    wLGeo.translate(-0.1, 0, 0);
    const wRGeo = new THREE.CircleGeometry(0.16, 6);
    wRGeo.rotateX(-Math.PI / 2);
    wRGeo.translate(0.1, 0, 0);
    const bfGeo = mergeGeometries([wLGeo, wRGeo]) ?? wLGeo;
    wLGeo.dispose();
    wRGeo.dispose();
    for (let i = 0; i < 4; i++) {
      const bf = new THREE.Group();
      const matBf = new THREE.MeshBasicMaterial({ color: wingColors[i], side: THREE.DoubleSide });
      bf.add(new THREE.Mesh(bfGeo, matBf));
      bf.position.set(-6 + i * 3.2, 1.5 + (i % 2) * 0.4, 9 - i * 2.2);
      scene.add(bf);
      this.butterflies.push(bf);
    }

    // 3. Golden Fountain Sparkles (40) rising around Crystal Lake
    const spCount = 40;
    const spPos = new Float32Array(spCount * 3);
    for (let i = 0; i < spCount; i++) {
      const ang = (i / spCount) * Math.PI * 2;
      const rad = 0.8 + (i % 5) * 0.65;
      spPos[i * 3] = 12.5 + Math.cos(ang) * rad;
      spPos[i * 3 + 1] = 0.45 + (i % 8) * 0.35;
      spPos[i * 3 + 2] = 4.5 + Math.sin(ang) * rad;
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const spPts = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({ color: 0xfef08a, size: 0.24, transparent: true, opacity: 0.85 })
    );
    scene.add(spPts);
    this.fountainSparkles = spPts;

    // 4. Drifting Leaves (12) floating gently across the island
    const lfCount = 12;
    const lfPos = new Float32Array(lfCount * 3);
    for (let i = 0; i < lfCount; i++) {
      lfPos[i * 3] = -18 + (i * 3.2);
      lfPos[i * 3 + 1] = 2.2 + (i % 4) * 1.1;
      lfPos[i * 3 + 2] = -10 + (i % 5) * 4.8;
    }
    const lfGeo = new THREE.BufferGeometry();
    lfGeo.setAttribute('position', new THREE.BufferAttribute(lfPos, 3));
    const lfPts = new THREE.Points(
      lfGeo,
      new THREE.PointsMaterial({ color: 0x86efac, size: 0.3, transparent: true, opacity: 0.85 })
    );
    scene.add(lfPts);
    this.driftingLeaves = lfPts;
  }

  private setupPostProcessing(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number
  ): void {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.35, 0.6, 0.85);
    composer.addPass(bloom);
    const vignettePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uDarkness: { value: 0.25 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uDarkness;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          float dist = distance(vUv, vec2(0.5));
          float vig = smoothstep(0.45, 0.95, dist) * uDarkness;
          gl_FragColor = vec4(tex.rgb * (1.0 - vig), tex.a);
        }
      `
    });
    composer.addPass(vignettePass);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.bloomPass = bloom;
  }

  private initAutoQuality(): void {
    let tier = typeof window !== 'undefined' && window.innerWidth < 768 ? 3 : 4;
    try {
      const saved = localStorage.getItem('spendly_world_auto_tier');
      if (saved !== null) {
        const n = Number(saved);
        if (n >= 0 && n <= 4) tier = n;
      }
    } catch {}
    this.applyAutoTier(tier, false);
  }

  private applyAutoTier(tier: number, persist = true): void {
    const t = Math.max(0, Math.min(4, tier));
    this.autoTier.set(t);
    this.bloomEnabled = t >= 4;
    if (this.bloomPass) this.bloomPass.enabled = this.bloomEnabled;
    if (this.renderer) {
      this.renderer.shadowMap.enabled = t >= 1;
    }
    if (this.sunLight) {
      const res = t >= 4 && (typeof window === 'undefined' || window.innerWidth >= 768) ? 2048 : 1024;
      if (this.sunLight.shadow.mapSize.x !== res) {
        this.sunLight.shadow.mapSize.set(res, res);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    if (this.fountainSparkles) this.fountainSparkles.visible = t >= 2;
    if (this.driftingLeaves) this.driftingLeaves.visible = t >= 2;
    if (persist) {
      try { localStorage.setItem('spendly_world_auto_tier', String(t)); } catch {}
    }
  }

  private todayGemKey(): string {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `spendly_world_daily_gems_${d.getFullYear()}-${mm}-${dd}`;
  }

  private getCollectedDailyGems(): number[] {
    try {
      const raw = localStorage.getItem(this.todayGemKey());
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  }

  private buildDailyGems(scene: THREE.Scene): void {
    const pool: [number, number, number][] = [
      [-11.5, 0.9, 6.2], [-4.8, 0.9, 10.5], [0.5, 0.9, 8.8], [10.2, 0.9, 11.4],
      [-12.2, 1.65, -5.5], [9.5, 1.7, -4.8], [-1.2, 0.9, -4.2], [13.5, 0.9, 6.8]
    ];
    const daySeed = new Date().getDate();
    const collected = this.getCollectedDailyGems();
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.2
    });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const [gx, gy, gz] = pool[(daySeed + i * 2) % pool.length];
      const g = new THREE.Group();
      g.position.set(gx, gy, gz);
      g.userData['dailyGemIdx'] = i;
      g.visible = !collected.includes(i);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), gemMat);
      star.scale.set(0.9, 1.35, 0.9);
      g.add(star);
      scene.add(g);
      this.dailyGems.push(g);
      this.interactiveMeshes.push(g);
    }
  }

  private buildCompanion(scene: THREE.Scene): void {
    const g = new THREE.Group();
    g.position.copy(this.walkPos);
    g.userData['isCompanion'] = true;

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.42 });
    this.companionBodyMat = bodyMat;
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff9ed, roughness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.15 });
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), bodyMat);
    body.position.y = 0.4;
    body.scale.set(1.06, 0.98, 1.04);
    body.castShadow = true;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 14), creamMat);
    belly.position.set(0, 0.38, 0.17);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.28, 8, 12), bodyMat);
    tail.position.set(0, 0.36, -0.42);
    tail.rotation.x = -0.9;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.37, 24, 18), bodyMat);
    head.position.y = 0.92;
    head.castShadow = true;

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), creamMat);
    snout.position.set(0, 0.85, 0.28);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), darkMat);
    eyeL.position.set(-0.14, 0.96, 0.29);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;

    const specL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), whiteMat);
    specL.position.set(-0.125, 0.985, 0.345);
    const specR = specL.clone();
    specR.position.x = 0.155;

    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), cheekMat);
    cheekL.position.set(-0.23, 0.85, 0.24);
    cheekL.scale.set(1.25, 0.72, 0.5);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.23;

    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 6, 10), bodyMat);
    earL.position.set(-0.22, 1.28, 0);
    earL.rotation.z = 0.18;
    const earR = earL.clone();
    earR.position.x = 0.22;
    earR.rotation.z = -0.18;

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.065, 12, 20), new THREE.MeshStandardMaterial({ color: 0xf4c76a }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.68;
    this.companionScarfMesh = scarf;

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 10, 18), new THREE.MeshStandardMaterial({ color: 0x34d399 }));
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 1.24;
    this.companionCrownMesh = crown;

    const fallback = new THREE.Group();
    fallback.add(body, belly, tail, head, snout, eyeL, eyeR, specL, specR, cheekL, cheekR, earL, earR, scarf, crown);
    fallback.scale.setScalar(0.8);
    g.add(fallback);
    this.playerFallbackGroup = fallback;

    const playerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.58, 32),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    playerRing.rotation.x = -Math.PI / 2;
    playerRing.position.y = 0.04;
    g.add(playerRing);
    this.playerRingMesh = playerRing;

    scene.add(g);
    this.companionGroup = g;
    this.interactiveMeshes.push(g);

    const foxGroup = new THREE.Group();
    foxGroup.position.copy(this.foxPos);
    foxGroup.visible = false;
    scene.add(foxGroup);
    this.foxGroup = foxGroup;

    this.updateCompanionAppearance();
  }

  private async loadGlbCharacters(scene: THREE.Scene): Promise<void> {
    if (this.destroyed || this.inHouse() || this.scene !== scene) return;
    const useNew = this.useGlbTrees();

    const playerTask = this.glbLoader
      .loadAnimatedGlbModel('/assets/world/models/characters/robot.glb', WORLD_HEIGHTS.player)
      .then((res) => {
        if (this.destroyed || this.inHouse() || !this.companionGroup) return;
        const ctrl = new CharacterAnimController(res.scene, res.animations, {
          idle: 'Idle',
          walk: 'Walking',
          run: 'Running',
          wave: 'Wave',
          thumbsUp: 'ThumbsUp'
        });
        res.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });
        this.charAnimControllers.push(ctrl);
        this.playerAnimCtrl = ctrl;
        this.playerGlbModel = res.scene;
        res.scene.visible = useNew;
        if (this.playerFallbackGroup) this.playerFallbackGroup.visible = !useNew;
        this.companionGroup.add(res.scene);
      })
      .catch((err) => console.warn('[World] Failed to load player robot.glb, using fallback:', err));

    const foxTask = this.glbLoader
      .loadAnimatedGlbModel('/assets/world/models/characters/fox.glb', WORLD_HEIGHTS.fox)
      .then((res) => {
        if (this.destroyed || this.inHouse() || !this.foxGroup) return;
        const ctrl = new CharacterAnimController(res.scene, res.animations, {
          idle: 'Survey',
          walk: 'Walk',
          run: 'Run'
        });
        res.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });
        this.charAnimControllers.push(ctrl);
        this.foxAnimCtrl = ctrl;
        this.foxGroup.add(res.scene);
        this.foxGroup.visible = useNew;
      })
      .catch((err) => console.warn('[World] Failed to load companion fox.glb:', err));

    const villagerTasks = this.villagerPatrols.map((vp) =>
      this.glbLoader
        .loadAnimatedGlbModel(vp.url, WORLD_HEIGHTS.villager)
        .then((res) => {
          if (this.destroyed || this.inHouse()) return;
          const ctrl = new CharacterAnimController(res.scene, res.animations, {
            idle: 'Idle',
            walk: 'Walking_A'
          });
          res.scene.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              o.castShadow = false;
              o.receiveShadow = false;
            }
          });
          this.charAnimControllers.push(ctrl);
          vp.anim = ctrl;
          vp.glb = res.scene;
          res.scene.visible = useNew;
          vp.fallback.visible = !useNew;
          vp.group.add(res.scene);
        })
        .catch((err) => console.warn('[World] Failed to load villager GLB, using fallback:', vp.url, err))
    );

    await Promise.allSettled([playerTask, foxTask, ...villagerTasks]);
    if (!this.destroyed && this.renderer && this.scene && this.camera) {
      if (this.composer && this.bloomEnabled) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      if (this.isDev) this.drawCalls.set(this.renderer.info.render.calls);
    }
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
    const isRain = this.weather === 'rain';
    const isSnow = this.weather === 'snow';
    const camDist = this.camera ? this.camera.position.length() : 58;
    const baseNear = Math.max(96, camDist * 1.6);
    const baseFar = Math.max(295, camDist * 4.35);
    const fogNear = isRain ? baseNear * 0.72 : baseNear;
    const fogFar = isRain ? baseFar * 0.78 : baseFar;

    if (this.timeOfDay === 'sunset') {
      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.intensity = isRain ? 0.95 : 1.4;
      this.hemiLight.intensity = 0.85;
      if (this.windowMat) this.windowMat.emissiveIntensity = 1.1;
      if (this.villageLight) this.villageLight.intensity = 0.85;
      if (this.crystalLight) this.crystalLight.intensity = 0.9;
      if (this.fireflyPoints) this.fireflyPoints.visible = true;
      if (this.starPoints) this.starPoints.visible = false;
      if (this.celestialMat) this.celestialMat.color.setHex(0xfb923c);
      if (this.celestialBody) this.celestialBody.position.set(-58, 28, -47);
      if (this.sunHalo && this.celestialBody) this.sunHalo.position.copy(this.celestialBody.position);
      for (const bf of this.butterflies) bf.visible = !isRain;
      const fCol = isRain ? 0x9f6b7a : 0xfda4af;
      if (this.skyFog) { this.skyFog.color.setHex(fCol); this.skyFog.near = fogNear; this.skyFog.far = fogFar; }
      if (this.skyUniforms) {
        (this.skyUniforms['uTopColor'].value as THREE.Color).setHex(isRain ? 0x475569 : 0x6366f1);
        (this.skyUniforms['uHorizonColor'].value as THREE.Color).setHex(fCol);
      }
      if (this.oceanUniforms) {
        (this.oceanUniforms['uFogColor'].value as THREE.Color).setHex(fCol);
        this.oceanUniforms['uFogNear'].value = fogNear;
        this.oceanUniforms['uFogFar'].value = fogFar;
      }
    } else if (this.timeOfDay === 'night') {
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = isRain ? 0.5 : 0.72;
      this.hemiLight.intensity = 0.52;
      if (this.windowMat) this.windowMat.emissiveIntensity = 1.85;
      if (this.villageLight) this.villageLight.intensity = 1.6;
      if (this.crystalLight) this.crystalLight.intensity = 1.75;
      if (this.fireflyPoints) this.fireflyPoints.visible = true;
      if (this.starPoints) this.starPoints.visible = true;
      if (this.celestialMat) this.celestialMat.color.setHex(0xfef9c3);
      if (this.celestialBody) this.celestialBody.position.set(42, 68, -47);
      if (this.sunHalo && this.celestialBody) this.sunHalo.position.copy(this.celestialBody.position);
      for (const bf of this.butterflies) bf.visible = false;
      const fCol = 0x0f172a;
      if (this.skyFog) { this.skyFog.color.setHex(fCol); this.skyFog.near = fogNear; this.skyFog.far = fogFar; }
      if (this.skyUniforms) {
        (this.skyUniforms['uTopColor'].value as THREE.Color).setHex(0x050918);
        (this.skyUniforms['uHorizonColor'].value as THREE.Color).setHex(0x1e293b);
      }
      if (this.oceanUniforms) {
        (this.oceanUniforms['uFogColor'].value as THREE.Color).setHex(fCol);
        this.oceanUniforms['uFogNear'].value = fogNear;
        this.oceanUniforms['uFogFar'].value = fogFar;
      }
    } else if (this.useNewLighting()) {
      this.sunLight.color.setHex(0xffe8c2);
      this.sunLight.intensity = isRain ? 1.2 : isSnow ? 1.55 : 1.75;
      this.sunLight.position.set(-22, 30, -18);
      this.sunLight.shadow.bias = -0.0012;
      this.sunLight.shadow.normalBias = 0.05;
      this.hemiLight.color.setHex(0xc7d8ff);
      this.hemiLight.groundColor.setHex(0x89c482);
      this.hemiLight.intensity = isRain ? 0.95 : 1.25;
      if (this.renderer) this.renderer.toneMappingExposure = 1.1;
      if (this.windowMat) this.windowMat.emissiveIntensity = 0.35;
      if (this.villageLight) this.villageLight.intensity = 0;
      if (this.crystalLight) this.crystalLight.intensity = 0.35;
      if (this.fireflyPoints) this.fireflyPoints.visible = false;
      if (this.starPoints) this.starPoints.visible = false;
      if (this.celestialMat) this.celestialMat.color.setHex(0xfff3c4);
      if (this.celestialBody) this.celestialBody.position.set(-58, 79, -47);
      if (this.sunHalo && this.celestialBody) this.sunHalo.position.copy(this.celestialBody.position);
      for (const bf of this.butterflies) bf.visible = !isRain;
      const fCol = isRain ? 0x94a3b8 : isSnow ? 0xe2e8f0 : 0xcfefff;
      if (this.skyFog) { this.skyFog.color.setHex(fCol); this.skyFog.near = fogNear; this.skyFog.far = fogFar; }
      if (this.skyUniforms) {
        (this.skyUniforms['uTopColor'].value as THREE.Color).setHex(isRain ? 0x64748b : 0x5aa9f0);
        (this.skyUniforms['uHorizonColor'].value as THREE.Color).setHex(fCol);
      }
      if (this.oceanUniforms) {
        (this.oceanUniforms['uFogColor'].value as THREE.Color).setHex(fCol);
        this.oceanUniforms['uFogNear'].value = fogNear;
        this.oceanUniforms['uFogFar'].value = fogFar;
      }
    } else {
      this.sunLight.color.setHex(0xfffbeb);
      this.sunLight.intensity = 1.85;
      this.sunLight.position.set(22, 34, 24);
      this.sunLight.shadow.normalBias = 0;
      this.hemiLight.color.setHex(0xf0f9ff);
      this.hemiLight.groundColor.setHex(0x86efac);
      this.hemiLight.intensity = 1.35;
      if (this.renderer) this.renderer.toneMappingExposure = 1.22;
      if (this.windowMat) this.windowMat.emissiveIntensity = 0.35;
      if (this.villageLight) this.villageLight.intensity = 0;
      if (this.crystalLight) this.crystalLight.intensity = 0.35;
      if (this.fireflyPoints) this.fireflyPoints.visible = false;
      if (this.starPoints) this.starPoints.visible = false;
      if (this.celestialMat) this.celestialMat.color.setHex(0xfef08a);
      if (this.celestialBody) this.celestialBody.position.set(-28, 32, -45);
      for (const bf of this.butterflies) bf.visible = true;
      if (this.skyFog) this.skyFog.color.setHex(0x7dd3fc);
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
          this.renderer.shadowMap.needsUpdate = true;
          if (this.composer && this.bloomEnabled) this.composer.render();
          else this.renderer.render(this.scene, this.camera);
          this.updateOverlays();
        }
        this.fpsFrames++;
        if (t - this.fpsLastMs >= 1000) {
          const fps = Math.round((this.fpsFrames * 1000) / Math.max(1, t - this.fpsLastMs));
          this.fpsFrames = 0;
          this.fpsLastMs = t;
          if (fps < 40 && this.autoTier() > 0) {
            this.lowFpsStreak++;
            if (this.lowFpsStreak >= 3) {
              this.lowFpsStreak = 0;
              this.ngZone.run(() => this.applyAutoTier(this.autoTier() - 1));
            }
          } else {
            this.lowFpsStreak = 0;
          }
          if (this.isDev) {
            const dc = this.renderer?.info.render.calls ?? 0;
            this.ngZone.run(() => {
              this.fpsDisplay.set(fps);
              this.drawCalls.set(dc);
            });
          }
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
    const dt = this.lastSec > 0 ? Math.min(0.05, Math.max(0.001, sec - this.lastSec)) : 0.016;
    this.lastSec = sec;
    this.windUniform.value = sec;
    if (this.oceanUniforms) this.oceanUniforms['uTime'].value = sec;
    if (this.fountainSparkles && this.fountainSparkles.visible) {
      const spAttr = this.fountainSparkles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < spAttr.count; i++) {
        let sy = spAttr.getY(i) + dt * 0.65;
        if (sy > 3.6) sy = 0.45;
        spAttr.setY(i, sy);
      }
      spAttr.needsUpdate = true;
    }
    if (this.driftingLeaves && this.driftingLeaves.visible) {
      const lfAttr = this.driftingLeaves.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < lfAttr.count; i++) {
        let lx = lfAttr.getX(i) + dt * 1.4;
        let ly = lfAttr.getY(i) - dt * 0.35;
        if (lx > 22) lx = -22;
        if (ly < 0.4) ly = 5.2;
        lfAttr.setX(i, lx);
        lfAttr.setY(i, ly);
      }
      lfAttr.needsUpdate = true;
    }
    for (let i = 0; i < this.lakeRipples.length; i++) {
      const rp = this.lakeRipples[i];
      const phase = (sec * 0.45 + i * 0.5) % 1;
      rp.scale.setScalar(0.6 + phase * 2.4);
      (rp.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.55;
    }
    if (this.foamRing && this.foamMat) {
      const wave = Math.sin(sec * 1.4);
      this.foamRing.scale.setScalar(1 + wave * 0.018);
      this.foamMat.opacity = 0.28 + wave * 0.12;
    }
    if (this.fireflyPoints && this.fireflyPoints.visible) {
      this.fireflyPoints.rotation.y = sec * 0.08;
      this.fireflyPoints.position.y = Math.sin(sec * 1.8) * 0.25;
    }
    for (let i = 0; i < this.butterflies.length; i++) {
      const bf = this.butterflies[i];
      if (!bf.visible) continue;
      const ang = sec * 0.75 + i * 1.3;
      bf.position.x = -3.5 + Math.cos(ang) * (3.5 + i * 1.4);
      bf.position.z = 8.5 + Math.sin(ang) * (3.0 + i * 1.1);
      bf.position.y = 1.45 + Math.sin(sec * 3.2 + i) * 0.25;
      bf.rotation.y = -ang;
    }
    if (this.harborBoat) {
      this.harborBoat.position.y = -0.22 + Math.sin(sec * 1.6) * 0.06;
      this.harborBoat.rotation.z = Math.sin(sec * 1.2) * 0.04;
    }
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const p = this.smokePuffs[i];
      const phase = (sec * 0.45 + i * 0.33) % 1;
      p.position.y = 2.15 + phase * 1.25;
      p.scale.setScalar(0.85 + phase * 0.65);
    }
    if (this.windmillBlades) this.windmillBlades.rotation.z = sec * 1.1;
    if (this.glbWindmillBlades) this.glbWindmillBlades.rotation.z = sec * 1.1;
    if (this.crystalGroup) {
      this.crystalGroup.rotation.y = sec * 0.85;
      this.crystalGroup.position.y = 1.25 + Math.sin(sec * 2.2) * 0.14;
    }
    if (this.satelliteGroup) this.satelliteGroup.position.y = 7.2 + Math.sin(sec * 1.4) * 0.24;
    if (this.satRing) this.satRing.rotation.y = sec * 0.5;
    for (let i = 0; i < this.campfireFlames.length; i++) {
      const f = this.campfireFlames[i];
      f.scale.y = 0.85 + Math.sin(sec * 9 + i * 2) * 0.22;
    }
    if (this.campfireLight) this.campfireLight.intensity = 1.1 + Math.sin(sec * 8) * 0.25;
    for (let i = 0; i < this.dailyGems.length; i++) {
      const dg = this.dailyGems[i];
      if (!dg.visible) continue;
      dg.rotation.y = sec * 1.4 + i;
      dg.position.y = 0.9 + Math.sin(sec * 2.2 + i) * 0.16;
    }
    if (this.orbGroup) {
      for (const c of this.orbGroup.children) c.rotation.y = sec * 1.8;
    }
    const cloudSpeed = this.weather === 'wind' ? 0.66 : 0.3;
    for (let i = 0; i < this.cloudGroups.length; i++) {
      const cg = this.cloudGroups[i];
      cg.position.x += cloudSpeed * dt;
      if (cg.position.x > 42) cg.position.x = -42;
      const cMat = cg.userData['cloudMat'] as THREE.MeshStandardMaterial | undefined;
      if (cMat && this.camera) {
        const dist = this.camera.position.distanceTo(cg.position);
        const distFade = THREE.MathUtils.clamp((dist - 10) / 14, 0, 1);
        const proj = cg.position.clone().project(this.camera);
        const topFade = THREE.MathUtils.clamp((0.64 - proj.y) / 0.24, 0, 1);
        cMat.opacity = Math.min(distFade, topFade) * 0.88;
      }
    }
    if (this.weatherPoints && this.weatherPoints.visible) {
      const attr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const fallSpeed = this.weather === 'rain' ? 0.28 : 0.06;
      for (let i = 0; i < attr.count; i++) {
        let py = attr.getY(i) - fallSpeed;
        if (py < 0.2) py = 18;
        attr.setY(i, py);
      }
      attr.needsUpdate = true;
    }
    for (const ctrl of this.charAnimControllers) {
      ctrl.update(dt);
    }

    const lerpAngle = (cur: number, target: number, alpha: number): number => {
      let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * alpha;
    };

    for (let i = 0; i < this.villagerPatrols.length; i++) {
      const vp = this.villagerPatrols[i];
      if (vp.pauseTimer > 0) {
        vp.pauseTimer = Math.max(0, vp.pauseTimer - dt);
        vp.anim?.play('idle', 1);
      } else {
        const a = vp.points[0];
        const b = vp.points[1];
        const segLen = Math.max(0.5, a.distanceTo(b));
        vp.progress += (vp.dir * vp.speed * dt) / segLen;
        if (vp.progress >= 1) {
          vp.progress = 1;
          vp.dir = -1;
          vp.pauseTimer = 1.6 + (i % 3) * 0.7;
        } else if (vp.progress <= 0) {
          vp.progress = 0;
          vp.dir = 1;
          vp.pauseTimer = 1.8 + ((i + 1) % 3) * 0.65;
        }
        const dest = vp.dir === 1 ? b : a;
        const src = vp.dir === 1 ? a : b;
        const yaw = Math.atan2(dest.x - src.x, dest.z - src.z);
        vp.group.rotation.y = lerpAngle(vp.group.rotation.y, yaw, Math.min(1, dt * 8));
        vp.group.position.lerpVectors(a, b, vp.progress);
        vp.anim?.play('walk', vp.speed / 0.9);
      }
    }

    if (this.isWalking) {
      const dist = this.walkPos.distanceTo(this.walkTarget);
      if (dist < 0.08) {
        this.walkPos.copy(this.walkTarget);
        this.isWalking = false;
        this.compJump = 1;
        this.playerAnimCtrl?.play('idle', 1);
        if (this.pendingGemIdx !== null) {
          const gIdx = this.pendingGemIdx;
          this.pendingGemIdx = null;
          const gem = this.dailyGems[gIdx];
          if (gem && gem.visible) {
            gem.visible = false;
            const collected = this.getCollectedDailyGems();
            if (!collected.includes(gIdx)) collected.push(gIdx);
            try { localStorage.setItem(this.todayGemKey(), JSON.stringify(collected)); } catch {}
            const total = collected.length;
            this.ngZone.run(() => {
              this.triggerBurst();
              this.showSpeech(total >= 4 ? 'เก็บคริสตัลครบ 4/4 แล้ว! 🎉' : `เก็บคริสตัล +10 XP (${total}/4) ✨`);
              this.dailyGemCollected.emit(total);
            });
          }
        } else if (this.arrivalMsg) {
          this.showSpeech(this.arrivalMsg);
          this.arrivalMsg = null;
        }
      } else {
        const moveSpeed = dist > 4.5 ? 3.8 : 2.3;
        const step = Math.min(dist, moveSpeed * dt);
        const dx = this.walkTarget.x - this.walkPos.x;
        const dz = this.walkTarget.z - this.walkPos.z;
        const yaw = Math.atan2(dx, dz);
        if (this.companionGroup) {
          this.companionGroup.rotation.y = lerpAngle(this.companionGroup.rotation.y, yaw, Math.min(1, dt * 10));
        }
        this.walkPos.x += (dx / dist) * step;
        this.walkPos.z += (dz / dist) * step;
        this.walkPos.y = THREE.MathUtils.lerp(this.walkPos.y, this.walkTarget.y, step / dist);
        this.playerAnimCtrl?.play(dist > 4.5 ? 'run' : 'walk', moveSpeed / 2.3);
      }
    } else {
      this.playerAnimCtrl?.play('idle', 1);
    }
    if (this.compJump > 0.01) this.compJump *= 0.88;
    else this.compJump = 0;

    if (this.companionGroup) {
      const usingGlbPlayer = !!(this.playerGlbModel && this.useGlbTrees());
      if (usingGlbPlayer) {
        this.companionGroup.scale.setScalar(1);
        this.companionGroup.position.set(this.walkPos.x, this.walkPos.y + this.compJump * 0.65, this.walkPos.z);
      } else {
        const walkHop = this.isWalking ? Math.abs(Math.sin(sec * 12)) * 0.36 : Math.abs(Math.sin(sec * 3.5)) * 0.14;
        const breath = this.isWalking ? 1.45 : 1.45 * (1 + Math.sin(sec * 2.8) * 0.035);
        if (this.playerFallbackGroup) this.playerFallbackGroup.scale.setScalar(breath);
        this.companionGroup.scale.setScalar(1);
        this.companionGroup.position.set(this.walkPos.x, this.walkPos.y + walkHop + this.compJump * 0.75, this.walkPos.z);
      }
    }

    if (this.playerRingMesh) {
      const pulse = 1 + Math.sin(sec * 3.4) * 0.08;
      this.playerRingMesh.scale.set(pulse, pulse, 1);
    }

    if (this.foxGroup) {
      const toPlayerX = this.walkPos.x - this.foxPos.x;
      const toPlayerZ = this.walkPos.z - this.foxPos.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);
      if (distToPlayer > 1.85) {
        const foxSpeed = distToPlayer > 4.0 ? 3.9 : 2.35;
        const stopDist = 1.65;
        const moveDist = Math.min(distToPlayer - stopDist, foxSpeed * dt);
        if (moveDist > 0.001) {
          this.foxPos.x += (toPlayerX / distToPlayer) * moveDist;
          this.foxPos.z += (toPlayerZ / distToPlayer) * moveDist;
          this.foxPos.y = this.walkPos.y;
          const yaw = Math.atan2(toPlayerX, toPlayerZ);
          this.foxGroup.rotation.y = lerpAngle(this.foxGroup.rotation.y, yaw, Math.min(1, dt * 10));
          this.foxAnimCtrl?.play(distToPlayer > 4.0 ? 'run' : 'walk', foxSpeed / 2.2);
        } else {
          this.foxAnimCtrl?.play('idle', 1);
        }
      } else {
        this.foxAnimCtrl?.play('idle', 1);
      }
      this.foxGroup.position.copy(this.foxPos);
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
          const { badgeY } = this.getZoneMarkerOffsets(this.selectedCode);
          const v = new THREE.Vector3(z.x, z.y + badgeY, z.z).project(this.camera);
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

    const markerEls = Array.from(stage.querySelectorAll<HTMLButtonElement>('.quest-exclaim'));
    const safeTop = w < 640 ? 138 : 96;
    const safeBottom = Math.max(safeTop + 20, h - (w < 640 ? 118 : 112));
    const safeLeft = 28;
    const safeRight = Math.max(safeLeft + 40, w - 74);
    let shownMarkers = 0;

    for (const el of markerEls) {
      const code = el.getAttribute('data-zone') ?? '';
      if (this.inHouse() || this.photoMode || shownMarkers >= 3 || !this.hasPendingQuest(code)) {
        el.style.display = 'none';
        continue;
      }
      const z = this.zones3D.find((item) => item.code === code);
      if (!z) {
        el.style.display = 'none';
        continue;
      }
      const { questY: yOffset } = this.getZoneMarkerOffsets(code);
      const v = new THREE.Vector3(z.x, z.y + yOffset, z.z).project(this.camera);
      if (v.z > 1) {
        el.style.display = 'none';
        continue;
      }
      const sx = Math.round((v.x * 0.5 + 0.5) * w);
      const sy = Math.round((-v.y * 0.5 + 0.5) * h);
      if (sx < safeLeft || sx > safeRight || sy < safeTop || sy > safeBottom) {
        el.style.display = 'none';
        continue;
      }
      shownMarkers++;
      el.style.display = 'flex';
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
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
    this.composer?.setSize(w, h);
    this.controls?.update();
    if (this.scene) {
      if (this.composer && this.bloomEnabled) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      this.updateOverlays();
    }
  }

  private disposeThree(): void {
    this.controls?.dispose();
    this.controls = null;
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          obj.dispose();
        }
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }
    for (const tex of this.textures) tex.dispose();
    this.textures.length = 0;
    this.smokePuffs.length = 0;
    this.butterflies.length = 0;
    for (const ctrl of this.charAnimControllers) {
      ctrl.dispose();
    }
    this.charAnimControllers.length = 0;
    this.villagerPatrols.length = 0;
    this.playerAnimCtrl = null;
    this.playerGlbModel = null;
    this.playerFallbackGroup = null;
    this.playerRingMesh = null;
    this.foxAnimCtrl = null;
    this.foxGroup = null;
    this.companionGroup = null;
    this.npcGroups.length = 0;
    this.campfireFlames.length = 0;
    this.dailyGems.length = 0;
    this.lakeRipples.length = 0;
    this.oceanUniforms = null;
    this.skyUniforms = null;
    this.sunHalo = null;
    this.fountainSparkles = null;
    this.driftingLeaves = null;
    this.composer?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.pendingGemIdx = null;
    this.satRing = null;
    this.campfireLight = null;
    this.explorerNpc = null;
    this.harborBoat = null;
    this.foamRing = null;
    this.foamMat = null;
    this.crystalLight = null;
    this.villageLight = null;
    this.fireflyPoints = null;
    this.starPoints = null;
    this.celestialBody = null;
    this.celestialMat = null;
    this.weatherPoints = null;
    this.weatherMat = null;
    this.fallbackTreeGroup = null;
    this.glbTreeGroup = null;
    void this.glbLoader.disposeAll();
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
