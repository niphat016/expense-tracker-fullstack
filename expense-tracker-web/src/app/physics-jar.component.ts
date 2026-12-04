import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import Matter from 'matter-js';
import { SavingJarLog } from './transaction.model';

interface CoinMeta {
  isPartner: boolean;
  radius: number;
}

@Component({
  selector: 'app-physics-jar',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="physics-jar-shell">
      <div class="physics-jar-stage" (click)="shakeJar()">
        @if (needsIosPermission() && !motionActive()) {
          <button
            type="button"
            (click)="$event.stopPropagation(); enableIosMotion()"
            class="physics-gyro-corner-btn"
            title="เปิดโหมดเอียงโหล"
            aria-label="เปิดโหมดเอียงโหล">
            <lucide-icon name="compass" [size]="14" [strokeWidth]="2.2" />
            <span>เอียงโหล</span>
          </button>
        }
        <canvas #jarCanvas class="physics-jar-canvas"></canvas>
      </div>

      <div class="physics-jar-footer">
        <div class="physics-jar-amounts">
          <span class="current">{{ currentAmount() | number:'1.0-0' }}</span>
          <span class="sep">/</span>
          <span class="target">{{ targetAmount() | number:'1.0-0' }} ฿</span>
          <span class="pct-pill">{{ progressPct() | number:'1.0-0' }}%</span>
        </div>
        <div class="physics-jar-subhint">
          @if (motionActive()) {
            <lucide-icon name="compass" [size]="12" [strokeWidth]="2" />
            <span>เอียงหรือเขย่ามือถือเพื่อขยับเหรียญ</span>
          } @else {
            <lucide-icon name="coins" [size]="12" [strokeWidth]="2" />
            <span>แตะที่โหลเพื่อเขย่าเหรียญ</span>
          }
        </div>
      </div>
    </div>
  `
})
export class PhysicsJarComponent implements AfterViewInit, OnDestroy {
  currentAmount = input<number>(0);
  targetAmount = input<number>(1000);
  logs = input<SavingJarLog[]>([]);
  partnerUsername = input<string>('');

  private canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('jarCanvas');

  needsIosPermission = signal<boolean>(false);
  motionActive = signal<boolean>(false);

  progressPct = computed(() => {
    const t = Math.max(1, Number(this.targetAmount() || 1));
    return Math.min(100, Math.max(0, (Number(this.currentAmount() || 0) / t) * 100));
  });

  private engine: Matter.Engine | null = null;
  private rafId: number | null = null;
  private coinMap = new Map<number, CoinMeta>();
  private initialized = false;
  private prevAmount = 0;
  private displayProgress = 0;
  private wavePhase = 0;
  private lastShakeMs = 0;
  private audioCtx: AudioContext | null = null;

  private readonly width = 300;
  private readonly height = 224;

  private orientationHandler = (e: DeviceOrientationEvent) => {
    if (!this.engine) return;
    const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
    const beta = typeof e.beta === 'number' ? e.beta : 45;
    this.engine.gravity.x = Math.max(-1.15, Math.min(1.15, gamma / 38));
    this.engine.gravity.y = Math.max(0.25, Math.min(1.25, beta / 52));
  };

  private motionHandler = (e: DeviceMotionEvent) => {
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc) return;
    const mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
    const now = performance.now();
    if (mag > 24 && now - this.lastShakeMs > 380) {
      this.lastShakeMs = now;
      this.shakeJar();
    }
  };

  private amountWatcher = effect(() => {
    const amount = Number(this.currentAmount() || 0);
    const target = Math.max(1, Number(this.targetAmount() || 1));
    const jarLogs = this.logs() || [];

    untracked(() => {
      if (!this.initialized || !this.engine) return;
      if (amount > this.prevAmount) {
        const delta = amount - this.prevAmount;
        const dropCount = delta >= 1000 ? 4 : delta >= 500 ? 3 : delta >= 100 ? 2 : 1;
        const latestUser = jarLogs[0]?.username || '';
        const isPartner = Boolean(this.partnerUsername() && latestUser === this.partnerUsername());
        this.dropCoins(dropCount, isPartner, delta >= 500);
        this.playCoinClink();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(30);
        }
      } else if (amount < this.prevAmount) {
        this.rebuildCoins(amount, target, jarLogs);
      }
      this.prevAmount = amount;
    });
  });

  ngAfterViewInit(): void {
    this.initPhysics();
    this.setupMotionSensors();
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.orientationHandler);
      window.removeEventListener('devicemotion', this.motionHandler);
    }
    if (this.engine) {
      Matter.World.clear(this.engine.world, false);
      Matter.Engine.clear(this.engine);
      this.engine = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private initPhysics(): void {
    const canvasEl = this.canvasRef()?.nativeElement;
    if (!canvasEl) return;

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    canvasEl.width = this.width * dpr;
    canvasEl.height = this.height * dpr;

    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 1 }
    });
    this.engine = engine;

    const wallOpts: Matter.IChamferableBodyDefinition = {
      isStatic: true,
      restitution: 0.38,
      friction: 0.35
    };

    // Rounded jar interior physics boundaries
    const walls = [
      Matter.Bodies.rectangle(this.width / 2, this.height - 8, 210, 12, wallOpts),
      Matter.Bodies.rectangle(46, this.height / 2 + 16, 12, 162, wallOpts),
      Matter.Bodies.rectangle(this.width - 46, this.height / 2 + 16, 12, 162, wallOpts),
      Matter.Bodies.rectangle(64, 42, 48, 12, { ...wallOpts, angle: -0.58 }),
      Matter.Bodies.rectangle(this.width - 64, 42, 48, 12, { ...wallOpts, angle: 0.58 })
    ];
    Matter.Composite.add(engine.world, walls);

    const amount = Number(this.currentAmount() || 0);
    const target = Math.max(1, Number(this.targetAmount() || 1));
    this.prevAmount = amount;
    this.displayProgress = Math.min(1, Math.max(0, amount / target));
    this.rebuildCoins(amount, target, this.logs() || []);
    this.initialized = true;

    const ctx = canvasEl.getContext('2d');
    const step = () => {
      if (!this.engine || !ctx) return;
      Matter.Engine.update(this.engine, 1000 / 60);

      const targetProg = this.progressPct() / 100;
      this.displayProgress += (targetProg - this.displayProgress) * 0.08;
      this.wavePhase += 0.045;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. Glass jar body + glowing liquid level
      this.drawJarBackdropAndLiquid(ctx, this.displayProgress, this.wavePhase);

      // 2. Metallic 3D coins
      const bodies = Matter.Composite.allBodies(this.engine.world);
      for (const b of bodies) {
        if (b.isStatic) continue;
        const meta = this.coinMap.get(b.id);
        if (!meta) continue;
        this.drawMetallicCoin(ctx, b.position.x, b.position.y, b.angle, meta);
      }

      // 3. Glass highlights, level ticks, and translucent lid
      this.drawJarForegroundGlass(ctx);

      ctx.restore();
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private traceJarBodyPath(ctx: CanvasRenderingContext2D): void {
    ctx.beginPath();
    ctx.moveTo(86, 30);
    ctx.lineTo(214, 30);
    ctx.quadraticCurveTo(222, 42, 246, 56);
    ctx.quadraticCurveTo(254, 62, 254, 76);
    ctx.lineTo(254, this.height - 28);
    ctx.quadraticCurveTo(254, this.height - 12, 232, this.height - 12);
    ctx.lineTo(68, this.height - 12);
    ctx.quadraticCurveTo(46, this.height - 12, 46, this.height - 28);
    ctx.lineTo(46, 76);
    ctx.quadraticCurveTo(46, 62, 54, 56);
    ctx.quadraticCurveTo(78, 42, 86, 30);
    ctx.closePath();
  }

  private drawJarBackdropAndLiquid(ctx: CanvasRenderingContext2D, progress: number, phase: number): void {
    ctx.save();
    this.traceJarBodyPath(ctx);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.4)';
    ctx.fill();

    // Clip liquid inside rounded jar silhouette
    ctx.save();
    ctx.clip();

    if (progress > 0.005) {
      const bottomY = this.height - 12;
      const topY = 58;
      const fillHeight = (bottomY - topY) * Math.min(1, progress);
      const surfaceY = bottomY - fillHeight;

      ctx.beginPath();
      ctx.moveTo(46, bottomY);
      ctx.lineTo(46, surfaceY);
      for (let x = 46; x <= 254; x += 12) {
        const y = surfaceY + Math.sin(phase + x * 0.04) * 3;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(254, bottomY);
      ctx.closePath();

      const liqGrad = ctx.createLinearGradient(46, surfaceY, 254, bottomY);
      liqGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
      liqGrad.addColorStop(0.55, 'rgba(129, 140, 248, 0.22)');
      liqGrad.addColorStop(1, 'rgba(236, 72, 153, 0.26)');
      ctx.fillStyle = liqGrad;
      ctx.fill();

      // Subtle glowing surface line
      ctx.beginPath();
      for (let x = 46; x <= 254; x += 12) {
        const y = surfaceY + Math.sin(phase + x * 0.04) * 3;
        if (x === 46) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawJarForegroundGlass(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Outer glass stroke
    this.traceJarBodyPath(ctx);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.stroke();

    // Left glass reflection highlight
    ctx.beginPath();
    ctx.moveTo(57, 74);
    ctx.lineTo(57, this.height - 32);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.stroke();

    // Right subtle glass reflection
    ctx.beginPath();
    ctx.moveTo(243, 82);
    ctx.lineTo(243, this.height - 38);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.stroke();

    // Target percentage ticks (25%, 50%, 75%, 100%)
    const bottomY = this.height - 12;
    const topY = 58;
    const ticks = [
      { pct: 0.25, label: '25%' },
      { pct: 0.5, label: '50%' },
      { pct: 0.75, label: '75%' },
      { pct: 1, label: '100%' }
    ];
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const t of ticks) {
      const y = bottomY - (bottomY - topY) * t.pct;
      ctx.beginPath();
      ctx.moveTo(240, y);
      ctx.lineTo(250, y);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.fillText(t.label, 236, y);
    }

    // Translucent glass lid on top
    ctx.beginPath();
    ctx.roundRect(78, 14, 144, 16, 7);
    const lidGrad = ctx.createLinearGradient(78, 14, 222, 30);
    lidGrad.addColorStop(0, 'rgba(226, 232, 240, 0.24)');
    lidGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
    lidGrad.addColorStop(1, 'rgba(148, 163, 184, 0.2)');
    ctx.fillStyle = lidGrad;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.stroke();

    ctx.restore();
  }

  private drawMetallicCoin(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    meta: CoinMeta
  ): void {
    const r = meta.radius;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.12, 0, 0, r);
    if (meta.isPartner) {
      grad.addColorStop(0, '#FBCFE8');
      grad.addColorStop(0.65, '#F472B6');
      grad.addColorStop(1, '#DB2777');
    } else {
      grad.addColorStop(0, '#FDE68A');
      grad.addColorStop(0.65, '#F59E0B');
      grad.addColorStop(1, '#D97706');
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp outer rim
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = meta.isPartner ? 'rgba(157, 23, 77, 0.7)' : 'rgba(146, 64, 14, 0.7)';
    ctx.stroke();

    // Inner coin ring
    ctx.beginPath();
    ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.stroke();

    // Crisp ฿ symbol
    ctx.fillStyle = meta.isPartner ? '#831843' : '#78350F';
    ctx.font = `800 ${Math.round(r * 0.95)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('฿', 0, 0.8);

    ctx.restore();
  }

  private rebuildCoins(amount: number, target: number, logs: SavingJarLog[]): void {
    if (!this.engine) return;
    const dynamicBodies = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    for (const b of dynamicBodies) {
      Matter.Composite.remove(this.engine.world, b);
      this.coinMap.delete(b.id);
    }
    if (amount <= 0) return;

    const pct = Math.min(100, Math.max(0, (amount / target) * 100));
    const count = Math.max(2, Math.min(34, Math.round((pct / 100) * 30) + 2));

    for (let i = 0; i < count; i++) {
      const logEntry = logs[i % Math.max(1, logs.length)];
      const isPartner = Boolean(this.partnerUsername() && logEntry?.username === this.partnerUsername());
      const radius = i % 3 === 0 ? 15 : 12.5;
      this.spawnCoin(80 + Math.random() * 140, 62 + Math.random() * 95, isPartner, radius);
    }
  }

  private dropCoins(count: number, isPartner: boolean, largeDeposit: boolean): void {
    if (!this.engine) return;
    const existing = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    if (existing.length > 42) {
      const toRemove = existing.slice(0, existing.length - 38);
      for (const b of toRemove) {
        Matter.Composite.remove(this.engine.world, b);
        this.coinMap.delete(b.id);
      }
    }

    for (let i = 0; i < count; i++) {
      const x = 116 + Math.random() * 68;
      const y = -8 - i * 24;
      const radius = largeDeposit && i === 0 ? 15.5 : 13;
      this.spawnCoin(x, y, isPartner, radius);
    }
  }

  private spawnCoin(x: number, y: number, isPartner: boolean, radius: number): void {
    if (!this.engine) return;
    const body = Matter.Bodies.circle(x, y, radius, {
      restitution: 0.5,
      friction: 0.25,
      density: 0.0022
    });
    this.coinMap.set(body.id, { isPartner, radius });
    Matter.Composite.add(this.engine.world, body);
  }

  shakeJar(): void {
    if (!this.engine) return;
    const bodies = Matter.Composite.allBodies(this.engine.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      Matter.Body.applyForce(b, b.position, {
        x: (Math.random() - 0.5) * 0.014,
        y: -0.018 - Math.random() * 0.014
      });
    }
  }

  private setupMotionSensors(): void {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient.requestPermission === 'function') {
      this.needsIosPermission.set(true);
    } else {
      window.addEventListener('deviceorientation', this.orientationHandler);
      window.addEventListener('devicemotion', this.motionHandler);
      this.motionActive.set(true);
    }
  }

  async enableIosMotion(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      const devOrient = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOrient.requestPermission === 'function') {
        const res = await devOrient.requestPermission();
        if (res === 'granted') {
          window.addEventListener('deviceorientation', this.orientationHandler);
          this.motionActive.set(true);
          this.needsIosPermission.set(false);
        }
      }
      const devMotion = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devMotion.requestPermission === 'function') {
        const resM = await devMotion.requestPermission();
        if (resM === 'granted') {
          window.addEventListener('devicemotion', this.motionHandler);
        }
      }
    } catch {
      // Permission dismissed
    }
  }

  private playCoinClink(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(1480, now);
      osc1.frequency.exponentialRampToValueAtTime(2240, now + 0.08);
      gain1.gain.setValueAtTime(0.08, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.17);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(2637, now + 0.04);
      gain2.gain.setValueAtTime(0.06, now + 0.04);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.23);
    } catch {
      // Ignore Web Audio restriction
    }
  }
}
