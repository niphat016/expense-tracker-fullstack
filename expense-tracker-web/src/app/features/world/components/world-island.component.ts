import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
  signal
} from '@angular/core';
import { WorldCompanion, WorldRegion } from '../models/world.models';

interface ZoneCoord {
  code: string;
  wx: number; // world-space offset from island center (-420..420)
  wy: number; // world-space offset from island center (-220..220)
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
      class="relative w-full h-full overflow-hidden select-none touch-none"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="onPointerCancel()"
      (wheel)="onWheel($event)">

      <canvas
        #worldCanvas
        class="block w-full h-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="ฉากเกาะลอยฟ้า Spendly World 2.5D"></canvas>

      <!-- Zoom Controls -->
      <div
        class="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5"
        (pointerdown)="$event.stopPropagation()">
        <button
          type="button"
          (click)="zoomIn()"
          aria-label="ซูมเข้า"
          class="w-9 h-9 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/35 text-emerald-100 hover:border-emerald-300 flex items-center justify-center text-base font-bold shadow-lg transition active:scale-95">
          +
        </button>
        <button
          type="button"
          (click)="zoomOut()"
          aria-label="ซูมออก"
          class="w-9 h-9 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/35 text-emerald-100 hover:border-emerald-300 flex items-center justify-center text-base font-bold shadow-lg transition active:scale-95">
          −
        </button>
        <button
          type="button"
          (click)="resetView()"
          aria-label="รีเซ็ตมุมกล้อง"
          class="w-9 h-9 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/35 text-emerald-200 hover:border-emerald-300 flex items-center justify-center text-[10px] font-bold shadow-lg transition active:scale-95">
          1:1
        </button>
      </div>

      <!-- Mobile / Compact Floating Game Card when a Zone is tapped -->
      @if (showInfoCard() && selectedRegion; as region) {
        <div
          (pointerdown)="$event.stopPropagation()"
          class="lg:hidden absolute left-3 right-3 bottom-24 z-20 rounded-3xl bg-slate-950/90 backdrop-blur-xl border border-emerald-400/40 p-3.5 shadow-2xl space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" [style.backgroundColor]="region.themeColor"></span>
                <h3 class="text-sm font-extrabold text-white truncate">{{ region.nameTh }}</h3>
                <span
                  class="text-[10px] px-2 py-0.5 rounded-full border shrink-0"
                  [ngClass]="region.isUnlocked ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'">
                  {{ region.isUnlocked ? 'ปลดล็อก' : 'ล็อก' }}
                </span>
              </div>
              <p class="text-[11px] text-slate-300 mt-1 line-clamp-2">{{ region.descriptionTh }}</p>
            </div>
            <button
              type="button"
              (click)="showInfoCard.set(false)"
              aria-label="ปิดรายละเอียดโซน"
              class="w-7 h-7 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs shrink-0">
              ✕
            </button>
          </div>

          @for (lm of region.landmarks; track lm.code) {
            <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-2.5 space-y-1">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-emerald-300 truncate">{{ lm.nameTh }}</span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 shrink-0">
                  ขั้น {{ lm.stage }}/{{ lm.maxStage }}
                </span>
              </div>
              <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A] transition-all duration-500"
                  [style.width.%]="lm.progressPercent"></div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `
})
export class WorldIslandComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('worldCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Input() companion: WorldCompanion | null = null;
  @Input() timeOfDay: 'day' | 'sunset' | 'night' = 'day';
  @Input() burstTrigger = 0;
  @Output() selectRegion = new EventEmitter<string>();

  readonly showInfoCard = signal(false);

  private ctx: CanvasRenderingContext2D | null = null;
  private resizeObs: ResizeObserver | null = null;
  private rafId: number | null = null;
  private width = 900;
  private height = 620;
  private dpr = 1;
  private reducedMotion = false;

  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private dragging = false;
  private movedDist = 0;
  private startX = 0;
  private startY = 0;
  private basePanX = 0;
  private basePanY = 0;

  // Companion walk & speech state
  private compX = -150;
  private compY = 30;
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

  private readonly zoneCoords: ZoneCoord[] = [
    { code: 'emerald-village', wx: -195, wy: 10 },
    { code: 'savings-forest', wx: -95, wy: -85 },
    { code: 'crystal-lake', wx: 5, wy: 55 },
    { code: 'achievement-mountain', wx: 15, wy: -125 },
    { code: 'dream-district', wx: 145, wy: -55 },
    { code: 'adventure-harbor', wx: 170, wy: 65 },
    { code: 'collectors-garden', wx: -135, wy: 90 },
    { code: 'future-expansion', wx: 265, wy: -175 }
  ];

  private clouds: { x: number; y: number; s: number; speed: number }[] = [
    { x: -340, y: -210, s: 1.0, speed: 0.14 },
    { x: 160, y: -235, s: 0.85, speed: 0.1 },
    { x: -80, y: -175, s: 0.7, speed: 0.18 }
  ];

  private fireflies: Particle[] = [];
  private burstParticles: Particle[] = [];
  private stars: { x: number; y: number; r: number; phase: number }[] = [];
  private hitBoxes: { code: string; sx: number; sy: number; r: number }[] = [];
  private compScreenPos = { sx: 0, sy: 0 };

  ngOnInit(): void {
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    for (let i = 0; i < 22; i++) {
      this.fireflies.push({
        x: (Math.random() - 0.5) * 620,
        y: (Math.random() - 0.5) * 320,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.2,
        size: 1.6 + Math.random() * 2.2,
        alpha: 0.4 + Math.random() * 0.6,
        color: i % 2 === 0 ? '#F4C76A' : '#6EE7B7'
      });
    }
    for (let i = 0; i < 45; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.65,
        r: 0.8 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2
      });
    }

    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    this.updateCanvasSize();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => {
        requestAnimationFrame(() => this.updateCanvasSize());
      });
      this.resizeObs.observe(canvas.parentElement ?? canvas);
    }

    const loop = (t: number) => {
      this.step(t);
      this.render(t);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['burstTrigger'] && !changes['burstTrigger'].firstChange && this.burstTrigger > 0) {
      this.spawnSparkleBurst();
    }
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObs?.disconnect();
  }

  private updateCanvasSize(): void {
    const canvas = this.canvasRef.nativeElement;
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const nextW = Math.max(300, Math.round(rect.width));
    const nextH = Math.max(360, Math.round(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPw = Math.round(nextW * nextDpr);
    const targetPh = Math.round(nextH * nextDpr);
    if (canvas.width === targetPw && canvas.height === targetPh) return;
    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;
    canvas.width = targetPw;
    canvas.height = targetPh;
  }

  private spawnSparkleBurst(): void {
    for (let i = 0; i < 28; i++) {
      const ang = (Math.PI * 2 * i) / 28;
      const spd = 1.4 + Math.random() * 2.4;
      this.burstParticles.push({
        x: this.compX,
        y: this.compY - 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        size: 2.5 + Math.random() * 2.5,
        alpha: 1,
        life: 55,
        color: i % 2 === 0 ? '#F4C76A' : '#34D399'
      });
    }
  }

  private step(t: number): void {
    if (this.reducedMotion) return;

    // Drift clouds
    for (const c of this.clouds) {
      c.x += c.speed;
      if (c.x > 460) c.x = -460;
    }

    // Companion gentle walk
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
    if (this.compJump > 0) this.compJump *= 0.88;

    // Fireflies
    for (const f of this.fireflies) {
      f.x += f.vx;
      f.y += f.vy;
      if (f.x > 330 || f.x < -330) f.vx *= -1;
      if (f.y > 180 || f.y < -180) f.vy *= -1;
    }

    // XP burst particles
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.life = (p.life ?? 0) - 1;
      p.alpha = Math.max(0, (p.life ?? 0) / 55);
      if ((p.life ?? 0) <= 0) this.burstParticles.splice(i, 1);
    }
  }

  private render(t: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Sky Gradient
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
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.width, this.height);

    // Stars at night
    if (this.timeOfDay === 'night') {
      for (const s of this.stars) {
        const twinkle = 0.4 + 0.6 * Math.sin(t * 0.002 + s.phase);
        ctx.fillStyle = `rgba(254, 249, 195, ${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * this.width, s.y * this.height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Soft Sun/Sunset Halo
      const sunGrad = ctx.createRadialGradient(this.width * 0.5, this.height * 0.22, 10, this.width * 0.5, this.height * 0.22, this.width * 0.45);
      sunGrad.addColorStop(0, this.timeOfDay === 'sunset' ? 'rgba(251, 191, 36, 0.32)' : 'rgba(167, 243, 208, 0.24)');
      sunGrad.addColorStop(1, 'rgba(6, 40, 37, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // World Camera Transform
    const baseScale = Math.min(this.width / 760, this.height / 540);
    const scale = Math.max(0.58, baseScale) * this.zoom;
    const cx = this.width * 0.5 + this.panX;
    const cy = this.height * 0.52 + this.panY;

    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // 2. Drifting Clouds
    for (const c of this.clouds) {
      this.drawCloud(ctx, c.x, c.y, c.s);
    }

    // 3. Organic Floating Island + Layered Cliffs + Drop Shadow
    this.drawOrganicIsland(ctx, t);

    // 4. Satellite Future Island
    this.drawSatelliteIsland(ctx, t);

    // 5. Crystal Lake, River, Wooden Bridge & Waterfall
    this.drawWaterAndBridge(ctx, t);

    // 6. Cozy Rounded Trees
    this.drawCozyTrees(ctx);

    // 7. Landmarks & Zones (sorted by wy for proper 2.5D depth overlap)
    this.hitBoxes = [];
    const sortedZones = [...this.zoneCoords].sort((a, b) => a.wy - b.wy);
    for (const z of sortedZones) {
      const region = this.regions.find((r) => r.code === z.code);
      if (!region) continue;
      this.drawLandmark(ctx, region, z.wx, z.wy, t);
      this.hitBoxes.push({
        code: region.code,
        sx: cx + z.wx * scale,
        sy: cy + z.wy * scale,
        r: 42 * scale
      });
    }

    // 8. Live Walking Companion "น้องมรกต"
    if (this.companion) {
      const bob = this.reducedMotion ? 0 : Math.sin(t * 0.005) * 2.5;
      const jumpY = -this.compJump * 18;
      this.drawCompanion(ctx, this.compX, this.compY + bob + jumpY);
      this.compScreenPos = { sx: cx + this.compX * scale, sy: cy + this.compY * scale };
    }

    // 9. Fireflies & Sparkle Burst
    if (this.timeOfDay !== 'day') {
      for (const f of this.fireflies) {
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.003 + f.x));
        ctx.fillStyle = f.color;
        ctx.globalAlpha = f.alpha * pulse;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (const p of this.burstParticles) {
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

  private drawOrganicIsland(ctx: CanvasRenderingContext2D, t: number): void {
    // Ambient shadow under floating island
    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 235, 240, 45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted rocky cliff underside (organic rounded tapered hull)
    const cliffGrad = ctx.createLinearGradient(0, 20, 0, 215);
    cliffGrad.addColorStop(0, '#334155');
    cliffGrad.addColorStop(0.55, '#1E293B');
    cliffGrad.addColorStop(1, '#090D16');
    ctx.fillStyle = cliffGrad;
    ctx.beginPath();
    ctx.moveTo(-290, 10);
    ctx.bezierCurveTo(-270, 120, -140, 205, 0, 215);
    ctx.bezierCurveTo(150, 205, 270, 120, 290, 10);
    ctx.closePath();
    ctx.fill();

    // Faceted rock highlights
    ctx.fillStyle = 'rgba(71, 85, 105, 0.35)';
    ctx.beginPath();
    ctx.moveTo(-210, 40);
    ctx.lineTo(-90, 175);
    ctx.lineTo(-20, 195);
    ctx.lineTo(-100, 45);
    ctx.closePath();
    ctx.fill();

    // Warm soil rim
    ctx.fillStyle = '#7C4D2B';
    ctx.beginPath();
    ctx.ellipse(0, 14, 294, 148, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lush organic grass plateau
    const grassGrad = ctx.createRadialGradient(-60, -40, 30, 0, 0, 310);
    if (this.timeOfDay === 'night') {
      grassGrad.addColorStop(0, '#115E59');
      grassGrad.addColorStop(0.65, '#0D4A42');
      grassGrad.addColorStop(1, '#062825');
    } else if (this.timeOfDay === 'sunset') {
      grassGrad.addColorStop(0, '#34D399');
      grassGrad.addColorStop(0.7, '#059669');
      grassGrad.addColorStop(1, '#064E3B');
    } else {
      grassGrad.addColorStop(0, '#6EE7B7');
      grassGrad.addColorStop(0.55, '#10B981');
      grassGrad.addColorStop(1, '#047857');
    }
    ctx.fillStyle = grassGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 292, 144, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Soft elevated meadow mound in upper-center
    ctx.fillStyle = this.timeOfDay === 'night' ? 'rgba(20, 184, 166, 0.14)' : 'rgba(167, 243, 208, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, -45, 165, 72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Curved stone stepping path
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.72)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 14]);
    ctx.beginPath();
    ctx.moveTo(-185, 20);
    ctx.quadraticCurveTo(-70, 65, 5, 55);
    ctx.quadraticCurveTo(95, 50, 155, -35);
    ctx.stroke();
    ctx.setLineDash([]);
    void t;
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
    // Crystal Lake
    const waterGrad = ctx.createLinearGradient(-45, 30, 55, 85);
    waterGrad.addColorStop(0, '#7DD3FC');
    waterGrad.addColorStop(1, '#0284C7');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.ellipse(5, 55, 72, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Animated ripple
    const rip = this.reducedMotion ? 0 : (Math.sin(t * 0.003) + 1) * 4;
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(5, 55, 38 + rip, 16 + rip * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Stream & Waterfall off cliff
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-10, 82, 24, 128);
    ctx.fillStyle = 'rgba(240, 249, 255, 0.75)';
    const flow = this.reducedMotion ? 0 : (t * 0.06) % 24;
    for (let y = 90 + flow; y < 200; y += 24) {
      ctx.fillRect(-5, y, 4, 10);
      ctx.fillRect(4, y + 8, 4, 9);
    }

    // Wooden Bridge
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.roundRect(-24, 108, 52, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  private drawCozyTrees(ctx: CanvasRenderingContext2D): void {
    const trees = [
      { x: -235, y: -15, s: 1 },
      { x: -155, y: -65, s: 0.9 },
      { x: 215, y: -5, s: 1.05 },
      { x: -65, y: 110, s: 0.85 },
      { x: 95, y: 95, s: 0.9 }
    ];
    for (const tr of trees) {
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

    // Ground shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (region.code) {
      case 'emerald-village': {
        // Cozy Pitched-Roof Cottage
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

    // Compact Capsule / Wooden Name Pill
    ctx.fillStyle = selected ? '#10B981' : 'rgba(2, 6, 23, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-48, 18, 96, 18, 9);
    ctx.fill();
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

    // Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.lineTo(-7, -26);
    ctx.lineTo(-1, -16);
    ctx.moveTo(11, -12);
    ctx.lineTo(7, -26);
    ctx.lineTo(1, -16);
    ctx.fill();

    // Body & Head
    ctx.beginPath();
    ctx.ellipse(0, 2, 11, 9, 0, 0, Math.PI * 2);
    ctx.arc(0, -9, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF9ED';
    ctx.beginPath();
    ctx.ellipse(0, -6, 7.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scarf
    if (this.companion?.accessoryCode === 'explorer-scarf') {
      ctx.fillStyle = '#F4C76A';
      ctx.fillRect(-9, -1, 18, 4);
    }

    // Eyes
    ctx.fillStyle = '#062825';
    ctx.beginPath();
    ctx.arc(-4, -9.5, 1.7, 0, Math.PI * 2);
    ctx.arc(4, -9.5, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Speech Bubble
    if (this.speechText && Date.now() < this.speechUntil) {
      ctx.fillStyle = '#FFF9ED';
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-72, -56, 144, 24, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#062825';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.speechText, 0, -44);
    }

    ctx.restore();
  }

  zoomIn(): void {
    this.zoom = Math.min(1.65, Number((this.zoom + 0.15).toFixed(2)));
  }

  zoomOut(): void {
    this.zoom = Math.max(0.75, Number((this.zoom - 0.15).toFixed(2)));
  }

  resetView(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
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

    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;

    // Check companion tap first
    if (Math.hypot(px - this.compScreenPos.sx, py - this.compScreenPos.sy) < 34) {
      this.compJump = 1;
      const lines = ['สวัสดี! เกาะมรกตสดใสมาก 🌿', 'ไปเช็กภารกิจรับ XP กัน!', 'การออมสร้างโลกของเรา ✨'];
      this.speechText = lines[Math.floor(Math.random() * lines.length)];
      this.speechUntil = Date.now() + 3000;
      return;
    }

    // Check zone landmarks
    for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
      const hb = this.hitBoxes[i];
      if (Math.hypot(px - hb.sx, py - hb.sy) <= hb.r) {
        this.selectRegion.emit(hb.code);
        this.showInfoCard.set(true);
        return;
      }
    }
  }
}
