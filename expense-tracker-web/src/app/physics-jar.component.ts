import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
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

interface JarTokenMeta {
  kind: 'coin' | 'note';
  color: string;
  stroke: string;
  label: string;
  radius?: number;
  w?: number;
  h?: number;
}

@Component({
  selector: 'app-physics-jar',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="physics-jar-shell">
      <div class="physics-jar-toolbar">
        <span class="physics-jar-hint">
          @if (motionActive()) {
            <lucide-icon name="compass" [size]="13" [strokeWidth]="2" />
            <span>เอียงหรือเขย่ามือถือเพื่อขยับเหรียญ</span>
          } @else {
            <lucide-icon name="coins" [size]="13" [strokeWidth]="2" />
            <span>แตะที่โหลเพื่อเขย่าเหรียญ</span>
          }
        </span>
        @if (needsIosPermission() && !motionActive()) {
          <button type="button" (click)="enableIosMotion()" class="physics-gyro-btn">
            <lucide-icon name="compass" [size]="13" [strokeWidth]="2" />
            <span>เปิดโหมดเอียงโหล</span>
          </button>
        }
      </div>

      <div class="physics-jar-stage" (click)="shakeJar()">
        <canvas #jarCanvas class="physics-jar-canvas"></canvas>
        <div class="physics-jar-rim" aria-hidden="true"></div>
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

  private engine: Matter.Engine | null = null;
  private rafId: number | null = null;
  private tokenMap = new Map<number, JarTokenMeta>();
  private initialized = false;
  private prevAmount = 0;
  private lastShakeMs = 0;
  private audioCtx: AudioContext | null = null;

  private readonly width = 300;
  private readonly height = 196;

  private orientationHandler = (e: DeviceOrientationEvent) => {
    if (!this.engine) return;
    const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
    const beta = typeof e.beta === 'number' ? e.beta : 45;
    const gx = Math.max(-1.15, Math.min(1.15, gamma / 38));
    const gy = Math.max(0.25, Math.min(1.25, beta / 52));
    this.engine.gravity.x = gx;
    this.engine.gravity.y = gy;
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
        const latestUser = jarLogs[0]?.username || 'ออม';
        this.dropTokens(dropCount, latestUser, delta >= 500);
        this.playCoinClink();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(30);
        }
      } else if (amount < this.prevAmount) {
        this.rebuildTokens(amount, target, jarLogs);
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
      restitution: 0.35,
      friction: 0.4
    };

    // Jar container walls: floor, left, right, and angled neck guides
    const walls = [
      Matter.Bodies.rectangle(this.width / 2, this.height - 6, this.width - 36, 14, wallOpts),
      Matter.Bodies.rectangle(24, this.height / 2 + 10, 14, this.height - 24, wallOpts),
      Matter.Bodies.rectangle(this.width - 24, this.height / 2 + 10, 14, this.height - 24, wallOpts),
      Matter.Bodies.rectangle(46, 22, 54, 12, { ...wallOpts, angle: -0.45 }),
      Matter.Bodies.rectangle(this.width - 46, 22, 54, 12, { ...wallOpts, angle: 0.45 })
    ];
    Matter.Composite.add(engine.world, walls);

    const amount = Number(this.currentAmount() || 0);
    const target = Math.max(1, Number(this.targetAmount() || 1));
    this.prevAmount = amount;
    this.rebuildTokens(amount, target, this.logs() || []);
    this.initialized = true;

    const ctx = canvasEl.getContext('2d');
    const step = () => {
      if (!this.engine || !ctx) return;
      Matter.Engine.update(this.engine, 1000 / 60);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, this.width, this.height);

      // Draw subtle glass jar silhouette
      this.drawJarGlass(ctx);

      // Draw coins and banknotes
      const bodies = Matter.Composite.allBodies(this.engine.world);
      for (const b of bodies) {
        if (b.isStatic) continue;
        const meta = this.tokenMap.get(b.id);
        if (!meta) continue;
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);

        if (meta.kind === 'coin') {
          const r = meta.radius || 12;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = meta.color;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = meta.stroke;
          ctx.stroke();

          ctx.fillStyle = meta.stroke;
          ctx.font = 'bold 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.label, 0, 0.5);
        } else {
          const w = meta.w || 34;
          const h = meta.h || 18;
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2, w, h, 4);
          ctx.fillStyle = meta.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = meta.stroke;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 9px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.label, 0, 0.5);
        }

        ctx.restore();
      }

      ctx.restore();
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private drawJarGlass(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.lineTo(236, 14);
    ctx.lineTo(268, 42);
    ctx.lineTo(268, this.height - 14);
    ctx.quadraticCurveTo(268, this.height - 8, 256, this.height - 8);
    ctx.lineTo(44, this.height - 8);
    ctx.quadraticCurveTo(32, this.height - 8, 32, this.height - 14);
    ctx.lineTo(32, 42);
    ctx.closePath();

    const grad = ctx.createLinearGradient(32, 0, 268, this.height);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(0.5, 'rgba(186, 230, 253, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.stroke();

    // Glass reflection highlight
    ctx.beginPath();
    ctx.moveTo(46, 54);
    ctx.lineTo(46, this.height - 26);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.stroke();
    ctx.restore();
  }

  private rebuildTokens(amount: number, target: number, logs: SavingJarLog[]): void {
    if (!this.engine) return;
    const dynamicBodies = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    for (const b of dynamicBodies) {
      Matter.Composite.remove(this.engine.world, b);
      this.tokenMap.delete(b.id);
    }
    if (amount <= 0) return;

    const pct = Math.min(100, Math.max(0, (amount / target) * 100));
    const count = Math.max(2, Math.min(26, Math.round((pct / 100) * 24) + 1));

    for (let i = 0; i < count; i++) {
      const logEntry = logs[i % Math.max(1, logs.length)];
      const ownerName = logEntry?.username || 'ออม';
      const isNote = i % 4 === 3;
      this.spawnBody(
        75 + Math.random() * 150,
        35 + Math.random() * 85,
        ownerName,
        isNote
      );
    }
  }

  private dropTokens(count: number, ownerName: string, includeNote: boolean): void {
    if (!this.engine) return;
    // Cap total dynamic bodies to keep 60fps smooth
    const existing = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    if (existing.length > 32) {
      const toRemove = existing.slice(0, existing.length - 30);
      for (const b of toRemove) {
        Matter.Composite.remove(this.engine.world, b);
        this.tokenMap.delete(b.id);
      }
    }

    for (let i = 0; i < count; i++) {
      const x = 110 + Math.random() * 80;
      const y = -10 - i * 24;
      const asNote = includeNote && i === 0;
      this.spawnBody(x, y, ownerName, asNote);
    }
  }

  private spawnBody(x: number, y: number, ownerName: string, asNote: boolean): void {
    if (!this.engine) return;
    const shortTag = (ownerName || '฿').slice(0, 3);
    const isPartner = Boolean(this.partnerUsername() && ownerName === this.partnerUsername());

    if (asNote) {
      const w = 36;
      const h = 18;
      const body = Matter.Bodies.rectangle(x, y, w, h, {
        restitution: 0.35,
        friction: 0.45,
        density: 0.0014,
        chamfer: { radius: 3 }
      });
      this.tokenMap.set(body.id, {
        kind: 'note',
        color: isPartner ? '#EC4899' : '#10B981',
        stroke: isPartner ? '#BE185D' : '#047857',
        label: shortTag,
        w,
        h
      });
      Matter.Composite.add(this.engine.world, body);
    } else {
      const r = 12;
      const body = Matter.Bodies.circle(x, y, r, {
        restitution: 0.55,
        friction: 0.25,
        density: 0.0022
      });
      this.tokenMap.set(body.id, {
        kind: 'coin',
        color: isPartner ? '#F472B6' : '#FBBF24',
        stroke: isPartner ? '#9D174D' : '#92400E',
        label: shortTag,
        radius: r
      });
      Matter.Composite.add(this.engine.world, body);
    }
  }

  shakeJar(): void {
    if (!this.engine) return;
    const bodies = Matter.Composite.allBodies(this.engine.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      Matter.Body.applyForce(b, b.position, {
        x: (Math.random() - 0.5) * 0.018,
        y: -0.022 - Math.random() * 0.016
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
