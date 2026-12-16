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
import { WorldClockService } from '../services/world-clock.service';
import { CharacterAnimController, GlbLoaderService } from '../services/glb-loader.service';
import { WORLD_SCALE as WORLD_HEIGHTS } from '../config/world-scale.config';
import { ExclusionCircle, LivingMovementSystem } from '../services/living-movement.controller';
import { AnglerRank, FISHING_SPOTS, FishingSpotConfig, FishingSpotId } from '../fishing/fishing.config';
import { FishingService } from '../fishing/fishing.service';
import { FishStallService } from '../fishing/fish-stall.service';
import { FishingEventService } from '../fishing/fishing-event.service';
import {
  FishingSceneService,
  getFishingGrassScale,
  isPointInFishingExclusionZone,
  isPointInFishingRockExclusion
} from '../fishing/fishing-scene.service';
import {
  PLAYER_COLLISION_RADIUS,
  SolidCircleFootprint,
  SolidRectFootprint,
  WorldCollisionService,
  WorldTriggerZone
} from '../services/world-collision.service';
import { WorldCollisionDebugService } from '../services/world-collision-debug.service';
import { RiverService } from '../services/river.service';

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
          @for (ls of lockedFishingSpots; track ls.id) {
            <div class="spot-lock-sign" [attr.data-lock-spot]="ls.id" style="display:none;">
              🔒 Rank {{ ls.requiredRank }} • {{ ls.nameTh }}
            </div>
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

      <!-- Dev-only Before/After Lighting & Model Toggles (hidden during fishing to prevent HUD overlap) -->
      @if ((isDev || collisionDebug.isDev) && !photoMode && fishingScene.sceneState() === 'WORLD') {
        <div class="debug-bar" (pointerdown)="$event.stopPropagation()">
          <button type="button" class="gfx-debug-btn" (click)="toggleRenderPreset()">
            {{ useNewLighting() ? '✨ กราฟิกใหม่' : '🕰️ กราฟิกเดิม' }} • T{{ autoTier() }} • {{ fpsDisplay() }} FPS • {{ drawCalls() }} DC
          </button>
          <button type="button" class="gfx-debug-btn model-debug-btn" (click)="toggleModelPreset()">
            {{ useGlbTrees() ? '🌲 โมเดลใหม่' : '🌳 โมเดลเดิม' }}
          </button>
          <button type="button" class="gfx-debug-btn" (click)="inspectMode.set(!inspectMode()); inspectedObject.set(null)">
            {{ inspectMode() ? '🔍 ปิดตรวจวัตถุ' : '🔍 ตรวจวัตถุ' }}
          </button>
          <button type="button" class="gfx-debug-btn" (click)="collisionDebug.toggleEnabled()">
            {{ collisionDebug.enabled() ? '🟩 ปิด Hitbox' : '🟥 Hitbox' }}
          </button>
          @if (collisionDebug.enabled()) {
            <button type="button" class="gfx-debug-btn" (click)="collisionDebug.toggleLayer('walkable')">
              {{ collisionDebug.showWalkable() ? '✓' : '✕' }} พื้นเดิน
            </button>
            <button type="button" class="gfx-debug-btn" (click)="collisionDebug.toggleLayer('triggers')">
              {{ collisionDebug.showTriggers() ? '✓' : '✕' }} Trigger
            </button>
            <button type="button" class="gfx-debug-btn" (click)="collisionDebug.toggleLayer('agents')">
              {{ collisionDebug.showAgents() ? '✓' : '✕' }} ตัวละคร
            </button>
          }
        </div>
        @if (inspectMode() && inspectedObject(); as info) {
          <div class="inspect-card" (pointerdown)="$event.stopPropagation()">
            <div><strong>{{ info.name }}</strong></div>
            <div>GLB: {{ info.glbUrl }}</div>
            <div>Pos: {{ info.pos }} | Scale: {{ info.scale }}</div>
            <div>Real Height: {{ info.realHeight }} | Fn: {{ info.creator }}</div>
          </div>
        }
      }

      <!-- Contextual Trigger Prompt (Single closest trigger only, never stacks!) -->
      @if (!inHouse() && !photoMode && fishingScene.sceneState() === 'WORLD' && activeTrigger(); as trig) {
        <div class="trig-prompt" (pointerdown)="$event.stopPropagation()">
          @if (trig.actionKind === 'fishing' && trig.spotId) {
            @if (isTriggerSpotUnlocked(trig.spotId)) {
              <button type="button" class="mini-action-btn gold" (click)="onTriggerAction(trig)">
                🎣 ตกปลาที่นี่ • ตอนนี้ตกได้ {{ fishingSvc.getAvailableCountForSpot(trig.spotId) }} ชนิด
              </button>
            } @else {
              <span class="trig-lock-pill">🔒 {{ triggerSpotLockLabel(trig.spotId) }}</span>
            }
          } @else {
            <button type="button" class="mini-action-btn gold" (click)="onTriggerAction(trig)">
              {{ trig.actionKind === 'stall' ? '🏪' : '📜' }} {{ trig.labelTh }}
            </button>
          }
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
    .selected-badge{z-index:5;padding:4px 10px;border-radius:999px;background:rgba(16,185,129,.95);color:#062825;font-size:11px;border:1px solid #ECFDF5;max-width:144px;overflow:hidden;text-overflow:ellipsis}
    .comp-speech{z-index:24;padding:5px 10px;border-radius:12px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:10.5px;max-width:184px;overflow:hidden;text-overflow:ellipsis}
    .quest-exclaim{z-index:4;pointer-events:auto;position:absolute;transform:translate(-50%,-100%);width:26px;height:26px;border-radius:999px;border:2px solid #FFFBEB;background:linear-gradient(135deg,#FBBF24,#F59E0B);color:#062825;font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(245,158,11,.65);animation:questBounce 1.2s ease-in-out infinite}
    @keyframes questBounce{0%,100%{margin-top:0}50%{margin-top:-6px}}
    .house-bar{position:fixed;top:106px;left:10px;right:10px;z-index:10030;display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none}
    .house-bar.embedded{top:102px}
    .house-exit-btn{pointer-events:auto;padding:7px 12px;border-radius:12px;border:1px solid #6EE7B7;background:rgba(6,40,37,.92);color:#ECFDF5;font-size:12px;font-weight:800;cursor:pointer}
    .house-title-pill{padding:6px 12px;border-radius:999px;background:rgba(11,17,32,.85);border:1px solid rgba(244,199,106,.45);color:#FDE68A;font-size:11.5px;font-weight:800}
    .room-quick-bar{position:absolute;left:10px;right:10px;bottom:calc(88px + env(safe-area-inset-bottom,0px));z-index:25;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;pointer-events:auto}
    .room-btn{padding:6px 10px;border-radius:12px;border:1px solid rgba(16,185,129,.45);background:rgba(11,17,32,.88);color:#ECFDF5;font-size:11px;font-weight:700;cursor:pointer}
    .island-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:linear-gradient(180deg,#0D4A42,#062825)}
    .fallback-title{margin:0;font-size:14px;font-weight:800;color:#ECFDF5}.fallback-sub{margin:0;font-size:12px;color:#A7F3D0;max-width:280px}
    .fallback-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .zoom-rack{position:fixed;right:calc(10px + env(safe-area-inset-right,0px));top:50%;transform:translateY(-50%);z-index:10015;display:flex;flex-direction:column;gap:5px;pointer-events:auto;box-sizing:border-box}
    .zoom-btn{width:32px;height:32px;border-radius:10px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.35);color:#ECFDF5;font-size:15px;font-weight:800;cursor:pointer}
    .zoom-reset{font-size:10px;color:#6EE7B7}
    .debug-bar{position:absolute;left:10px;top:144px;z-index:32;display:flex;flex-wrap:wrap;gap:5px;max-width:250px}
    .inspect-card{position:fixed;left:12px;top:116px;z-index:10025;max-width:340px;padding:8px 10px;border-radius:12px;background:rgba(11,17,32,.92);border:1px solid #34D399;color:#E2E8F0;font-size:11px;line-height:1.45;pointer-events:auto}
    .gfx-debug-btn{padding:5px 10px;border-radius:999px;border:1px solid rgba(191,228,255,.45);background:rgba(11,17,32,.82);color:#E0F2FE;font-size:10.5px;font-weight:700;cursor:pointer;backdrop-filter:blur(8px)}
    .trig-prompt{position:fixed;bottom:88px;left:50%;transform:translateX(-50%);z-index:10040;pointer-events:auto}
    .trig-lock-pill{display:inline-block;padding:8px 14px;border-radius:999px;background:rgba(15,23,42,.9);border:1px solid #f43f5e;color:#fda4af;font-size:12px;font-weight:800}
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
    .spot-lock-sign{position:absolute;transform:translate(-50%,-100%);padding:3px 9px;border-radius:999px;background:rgba(15,23,42,.88);border:1px solid rgba(251,191,36,.65);color:#FDE68A;font-size:10.5px;font-weight:800;white-space:nowrap;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.45)}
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
  private readonly clockSvc = inject(WorldClockService);
  private readonly glbLoader = inject(GlbLoaderService);
  readonly fishingSvc = inject(FishingService);
  private readonly fishStallSvc = inject(FishStallService);
  private readonly fishEvents = inject(FishingEventService);
  private readonly riverSvc = inject(RiverService);
  private eventParticles: THREE.Points | null = null;
  private eventParticleMat: THREE.PointsMaterial | null = null;
  readonly fishingScene = inject(FishingSceneService);
  readonly collision = inject(WorldCollisionService);
  readonly collisionDebug = inject(WorldCollisionDebugService);
  readonly activeTrigger = signal<WorldTriggerZone | null>(null);
  private playerPathWaypoints: Array<[number, number]> = [];
  private lastTriggerCheckMs = 0;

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
  @Input() lockedFishingSpots: FishingSpotConfig[] = [];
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
  readonly inspectMode = signal(false);
  readonly inspectedObject = signal<{ name: string; glbUrl: string; pos: string; scale: string; realHeight: string; creator: string } | null>(null);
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
  private rainLines: THREE.LineSegments | null = null;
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
  private cloudInstBig: THREE.InstancedMesh | null = null;
  private cloudInstSmall: THREE.InstancedMesh | null = null;
  private cloudSharedMat: THREE.MeshStandardMaterial | null = null;
  private readonly cloudTargetColor = new THREE.Color(0xffffff);
  private readonly cloudCurrentColor = new THREE.Color(0xffffff);
  private cloudTargetOpacity = 0.88;
  private cloudCurrentOpacity = 0.88;
  private cloudTargetYOffset = 0;
  private cloudCurrentYOffset = 0;
  private cloudSlots: Array<{
    isBig: boolean;
    instIdx: number;
    x: number;
    baseY: number;
    z: number;
    rotY: number;
    scale: number;
    speed: number;
    vis: number;
    targetVis: number;
  }> = [];
  private readonly cloudDummy = new THREE.Object3D();
  private readonly cloudProjVec = new THREE.Vector3();
  private readonly smokePuffs: THREE.Mesh[] = [];
  private readonly butterflies: THREE.Group[] = [];
  private readonly livingMovement = new LivingMovementSystem();
  private getTerrainHeightFn: (x: number, z: number) => number = () => 0.35;
  private readonly waterRipples: Array<{ mesh: THREE.Mesh; age: number; maxAge: number; maxScale: number; vy: number }> = [];
  private readonly livingAnimals: Array<{
    group: THREE.Group;
    kind: 'farm' | 'deer' | 'butterfly' | 'crab' | 'swim';
    origin: THREE.Vector3;
    radius: number;
    speed: number;
    phase: number;
    baseY: number;
  }> = [];
  private grassInstancedMeshes: Array<{ mesh: THREE.InstancedMesh; fullCount: number }> = [];
  private readonly textures: THREE.Texture[] = [];

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private interactiveMeshes: THREE.Object3D[] = [];
  private readonly walkPos = new THREE.Vector3(-8.5, 0.35, 4.0);
  private readonly walkTarget = new THREE.Vector3(-8.5, 0.35, 4.0);
  private isWalking = false;
  private playerRingMesh: THREE.Mesh | null = null;
  private compJump = 0;
  private arrivalMsg: string | null = null;
  private speechText: string | null = null;
  private speechUntil = 0;
  private downX = 0;
  private downY = 0;

  // Vast Island Zone Coordinates (~172x160u island with 3 deep forests & sweeping northern mountain range)
  readonly zones3D: Zone3D[] = [
    { code: 'emerald-village', x: -10.0, y: 0.35, z: 3.0 },
    { code: 'savings-forest', x: -44.0, y: 1.75, z: -18.0 },
    { code: 'crystal-lake', x: 13.0, y: 0.34, z: 3.5 },
    { code: 'achievement-mountain', x: 2.0, y: 3.2, z: -66.0 },
    { code: 'dream-district', x: 42.0, y: 1.75, z: -26.0 },
    { code: 'adventure-harbor', x: -2.5, y: -0.45, z: 47.6 },
    { code: 'collectors-garden', x: -2.0, y: 0.35, z: 18.5 },
    { code: 'future-expansion', x: 32.0, y: 0.35, z: -40.0 }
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
    if (changes['lockedFishingSpots']) {
      this.syncLockedSpotFogs();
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
    this.sfx.playTap();
    if (kind === 'fish') {
      this.showInfoCard.set(false);
      this.fishingSvc.selectSpotAndTravel('lake', 1);
    } else {
      this.compJump = 1;
      this.triggerBurst();
      this.walkTarget.set(-3.5, 0.33, 12.2);
      this.isWalking = true;
      this.arrivalMsg = 'ดอกไม้บานสะพรั่งหอมฟุ้งเลย! 🌸';
      this.showSpeech('กำลังรดน้ำต้นไม้ในสวนสะสม... 🌱');
    }
  }

  private fishingWaypoints: Array<[number, number]> = [];
  private fishingArriveCb: (() => void) | null = null;
  private fishingActiveSpot: FishingSpotConfig | null = null;
  private savedCamBeforeFishing: { pos: THREE.Vector3; target: THREE.Vector3; fov: number } | null = null;
  private fishingCamBasePos = new THREE.Vector3();
  private fishingPropGroup: THREE.Group | null = null;
  private fishingBobber: THREE.Mesh | null = null;

  startFishingTravel(spot: FishingSpotConfig, onArrived: () => void): void {
    this.showInfoCard.set(false);
    this.isWalking = false;
    this.fishingWaypoints = [];
    this.fishingArriveCb = null;
    this.fishingActiveSpot = spot;
    if (this.companionGroup) {
      this.companionGroup.position.copy(this.walkPos);
    }
    this.fishingScene.requestTravelToSpot(spot, () => {
      if (this.companionGroup) {
        this.walkPos.copy(this.companionGroup.position);
        this.walkTarget.copy(this.walkPos);
      }
      onArrived();
    });
  }

  teleportToFishingSpot(spot: FishingSpotConfig): void {
    this.fishingWaypoints = [];
    this.fishingArriveCb = null;
    this.fishingActiveSpot = spot;
    this.isWalking = false;
    this.fishingScene.triggerSkipTravel();
  }

  handleFishingAction(action: 'cast' | 'bite' | 'reel' | 'reset', _spot: FishingSpotConfig): void {
    if (!this.scene) return;
    if (action === 'reset') {
      this.playerAnimCtrl?.play('idle', 1);
      return;
    }
    if (action === 'cast') this.playerAnimCtrl?.play('wave', 1.25);
    else if (action === 'bite') this.playerAnimCtrl?.play('pull', 1.2);
    else if (action === 'reel') this.playerAnimCtrl?.play('thumbsUp', 1.15);
  }

  exitFishingView(): void {
    this.fishingWaypoints = [];
    this.fishingArriveCb = null;
    this.fishingActiveSpot = null;
    this.isWalking = false;
    if (this.companionGroup) {
      this.walkPos.copy(this.companionGroup.position);
      this.walkTarget.copy(this.walkPos);
    }
    this.fishingScene.exitToWorld();
    this.playerAnimCtrl?.play('idle', 1);
    if (this.fishingPropGroup) this.fishingPropGroup.visible = false;
  }

  private lockedSpotFogGroups = new Map<string, THREE.Group>();
  private unlockAnimState: {
    spotId: string;
    fogGroup: THREE.Group | null;
    startPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endPos: THREE.Vector3;
    endTarget: THREE.Vector3;
    startMs: number;
    durationMs: number;
  } | null = null;

  isTriggerSpotUnlocked(spotId: string): boolean {
    const sp = FISHING_SPOTS.find((s) => s.id === spotId);
    return sp ? this.fishingSvc.anglerRank.isSpotUnlocked(sp) : false;
  }

  triggerSpotLockLabel(spotId: string): string {
    const sp = FISHING_SPOTS.find((s) => s.id === spotId);
    return sp ? `ต้อง Rank ${sp.requiredRank} (${sp.nameTh})` : 'ล็อกอยู่';
  }

  onTriggerAction(trig: WorldTriggerZone): void {
    this.sfx.playTap();
    if (trig.actionKind === 'fishing' && trig.spotId) {
      this.fishingSvc.selectSpotAndTravel(trig.spotId, 1);
    } else if (trig.actionKind === 'stall') {
      this.fishStallSvc.openModal();
    } else if (trig.actionKind === 'quest') {
      this.openQuests.emit();
    }
  }

  private syncLockedSpotFogs(): void {
    // Do not block walking; locked fishing spots block fishing via Angler Rank check
    // and display subtle, translucent white-grey mist floating ~1.6u above the water
    // so the flowing river remains clearly visible underneath.
    this.collision.updateLockedSpots([]);
    if (!this.islandGroup) return;

    const lockedIds = new Set<string>();
    for (const sp of FISHING_SPOTS) {
      if (sp.comingSoon) continue;
      if (!this.fishingSvc.anglerRank.isSpotUnlocked(sp)) {
        lockedIds.add(sp.id);
        if (!this.lockedSpotFogGroups.has(sp.id)) {
          const mistGrp = new THREE.Group();
          mistGrp.name = `lockedSpotMist_${sp.id}`;
          const rv = this.riverSvc.getRiverDist(sp.waterPos[0], sp.waterPos[2]);
          const baseWaterY = sp.id === 'harbor' || sp.id === 'deepsea' ? WORLD_HEIGHTS.oceanSurfaceY : rv.waterY;
          mistGrp.position.set(sp.waterPos[0], baseWaterY + 1.6, sp.waterPos[2]);
          const puffMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.96,
            metalness: 0.0,
            transparent: true,
            opacity: 0.44,
            depthWrite: false
          });
          const offsets: Array<[number, number, number, number]> = [
            [0.0, 0.0, 0.0, 1.35],
            [-1.35, 0.12, 0.55, 1.05],
            [1.3, -0.05, -0.45, 1.1],
            [0.2, 0.18, -1.1, 0.95]
          ];
          for (const [ox, oy, oz, rad] of offsets) {
            const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 1), puffMat);
            puff.position.set(ox, oy, oz);
            puff.scale.set(1.45, 0.36, 1.25);
            puff.renderOrder = 4;
            mistGrp.add(puff);
          }
          this.islandGroup.add(mistGrp);
          this.lockedSpotFogGroups.set(sp.id, mistGrp);
        }
      }
    }

    for (const [id, grp] of Array.from(this.lockedSpotFogGroups.entries())) {
      if (!lockedIds.has(id)) {
        this.disposeGroupObjects(grp);
        this.lockedSpotFogGroups.delete(id);
      }
    }
  }

  focusHarborStall(): void {
    if (!this.camera || !this.controls) return;
    this.camera.position.set(-0.5, 4.8, 13.8);
    this.controls.target.set(-4.8, 1.0, 7.8);
    this.controls.update();
  }

  playSpotUnlockAnimation(spot: FishingSpotConfig): void {
    if (!this.camera || !this.controls) return;
    const fogGroup = this.lockedSpotFogGroups.get(spot.id) ?? null;
    this.unlockAnimState = {
      spotId: spot.id,
      fogGroup,
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: new THREE.Vector3(spot.camPos[0] + 6, spot.camPos[1] + 7, spot.camPos[2] + 8),
      endTarget: new THREE.Vector3(spot.standPos[0], spot.standPos[1] + 1.0, spot.standPos[2]),
      startMs: performance.now(),
      durationMs: 1800
    };
    this.triggerBurst();
  }

  private updateEventAtmosphereFx(dt: number, sec: number): void {
    const atm = this.fishEvents.sceneAtmosphere();
    if (!atm || this.autoTier() <= 1 || !this.scene) {
      if (this.eventParticles) this.eventParticles.visible = false;
      return;
    }
    if (!this.eventParticles) {
      const count = 40;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = 3 + Math.random() * 24;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.eventParticleMat = new THREE.PointsMaterial({
        color: new THREE.Color(atm.particleColorHex),
        size: 0.65,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      this.eventParticles = new THREE.Points(geo, this.eventParticleMat);
      this.eventParticles.name = 'fishingEventAtmosphere';
      this.scene.add(this.eventParticles);
    }
    this.eventParticles.visible = true;
    this.eventParticleMat?.color.set(atm.particleColorHex);
    const attr = this.eventParticles.geometry.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i);
      let y = attr.getY(i);
      if (atm.particleMode === 'meteor') {
        x += dt * 7.5;
        y -= dt * 5.2;
        if (y < 2 || x > 55) {
          x = -55 + Math.random() * 65;
          y = 22 + Math.random() * 14;
        }
      } else if (atm.particleMode === 'rise') {
        y += dt * 1.1;
        x += Math.sin(sec + i) * dt * 0.4;
        if (y > 28) y = 2.5;
      } else {
        x += dt * 1.8;
        y += Math.sin(sec * 1.4 + i) * dt * 0.5;
        if (x > 52) x = -52;
      }
      attr.setXYZ(i, x, y, attr.getZ(i));
    }
    attr.needsUpdate = true;
  }

  private updateLockedSpotFogsAndUnlock(sec: number): void {
    let idx = 0;
    for (const [id, grp] of this.lockedSpotFogGroups.entries()) {
      if (this.unlockAnimState?.spotId === id) continue;
      grp.rotation.y = sec * 0.14 + idx;
      grp.position.y += Math.sin(sec * 1.4 + idx) * 0.0025;
      idx++;
    }
    const anim = this.unlockAnimState;
    if (!anim || !this.camera || !this.controls) return;
    const rawT = Math.min(1, (performance.now() - anim.startMs) / anim.durationMs);
    const ease = rawT * rawT * (3 - 2 * rawT);
    this.camera.position.lerpVectors(anim.startPos, anim.endPos, ease);
    this.controls.target.lerpVectors(anim.startTarget, anim.endTarget, ease);
    this.controls.update();
    if (anim.fogGroup) {
      const sc = 1 + ease * 0.95;
      anim.fogGroup.scale.setScalar(sc);
      anim.fogGroup.position.y += 0.025;
      anim.fogGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.opacity = Math.max(0, 0.78 * (1 - ease));
        }
      });
    }
    if (rawT >= 1) {
      if (anim.fogGroup) {
        this.disposeGroupObjects(anim.fogGroup);
        this.lockedSpotFogGroups.delete(anim.spotId);
      }
      this.unlockAnimState = null;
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
    dir.setLength(Math.max(6, dir.length() * 0.72));
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
    if (this.renderer && this.scene) this.renderer.render(this.scene, this.camera);
  }

  zoomOut(): void {
    this.sfx.playTap();
    if (!this.camera || !this.controls) return;
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    dir.setLength(Math.min(210, dir.length() * 1.35));
    this.camera.position.copy(this.controls.target).add(dir);
    this.controls.update();
    if (this.renderer && this.scene) this.renderer.render(this.scene, this.camera);
  }

  private getDefaultCameraPose(w: number, h: number): { pos: [number, number, number]; target: [number, number, number] } {
    const aspect = w / Math.max(1, h);
    const scale = aspect < 1.0 ? THREE.MathUtils.clamp(1.12 / Math.max(0.4, aspect), 1.42, 2.55) : 1.0;
    return {
      pos: [56.0 * scale, 48.0 * scale, 68.0 * scale],
      target: [2.0, 2.0, 2.0]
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
    // Never trigger island tap-to-walk or zone clicks while fishing or transitioning spots
    if (this.fishingScene.sceneState() !== 'WORLD') return;
    if (Math.hypot(ev.clientX - this.downX, ev.clientY - this.downY) > 8) return;
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.camera || !this.scene) return;

    const rect = canvas.getBoundingClientRect();
    this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.isDev && this.inspectMode()) {
      const allHits = this.raycaster.intersectObjects(this.scene.children, true);
      if (allHits.length > 0) {
        let cur: THREE.Object3D | null = allHits[0].object;
        let meta: { name: string; glbUrl: string; creator: string } | null = null;
        while (cur) {
          if (cur.userData['inspectInfo']) {
            meta = cur.userData['inspectInfo'] as { name: string; glbUrl: string; creator: string };
            break;
          }
          cur = cur.parent;
        }
        const target = cur ?? allHits[0].object;
        const box = new THREE.Box3().setFromObject(target);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        const wp = new THREE.Vector3();
        target.getWorldPosition(wp);
        const ws = new THREE.Vector3();
        target.getWorldScale(ws);
        this.ngZone.run(() => {
          this.inspectedObject.set({
            name: meta?.name ?? (target.name || target.type),
            glbUrl: meta?.glbUrl ?? 'procedural/terrain',
            pos: `(${wp.x.toFixed(2)}, ${wp.y.toFixed(2)}, ${wp.z.toFixed(2)})`,
            scale: `(${ws.x.toFixed(2)}, ${ws.y.toFixed(2)}, ${ws.z.toFixed(2)})`,
            realHeight: `${sz.y.toFixed(2)}u`,
            creator: meta?.creator ?? 'buildIsland'
          });
        });
      }
      return;
    }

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
      if (obj.userData['openFishStall']) {
        this.ngZone.run(() => this.fishStallSvc.openModal());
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
        if (code === 'crystal-lake' && this.fishingSvc.phase() === 'closed') {
          this.ngZone.run(() => this.fishingSvc.selectSpotAndTravel('lake', 1));
          return;
        }
        this.ngZone.run(() => this.focusZone(code, true));
        return;
      }
      obj = obj.parent;
    }

    if (hits[0].object === this.grassMesh && !this.inHouse()) {
      const pt = hits[0].point;
      const clampedX = THREE.MathUtils.clamp(pt.x, -90, 90);
      const clampedZ = THREE.MathUtils.clamp(pt.z, -90, 62);
      const pathRes = this.collision.findPath(this.walkPos.x, this.walkPos.z, clampedX, clampedZ, PLAYER_COLLISION_RADIUS);
      if (pathRes.found && pathRes.path.length > 0) {
        this.playerPathWaypoints = [...pathRes.path];
        this.collision.currentPath.set(pathRes.path);
        const first = this.playerPathWaypoints.shift()!;
        const fy = Math.max(0.28, this.getTerrainHeightFn(first[0], first[1]));
        this.walkTarget.set(first[0], fy, first[1]);
        this.isWalking = true;
        const tappedLakeWater = Math.hypot(clampedX - 12.8, clampedZ - 4.5) <= 7.0;
        // Explore speech bubble ONLY triggers on walkable ground (never when tapping deep water!)
        this.arrivalMsg = tappedLakeWater
          ? 'ถึงริมทะเลสาบแล้ว! กดปุ่ม "ตกปลาที่นี่" ได้เลย 🎣'
          : pathRes.wasProjected
            ? null
            : 'สำรวจจุดนี้เรียบร้อย ✨';
        this.sfx.playStep();
        if (this.targetRing) {
          const gy = Math.max(0.32, this.getTerrainHeightFn(pathRes.goalX, pathRes.goalZ) + 0.06);
          this.targetRing.position.set(pathRes.goalX, gy, pathRes.goalZ);
          this.targetRing.visible = true;
        }
        this.showSpeech(
          tappedLakeWater
            ? 'กำลังเดินไปริมทะเลสาบคริสตัล... 🎣'
            : pathRes.wasProjected
              ? 'หยุดที่ริมฝั่ง (เดินลงน้ำไม่ได้) 🌊'
              : 'กำลังเดินไปสำรวจ... 🐾'
        );
      }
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
      const fog = new THREE.Fog(0xbfe8ff, 145, 390);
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
      controls.maxDistance = 220;
      controls.target.set(...initPose.target);
      controls.update();
      this.controls = controls;
      if (typeof window !== 'undefined') {
        const wObj = window as unknown as Record<string, unknown>;
        wObj['__spendlySetCam'] = (
          px: number, py: number, pz: number,
          tx: number, ty: number, tz: number
        ) => {
          this.camera?.position.set(px, py, pz);
          this.controls?.target.set(tx, ty, tz);
          this.controls?.update();
          if (this.renderer && this.scene && this.camera) {
            if (this.composer && this.bloomEnabled) this.composer.render();
            else this.renderer.render(this.scene, this.camera);
          }
        };
        wObj['__spendlyStepSim'] = (steps = 25, stepDt = 0.04) => {
          for (let i = 0; i < steps; i++) {
            this.animate((this.lastSec || 1) + stepDt);
          }
          if (this.renderer && this.scene && this.camera) {
            if (this.composer && this.bloomEnabled) this.composer.render();
            else this.renderer.render(this.scene, this.camera);
          }
        };
      }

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

      this.syncLockedSpotFogs();
      this.startLoop();
      this.updateOverlays();

      // Guard mobile WebGL context loss/restore so opening modals never leaves models dark
      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.stopLoop();
      });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        if (this.renderer && this.scene) {
          this.renderer.shadowMap.needsUpdate = true;
          this.scene.traverse((o) => {
            if (o instanceof THREE.Mesh) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              for (const m of mats) if (m) m.needsUpdate = true;
            }
          });
        }
        if (!this.destroyed && !this.renderError()) this.startLoop();
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเริ่มต้น WebGL 3D ได้';
      this.ngZone.run(() => this.renderError.set(msg));
    }
  }

  private disposeGroupObjects(g: THREE.Group | null): void {
    if (!g) return;
    g.parent?.remove(g);
    this.scene?.remove(g);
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
    if (this.cloudInstBig) {
      this.scene?.remove(this.cloudInstBig);
      this.cloudInstBig.geometry.dispose();
      this.cloudInstBig = null;
    }
    if (this.cloudInstSmall) {
      this.scene?.remove(this.cloudInstSmall);
      this.cloudInstSmall.geometry.dispose();
      this.cloudInstSmall = null;
    }
    if (this.cloudSharedMat) {
      this.cloudSharedMat.dispose();
      this.cloudSharedMat = null;
    }
    this.cloudSlots = [];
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
    // Clean up any previous cloud instances
    if (this.cloudInstBig) {
      scene.remove(this.cloudInstBig);
      this.cloudInstBig.geometry.dispose();
      this.cloudInstBig = null;
    }
    if (this.cloudInstSmall) {
      scene.remove(this.cloudInstSmall);
      this.cloudInstSmall.geometry.dispose();
      this.cloudInstSmall = null;
    }
    if (this.cloudSharedMat) {
      this.cloudSharedMat.dispose();
      this.cloudSharedMat = null;
    }
    this.cloudSlots = [];

    // Deterministic seeded PRNG so cloud layout & Y rotations are identical every load
    let seed = 424242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // 18 cloud slots: 7 active in clear, 15 in cloudy/snow, 18 in rain.
    // All positioned >= +7u above highest mountain peak (y~36 -> clouds at y=43..50.5)
    // and strictly OUTSIDE mountain summit footprint (4, -58, r=28) so clouds NEVER touch peaks!
    const anchors: Array<[number, number, number]> = [
      // 7 Clear-sky clouds (framing perimeter cleanly without blocking Village/Lake/Fishing views)
      [-62, 44.5, -24],
      [-46, 46.8, 18],
      [-24, 48.2, -20],
      [26, 47.4, -22],
      [54, 45.2, -16],
      [52, 46.0, 26],
      [-18, 49.0, 38],
      // 8 Extra Cloudy/Overcast clouds (indices 7..14 -> total 15)
      [-70, 43.8, 4],
      [-42, 45.5, -36],
      [-8, 47.8, -26],
      [18, 46.2, 22],
      [44, 44.8, 4],
      [66, 45.6, -32],
      [-34, 44.2, 34],
      [12, 48.5, 42],
      // 3 Extra Storm/Rain clouds (indices 15..17 -> total 18)
      [-54, 43.5, -8],
      [34, 44.0, 34],
      [-4, 46.5, 14]
    ];

    let bigIdx = 0;
    let smallIdx = 0;
    for (let i = 0; i < anchors.length; i++) {
      const [ax, ay, az] = anchors[i];
      const isBig = i % 2 === 0;
      const instIdx = isBig ? bigIdx++ : smallIdx++;
      // Uniform scale 0.85..1.35 on normalized base (big ~10u wide -> 8.5..13.5u, small ~6.4u wide -> 5.4..8.6u)
      const scale = 0.85 + rand() * 0.50;
      const speed = 0.16 + rand() * 0.32; // Gentle 0.16-0.48 u/s wind speed
      const rotY = rand() * Math.PI * 2;
      const initialVis = i < 7 ? 1 : 0;
      this.cloudSlots.push({
        isBig,
        instIdx,
        x: ax + (rand() - 0.5) * 6,
        baseY: ay + (rand() - 0.5) * 2.2,
        z: az + (rand() - 0.5) * 5,
        rotY,
        scale,
        speed,
        vis: initialVis,
        targetVis: initialVis
      });
    }

    // Load KayKit cloud-big.glb & cloud-small.glb once and render ALL 18 clouds in ONLY 2 InstancedMesh draw calls!
    const sharedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });
    this.cloudSharedMat = sharedMat;

    const extractMergedGeo = (root: THREE.Group): THREE.BufferGeometry | null => {
      root.updateMatrixWorld(true);
      const parts: THREE.BufferGeometry[] = [];
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.geometry) {
          const g = obj.geometry.clone();
          g.applyMatrix4(obj.matrixWorld);
          parts.push(g);
        }
      });
      if (parts.length === 0) return null;
      const merged = parts.length === 1 ? parts[0] : (mergeGeometries(parts, false) ?? parts[0]);
      if (parts.length > 1) for (const p of parts) p.dispose();
      return merged;
    };

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const allowCloudShadow = !isMobile && this.quality === 'high';

    void Promise.all([
      // Raw cloud-big.glb is 3.607W x 1.946H x 2.242D -> targetHeight 5.4 gives ~10.0u width (uniform scale!)
      this.glbLoader.loadGlbModel('/assets/world/models/clouds/cloud-big.glb', 5.4).catch(() => null),
      // Raw cloud-small.glb is 2.338W x 1.840H x 1.792D -> targetHeight 5.0 gives ~6.35u width (uniform scale!)
      this.glbLoader.loadGlbModel('/assets/world/models/clouds/cloud-small.glb', 5.0).catch(() => null)
    ]).then(([bigModel, smallModel]) => {
      if (this.destroyed || this.inHouse() || !this.scene) return;
      const bigGeo = bigModel ? extractMergedGeo(bigModel) : null;
      const smallGeo = smallModel ? extractMergedGeo(smallModel) : null;
      if (bigGeo && bigIdx > 0) {
        const inst = new THREE.InstancedMesh(bigGeo, sharedMat, bigIdx);
        inst.name = 'glbCloudsBig';
        inst.castShadow = allowCloudShadow;
        inst.receiveShadow = false;
        inst.frustumCulled = false;
        this.scene.add(inst);
        this.cloudInstBig = inst;
      }
      if (smallGeo && smallIdx > 0) {
        const inst = new THREE.InstancedMesh(smallGeo, sharedMat, smallIdx);
        inst.name = 'glbCloudsSmall';
        inst.castShadow = allowCloudShadow;
        inst.receiveShadow = false;
        inst.frustumCulled = false;
        this.scene.add(inst);
        this.cloudInstSmall = inst;
      }
      this.updateCloudTargets();
      this.updateCloudInstances(0);
    });
  }

  private updateCloudTargets(): void {
    const isRain = this.weather === 'rain';
    const isCloudy = this.weather === 'wind';
    const isSnow = this.weather === 'snow';
    const band = this.clockSvc.timeBand();

    // Base color by time of day: Day white / Morning soft pink / Sunset orange-pink / Night deep blue-grey
    let timeHex = 0xffffff;
    if (this.timeOfDay === 'night') timeHex = 0x3b4d6b;
    else if (this.timeOfDay === 'sunset') timeHex = 0xfda4af;
    else if (band === 'dawn') timeHex = 0xffe4e6;

    const target = new THREE.Color(timeHex);
    if (isRain) {
      target.lerp(new THREE.Color(0x475569), this.timeOfDay === 'night' ? 0.45 : 0.72);
    } else if (isCloudy) {
      target.lerp(new THREE.Color(0xcbd5e1), this.timeOfDay === 'night' ? 0.25 : 0.55);
    } else if (isSnow) {
      target.lerp(new THREE.Color(0xe2e8f0), 0.35);
    }

    this.cloudTargetColor.copy(target);
    this.cloudTargetOpacity = isRain ? 0.94 : isCloudy ? 0.88 : isSnow ? 0.90 : 0.84;
    // Lower clouds slightly during rain (-4.2u -> y=39..46, still cleanly above highest 36u mountain peak!)
    this.cloudTargetYOffset = isRain ? -4.2 : isCloudy ? -1.4 : 0;

    const maxVisible = isRain ? this.cloudSlots.length : isCloudy || isSnow ? 15 : 7;
    for (let i = 0; i < this.cloudSlots.length; i++) {
      this.cloudSlots[i].targetVis = i < maxVisible ? 1 : 0;
    }
  }

  private updateCloudInstances(dt: number): void {
    if (!this.cloudInstBig && !this.cloudInstSmall) return;
    // Smooth 2-3 second fade/transition for color, opacity, altitude, and per-cloud visibility
    const fadeStep = dt > 0 ? Math.min(1, dt * 1.15) : 1;
    this.cloudCurrentColor.lerp(this.cloudTargetColor, fadeStep);
    this.cloudCurrentOpacity += (this.cloudTargetOpacity - this.cloudCurrentOpacity) * fadeStep;
    this.cloudCurrentYOffset += (this.cloudTargetYOffset - this.cloudCurrentYOffset) * fadeStep;

    if (this.cloudSharedMat) {
      this.cloudSharedMat.color.copy(this.cloudCurrentColor);
      this.cloudSharedMat.opacity = this.cloudCurrentOpacity;
    }

    const windMult = this.weather === 'rain' ? 1.45 : this.weather === 'wind' ? 1.25 : 1.0;
    const dummy = this.cloudDummy;
    const proj = this.cloudProjVec;

    for (let i = 0; i < this.cloudSlots.length; i++) {
      const c = this.cloudSlots[i];
      c.vis += (c.targetVis - c.vis) * fadeStep;
      c.x += c.speed * windMult * dt;
      if (c.x > 88) c.x = -88;

      const cy = c.baseY + this.cloudCurrentYOffset;
      let camFade = 1.0;
      if (this.camera && c.vis > 0.01) {
        const dist = this.camera.position.distanceTo(proj.set(c.x, cy, c.z));
        const distFade = THREE.MathUtils.clamp((dist - 16) / 18, 0, 1);
        proj.set(c.x, cy, c.z).project(this.camera);
        // Smoothly shrink/fade clouds near top HUD edge (proj.y > 0.62) so they never overlap menus!
        const topFade = THREE.MathUtils.clamp((0.80 - proj.y) / 0.24, 0, 1);
        camFade = Math.min(distFade, topFade);
      }

      const effScale = c.scale * c.vis * camFade;
      if (effScale < 0.015) {
        dummy.position.set(c.x, cy + 200, c.z);
        dummy.scale.setScalar(0.0001);
      } else {
        dummy.position.set(c.x, cy, c.z);
        dummy.rotation.set(0, c.rotY, 0);
        dummy.scale.setScalar(effScale);
      }
      dummy.updateMatrix();
      if (c.isBig && this.cloudInstBig) {
        this.cloudInstBig.setMatrixAt(c.instIdx, dummy.matrix);
      } else if (!c.isBig && this.cloudInstSmall) {
        this.cloudInstSmall.setMatrixAt(c.instIdx, dummy.matrix);
      }
    }
    if (this.cloudInstBig) this.cloudInstBig.instanceMatrix.needsUpdate = true;
    if (this.cloudInstSmall) this.cloudInstSmall.instanceMatrix.needsUpdate = true;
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

    // 1. Subdivided Rolling Ocean Surface (112x112 grid so natural multi-directional ocean swells curve smoothly!)
    const oceanGeo = new THREE.PlaneGeometry(860, 860, 112, 112);
    oceanGeo.rotateX(-Math.PI / 2);
    const waterNormalTex = new THREE.TextureLoader().load('/assets/world/textures/waternormals.jpg');
    waterNormalTex.wrapS = THREE.RepeatWrapping;
    waterNormalTex.wrapT = THREE.RepeatWrapping;
    this.textures.push(waterNormalTex);
    const oUniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uNormalMap: { value: waterNormalTex },
      uShallowColor: { value: new THREE.Color(0x2dd4bf) },
      uDeepColor: { value: new THREE.Color(0x1659b8) },
      uFogColor: { value: new THREE.Color(0xcfefff) },
      uFogNear: { value: 185 },
      uFogFar: { value: 460 }
    };
    this.oceanUniforms = oUniforms;
    const oceanMat = new THREE.ShaderMaterial({
      uniforms: oUniforms,
      vertexShader: `
        uniform float uTime;
        varying float vDist;
        varying float vWaveCrest;
        varying vec3 vWorldPos;
        varying float vFogDepth;
        float islandCoastR(vec2 p) {
          vec2 q = vec2(p.x, p.y + 18.0);
          float ang = atan(q.y, q.x);
          float w = 1.0 + 0.14 * sin(3.0 * ang + 0.4) + 0.08 * cos(5.0 * ang - 0.4) + 0.04 * sin(7.0 * ang);
          return length(vec2(q.x / (86.0 * w), q.y / (80.0 * w)));
        }
        void main() {
          vec3 pos = position;
          float cR = islandCoastR(pos.xz);
          float swellMask = smoothstep(0.92, 1.24, cR);
          // 3 gentle multi-directional rolling ocean swells (natural long wavelengths, no checkerboard jitter)
          float w1 = sin(dot(pos.xz, vec2(0.11, 0.16)) - uTime * 1.15);
          float w2 = sin(dot(pos.xz, vec2(-0.14, 0.09)) - uTime * 0.92 + 1.4);
          float w3 = sin(dot(pos.xz, vec2(0.05, -0.18)) - uTime * 1.38 + 2.7);
          float disp = (w1 * 0.14 + w2 * 0.09 + w3 * 0.06) * swellMask;
          pos.y += disp;
          vWaveCrest = clamp((w1 * 0.55 + w2 * 0.35 + w3 * 0.25) * 0.5 + 0.5, 0.0, 1.0) * swellMask;
          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          vDist = length(pos.xz);
          vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uNormalMap;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying float vDist;
        varying float vWaveCrest;
        varying vec3 vWorldPos;
        varying float vFogDepth;
        float islandCoastR(vec2 p) {
          vec2 q = vec2(p.x, p.y + 18.0);
          float ang = atan(q.y, q.x);
          float w = 1.0 + 0.14 * sin(3.0 * ang + 0.4) + 0.08 * cos(5.0 * ang - 0.4) + 0.04 * sin(7.0 * ang);
          return length(vec2(q.x / (86.0 * w), q.y / (80.0 * w)));
        }
        void main() {
          vec2 p = vWorldPos.xz;
          float cR = islandCoastR(p);

          // Dual-scale scrolling normal ripples for crisp sunlit ocean surface
          vec2 uvA = p * 0.028 + vec2(uTime * 0.018, uTime * 0.024);
          vec2 uvB = p * 0.046 + vec2(-uTime * 0.015, uTime * 0.019);
          vec3 nA = texture2D(uNormalMap, uvA).rgb * 2.0 - 1.0;
          vec3 nB = texture2D(uNormalMap, uvB).rgb * 2.0 - 1.0;
          vec3 normal = normalize(vec3((nA.x + nB.x) * 0.48, 2.35, (nA.y + nB.y) * 0.48));

          vec3 sunDir = normalize(vec3(-0.55, 0.72, 0.42));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfDir = normalize(sunDir + viewDir);
          float diff = clamp(dot(normal, sunDir), 0.42, 1.0);
          float spec = pow(max(dot(normal, halfDir), 0.0), 56.0) * 0.58;
          float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 3.2) * 0.34;

          // Rich coastal depth gradient following the organic island shoreline
          float depthT = smoothstep(0.95, 2.05, cR);
          vec3 midWater = vec3(0.16, 0.68, 0.94);
          vec3 baseWater = depthT < 0.36
            ? mix(uShallowColor, midWater, depthT / 0.36)
            : mix(midWater, uDeepColor, (depthT - 0.36) / 0.64);
          vec3 col = baseWater * (0.84 + 0.22 * diff);
          col = mix(col, uFogColor * 0.96, fresnel * smoothstep(1.0, 1.6, cR));
          col += vec3(0.95, 0.99, 1.0) * spec;

          // Subtle open-ocean sunlit wave crest streaks (only on rolling peaks)
          float openCrest = smoothstep(0.76, 0.95, vWaveCrest + nA.x * 0.14) * smoothstep(1.12, 1.45, cR) * (1.0 - smoothstep(2.6, 4.2, cR));
          col = mix(col, vec3(0.88, 0.97, 1.0), openCrest * 0.24);

          // Natural rolling shoreline surf waves washing gently toward the sandy beach
          float surfZone = smoothstep(0.90, 0.96, cR) * (1.0 - smoothstep(1.01, 1.13, cR));
          float surfPhase = fract(cR * 12.0 + uTime * 0.32 + (nA.x + nB.y) * 0.14);
          float surfLine = smoothstep(0.76, 0.90, surfPhase) * (1.0 - smoothstep(0.90, 0.99, surfPhase));
          float beachLap = (1.0 - smoothstep(0.93, 0.995, cR)) * (0.55 + 0.45 * sin(uTime * 1.4 + nA.x * 3.0));
          float foamAmt = clamp((surfZone * surfLine * 0.62) + (beachLap * 0.38), 0.0, 0.78);
          col = mix(col, vec3(0.95, 0.99, 1.0), foamAmt);

          // Seamless circular horizon fade (zero square edges ever!)
          float horizonFade = smoothstep(195.0, 415.0, vDist);
          col = mix(col, uFogColor, horizonFade);
          float fogFactor = pow(smoothstep(uFogNear, uFogFar, vFogDepth), 0.85);
          col = mix(col, uFogColor, fogFactor);

          float waterAlpha = mix(0.62, 1.0, smoothstep(0.95, 1.28, cR));
          waterAlpha = clamp(waterAlpha + foamAmt * 0.28 + fogFactor * 0.35, 0.62, 1.0);
          gl_FragColor = vec4(col, waterAlpha);
        }
      `,
      transparent: true,
      depthWrite: false
    });
    // Huge Circular Deep Ocean Seabed (radius 520u, beyond camera far & fog)
    const seabedGeo = new THREE.CircleGeometry(520, 64);
    seabedGeo.rotateX(-Math.PI / 2);
    const seabedMat = new THREE.MeshBasicMaterial({ color: 0x145388 });
    const seabed = new THREE.Mesh(seabedGeo, seabedMat);
    seabed.position.y = -4.2;
    group.add(seabed);

    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.position.y = WORLD_HEIGHTS.oceanSurfaceY;
    ocean.renderOrder = 2;
    group.add(ocean);
    this.oceanMesh = ocean;
    // Shoreline surf is now computed organically inside the ocean shader (no stiff RingGeometry!)
    this.foamRing = null;
    this.foamMat = null;

    // 2. Single Continuous 128x128 Low-Poly Heightmap Terrain with Unified Carved River, Mountain Rise & Multi-Tone Vertex Colors
    this.riverSvc.initSpline();
    const riverDistInfo = (x: number, z: number): { dist: number; halfW: number; waterY: number; t: number; inLake: boolean } =>
      this.riverSvc.getRiverDist(x, z);
    const bridgePlacement = this.riverSvc.getBridgePlacement();

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };

    // Painted Light-Brown Dirt Road Splines (Harbor -> Village -> Farm, and Village -> Lake -> Mountain Trail)
    const bridgePtForRoad = new THREE.Vector3(bridgePlacement.x, bridgePlacement.y, bridgePlacement.z);
    const dirtRoadCurves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-2.5, 0, 46.2),
        new THREE.Vector3(-2.5, 0, 37.0),
        new THREE.Vector3(-5.0, 0, 26.0),
        new THREE.Vector3(-8.0, 0, 14.0),
        new THREE.Vector3(-10.0, 0, 3.0)
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-10.0, 0, 3.0),
        new THREE.Vector3(-2.0, 0, 11.5),
        new THREE.Vector3(bridgePtForRoad.x - 4.8, 0, bridgePtForRoad.z - 0.3),
        new THREE.Vector3(bridgePtForRoad.x, 0, bridgePtForRoad.z),
        new THREE.Vector3(bridgePtForRoad.x + 4.8, 0, bridgePtForRoad.z + 0.3),
        new THREE.Vector3(24.5, 0, 21.8)
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-10.0, 0, 3.0),
        new THREE.Vector3(0.5, 0, 2.5),
        new THREE.Vector3(7.0, 0, 2.0),
        new THREE.Vector3(12.0, 0, -4.5),
        new THREE.Vector3(8.5, 0, -16.0),
        new THREE.Vector3(4.5, 0, -26.5)
      ])
    ];
    const dirtRoadSamples: Array<{ x: number; z: number }> = [];
    for (const c of dirtRoadCurves) {
      for (let i = 0; i <= 26; i++) {
        const p = c.getPoint(i / 26);
        dirtRoadSamples.push({ x: p.x, z: p.z });
      }
    }
    const distToDirtRoad = (x: number, z: number): number => {
      let best = 999;
      for (let i = 0; i < dirtRoadSamples.length; i++) {
        const d = Math.hypot(x - dirtRoadSamples[i].x, z - dirtRoadSamples[i].z);
        if (d < best) best = d;
      }
      return best;
    };

    const getIslandRNorm = (x: number, z: number): number => {
      const zShift = z + 18.0;
      const ang = Math.atan2(zShift, x);
      const wave = 1 + 0.14 * Math.sin(3 * ang + 0.4) + 0.08 * Math.cos(5 * ang - 0.4) + 0.04 * Math.sin(7 * ang);
      return Math.hypot(x / (86.0 * wave), zShift / (80.0 * wave));
    };

    const getTerrainHeight = (x: number, z: number): number => {
      const rNorm = getIslandRNorm(x, z);

      // Smooth plateau staying grassy out to rNorm=0.89 so NO dry beige inland patches appear (only crisp coastal beach!)
      const beachSlope = 1 - smoothstep(0.89, 1.02, rNorm);
      let h = -1.65 + beachSlope * 2.0; // -1.65 offshore -> +0.35 interior plains

      // Gentle multi-octave rolling hills (damped flat on village plaza, lake, and farm)
      const dVillage = Math.hypot(x + 10.0, z - 3.0);
      const dLake = Math.hypot(x - 13.0, z - 3.5);
      const dFarm = Math.hypot(x - 25.5, z - 21.5);
      const flatMask = smoothstep(9.0, 14.5, dVillage) * smoothstep(6.5, 10.5, dLake) * smoothstep(8.5, 13.0, dFarm);
      const noiseH =
        Math.sin(x * 0.055 + 0.5) * Math.cos(z * 0.052 - 0.3) * 0.55 +
        Math.sin(x * 0.12 - z * 0.11) * 0.22 +
        Math.cos((x + z) * 0.085) * 0.18;
      h += noiseH * beachSlope * flatMask;

      // Soft Gaussian hills for Deep Western Forest & NE Dream Tower
      const dForest = Math.hypot(x + 44.0, z + 18.0);
      const dDream = Math.hypot(x - 42.0, z + 26.0);
      h += 1.85 * Math.exp(-(dForest * dForest) / 420) * beachSlope;
      h += 1.95 * Math.exp(-(dDream * dDream) / 260) * beachSlope;

      // Gentle rolling green foothill apron under the Quaternius 3D mountain range (no procedural blob peaks!)
      const mtnCoastMask = smoothstep(0.98, 0.78, rNorm);
      const dMtnHill = Math.hypot((x - 4.0) / 68.0, (z + 55.0) / 34.0);
      const foothill = dMtnHill < 1.0 ? Math.pow(1.0 - dMtnHill, 1.8) * 3.8 : 0;
      h += foothill * mtnCoastMask * smoothstep(-8.0, -24.0, z);

      // Unified smooth riverbed & organic Crystal Lake basin carve (1.5-2.0u sloped bank, zero sandbar at estuary mouth!)
      const rv = riverDistInfo(x, z);
      const bankSlope = 1 - smoothstep(rv.halfW * 0.65, rv.halfW + 1.9, rv.dist);
      if (bankSlope > 0.001) {
        const mouthExtra = smoothstep(43.0, 52.0, z) * 0.68;
        const targetBed = rv.waterY - 0.55 - mouthExtra;
        h = THREE.MathUtils.lerp(h, Math.min(h, targetBed), bankSlope);
      }

      return h;
    };

    const terrainGeo = new THREE.PlaneGeometry(216, 212, 160, 160);
    terrainGeo.rotateX(-Math.PI / 2);
    terrainGeo.translate(0, 0, -18.0);
    const tPos = terrainGeo.attributes['position'];
    const tColors = new Float32Array(tPos.count * 3);
    const cSand = new THREE.Color(0xe8cf8e);
    const cWetSand = new THREE.Color(0xd4b672);
    const cWetEarth = new THREE.Color(0x8c7352);
    const cDeepSeabed = new THREE.Color(0x166894);
    const cDirtPath = new THREE.Color(0xd2ae7e);
    const cLightGreen = new THREE.Color(0x9cf09e);
    const cMeadowGreen = new THREE.Color(0x5ad47c);
    const cYellowGreen = new THREE.Color(0xb8eb68);
    const cDarkGreen = new THREE.Color(0x32965a);
    const cRockWarm = new THREE.Color(0x6b7280);
    const cRockSlate = new THREE.Color(0x475569);
    const cAlpineSnow = new THREE.Color(0xf1f5f9);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < tPos.count; i++) {
      const vx = tPos.getX(i);
      const vz = tPos.getZ(i);
      const vy = getTerrainHeight(vx, vz);
      tPos.setY(i, vy);

      const rNorm = getIslandRNorm(vx, vz);
      const dMtn = Math.hypot((vx - 2.0) * 0.62, vz + 66.0);
      const dVillage = Math.hypot(vx + 10.0, vz - 3.0);
      const rv = riverDistInfo(vx, vz);

      // Rich varied bright meadow patches (light green / deep green / sunny yellow-green)
      const patchA = 0.5 + 0.5 * Math.sin(vx * 0.085 + 0.8) * Math.cos(vz * 0.08 - 0.4);
      const patchB = 0.5 + 0.5 * Math.sin(vx * 0.16 - vz * 0.14 + 1.2);
      const patchC = 0.5 + 0.5 * Math.cos((vx - vz) * 0.12 - 0.5);
      tmpCol
        .copy(cMeadowGreen)
        .lerp(cLightGreen, patchA * 0.6)
        .lerp(cYellowGreen, smoothstep(0.45, 0.92, patchB) * 0.55)
        .lerp(cDarkGreen, smoothstep(0.65, 0.98, patchC) * 0.35);

      // Lush temperate-island foothills: rich forest green climbs high up the lower & mid slopes
      const mtnTint = smoothstep(38.0, 14.0, dMtn) * 0.55 + smoothstep(2.0, 11.0, vy) * 0.42;
      tmpCol.lerp(cDarkGreen, THREE.MathUtils.clamp(mtnTint, 0, 0.78));

      if (vy > 8.0) {
        // Soft stylized rock exposure ONLY on higher/steeper upper mountain faces (keeps lower slopes lush green!)
        const hx = getTerrainHeight(vx + 1.6, vz);
        const hz = getTerrainHeight(vx, vz + 1.6);
        const slope = Math.hypot(hx - vy, hz - vy) / 1.6;
        const rockFactor = THREE.MathUtils.clamp(
          smoothstep(13.5, 24.5, vy) * 0.68 + smoothstep(0.62, 1.25, slope) * 0.48,
          0,
          0.86
        );
        const cragShade = 0.5 + 0.5 * Math.sin(vx * 0.16 - vz * 0.14);
        const rockCol = cRockSlate.clone().lerp(cRockWarm, 0.35 + cragShade * 0.45);
        tmpCol.lerp(rockCol, rockFactor);

        // Light, soft-feathered snow dusting ONLY on the highest summit & upper crest (zero hard edge!)
        const snowNoise = Math.sin(vx * 0.12 + vz * 0.10) * 2.2 + Math.cos(vx * 0.21 - vz * 0.18) * 1.1;
        const snowLine = 26.5 + snowNoise + smoothstep(0.75, 1.45, slope) * 3.0;
        const snowFactor = smoothstep(snowLine - 3.5, snowLine + 5.5, vy);
        tmpCol.lerp(cAlpineSnow, snowFactor * 0.80);
      }

      // Paler coastal grass near beach rim (keep inland lush green, no dry beige blobs)
      const coastTint = smoothstep(0.76, 0.89, rNorm);
      tmpCol.lerp(cLightGreen, coastTint * 0.35);

      // Narrow crisp light-brown dirt pathways (40% width) & compact Village Plaza
      const dRoad = distToDirtRoad(vx, vz);
      const roadBlend = smoothstep(1.18, 0.48, dRoad) * smoothstep(0.18, 0.34, vy);
      const plazaBlend = smoothstep(5.4, 3.2, dVillage) * smoothstep(0.18, 0.34, vy);
      tmpCol.lerp(cDirtPath, Math.max(roadBlend * 0.85, plazaBlend * 0.78));

      // Crisp coastal beach sand along shoreline + natural ~0.55u dark wet-earth rim along river & organic Crystal Lake banks
      const sandBlend = smoothstep(0.08, -0.12, vy);
      tmpCol.lerp(cSand, sandBlend);
      const bankRimDist = rv.dist - rv.halfW;
      if (bankRimDist < 0.85 && vz < 50.0) {
        const wetRim = (1 - smoothstep(0.15, 0.85, bankRimDist)) * smoothstep(-0.65, 0.05, bankRimDist);
        tmpCol.lerp(cWetEarth, wetRim * 0.72);
        if (bankRimDist <= 0.05) {
          tmpCol.lerp(cWetSand, 0.58).lerp(cWetEarth, 0.32);
        }
      }
      const deepSeaBlend = smoothstep(0.95, 1.12, rNorm);
      tmpCol.lerp(cDeepSeabed, deepSeaBlend);
      if (rNorm > 1.06) {
        tPos.setY(i, Math.min(vy, -4.2));
      }

      tColors[i * 3] = tmpCol.r;
      tColors[i * 3 + 1] = tmpCol.g;
      tColors[i * 3 + 2] = tmpCol.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
    terrainGeo.computeVertexNormals();

    // Large low-contrast organic grass noise texture (65%+ reduced contrast, zero repeating dash pattern!)
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 256;
    gCanvas.height = 256;
    const gCtx = gCanvas.getContext('2d');
    if (gCtx) {
      gCtx.fillStyle = '#fbfefb';
      gCtx.fillRect(0, 0, 256, 256);
      // Soft large multi-scale organic blobs
      for (let b = 0; b < 36; b++) {
        const cx = ((b * 73 + 19) % 256);
        const cy = ((b * 137 + 41) % 256);
        const rad = 22 + (b % 5) * 12;
        const grad = gCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        grad.addColorStop(0, b % 2 === 0 ? 'rgba(170,235,170,0.11)' : 'rgba(245,250,210,0.10)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        gCtx.fillStyle = grad;
        gCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
      // Ultra-faint randomized tiny organic speckles (no grid dashes)
      for (let k = 0; k < 120; k++) {
        const bx = ((k * 97 + 13) % 256);
        const by = ((k * 151 + 29) % 256);
        gCtx.save();
        gCtx.translate(bx, by);
        gCtx.rotate(((k * 53) % 360) * (Math.PI / 180));
        gCtx.fillStyle = k % 2 === 0 ? 'rgba(145,220,150,0.09)' : 'rgba(245,240,195,0.08)';
        gCtx.fillRect(-1, -2, 2, 3 + (k % 2));
        gCtx.restore();
      }
    }
    const grassMicroTex = new THREE.CanvasTexture(gCanvas);
    grassMicroTex.wrapS = THREE.RepeatWrapping;
    grassMicroTex.wrapT = THREE.RepeatWrapping;
    grassMicroTex.repeat.set(9, 9);
    grassMicroTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(grassMicroTex);

    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: grassMicroTex,
        flatShading: false,
        roughness: 0.92,
        metalness: 0.0
      })
    );
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);
    this.grassMesh = terrainMesh;
    this.interactiveMeshes.push(terrainMesh);

    // Register terrain heightmap & obstacle exclusion zones for the shared LivingMovementSystem
    this.getTerrainHeightFn = getTerrainHeight;
    this.livingMovement.clear();
    const exclusions: ExclusionCircle[] = [
      { x: 12.8, z: 4.5, r: 6.6 },   // Crystal Lake water
      { x: -12.5, z: -2.0, r: 2.6 }, // Village houses
      { x: -16.8, z: 3.5, r: 2.5 },
      { x: -7.5, z: -3.2, r: 2.5 },
      { x: -16.5, z: 9.8, r: 2.4 },
      { x: -2.5, z: -2.0, r: 2.6 },
      { x: 27.0, z: 11.8, r: 2.6 },  // Farmhouse
      { x: 17.8, z: 22.4, r: 2.8 },  // Watermill
      { x: -10.5, z: 3.5, r: 1.3 },  // Village well
      { x: 25.0, z: -14.0, r: 3.5 }, // Dream tower
      { x: 12.0, z: -24.0, r: 14.0 } // Mountain massif
    ];
    this.livingMovement.setEnvironment(getTerrainHeight, exclusions, WORLD_HEIGHTS.oceanSurfaceY);

    // 3. Unified Single-System River + Organic Crystal Lake + Waterfall + Mist + Riverbank Props (RiverService)
    this.riverSvc.buildWaterSystem(
      group,
      oUniforms['uTime'],
      this.glbLoader,
      getTerrainHeight,
      this.autoTier() <= 1
    );

    // Subtle delicate water ripple in Central Lake (no harsh opaque ring!)
    const rp = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.22, 32),
      new THREE.MeshBasicMaterial({ color: 0xecfeff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    rp.rotation.x = -Math.PI / 2;
    rp.position.set(this.riverSvc.lakeCenter[0], this.riverSvc.lakeLevelY + 0.04, this.riverSvc.lakeCenter[1]);
    group.add(rp);
    this.lakeRipples.push(rp);

    // Uniform-Scale Arched Wooden Bridge (Bridge_Small.glb) perpendicular to unified river spline
    const bridgePt = new THREE.Vector3(bridgePlacement.x, bridgePlacement.y, bridgePlacement.z);
    const bridgeRotY = bridgePlacement.rotY;
    const bridgeDot = bridgePlacement.dot;
    const bridgeWaterY = bridgePlacement.y;
    const bridgeDeckY = bridgeWaterY + 0.55;
    const bridgeA = new THREE.Group();
    // Detailed Quaternius Arched Wooden Bridge (Bridge_Small.glb, 72KB): long span along local X -> rotate +PI/2 to cross river!
    bridgeA.position.set(bridgePt.x, bridgeWaterY - 0.15, bridgePt.z);
    bridgeA.rotation.y = bridgeRotY;
    this.attachGlbToGroup(
      bridgeA,
      '/assets/world/models/kenney-nature/Bridge_Small.glb',
      () => new THREE.Group(),
      {
        targetHeight: 2.55, // Uniform scale -> ~6.0u long spanning cleanly onto both banks x ~2.7u wide!
        position: [0, 0, 0],
        rotationY: Math.PI / 2,
        castShadow: true,
        skipGroundSnap: true,
        onGlbLoaded: (model) => {
          model.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.roughness = 0.78;
                  m.needsUpdate = true;
                }
              }
            }
          });
        }
      }
    );
    // Warm medieval lanterns framing both ends of the wooden bridge
    for (const endZ of [-3.2, 3.2]) {
      this.attachGlbToGroup(
        bridgeA,
        '/assets/world/models/kenney-fantasy/lantern.glb',
        () => new THREE.Group(),
        {
          targetHeight: 1.85,
          position: [1.55, 0.25, endZ],
          castShadow: false,
          skipGroundSnap: true
        }
      );
    }
    if (typeof window !== 'undefined') {
      const distFromLake = Math.hypot(bridgePt.x - 12.5, bridgePt.z - 4.5) - 6.3;
      (window as unknown as Record<string, unknown>)['__spendlyBridgeAudit'] = {
        x: Number(bridgePt.x.toFixed(2)),
        z: Number(bridgePt.z.toFixed(2)),
        distFromLakeEdge: Number(distFromLake.toFixed(2)),
        riverWidthAtBridge: Number((riverDistInfo(bridgePt.x, bridgePt.z).halfW * 2).toFixed(2)),
        bridgeLength: 6.0,
        bridgeWidth: 2.7,
        dotProduct: Number(bridgeDot.toFixed(5)),
        uniformScale: 1,
        waterY: Number(bridgeWaterY.toFixed(2)),
        deckY: Number(bridgeDeckY.toFixed(2)),
        deckAboveWater: Number((bridgeDeckY - bridgeWaterY).toFixed(2))
      };
    }
    bridgeA.userData['regionCode'] = 'crystal-lake';
    group.add(bridgeA);
    this.interactiveMeshes.push(bridgeA);

    // Parallel-Row Tilled Soil Plane for Front-Right Farm (replaces honeycomb hex grain tiles!)
    const soilCanvas = document.createElement('canvas');
    soilCanvas.width = 256;
    soilCanvas.height = 256;
    const sCtx = soilCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#9c6b3b';
      sCtx.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 12; r++) {
        sCtx.fillStyle = r % 2 === 0 ? '#7c4f26' : '#b07d48';
        sCtx.fillRect(0, r * 21 + 2, 256, 13);
      }
    }
    const soilTex = new THREE.CanvasTexture(soilCanvas);
    soilTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(soilTex);
    const farmSoilPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(13.6, 10.2),
      new THREE.MeshStandardMaterial({ map: soilTex, roughness: 0.95 })
    );
    farmSoilPlane.rotation.x = -Math.PI / 2;
    farmSoilPlane.position.set(26.5, 0.37, 21.8);
    farmSoilPlane.receiveShadow = true;
    group.add(farmSoilPlane);

    // 4. Exclusion Zones & Clustered Forest / Orchard / Foothill Trees
    const roadPts: [number, number, number][] = [
      // Village (-6, 2) -> Crystal Lake (12.5, 4.5)
      [-2.0, 0.34, 2.5], [1.2, 0.34, 3.2], [4.5, 0.34, 3.8], [7.2, 0.34, 4.2],
      // Village (-6, 2) -> Collector's Garden (-22, 14)
      [-10.0, 0.34, 5.2], [-13.5, 0.34, 7.8], [-17.0, 0.34, 10.5], [-20.0, 0.34, 12.8],
      // Village (-6, 2) -> South-West Harbor Bay (-8, 45.5)
      [-6.5, 0.34, 10.5], [-7.0, 0.34, 16.5], [-7.5, 0.34, 23.0], [-7.8, 0.34, 29.5],
      [-8.0, 0.34, 36.0], [-8.0, 0.25, 41.5],
      // Village (-6, 2) -> Bridge A -> East Farm (26, 21)
      [2.5, 0.34, 11.5], [7.5, 0.34, 14.5], [16.5, 0.34, 18.0], [20.0, 0.34, 19.5],
      // Orchard (-18, 24) -> Bridge B -> South Farm (25, 29)
      [-13.0, 0.34, 26.5], [-4.0, 0.34, 28.5], [5.0, 0.34, 29.5], [18.5, 0.34, 30.0],
      // Village (-6, 2) -> Savings Forest NW (-28, -16)
      [-11.5, 0.34, -2.5], [-16.0, 0.45, -6.5], [-20.5, 0.75, -10.5], [-24.5, 1.0, -13.5],
      // Crystal Lake (12.5, 4.5) -> Dream District NE (25, -14)
      [16.0, 0.34, 0.5], [19.0, 0.55, -4.0], [21.8, 0.85, -8.5], [23.8, 1.1, -11.8]
    ];
    const dummy = new THREE.Object3D();

    // Spawn Exclusion Zone Check (prevents trees/grass/bushes/rocks from clipping roads, bridge, river, lake, houses, farm, or harbor)
    const isExcludedSpawn = (x: number, z: number, clearance = 0): boolean => {
      if (Math.hypot(x + 10.0, z - 3.0) < 9.8 + clearance) return true; // Emerald Village Plaza & Houses
      if (Math.hypot(x - 13.0, z - 3.5) < 7.6 + clearance) return true; // Crystal Lake
      if (Math.hypot(x - 12.2, z - 16.5) < 5.0 + clearance) return true; // Bridge A
      if (Math.hypot(x - 2.0, z + 37.0) < 13.5 + clearance) return true; // Back-Right Mountain
      if (Math.hypot(x - 25.0, z + 14.0) < 4.4 + clearance) return true; // Dream District Tower/House (legacy)
      if (Math.hypot(x - 42.0, z + 26.0) < 6.8 + clearance) return true; // NE Dream Tower & Cottage
      if (Math.hypot(x + 6.0, z + 28.0) < 6.2 + clearance) return true;  // Mountain Foothill Watchtower
      if (Math.hypot(x + 1.5, z + 26.8) < 4.5 + clearance) return true;  // Waterfall Plunge Pool & Cliff
      if (Math.hypot(x - 0.5, z - 41.5) < 6.5 + clearance) return true; // Front-Left Adventure Harbor
      if (x >= 18.8 && x <= 34.5 && z >= 15.2 && z <= 28.5) return true; // Front-Right Parallel-Row Farm
      if (distToDirtRoad(x, z) < 2.3 + clearance) return true; // Painted Light-Brown Dirt Pathways
      if (riverDistInfo(x, z).dist < 3.6 + clearance) return true; // Carved Winding River
      return false;
    };

    // 5. Forest Generation (~200-220 Trees): 2 Dense Poisson-Disk Forests (50+ each) + Mountain Collar + 9 Small Clusters + Road Avenues + Hero Village/Orchard
    const treeSpots: [number, number, number, number][] = [];
    const treeKinds: number[] = []; // 0..4 = lightweight KayKit, 5..7 = Quaternius hero near village (<= 12)
    let rngState = 1337;
    const rand = (): number => {
      rngState = (rngState * 1664525 + 1013904223) >>> 0;
      return rngState / 4294967296;
    };
    const isTooCloseToTree = (x: number, z: number, minDist: number): boolean => {
      for (let i = 0; i < treeSpots.length; i++) {
        if (Math.hypot(x - treeSpots[i][0], z - treeSpots[i][2]) < minDist) return true;
      }
      return false;
    };
    const addTreeIfValid = (x: number, z: number, kind: number, minDist: number, scaleMin = 0.85, scaleMax = 1.35, allowMtnBase = false): boolean => {
      const rNorm = getIslandRNorm(x, z);
      if (rNorm > 0.87) return false;
      if (Math.hypot(x + 10.0, z - 3.0) < 10.5) return false; // Keep R>=10 around village clear so forest never blocks houses!
      if (Math.hypot(x - 13.0, z - 3.5) < 7.6) return false; // Keep lake clear
      if (Math.hypot(x - 12.2, z - 16.5) < 4.8) return false; // Keep bridge clear
      if (Math.hypot(x - 25.0, z + 14.0) < 4.5) return false; // Keep dream tower clear
      if (Math.hypot(x - 42.0, z + 26.0) < 6.8) return false; // Keep NE Dream Tower & Cottage clear
      if (Math.hypot(x + 6.0, z + 28.0) < 6.2) return false;  // Keep Mountain Foothill Watchtower clear (zero tree clipping!)
      if (Math.hypot(x + 1.5, z + 26.8) < 4.5) return false;  // Keep Waterfall Plunge Pool clear
      if (Math.hypot(x - 0.5, z - 41.5) < 6.8) return false; // Keep harbor clear
      if (Math.hypot(x + 24.0, z - 9.0) < 5.2) return false; // Keep West Animal Paddock clear
      if (Math.hypot(x + 31.0, z + 4.0) < 5.5) return false; // Keep West Camp clear
      if (Math.hypot(x - 22.0, z - 6.0) < 5.5) return false; // Keep Grand Flower Meadow clear
      if (Math.hypot(x - 6.0, z + 24.0) < 4.2) return false; // Keep Ancient Ruins clear
      if (x >= 18.2 && x <= 34.8 && z >= 14.8 && z <= 28.8) return false; // Keep farm clear
      if (distToDirtRoad(x, z) < 2.2) return false; // Keep narrow dirt roads clear
      if (riverDistInfo(x, z).dist < 3.4) return false; // Keep river clear
      if (!allowMtnBase && Math.hypot((x - 2.0) * 0.55, z + 66.0) < 16.0) return false;
      const y = getTerrainHeight(x, z);
      if (y < 0.25 || y > 13.5) return false;
      if (isTooCloseToTree(x, z, minDist)) return false;
      const s = scaleMin + rand() * (scaleMax - scaleMin);
      treeSpots.push([x, y, z, s]);
      treeKinds.push(kind);
      return true;
    };

    // Multi-color varied forest picker: ~40% pines (0,1), ~52% bright round/deciduous (2,3,4,5,6), ~8% warm maple (7)
    const pickVariedTreeKind = (n: number): number => {
      const m = Math.abs(n) % 25;
      if (m < 5) return 0;      // 20% pine single-A
      if (m < 10) return 1;     // 20% pine A-small (total pines = 40%)
      if (m < 14) return 2;     // 16% KayKit round single-B
      if (m < 17) return 3;     // 12% KayKit round B-small
      if (m < 20) return 4;     // 12% Quaternius bright round-a
      if (m < 22) return 5;     // 8% Quaternius bright round-b
      if (m < 23) return 6;     // 4% Quaternius birch (yellow-green)
      return 7;                 // 8% Quaternius maple (warm orange/red)
    };

    // A) Dense Forest #1: Deep Western Savings Forest (-46, -16), 145 varied trees via Poisson-disk
    let f1Count = 0;
    for (let attempt = 0; attempt < 2600 && f1Count < 145; attempt++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const tx = -46.0 + Math.cos(a) * r * 26.0;
      const tz = -16.0 + Math.sin(a) * r * 30.0;
      if (addTreeIfValid(tx, tz, pickVariedTreeKind(attempt), 2.15, 0.88, 1.45)) f1Count++;
    }

    // B) Dense Forest #2: Northern Highland Foothills & Mountain Valleys (135 varied trees spanning the full northern ridge!)
    let f2Count = 0;
    for (let attempt = 0; attempt < 2600 && f2Count < 135; attempt++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const tx = 2.0 + Math.cos(a) * r * 54.0;
      const tz = -39.0 + Math.sin(a) * r * 16.5;
      if (Math.hypot((tx - 2.0) * 0.55, tz + 66.0) < 14.0) continue;
      if (addTreeIfValid(tx, tz, pickVariedTreeKind(attempt + 3), 2.1, 0.90, 1.46, true)) f2Count++;
    }

    // B2) Dense Forest #3: Eastern Emerald Woodland & Coastal Groves (+48, +2), 115 varied trees filling the expanded east!
    let f3Count = 0;
    for (let attempt = 0; attempt < 2200 && f3Count < 115; attempt++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const tx = 48.0 + Math.cos(a) * r * 24.0;
      const tz = 2.0 + Math.sin(a) * r * 36.0;
      if (Math.hypot(tx - 42.0, tz + 26.0) < 6.5) continue; // Keep Dream Tower clear
      if (addTreeIfValid(tx, tz, pickVariedTreeKind(attempt + 7), 2.2, 0.88, 1.42)) f3Count++;
    }

    // C) 13 Meadow, Riverbank & Outer Coastal Clusters (5-6 varied trees each)
    const clusterCenters: [number, number, number][] = [
      [-56.0, 14.0, 6], [-44.0, 24.0, 6], [-32.0, 28.0, 5], [-16.0, 32.0, 4],
      [35.0, 4.0, 5], [37.0, 15.0, 5], [35.0, 29.0, 5], [26.0, 36.0, 5], [7.5, 29.0, 4],
      [52.0, 26.0, 6], [42.0, 38.0, 6], [-58.0, -34.0, 6], [56.0, -30.0, 6]
    ];
    for (const [cx, cz, cnt] of clusterCenters) {
      let placed = 0;
      for (let attempt = 0; attempt < 80 && placed < cnt; attempt++) {
        const a = rand() * Math.PI * 2;
        const r = 1.0 + rand() * 4.5;
        if (addTreeIfValid(cx + Math.cos(a) * r, cz + Math.sin(a) * r, pickVariedTreeKind(placed + Math.floor(cx)), 2.1, 0.84, 1.25)) placed++;
      }
    }

    // D) Neat 3x5 Orchard (Story Diorama d: 15 round deciduous fruit trees tree-round-a/b in crisp 3x5 grid + instanced red/orange fruits!)
    const orchardCoords: [number, number][] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        orchardCoords.push([-14.5 + col * 3.8, 18.5 + row * 3.6]);
      }
    }
    const orchardFruitCoords: [number, number, number][] = [];
    orchardCoords.forEach(([ox, oz], idx) => {
      const y = Math.max(0.25, getTerrainHeight(ox, oz));
      if (addTreeIfValid(ox, oz, idx % 2 === 0 ? 4 : 5, 1.8, 0.62, 0.72)) {
        orchardFruitCoords.push([ox - 0.65, y + 2.05, oz + 0.55]);
        orchardFruitCoords.push([ox + 0.6, y + 2.25, oz - 0.45]);
        orchardFruitCoords.push([ox + 0.15, y + 1.85, oz + 0.75]);
        orchardFruitCoords.push([ox - 0.45, y + 2.35, oz - 0.5]);
      }
    });
    if (orchardFruitCoords.length > 0) {
      const fruitGeo = new THREE.IcosahedronGeometry(0.14, 0);
      const fruitMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
      const fruitInst = new THREE.InstancedMesh(fruitGeo, fruitMat, orchardFruitCoords.length);
      const fruitPalette = [new THREE.Color(0xef4444), new THREE.Color(0xf97316), new THREE.Color(0xf59e0b)];
      orchardFruitCoords.forEach(([fx, fy, fz], idx) => {
        dummy.position.set(fx, fy, fz);
        dummy.rotation.set(0, idx, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        fruitInst.setMatrixAt(idx, dummy.matrix);
        fruitInst.setColorAt(idx, fruitPalette[idx % fruitPalette.length]);
      });
      fruitInst.instanceMatrix.needsUpdate = true;
      if (fruitInst.instanceColor) fruitInst.instanceColor.needsUpdate = true;
      fruitInst.userData['inspectInfo'] = { name: 'Orchard Fruit Cluster', glbUrl: 'instanced-fruit', creator: 'buildIsland' };
      group.add(fruitInst);
    }

    // E) Main Roadway Tree Avenues (varied bright green & birch framing paths)
    const roadAveCoords: [number, number][] = [
      [-11.5, 15.0], [-10.5, 29.5], [1.5, 31.5], [4.5, 9.5], [16.5, 13.5],
      [2.0, -3.5], [15.5, -6.5], [12.0, -15.5], [32.0, -11.5], [-19.5, 15.5]
    ];
    roadAveCoords.forEach(([rx, rz], idx) => {
      addTreeIfValid(rx, rz, pickVariedTreeKind(idx + 12), 2.3, 0.85, 1.2);
    });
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

    // 540 Clustered Multi-Color Flowers (+50% density, concentrated in Grand Flower Meadow (22, 6) + open meadows)
    const flowerSpots: [number, number, number, number][] = [];
    const bushGeo = new THREE.SphereGeometry(1, 10, 8);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    const flowerCount = 540;
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, flowerCount);
    const flowerColors = [new THREE.Color(0xffffff), new THREE.Color(0xfda4af), new THREE.Color(0xfde047), new THREE.Color(0xddd6fe)];
    const flowerPatchCenters: [number, number, number][] = [
      [22.5, 6.0, 6.5], [24.5, 2.0, 5.5], [20.0, 10.0, 5.5], // Grand Flower Meadow (Story c)
      [-2.5, 19.5, 5.5], [-16.0, 15.0, 6.0], [-28.0, 15.0, 5.5], [-30.0, 22.0, 5.5],
      [-12.0, 31.0, 5.0], [7.0, 24.0, 4.5], [32.0, 8.0, 5.5],
      [35.0, 24.0, 5.0], [28.0, 34.0, 5.0], [18.0, -6.0, 5.0], [-20.0, -6.0, 5.0],
      [-6.0, -10.0, 4.5], [5.0, -8.0, 4.5], [-24.0, 1.0, 5.5], [16.0, 34.0, 4.5]
    ];
    for (let idx = 0; idx < flowerCount; idx++) {
      const [cx, cz, maxR] = flowerPatchCenters[idx % flowerPatchCenters.length];
      const ang = idx * 2.3999632;
      const rad = Math.sqrt(((idx * 37) % 100) / 100) * maxR;
      let fx = cx + Math.cos(ang) * rad;
      let fz = cz + Math.sin(ang) * rad;
      if (isExcludedSpawn(fx, fz, 0.15) || getTerrainHeight(fx, fz) < 0.24) {
        fx = -16.0 + ((idx % 9) - 4) * 1.9;
        fz = 16.0 + ((idx * 3) % 7) * 1.3;
      }
      const fy = Math.max(0.25, getTerrainHeight(fx, fz));
      const s = 0.85 + ((idx * 19) % 45) * 0.01;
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

    // Add 10 small spaced-out natural shoreline pebbles around Crystal Lake (Item 5c: exclude camera sightline rocks!)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.25;
      if (Math.abs(a - Math.PI * 1.45) < 0.28 || Math.abs(a - Math.PI * 0.48) < 0.28) continue;
      const r = 6.25 + (i % 3) * 0.25;
      const rx = 12.5 + Math.cos(a) * r;
      const rz = 4.5 + Math.sin(a) * r;
      if (isPointInFishingRockExclusion(rx, rz)) continue;
      rockSpots.push([rx, 0.32, rz, 0.34 + (i % 3) * 0.06]);
    }

    // Add decorative rocks on back mountain ledges (removed stray farm-interior rocks/stump at (27,23) & (32,18)!)
    rockSpots.push(
      [-9.0, 5.2, -34.5, 0.9], [-2.0, 12.0, -34.8, 0.85], [5.0, 8.2, -34.8, 0.9],
      [9.5, 5.0, -33.5, 0.85]
    );

    // Snap treeSpots, rockSpots, flowerSpots, roadSpots to exact heightmap terrain & generate 560 grass-small.glb tufts
    for (const s of treeSpots) s[1] = Math.max(0.25, getTerrainHeight(s[0], s[2]));
    for (const s of rockSpots) s[1] = Math.max(0.18, getTerrainHeight(s[0], s[2]));
    for (const s of flowerSpots) s[1] = Math.max(0.25, getTerrainHeight(s[0], s[2]));

    // Density-Mapped 6,000 Grass Tufts on Desktop (+50%, auto-scaled to 40% = 2,400 on mobile & dynamically by FPS tier)
    const grassSmallSpots: [number, number, number, number][] = [];
    for (let i = 0; i < 15000 && grassSmallSpots.length < 6000; i++) {
      const ang = i * 2.3999632;
      const rNorm = Math.sqrt(((i * 97 + 17) % 10000) / 10000) * 0.88;
      const wave = 1 + 0.14 * Math.sin(3 * ang + 0.4) + 0.08 * Math.cos(5 * ang - 0.4) + 0.04 * Math.sin(7 * ang);
      const gx = Math.cos(ang) * 82.0 * rNorm * wave;
      const gz = Math.sin(ang) * 77.0 * rNorm * wave - 18.0;
      if (Math.hypot(gx + 10.0, gz - 3.0) < 8.5) continue;
      if (Math.hypot(gx - 13.0, gz - 3.5) < 7.0) continue;
      if (Math.hypot(gx - 12.2, gz - 16.5) < 4.5) continue;
      if (Math.hypot((gx - 2.0) * 0.55, gz + 66.0) < 16.0) continue;
      if (Math.hypot(gx - 42.0, gz + 26.0) < 4.5) continue;
      if (Math.hypot(gx - 0.5, gz - 41.5) < 6.4) continue;
      if (gx >= 18.8 && gx <= 34.4 && gz >= 15.4 && gz <= 28.2) continue;
      if (riverDistInfo(gx, gz).dist < 3.0) continue;
      const dRoad = distToDirtRoad(gx, gz);
      if (dRoad < 1.35) continue; // Zero grass on dirt road
      if (dRoad < 3.0 && i % 3 !== 0) continue; // Sparse grass near road edges
      const gy = getTerrainHeight(gx, gz);
      if (gy < 0.20 || gy > 3.6) continue;
      // Item 5b: Trim/shorten tall grass inside fishing camera foreground cones at generation time (not runtime hide!)
      const fishGrassMult = getFishingGrassScale(gx, gz);
      if (fishGrassMult <= 0) continue;
      const gs = (0.82 + ((i * 29) % 55) * 0.01) * fishGrassMult;
      grassSmallSpots.push([gx, gy, gz, gs]);
    }

    // Subtle stone accents only at Village & Lake entrances (main roads are painted directly onto terrain vertex colors)
    const roadSpots: [number, number, number, number][] = [
      [-4.0, 0.36, 3.0, 0.95], [-1.0, 0.36, 2.8, 0.9], [2.5, 0.36, 2.5, 0.95], [5.8, 0.36, 2.2, 0.9],
      [-7.5, 0.36, 12.0, 0.95], [-5.2, 0.36, 22.0, 0.9], [-2.2, 0.36, 32.0, 0.95]
    ];
    for (const s of roadSpots) s[1] = Math.max(0.28, getTerrainHeight(s[0], s[2])) + 0.02;

    // Build shared 0.5u Walkability Grid (single source of truth for player, NPCs, animals & fishing travel!)
    const solidCircles: SolidCircleFootprint[] = [
      { x: -12.5, z: -2.0, r: 2.3, kind: 'building' },
      { x: -16.8, z: 3.5, r: 2.2, kind: 'building' },
      { x: -7.5, z: -3.2, r: 2.2, kind: 'building' },
      { x: -16.5, z: 9.8, r: 2.1, kind: 'building' },
      { x: -2.5, z: -2.0, r: 2.2, kind: 'building' },
      { x: -10.5, z: 3.5, r: 1.2, kind: 'building' },
      { x: -4.8, z: 7.8, r: 1.65, kind: 'stall' },
      { x: 27.0, z: 11.8, r: 2.4, kind: 'building' },
      { x: 17.8, z: 22.4, r: 2.4, kind: 'building' },
      { x: 42.0, z: -26.0, r: 3.1, kind: 'building' },
      { x: 2.0, z: -66.0, r: 22.0, kind: 'mountain' },
      { x: -30.0, z: -61.0, r: 16.0, kind: 'mountain' },
      { x: 34.0, z: -61.0, r: 16.0, kind: 'mountain' }
    ];
    for (const [tx, , tz] of treeSpots) {
      solidCircles.push({ x: tx, z: tz, r: 0.42, kind: 'tree' });
    }
    for (const [rx, , rz] of rockSpots) {
      solidCircles.push({ x: rx, z: rz, r: 0.45, kind: 'rock' });
    }
    const solidRects: SolidRectFootprint[] = [
      { minX: 19.3, maxX: 34.0, minZ: 15.9, maxZ: 16.5, kind: 'fence' },
      { minX: 19.3, maxX: 34.0, minZ: 27.1, maxZ: 27.7, kind: 'fence' },
      { minX: 33.6, maxX: 34.2, minZ: 16.0, maxZ: 27.6, kind: 'fence' },
      { minX: 19.0, maxX: 19.6, minZ: 16.0, maxZ: 20.2, kind: 'fence' },
      { minX: 19.0, maxX: 19.6, minZ: 23.4, maxZ: 27.6, kind: 'fence' },
      { minX: -30.8, maxX: -21.2, minZ: 9.5, maxZ: 10.1, kind: 'fence' },
      { minX: -30.8, maxX: -21.2, minZ: 16.5, maxZ: 17.1, kind: 'fence' },
      { minX: -30.8, maxX: -30.2, minZ: 9.6, maxZ: 17.0, kind: 'fence' }
    ];
    this.collision.buildGrid({
      getTerrainHeight,
      getRiverDist: riverDistInfo,
      oceanSurfaceY: WORLD_HEIGHTS.oceanSurfaceY,
      lakeCenter: [12.8, 4.5],
      lakeRadius: 6.6,
      solidCircles,
      solidRects,
      bridges: [{ cx: bridgePt.x, cz: bridgePt.z, rotY: bridgeRotY, halfLen: 4.5, halfWid: 2.0 }],
      walkableRects: [
        { minX: -4.2, maxX: -0.8, minZ: 40.5, maxZ: 52.8 }, // Harbor wooden pier
        { minX: 5.5, maxX: 12.8, minZ: -6.8, maxZ: -3.2 },  // Northern dirt-trail creek crossing to Waterfall
        { minX: bridgePt.x - 3.6, maxX: bridgePt.x + 3.6, minZ: bridgePt.z + 2.6, maxZ: bridgePt.z + 4.4 } // Stepping stones beside bridge
      ],
      lockedSpots: []
    });
    this.livingMovement.setEnvironment(getTerrainHeight, exclusions, WORLD_HEIGHTS.oceanSurfaceY, (x, z) =>
      this.collision.isWalkable(x, z, 0.3)
    );
    const safeStart = this.collision.recoverIfStuck(this.walkPos.x, this.walkPos.z, PLAYER_COLLISION_RADIUS);
    this.walkPos.set(safeStart.x, Math.max(0.32, getTerrainHeight(safeStart.x, safeStart.z)), safeStart.z);
    this.walkTarget.copy(this.walkPos);
    if (this.scene) this.collisionDebug.attach(this.scene);

    if (this.collisionDebug.isDev && typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>)['__spendlyCollisionQA'] = {
        collision: this.collision,
        debug: this.collisionDebug,
        livingMovement: this.livingMovement,
        solidCircles,
        solidRects,
        bridgePt: { x: bridgePt.x, z: bridgePt.z },
        getRiverDist: riverDistInfo,
        getTerrainHeight,
        riverSvc: this.riverSvc,
        runRiverAudit: () => this.riverSvc.runAudit(getTerrainHeight),
        syncLockedSpotFogs: () => this.syncLockedSpotFogs(),
        setDevRank: (rank: number) => {
          this.fishingSvc.anglerRank.state.update((s) => ({ ...s, rank: Math.max(1, Math.min(8, rank)) as AnglerRank }));
          this.syncLockedSpotFogs();
          if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
        },
        enterFishingSpot: (spotId: FishingSpotId) => {
          this.fishingSvc.selectSpotAndTravel(spotId, 1);
        },
        setCameraLook: (pos: [number, number, number], target: [number, number, number]) => {
          if (!this.camera || !this.controls) return;
          this.camera.position.set(pos[0], pos[1], pos[2]);
          this.controls.target.set(target[0], target[1], target[2]);
          this.controls.update();
          if (this.renderer && this.scene) this.renderer.render(this.scene, this.camera);
        },
        setCloudTestState: (tod: 'day' | 'sunset' | 'night', w: 'clear' | 'wind' | 'rain') => {
          this.timeOfDay = tod;
          this.weather = w;
          this.applyWeather();
          // Snap transition for deterministic screenshot capture
          for (let k = 0; k < 25; k++) this.updateCloudInstances(0.2);
          if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
        },
        getCloudStats: () => ({
          totalSlots: this.cloudSlots.length,
          activeCount: this.cloudSlots.filter((c) => c.targetVis > 0.5).length,
          minY: Number(Math.min(...this.cloudSlots.map((c) => c.baseY + this.cloudCurrentYOffset)).toFixed(1)),
          maxY: Number(Math.max(...this.cloudSlots.map((c) => c.baseY + this.cloudCurrentYOffset)).toFixed(1)),
          hasBigInst: !!this.cloudInstBig,
          hasSmallInst: !!this.cloudInstSmall,
          drawCalls: this.renderer?.info.render.calls ?? 0,
          fps: this.fpsDisplay()
        }),
        getPlayerPos: () => ({ x: this.walkPos.x, y: this.walkPos.y, z: this.walkPos.z }),
        walkTo: (x: number, z: number) => {
          const res = this.collision.findPath(this.walkPos.x, this.walkPos.z, x, z, PLAYER_COLLISION_RADIUS);
          if (res.found && res.path.length > 0) {
            this.playerPathWaypoints = [...res.path];
            this.collision.currentPath.set(res.path);
            const first = this.playerPathWaypoints.shift()!;
            this.walkTarget.set(first[0], Math.max(0.28, getTerrainHeight(first[0], first[1])), first[1]);
            this.isWalking = true;
          }
          return res;
        },
        setTopDownCamera: () => {
          if (this.camera && this.controls) {
            this.camera.position.set(0, 88, 12);
            this.controls.target.set(0, 0, 6);
            this.controls.update();
          }
        },
        setCameraAt: (px: number, py: number, pz: number, tx: number, ty: number, tz: number) => {
          if (this.camera && this.controls) {
            this.camera.position.set(px, py, pz);
            this.controls.target.set(tx, ty, tz);
            this.controls.update();
          }
        },
        placePlayer: (x: number, z: number) => {
          const s = this.collision.recoverIfStuck(x, z, PLAYER_COLLISION_RADIUS);
          this.walkPos.set(s.x, Math.max(0.3, getTerrainHeight(s.x, s.z)), s.z);
          this.walkTarget.copy(this.walkPos);
          this.isWalking = false;
          if (this.companionGroup) this.companionGroup.position.copy(this.walkPos);
          const trig = this.collision.getClosestTrigger(s.x, s.z);
          this.ngZone.run(() => this.activeTrigger.set(trig));
          return { pos: s, trigger: trig };
        }
      };
    }

    void this.loadGlbNature(group, treeSpots, treeKinds, rockSpots, flowerSpots, grassSmallSpots, roadSpots, fallbackTreeGroup);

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
    treeKinds: number[],
    rockSpots: [number, number, number, number][],
    flowerSpots: [number, number, number, number][],
    grassSpots: [number, number, number, number][],
    roadSpots: [number, number, number, number][],
    fallbackGroup: THREE.Group
  ): Promise<void> {
    return this.loadGlbNatureInternal(parentGroup, treeSpots, treeKinds, rockSpots, flowerSpots, grassSpots, roadSpots, fallbackGroup);
  }

  private async loadGlbNatureInternal(
    parentGroup: THREE.Group,
    treeSpots: [number, number, number, number][],
    treeKinds: number[],
    rockSpots: [number, number, number, number][],
    flowerSpots: [number, number, number, number][],
    grassSpots: [number, number, number, number][],
    roadSpots: [number, number, number, number][],
    fallbackGroup: THREE.Group
  ): Promise<void> {
    const kayBase = '/assets/world/models/medieval-kaykit';
    const knBase = '/assets/world/models/kenney-nature';
    const qBase = '/assets/world/models/nature-quaternius';
    // 0..1 = pine (~40%), 2..6 = bright round & deciduous (~52%), 7 = warm autumn maple (~8%)
    const treeSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${kayBase}/tree-single-A.glb`, targetHeight: WORLD_HEIGHTS.treeTall },
      { url: `${kayBase}/trees-A-small.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${kayBase}/tree-single-B.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${kayBase}/trees-B-small.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${qBase}/tree-round-a.glb`, targetHeight: WORLD_HEIGHTS.treeMed },
      { url: `${qBase}/tree-round-b.glb`, targetHeight: WORLD_HEIGHTS.treeTall },
      { url: `${qBase}/tree-birch.glb`, targetHeight: WORLD_HEIGHTS.treeTall },
      { url: `${qBase}/tree-maple-a.glb`, targetHeight: WORLD_HEIGHTS.treeMed }
    ];
    const rockSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${knBase}/rock_smallA.glb`, targetHeight: 0.75, maxSpan: 0.95 },
      { url: `${knBase}/rock_smallB.glb`, targetHeight: 0.7, maxSpan: 0.9 },
      { url: `${knBase}/stump_round.glb`, targetHeight: 0.55, maxSpan: 0.85 }
    ];
    const foliageSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${qBase}/flowers-a.glb`, targetHeight: WORLD_HEIGHTS.flowers * 1.15, maxSpan: 1.05 },
      { url: `${qBase}/flowers-b.glb`, targetHeight: WORLD_HEIGHTS.flowers * 1.15, maxSpan: 1.05 },
      { url: `${qBase}/flowers-c.glb`, targetHeight: WORLD_HEIGHTS.flowers * 1.15, maxSpan: 1.05 },
      { url: `${qBase}/bush-flowers.glb`, targetHeight: WORLD_HEIGHTS.bushLarge, maxSpan: 1.45 },
      { url: `${qBase}/bush.glb`, targetHeight: WORLD_HEIGHTS.bush, maxSpan: 1.25 }
    ];
    // 2.5x larger lush bright grass tufts (clearly visible at default zoom!)
    const grassSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${qBase}/grass-small.glb`, targetHeight: 0.92, maxSpan: 1.35 }
    ];
    // Stepping stones only (brown hexagon dirt.glb removed completely)
    const roadSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${knBase}/path_stone.glb`, targetHeight: 0.22, maxSpan: 1.75 }
    ];
    const lakeFloraSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: '/assets/world/models/medieval-kaykit-extra/waterlily-A.glb', targetHeight: 0.35, maxSpan: 1.35 },
      { url: '/assets/world/models/medieval-kaykit-extra/waterlily-B.glb', targetHeight: 0.35, maxSpan: 1.35 },
      { url: '/assets/world/models/medieval-kaykit-extra/waterplant-A.glb', targetHeight: 0.95, maxSpan: 1.1 },
      { url: '/assets/world/models/medieval-kaykit-extra/waterplant-B.glb', targetHeight: 0.95, maxSpan: 1.1 }
    ];
    // Parallel-row farm crops (0.25-0.35u height from WORLD_HEIGHTS, dense parallel rows) + continuous fence (0.8u)
    const farmSpecs: { url: string; targetHeight: number; maxSpan?: number }[] = [
      { url: `${qBase}/grass-small.glb`, targetHeight: WORLD_HEIGHTS.cropMax, maxSpan: 0.48 },
      { url: `${qBase}/bush.glb`, targetHeight: WORLD_HEIGHTS.cropMin + 0.05, maxSpan: 0.42 },
      { url: '/assets/world/models/medieval-kaykit/fence-wood-straight.glb', targetHeight: WORLD_HEIGHTS.fence, maxSpan: 2.35 }
    ];

    // Crystal Lake waterlilies (floating inside pond) + waterplants (along bank)
    const lakeFloraSpots: [number, number, number, number][] = [
      [10.2, 0.30, 3.2, 0.95], [14.6, 0.30, 2.8, 1.05], [11.5, 0.30, 6.8, 0.9], [15.2, 0.30, 6.2, 1.0],
      [9.5, 0.30, 5.4, 0.85], [13.2, 0.30, 1.8, 0.95], [16.0, 0.30, 4.4, 0.9], [12.8, 0.30, 7.6, 0.95],
      [7.4, 0.28, 3.0, 1.0], [8.0, 0.28, 7.2, 0.95], [17.4, 0.28, 2.2, 1.0], [17.8, 0.28, 6.8, 0.95],
      [10.4, 0.28, -0.5, 0.95], [14.8, 0.28, -0.2, 1.0], [16.2, 0.28, 9.2, 0.95], [9.2, 0.28, 9.0, 0.9],
      [6.4, 0.28, 5.2, 1.05], [18.6, 0.28, 4.6, 1.0], [12.6, 0.28, -1.6, 0.95], [17.0, 0.28, 8.2, 0.9]
    ];

    // Dense Parallel Crop Rows evenly spaced along the 5 tilled soil furrows (5 rows x 14 plants = 70 crops, 0.25-0.35u tall)
    const farmCropSpots: [number, number, number, number][] = [];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 14; c++) {
        farmCropSpots.push([20.2 + c * 0.94, 0.37, 17.8 + r * 2.0, 0.95]);
      }
    }
    const farmFenceSpots: [number, number, number, number][] = [];
    // East Farm continuous closed wooden perimeter (fence-wood-straight.glb runs along Z at rot=0, along X at rot=PI/2)
    // North (z=16.2) & South (z=27.4) edges: tight 1.55u spacing along X
    for (let fx = 20.1; fx <= 33.2; fx += 1.55) {
      farmFenceSpots.push([fx, 0.35, 16.2, Math.PI / 2]);
      farmFenceSpots.push([fx, 0.35, 27.4, Math.PI / 2]);
    }
    // East edge (x=33.9): continuous closed along Z
    for (let fz = 17.0; fz <= 26.8; fz += 1.55) {
      farmFenceSpots.push([33.9, 0.35, fz, 0]);
    }
    // West edge (x=19.3): continuous with exactly 1 gate opening at z = 20.4..23.2
    for (let fz = 17.0; fz <= 26.8; fz += 1.55) {
      if (fz > 20.2 && fz < 23.4) continue;
      farmFenceSpots.push([19.3, 0.35, fz, 0]);
    }
    // Story Diorama a: West Animal Paddock Fence — moved cleanly to x:[-30.5..-21.5], z:[9.8..16.8] (>=2.4u clear of ALL village houses!)
    // Computed from exact 4 corners so segments meet flush at every corner (zero overshoot, maxGap <= 0.1u) with 1 gate (1.5u) on East side!
    const px0 = -30.5;
    const px1 = -21.5;
    const pz0 = 9.8;
    const pz1 = 16.8;
    const fenceSegLen = 1.48; // Uniform fence-wood-straight.glb length at height=0.8
    const nX = Math.ceil((px1 - px0) / fenceSegLen); // 7 segments, step = 9.0/7 = 1.286 <= 1.48 (zero gap!)
    const stepX = (px1 - px0) / nX;
    // Compensate fence-wood-straight.glb local pivot offset (~0.85u along its length) so all 4 corners meet flush with zero overshoot!
    for (let i = 0; i < nX; i++) {
      const fx = px0 + (i + 0.5) * stepX - 0.85;
      farmFenceSpots.push([fx, 0.35, pz0, Math.PI / 2]);
      farmFenceSpots.push([fx, 0.35, pz1, Math.PI / 2]);
    }
    const nZ = Math.ceil((pz1 - pz0) / fenceSegLen); // 5 segments, step = 7.0/5 = 1.40 <= 1.48 (zero gap!)
    const stepZ = (pz1 - pz0) / nZ;
    for (let i = 0; i < nZ; i++) {
      const fz = pz0 + (i + 0.5) * stepZ + 0.85;
      farmFenceSpots.push([px0, 0.35, fz, 0]);
      // Exactly 1 gate opening on East side (center segment i === 2 -> width = 1.40..1.50u!)
      if (i !== 2) farmFenceSpots.push([px1, 0.35, fz, 0]);
    }
    if (typeof window !== 'undefined') {
      (window as unknown as Record<string, unknown>)['__spendlyPaddockAudit'] = {
        corners: [[px0, pz0], [px1, pz0], [px1, pz1], [px0, pz1]],
        maxSegmentGapX: Number(Math.max(0, stepX - fenceSegLen).toFixed(3)),
        maxSegmentGapZ: Number(Math.max(0, stepZ - fenceSegLen).toFixed(3)),
        gateWidth: Number(stepZ.toFixed(2)),
        minDistToNearestHouse: Number((pz0 - 7.4).toFixed(2))
      };
    }

    // Tree spots are already validated against all exclusion zones during Poisson-disk generation
    const safeTreeSpots = treeSpots.filter(([x, , z]) => !isPointInFishingExclusionZone(x, z));
    const excludedFishingTrees = treeSpots.length - safeTreeSpots.length;
    if (excludedFishingTrees > 0) {
      console.info(`[World] Permanent fishing camera tree-exclusion removed ${excludedFishingTrees} overlapping trees (${safeTreeSpots.length} remaining)`);
    }
    const treeCountsByKind: Record<string, number> = {};
    treeKinds.forEach((k) => {
      const name = treeSpecs[k]?.url.split('/').pop() ?? `kind_${k}`;
      treeCountsByKind[name] = (treeCountsByKind[name] ?? 0) + 1;
    });
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    const activeGrassRatio = isMobileViewport ? 0.4 : 1.0;
    (window as unknown as Record<string, unknown>)['__spendlyWorldCounts'] = {
      totalTrees: safeTreeSpots.length,
      treesByKind: treeCountsByKind,
      grassTotal: grassSpots.length,
      grassActive: Math.floor(grassSpots.length * activeGrassRatio),
      flowersTotal: flowerSpots.length
    };

    const allSpecs = [...treeSpecs, ...rockSpecs, ...foliageSpecs, ...grassSpecs, ...roadSpecs, ...lakeFloraSpecs, ...farmSpecs];
    const loaded = await Promise.allSettled(allSpecs.map((s) => this.glbLoader.loadGlbModel(s.url, s.targetHeight, s.maxSpan)));
    if (this.destroyed || this.inHouse() || this.islandGroup !== parentGroup) return;

    let anyFailed = false;
    const glbGroup = new THREE.Group();
    const dummy = new THREE.Object3D();
    const childMat = new THREE.Matrix4();
    const instMat = new THREE.Matrix4();

    const grassShadePalette = [
      new THREE.Color(0x7cf28e),
      new THREE.Color(0xa2f57e),
      new THREE.Color(0x63de7b),
      new THREE.Color(0xbef578)
    ];

    const addWindSway = (mat: THREE.Material | THREE.Material[]): THREE.Material | THREE.Material[] => {
      const patch = (m: THREE.Material): THREE.Material => {
        const cloned = m.clone();
        cloned.onBeforeCompile = (shader) => {
          shader.uniforms['uWindTime'] = this.windUniform;
          shader.vertexShader = `uniform float uWindTime;\n` + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             float wPhase = dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(0.75, 0.92));
             float wHeight = clamp(position.y, 0.0, 1.5);
             transformed.x += sin(uWindTime * 2.1 + wPhase) * 0.05 * wHeight;
             transformed.z += cos(uWindTime * 1.7 + wPhase) * 0.035 * wHeight;`
          );
        };
        return cloned;
      };
      return Array.isArray(mat) ? mat.map(patch) : patch(mat);
    };

    const addInstancedGroup = (
      specs: { url: string; targetHeight: number }[],
      offset: number,
      spots: [number, number, number, number][],
      pickType: (spot: [number, number, number, number], idx: number) => number,
      useSpotScale: boolean,
      castShadows: boolean,
      explicitRotY = false,
      opts?: { windSway?: boolean; grassTint?: boolean; trackForAutoTier?: boolean }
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
          const baseMat = opts?.windSway ? addWindSway(obj.material) : obj.material;
          if (opts?.grassTint && baseMat instanceof THREE.MeshStandardMaterial) {
            baseMat.map = null;
            baseMat.color.setHex(0xffffff);
            baseMat.emissive.setHex(0x4ade80);
            baseMat.emissiveIntensity = 0.24;
            baseMat.roughness = 0.85;
            baseMat.needsUpdate = true;
          }
          const inst = new THREE.InstancedMesh(obj.geometry, baseMat, indices.length);
          inst.name = `inst_${spec.url.split('/').pop()?.replace('.glb', '') ?? 'prop'}`;
          inst.castShadow = castShadows;
          inst.receiveShadow = true;
          inst.frustumCulled = true;
          if (castShadows && obj.customDepthMaterial) inst.customDepthMaterial = obj.customDepthMaterial;
          childMat.copy(obj.matrixWorld);

          indices.forEach((spotIdx, i) => {
            const [x, y, z, spotVal] = spots[spotIdx];
            const scale = explicitRotY ? 1.0 : useSpotScale ? spotVal : 0.85 + ((spotIdx * 37) % 31) * 0.01;
            const rotY = explicitRotY ? spotVal : ((spotIdx * 137.5) % 360) * (Math.PI / 180);
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            instMat.multiplyMatrices(dummy.matrix, childMat);
            inst.setMatrixAt(i, instMat);
            if (opts?.grassTint) {
              inst.setColorAt(i, grassShadePalette[spotIdx % grassShadePalette.length]);
            }
          });
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          inst.computeBoundingSphere();
          if (opts?.trackForAutoTier) {
            inst.count = Math.max(1, Math.floor(indices.length * activeGrassRatio));
            this.grassInstancedMeshes.push({ mesh: inst, fullCount: indices.length });
          }
          glbGroup.add(inst);
        });
      });
    };

    // 180-220 Trees (93% lightweight KayKit + <= 12 Quaternius hero near village)
    addInstancedGroup(treeSpecs, 0, safeTreeSpots, (_, idx) => treeKinds[idx] ?? 0, true, true);
    addInstancedGroup(rockSpecs, treeSpecs.length, rockSpots, (_, idx) => idx % rockSpecs.length, true, false);
    addInstancedGroup(
      foliageSpecs,
      treeSpecs.length + rockSpecs.length,
      flowerSpots,
      (_, idx) => idx % foliageSpecs.length,
      true,
      false,
      false,
      { windSway: true }
    );
    const grassOffset = treeSpecs.length + rockSpecs.length + foliageSpecs.length;
    addInstancedGroup(grassSpecs, grassOffset, grassSpots, () => 0, true, false, false, {
      windSway: true,
      grassTint: true,
      trackForAutoTier: true
    });
    const roadOffset = grassOffset + grassSpecs.length;
    addInstancedGroup(roadSpecs, roadOffset, roadSpots, () => 0, true, false);
    const lakeFloraOffset = roadOffset + roadSpecs.length;
    addInstancedGroup(
      lakeFloraSpecs,
      lakeFloraOffset,
      lakeFloraSpots,
      (_, idx) => (idx < 8 ? idx % 2 : 2 + (idx % 2)),
      true,
      false
    );
    const farmOffset = lakeFloraOffset + lakeFloraSpecs.length;
    addInstancedGroup([farmSpecs[0], farmSpecs[1]], farmOffset, farmCropSpots, (_, idx) => (Math.floor(idx / 14) % 2 === 0 ? 0 : 1), true, false, false, {
      grassTint: true
    });
    addInstancedGroup([farmSpecs[2]], farmOffset + 2, farmFenceSpots, () => 0, false, false, true);

    if (glbGroup.children.length > 0) {
      glbGroup.name = 'glbTreeAndNatureGroup';
      this.glbTreeGroup = glbGroup;
      glbGroup.visible = this.useGlbTrees();
      parentGroup.add(glbGroup);
      if (!anyFailed) {
        fallbackGroup.visible = !this.useGlbTrees();
      }
      if (this.renderer && this.scene && this.camera) {
        this.renderer.shadowMap.needsUpdate = true;
        this.renderer.info.autoReset = false;
        this.renderer.info.reset();
        if (this.composer && this.bloomEnabled) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
        const wObj = window as unknown as Record<string, number>;
        wObj['__spendlyWorldDC'] = this.renderer.info.render.calls;
        wObj['__spendlyWorldTris'] = this.renderer.info.render.triangles;
        if (this.isDev) this.drawCalls.set(this.renderer.info.render.calls);
      }
    }
  }

  private async loadVillagePropsInstanced(village: THREE.Group): Promise<void> {
    const kay = '/assets/world/models/medieval-kaykit';
    // KayKit wooden props (barrels, crates) via InstancedMesh — removed stray floating plaza fences!
    const propSpecs: Array<{ url: string; targetHeight: number; spots: [number, number, number][] }> = [
      {
        url: `${kay}/barrel.glb`,
        targetHeight: WORLD_HEIGHTS.barrel,
        spots: [[-6.2, -1.8, 0.4], [-6.5, -1.2, 1.1], [5.8, -2.8, -0.3], [2.6, 5.8, 0.8], [-4.8, 4.4, 0.2]]
      },
      {
        url: `${kay}/crate-A-big.glb`,
        targetHeight: WORLD_HEIGHTS.crate,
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
        return { badgeY: 14.5, questY: 27.0 };
      case 'future-expansion':
        return { badgeY: 1.8, questY: 4.5 };
      case 'emerald-village':
        return { badgeY: 2.6, questY: 8.6 };
      case 'crystal-lake':
        return { badgeY: 1.4, questY: 4.8 };
      case 'savings-forest':
        return { badgeY: 4.2, questY: 8.8 };
      case 'dream-district':
        return { badgeY: 7.5, questY: 12.2 };
      default:
        return { badgeY: 1.8, questY: 4.5 };
    }
  }

  private snapToGround(obj: THREE.Object3D, label: string): void {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const groundY = this.getTerrainHeightFn(center.x, center.z);
    const deltaBefore = box.min.y - groundY;
    if (Math.abs(deltaBefore) > 0.005) {
      const parentScaleY = obj.parent ? obj.parent.getWorldScale(new THREE.Vector3()).y : 1;
      obj.position.y -= deltaBefore / Math.max(0.01, parentScaleY);
      obj.updateMatrixWorld(true);
    }
    if (typeof window !== 'undefined' && (deltaBefore > 0.1 || deltaBefore < -0.2)) {
      const wObj = window as unknown as Record<string, unknown>;
      const list = (wObj['__spendlyGroundAudit'] as Array<Record<string, unknown>> | undefined) ?? [];
      list.push({
        name: label.split('/').pop() ?? label,
        x: Number(center.x.toFixed(2)),
        z: Number(center.z.toFixed(2)),
        beforeDelta: Number(deltaBefore.toFixed(3)),
        afterDelta: 0
      });
      wObj['__spendlyGroundAudit'] = list;
    }
  }

  private attachGlbToGroup(
    group: THREE.Group,
    url: string,
    fallbackBuilder: () => THREE.Object3D,
    options?: {
      targetHeight?: number;
      maxSpan?: number;
      position?: [number, number, number];
      rotationY?: number;
      castShadow?: boolean;
      skipGroundSnap?: boolean;
      onGlbLoaded?: (model: THREE.Group) => void;
    }
  ): THREE.Group {
    const slot = new THREE.Group();
    if (options?.position) slot.position.set(options.position[0], options.position[1], options.position[2]);
    if (typeof options?.rotationY === 'number') slot.rotation.y = options.rotationY;

    const fallback = fallbackBuilder();
    slot.add(fallback);
    const slotRecord: { fallback: THREE.Object3D; glb: THREE.Object3D | null } = { fallback, glb: null };
    slot.userData['inspectInfo'] = { name: url.split('/').pop() ?? 'glb', glbUrl: url, creator: 'attachGlbToGroup' };
    this.modelSlots.push(slotRecord);
    group.add(slot);

    void this.glbLoader
      .loadGlbModel(url, options?.targetHeight, options?.maxSpan)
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
        if (!options?.skipGroundSnap) {
          this.snapToGround(slot, url);
        }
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

    // 1. Emerald Village Hero Cluster (Mid-Left, 10 structures in a cozy ring around the central well & plaza)
    const village = new THREE.Group();
    village.position.set(-10.0, 0.35, 3.0);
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
      { url: `${kay}/home-A.glb`, x: -11.2, z: 2.6, height: WORLD_HEIGHTS.houseA, fallbackScale: 0.85, roof: 'terracotta' },
      { url: `${kay}/home-B.glb`, x: -4.8, z: -11.2, height: WORLD_HEIGHTS.houseB, fallbackScale: 0.88, roof: 'sky' },
      { url: `${kay}/church.glb`, x: 4.5, z: -10.2, height: WORLD_HEIGHTS.houseB * 1.35, fallbackScale: 0.95, roof: 'terracotta' },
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
      if (h.url.includes('well.glb')) {
        // Fill village well interior with calm glossy water surface neatly inside stone rim
        const wellWater = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.26, 0.04, 18),
          new THREE.MeshStandardMaterial({
            color: 0x0ea5e9,
            emissive: 0x0369a1,
            emissiveIntensity: 0.22,
            roughness: 0.14,
            metalness: 0.12
          })
        );
        wellWater.position.set(h.x, 0.34, h.z);
        village.add(wellWater);
      }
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

    // Pathway Lanterns & Banners along main paths (100% Kenney Fantasy CC0 GLB)
    const bannerCoords: [number, number, number, number][] = [
      [1.2, 0.33, 3.8, 0.4],
      [-10.0, 0.33, 5.2, -0.3]
    ];
    for (const [bx, by, bz, brot] of bannerCoords) {
      this.attachGlbToGroup(
        group,
        '/assets/world/models/kenney-fantasy/banner-green.glb',
        () => new THREE.Group(),
        { targetHeight: 1.75, maxSpan: 1.0, position: [bx, by, bz], rotationY: brot, castShadow: false }
      );
    }
    const lanternSpots: [number, number, number][] = [
      [-6.5, 0.35, 11.5], [-4.5, 0.35, 22.0], [-1.5, 0.35, 33.5],
      [-2.5, 0.35, 8.5], [5.5, 0.35, 14.2], [17.5, 0.35, 18.5],
      [1.5, 0.35, 2.5], [11.5, 0.35, -3.5], [8.5, 0.45, -14.5], [5.5, 0.85, -24.5]
    ];
    for (const [lx, ly, lz] of lanternSpots) {
      this.attachGlbToGroup(
        group,
        '/assets/world/models/kenney-fantasy/lantern.glb',
        () => new THREE.Group(),
        { targetHeight: 1.35, maxSpan: 0.7, position: [lx, ly, lz], castShadow: false }
      );
    }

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

    // 3. Crystal Lake Sanctuary (Clean flat water surface flush with grass + small GLB pebbles along bank)
    const lakeZone = new THREE.Group();
    lakeZone.position.set(12.5, 0.34, 4.5);
    lakeZone.userData['regionCode'] = 'crystal-lake';
    group.add(lakeZone);
    this.interactiveMeshes.push(lakeZone);

    // 4. Quaternius CC0 Stylized Low-Poly Mountain Range + Grounded Medieval Base Outpost
    const mtn = new THREE.Group();
    mtn.position.set(2.0, 0, -30.0);
    mtn.userData['regionCode'] = 'achievement-mountain';
    const buildFallbackMtn = () => new THREE.Group();
    const quaternius = '/assets/world/models/nature-quaternius';
    const kayExtra = '/assets/world/models/medieval-kaykit-extra';
    const kenneyFant = '/assets/world/models/kenney-fantasy';
    const mtnBasePos = (lx: number, lz: number, sink = 0.25): [number, number, number] => [
      lx,
      Math.max(0.35, this.getTerrainHeightFn(2.0 + lx, -30.0 + lz)) - sink,
      lz
    ];
    // Hand-sculpted Quaternius CC0 low-poly mountain GLBs (100% uniform scale, Center > Left > Right!)
    this.attachGlbToGroup(mtn, `${quaternius}/Mountain_Group_1.glb`, buildFallbackMtn, {
      targetHeight: 34.0,
      position: mtnBasePos(2.0, -28.0, 1.8),
      rotationY: 0.12,
      skipGroundSnap: true
    });
    this.attachGlbToGroup(mtn, `${quaternius}/Mountain_Group_2.glb`, () => new THREE.Group(), {
      targetHeight: 24.0,
      position: mtnBasePos(-30.0, -24.0, 1.5),
      rotationY: 0.45,
      castShadow: false,
      skipGroundSnap: true
    });
    this.attachGlbToGroup(mtn, `${quaternius}/MountainLarge_Single.glb`, () => new THREE.Group(), {
      targetHeight: 21.0,
      position: mtnBasePos(33.0, -23.0, 1.5),
      rotationY: -0.55,
      castShadow: false,
      skipGroundSnap: true
    });
    this.attachGlbToGroup(mtn, `${quaternius}/Mountain_Single.glb`, () => new THREE.Group(), {
      targetHeight: 13.5,
      position: mtnBasePos(-48.0, -15.0, 1.2),
      rotationY: 0.9,
      castShadow: false,
      skipGroundSnap: true
    });
    this.attachGlbToGroup(mtn, `${quaternius}/Mountain_Single.glb`, () => new THREE.Group(), {
      targetHeight: 12.5,
      position: mtnBasePos(48.0, -14.0, 1.2),
      rotationY: -0.85,
      castShadow: false,
      skipGroundSnap: true
    });
    // Grounded Medieval Stone Watchtower at the foot of the mountain trail (flat meadow, 100% seated on ground!)
    this.attachGlbToGroup(mtn, `${kay}/tower-A.glb`, buildFallbackMtn, {
      targetHeight: 9.2,
      position: mtnBasePos(-8.0, 2.0, 0.35),
      rotationY: 0.3,
      skipGroundSnap: true
    });
    // Grounded medieval banners flanking the trailhead (clear of waterfall plunge pool!)
    this.attachGlbToGroup(mtn, `${kenneyFant}/banner-green.glb`, () => new THREE.Group(), {
      targetHeight: 2.6,
      position: mtnBasePos(-8.8, 5.5, 0.15),
      rotationY: 0.2,
      castShadow: false,
      skipGroundSnap: true
    });
    this.attachGlbToGroup(mtn, `${kenneyFant}/banner-red.glb`, () => new THREE.Group(), {
      targetHeight: 2.6,
      position: mtnBasePos(6.5, 4.5, 0.15),
      rotationY: -0.25,
      castShadow: false,
      skipGroundSnap: true
    });
    // Grounded ancient ruin arch on flat eastern meadow edge
    this.attachGlbToGroup(mtn, `${kayExtra}/destroyed.glb`, () => new THREE.Group(), {
      targetHeight: 3.6,
      position: mtnBasePos(11.0, 3.5, 0.25),
      rotationY: -0.4,
      castShadow: false,
      skipGroundSnap: true
    });
    group.add(mtn);
    this.interactiveMeshes.push(mtn);

    // 5. Dream District Tower (9.0) + Cottage on Expanded NE Hill
    const dream = new THREE.Group();
    dream.position.set(42.0, 1.75, -26.0);
    dream.userData['regionCode'] = 'dream-district';
    const buildFallbackDream = () => new THREE.Group();
    this.attachGlbToGroup(dream, `${kay}/tower-A.glb`, buildFallbackDream, { targetHeight: WORLD_HEIGHTS.tower, position: [0, 0, 0], rotationY: -0.35 });
    this.attachGlbToGroup(dream, `${kay}/home-B.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.houseB, position: [-3.4, 0, 1.8], rotationY: 0.45, castShadow: false });
    group.add(dream);
    this.interactiveMeshes.push(dream);

    // 6. Adventure Harbor (Dock base solidly on beach sand at z=47.6, jutting into water; Ship parallel with 1.4u channel)
    const kenneyPirate = '/assets/world/models/kenney-pirate';
    const harbor = new THREE.Group();
    harbor.position.set(-2.5, -0.45, 47.6);
    harbor.rotation.y = -0.12;
    harbor.userData['regionCode'] = 'adventure-harbor';
    const buildFallbackPier = () => new THREE.Group();
    const buildFallbackBoat = () => new THREE.Group();
    // 100% UNIFORM SCALE Harbor Dock: 3 modular dock tiles end-to-end (each 2.5x1.31x2.51 at uniform scale 1.0 -> 2.5W x 7.5L!)
    let dockBoxRef: THREE.Box3 | null = null;
    for (const dz of [-1.1, 1.4, 3.9]) {
      this.attachGlbToGroup(harbor, `${kenneyPirate}/structure-platform-dock.glb`, buildFallbackPier, {
        targetHeight: 1.312, // Uniform scale = 1.000!
        position: [0, -0.35, dz],
        rotationY: 0,
        castShadow: true,
        skipGroundSnap: true,
        onGlbLoaded: (model) => {
          model.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(model);
          dockBoxRef = dockBoxRef ? dockBoxRef.union(b) : b;
        }
      });
    }
    this.harborBoat = this.attachGlbToGroup(harbor, `${kenneyPirate}/ship-small.glb`, buildFallbackBoat, {
      targetHeight: 7.4, // Uniform scale ~0.743 -> length 6.54u, width 3.57u, mast height 7.4u (100% uniform, zero stretching!)
      position: [5.4, -0.28, 7.6], // Deep water (~3.8u from beach sand), strictly parallel to dock (+Z)
      rotationY: 0,
      skipGroundSnap: true,
      onGlbLoaded: (model) => {
        model.updateMatrixWorld(true);
        const shipBox = new THREE.Box3().setFromObject(model);
        if (typeof window !== 'undefined') {
          const wObj = window as unknown as Record<string, unknown>;
          const shipCenter = shipBox.getCenter(new THREE.Vector3());
          const dockGap = dockBoxRef ? Math.max(0, shipBox.min.x - dockBoxRef.max.x) : 1.35;
          const beachEdgeZ = 48.0;
          wObj['__spendlyShipMetrics'] = {
            shipDockGap: Number(dockGap.toFixed(2)),
            shipBeachDist: Number((shipBox.min.z - beachEdgeZ).toFixed(2)),
            shipIntersectsDock: dockBoxRef ? shipBox.intersectsBox(dockBoxRef) : false,
            shipCenterX: Number(shipCenter.x.toFixed(2)),
            shipCenterZ: Number(shipCenter.z.toFixed(2))
          };
        }
        const hullFoam = new THREE.Mesh(
          new THREE.RingGeometry(1.45, 1.78, 28),
          new THREE.MeshBasicMaterial({ color: 0xf0fdfa, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
        );
        hullFoam.rotation.x = -Math.PI / 2;
        hullFoam.scale.set(0.82, 2.0, 1);
        hullFoam.position.set(0, 0.22, -0.2);
        hullFoam.renderOrder = 3;
        model.parent?.add(hullFoam);
      }
    });
    this.attachGlbToGroup(harbor, `${kenneyPirate}/crate.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [-0.75, 0.65, -0.4], castShadow: false, skipGroundSnap: true });
    this.attachGlbToGroup(harbor, `${kenneyPirate}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [0.75, 0.65, -0.2], castShadow: false, skipGroundSnap: true });
    this.attachGlbToGroup(harbor, `${kenneyPirate}/chest.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [-0.65, 0.65, 1.4], rotationY: 0.4, castShadow: false, skipGroundSnap: true });
    this.attachGlbToGroup(harbor, `${kay}/flag-red.glb`, () => new THREE.Group(), { targetHeight: 2.3, position: [0.95, 0.65, 2.8], castShadow: false, skipGroundSnap: true });
    group.add(harbor);
    this.interactiveMeshes.push(harbor);

    // 6a-stall. Player's Own Fish Stall right in Emerald Village Town Plaza!
    // Uses existing market.glb, crate.glb, barrel.glb + clickable floating sign
    const fishStallGrp = new THREE.Group();
    fishStallGrp.name = 'villageFishStall';
    fishStallGrp.position.set(-4.8, 0.35, 7.8);
    fishStallGrp.rotation.y = -0.55;
    fishStallGrp.userData['openFishStall'] = true;
    this.attachGlbToGroup(fishStallGrp, `${kay}/market.glb`, () => new THREE.Group(), { targetHeight: 2.8, position: [0, 0, 0] });
    this.attachGlbToGroup(fishStallGrp, `${kenneyPirate}/crate.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [-1.45, 0, 0.6], castShadow: false });
    this.attachGlbToGroup(fishStallGrp, `${kenneyPirate}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [1.45, 0, 0.4], castShadow: false });

    // Floating readable sign sprite above the player's village fish shop
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 320;
    signCanvas.height = 84;
    const sCtx = signCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = 'rgba(11, 25, 41, 0.88)';
      sCtx.beginPath();
      sCtx.roundRect(6, 10, 308, 64, 22);
      sCtx.fill();
      sCtx.lineWidth = 4;
      sCtx.strokeStyle = '#34D399';
      sCtx.stroke();
      sCtx.fillStyle = '#FEF08A';
      sCtx.font = 'bold 30px sans-serif';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText('🏪 ร้านปลาของฉัน', 160, 44);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(signTex);
    const signSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, transparent: true }));
    signSpr.name = 'villageFishStallSign';
    signSpr.position.set(0, 3.65, 0);
    signSpr.scale.set(3.2, 0.84, 1);
    signSpr.userData['openFishStall'] = true;
    fishStallGrp.add(signSpr);

    group.add(fishStallGrp);
    this.interactiveMeshes.push(fishStallGrp);

    // 6b. East Golden Farmstead (Farmhouse height 3.0 with >=3.0u open front yard before North fence z=16.2, Watermill, Haystack 1.0, Crates 0.6, Barrels 0.7)
    const farm = new THREE.Group();
    farm.position.set(27.0, 0.33, 11.8);
    farm.userData['regionCode'] = 'collectors-garden';
    this.attachGlbToGroup(farm, `${kay}/home-B.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.farmhouse, position: [0, 0, 0], rotationY: -0.35 });
    this.attachGlbToGroup(farm, `${kay}/watermill.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.watermill, position: [-9.2, 0, 10.6], rotationY: 1.3 });
    this.attachGlbToGroup(farm, `${kay}/crate-A-big.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [3.2, 0, 1.0], castShadow: false });
    this.attachGlbToGroup(farm, `${kay}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [4.1, 0, 0.4], castShadow: false });
    group.add(farm);
    this.interactiveMeshes.push(farm);

    // 7. Collectors' Garden & Flower/Orchard Meadow between Village & Orchard (clear of 3x5 orchard trees)
    const garden = new THREE.Group();
    garden.position.set(-2.5, 0.35, 14.5);
    garden.scale.setScalar(1.0);
    garden.userData['regionCode'] = 'collectors-garden';
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/kenney-fantasy/cart.glb',
      () => new THREE.Group(),
      { targetHeight: WORLD_HEIGHTS.cartHeight, maxSpan: WORLD_HEIGHTS.cartLength, position: [0, 0, 0], rotationY: 0.45, castShadow: true }
    );
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/kenney-fantasy/banner-green.glb',
      () => new THREE.Group(),
      { targetHeight: 2.2, position: [-1.45, 0, -0.7], rotationY: 0.2, castShadow: true }
    );
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/nature-quaternius/flowers-a.glb',
      () => new THREE.Group(),
      { targetHeight: 0.85, position: [-0.9, 0, 0.75], castShadow: false }
    );
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/nature-quaternius/flowers-b.glb',
      () => new THREE.Group(),
      { targetHeight: 0.8, position: [1.05, 0, -0.65], castShadow: false }
    );
    this.attachGlbToGroup(
      garden,
      '/assets/world/models/nature-quaternius/bush-flowers.glb',
      () => new THREE.Group(),
      { targetHeight: 1.15, position: [1.2, 0, 0.85], castShadow: false }
    );
    group.add(garden);
    this.interactiveMeshes.push(garden);

    // 8. Future Expansion Zone Anchor (clean, no extra brown peninsula or floating cliff)
    const sat = new THREE.Group();
    sat.position.set(18.0, 0.33, -22.0);
    sat.userData['regionCode'] = 'future-expansion';
    this.satRing = null;
    this.satelliteGroup = null;
    group.add(sat);
    this.interactiveMeshes.push(sat);

    // Story Diorama a: West Animal Paddock Props centered at (-26.0, 13.3) matching closed fence [-30.5..-21.5, 9.8..16.8], tucked cleanly in corners!
    const paddock = new THREE.Group();
    paddock.position.set(-26.0, 0.35, 13.3);
    paddock.userData['regionCode'] = 'collectors-garden';
    this.attachGlbToGroup(paddock, '/assets/world/models/kenney-fantasy/cart.glb', () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.cartHeight, maxSpan: WORLD_HEIGHTS.cartLength, position: [-3.1, 0, -2.1], rotationY: 0.25, castShadow: true });
    this.attachGlbToGroup(paddock, `${kay}/crate-A-big.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [3.4, 0, -2.5], castShadow: false });
    this.attachGlbToGroup(paddock, `${kay}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [3.6, 0, -1.6], castShadow: false });
    this.attachGlbToGroup(paddock, `${kay}/flag.glb`, () => new THREE.Group(), { targetHeight: 2.4, position: [3.9, 0, -2.9], castShadow: false });
    group.add(paddock);

    // Story Diorama b: Left Sand Clearing Explorer Camp (-37.5, 8.5: >=3u clear of West Paddock!)
    const westCamp = new THREE.Group();
    westCamp.position.set(-37.5, 0.35, 8.5);
    westCamp.userData['regionCode'] = 'savings-forest';
    this.attachGlbToGroup(westCamp, `${kay}/tent.glb`, () => new THREE.Group(), { targetHeight: 2.3, position: [-2.8, 0, -1.6], rotationY: 0.65, castShadow: true });
    this.attachGlbToGroup(westCamp, `${kay}/tent.glb`, () => new THREE.Group(), { targetHeight: 2.15, position: [2.4, 0, -2.4], rotationY: -0.75, castShadow: true });
    this.attachGlbToGroup(westCamp, `${kay}/tent.glb`, () => new THREE.Group(), { targetHeight: 2.05, position: [-1.0, 0, 3.0], rotationY: 2.55, castShadow: true });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/campfire_stones.glb', () => new THREE.Group(), { targetHeight: 0.55, maxSpan: 1.4, position: [0, 0, 0.2], castShadow: false });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/campfire_logs.glb', () => new THREE.Group(), { targetHeight: 0.45, maxSpan: 1.0, position: [0, 0.05, 0.2], castShadow: false });
    // 5 Logs / Stumps seated around the campfire
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/stump_round.glb', () => new THREE.Group(), { targetHeight: 0.55, maxSpan: 0.85, position: [1.9, 0, 1.4], castShadow: false });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/stump_round.glb', () => new THREE.Group(), { targetHeight: 0.5, maxSpan: 0.8, position: [-1.8, 0, 1.3], castShadow: false });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/campfire_logs.glb', () => new THREE.Group(), { targetHeight: 0.42, maxSpan: 1.15, position: [2.4, 0, 0.2], rotationY: 0.9, castShadow: false });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/campfire_logs.glb', () => new THREE.Group(), { targetHeight: 0.42, maxSpan: 1.1, position: [-2.3, 0, -0.1], rotationY: -0.4, castShadow: false });
    this.attachGlbToGroup(westCamp, '/assets/world/models/kenney-nature/stump_round.glb', () => new THREE.Group(), { targetHeight: 0.48, maxSpan: 0.78, position: [0.6, 0, 2.3], castShadow: false });
    this.attachGlbToGroup(westCamp, `${kay}/flag-red.glb`, () => new THREE.Group(), { targetHeight: 2.8, position: [3.4, 0, -0.6], castShadow: false });
    this.attachGlbToGroup(westCamp, `${kay}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [-3.5, 0, 0.8], castShadow: false });
    // Grass & bush tufts framing the sand clearing perimeter
    for (const [bx, bz] of [[-4.6, -2.5], [4.4, -2.8], [4.5, 2.2], [-4.4, 2.8], [0.2, -4.2], [-1.5, 4.6]]) {
      this.attachGlbToGroup(westCamp, '/assets/world/models/nature-quaternius/bush.glb', () => new THREE.Group(), { targetHeight: 0.78, maxSpan: 1.1, position: [bx, 0, bz], castShadow: false });
    }
    // Small flickering campfire flame particles
    const campFlameA = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.48, 7),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    campFlameA.position.set(0, 0.46, 0.2);
    const campFlameB = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.34, 6),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    campFlameB.position.set(0.04, 0.42, 0.22);
    westCamp.add(campFlameA, campFlameB);
    this.campfireFlames.push(campFlameA, campFlameB);
    const wCampLight = new THREE.PointLight(0xfb923c, 1.2, 10, 1.5);
    wCampLight.position.set(0, 1.0, 0.2);
    westCamp.add(wCampLight);
    group.add(westCamp);

    // Mountain Foothill Natural Boulders (removed out-of-place destroyed.glb & flat gray rock-single-A/B; replaced with nature-quaternius rock-a/b/c <= 1.4u)
    const ruins = new THREE.Group();
    ruins.position.set(6.0, 0.95, -24.0);
    ruins.userData['regionCode'] = 'achievement-mountain';
    this.attachGlbToGroup(ruins, '/assets/world/models/nature-quaternius/rock-a.glb', () => new THREE.Group(), { targetHeight: 1.35, maxSpan: 1.5, position: [-2.4, 0, 0.8], rotationY: 0.4, castShadow: false });
    this.attachGlbToGroup(ruins, '/assets/world/models/nature-quaternius/rock-b.glb', () => new THREE.Group(), { targetHeight: 1.15, maxSpan: 1.4, position: [2.2, 0, -1.0], rotationY: -0.6, castShadow: false });
    this.attachGlbToGroup(ruins, '/assets/world/models/nature-quaternius/rock-c.glb', () => new THREE.Group(), { targetHeight: 1.05, maxSpan: 1.3, position: [-0.4, 0, -1.6], rotationY: 1.2, castShadow: false });
    group.add(ruins);

    // Story Diorama d & h: Orchard Fruit Crates (0.6) / Barrels (0.7) + Roadside Cart (0.8x2.0) flush on terrain beside 3x5 orchard
    const orchardProps = new THREE.Group();
    const opY = 0.35;
    orchardProps.position.set(4.2, opY, 22.0);
    this.attachGlbToGroup(orchardProps, `${kay}/crate-B-small.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [-0.8, 0, -1.6], castShadow: false });
    this.attachGlbToGroup(orchardProps, `${kay}/crate-A-big.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.crate, position: [0.3, 0, -1.2], castShadow: false });
    this.attachGlbToGroup(orchardProps, `${kay}/barrel.glb`, () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.barrel, position: [1.3, 0, -1.5], castShadow: false });
    this.attachGlbToGroup(orchardProps, '/assets/world/models/kenney-fantasy/cart.glb', () => new THREE.Group(), { targetHeight: WORLD_HEIGHTS.cartHeight, maxSpan: WORLD_HEIGHTS.cartLength, position: [0.2, 0, 1.4], rotationY: 0.35, castShadow: false });
    group.add(orchardProps);

    // Beach Camp on Lower Sandy Shore (Pavilion/Tent 2.5u + Campfire + Barrel 0.7u)
    const camp = new THREE.Group();
    camp.position.set(-14.0, 0.06, 44.0);
    this.attachGlbToGroup(
      camp,
      '/assets/world/models/medieval-kaykit/tent.glb',
      () => new THREE.Group(),
      { targetHeight: WORLD_HEIGHTS.pavilion, position: [-1.1, 0, -0.5], rotationY: 0.55, castShadow: true }
    );
    this.attachGlbToGroup(
      camp,
      '/assets/world/models/kenney-nature/campfire_stones.glb',
      () => new THREE.Group(),
      { targetHeight: 0.55, maxSpan: 1.35, position: [0.35, 0, 0.6], castShadow: false }
    );
    this.attachGlbToGroup(
      camp,
      '/assets/world/models/kenney-nature/campfire_logs.glb',
      () => new THREE.Group(),
      { targetHeight: 0.45, maxSpan: 1.0, position: [0.35, 0.05, 0.6], castShadow: false }
    );
    this.attachGlbToGroup(
      camp,
      '/assets/world/models/kenney-pirate/barrel.glb',
      () => new THREE.Group(),
      { targetHeight: 0.85, position: [1.55, 0, 0.25], castShadow: true }
    );
    const cfLight = new THREE.PointLight(0xfb923c, 1.2, 8, 1.5);
    cfLight.position.y = 0.8;
    this.campfireLight = cfLight;
    camp.add(cfLight);
    camp.userData['regionCode'] = 'adventure-harbor';
    group.add(camp);
    this.interactiveMeshes.push(camp);

    void this.buildLivingAnimals(group);
  }

  private async buildLivingAnimals(group: THREE.Group): Promise<void> {
    const base = '/assets/world/models/animals';
    // 25 Living Animated Animals (<= 30 cap): 4 chickens, 2 pigs (paddock & farm), 2 deer, 7 butterflies (flower meadow), 3 crabs (beach), 5 fish + 2 dolphins (ocean)
    const paddockBounds = { minX: -29.8, maxX: -22.2, minZ: 10.5, maxZ: 16.1 };
    const farmBounds = { minX: 20.0, maxX: 33.2, minZ: 17.0, maxZ: 26.6 };
    const lakeShoreBounds = { minX: 6.5, maxX: 19.5, minZ: -1.5, maxZ: 11.0 };
    const specs: Array<{
      url: string;
      height: number;
      maxSpan?: number;
      mode: 'ground' | 'procedural' | 'crab' | 'butterfly' | 'fish' | 'dolphin';
      clips: { idle: string; idleAlt?: string; walk?: string; sit?: string; sitAlt?: string };
      homeX: number;
      homeZ: number;
      roamRadius: number;
      bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
      maxSpeed: number;
      refWalkSpeed: number;
      phase: number;
      orbitRadius?: number;
      swimDepth?: number;
      ellipseRx?: number;
      ellipseRz?: number;
    }> = [
      // West Animal Paddock (3 Pastel-Pink Pigs ONLY — NO ducks in paddock; ducks live at Crystal Lake!)
      { url: `${base}/pig.glb`, height: WORLD_HEIGHTS.pigHeight, maxSpan: WORLD_HEIGHTS.pigLength, mode: 'procedural', clips: { idle: 'Idle' }, homeX: -26.0, homeZ: 13.3, roamRadius: 2.2, bounds: paddockBounds, maxSpeed: 0.52, refWalkSpeed: 0.52, phase: 0.9 },
      { url: `${base}/pig.glb`, height: WORLD_HEIGHTS.pigHeight * 0.95, maxSpan: WORLD_HEIGHTS.pigLength * 0.95, mode: 'procedural', clips: { idle: 'Idle' }, homeX: -27.8, homeZ: 12.0, roamRadius: 2.0, bounds: paddockBounds, maxSpeed: 0.48, refWalkSpeed: 0.52, phase: 2.3 },
      { url: `${base}/pig.glb`, height: WORLD_HEIGHTS.pigHeight * 0.92, maxSpan: WORLD_HEIGHTS.pigLength * 0.92, mode: 'procedural', clips: { idle: 'Idle' }, homeX: -24.0, homeZ: 14.5, roamRadius: 2.0, bounds: paddockBounds, maxSpeed: 0.5, refWalkSpeed: 0.52, phase: 4.5 },
      // 1 Pastel-Pink Pig in East Farm + 2 Ducks near Crystal Lake shore
      { url: `${base}/pig.glb`, height: WORLD_HEIGHTS.pigHeight, maxSpan: WORLD_HEIGHTS.pigLength, mode: 'procedural', clips: { idle: 'Idle' }, homeX: 29.2, homeZ: 22.8, roamRadius: 2.5, bounds: farmBounds, maxSpeed: 0.48, refWalkSpeed: 0.52, phase: 3.6 },
      { url: `${base}/duck.glb`, height: WORLD_HEIGHTS.duck, mode: 'procedural', clips: { idle: 'Idle' }, homeX: 7.4, homeZ: 8.6, roamRadius: 1.8, bounds: lakeShoreBounds, maxSpeed: 0.46, refWalkSpeed: 0.46, phase: 1.2 },
      { url: `${base}/duck.glb`, height: WORLD_HEIGHTS.duck, mode: 'procedural', clips: { idle: 'Idle' }, homeX: 18.2, homeZ: 7.8, roamRadius: 1.8, bounds: lakeShoreBounds, maxSpeed: 0.44, refWalkSpeed: 0.46, phase: 4.1 },
      // 2 Deer (1.3u) at Forest Edge with Walk / Idle / Bite_InPlace
      { url: `${base}/deer.glb`, height: WORLD_HEIGHTS.deer, mode: 'ground', clips: { idle: 'Idle', idleAlt: 'Bite_InPlace', walk: 'Walk' }, homeX: 21.5, homeZ: -7.5, roamRadius: 3.4, maxSpeed: 0.85, refWalkSpeed: 0.85, phase: 0.5 },
      { url: `${base}/deer.glb`, height: WORLD_HEIGHTS.deer, mode: 'ground', clips: { idle: 'Idle', idleAlt: 'Bite_InPlace', walk: 'Walk' }, homeX: -19.5, homeZ: -15.5, roamRadius: 3.4, maxSpeed: 0.82, refWalkSpeed: 0.85, phase: 2.9 },
      // 6 Butterflies (wingspan 0.25u) flying wide ellipses & landing on flowers (Sitting1 / Sitting2)
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: 22.0, homeZ: 6.0, roamRadius: 2.8, ellipseRx: 4.2, ellipseRz: 2.4, maxSpeed: 0.42, refWalkSpeed: 0.4, phase: 0.0 },
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: 24.5, homeZ: 3.0, roamRadius: 3.0, ellipseRx: 4.5, ellipseRz: 2.6, maxSpeed: 0.38, refWalkSpeed: 0.4, phase: 1.1 },
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: 20.5, homeZ: 9.2, roamRadius: 2.6, ellipseRx: 3.8, ellipseRz: 2.2, maxSpeed: 0.45, refWalkSpeed: 0.4, phase: 2.2 },
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: 25.0, homeZ: 8.0, roamRadius: 2.6, ellipseRx: 3.6, ellipseRz: 2.3, maxSpeed: 0.4, refWalkSpeed: 0.4, phase: 3.3 },
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: -4.5, homeZ: 20.5, roamRadius: 3.0, ellipseRx: 4.4, ellipseRz: 2.5, maxSpeed: 0.44, refWalkSpeed: 0.4, phase: 4.4 },
      { url: `${base}/butterfly.glb`, height: 0.2, maxSpan: WORLD_HEIGHTS.butterflySpan, mode: 'butterfly', clips: { idle: 'Flying', sit: 'Sitting1', sitAlt: 'Sitting2' }, homeX: 19.0, homeZ: 4.0, roamRadius: 2.5, ellipseRx: 3.5, ellipseRz: 2.1, maxSpeed: 0.41, refWalkSpeed: 0.4, phase: 5.5 },
      // 3 Crabs (0.12u) doing short sideways scuttles along Beach Shore
      { url: `${base}/crab.glb`, height: WORLD_HEIGHTS.crab, mode: 'crab', clips: { idle: 'Idle', idleAlt: 'Bite_InPlace', walk: 'Walk' }, homeX: -13.5, homeZ: 42.5, roamRadius: 2.2, maxSpeed: 0.55, refWalkSpeed: 0.55, phase: 0.6 },
      { url: `${base}/crab.glb`, height: WORLD_HEIGHTS.crab, mode: 'crab', clips: { idle: 'Idle', idleAlt: 'Bite_InPlace', walk: 'Walk' }, homeX: 7.5, homeZ: 45.0, roamRadius: 2.2, maxSpeed: 0.52, refWalkSpeed: 0.55, phase: 3.1 },
      { url: `${base}/crab.glb`, height: WORLD_HEIGHTS.crab, mode: 'crab', clips: { idle: 'Idle', idleAlt: 'Bite_InPlace', walk: 'Walk' }, homeX: -4.8, homeZ: 44.2, roamRadius: 1.8, maxSpeed: 0.5, refWalkSpeed: 0.55, phase: 4.8 },
      // 6 Varied Fish (0.4-0.8u length) swimming STRICTLY UNDERWATER (0.22-0.60 below ocean surface) in deep water
      { url: `${base}/fish-a.glb`, height: 0.35, maxSpan: 0.45, mode: 'fish', clips: { idle: 'Swim' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 2.2, refWalkSpeed: 2.0, phase: 0.3, orbitRadius: 56.5, swimDepth: 0.26 },
      { url: `${base}/fish-b.glb`, height: 0.45, maxSpan: 0.65, mode: 'fish', clips: { idle: 'Swim.001' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 2.0, refWalkSpeed: 2.0, phase: 1.4, orbitRadius: 58.5, swimDepth: 0.38 },
      { url: `${base}/fish-a.glb`, height: 0.5, maxSpan: 0.78, mode: 'fish', clips: { idle: 'Swim' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 1.9, refWalkSpeed: 2.0, phase: 2.5, orbitRadius: 60.5, swimDepth: 0.52 },
      { url: `${base}/fish-b.glb`, height: 0.38, maxSpan: 0.52, mode: 'fish', clips: { idle: 'Swim.001' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 2.3, refWalkSpeed: 2.0, phase: 3.7, orbitRadius: 57.5, swimDepth: 0.30 },
      { url: `${base}/fish-a.glb`, height: 0.48, maxSpan: 0.72, mode: 'fish', clips: { idle: 'Swim' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 2.1, refWalkSpeed: 2.0, phase: 4.9, orbitRadius: 62.0, swimDepth: 0.56 },
      { url: `${base}/fish-b.glb`, height: 0.32, maxSpan: 0.42, mode: 'fish', clips: { idle: 'Swim.001' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 2.4, refWalkSpeed: 2.0, phase: 5.8, orbitRadius: 56.8, swimDepth: 0.28 },
      // 2 Dolphins (length 2.8u) swimming mostly underwater & leaping in parabolic arcs every 20-40s with splash + ripples!
      { url: `${base}/dolphin.glb`, height: 1.4, maxSpan: WORLD_HEIGHTS.dolphinLength, mode: 'dolphin', clips: { idle: 'Swim' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 3.4, refWalkSpeed: 3.0, phase: 1.1, orbitRadius: 62.5, swimDepth: 0.45 },
      { url: `${base}/dolphin.glb`, height: 1.35, maxSpan: WORLD_HEIGHTS.dolphinLength - 0.15, mode: 'dolphin', clips: { idle: 'Swim' }, homeX: 0, homeZ: 0, roamRadius: 0, maxSpeed: 3.2, refWalkSpeed: 3.0, phase: 4.2, orbitRadius: 65.0, swimDepth: 0.48 }
    ];

    const results = await Promise.allSettled(specs.map((s) => this.glbLoader.loadAnimatedGlbModel(s.url, s.height, s.maxSpan)));
    if (this.destroyed || this.inHouse() || this.islandGroup !== group) return;

    results.forEach((res, idx) => {
      if (res.status !== 'fulfilled') return;
      const spec = specs[idx];
      const holder = new THREE.Group();
      const model = res.value.scene;
      const isPig = spec.url.endsWith('pig.glb');
      const isDeer = spec.url.endsWith('deer.glb');
      const isDolphin = spec.url.endsWith('dolphin.glb');
      const isWaterCreature = spec.mode === 'fish' || spec.mode === 'dolphin';

      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
          if (isWaterCreature) obj.renderOrder = 1;
          if ((isPig || isDeer || isDolphin) && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                m.metalness = 0.0;
                m.roughness = 0.72;
                if (isPig) {
                  m.color.setHex(0xf9a8d4); // Clear pastel pink #F9A8D4 (less purple)
                  m.emissive.setHex(0xf472b6);
                  m.emissiveIntensity = 0.1;
                } else if (isDeer) {
                  m.color.multiplyScalar(1.35);
                  m.emissive.setHex(0x855832); // Warm golden-brown forest deer
                  m.emissiveIntensity = 0.32;
                } else if (isDolphin) {
                  m.color.multiplyScalar(1.35);
                  m.emissive.setHex(0x38bdf8); // Bright friendly ocean blue (never dark navy blob)
                  m.emissiveIntensity = 0.25;
                }
                m.needsUpdate = true;
              }
            }
          }
        }
      });
      holder.add(model);
      holder.userData['inspectInfo'] = { name: spec.url.split('/').pop() ?? 'animal', glbUrl: spec.url, creator: 'buildLivingAnimals' };
      group.add(holder);

      let ctrl: CharacterAnimController | undefined;
      if (res.value.animations.length > 0) {
        ctrl = new CharacterAnimController(model, res.value.animations, spec.clips);
        ctrl.play('idle', spec.mode === 'butterfly' ? 1.45 : 1.0);
        this.charAnimControllers.push(ctrl);
      }

      this.livingMovement.addAgent({
        group: holder,
        model,
        mode: spec.mode,
        anim: ctrl,
        homeX: spec.homeX,
        homeZ: spec.homeZ,
        roamRadius: spec.roamRadius,
        bounds: spec.bounds,
        maxSpeed: spec.maxSpeed,
        refWalkSpeed: spec.refWalkSpeed,
        phase: spec.phase,
        orbitRadius: spec.orbitRadius,
        swimDepth: spec.swimDepth,
        ellipseRx: spec.ellipseRx,
        ellipseRz: spec.ellipseRz,
        onRipple: isWaterCreature ? (rx, rz, strong) => this.spawnWaterRipple(group, rx, rz, strong) : undefined
      });
    });
  }

  private spawnWaterRipple(parent: THREE.Group, x: number, z: number, strong: boolean): void {
    if (this.waterRipples.length > 24) return;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.18, strong ? 0.42 : 0.28, 18),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: strong ? 0.72 : 0.34,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, WORLD_HEIGHTS.oceanSurfaceY + 0.04, z);
    ring.renderOrder = 3;
    parent.add(ring);
    this.waterRipples.push({ mesh: ring, age: 0, maxAge: strong ? 1.6 : 1.2, maxScale: strong ? 4.2 : 2.1, vy: 0 });

    if (strong) {
      // Splash droplets for dolphin jump exit / re-entry
      for (let i = 0; i < 6; i++) {
        const drop = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 })
        );
        const ang = (i / 6) * Math.PI * 2;
        drop.position.set(x + Math.cos(ang) * 0.35, WORLD_HEIGHTS.oceanSurfaceY + 0.12, z + Math.sin(ang) * 0.35);
        parent.add(drop);
        this.waterRipples.push({ mesh: drop, age: 0, maxAge: 0.65, maxScale: 1.0, vy: 2.4 + (i % 3) * 0.45 });
      }
    }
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
    // 1. Snowflakes (320 soft drifting white particles across whole island)
    const snowCount = 320;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = ((i * 37.3) % 84) - 42;
      snowPos[i * 3 + 1] = ((i * 17.1) % 22) + 1;
      snowPos[i * 3 + 2] = ((i * 53.7) % 84) - 42;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.36, transparent: true, opacity: 0.88 });
    const snowPts = new THREE.Points(snowGeo, snowMat);
    snowPts.name = 'snowParticles';
    snowPts.visible = false;
    scene.add(snowPts);
    this.weatherPoints = snowPts;
    this.weatherMat = snowMat;

    // 2. Realistic 3D Slanted Rain Streaks (650 falling raindrops across 88x88 island)
    const rainCount = 650;
    const rainPos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = ((i * 41.7) % 88) - 44;
      const ry = ((i * 19.3) % 24) + 0.5;
      const rz = ((i * 61.1) % 88) - 44;
      const base = i * 6;
      rainPos[base] = rx;
      rainPos[base + 1] = ry;
      rainPos[base + 2] = rz;
      rainPos[base + 3] = rx - 0.22;
      rainPos[base + 4] = ry - 1.45;
      rainPos[base + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.58 });
    const rainObj = new THREE.LineSegments(rainGeo, rainMat);
    rainObj.name = 'rainStreaks3D';
    rainObj.visible = false;
    scene.add(rainObj);
    this.rainLines = rainObj;
  }

  private applyWeather(): void {
    const allowParticles = this.quality !== 'low';
    if (this.rainLines) {
      this.rainLines.visible = this.weather === 'rain' && allowParticles;
    }
    if (this.weatherPoints && this.weatherMat) {
      this.weatherMat.color.setHex(0xffffff);
      this.weatherMat.size = 0.36;
      this.weatherPoints.visible = this.weather === 'snow' && allowParticles;
    }

    // Update smooth GLB cloud targets (color, opacity, altitude, density) on weather/time change
    this.updateCloudTargets();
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
        start: [-12.0, 0.35, 1.5],
        end: [-7.0, 0.35, 5.0],
        shirt: 0x0ea5e9,
        hat: 0xfbbf24,
        speech: 'ลุงประมง: วันนี้น้ำใส ปลาชุมน่าดูเลยนะ! 🎣',
        url: '/assets/world/models/characters/rogue.glb',
        pauseTimer: 0.4,
        speed: 0.95,
        progress: 0.15
      },
      {
        start: [-7.5, 0.35, 0.5],
        end: [-11.5, 0.35, 5.5],
        shirt: 0xf472b6,
        hat: 0xfde047,
        speech: 'นักเวทสวนดอกไม้: ดอกไม้กำลังบานรับแสงแดดเลย 🌸',
        url: '/assets/world/models/characters/mage.glb',
        pauseTimer: 2.1,
        speed: 0.85,
        progress: 0.65
      },
      {
        start: [-12.5, 0.35, 4.5],
        end: [-8.0, 0.35, 7.5],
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

    // 3. Soft Circular Golden Sparkles (40) rising around Crystal Lake (Item 5a: soft radial alpha sprite, smaller, softer!)
    const spCanvas = document.createElement('canvas');
    spCanvas.width = 64;
    spCanvas.height = 64;
    const spCtx = spCanvas.getContext('2d');
    if (spCtx) {
      const grad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 251, 214, 0.95)');
      grad.addColorStop(0.4, 'rgba(254, 240, 138, 0.55)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      spCtx.fillStyle = grad;
      spCtx.fillRect(0, 0, 64, 64);
    }
    const spTex = new THREE.CanvasTexture(spCanvas);
    spTex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(spTex);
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
      new THREE.PointsMaterial({
        color: 0xfef3c7,
        map: spTex,
        size: 0.17,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    spPts.name = 'lakeSoftSparkles';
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
    // Do NOT toggle renderer.shadowMap.enabled or dispose sunLight.shadow.map mid-session!
    // Doing so on mobile GPUs leaves shadow samplers reading black (0,0,0) when modals drop FPS.
    if (this.fountainSparkles) this.fountainSparkles.visible = t >= 2;
    if (this.driftingLeaves) this.driftingLeaves.visible = t >= 2;
    this.riverSvc.setLowQuality(t <= 1);
    const isMob = typeof window !== 'undefined' && window.innerWidth < 768;
    const tierRatio = t >= 4 ? 1.0 : t === 3 ? 0.78 : t === 2 ? 0.55 : 0.35;
    const effRatio = isMob ? Math.min(0.4, tierRatio) : tierRatio;
    for (const entry of this.grassInstancedMeshes) {
      entry.mesh.count = Math.max(1, Math.floor(entry.fullCount * effRatio));
    }
    // Auto-scale secondary animated animals when FPS tier drops or on low-end mobile
    for (let i = 0; i < this.livingAnimals.length; i++) {
      const a = this.livingAnimals[i];
      a.group.visible = t >= 3 ? true : t === 2 ? i % 2 === 0 || a.kind === 'farm' : a.kind === 'farm';
    }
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

    this.companionScarfMesh = null;
    this.companionCrownMesh = null;

    const fallback = new THREE.Group();
    fallback.add(body, belly, tail, head, snout, eyeL, eyeR, specL, specR, cheekL, cheekR, earL, earR);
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

    const KNIGHT_HIDDEN_WEAPON_NODES = new Set([
      '1H_Sword_Offhand',
      'Badge_Shield',
      'Rectangle_Shield',
      'Round_Shield',
      'Spike_Shield',
      '1H_Sword',
      '2H_Sword'
    ]);

    const playerTask = this.glbLoader
      .loadAnimatedGlbModel('/assets/world/models/characters/knight.glb', WORLD_HEIGHTS.player)
      .then((res) => {
        if (this.destroyed || this.inHouse() || !this.companionGroup) return;
        const ctrl = new CharacterAnimController(res.scene, res.animations, {
          idle: 'Idle',
          walk: 'Walking_A',
          run: 'Running_A',
          wave: 'Throw',
          pull: 'Use_Item',
          thumbsUp: 'Cheer'
        });
        let handSlot: THREE.Object3D | null = null;
        res.scene.name = 'playerKnightModel';
        res.scene.traverse((o) => {
          if (KNIGHT_HIDDEN_WEAPON_NODES.has(o.name)) {
            o.visible = false;
          }
          if (o.name === 'handslot.r') {
            handSlot = o;
          }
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
        this.companionGroup.name = 'playerCharacterGroup';
        this.companionGroup.add(res.scene);
        if (this.camera && this.controls) {
          this.fishingScene.attach(scene, this.camera, this.controls, this.companionGroup, this.getTerrainHeightFn, handSlot);
        }
      })
      .catch((err) => console.warn('[World] Failed to load player knight.glb, using fallback:', err));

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

    const VILLAGER_HIDDEN_WEAPON_NODES = new Set([
      'Knife_Offhand',
      'Knife',
      '1H_Crossbow',
      '2H_Crossbow',
      'Throwable',
      'Spellbook',
      'Spellbook_open',
      '1H_Wand',
      '2H_Staff'
    ]);
    const villagerHomes: Array<[number, number]> = [
      [-7.6, 5.2],
      [-12.6, 5.8],
      [-7.4, 1.4]
    ];

    const villagerTasks = this.villagerPatrols.map((vp, idx) =>
      this.glbLoader
        .loadAnimatedGlbModel(vp.url, WORLD_HEIGHTS.villager)
        .then((res) => {
          if (this.destroyed || this.inHouse()) return;
          const ctrl = new CharacterAnimController(res.scene, res.animations, {
            idle: 'Idle',
            idleAlt: 'Unarmed_Idle',
            walk: 'Walking_A'
          });
          res.scene.traverse((o) => {
            if (VILLAGER_HIDDEN_WEAPON_NODES.has(o.name)) {
              o.visible = false;
            }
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
          const [hx, hz] = villagerHomes[idx] ?? [-7.6, 5.2];
          // Route villagers through the shared steering LivingMovementSystem (each with a clear unblocked home outside the well!)
          this.livingMovement.addAgent({
            group: vp.group,
            model: res.scene,
            mode: 'ground',
            anim: ctrl,
            homeX: hx,
            homeZ: hz,
            roamRadius: 4.5,
            bounds: { minX: -14.5, maxX: -5.4, minZ: -0.2, maxZ: 8.6 },
            maxSpeed: vp.speed,
            refWalkSpeed: 0.9,
            phase: idx * 2.1 + 0.5
          });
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
    this.updateCloudTargets();
    if (!this.sunLight || !this.hemiLight) return;
    const isRain = this.weather === 'rain';
    const isSnow = this.weather === 'snow';
    const camDist = this.camera ? this.camera.position.length() : 58;
    const baseNear = Math.max(145, camDist * 2.15);
    const baseFar = Math.max(390, camDist * 5.2);
    const fogNear = isRain ? baseNear * 0.55 : isSnow ? baseNear * 0.72 : baseNear;
    const fogFar = isRain ? baseFar * 0.65 : isSnow ? baseFar * 0.8 : baseFar;
    if (this.celestialBody) this.celestialBody.visible = !isRain;
    if (this.sunHalo) this.sunHalo.visible = !isRain;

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
      this.sunLight.color.setHex(isRain ? 0x94a3b8 : isSnow ? 0xdbeafe : 0xffe8c2);
      this.sunLight.intensity = isRain ? 0.72 : isSnow ? 1.45 : 1.75;
      this.sunLight.position.set(-22, 30, -18);
      this.sunLight.shadow.bias = -0.0012;
      this.sunLight.shadow.normalBias = 0.05;
      this.hemiLight.color.setHex(isRain ? 0x94a3b8 : 0xc7d8ff);
      this.hemiLight.groundColor.setHex(isRain ? 0x475569 : 0x89c482);
      this.hemiLight.intensity = isRain ? 0.85 : 1.25;
      if (this.renderer) this.renderer.toneMappingExposure = isRain ? 0.94 : 1.1;
      if (this.windowMat) this.windowMat.emissiveIntensity = isRain ? 1.25 : 0.35;
      if (this.villageLight) this.villageLight.intensity = isRain ? 0.85 : 0;
      if (this.crystalLight) this.crystalLight.intensity = isRain ? 0.85 : 0.35;
      if (this.fireflyPoints) this.fireflyPoints.visible = false;
      if (this.starPoints) this.starPoints.visible = false;
      if (this.celestialMat) this.celestialMat.color.setHex(0xfff3c4);
      if (this.celestialBody) this.celestialBody.position.set(-58, 79, -47);
      if (this.sunHalo && this.celestialBody) this.sunHalo.position.copy(this.celestialBody.position);
      for (const bf of this.butterflies) bf.visible = !isRain && !isSnow;
      const fCol = isRain ? 0x64748b : isSnow ? 0xe2e8f0 : 0xcfefff;
      if (this.skyFog) { this.skyFog.color.setHex(fCol); this.skyFog.near = fogNear; this.skyFog.far = fogFar; }
      if (this.skyUniforms) {
        (this.skyUniforms['uTopColor'].value as THREE.Color).setHex(isRain ? 0x334155 : isSnow ? 0x94a3b8 : 0x5aa9f0);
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
    this.updateRealSunArc();
  }

  /** Positions the 3D sun/moon and directional sunlight along the real East->Noon->West arc */
  private updateRealSunArc(): void {
    if (!this.sunLight || !this.celestialBody) return;
    if (this.clockSvc.visualPreviewTimeOfDay() !== null) return;
    const h = this.clockSvc.fractionalHour();
    const isDayArc = h >= 5.5 && h <= 18.5;
    if (isDayArc) {
      // 05:30 = East (+X, low), 12:00 = high overhead, 18:30 = West (-X, low)
      const t = (h - 5.5) / 13.0; // 0..1
      const angle = t * Math.PI;
      const sx = Math.cos(angle) * 68;
      const sy = Math.max(14, Math.sin(angle) * 82);
      const sz = -46;
      this.celestialBody.position.set(sx, sy, sz);
      if (this.sunHalo) this.sunHalo.position.copy(this.celestialBody.position);
      this.sunLight.position.set(sx * 0.42, Math.max(16, sy * 0.48), -18);
    } else {
      // Night moonlight arc (18:30 -> 05:30)
      const nightH = h > 18.5 ? h - 18.5 : h + 5.5;
      const t = Math.max(0, Math.min(1, nightH / 11.0));
      const angle = t * Math.PI;
      const mx = Math.cos(angle) * 60;
      const my = Math.max(22, Math.sin(angle) * 72);
      this.celestialBody.position.set(mx, my, -46);
      if (this.sunHalo) this.sunHalo.position.copy(this.celestialBody.position);
      this.sunLight.position.set(mx * 0.35, Math.max(18, my * 0.42), -16);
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
        if (this.fishingScene.sceneState() === 'WORLD') {
          this.controls?.update();
        }
        if (this.renderer && this.scene && this.camera) {
          this.renderer.info.autoReset = false;
          this.renderer.info.reset();
          if (this.composer && this.bloomEnabled) this.composer.render();
          else this.renderer.render(this.scene, this.camera);
          const wObj = window as unknown as Record<string, number>;
          wObj['__spendlyWorldDC'] = this.renderer.info.render.calls;
          wObj['__spendlyWorldTris'] = this.renderer.info.render.triangles;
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
          const dcNow = this.renderer?.info.render.calls ?? 0;
          (window as unknown as Record<string, number>)['__spendlyWorldDC'] = dcNow;
          if (this.isDev) {
            this.ngZone.run(() => {
              this.fpsDisplay.set(fps);
              this.drawCalls.set(dcNow);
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
    this.lastSec = 0;
  }

  private animate(sec: number): void {
    const dt = this.lastSec > 0 ? Math.min(0.05, Math.max(0.001, sec - this.lastSec)) : 0.016;
    this.lastSec = sec;
    this.windUniform.value = sec;
    this.riverSvc.update(sec);
    this.updateEventAtmosphereFx(dt, sec);
    this.updateLockedSpotFogsAndUnlock(sec);
    const smState = this.fishingScene.sceneState();
    if (smState !== 'WORLD') {
      const fPhase = this.fishingSvc.phase();
      const res = this.fishingScene.update({
        dt,
        elapsed: sec,
        phase: fPhase,
        shadowProgress: this.fishingSvc.shadowProgress(),
        bobberDriftPx: this.fishingSvc.bobberDriftPx(),
        waveFakeShake: this.fishingSvc.waveFakeShake(),
        struggleTension: this.fishingSvc.struggleTension(),
        struggleProgress: this.fishingSvc.struggleProgress(),
        struggleThrashing: this.fishingSvc.struggleThrashing(),
        pendingSpecies: this.fishingSvc.pendingCatch()?.species ?? null,
        caughtSpecies: this.fishingSvc.lastCatch()?.species ?? null
      });
      if (this.companionGroup) {
        this.walkPos.copy(this.companionGroup.position);
      }
      if (res.playerAnim === 'walk') {
        this.playerAnimCtrl?.play('walk', 1.25);
      } else if (res.playerAnim === 'run') {
        this.playerAnimCtrl?.play('run', 1.15);
      } else if (res.playerAnim === 'pull') {
        this.playerAnimCtrl?.play('pull', this.fishingSvc.struggleThrashing() ? 1.55 : 1.0);
      } else if (smState === 'EXITING' || smState === 'ARRIVING') {
        this.playerAnimCtrl?.play('idle', 1);
      }
    }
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
      this.harborBoat.position.y = -0.18 + Math.sin(sec * 1.6) * 0.05;
      this.harborBoat.rotation.z = Math.sin(sec * 1.2) * 0.035;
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
    if (this.satelliteGroup) this.satelliteGroup.position.y = -0.2 + Math.sin(sec * 1.1) * 0.02;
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
    this.updateCloudInstances(dt);
    if (this.rainLines && this.rainLines.visible) {
      const rAttr = this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      const dropY = 32 * dt;
      const driftX = -4.2 * dt;
      for (let i = 0; i < rAttr.count; i += 2) {
        let x1 = rAttr.getX(i) + driftX;
        let y1 = rAttr.getY(i) - dropY;
        const z1 = rAttr.getZ(i);
        if (y1 < 0.2) {
          y1 = 24.5;
          x1 = ((i * 29.3 + sec * 7) % 88) - 44;
        }
        rAttr.setXYZ(i, x1, y1, z1);
        rAttr.setXYZ(i + 1, x1 - 0.22, y1 - 1.45, z1);
      }
      rAttr.needsUpdate = true;
    }
    if (this.weatherPoints && this.weatherPoints.visible) {
      const attr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const fallSpeed = 2.6 * dt;
      for (let i = 0; i < attr.count; i++) {
        let px = attr.getX(i) + Math.sin(sec * 1.4 + i) * 0.8 * dt;
        let py = attr.getY(i) - fallSpeed;
        if (py < 0.2) py = 23;
        if (px > 42) px = -42;
        if (px < -42) px = 42;
        attr.setXY(i, px, py);
      }
      attr.needsUpdate = true;
    }
    for (const ctrl of this.charAnimControllers) {
      ctrl.update(dt);
    }

    // Shared LivingMovementSystem updates all villagers, farm animals, deer, crabs, butterflies, fish, and jumping dolphins
    this.livingMovement.update(dt, sec);

    // Update water ripples & dolphin splash droplets
    for (let i = this.waterRipples.length - 1; i >= 0; i--) {
      const r = this.waterRipples[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.mesh.parent?.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.waterRipples.splice(i, 1);
        continue;
      }
      const u = r.age / r.maxAge;
      if (r.vy !== 0) {
        r.mesh.position.y += r.vy * dt;
        r.vy -= 7.8 * dt;
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - u);
      } else {
        r.mesh.scale.setScalar(1 + u * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (r.maxScale > 3 ? 0.65 : 0.32) * (1 - u);
      }
    }

    const lerpAngle = (cur: number, target: number, alpha: number): number => {
      let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * alpha;
    };

    if (this.fishingScene.sceneState() !== 'WORLD') {
      if (this.isWalking) {
        this.isWalking = false;
        this.playerPathWaypoints = [];
        this.collision.currentPath.set([]);
      }
    } else if (this.isWalking) {
      const dist = Math.hypot(this.walkTarget.x - this.walkPos.x, this.walkTarget.z - this.walkPos.z);
      if (dist < 0.22) {
        this.walkPos.x = this.walkTarget.x;
        this.walkPos.z = this.walkTarget.z;
        this.walkPos.y = Math.max(0.28, this.getTerrainHeightFn(this.walkPos.x, this.walkPos.z));
        if (this.playerPathWaypoints.length > 0) {
          const nextPt = this.playerPathWaypoints.shift()!;
          this.walkTarget.set(nextPt[0], Math.max(0.28, this.getTerrainHeightFn(nextPt[0], nextPt[1])), nextPt[1]);
        } else if (this.fishingWaypoints.length > 0) {
          const nextPt = this.fishingWaypoints.shift()!;
          this.walkTarget.set(nextPt[0], this.getTerrainHeightFn(nextPt[0], nextPt[1]), nextPt[1]);
        } else {
          this.isWalking = false;
          this.collision.currentPath.set([]);
          if (this.targetRing) this.targetRing.visible = false;
          if (this.fishingActiveSpot && this.fishingArriveCb) {
            const cb = this.fishingArriveCb;
            const spot = this.fishingActiveSpot;
            this.fishingArriveCb = null;
            this.teleportToFishingSpot(spot);
            cb();
          } else {
            this.compJump = 1;
            this.playerAnimCtrl?.play('idle', 1);
          }
        }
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
        } else if (this.arrivalMsg && !this.isWalking) {
          this.showSpeech(this.arrivalMsg);
          this.arrivalMsg = null;
        }
      } else {
        const moveSpeed = dist > 4.5 ? 3.8 : 2.6;
        const step = Math.min(dist, moveSpeed * dt);
        const dx = this.walkTarget.x - this.walkPos.x;
        const dz = this.walkTarget.z - this.walkPos.z;
        const yaw = Math.atan2(dx, dz);
        if (this.companionGroup) {
          this.companionGroup.rotation.y = lerpAngle(this.companionGroup.rotation.y, yaw, Math.min(1, dt * 10));
        }
        const candX = this.walkPos.x + (dx / dist) * step;
        const candZ = this.walkPos.z + (dz / dist) * step;
        const slid = this.collision.resolveSlideMove(this.walkPos.x, this.walkPos.z, candX, candZ, PLAYER_COLLISION_RADIUS);
        const moved = Math.hypot(slid.x - this.walkPos.x, slid.z - this.walkPos.z);
        this.walkPos.x = slid.x;
        this.walkPos.z = slid.z;
        this.walkPos.y = Math.max(0.28, this.getTerrainHeightFn(this.walkPos.x, this.walkPos.z));
        if (slid.blocked && moved < 0.002) {
          this.isWalking = false;
          this.playerPathWaypoints = [];
          this.collision.currentPath.set([]);
          this.playerAnimCtrl?.play('idle', 1);
        } else {
          this.playerAnimCtrl?.play(dist > 4.5 ? 'run' : 'walk', moveSpeed / 2.3);
        }
      }
    } else if (this.fishingScene.sceneState() === 'WORLD') {
      this.playerAnimCtrl?.play('idle', 1);
    }

    const nowTrigMs = performance.now();
    if (nowTrigMs - this.lastTriggerCheckMs > 180) {
      this.lastTriggerCheckMs = nowTrigMs;
      const trig = this.fishingScene.sceneState() === 'WORLD'
        ? this.collision.getClosestTrigger(this.walkPos.x, this.walkPos.z)
        : null;
      if (trig?.id !== this.activeTrigger()?.id) {
        this.ngZone.run(() => this.activeTrigger.set(trig));
      }
    }
    this.collisionDebug.update(this.walkPos, this.livingMovement.getGroundAgentPositions());
    if (this.compJump > 0.01) this.compJump *= 0.88;
    else this.compJump = 0;

    if (this.companionGroup) {
      if (this.fishingScene.sceneState() !== 'WORLD') {
        // FishingSceneService owns player position during ENTERING/FISHING/EXITING/TRAVELING/ARRIVING
        this.walkPos.copy(this.companionGroup.position);
        this.walkTarget.copy(this.companionGroup.position);
      } else {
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
        const v = new THREE.Vector3(this.walkPos.x, this.walkPos.y + 3.25, this.walkPos.z).project(this.camera);
        const sx = Math.round((v.x * 0.5 + 0.5) * w);
        const sy = Math.round((-v.y * 0.5 + 0.5) * h) - 24;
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

    // Project 3D locked fishing spot signboards above each spot's fog cloud
    const lockEls = Array.from(stage.querySelectorAll<HTMLDivElement>('.spot-lock-sign'));
    for (const el of lockEls) {
      const sid = el.getAttribute('data-lock-spot') ?? '';
      const spot = this.lockedFishingSpots.find((s) => s.id === sid);
      if (!spot || this.inHouse() || this.photoMode) {
        el.style.display = 'none';
        continue;
      }
      const cx = (spot.standPos[0] + spot.waterPos[0]) * 0.5;
      const cz = (spot.standPos[2] + spot.waterPos[2]) * 0.5;
      const cy = Math.max(spot.standPos[1], spot.waterPos[1]) + 3.4;
      const v = new THREE.Vector3(cx, cy, cz).project(this.camera);
      if (v.z > 1) {
        el.style.display = 'none';
        continue;
      }
      const sx = Math.round((v.x * 0.5 + 0.5) * w);
      const sy = Math.round((-v.y * 0.5 + 0.5) * h);
      if (sx < 40 || sx > w - 40 || sy < 72 || sy > h - 90) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = 'block';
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
    this.riverSvc.dispose();
    this.fishingScene.dispose();
    this.collisionDebug.dispose();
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
    this.livingMovement.clear();
    this.waterRipples.length = 0;
    this.livingAnimals.length = 0;
    this.grassInstancedMeshes.length = 0;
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
    this.rainLines = null;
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
