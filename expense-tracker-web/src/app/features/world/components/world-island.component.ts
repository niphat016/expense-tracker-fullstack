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
import { WorldCompanion, WorldRegion } from '../models/world.models';

interface ZoneCoord {
  code: string;
  wx: number;
  wy: number;
}

interface FloatingPin {
  code: string;
  nameTh: string;
  isUnlocked: boolean;
  themeColor: string;
  sx: number;
  sy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  life?: number;
}

@Component({
  selector: 'app-world-island',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      #stageEl
      class="island-stage"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel($event)"
      (wheel)="onWheel($event)">

      @if (renderError(); as errMsg) {
        <div class="island-fallback">
          <div style="font-size:34px;">🏝️</div>
          <p class="fallback-title">ไม่สามารถแสดงผลฉากเกาะได้ชั่วคราว</p>
          <p class="fallback-sub">{{ errMsg }}</p>
          <button type="button" (click)="retryRender()" class="fallback-btn">โหลดฉากใหม่</button>
        </div>
      } @else {
        <canvas
          #worldCanvas
          class="island-canvas"
          role="img"
          aria-label="ฉากเกาะลอยฟ้า Spendly World 3D Isometric"></canvas>

        <!-- Compact Non-Blocking Floating Zone Pins -->
        <div class="pins-layer">
          @for (pin of pins(); track pin.code) {
            <button
              type="button"
              class="iso-pin"
              [class.selected]="selectedCode === pin.code"
              [class.locked]="!pin.isUnlocked"
              [style.left.px]="pin.sx"
              [style.top.px]="pin.sy"
              (click)="onPinClick($event, pin.code)">
              <span class="pin-dot" [style.backgroundColor]="pin.themeColor"></span>
              <span class="pin-text">{{ pin.isUnlocked ? pin.nameTh : '🔒 ' + pin.nameTh }}</span>
            </button>
          }

          @if (speechBubble(); as sb) {
            <div class="comp-speech" [style.left.px]="sb.sx" [style.top.px]="sb.sy">
              {{ sb.text }}
            </div>
          }
        </div>
      }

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
            <button type="button" (click)="showInfoCard.set(false)" aria-label="ปิดรายละเอียดโซน" class="zone-close-btn">✕</button>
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
        </div>
      }
    </div>
  `,
  styles: [`
    :host{display:block;width:100%;height:100%}
    .island-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:none;background:#062825}
    .island-canvas{display:block;width:100%;height:100%;cursor:grab;touch-action:none}.island-canvas:active{cursor:grabbing}
    .pins-layer{position:absolute;inset:0;pointer-events:none;z-index:15;overflow:hidden}
    .iso-pin{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;touch-action:none;display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;background:rgba(11,17,32,.76);border:1px solid rgba(16,185,129,.42);color:#ECFDF5;font-size:9.5px;font-weight:700;white-space:nowrap;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.35)}
    .iso-pin.selected{background:#10B981;color:#062825;border-color:#ECFDF5;font-weight:800;box-shadow:0 0 14px rgba(16,185,129,.55)}
    .iso-pin.locked{opacity:.72;border-color:#475569}
    .pin-dot{width:5px;height:5px;border-radius:999px;flex-shrink:0}
    .comp-speech{position:absolute;transform:translate(-50%,-100%);padding:6px 11px;border-radius:14px;background:#FFF9ED;border:1.5px solid #10B981;color:#062825;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 8px 20px rgba(0,0,0,.35)}
    .island-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:linear-gradient(180deg,#0D4A42,#062825)}
    .fallback-title{margin:0;font-size:14px;font-weight:800;color:#ECFDF5}.fallback-sub{margin:0;font-size:12px;color:#A7F3D0;max-width:280px}
    .fallback-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .zoom-rack{position:absolute;right:10px;top:50%;transform:translateY(-50%);z-index:20;display:flex;flex-direction:column;gap:6px}
    .zoom-btn{width:34px;height:34px;border-radius:12px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.35);color:#ECFDF5;font-size:16px;font-weight:800;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35)}
    .zoom-reset{font-size:10px;color:#6EE7B7}
    .zone-popup-card{position:absolute;left:12px;right:12px;bottom:84px;max-width:420px;margin:0 auto;z-index:25;border-radius:20px;background:rgba(11,17,32,.93);border:1px solid rgba(16,185,129,.45);padding:13px 15px;box-shadow:0 16px 36px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:8px}
    .zone-popup-card.embedded{bottom:calc(154px + env(safe-area-inset-bottom,0px))}
    .zone-popup-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
    .zone-title-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .zone-dot{width:9px;height:9px;border-radius:999px;flex-shrink:0}.zone-title{margin:0;font-size:14px;font-weight:800;color:#fff}
    .zone-badge{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:#1E293B;color:#94A3B8;border:1px solid #334155}
    .zone-badge.unlocked{background:rgba(16,185,129,.18);color:#6EE7B7;border-color:rgba(16,185,129,.4)}
    .zone-desc{margin:4px 0 0;font-size:11.5px;color:#CBD5E1;line-height:1.4}
    .zone-lock-hint{font-size:11px;color:#FDE68A;background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.35);border-radius:10px;padding:6px 10px}
    .zone-close-btn{width:28px;height:28px;border-radius:999px;background:#0F172A;border:1px solid #334155;color:#CBD5E1;font-size:12px;cursor:pointer;flex-shrink:0}
    .landmark-box{background:rgba(15,23,42,.88);border:1px solid #1E293B;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:4px}
    .landmark-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px}
    .landmark-name{font-weight:700;color:#6EE7B7}.landmark-stage{font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,.15);color:#6EE7B7}
    .landmark-sub{font-size:10.5px;color:#94A3B8}
    .lm-track{height:6px;border-radius:999px;background:#1E293B;overflow:hidden}.lm-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#10B981,#F4C76A)}
  `]
})
export class WorldIslandComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('worldCanvas', { static: false }) canvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('stageEl', { static: false }) stageRef?: ElementRef<HTMLDivElement>;

  private readonly ngZone = inject(NgZone);

  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Input() companion: WorldCompanion | null = null;
  @Input() timeOfDay: 'day' | 'sunset' | 'night' = 'day';
  @Input() embedded = false;
  @Input() burstTrigger = 0;
  @Output() selectRegion = new EventEmitter<string>();

  readonly showInfoCard = signal(false);
  readonly renderError = signal<string | null>(null);
  readonly pins = signal<FloatingPin[]>([]);
  readonly speechBubble = signal<{ text: string; sx: number; sy: number } | null>(null);

  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObs: ResizeObserver | null = null;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private destroyed = false;
  private width = 900;
  private height = 620;
  private dpr = 1;
  private reducedMotion = false;

  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedSunGrad: CanvasGradient | null = null;
  private cachedCliffGrad: CanvasGradient | null = null;
  private cachedGrassGrad: CanvasGradient | null = null;
  private cachedWaterGrad: CanvasGradient | null = null;
  private cachedWfGrad: CanvasGradient | null = null;
  private gradCacheKey = '';

  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private dragging = false;
  private movedDist = 0;
  private startX = 0;
  private startY = 0;
  private basePanX = 0;
  private basePanY = 0;
  private pinsDirty = true;

  private compX = -125;
  private compY = 25;
  private compTargetIdx = 0;
  private compJump = 0;
  private speechText: string | null = null;
  private speechUntil = 0;

  private readonly waypoints = [
    { x: -135, y: 20 },
    { x: -45, y: 52 },
    { x: 85, y: 32 },
    { x: 35, y: -32 },
    { x: -80, y: -22 }
  ];

  // Organic 2.5D coordinates (pre-sorted back-to-front by wy)
  private readonly sortedZones: ZoneCoord[] = [
    { code: 'future-expansion', wx: 255, wy: -175 },
    { code: 'achievement-mountain', wx: 15, wy: -120 },
    { code: 'savings-forest', wx: -115, wy: -75 },
    { code: 'dream-district', wx: 145, wy: -55 },
    { code: 'emerald-village', wx: -195, wy: 5 },
    { code: 'crystal-lake', wx: 5, wy: 45 },
    { code: 'adventure-harbor', wx: 170, wy: 60 },
    { code: 'collectors-garden', wx: -125, wy: 88 }
  ];

  private readonly clouds = [
    { x: -320, y: -205, s: 1.0, speed: 0.14 },
    { x: 160, y: -230, s: 0.85, speed: 0.1 },
    { x: -80, y: -170, s: 0.7, speed: 0.18 }
  ];

  private readonly trees = [
    { x: -245, y: -15, s: 1.0 },
    { x: -175, y: -62, s: 0.9 },
    { x: 215, y: -8, s: 1.05 },
    { x: -65, y: 105, s: 0.85 },
    { x: 95, y: 92, s: 0.9 }
  ];

  private readonly flowers = [
    { x: -160, y: 35, c: '#F472B6' },
    { x: -152, y: 40, c: '#FDE047' },
    { x: -82, y: 78, c: '#F472B6' },
    { x: 75, y: 75, c: '#FFF9ED' },
    { x: 83, y: 70, c: '#FDE047' },
    { x: 120, y: -20, c: '#F472B6' }
  ];

  private readonly fireflies: Particle[] = [];
  private readonly burstParticles: Particle[] = [];
  private readonly stars: { x: number; y: number; r: number; phase: number }[] = [];

  private readonly onVisibilityChange = () => {
    if (document.hidden) this.stopLoop();
    else if (!this.destroyed && !this.renderError()) this.startLoop();
  };

  ngOnInit(): void {
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < 18; i++) {
      this.fireflies.push({
        x: (Math.random() - 0.5) * 560,
        y: (Math.random() - 0.5) * 280,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.18,
        size: 1.6 + Math.random() * 2,
        alpha: 0.4 + Math.random() * 0.6,
        color: i % 2 === 0 ? '#F4C76A' : '#6EE7B7'
      });
    }
    for (let i = 0; i < 32; i++) {
      this.stars.push({ x: Math.random(), y: Math.random() * 0.65, r: 0.8 + Math.random() * 1.4, phase: Math.random() * Math.PI * 2 });
    }

    this.ngZone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      setTimeout(() => this.initCanvas(), 0);
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['timeOfDay']) {
      this.gradCacheKey = '';
      if (this.reducedMotion) this.renderSingleFrame();
    }
    if (changes['regions']) {
      this.pinsDirty = true;
      this.syncPins();
    }
    if (changes['burstTrigger'] && !changes['burstTrigger'].firstChange && this.burstTrigger > 0) {
      this.spawnSparkleBurst();
      if (this.reducedMotion) this.renderSingleFrame();
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopLoop();
    if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
    this.resizeObs?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  retryRender(): void {
    this.renderError.set(null);
    this.ngZone.runOutsideAngular(() => setTimeout(() => this.initCanvas(), 0));
  }

  private getCamera() {
    const baseScale = Math.min(this.width / 720, this.height / 520);
    const scale = Math.max(0.6, Math.min(1.5, baseScale)) * this.zoom;
    const cx = this.width * 0.5 + this.panX;
    const cy = this.height * 0.52 + this.panY;
    return { scale, cx, cy };
  }

  private syncPins(): void {
    if (!this.regions || this.regions.length === 0) return;
    const { scale, cx, cy } = this.getCamera();
    const next: FloatingPin[] = [];
    for (let i = 0; i < this.sortedZones.length; i++) {
      const z = this.sortedZones[i];
      const region = this.regions.find((r) => r.code === z.code);
      if (!region) continue;
      next.push({
        code: region.code,
        nameTh: region.nameTh,
        isUnlocked: region.isUnlocked,
        themeColor: region.themeColor,
        sx: Math.round(cx + z.wx * scale),
        sy: Math.round(cy + (z.wy + 26) * scale)
      });
    }
    this.ngZone.run(() => this.pins.set(next));
    this.pinsDirty = false;
  }

  private initCanvas(): void {
    if (this.destroyed) return;
    try {
      const canvas = this.canvasRef?.nativeElement;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        this.ngZone.run(() => this.renderError.set('เบราว์เซอร์ไม่รองรับ Canvas 2D'));
        return;
      }
      this.ctx = ctx;
      this.updateCanvasSize();
      this.syncPins();

      if (typeof ResizeObserver !== 'undefined' && !this.resizeObs) {
        this.resizeObs = new ResizeObserver(() => {
          if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
          this.resizeRafId = requestAnimationFrame(() => {
            this.updateCanvasSize();
            this.syncPins();
          });
        });
        this.resizeObs.observe(canvas.parentElement ?? canvas);
      }

      if (this.reducedMotion) this.renderSingleFrame();
      else this.startLoop();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเริ่มต้นฉาก';
      this.ngZone.run(() => this.renderError.set(msg));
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
        this.step(t);
        this.render(t);
        this.rafId = requestAnimationFrame(loop);
      } catch (err: unknown) {
        this.stopLoop();
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างวาดฉาก';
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

  private renderSingleFrame(): void {
    if (!this.ctx) return;
    try {
      this.render(performance.now());
    } catch {}
  }

  private updateCanvasSize(): void {
    const canvas = this.canvasRef?.nativeElement;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const rect = parent.getBoundingClientRect();
    const nextW = Math.min(1920, Math.max(300, Math.round(rect.width)));
    const nextH = Math.min(1200, Math.max(360, Math.round(rect.height)));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const targetPw = Math.round(nextW * nextDpr);
    const targetPh = Math.round(nextH * nextDpr);
    if (canvas.width === targetPw && canvas.height === targetPh) return;

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;
    canvas.width = targetPw;
    canvas.height = targetPh;
    this.gradCacheKey = '';
  }

  private ensureGradients(ctx: CanvasRenderingContext2D): void {
    const key = `${this.width}x${this.height}:${this.timeOfDay}`;
    if (this.gradCacheKey === key && this.cachedSkyGrad) return;

    const sky = ctx.createLinearGradient(0, 0, 0, this.height);
    if (this.timeOfDay === 'sunset') {
      sky.addColorStop(0, '#2E1042');
      sky.addColorStop(0.55, '#9A3412');
      sky.addColorStop(1, '#062825');
    } else if (this.timeOfDay === 'night') {
      sky.addColorStop(0, '#040713');
      sky.addColorStop(0.6, '#0B1D3A');
      sky.addColorStop(1, '#062825');
    } else {
      sky.addColorStop(0, '#0C4A6E');
      sky.addColorStop(0.55, '#0F766E');
      sky.addColorStop(1, '#062825');
    }
    this.cachedSkyGrad = sky;

    const sun = ctx.createRadialGradient(this.width * 0.5, this.height * 0.22, 10, this.width * 0.5, this.height * 0.22, this.width * 0.45);
    sun.addColorStop(0, this.timeOfDay === 'sunset' ? 'rgba(251, 191, 36, 0.34)' : 'rgba(167, 243, 208, 0.26)');
    sun.addColorStop(1, 'rgba(6, 40, 37, 0)');
    this.cachedSunGrad = sun;

    const cliff = ctx.createLinearGradient(0, 20, 0, 215);
    cliff.addColorStop(0, '#475569');
    cliff.addColorStop(0.5, '#1E293B');
    cliff.addColorStop(1, '#090D16');
    this.cachedCliffGrad = cliff;

    const grass = ctx.createRadialGradient(-60, -40, 30, 0, 0, 310);
    if (this.timeOfDay === 'night') {
      grass.addColorStop(0, '#115E59');
      grass.addColorStop(0.65, '#0D4A42');
      grass.addColorStop(1, '#062825');
    } else if (this.timeOfDay === 'sunset') {
      grass.addColorStop(0, '#34D399');
      grass.addColorStop(0.7, '#059669');
      grass.addColorStop(1, '#064E3B');
    } else {
      grass.addColorStop(0, '#6EE7B7');
      grass.addColorStop(0.55, '#10B981');
      grass.addColorStop(1, '#047857');
    }
    this.cachedGrassGrad = grass;

    const water = ctx.createLinearGradient(-45, 25, 55, 80);
    water.addColorStop(0, '#7DD3FC');
    water.addColorStop(1, '#0284C7');
    this.cachedWaterGrad = water;

    const wf = ctx.createLinearGradient(0, 75, 0, 205);
    wf.addColorStop(0, 'rgba(125, 211, 252, 0.95)');
    wf.addColorStop(0.7, 'rgba(56, 189, 248, 0.82)');
    wf.addColorStop(1, 'rgba(224, 242, 254, 0.15)');
    this.cachedWfGrad = wf;

    this.gradCacheKey = key;
  }

  private spawnSparkleBurst(): void {
    if (this.burstParticles.length > 40) this.burstParticles.length = 0;
    for (let i = 0; i < 22; i++) {
      const ang = (Math.PI * 2 * i) / 22;
      const spd = 1.4 + Math.random() * 2.2;
      this.burstParticles.push({
        x: this.compX,
        y: this.compY - 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        size: 2.5 + Math.random() * 2,
        alpha: 1,
        life: 50,
        color: i % 2 === 0 ? '#F4C76A' : '#34D399'
      });
    }
  }

  private step(t: number): void {
    if (this.pinsDirty) this.syncPins();

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed;
      if (c.x > 460) c.x = -460;
    }

    const target = this.waypoints[this.compTargetIdx];
    const dx = target.x - this.compX;
    const dy = target.y - this.compY;
    const dist = Math.hypot(dx, dy);
    if (dist < 2.5) {
      if (Math.floor(t / 2800) % this.waypoints.length === this.compTargetIdx) {
        this.compTargetIdx = (this.compTargetIdx + 1) % this.waypoints.length;
      }
    } else {
      this.compX += (dx / dist) * 0.45;
      this.compY += (dy / dist) * 0.45;
    }
    if (this.compJump > 0.01) this.compJump *= 0.88;
    else this.compJump = 0;

    if (this.speechBubble() && Date.now() > this.speechUntil) {
      this.ngZone.run(() => this.speechBubble.set(null));
    } else if (this.speechBubble()) {
      const { scale, cx, cy } = this.getCamera();
      this.ngZone.run(() =>
        this.speechBubble.set({
          text: this.speechText ?? '',
          sx: Math.round(cx + this.compX * scale),
          sy: Math.round(cy + (this.compY - 32 - this.compJump * 16) * scale)
        })
      );
    }

    if (this.timeOfDay !== 'day') {
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        f.x += f.vx;
        f.y += f.vy;
        if (f.x > 310 || f.x < -310) f.vx *= -1;
        if (f.y > 165 || f.y < -165) f.vy *= -1;
      }
    }

    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.life = (p.life ?? 0) - 1;
      p.alpha = Math.max(0, (p.life ?? 0) / 50);
      if ((p.life ?? 0) <= 0) this.burstParticles.splice(i, 1);
    }
  }

  private render(t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.ensureGradients(ctx);
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    ctx.fillStyle = this.cachedSkyGrad!;
    ctx.fillRect(0, 0, this.width, this.height);

    if (this.timeOfDay === 'night') {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const twinkle = 0.4 + 0.6 * Math.sin(t * 0.002 + s.phase);
        ctx.fillStyle = `rgba(254, 249, 195, ${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.cachedSunGrad) {
      ctx.fillStyle = this.cachedSunGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    const { scale, cx, cy } = this.getCamera();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    for (let i = 0; i < this.clouds.length; i++) {
      this.drawCloud(ctx, this.clouds[i].x, this.clouds[i].y, this.clouds[i].s);
    }

    this.drawOrganicIsland(ctx);
    this.drawSatelliteIsland(ctx, t);
    this.drawWaterAndBridge(ctx, t);
    this.drawCozyTreesAndFlowers(ctx);

    for (let i = 0; i < this.sortedZones.length; i++) {
      const z = this.sortedZones[i];
      const region = this.regions.find((r) => r.code === z.code);
      if (region) this.drawLandmark(ctx, region, z.wx, z.wy, t);
    }

    if (this.companion) {
      const bob = this.reducedMotion ? 0 : Math.sin(t * 0.005) * 2.4;
      this.drawCompanion(ctx, this.compX, this.compY + bob - this.compJump * 18);
    }

    if (this.timeOfDay !== 'day') {
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        ctx.fillStyle = f.color;
        ctx.globalAlpha = f.alpha * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.003 + f.x)));
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(248, 250, 252, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(24, -8, 28, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(-22, -5, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawOrganicIsland(ctx: CanvasRenderingContext2D): void {
    // Deep drop shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 232, 240, 45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted rocky cliff underside
    ctx.fillStyle = this.cachedCliffGrad!;
    ctx.beginPath();
    ctx.moveTo(-290, 10);
    ctx.bezierCurveTo(-270, 120, -140, 205, 0, 215);
    ctx.bezierCurveTo(150, 205, 270, 120, 290, 10);
    ctx.closePath();
    ctx.fill();

    // Rock facets & warm highlights
    ctx.fillStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.beginPath();
    ctx.moveTo(-215, 42);
    ctx.lineTo(-95, 172);
    ctx.lineTo(-22, 195);
    ctx.lineTo(-105, 45);
    ctx.closePath();
    ctx.fill();

    // Soil rim + hanging moss tufts
    ctx.fillStyle = '#7C4D2B';
    ctx.beginPath();
    ctx.ellipse(0, 14, 294, 148, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grass plateau
    ctx.fillStyle = this.cachedGrassGrad!;
    ctx.beginPath();
    ctx.ellipse(0, 0, 292, 144, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Elevated meadow hill
    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(20, 184, 166, 0.14)' : 'rgba(167, 243, 208, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -45, 165, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm cobblestone stepping path
    const pathPts = [
      [-185, 18], [-150, 32], [-115, 45], [-75, 52], [-35, 52],
      [48, 45], [88, 35], [122, 12], [145, -20]
    ];
    ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
    for (let i = 0; i < pathPts.length; i++) {
      ctx.beginPath();
      ctx.ellipse(pathPts[i][0], pathPts[i][1], 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSatelliteIsland(ctx: CanvasRenderingContext2D, t: number): void {
    const bob = this.reducedMotion ? 0 : Math.sin(t * 0.0025) * 4;
    ctx.save();
    ctx.translate(255, -162 + bob);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(-54, 6);
    ctx.quadraticCurveTo(0, 56, 54, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.ellipse(0, 4, 56, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 199, 106, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawWaterAndBridge(ctx: CanvasRenderingContext2D, t: number): void {
    // Crystal Lake
    ctx.fillStyle = this.cachedWaterGrad!;
    ctx.beginPath();
    ctx.ellipse(5, 48, 72, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Smooth concentric ripple
    const rip = this.reducedMotion ? 0 : (Math.sin(t * 0.003) + 1) * 4;
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(5, 48, 36 + rip, 15 + rip * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Smooth flowing waterfall (no dashed lines!)
    ctx.fillStyle = this.cachedWfGrad!;
    ctx.beginPath();
    ctx.moveTo(-11, 78);
    ctx.lineTo(15, 78);
    ctx.quadraticCurveTo(18, 150, 12, 206);
    ctx.lineTo(-8, 206);
    ctx.quadraticCurveTo(-14, 150, -11, 78);
    ctx.closePath();
    ctx.fill();

    // Soft animated foam ribbons
    const wave = this.reducedMotion ? 0 : Math.sin(t * 0.006) * 2.5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(2 + wave * 0.4, 206, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arched Wooden Bridge
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.roundRect(-24, 102, 52, 16, 5);
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  private drawCozyTreesAndFlowers(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.trees.length; i++) {
      const tr = this.trees[i];
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.s, tr.s);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-3, 0, 6, 12);
      ctx.fillStyle = '#047857';
      ctx.beginPath();
      ctx.arc(0, -10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(-5, -14, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6EE7B7';
      ctx.beginPath();
      ctx.arc(-7, -17, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < this.flowers.length; i++) {
      const fl = this.flowers[i];
      ctx.fillStyle = fl.c;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawLandmark(ctx: CanvasRenderingContext2D, region: WorldRegion, x: number, y: number, t: number): void {
    const selected = this.selectedCode === region.code;
    const stage = region.landmarks?.[0]?.stage ?? 1;

    ctx.save();
    ctx.translate(x, y);

    if (selected) {
      ctx.fillStyle = 'rgba(244, 199, 106, 0.24)';
      ctx.strokeStyle = '#F4C76A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 12, 36, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 26, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (region.code) {
      case 'emerald-village': {
        // Cozy Shingled Cottage + Chimney + Lit Window
        ctx.fillStyle = '#92400E';
        ctx.fillRect(10, -34, 7, 14);
        ctx.fillStyle = '#FEF3C7';
        ctx.fillRect(-20, -14, 40, 24);
        ctx.fillStyle = '#047857';
        ctx.beginPath();
        ctx.moveTo(-25, -13);
        ctx.lineTo(0, -35);
        ctx.lineTo(25, -13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.roundRect(-6, -2, 11, 12, [5, 5, 0, 0]);
        ctx.fill();
        ctx.fillStyle = this.timeOfDay === 'day' ? '#38BDF8' : '#FBBF24';
        ctx.fillRect(8, -8, 8, 7);
        break;
      }
      case 'savings-forest': {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(-6, -10, 12, 22);
        ctx.fillStyle = '#065F46';
        ctx.beginPath();
        ctx.arc(0, -22, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(-8, -24, 13, 0, Math.PI * 2);
        ctx.fill();
        if (stage >= 2) {
          ctx.fillStyle = '#F4C76A';
          ctx.beginPath();
          ctx.arc(8, -18, 3.5, 0, Math.PI * 2);
          ctx.arc(-4, -14, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'crystal-lake': {
        const floatC = this.reducedMotion ? 0 : Math.sin(t * 0.004) * 3;
        ctx.fillStyle = '#67E8F9';
        ctx.beginPath();
        ctx.moveTo(0, -30 + floatC);
        ctx.lineTo(12, -10 + floatC);
        ctx.lineTo(0, 6 + floatC);
        ctx.lineTo(-12, -10 + floatC);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ECFEFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'achievement-mountain': {
        // Rounded Layered Mountain Ridges + Snow Cap + Lighthouse Beacon
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(-34, 12);
        ctx.quadraticCurveTo(-15, -28, 0, -36);
        ctx.quadraticCurveTo(18, -26, 34, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(-11, -18);
        ctx.quadraticCurveTo(0, -38, 11, -18);
        ctx.quadraticCurveTo(0, -14, -11, -18);
        ctx.fill();
        ctx.fillStyle = region.isUnlocked ? '#F4C76A' : '#64748B';
        ctx.beginPath();
        ctx.arc(0, -40, 5.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'dream-district': {
        ctx.fillStyle = '#FFF9ED';
        ctx.fillRect(-12, -22, 24, 32);
        ctx.fillStyle = '#6366F1';
        ctx.beginPath();
        ctx.moveTo(-15, -22);
        ctx.lineTo(0, -36);
        ctx.lineTo(15, -22);
        ctx.closePath();
        ctx.fill();
        ctx.save();
        ctx.translate(0, -14);
        ctx.rotate(this.reducedMotion ? 0.3 : t * 0.0012);
        ctx.strokeStyle = '#F4C76A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-20, 0); ctx.lineTo(20, 0);
        ctx.moveTo(0, -20); ctx.lineTo(0, 20);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'adventure-harbor': {
        ctx.fillStyle = '#92400E';
        ctx.fillRect(-22, 4, 44, 8);
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(-10, -2); ctx.lineTo(14, -2); ctx.lineTo(9, 6); ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2DD4BF';
        ctx.beginPath();
        ctx.moveTo(1, -2); ctx.lineTo(1, -24); ctx.lineTo(14, -8);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'collectors-garden': {
        ctx.fillStyle = 'rgba(167, 243, 208, 0.42)';
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 8, 22, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F472B6';
        ctx.beginPath();
        ctx.arc(-6, 3, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F4C76A';
        ctx.beginPath();
        ctx.arc(6, 4, 4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle = '#F4C76A';
        ctx.fillRect(-14, -18, 28, 26);
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.moveTo(-17, -18); ctx.lineTo(0, -34); ctx.lineTo(17, -18);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  private drawCompanion(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const skin =
      this.companion?.skinCode === 'golden-meadow'
        ? '#F4C76A'
        : this.companion?.skinCode === 'aurora-spirit'
          ? '#2DD4BF'
          : '#10B981';

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-11, -12); ctx.lineTo(-7, -26); ctx.lineTo(-1, -16);
    ctx.moveTo(11, -12); ctx.lineTo(7, -26); ctx.lineTo(1, -16);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, 2, 11, 9, 0, 0, Math.PI * 2);
    ctx.arc(0, -9, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF9ED';
    ctx.beginPath();
    ctx.ellipse(0, -6, 7.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.companion?.accessoryCode === 'explorer-scarf') {
      ctx.fillStyle = '#F4C76A';
      ctx.fillRect(-9, -1, 18, 4);
    }

    ctx.fillStyle = '#062825';
    ctx.beginPath();
    ctx.arc(-4, -9.5, 1.7, 0, Math.PI * 2);
    ctx.arc(4, -9.5, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  onPinClick(ev: Event, code: string): void {
    ev.stopPropagation();
    if (this.movedDist > 8) return;
    this.selectRegion.emit(code);
    this.showInfoCard.set(true);
  }

  zoomIn(): void {
    this.zoom = Math.min(1.65, Number((this.zoom + 0.15).toFixed(2)));
    this.syncPins();
    if (this.reducedMotion) this.renderSingleFrame();
  }

  zoomOut(): void {
    this.zoom = Math.max(0.75, Number((this.zoom - 0.15).toFixed(2)));
    this.syncPins();
    if (this.reducedMotion) this.renderSingleFrame();
  }

  resetView(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.syncPins();
    if (this.reducedMotion) this.renderSingleFrame();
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
    this.basePanX = this.panX;
    this.basePanY = this.panY;
    try {
      this.stageRef?.nativeElement?.setPointerCapture(ev.pointerId);
    } catch {}
  }

  onPointerMove(ev: PointerEvent): void {
    if (!this.dragging) return;
    const dx = ev.clientX - this.startX;
    const dy = ev.clientY - this.startY;
    this.movedDist = Math.hypot(dx, dy);
    this.panX = Math.max(-220, Math.min(220, this.basePanX + dx));
    this.panY = Math.max(-150, Math.min(150, this.basePanY + dy));
    this.pinsDirty = true;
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

    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;

    const { scale, cx, cy } = this.getCamera();
    const compSx = cx + this.compX * scale;
    const compSy = cy + this.compY * scale;

    if (Math.hypot(px - compSx, py - compSy) < 34) {
      this.compJump = 1;
      const lines = ['สวัสดี! เกาะมรกตสดใสมาก 🌿', 'ไปเช็กภารกิจรับ XP กัน!', 'การออมสร้างโลกของเรา ✨'];
      this.speechText = lines[Math.floor(Math.random() * lines.length)];
      this.speechUntil = Date.now() + 3000;
      this.ngZone.run(() =>
        this.speechBubble.set({
          text: this.speechText!,
          sx: Math.round(compSx),
          sy: Math.round(cy + (this.compY - 34) * scale)
        })
      );
      return;
    }

    for (let i = this.sortedZones.length - 1; i >= 0; i--) {
      const z = this.sortedZones[i];
      const sx = cx + z.wx * scale;
      const sy = cy + z.wy * scale;
      if (Math.hypot(px - sx, py - sy) <= 42 * scale) {
        this.selectRegion.emit(z.code);
        this.showInfoCard.set(true);
        return;
      }
    }
  }
}
