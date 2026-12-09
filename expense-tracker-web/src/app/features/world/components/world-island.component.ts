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
          aria-label="ฉากเกาะลอยฟ้า Spendly World 2.5D"></canvas>
      }

      <!-- Zoom Controls -->
      <div class="zoom-rack" (pointerdown)="$event.stopPropagation()">
        <button type="button" (click)="zoomIn()" aria-label="ซูมเข้า" class="zoom-btn">+</button>
        <button type="button" (click)="zoomOut()" aria-label="ซูมออก" class="zoom-btn">−</button>
        <button type="button" (click)="resetView()" aria-label="รีเซ็ตมุมกล้อง" class="zoom-btn zoom-reset">1:1</button>
      </div>

      <!-- Mobile Floating Game Card when a Zone is tapped -->
      @if (showInfoCard() && selectedRegion; as region) {
        <div class="zone-popup-card" (pointerdown)="$event.stopPropagation()">
          <div class="zone-popup-head">
            <div style="min-width:0;flex:1;">
              <div class="zone-title-row">
                <span class="zone-dot" [style.backgroundColor]="region.themeColor"></span>
                <h3 class="zone-title">{{ region.nameTh }}</h3>
                <span class="zone-badge" [class.unlocked]="region.isUnlocked">
                  {{ region.isUnlocked ? 'ปลดล็อก' : 'ล็อก' }}
                </span>
              </div>
              <p class="zone-desc">{{ region.descriptionTh }}</p>
            </div>
            <button type="button" (click)="showInfoCard.set(false)" aria-label="ปิดรายละเอียดโซน" class="zone-close-btn">✕</button>
          </div>

          @for (lm of region.landmarks; track lm.code) {
            <div class="landmark-box">
              <div class="landmark-row">
                <span class="landmark-name">{{ lm.nameTh }}</span>
                <span class="landmark-stage">ขั้น {{ lm.stage }}/{{ lm.maxStage }}</span>
              </div>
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
    :host { display: block; width: 100%; height: 100%; }
    .island-stage { position: relative; width: 100%; height: 100%; overflow: hidden; user-select: none; touch-action: none; background: #062825; }
    .island-canvas { display: block; width: 100%; height: 100%; cursor: grab; }
    .island-canvas:active { cursor: grabbing; }
    .island-fallback { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 24px; text-align: center; background: linear-gradient(180deg, #0D4A42, #062825); }
    .fallback-title { margin: 0; font-size: 14px; font-weight: 800; color: #ECFDF5; }
    .fallback-sub { margin: 0; font-size: 12px; color: #A7F3D0; max-width: 280px; }
    .fallback-btn { padding: 8px 16px; border-radius: 12px; border: none; background: #10B981; color: #062825; font-size: 12px; font-weight: 800; cursor: pointer; }
    .zoom-rack { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); z-index: 20; display: flex; flex-direction: column; gap: 6px; }
    .zoom-btn { width: 34px; height: 34px; border-radius: 12px; background: rgba(11, 17, 32, 0.8); backdrop-filter: blur(8px); border: 1px solid rgba(16, 185, 129, 0.35); color: #ECFDF5; font-size: 16px; font-weight: 800; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,0.35); }
    .zoom-reset { font-size: 10px; color: #6EE7B7; }
    .zone-popup-card { position: absolute; left: 10px; right: 10px; bottom: 74px; z-index: 20; border-radius: 20px; background: rgba(11, 17, 32, 0.92); backdrop-filter: blur(12px); border: 1px solid rgba(16, 185, 129, 0.4); padding: 12px 14px; box-shadow: 0 12px 30px rgba(0,0,0,0.5); display: flex; flex-direction: column; gap: 8px; }
    .zone-popup-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
    .zone-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .zone-dot { width: 9px; height: 9px; border-radius: 999px; flex-shrink: 0; }
    .zone-title { margin: 0; font-size: 13.5px; font-weight: 800; color: #FFFFFF; }
    .zone-badge { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #1E293B; color: #94A3B8; border: 1px solid #334155; }
    .zone-badge.unlocked { background: rgba(16, 185, 129, 0.18); color: #6EE7B7; border-color: rgba(16, 185, 129, 0.4); }
    .zone-desc { margin: 4px 0 0; font-size: 11px; color: #CBD5E1; line-height: 1.4; }
    .zone-close-btn { width: 26px; height: 26px; border-radius: 999px; background: #0F172A; border: 1px solid #334155; color: #CBD5E1; font-size: 12px; cursor: pointer; flex-shrink: 0; }
    .landmark-box { background: rgba(15, 23, 42, 0.85); border: 1px solid #1E293B; border-radius: 12px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; }
    .landmark-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; }
    .landmark-name { font-weight: 700; color: #6EE7B7; }
    .landmark-stage { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(16, 185, 129, 0.15); color: #6EE7B7; }
    .lm-track { height: 6px; border-radius: 999px; background: #1E293B; overflow: hidden; }
    .lm-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #10B981, #F4C76A); transition: width 0.4s ease; }
    @media (min-width: 1024px) { .zone-popup-card { display: none; } }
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
  @Input() burstTrigger = 0;
  @Output() selectRegion = new EventEmitter<string>();

  readonly showInfoCard = signal(false);
  readonly renderError = signal<string | null>(null);

  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObs: ResizeObserver | null = null;
  private rafId: number | null = null;
  private resizeRafId: number | null = null;
  private destroyed = false;
  private width = 800;
  private height = 560;
  private dpr = 1;
  private reducedMotion = false;

  // Cached gradients (rebuilt only when dimensions or timeOfDay change)
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedSunGrad: CanvasGradient | null = null;
  private cachedCliffGrad: CanvasGradient | null = null;
  private cachedGrassGrad: CanvasGradient | null = null;
  private cachedWaterGrad: CanvasGradient | null = null;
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

  private compX = -140;
  private compY = 25;
  private compTargetIdx = 0;
  private compJump = 0;
  private speechText: string | null = null;
  private speechUntil = 0;

  private readonly waypoints = [
    { x: -140, y: 25 },
    { x: -45, y: 55 },
    { x: 95, y: 35 },
    { x: 40, y: -35 },
    { x: -85, y: -25 }
  ];

  // Pre-sorted back-to-front by wy so we never allocate/sort per frame
  private readonly sortedZones: ZoneCoord[] = [
    { code: 'future-expansion', wx: 265, wy: -175 },
    { code: 'achievement-mountain', wx: 15, wy: -125 },
    { code: 'savings-forest', wx: -95, wy: -85 },
    { code: 'dream-district', wx: 145, wy: -55 },
    { code: 'emerald-village', wx: -195, wy: 10 },
    { code: 'crystal-lake', wx: 5, wy: 55 },
    { code: 'adventure-harbor', wx: 170, wy: 65 },
    { code: 'collectors-garden', wx: -135, wy: 90 }
  ];

  private readonly clouds = [
    { x: -320, y: -205, s: 1.0, speed: 0.14 },
    { x: 160, y: -230, s: 0.85, speed: 0.1 },
    { x: -80, y: -170, s: 0.7, speed: 0.18 }
  ];

  private readonly trees = [
    { x: -235, y: -15, s: 1 },
    { x: -155, y: -65, s: 0.9 },
    { x: 215, y: -5, s: 1.05 },
    { x: -65, y: 110, s: 0.85 },
    { x: 95, y: 95, s: 0.9 }
  ];

  private readonly fireflies: Particle[] = [];
  private readonly burstParticles: Particle[] = [];
  private readonly stars: { x: number; y: number; r: number; phase: number }[] = [];

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.stopLoop();
    } else if (!this.destroyed && !this.renderError()) {
      this.startLoop();
    }
  };

  ngOnInit(): void {
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < 18; i++) {
      this.fireflies.push({
        x: (Math.random() - 0.5) * 580,
        y: (Math.random() - 0.5) * 300,
        vx: (Math.random() - 0.5) * 0.24,
        vy: (Math.random() - 0.5) * 0.18,
        size: 1.6 + Math.random() * 2,
        alpha: 0.4 + Math.random() * 0.6,
        color: i % 2 === 0 ? '#F4C76A' : '#6EE7B7'
      });
    }
    for (let i = 0; i < 32; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.65,
        r: 0.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2
      });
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

      if (typeof ResizeObserver !== 'undefined' && !this.resizeObs) {
        this.resizeObs = new ResizeObserver(() => {
          if (this.resizeRafId !== null) cancelAnimationFrame(this.resizeRafId);
          this.resizeRafId = requestAnimationFrame(() => this.updateCanvasSize());
        });
        this.resizeObs.observe(canvas.parentElement ?? canvas);
      }

      if (this.reducedMotion) {
        this.renderSingleFrame();
      } else {
        this.startLoop();
      }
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
    } catch {
      // Non-fatal
    }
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

    const sun = ctx.createRadialGradient(
      this.width * 0.5, this.height * 0.22, 10,
      this.width * 0.5, this.height * 0.22, this.width * 0.45
    );
    sun.addColorStop(0, this.timeOfDay === 'sunset' ? 'rgba(251, 191, 36, 0.32)' : 'rgba(167, 243, 208, 0.24)');
    sun.addColorStop(1, 'rgba(6, 40, 37, 0)');
    this.cachedSunGrad = sun;

    const cliff = ctx.createLinearGradient(0, 20, 0, 215);
    cliff.addColorStop(0, '#334155');
    cliff.addColorStop(0.55, '#1E293B');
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

    const water = ctx.createLinearGradient(-45, 30, 55, 85);
    water.addColorStop(0, '#7DD3FC');
    water.addColorStop(1, '#0284C7');
    this.cachedWaterGrad = water;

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
        size: 2.5 + Math.random() * 2.2,
        alpha: 1,
        life: 50,
        color: i % 2 === 0 ? '#F4C76A' : '#34D399'
      });
    }
  }

  private getCameraTransform() {
    const baseScale = Math.min(this.width / 760, this.height / 540);
    const scale = Math.max(0.58, baseScale) * this.zoom;
    const cx = this.width * 0.5 + this.panX;
    const cy = this.height * 0.52 + this.panY;
    return { scale, cx, cy };
  }

  private step(t: number): void {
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

    // 1. Sky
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

    const { scale, cx, cy } = this.getCameraTransform();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // 2. Clouds
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      this.drawCloud(ctx, c.x, c.y, c.s);
    }

    // 3. Organic Island
    this.drawOrganicIsland(ctx);
    this.drawSatelliteIsland(ctx, t);
    this.drawWaterAndBridge(ctx, t);
    this.drawCozyTrees(ctx);

    // 4. Landmarks (pre-sorted)
    for (let i = 0; i < this.sortedZones.length; i++) {
      const z = this.sortedZones[i];
      const region = this.regions.find((r) => r.code === z.code);
      if (region) this.drawLandmark(ctx, region, z.wx, z.wy, t);
    }

    // 5. Companion
    if (this.companion) {
      const bob = this.reducedMotion ? 0 : Math.sin(t * 0.005) * 2.5;
      const jumpY = -this.compJump * 18;
      this.drawCompanion(ctx, this.compX, this.compY + bob + jumpY);
    }

    // 6. Particles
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
    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(248, 250, 252, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(24, -8, 28, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(-22, -5, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawOrganicIsland(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 235, 240, 45, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.cachedCliffGrad!;
    ctx.beginPath();
    ctx.moveTo(-290, 10);
    ctx.bezierCurveTo(-270, 120, -140, 205, 0, 215);
    ctx.bezierCurveTo(150, 205, 270, 120, 290, 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(71, 85, 105, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-210, 40);
    ctx.lineTo(-90, 175);
    ctx.lineTo(-20, 195);
    ctx.lineTo(-100, 45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#7C4D2B';
    ctx.beginPath();
    ctx.ellipse(0, 14, 294, 148, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.cachedGrassGrad!;
    ctx.beginPath();
    ctx.ellipse(0, 0, 292, 144, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(20, 184, 166, 0.14)' : 'rgba(167, 243, 208, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, -45, 165, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 243, 199, 0.7)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 14]);
    ctx.beginPath();
    ctx.moveTo(-185, 20);
    ctx.quadraticCurveTo(-70, 65, 5, 55);
    ctx.quadraticCurveTo(95, 50, 155, -35);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawSatelliteIsland(ctx: CanvasRenderingContext2D, t: number): void {
    const bob = this.reducedMotion ? 0 : Math.sin(t * 0.0025) * 4;
    ctx.save();
    ctx.translate(265, -165 + bob);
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
    ctx.fillStyle = this.cachedWaterGrad!;
    ctx.beginPath();
    ctx.ellipse(5, 55, 72, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const rip = this.reducedMotion ? 0 : (Math.sin(t * 0.003) + 1) * 4;
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(5, 55, 38 + rip, 16 + rip * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-10, 82, 24, 128);
    ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
    const flow = this.reducedMotion ? 0 : (t * 0.06) % 24;
    for (let y = 90 + flow; y < 200; y += 24) {
      ctx.fillRect(-5, y, 4, 10);
      ctx.fillRect(4, y + 8, 4, 9);
    }

    ctx.fillStyle = '#92400E';
    ctx.fillRect(-24, 108, 52, 16);
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-24, 108, 52, 16);
  }

  private drawCozyTrees(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.trees.length; i++) {
      const tr = this.trees[i];
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(tr.s, tr.s);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 12, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-3, 0, 6, 12);
      ctx.fillStyle = '#047857';
      ctx.beginPath();
      ctx.arc(0, -10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(-4, -14, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawLandmark(ctx: CanvasRenderingContext2D, region: WorldRegion, x: number, y: number, t: number): void {
    const selected = this.selectedCode === region.code;
    const stage = region.landmarks?.[0]?.stage ?? 1;

    ctx.save();
    ctx.translate(x, y);

    if (selected) {
      ctx.fillStyle = 'rgba(244, 199, 106, 0.22)';
      ctx.strokeStyle = '#F4C76A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 12, 40, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (region.code) {
      case 'emerald-village': {
        ctx.fillStyle = '#FEF3C7';
        ctx.fillRect(-20, -14, 40, 24);
        ctx.fillStyle = '#047857';
        ctx.beginPath();
        ctx.moveTo(-25, -14);
        ctx.lineTo(0, -34);
        ctx.lineTo(25, -14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.fillRect(-5, -2, 10, 12);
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
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(-30, 12);
        ctx.lineTo(0, -36);
        ctx.lineTo(30, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(-10, -20);
        ctx.lineTo(0, -36);
        ctx.lineTo(10, -20);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = region.isUnlocked ? '#F4C76A' : '#64748B';
        ctx.beginPath();
        ctx.arc(0, -40, 6, 0, Math.PI * 2);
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
        ctx.moveTo(-20, 0);
        ctx.lineTo(20, 0);
        ctx.moveTo(0, -20);
        ctx.lineTo(0, 20);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'adventure-harbor': {
        ctx.fillStyle = '#92400E';
        ctx.fillRect(-22, 4, 44, 8);
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(14, -2);
        ctx.lineTo(9, 6);
        ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2DD4BF';
        ctx.beginPath();
        ctx.moveTo(1, -2);
        ctx.lineTo(1, -24);
        ctx.lineTo(14, -8);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'collectors-garden': {
        ctx.fillStyle = 'rgba(167, 243, 208, 0.38)';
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
        ctx.moveTo(-17, -18);
        ctx.lineTo(0, -34);
        ctx.lineTo(17, -18);
        ctx.closePath();
        ctx.fill();
        break;
      }
    }

    // Capsule Pill Label
    ctx.fillStyle = selected ? '#10B981' : 'rgba(2, 6, 23, 0.82)';
    this.fillRoundRect(ctx, -48, 18, 96, 18, 9);
    ctx.strokeStyle = selected ? '#ECFDF5' : 'rgba(16, 185, 129, 0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = selected ? '#062825' : '#ECFDF5';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = region.isUnlocked ? region.nameTh : `🔒 ${region.nameTh}`;
    ctx.fillText(label.slice(0, 14), 0, 27);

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
    ctx.moveTo(-11, -12);
    ctx.lineTo(-7, -26);
    ctx.lineTo(-1, -16);
    ctx.moveTo(11, -12);
    ctx.lineTo(7, -26);
    ctx.lineTo(1, -16);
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

    if (this.speechText && Date.now() < this.speechUntil) {
      ctx.fillStyle = '#FFF9ED';
      this.fillRoundRect(ctx, -72, -56, 144, 24, 10);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#062825';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.speechText, 0, -44);
    }

    ctx.restore();
  }

  private fillRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  zoomIn(): void {
    this.zoom = Math.min(1.65, Number((this.zoom + 0.15).toFixed(2)));
    if (this.reducedMotion) this.renderSingleFrame();
  }

  zoomOut(): void {
    this.zoom = Math.max(0.75, Number((this.zoom - 0.15).toFixed(2)));
    if (this.reducedMotion) this.renderSingleFrame();
  }

  resetView(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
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
    this.panX = Math.max(-180, Math.min(180, this.basePanX + dx));
    this.panY = Math.max(-120, Math.min(120, this.basePanY + dy));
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

    const { scale, cx, cy } = this.getCameraTransform();
    const compSx = cx + this.compX * scale;
    const compSy = cy + this.compY * scale;

    if (Math.hypot(px - compSx, py - compSy) < 34) {
      this.compJump = 1;
      const lines = ['สวัสดี! เกาะมรกตสดใสมาก 🌿', 'ไปเช็กภารกิจรับ XP กัน!', 'การออมสร้างโลกของเรา ✨'];
      this.speechText = lines[Math.floor(Math.random() * lines.length)];
      this.speechUntil = Date.now() + 3000;
      if (this.reducedMotion) this.renderSingleFrame();
      return;
    }

    for (let i = this.sortedZones.length - 1; i >= 0; i--) {
      const z = this.sortedZones[i];
      const sx = cx + z.wx * scale;
      const sy = cy + z.wy * scale;
      if (Math.hypot(px - sx, py - sy) <= 42 * scale) {
        this.selectRegion.emit(z.code);
        this.showInfoCard.set(true);
        if (this.reducedMotion) this.renderSingleFrame();
        return;
      }
    }
  }
}
