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

interface IsoPoint {
  code: string;
  ix: number;
  iy: number;
  iz: number;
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
      class="island-stage"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel()"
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

        <!-- Crisp Floating HTML Capsule Pins -->
        <div class="pins-layer">
          @for (pin of pins(); track pin.code) {
            <button
              type="button"
              class="iso-pin"
              [class.selected]="selectedCode === pin.code"
              [class.locked]="!pin.isUnlocked"
              [style.left.px]="pin.sx"
              [style.top.px]="pin.sy"
              (pointerdown)="$event.stopPropagation()"
              (click)="onPinTap(pin.code)">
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
    .island-stage{position:relative;width:100%;height:100%;overflow:hidden;user-select:none;touch-action:none;background:#062825}
    .island-canvas{display:block;width:100%;height:100%;cursor:grab}.island-canvas:active{cursor:grabbing}
    .pins-layer{position:absolute;inset:0;pointer-events:none;z-index:15;overflow:hidden}
    .iso-pin{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:999px;background:rgba(11,17,32,.84);border:1px solid rgba(16,185,129,.45);color:#ECFDF5;font-size:10.5px;font-weight:800;white-space:nowrap;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.42);transition:transform .15s,background .15s}
    .iso-pin:hover{transform:translate(-50%,-54%) scale(1.04)}
    .iso-pin.selected{background:#10B981;color:#062825;border-color:#ECFDF5;box-shadow:0 0 18px rgba(16,185,129,.6)}
    .iso-pin.locked{opacity:.78;border-color:#475569}
    .pin-dot{width:7px;height:7px;border-radius:999px;flex-shrink:0}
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

  // Companion 3D isometric coords (ix, iy, iz)
  private compIx = -25;
  private compIy = 35;
  private compTargetIdx = 0;
  private compJump = 0;
  private speechText: string | null = null;
  private speechUntil = 0;

  private readonly waypoints = [
    { x: -35, y: 35 },
    { x: 10, y: 55 },
    { x: 65, y: 30 },
    { x: 35, y: -25 },
    { x: -20, y: -15 }
  ];

  // 8 zones in 3D Isometric space (ix, iy, iz), pre-sorted back-to-front by (ix + iy)
  private readonly isoZones: IsoPoint[] = [
    { code: 'future-expansion', ix: -95, iy: -125, iz: 72 },
    { code: 'achievement-mountain', ix: -65, iy: -65, iz: 18 },
    { code: 'savings-forest', ix: -85, iy: 15, iz: 16 },
    { code: 'dream-district', ix: 45, iy: -75, iz: 16 },
    { code: 'emerald-village', ix: -55, iy: 75, iz: 16 },
    { code: 'crystal-lake', ix: 25, iy: 25, iz: 14 },
    { code: 'adventure-harbor', ix: 95, iy: 15, iz: 14 },
    { code: 'collectors-garden', ix: 45, iy: 85, iz: 16 }
  ];

  private readonly clouds = [
    { x: -260, y: -175, s: 1.0, speed: 0.14 },
    { x: 180, y: -195, s: 0.85, speed: 0.1 },
    { x: -40, y: -150, s: 0.72, speed: 0.17 }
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
        x: (Math.random() - 0.5) * 420,
        y: (Math.random() - 0.5) * 240,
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

  // 3D Isometric projection: (ix, iy, iz) -> 2D world coordinates
  private iso(ix: number, iy: number, iz: number): { x: number; y: number } {
    return {
      x: (ix - iy) * 1.15,
      y: (ix + iy) * 0.58 - iz * 1.15
    };
  }

  private getCamera() {
    const baseScale = Math.min(this.width / 520, this.height / 430);
    const scale = Math.max(0.66, Math.min(1.45, baseScale)) * this.zoom;
    const cx = this.width * 0.5 + this.panX;
    const cy = this.height * 0.54 + this.panY;
    return { scale, cx, cy };
  }

  private projectToScreen(ix: number, iy: number, iz: number): { sx: number; sy: number } {
    const p = this.iso(ix, iy, iz);
    const { scale, cx, cy } = this.getCamera();
    return { sx: cx + p.x * scale, sy: cy + p.y * scale };
  }

  private syncPins(): void {
    if (!this.regions || this.regions.length === 0) return;
    const next: FloatingPin[] = [];
    for (let i = 0; i < this.isoZones.length; i++) {
      const z = this.isoZones[i];
      const region = this.regions.find((r) => r.code === z.code);
      if (!region) continue;
      const sc = this.projectToScreen(z.ix, z.iy, z.iz + 34);
      next.push({
        code: region.code,
        nameTh: region.nameTh,
        isUnlocked: region.isUnlocked,
        themeColor: region.themeColor,
        sx: Math.round(sc.sx),
        sy: Math.round(sc.sy)
      });
    }
    this.ngZone.run(() => this.pins.set(next));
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
    this.gradCacheKey = key;
  }

  private spawnSparkleBurst(): void {
    if (this.burstParticles.length > 40) this.burstParticles.length = 0;
    const p = this.iso(this.compIx, this.compIy, 28);
    for (let i = 0; i < 22; i++) {
      const ang = (Math.PI * 2 * i) / 22;
      const spd = 1.4 + Math.random() * 2.2;
      this.burstParticles.push({
        x: p.x,
        y: p.y,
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
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.x += c.speed;
      if (c.x > 360) c.x = -360;
    }

    const target = this.waypoints[this.compTargetIdx];
    const dx = target.x - this.compIx;
    const dy = target.y - this.compIy;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.8) {
      if (Math.floor(t / 2800) % this.waypoints.length === this.compTargetIdx) {
        this.compTargetIdx = (this.compTargetIdx + 1) % this.waypoints.length;
      }
    } else {
      this.compIx += (dx / dist) * 0.28;
      this.compIy += (dy / dist) * 0.28;
    }
    if (this.compJump > 0.01) this.compJump *= 0.88;
    else this.compJump = 0;

    if (this.speechBubble() && Date.now() > this.speechUntil) {
      this.ngZone.run(() => this.speechBubble.set(null));
    } else if (this.speechBubble()) {
      const sc = this.projectToScreen(this.compIx, this.compIy, 42 + this.compJump * 12);
      this.ngZone.run(() => this.speechBubble.set({ text: this.speechText ?? '', sx: Math.round(sc.sx), sy: Math.round(sc.sy) }));
    }

    if (this.timeOfDay !== 'day') {
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        f.x += f.vx;
        f.y += f.vy;
        if (f.x > 220 || f.x < -220) f.vx *= -1;
        if (f.y > 130 || f.y < -130) f.vy *= -1;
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

    // 3D Clouds
    for (let i = 0; i < this.clouds.length; i++) {
      this.drawCloud(ctx, this.clouds[i].x, this.clouds[i].y, this.clouds[i].s);
    }

    // 1. Main 3D Isometric Multi-Layered Island + Cliff + Waterfall
    this.drawIsoIsland(ctx, t);

    // 2. Satellite Future Island
    this.drawSatelliteIsland(ctx, t);

    // 3. 3D Trees
    this.drawIsoTree(ctx, -105, 55, 16, 1.1);
    this.drawIsoTree(ctx, -98, -25, 16, 0.95);
    this.drawIsoTree(ctx, 95, -45, 16, 1.05);
    this.drawIsoTree(ctx, -10, 105, 16, 0.9);

    // 4. 3D Landmarks (pre-sorted back to front)
    for (let i = 0; i < this.isoZones.length; i++) {
      const z = this.isoZones[i];
      const region = this.regions.find((r) => r.code === z.code);
      if (region) this.drawIsoLandmark(ctx, region, z, t);
    }

    // 5. 3D Companion
    if (this.companion) {
      const bob = this.reducedMotion ? 0 : Math.sin(t * 0.005) * 1.8;
      this.drawIsoCompanion(ctx, this.compIx, this.compIy, 16 + bob + this.compJump * 14);
    }

    // 6. Fireflies & Sparkle Burst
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

  // Draw a true 3D Isometric Box with directional lighting (top bright, left mid, right dark)
  private drawIsoBox(
    ctx: CanvasRenderingContext2D,
    ix: number, iy: number, iz: number,
    w: number, d: number, h: number,
    topCol: string, leftCol: string, rightCol: string
  ): void {
    const hw = w / 2, hd = d / 2;
    const t0 = this.iso(ix - hw, iy - hd, iz + h);
    const t1 = this.iso(ix + hw, iy - hd, iz + h);
    const t2 = this.iso(ix + hw, iy + hd, iz + h);
    const t3 = this.iso(ix - hw, iy + hd, iz + h);

    const b1 = this.iso(ix + hw, iy - hd, iz);
    const b2 = this.iso(ix + hw, iy + hd, iz);
    const b3 = this.iso(ix - hw, iy + hd, iz);

    // Top face
    ctx.fillStyle = topCol;
    ctx.beginPath();
    ctx.moveTo(t0.x, t0.y); ctx.lineTo(t1.x, t1.y); ctx.lineTo(t2.x, t2.y); ctx.lineTo(t3.x, t3.y);
    ctx.closePath();
    ctx.fill();

    // Left-front face (ix-hw .. ix+hw at iy+hd)
    ctx.fillStyle = leftCol;
    ctx.beginPath();
    ctx.moveTo(t3.x, t3.y); ctx.lineTo(t2.x, t2.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(b3.x, b3.y);
    ctx.closePath();
    ctx.fill();

    // Right-front face (iy-hd .. iy+hd at ix+hw)
    ctx.fillStyle = rightCol;
    ctx.beginPath();
    ctx.moveTo(t2.x, t2.y); ctx.lineTo(t1.x, t1.y); ctx.lineTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y);
    ctx.closePath();
    ctx.fill();
  }

  private drawIsoPyramid(
    ctx: CanvasRenderingContext2D,
    ix: number, iy: number, iz: number,
    w: number, d: number, h: number,
    leftCol: string, rightCol: string
  ): void {
    const hw = w / 2, hd = d / 2;
    const apex = this.iso(ix, iy, iz + h);
    const c1 = this.iso(ix + hw, iy - hd, iz);
    const c2 = this.iso(ix + hw, iy + hd, iz);
    const c3 = this.iso(ix - hw, iy + hd, iz);

    ctx.fillStyle = leftCol;
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c2.x, c2.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rightCol;
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c1.x, c1.y);
    ctx.closePath();
    ctx.fill();
  }

  private drawIsoIsland(ctx: CanvasRenderingContext2D, t: number): void {
    // Deep drop shadow below floating island
    const sh = this.iso(0, 0, -110);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.44)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, 195, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tapered 3D Rocky Cliff Underside
    const cFront = this.iso(115, 115, 0);
    const cLeft = this.iso(-115, 115, 0);
    const cRight = this.iso(115, -115, 0);
    const cTip = this.iso(0, 0, -92);

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(cLeft.x, cLeft.y); ctx.lineTo(cFront.x, cFront.y); ctx.lineTo(cTip.x, cTip.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(cFront.x, cFront.y); ctx.lineTo(cRight.x, cRight.y); ctx.lineTo(cTip.x, cTip.y);
    ctx.closePath();
    ctx.fill();

    // Soil Rim Slab (3D Isometric)
    this.drawIsoBox(ctx, 0, 0, 0, 230, 230, 10, '#8B5A2B', '#7C4D2B', '#5C3A21');

    // Grass Plateau Slab (3D Isometric)
    const gTop = this.timeOfDay === 'night' ? '#0F766E' : (this.timeOfDay === 'sunset' ? '#10B981' : '#34D399');
    const gLeft = this.timeOfDay === 'night' ? '#0D4A42' : '#059669';
    const gRight = this.timeOfDay === 'night' ? '#062825' : '#047857';
    this.drawIsoBox(ctx, 0, 0, 10, 230, 230, 6, gTop, gLeft, gRight);

    // Elevated Meadow Terrace
    this.drawIsoBox(ctx, -35, -35, 16, 115, 115, 6, '#6EE7B7', '#10B981', '#059669');

    // Crystal Lake Basin & Cascading Waterfall
    const lake = this.iso(25, 25, 16);
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, 44, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y - 1, 38, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waterfall cascading off the front-right cliff edge
    const wfTop = this.iso(75, 115, 16);
    const wfBot = this.iso(75, 115, -62);
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(wfTop.x - 10, wfTop.y, 20, wfBot.y - wfTop.y);
    ctx.fillStyle = 'rgba(240, 249, 255, 0.8)';
    const flow = this.reducedMotion ? 0 : (t * 0.05) % 18;
    for (let y = wfTop.y + flow; y < wfBot.y - 8; y += 18) {
      ctx.fillRect(wfTop.x - 5, y, 4, 8);
      ctx.fillRect(wfTop.x + 2, y + 6, 4, 7);
    }

    // Wooden Isometric Bridge
    this.drawIsoBox(ctx, 55, 68, 16, 28, 14, 3, '#D97706', '#92400E', '#78350F');
  }

  private drawSatelliteIsland(ctx: CanvasRenderingContext2D, t: number): void {
    const bob = this.reducedMotion ? 0 : Math.sin(t * 0.0025) * 3;
    const ix = -95, iy = -125, iz = 64 + bob;
    this.drawIsoPyramid(ctx, ix, iy, iz, 58, 58, -28, '#334155', '#1E293B');
    this.drawIsoBox(ctx, ix, iy, iz, 60, 60, 8, '#34D399', '#059669', '#047857');
  }

  private drawIsoTree(ctx: CanvasRenderingContext2D, ix: number, iy: number, iz: number, s: number): void {
    const base = this.iso(ix, iy, iz);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.3)';
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + 2, 12 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    this.drawIsoBox(ctx, ix, iy, iz, 5 * s, 5 * s, 10 * s, '#92400E', '#78350F', '#451A03');
    this.drawIsoPyramid(ctx, ix, iy, iz + 9 * s, 18 * s, 18 * s, 20 * s, '#10B981', '#047857');
    this.drawIsoPyramid(ctx, ix, iy, iz + 19 * s, 13 * s, 13 * s, 16 * s, '#6EE7B7', '#10B981');
  }

  private drawIsoLandmark(ctx: CanvasRenderingContext2D, region: WorldRegion, z: IsoPoint, t: number): void {
    const selected = this.selectedCode === region.code;
    const base = this.iso(z.ix, z.iy, z.iz);

    if (selected) {
      ctx.fillStyle = 'rgba(244, 199, 106, 0.25)';
      ctx.strokeStyle = '#F4C76A';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(base.x, base.y + 2, 28, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    switch (region.code) {
      case 'emerald-village': {
        this.drawIsoBox(ctx, z.ix, z.iy, z.iz, 26, 22, 18, '#FEF3C7', '#FDE68A', '#F59E0B');
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz + 18, 30, 26, 16, '#10B981', '#047857');
        const win = this.iso(z.ix + 4, z.iy + 11, z.iz + 9);
        ctx.fillStyle = this.timeOfDay === 'day' ? '#38BDF8' : '#FBBF24';
        ctx.fillRect(win.x - 4, win.y - 4, 8, 7);
        break;
      }
      case 'savings-forest': {
        this.drawIsoTree(ctx, z.ix, z.iy, z.iz, 1.45);
        break;
      }
      case 'crystal-lake': {
        const floatZ = z.iz + 14 + (this.reducedMotion ? 0 : Math.sin(t * 0.004) * 3);
        this.drawIsoPyramid(ctx, z.ix, z.iy, floatZ, 16, 16, 20, '#67E8F9', '#0891B2');
        this.drawIsoPyramid(ctx, z.ix, z.iy, floatZ, 16, 16, -12, '#A5F3FC', '#0E7490');
        break;
      }
      case 'achievement-mountain': {
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz, 48, 48, 42, '#64748B', '#334155');
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz + 26, 18, 18, 16, '#F8FAFC', '#CBD5E1');
        break;
      }
      case 'dream-district': {
        this.drawIsoBox(ctx, z.ix, z.iy, z.iz, 18, 18, 28, '#FFF9ED', '#E2E8F0', '#94A3B8');
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz + 28, 22, 22, 14, '#818CF8', '#4F46E5');
        const hub = this.iso(z.ix, z.iy + 10, z.iz + 22);
        ctx.save();
        ctx.translate(hub.x, hub.y);
        ctx.rotate(this.reducedMotion ? 0.3 : t * 0.0012);
        ctx.strokeStyle = '#F4C76A';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-18, 0); ctx.lineTo(18, 0);
        ctx.moveTo(0, -18); ctx.lineTo(0, 18);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'adventure-harbor': {
        this.drawIsoBox(ctx, z.ix, z.iy, z.iz, 26, 14, 4, '#B45309', '#92400E', '#78350F');
        this.drawIsoBox(ctx, z.ix + 8, z.iy + 14, z.iz + 2, 16, 10, 5, '#F8FAFC', '#CBD5E1', '#94A3B8');
        this.drawIsoPyramid(ctx, z.ix + 8, z.iy + 14, z.iz + 7, 10, 8, 18, '#2DD4BF', '#0D9488');
        break;
      }
      case 'collectors-garden': {
        this.drawIsoBox(ctx, z.ix, z.iy, z.iz, 26, 26, 10, '#A7F3D0', '#6EE7B7', '#10B981');
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz + 10, 26, 26, 14, '#34D399', '#059669');
        break;
      }
      default: {
        this.drawIsoBox(ctx, z.ix, z.iy, z.iz, 22, 22, 20, '#FEF3C7', '#F4C76A', '#D97706');
        this.drawIsoPyramid(ctx, z.ix, z.iy, z.iz + 20, 26, 26, 16, '#FDE68A', '#F59E0B');
        break;
      }
    }
  }

  private drawIsoCompanion(ctx: CanvasRenderingContext2D, ix: number, iy: number, iz: number): void {
    const p = this.iso(ix, iy, iz);
    const sh = this.iso(ix, iy, 16);
    const skin = this.companion?.skinCode === 'golden-meadow' ? '#F4C76A' : this.companion?.skinCode === 'aurora-spirit' ? '#2DD4BF' : '#10B981';

    ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-9, -10); ctx.lineTo(-6, -22); ctx.lineTo(-1, -14);
    ctx.moveTo(9, -10); ctx.lineTo(6, -22); ctx.lineTo(1, -14);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 8, 0, 0, Math.PI * 2);
    ctx.arc(0, -9, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF9ED';
    ctx.beginPath();
    ctx.ellipse(0, -6.5, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#062825';
    ctx.beginPath();
    ctx.arc(-3.5, -9.5, 1.5, 0, Math.PI * 2);
    ctx.arc(3.5, -9.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(248, 250, 252, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 38, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(20, -7, 24, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(-18, -4, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  onPinTap(code: string): void {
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
  }

  onPointerMove(ev: PointerEvent): void {
    if (!this.dragging) return;
    const dx = ev.clientX - this.startX;
    const dy = ev.clientY - this.startY;
    this.movedDist = Math.hypot(dx, dy);
    this.panX = Math.max(-160, Math.min(160, this.basePanX + dx));
    this.panY = Math.max(-110, Math.min(110, this.basePanY + dy));
    this.syncPins();
  }

  onPointerCancel(): void {
    this.dragging = false;
  }

  onPointerUp(ev: PointerEvent): void {
    this.dragging = false;
    if (this.movedDist > 8) return;

    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;

    const compSc = this.projectToScreen(this.compIx, this.compIy, 20);
    if (Math.hypot(px - compSc.sx, py - compSc.sy) < 34) {
      this.compJump = 1;
      const lines = ['สวัสดี! เกาะมรกตสดใสมาก 🌿', 'ไปเช็กภารกิจรับ XP กัน!', 'การออมสร้างโลกของเรา ✨'];
      this.speechText = lines[Math.floor(Math.random() * lines.length)];
      this.speechUntil = Date.now() + 3000;
      const bSc = this.projectToScreen(this.compIx, this.compIy, 44);
      this.ngZone.run(() => this.speechBubble.set({ text: this.speechText!, sx: Math.round(bSc.sx), sy: Math.round(bSc.sy) }));
      return;
    }

    for (let i = this.isoZones.length - 1; i >= 0; i--) {
      const z = this.isoZones[i];
      const sc = this.projectToScreen(z.ix, z.iy, z.iz + 12);
      if (Math.hypot(px - sc.sx, py - sc.sy) <= 38) {
        this.onPinTap(z.code);
        return;
      }
    }
  }
}
