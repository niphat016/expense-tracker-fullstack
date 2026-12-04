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

type VaultPhase = 'idle' | 'unlocking' | 'entering' | 'pouring' | 'locking';

interface VaultAssetMeta {
  kind: 'note' | 'gold';
  isPartner: boolean;
  w: number;
  h: number;
}

@Component({
  selector: 'app-bank-vault',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="bank-vault-shell">
      <div class="bank-vault-stage">
        <!-- Steel Vault Body -->
        <div
          class="vault-safe-box"
          [class.unlocked]="vaultPhase() !== 'idle'"
          (click)="shakeVault()">
          <!-- Side Hinges -->
          <span class="vault-hinge top" aria-hidden="true"></span>
          <span class="vault-hinge bottom" aria-hidden="true"></span>

          <!-- Top Header Bar: Status LED + Combination Wheel + iOS Tilt Button -->
          <div class="vault-top-bar">
            <div class="vault-led-wrap">
              <span
                class="vault-led"
                [class.green]="vaultPhase() === 'unlocking' || vaultPhase() === 'entering' || vaultPhase() === 'pouring'"></span>
              <span class="vault-serial">VAULT-0{{ jarId() % 9 + 1 }}</span>
            </div>

            <div class="vault-top-actions">
              @if (needsIosPermission() && !motionActive()) {
                <button
                  type="button"
                  (click)="$event.stopPropagation(); enableIosMotion()"
                  class="vault-corner-btn"
                  title="เปิดโหมดเอียงเซฟ">
                  <lucide-icon name="compass" [size]="12" [strokeWidth]="2.2" />
                  <span>เอียงเซฟ</span>
                </button>
              }

              <!-- Combination Wheel -->
              <svg
                viewBox="0 0 36 36"
                class="vault-wheel-svg"
                [class.spin-open]="vaultPhase() === 'unlocking'"
                [class.spin-close]="vaultPhase() === 'locking'"
                aria-hidden="true">
                <circle cx="18" cy="18" r="15" fill="#0F172A" stroke="#64748B" stroke-width="2.5" />
                <circle cx="18" cy="18" r="6" fill="#334155" stroke="#94A3B8" stroke-width="1.5" />
                <line x1="18" y1="3" x2="18" y2="12" stroke="#CBD5E1" stroke-width="2.2" stroke-linecap="round" />
                <line x1="18" y1="24" x2="18" y2="33" stroke="#CBD5E1" stroke-width="2.2" stroke-linecap="round" />
                <line x1="3" y1="18" x2="12" y2="18" stroke="#CBD5E1" stroke-width="2.2" stroke-linecap="round" />
                <line x1="24" y1="18" x2="33" y2="18" stroke="#CBD5E1" stroke-width="2.2" stroke-linecap="round" />
              </svg>
            </div>
          </div>

          <!-- Center Armored Glass Chamber (Matter.js Physics) -->
          <div class="vault-chamber">
            <canvas #vaultCanvas class="vault-canvas"></canvas>
            <div class="vault-glass-glare" aria-hidden="true"></div>

            <!-- Vault Door Steel Shutter (slides/hinges open during deposit) -->
            <div
              class="vault-door-shutter"
              [class.open]="vaultPhase() === 'entering' || vaultPhase() === 'pouring'"
              aria-hidden="true">
              <div class="vault-door-bolt b1"></div>
              <div class="vault-door-bolt b2"></div>
            </div>
          </div>

          <!-- Floating Deposit Amount Badge -->
          @if (depositBanner(); as banner) {
            <div class="vault-float-badge">
              <span>{{ banner.name }}</span>
              <strong>+{{ banner.amount | number:'1.0-0' }} ฿</strong>
            </div>
          }

          <!-- Secret Agent + Black Briefcase SVG Animation -->
          @if (vaultPhase() === 'entering' || vaultPhase() === 'pouring' || vaultPhase() === 'locking') {
            <div
              class="vault-agent-wrap"
              [class.entering]="vaultPhase() === 'entering'"
              [class.pouring]="vaultPhase() === 'pouring'"
              [class.exiting]="vaultPhase() === 'locking'"
              aria-hidden="true">
              <svg viewBox="0 0 110 92" class="vault-agent-svg">
                <!-- Minimalist Secret Agent Silhouette in Black Suit -->
                <circle cx="76" cy="22" r="9.5" fill="#0F172A" stroke="#334155" stroke-width="1.2" />
                <!-- Sunglasses glint -->
                <rect x="68" y="19" width="11" height="3.5" rx="1.5" fill="#38BDF8" opacity="0.85" />
                <!-- Suit Torso & Tie -->
                <path d="M 61 35 Q 76 31 91 35 L 95 66 L 57 66 Z" fill="#0F172A" stroke="#334155" stroke-width="1.2" />
                <polygon points="76,34 73,40 76,52 79,40" fill="#E2E8F0" />
                <!-- Legs -->
                <rect x="64" y="66" width="8" height="22" rx="3" fill="#0F172A" />
                <rect x="80" y="66" width="8" height="22" rx="3" fill="#0F172A" />
                <!-- Arm holding briefcase -->
                <path d="M 63 38 L 44 46" stroke="#0F172A" stroke-width="6.5" stroke-linecap="round" />

                <!-- Black Briefcase -->
                <g class="vault-briefcase" transform="translate(12, 38)">
                  <!-- Briefcase Handle -->
                  <path d="M 11 0 L 11 -4 L 23 -4 L 23 0" fill="none" stroke="#94A3B8" stroke-width="2" />
                  <!-- Briefcase Base -->
                  <rect x="2" y="0" width="30" height="19" rx="3" fill="#090D16" stroke="#475569" stroke-width="1.4" />
                  <!-- Briefcase Lid (flips open when pouring) -->
                  <rect
                    class="briefcase-lid"
                    x="2"
                    y="0"
                    width="30"
                    height="8"
                    rx="2.5"
                    fill="#1E293B"
                    stroke="#64748B"
                    stroke-width="1.2" />
                  <!-- Gold clasp -->
                  <rect x="14" y="6" width="6" height="3" rx="1" fill="#FBBF24" />
                </g>
              </svg>
            </div>
          }
        </div>
      </div>

      <!-- Footer: Amounts & Replay Button -->
      <div class="bank-vault-footer">
        <div class="bank-vault-amounts">
          <span class="current">{{ currentAmount() | number:'1.0-0' }}</span>
          <span class="sep">/</span>
          <span class="target">{{ targetAmount() | number:'1.0-0' }} ฿</span>
          <span class="pct-pill">{{ progressPct() | number:'1.0-0' }}%</span>
        </div>

        <button
          type="button"
          (click)="replayDepositScene()"
          [disabled]="vaultPhase() !== 'idle'"
          class="vault-replay-btn">
          <lucide-icon name="rotate-ccw" [size]="12" [strokeWidth]="2.2" />
          <span>เล่นฉากเทเงินซ้ำ</span>
        </button>
      </div>
    </div>
  `
})
export class BankVaultComponent implements AfterViewInit, OnDestroy {
  jarId = input<number>(0);
  currentAmount = input<number>(0);
  targetAmount = input<number>(1000);
  logs = input<SavingJarLog[]>([]);
  partnerUsername = input<string>('');

  private canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('vaultCanvas');

  vaultPhase = signal<VaultPhase>('idle');
  depositBanner = signal<{ amount: number; name: string } | null>(null);
  needsIosPermission = signal<boolean>(false);
  motionActive = signal<boolean>(false);

  progressPct = computed(() => {
    const t = Math.max(1, Number(this.targetAmount() || 1));
    return Math.min(100, Math.max(0, (Number(this.currentAmount() || 0) / t) * 100));
  });

  private engine: Matter.Engine | null = null;
  private rafId: number | null = null;
  private assetMap = new Map<number, VaultAssetMeta>();
  private initialized = false;
  private prevAmount = 0;
  private lastShakeMs = 0;
  private audioCtx: AudioContext | null = null;
  private animTimers: ReturnType<typeof setTimeout>[] = [];

  private readonly width = 260;
  private readonly height = 148;

  private orientationHandler = (e: DeviceOrientationEvent) => {
    if (!this.engine) return;
    const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
    const beta = typeof e.beta === 'number' ? e.beta : 45;
    this.engine.gravity.x = Math.max(-1.1, Math.min(1.1, gamma / 40));
    this.engine.gravity.y = Math.max(0.25, Math.min(1.2, beta / 54));
  };

  private motionHandler = (e: DeviceMotionEvent) => {
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc) return;
    const mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
    const now = performance.now();
    if (mag > 24 && now - this.lastShakeMs > 380) {
      this.lastShakeMs = now;
      this.shakeVault();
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
        const latestUser = jarLogs[0]?.username || 'ออมเงิน';
        this.triggerVaultDepositAnimation(delta, latestUser);
      } else if (amount < this.prevAmount) {
        this.rebuildVaultAssets(amount, target, jarLogs);
      }
      this.prevAmount = amount;
    });
  });

  ngAfterViewInit(): void {
    this.initPhysics();
    this.setupMotionSensors();
  }

  ngOnDestroy(): void {
    this.clearAnimTimers();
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

  replayDepositScene(): void {
    const sampleAmount = Math.max(500, Number(this.logs()?.[0]?.amount || 500));
    const sampleName = this.logs()?.[0]?.username || 'ออมเงิน';
    this.triggerVaultDepositAnimation(sampleAmount, sampleName, true);
  }

  triggerVaultDepositAnimation(amount: number, depositorName: string, isReplay = false): void {
    this.clearAnimTimers();
    const isPartner = Boolean(this.partnerUsername() && depositorName === this.partnerUsername());
    const dropCount = amount >= 1000 ? 5 : amount >= 500 ? 4 : 3;

    // 0.0s - 0.5s: Unlock safe wheel & green LED
    this.vaultPhase.set('unlocking');
    this.playVaultLockSound();

    // 0.5s - 1.3s: Agent walks in holding black briefcase
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('entering');
      }, 500)
    );

    // 1.3s - 2.2s: Briefcase opens & pours cash + gold bars into vault
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('pouring');
        this.depositBanner.set({ amount, name: depositorName });
        this.dropVaultAssets(dropCount, isPartner, isReplay);
        this.playCashDropSound();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(30);
        }
      }, 1300)
    );

    // 2.2s - 3.0s: Agent exits & vault door locks
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('locking');
        this.depositBanner.set(null);
      }, 2200)
    );

    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('idle');
        this.playVaultLockSound();
      }, 3000)
    );
  }

  private clearAnimTimers(): void {
    for (const t of this.animTimers) {
      clearTimeout(t);
    }
    this.animTimers = [];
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
      restitution: 0.25,
      friction: 0.55
    };

    const walls = [
      Matter.Bodies.rectangle(this.width / 2, this.height - 4, this.width, 10, wallOpts),
      Matter.Bodies.rectangle(4, this.height / 2, 10, this.height, wallOpts),
      Matter.Bodies.rectangle(this.width - 4, this.height / 2, 10, this.height, wallOpts)
    ];
    Matter.Composite.add(engine.world, walls);

    const amount = Number(this.currentAmount() || 0);
    const target = Math.max(1, Number(this.targetAmount() || 1));
    this.prevAmount = amount;
    this.rebuildVaultAssets(amount, target, this.logs() || []);
    this.initialized = true;

    const ctx = canvasEl.getContext('2d');
    const step = () => {
      if (!this.engine || !ctx) return;
      Matter.Engine.update(this.engine, 1000 / 60);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, this.width, this.height);

      // Subtle steel vault interior shelves/grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1;
      for (let y = 40; y < this.height; y += 36) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(this.width - 8, y);
        ctx.stroke();
      }

      const bodies = Matter.Composite.allBodies(this.engine.world);
      for (const b of bodies) {
        if (b.isStatic) continue;
        const meta = this.assetMap.get(b.id);
        if (!meta) continue;
        this.drawVaultAsset(ctx, b.position.x, b.position.y, b.angle, meta);
      }

      ctx.restore();
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private drawVaultAsset(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    meta: VaultAssetMeta
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const { w, h } = meta;
    if (meta.kind === 'gold') {
      // Beveled Gold Bar
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      grad.addColorStop(0, '#FEF08A');
      grad.addColorStop(0.5, '#F59E0B');
      grad.addColorStop(1, '#B45309');
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 3);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#78350F';
      ctx.stroke();

      // Inner bevel highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.strokeRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5);
    } else {
      // Emerald / Slate Banknote Bundle
      const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
      if (meta.isPartner) {
        grad.addColorStop(0, '#64748B');
        grad.addColorStop(1, '#334155');
      } else {
        grad.addColorStop(0, '#10B981');
        grad.addColorStop(1, '#047857');
      }
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 2.5);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = meta.isPartner ? '#1E293B' : '#065F46';
      ctx.stroke();

      // Currency strap band in center
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.fillRect(-3.5, -h / 2 + 0.5, 7, h - 1);
    }

    ctx.restore();
  }

  private rebuildVaultAssets(amount: number, target: number, logs: SavingJarLog[]): void {
    if (!this.engine) return;
    const dynamicBodies = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    for (const b of dynamicBodies) {
      Matter.Composite.remove(this.engine.world, b);
      this.assetMap.delete(b.id);
    }
    if (amount <= 0) return;

    const pct = Math.min(100, Math.max(0, (amount / target) * 100));
    const count = Math.max(2, Math.min(26, Math.round((pct / 100) * 24) + 2));

    for (let i = 0; i < count; i++) {
      const logEntry = logs[i % Math.max(1, logs.length)];
      const isPartner = Boolean(this.partnerUsername() && logEntry?.username === this.partnerUsername());
      const kind: 'note' | 'gold' = i % 3 === 0 ? 'gold' : 'note';
      this.spawnAsset(40 + Math.random() * 180, 25 + Math.random() * 75, kind, isPartner);
    }
  }

  private dropVaultAssets(count: number, isPartner: boolean, isReplay: boolean): void {
    if (!this.engine) return;
    const existing = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    const maxCap = isReplay ? 26 : 30;
    if (existing.length > maxCap) {
      const toRemove = existing.slice(0, existing.length - (maxCap - count));
      for (const b of toRemove) {
        Matter.Composite.remove(this.engine.world, b);
        this.assetMap.delete(b.id);
      }
    }

    for (let i = 0; i < count; i++) {
      const x = 60 + Math.random() * 140;
      const y = -8 - i * 18;
      const kind: 'note' | 'gold' = i % 2 === 0 ? 'note' : 'gold';
      this.spawnAsset(x, y, kind, isPartner);
    }
  }

  private spawnAsset(x: number, y: number, kind: 'note' | 'gold', isPartner: boolean): void {
    if (!this.engine) return;
    const w = kind === 'gold' ? 28 : 34;
    const h = kind === 'gold' ? 13 : 14;
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      restitution: 0.25,
      friction: 0.55,
      density: kind === 'gold' ? 0.0032 : 0.0018,
      chamfer: { radius: 2 }
    });
    this.assetMap.set(body.id, { kind, isPartner, w, h });
    Matter.Composite.add(this.engine.world, body);
  }

  shakeVault(): void {
    if (!this.engine) return;
    const bodies = Matter.Composite.allBodies(this.engine.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      Matter.Body.applyForce(b, b.position, {
        x: (Math.random() - 0.5) * 0.014,
        y: -0.018 - Math.random() * 0.012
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
      // Dismissed
    }
  }

  private ensureAudioCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private playVaultLockSound(): void {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  private playCashDropSound(): void {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1318, 1760, 2093].forEach((freq, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }
}
