import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { WorldCompanion, WorldCollectible, WorldRegion } from '../models/world.models';
import { WorldSfxService } from '../services/world-sfx.service';

interface ZoneAnchor {
  code: string;
  xPct: number; // % inside island board (0..100)
  yPct: number;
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
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel($event)"
      (wheel)="onWheel($event)">

      <!-- Ambient Sky & Stars / Sun Glow -->
      <div class="sky-glow"></div>
      @if (timeOfDay === 'night') {
        <div class="stars-layer" aria-hidden="true">
          <span class="star" style="top:10%;left:15%"></span>
          <span class="star" style="top:16%;left:42%"></span>
          <span class="star" style="top:12%;left:74%"></span>
          <span class="star" style="top:24%;left:85%"></span>
          <span class="star" style="top:22%;left:26%"></span>
          <span class="star" style="top:8%;left:58%"></span>
        </div>
      }

      <!-- Drifting Lightweight Clouds -->
      <div class="clouds-layer" aria-hidden="true">
        <div class="cloud c1"></div>
        <div class="cloud c2"></div>
      </div>

      <!-- Pan & Zoom Camera Container -->
      <div
        class="camera-rig"
        [style.transform]="'translate3d(' + panX() + 'px,' + panY() + 'px,0) scale(' + zoom() + ')'">

        <!-- Gentle Floating Island Board -->
        <div #boardEl class="island-board" [class.bursting]="isBursting()">
          @if (!imgFailed()) {
            <img
              src="/assets/world/island-base.png"
              alt="เกาะลอยฟ้า Spendly World"
              class="island-img"
              draggable="false"
              (error)="imgFailed.set(true)" />
          } @else {
            <!-- Clean Illustrated Fallback if /assets/world/island-base.png is missing -->
            <div class="island-fallback-art" aria-label="ฉากเกาะสำรอง Spendly World"></div>
          }

          <!-- Day / Sunset / Night Atmospheric Tint -->
          <div class="atmosphere-tint" [ngClass]="'tint-' + timeOfDay"></div>

          <!-- Ambient Fireflies -->
          @if (timeOfDay !== 'day') {
            <div class="fireflies" aria-hidden="true">
              <span class="ff" style="top:34%;left:28%;animation-delay:0s"></span>
              <span class="ff" style="top:48%;left:68%;animation-delay:.8s"></span>
              <span class="ff" style="top:58%;left:42%;animation-delay:1.5s"></span>
              <span class="ff" style="top:28%;left:56%;animation-delay:2.1s"></span>
            </div>
          }

          <!-- Glowing Target Ring on Selected Zone -->
          @if (selectedAnchor(); as selPos) {
            <div class="zone-target-ring" [style.left.%]="selPos.xPct" [style.top.%]="selPos.yPct" aria-hidden="true"></div>
          }

          <!-- Tap-to-Walk Ripple Marker -->
          @if (tapMarker(); as tm) {
            <div class="tap-ripple" [style.left.%]="tm.x" [style.top.%]="tm.y" aria-hidden="true"></div>
          }

          <!-- Sparkle Burst Particles on Reward -->
          @if (burstActive()) {
            <div class="sparkle-burst" [style.left.%]="compX()" [style.top.%]="compY()" aria-hidden="true">
              <span class="sp" style="--dx:-34px;--dy:-36px">✦</span>
              <span class="sp" style="--dx:34px;--dy:-36px">✦</span>
              <span class="sp" style="--dx:-42px;--dy:8px">✦</span>
              <span class="sp" style="--dx:42px;--dy:8px">✦</span>
              <span class="sp" style="--dx:0px;--dy:-48px">✧</span>
              <span class="sp" style="--dx:-22px;--dy:24px">✧</span>
              <span class="sp" style="--dx:22px;--dy:24px">✧</span>
            </div>
          }

          <!-- Discoverable Collectible Sparkle Orbs directly on the Island -->
          @for (item of discoverableOrbs(); track item.code) {
            @if (getAnchor(item.regionCode); as pos) {
              <button
                type="button"
                class="collect-orb"
                [style.left.%]="pos.xPct + 4"
                [style.top.%]="pos.yPct - 8"
                [attr.aria-label]="'เก็บ ' + item.nameTh"
                (click)="onOrbTap($event, item)">
                ✨
              </button>
            }
          }

          <!-- Compact Zone Pins -->
          @for (region of regions; track region.code) {
            @if (getAnchor(region.code); as pos) {
              <button
                type="button"
                class="zone-pin"
                [class.selected]="selectedCode === region.code"
                [class.bouncing]="bouncingCode() === region.code"
                [class.locked]="!region.isUnlocked"
                [style.left.%]="pos.xPct"
                [style.top.%]="pos.yPct"
                (click)="onPinClick($event, region.code)">
                <span class="pin-dot" [style.backgroundColor]="region.themeColor"></span>
                <span>{{ region.isUnlocked ? region.nameTh : '🔒 ' + region.nameTh }}</span>
              </button>
            }
          }

          <!-- Tap-to-Walk Companion "น้องมรกต" -->
          @if (companion) {
            <div
              class="companion-actor"
              [class.walking]="isWalking()"
              [class.jumping]="isJumping()"
              [style.left.%]="compX()"
              [style.top.%]="compY()"
              [style.transitionDuration.ms]="walkDurationMs()"
              (click)="onCompanionTap($event)"
              role="button"
              aria-label="แตะน้องมรกตเพื่อทักทาย">

              @if (speechText(); as msg) {
                <div class="comp-speech">{{ msg }}</div>
              }

              <div class="comp-shadow"></div>
              @if (companion.auraCode === 'firefly-dance') {
                <div class="comp-aura gold"></div>
              } @else {
                <div class="comp-aura"></div>
              }

              <div class="comp-sprite" [class.flip]="facingLeft()">
                <svg viewBox="0 0 80 80" class="comp-svg">
                  <polygon points="18,30 24,10 34,26" [attr.fill]="skinColor()" />
                  <polygon points="62,30 56,10 46,26" [attr.fill]="skinColor()" />
                  @if (companion.accessoryCode === 'leaf-crown') {
                    <path d="M26,22 Q40,12 54,22" fill="none" stroke="#34D399" stroke-width="3.5" stroke-linecap="round" />
                  }
                  <ellipse cx="40" cy="56" rx="18" ry="14" [attr.fill]="skinColor()" />
                  <circle cx="40" cy="36" r="18" [attr.fill]="skinColor()" />
                  <ellipse cx="40" cy="40" rx="12" ry="9" fill="#FFF9ED" />
                  @if (companion.accessoryCode === 'explorer-scarf') {
                    <path d="M24,49 Q40,58 56,49 L52,55 Q40,62 28,55 Z" fill="#F4C76A" />
                  }
                  <circle cx="33" cy="34" r="2.6" fill="#062825" />
                  <circle cx="47" cy="34" r="2.6" fill="#062825" />
                  <path d="M36,41 Q40,44 44,41" fill="none" stroke="#062825" stroke-width="1.8" stroke-linecap="round" />
                </svg>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Zoom Controls -->
      <div class="zoom-rack" (pointerdown)="$event.stopPropagation()">
        <button type="button" (click)="zoomIn()" aria-label="ซูมเข้า" class="zoom-btn">+</button>
        <button type="button" (click)="zoomOut()" aria-label="ซูมออก" class="zoom-btn">−</button>
        <button type="button" (click)="resetView()" aria-label="รีเซ็ตมุมกล้อง" class="zoom-btn zoom-reset">1:1</button>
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

          <!-- Interactive Zone Mini-Actions -->
          <div class="zone-actions">
            @for (item of zoneDiscoverables(region.code); track item.code) {
              <button type="button" (click)="onOrbTap($event, item)" class="mini-action-btn gold">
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
    .island-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;background:linear-gradient(180deg,#0C4A6E 0%,#0F766E 55%,#062825 100%);transition:background .6s}
    .island-stage.tod-sunset{background:linear-gradient(180deg,#2E1042 0%,#9A3412 55%,#062825 100%)}
    .island-stage.tod-night{background:linear-gradient(180deg,#040713 0%,#0B1D3A 60%,#062825 100%)}
    .sky-glow{position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 50% 22%,rgba(167,243,208,.22),transparent 58%)}
    .stars-layer,.clouds-layer{position:absolute;inset:0;pointer-events:none;overflow:hidden}
    .star{position:absolute;width:3px;height:3px;border-radius:999px;background:#FEF9C3;box-shadow:0 0 8px #FEF9C3}
    .cloud{position:absolute;width:110px;height:30px;border-radius:999px;background:rgba(248,250,252,.22)}.cloud.c1{top:12%;left:-120px}.cloud.c2{top:20%;left:65%;width:84px;height:24px}
    .camera-rig{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;transition:transform .12s ease-out}
    .island-board{position:relative;width:min(92vw,760px);aspect-ratio:4/3;display:flex;align-items:center;justify-content:center}
    .island-img{width:100%;height:100%;object-fit:contain;border-radius:28px;pointer-events:none}
    .island-fallback-art{width:82%;height:62%;border-radius:50%;background:radial-gradient(circle at 35% 35%,#6EE7B7,#10B981 62%,#047857);border:4px solid #7C4D2B;box-shadow:0 24px 0 #1E293B}
    .atmosphere-tint,.fireflies,.sky-glow,.stars-layer,.clouds-layer{position:absolute;inset:0;pointer-events:none}
    .atmosphere-tint{border-radius:28px}.tint-sunset{background:rgba(251,146,60,.14)}.tint-night{background:rgba(15,23,42,.36)}
    .ff{position:absolute;width:6px;height:6px;border-radius:999px;background:#F4C76A}
    .zone-pin,.collect-orb,.zone-target-ring,.tap-ripple,.sparkle-burst{position:absolute;transform:translate(-50%,-50%)}
    .zone-pin{z-index:15;touch-action:none;display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:rgba(11,17,32,.82);border:1px solid rgba(16,185,129,.45);color:#ECFDF5;font-size:10px;font-weight:700;white-space:nowrap;cursor:pointer}
    .zone-pin.selected{background:#10B981;color:#062825;border-color:#ECFDF5;font-weight:800}.zone-pin.locked{opacity:.75;border-color:#475569}.pin-dot{width:6px;height:6px;border-radius:999px;flex-shrink:0}
    .zone-target-ring,.tap-ripple{border-radius:50%;pointer-events:none}.zone-target-ring{width:54px;height:28px;border:2px solid #F4C76A;background:rgba(244,199,106,.18);z-index:12}.tap-ripple{width:34px;height:18px;border:2px solid #6EE7B7;z-index:13}
    .collect-orb{z-index:17;width:28px;height:28px;border-radius:999px;border:1.5px solid #FEF3C7;background:radial-gradient(circle,#F4C76A,#D97706);font-size:13px;display:flex;align-items:center;justify-content:center;cursor:pointer}
    .zone-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
    .mini-action-btn{flex:1;min-width:125px;padding:7px 10px;border-radius:10px;border:1px solid rgba(16,185,129,.45);background:rgba(16,185,129,.16);color:#6EE7B7;font-size:11px;font-weight:800;cursor:pointer}
    .mini-action-btn.gold{border-color:#FDE68A;background:linear-gradient(90deg,#F4C76A,#F59E0B);color:#062825}
    .sparkle-burst{width:1px;height:1px;pointer-events:none;z-index:22}.sp{position:absolute;font-size:14px;color:#F4C76A}
    .companion-actor{position:absolute;transform:translate(-50%,-85%);z-index:18;width:48px;height:48px;cursor:pointer;transition-property:left,top;transition-timing-function:cubic-bezier(.22,1,.36,1)}
    .comp-shadow{position:absolute;bottom:2px;left:50%;transform:translateX(-50%);width:28px;height:9px;border-radius:999px;background:rgba(2,6,23,.45)}
    .comp-aura{position:absolute;inset:2px;border-radius:999px;background:radial-gradient(circle,rgba(16,185,129,.28),transparent 70%);pointer-events:none}
    .comp-aura.gold{background:radial-gradient(circle,rgba(244,199,106,.35),transparent 70%)}
    .comp-sprite{width:100%;height:100%;position:relative}.comp-sprite.flip{transform:scaleX(-1)}.comp-svg{width:100%;height:100%}
    .comp-speech{position:absolute;bottom:52px;left:50%;transform:translateX(-50%);padding:5px 10px;border-radius:12px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:10.5px;font-weight:800;white-space:nowrap;pointer-events:none}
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
    @media(prefers-reduced-motion:no-preference){
      .island-board{animation:floatIsland 5.5s ease-in-out infinite}.cloud.c1{animation:driftCloud 42s linear infinite}.ff{animation:twinkle 3.2s ease-in-out infinite}
      .zone-pin.bouncing{animation:pinBounce .42s ease-out}.zone-target-ring{animation:ringPulse 1.8s ease-in-out infinite}.tap-ripple{animation:tapOut .65s ease-out forwards}.sp{animation:spFly .8s ease-out forwards}
      .companion-actor .comp-sprite{animation:idleBob 2.2s ease-in-out infinite}.companion-actor.walking .comp-sprite{animation:walkHop .36s ease-in-out infinite}.companion-actor.jumping .comp-sprite{animation:happyJump .5s ease-out}
      @keyframes floatIsland{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
      @keyframes driftCloud{from{transform:translateX(0)}to{transform:translateX(120vw)}}
      @keyframes twinkle{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.25)}}
      @keyframes pinBounce{0%{transform:translate(-50%,-50%) scale(1)}45%{transform:translate(-50%,-66%) scale(1.18)}100%{transform:translate(-50%,-50%) scale(1)}}
      @keyframes ringPulse{0%,100%{transform:translate(-50%,-50%) scale(1);opacity:.9}50%{transform:translate(-50%,-50%) scale(1.16);opacity:.45}}
      @keyframes tapOut{0%{transform:translate(-50%,-50%) scale(.5);opacity:1}100%{transform:translate(-50%,-50%) scale(1.7);opacity:0}}
      @keyframes spFly{to{transform:translate(var(--dx),var(--dy)) scale(1.25);opacity:0}}
      @keyframes idleBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
      @keyframes walkHop{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
      @keyframes happyJump{0%,100%{transform:translateY(0)}45%{transform:translateY(-16px)}}
    }
  `]
})
export class WorldIslandComponent implements OnChanges, OnDestroy {
  @ViewChild('stageEl', { static: false }) stageRef?: ElementRef<HTMLDivElement>;
  @ViewChild('boardEl', { static: false }) boardRef?: ElementRef<HTMLDivElement>;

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

  readonly imgFailed = signal(false);
  readonly showInfoCard = signal(false);
  readonly zoom = signal(1);
  readonly panX = signal(0);
  readonly panY = signal(0);
  readonly compX = signal(38);
  readonly compY = signal(54);
  readonly walkDurationMs = signal(700);
  readonly isWalking = signal(false);
  readonly isJumping = signal(false);
  readonly facingLeft = signal(false);
  readonly speechText = signal<string | null>(null);
  readonly isBursting = signal(false);
  readonly bouncingCode = signal<string | null>(null);
  readonly tapMarker = signal<{ x: number; y: number } | null>(null);
  readonly burstActive = signal(false);

  private dragging = false;
  private movedDist = 0;
  private startX = 0;
  private startY = 0;
  private basePanX = 0;
  private basePanY = 0;

  private walkTimer: ReturnType<typeof setTimeout> | null = null;
  private jumpTimer: ReturnType<typeof setTimeout> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private bounceTimer: ReturnType<typeof setTimeout> | null = null;
  private tapTimer: ReturnType<typeof setTimeout> | null = null;
  private burstTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly anchors: Record<string, ZoneAnchor> = {
    'emerald-village': { code: 'emerald-village', xPct: 28, yPct: 52 },
    'savings-forest': { code: 'savings-forest', xPct: 36, yPct: 36 },
    'crystal-lake': { code: 'crystal-lake', xPct: 51, yPct: 56 },
    'achievement-mountain': { code: 'achievement-mountain', xPct: 50, yPct: 26 },
    'dream-district': { code: 'dream-district', xPct: 68, yPct: 38 },
    'adventure-harbor': { code: 'adventure-harbor', xPct: 72, yPct: 60 },
    'collectors-garden': { code: 'collectors-garden', xPct: 34, yPct: 68 },
    'future-expansion': { code: 'future-expansion', xPct: 82, yPct: 22 }
  };

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedCode'] && !changes['selectedCode'].firstChange) {
      const pos = this.anchors[this.selectedCode];
      if (pos) {
        const reg = this.regions.find((r) => r.code === this.selectedCode);
        this.triggerPinBounce(this.selectedCode);
        this.walkTo(pos.xPct, pos.yPct + 4, reg ? `ถึง${reg.nameTh}แล้ว ✨` : undefined);
      }
    }
    if (changes['burstTrigger'] && !changes['burstTrigger'].firstChange && this.burstTrigger > 0) {
      this.burstActive.set(true);
      if (this.burstTimer) clearTimeout(this.burstTimer);
      this.burstTimer = setTimeout(() => this.burstActive.set(false), 900);
      this.triggerJump('เย้! ได้รับ Emerald XP แล้ว ✨');
    }
  }

  ngOnDestroy(): void {
    if (this.walkTimer) clearTimeout(this.walkTimer);
    if (this.jumpTimer) clearTimeout(this.jumpTimer);
    if (this.speechTimer) clearTimeout(this.speechTimer);
    if (this.bounceTimer) clearTimeout(this.bounceTimer);
    if (this.tapTimer) clearTimeout(this.tapTimer);
    if (this.burstTimer) clearTimeout(this.burstTimer);
  }

  selectedAnchor(): ZoneAnchor | undefined {
    return this.anchors[this.selectedCode];
  }

  private triggerPinBounce(code: string): void {
    this.bouncingCode.set(code);
    if (this.bounceTimer) clearTimeout(this.bounceTimer);
    this.bounceTimer = setTimeout(() => this.bouncingCode.set(null), 450);
  }

  getAnchor(code: string): ZoneAnchor | undefined {
    return this.anchors[code];
  }

  discoverableOrbs(): WorldCollectible[] {
    return this.collectibles.filter((c) => c.canDiscover);
  }

  zoneDiscoverables(regionCode: string): WorldCollectible[] {
    return this.collectibles.filter((c) => c.regionCode === regionCode && c.canDiscover);
  }

  onOrbTap(ev: Event, item: WorldCollectible): void {
    ev.stopPropagation();
    const pos = this.anchors[item.regionCode];
    if (pos) {
      this.walkTo(pos.xPct, pos.yPct + 4, `พบ ${item.nameTh} แล้ว! ✨`);
    }
    this.discoverCollectible.emit(item.code);
  }

  skinColor(): string {
    switch (this.companion?.skinCode) {
      case 'golden-meadow': return '#F4C76A';
      case 'aurora-spirit': return '#2DD4BF';
      default: return '#10B981';
    }
  }

  walkTo(xPct: number, yPct: number, arrivalMsg?: string): void {
    const clampedX = Math.max(18, Math.min(82, xPct));
    const clampedY = Math.max(22, Math.min(76, yPct));
    const dx = clampedX - this.compX();
    const dy = clampedY - this.compY();
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      if (arrivalMsg) this.triggerJump(arrivalMsg);
      return;
    }

    this.facingLeft.set(dx < 0);
    const dur = Math.round(Math.max(350, Math.min(1400, dist * 22)));
    this.walkDurationMs.set(dur);
    this.isWalking.set(true);
    this.compX.set(clampedX);
    this.compY.set(clampedY);
    this.sfx.playStep();

    if (this.walkTimer) clearTimeout(this.walkTimer);
    this.walkTimer = setTimeout(() => {
      this.isWalking.set(false);
      if (arrivalMsg) this.triggerJump(arrivalMsg);
    }, dur);
  }

  onPinClick(ev: Event, code: string): void {
    ev.stopPropagation();
    if (this.movedDist > 8) return;
    const pos = this.anchors[code];
    const reg = this.regions.find((r) => r.code === code);
    this.triggerPinBounce(code);
    if (pos) this.walkTo(pos.xPct, pos.yPct + 4, reg ? `ถึง${reg.nameTh}แล้ว ✨` : undefined);
    this.sfx.playCardOpen();
    this.selectRegion.emit(code);
    this.showInfoCard.set(true);
  }

  closeInfoCard(): void {
    this.sfx.playTap();
    this.showInfoCard.set(false);
  }

  onCompanionTap(ev: Event): void {
    ev.stopPropagation();
    this.sfx.playTap();
    const lines = ['สวัสดี! เกาะมรกตสดใสมาก 🌿', 'แตะพื้นเพื่อให้ฉันเดินสำรวจได้นะ!', 'การออมสร้างโลกของเรา ✨'];
    this.triggerJump(lines[Math.floor(Math.random() * lines.length)]);
  }

  private triggerJump(msg: string): void {
    this.isJumping.set(true);
    if (this.jumpTimer) clearTimeout(this.jumpTimer);
    this.jumpTimer = setTimeout(() => this.isJumping.set(false), 550);

    this.speechText.set(msg);
    if (this.speechTimer) clearTimeout(this.speechTimer);
    this.speechTimer = setTimeout(() => this.speechText.set(null), 3000);
  }

  zoomIn(): void {
    this.sfx.playTap();
    this.zoom.update((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))));
  }

  zoomOut(): void {
    this.sfx.playTap();
    this.zoom.update((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))));
  }

  resetView(): void {
    this.sfx.playTap();
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
  }

  onWheel(ev: WheelEvent): void {
    ev.preventDefault();
    if (ev.deltaY < 0) this.zoomIn();
    else this.zoomOut();
  }

  onPointerDown(ev: PointerEvent): void {
    this.dragging = true;
    this.movedDist = 0;
    this.startX = ev.clientX;
    this.startY = ev.clientY;
    this.basePanX = this.panX();
    this.basePanY = this.panY();
    try {
      this.stageRef?.nativeElement?.setPointerCapture(ev.pointerId);
    } catch {}
  }

  onPointerMove(ev: PointerEvent): void {
    if (!this.dragging) return;
    const dx = ev.clientX - this.startX;
    const dy = ev.clientY - this.startY;
    this.movedDist = Math.hypot(dx, dy);
    this.panX.set(Math.max(-220, Math.min(220, this.basePanX + dx)));
    this.panY.set(Math.max(-150, Math.min(150, this.basePanY + dy)));
  }

  onPointerCancel(ev: PointerEvent): void {
    this.dragging = false;
    try {
      this.stageRef?.nativeElement?.releasePointerCapture(ev.pointerId);
    } catch {}
  }

  onPointerUp(ev: PointerEvent): void {
    this.dragging = false;
    try {
      this.stageRef?.nativeElement?.releasePointerCapture(ev.pointerId);
    } catch {}
    if (this.movedDist > 8) return;

    // Tap-to-walk on the island board!
    const board = this.boardRef?.nativeElement;
    if (!board) return;
    const rect = board.getBoundingClientRect();
    const xPct = ((ev.clientX - rect.left) / rect.width) * 100;
    const yPct = ((ev.clientY - rect.top) / rect.height) * 100;
    if (xPct >= 8 && xPct <= 92 && yPct >= 14 && yPct <= 86) {
      const dist = Math.hypot(xPct - this.compX(), yPct - this.compY());
      const dur = Math.round(Math.max(380, Math.min(1400, dist * 22)));
      this.tapMarker.set({ x: xPct, y: yPct });
      if (this.tapTimer) clearTimeout(this.tapTimer);
      this.tapTimer = setTimeout(() => this.tapMarker.set(null), dur + 150);
      this.speechText.set('กำลังเดินไปสำรวจ... 🐾');
      if (this.speechTimer) clearTimeout(this.speechTimer);
      this.speechTimer = setTimeout(() => this.speechText.set(null), dur + 1200);
      this.walkTo(xPct, yPct, 'ถึงจุดหมายแล้ว! ✨');
    }
  }
}
