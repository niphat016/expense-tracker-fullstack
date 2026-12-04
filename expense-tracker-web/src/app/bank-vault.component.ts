import {
  AfterViewInit,
  Component,
  OnDestroy,
  computed,
  effect,
  input,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import Matter from 'matter-js';
import { SavingJarLog } from './transaction.model';

type VaultPhase = 'idle' | 'unlocking' | 'entering' | 'pouring' | 'exiting' | 'locking';

interface VaultAssetMeta {
  kind: 'coin' | 'note' | 'gold';
  isPartner: boolean;
  w: number;
  h: number;
}

interface RenderedVaultAsset {
  id: number;
  x: number;
  y: number;
  angleDeg: number;
  kind: 'coin' | 'note' | 'gold';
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
        @if (needsIosPermission() && !motionActive()) {
          <button
            type="button"
            (click)="enableIosMotion()"
            class="vault-corner-btn"
            title="เปิดโหมดเอียงเซฟ">
            <lucide-icon name="compass" [size]="12" [strokeWidth]="2.2" />
            <span>เอียงเซฟ</span>
          </button>
        }

        <svg
          viewBox="0 0 420 220"
          preserveAspectRatio="xMidYMid meet"
          class="vault-unified-svg"
          (click)="shakeVault()">
          <defs>
            <linearGradient id="vaultSteelGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1E293B" />
              <stop offset="100%" stop-color="#0F172A" />
            </linearGradient>
            <linearGradient id="vaultDoorGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#334155" />
              <stop offset="55%" stop-color="#1E293B" />
              <stop offset="100%" stop-color="#0F172A" />
            </linearGradient>
            <linearGradient id="goldBarGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FEF08A" />
              <stop offset="50%" stop-color="#F59E0B" />
              <stop offset="100%" stop-color="#B45309" />
            </linearGradient>
            <radialGradient id="vaultCoinGrad" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stop-color="#FEF08A" />
              <stop offset="65%" stop-color="#F59E0B" />
              <stop offset="100%" stop-color="#D97706" />
            </radialGradient>
            <linearGradient id="vaultInnerShadow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="rgba(2, 6, 23, 0.88)" />
              <stop offset="35%" stop-color="rgba(2, 6, 23, 0.35)" />
              <stop offset="100%" stop-color="rgba(2, 6, 23, 0.1)" />
            </linearGradient>
            <clipPath id="vaultChamberClip">
              <rect x="42" y="54" width="102" height="124" rx="6" />
            </clipPath>
          </defs>

          <!-- Subtle Stage Floor Line -->
          <line x1="16" y1="190" x2="404" y2="190" stroke="rgba(148, 163, 184, 0.22)" stroke-width="2" stroke-linecap="round" />

          <!-- 1. Vault Body (Left at x=25, y=30, width=135, height=160) -->
          <g class="svg-vault-body">
            <!-- Outer Steel Frame -->
            <rect
              x="25"
              y="30"
              width="135"
              height="160"
              rx="10"
              fill="url(#vaultSteelGrad)"
              [attr.stroke]="isDoorOpen() || vaultPhase() === 'unlocking' ? '#10B981' : '#334155'"
              stroke-width="3" />

            <!-- Left Side Hinges -->
            <rect x="20" y="56" width="6" height="22" rx="2" fill="#64748B" />
            <rect x="20" y="142" width="6" height="22" rx="2" fill="#64748B" />

            <!-- Top Vault Header: LED + Serial -->
            <circle
              cx="40"
              cy="42"
              r="4"
              [attr.fill]="vaultPhase() === 'unlocking' || vaultPhase() === 'entering' || vaultPhase() === 'pouring' ? '#10B981' : '#EF4444'" />
            <text x="50" y="45" fill="#94A3B8" font-size="8.5" font-weight="800" letter-spacing="0.8">
              VAULT-0{{ jarId() % 9 + 1 }}
            </text>

            <!-- Inner Vault Chamber (x=42..144, y=54..178) -->
            <rect x="42" y="54" width="102" height="124" rx="6" fill="#090D16" stroke="#334155" stroke-width="2" />
            <rect x="42" y="54" width="102" height="124" rx="6" fill="url(#vaultInnerShadow)" pointer-events="none" />

            <!-- Shelf Lines -->
            <line x1="46" y1="95" x2="140" y2="95" stroke="rgba(148, 163, 184, 0.1)" stroke-width="1" />
            <line x1="46" y1="136" x2="140" y2="136" stroke="rgba(148, 163, 184, 0.1)" stroke-width="1" />

            <!-- Matter.js Physics Banknotes & Gold Bars -->
            <g clip-path="url(#vaultChamberClip)">
              @for (a of renderedAssets(); track a.id) {
                <g [attr.transform]="'translate(' + a.x + ',' + a.y + ') rotate(' + a.angleDeg + ')'">
                  @if (a.kind === 'coin') {
                    <circle
                      cx="0"
                      cy="0"
                      [attr.r]="a.w / 2"
                      fill="url(#vaultCoinGrad)"
                      stroke="#92400E"
                      stroke-width="0.9" />
                  } @else if (a.kind === 'gold') {
                    <rect
                      [attr.x]="-a.w / 2"
                      [attr.y]="-a.h / 2"
                      [attr.width]="a.w"
                      [attr.height]="a.h"
                      rx="2.5"
                      fill="url(#goldBarGrad)"
                      stroke="#78350F"
                      stroke-width="1" />
                  } @else {
                    <rect
                      [attr.x]="-a.w / 2"
                      [attr.y]="-a.h / 2"
                      [attr.width]="a.w"
                      [attr.height]="a.h"
                      rx="2"
                      [attr.fill]="a.isPartner ? '#475569' : '#10B981'"
                      [attr.stroke]="a.isPartner ? '#1E293B' : '#065F46'"
                      stroke-width="1" />
                    <rect
                      x="-2.5"
                      [attr.y]="-a.h / 2 + 0.5"
                      width="5"
                      [attr.height]="a.h - 1"
                      fill="rgba(248, 250, 252, 0.85)" />
                  }
                </g>
              }
            </g>
          </g>

          <!-- 2. Hinged Steel Vault Door (pivot at x=25, y=110) -->
          <g class="svg-vault-door vault-door" [class.open]="isDoorOpen()">
            <rect x="25" y="30" width="135" height="160" rx="10" fill="url(#vaultDoorGrad)" stroke="#475569" stroke-width="2.5" />
            <!-- Door Rivets -->
            <circle cx="35" cy="40" r="2.5" fill="#64748B" />
            <circle cx="150" cy="40" r="2.5" fill="#64748B" />
            <circle cx="35" cy="180" r="2.5" fill="#64748B" />
            <circle cx="150" cy="180" r="2.5" fill="#64748B" />

            <!-- Locking Bolts -->
            <g class="svg-vault-bolts" [class.retracted]="vaultPhase() !== 'idle' && vaultPhase() !== 'locking'">
              <rect x="156" y="54" width="7" height="14" rx="2" fill="#CBD5E1" />
              <rect x="156" y="103" width="7" height="14" rx="2" fill="#CBD5E1" />
              <rect x="156" y="152" width="7" height="14" rx="2" fill="#CBD5E1" />
            </g>

            <!-- Combination Wheel -->
            <g class="svg-vault-wheel" [class.spin-open]="vaultPhase() === 'unlocking'" [class.spin-close]="vaultPhase() === 'locking'">
              <circle cx="92" cy="106" r="22" fill="#0F172A" stroke="#64748B" stroke-width="3" />
              <circle cx="92" cy="106" r="8" fill="#334155" stroke="#94A3B8" stroke-width="1.8" />
              <line x1="92" y1="84" x2="92" y2="98" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round" />
              <line x1="92" y1="114" x2="92" y2="128" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round" />
              <line x1="70" y1="106" x2="84" y2="106" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round" />
              <line x1="100" y1="106" x2="114" y2="106" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round" />
            </g>

            <!-- Progress Pill on Door -->
            <rect x="70" y="138" width="44" height="16" rx="8" fill="rgba(15, 23, 42, 0.8)" />
            <text x="92" y="149" text-anchor="middle" fill="#E2E8F0" font-size="9.5" font-weight="800">
              {{ progressPct() | number:'1.0-0' }}%
            </text>
          </g>

          <!-- 3. Secret Agent + Black Briefcase (enters from x=440 to x=175) -->
          @if (vaultPhase() === 'entering' || vaultPhase() === 'pouring' || vaultPhase() === 'exiting') {
            <g
              class="svg-agent-pos"
              [class.entering]="vaultPhase() === 'entering'"
              [class.pouring]="vaultPhase() === 'pouring'"
              [class.exiting]="vaultPhase() === 'exiting'">
              <g class="svg-agent-flip">
                <g class="svg-agent-bob">
                  <!-- Left Leg (hip pivot at 0, 150) -->
                  <g class="svg-leg left">
                    <rect x="-5" y="150" width="8.5" height="34" rx="4" fill="#0F172A" stroke="#334155" stroke-width="1" />
                    <rect x="-10" y="182" width="14" height="6" rx="3" fill="#020617" />
                  </g>
                  <!-- Right Leg (hip pivot at 0, 150) -->
                  <g class="svg-leg right">
                    <rect x="2" y="150" width="8.5" height="34" rx="4" fill="#1E293B" stroke="#475569" stroke-width="1" />
                    <rect x="-3" y="182" width="14" height="6" rx="3" fill="#020617" />
                  </g>

                  <!-- Head & Sunglasses -->
                  <circle cx="0" cy="92" r="11" fill="#0F172A" stroke="#334155" stroke-width="1.2" />
                  <rect x="-11" y="89" width="12" height="4.2" rx="1.5" fill="#38BDF8" opacity="0.9" />

                  <!-- Suit Torso & Tie -->
                  <path d="M -14 106 Q 0 102 14 106 L 16 152 L -16 152 Z" fill="#0F172A" stroke="#334155" stroke-width="1.2" />
                  <polygon points="0,105 -3.5,114 0,130 3.5,114" fill="#E2E8F0" />

                  <!-- Arm + Black Briefcase (shoulder pivot at 0, 112) -->
                  <g class="arm-and-briefcase">
                    <path d="M 0 112 L -20 146" stroke="#0F172A" stroke-width="7" stroke-linecap="round" />
                    <g class="briefcase-body" transform="translate(-26, 152)">
                      <path d="M -6 -6 L -6 -10 L 6 -10 L 6 -6" fill="none" stroke="#94A3B8" stroke-width="2" />
                      <rect x="-15" y="-6" width="30" height="20" rx="3" fill="#090D16" stroke="#475569" stroke-width="1.4" />
                      <rect class="briefcase-lid" x="-15" y="-6" width="30" height="8" rx="2.5" fill="#1E293B" stroke="#64748B" stroke-width="1.2" />
                      <rect x="-3" y="0" width="6" height="3" rx="1" fill="#FBBF24" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          }

          <!-- 4. Floating Deposit Badge (+฿...) -->
          @if (depositBanner(); as banner) {
            <g class="svg-float-badge">
              <rect x="64" y="12" width="128" height="22" rx="11" fill="#10B981" />
              <text x="128" y="26.5" text-anchor="middle" fill="#FFFFFF" font-size="10.5" font-weight="800">
                {{ banner.name }} +{{ banner.amount | number:'1.0-0' }} ฿
              </text>
            </g>
          }
        </svg>
      </div>

      <!-- Footer: Amounts & Test Button -->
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
          <span>เล่นฉากฝากเงินเข้าเซฟ</span>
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

  vaultPhase = signal<VaultPhase>('idle');
  isDoorOpen = signal<boolean>(false);
  depositBanner = signal<{ amount: number; name: string } | null>(null);
  renderedAssets = signal<RenderedVaultAsset[]>([]);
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

  // Chamber bounds in SVG viewBox coordinates: x=42..144, y=54..178
  private readonly chamberMinX = 44;
  private readonly chamberMaxX = 142;
  private readonly chamberMinY = 54;
  private readonly chamberMaxY = 176;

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
    const tier = amount >= 10000 ? 4 : amount >= 1000 ? 3 : amount >= 100 ? 2 : 1;

    // 1. (0.0s - 0.8s) Unlock wheel, green LED, retract bolts, swing door open
    this.vaultPhase.set('unlocking');
    this.playVaultLockSound();
    this.animTimers.push(
      setTimeout(() => {
        this.isDoorOpen.set(true);
      }, 220)
    );

    // 2. (0.7s - 1.7s) Agent walks in from x=440 to x=175
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('entering');
      }, 700)
    );

    // 3. (1.7s - 2.6s) Lift arm, tilt briefcase, open lid, pour dynamic cash/gold by tier
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('pouring');
        this.depositBanner.set({ amount, name: depositorName });
        this.dropVaultAssetsByTier(tier, isPartner, isReplay);
        this.playCashDropSound(tier);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(tier >= 3 ? 45 : 30);
        }
      }, 1700)
    );

    // 4. (2.6s - 3.5s) Lower arm, close briefcase, flip around & walk back to x=440
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('exiting');
        this.depositBanner.set(null);
      }, 2600)
    );

    // 5. (3.5s - 4.2s) Close steel door & lock combination wheel
    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('locking');
        this.isDoorOpen.set(false);
        this.playVaultLockSound();
      }, 3500)
    );

    this.animTimers.push(
      setTimeout(() => {
        this.vaultPhase.set('idle');
      }, 4200)
    );
  }

  private clearAnimTimers(): void {
    for (const t of this.animTimers) {
      clearTimeout(t);
    }
    this.animTimers = [];
  }

  private initPhysics(): void {
    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 1 }
    });
    this.engine = engine;

    const wallOpts: Matter.IChamferableBodyDefinition = {
      isStatic: true,
      restitution: 0.25,
      friction: 0.55
    };

    const chamberW = this.chamberMaxX - this.chamberMinX;
    const chamberMidX = (this.chamberMinX + this.chamberMaxX) / 2;
    const chamberMidY = (this.chamberMinY + this.chamberMaxY) / 2;
    const chamberH = this.chamberMaxY - this.chamberMinY;

    const walls = [
      Matter.Bodies.rectangle(chamberMidX, this.chamberMaxY + 4, chamberW + 10, 10, wallOpts),
      Matter.Bodies.rectangle(this.chamberMinX - 4, chamberMidY, 10, chamberH + 40, wallOpts),
      Matter.Bodies.rectangle(this.chamberMaxX + 4, chamberMidY, 10, chamberH + 40, wallOpts)
    ];
    Matter.Composite.add(engine.world, walls);

    const amount = Number(this.currentAmount() || 0);
    const target = Math.max(1, Number(this.targetAmount() || 1));
    this.prevAmount = amount;
    this.rebuildVaultAssets(amount, target, this.logs() || []);
    this.initialized = true;

    const step = () => {
      if (!this.engine) return;
      Matter.Engine.update(this.engine, 1000 / 60);

      const bodies = Matter.Composite.allBodies(this.engine.world);
      const nextList: RenderedVaultAsset[] = [];
      for (const b of bodies) {
        if (b.isStatic) continue;
        const meta = this.assetMap.get(b.id);
        if (!meta) continue;
        nextList.push({
          id: b.id,
          x: Number(b.position.x.toFixed(1)),
          y: Number(b.position.y.toFixed(1)),
          angleDeg: Number(((b.angle * 180) / Math.PI).toFixed(1)),
          kind: meta.kind,
          isPartner: meta.isPartner,
          w: meta.w,
          h: meta.h
        });
      }
      this.renderedAssets.set(nextList);
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private rebuildVaultAssets(amount: number, target: number, logs: SavingJarLog[]): void {
    if (!this.engine) return;
    const dynamicBodies = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    for (const b of dynamicBodies) {
      Matter.Composite.remove(this.engine.world, b);
      this.assetMap.delete(b.id);
    }
    if (amount <= 0) return;

    const percent = Math.min(100, Math.max(0, (amount / Math.max(1, target)) * 100));
    const byPercent = Math.round((percent / 100) * 45);
    const byAmountFloor = Math.max(1, Math.ceil(amount / 500));
    const count = Math.min(45, Math.max(byPercent, byAmountFloor));

    for (let i = 0; i < count; i++) {
      const logEntry = logs[i % Math.max(1, logs.length)];
      const isPartner = Boolean(this.partnerUsername() && logEntry?.username === this.partnerUsername());
      const kind: 'coin' | 'note' | 'gold' = i % 5 === 0 ? 'gold' : i % 4 === 1 ? 'coin' : 'note';
      this.spawnAsset(54 + Math.random() * 78, 72 + Math.random() * 88, kind, isPartner);
    }
  }

  private dropVaultAssetsByTier(tier: 1 | 2 | 3 | 4, isPartner: boolean, isReplay: boolean): void {
    if (!this.engine) return;
    const randInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

    const itemsToSpawn: ('coin' | 'note' | 'gold')[] = [];
    if (tier === 1) {
      const coins = randInt(3, 6);
      for (let i = 0; i < coins; i++) itemsToSpawn.push('coin');
    } else if (tier === 2) {
      const total = randInt(5, 8);
      for (let i = 0; i < total; i++) itemsToSpawn.push(i % 2 === 0 ? 'note' : 'coin');
    } else if (tier === 3) {
      const notes = randInt(10, 15);
      for (let i = 0; i < notes; i++) itemsToSpawn.push('note');
    } else {
      const notes = randInt(18, 25);
      const golds = randInt(2, 4);
      for (let i = 0; i < notes; i++) itemsToSpawn.push('note');
      for (let i = 0; i < golds; i++) itemsToSpawn.push('gold');
    }

    const existing = Matter.Composite.allBodies(this.engine.world).filter(b => !b.isStatic);
    const maxCap = 45;
    if (existing.length + itemsToSpawn.length > maxCap) {
      const removeCount = Math.min(existing.length, existing.length + itemsToSpawn.length - maxCap);
      for (let i = 0; i < removeCount; i++) {
        Matter.Composite.remove(this.engine.world, existing[i]);
        this.assetMap.delete(existing[i].id);
      }
    }

    // Spawn from briefcase mouth (x≈112..126, y≈84) into vault chamber
    itemsToSpawn.forEach((kind, idx) => {
      const delayMs = tier >= 3 ? idx * 24 : idx * 35;
      this.animTimers.push(
        setTimeout(() => {
          if (!this.engine) return;
          const x = 112 + (Math.random() - 0.5) * 22;
          const y = 84 - (idx % 3) * 6;
          const body = this.spawnAsset(x, y, kind, isPartner && !isReplay ? true : isPartner);
          if (body) {
            Matter.Body.setVelocity(body, { x: -1.5 - Math.random() * 1.5, y: 0.7 });
          }
        }, delayMs)
      );
    });
  }

  private spawnAsset(x: number, y: number, kind: 'coin' | 'note' | 'gold', isPartner: boolean): Matter.Body | null {
    if (!this.engine) return null;
    if (kind === 'coin') {
      const r = 4.6;
      const body = Matter.Bodies.circle(x, y, r, {
        restitution: 0.45,
        friction: 0.35,
        density: 0.0022
      });
      this.assetMap.set(body.id, { kind, isPartner, w: r * 2, h: r * 2 });
      Matter.Composite.add(this.engine.world, body);
      return body;
    }

    const w = kind === 'gold' ? 19 : 24;
    const h = kind === 'gold' ? 9 : 10;
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      restitution: 0.25,
      friction: 0.55,
      density: kind === 'gold' ? 0.0032 : 0.0018,
      chamfer: { radius: 2 }
    });
    this.assetMap.set(body.id, { kind, isPartner, w, h });
    Matter.Composite.add(this.engine.world, body);
    return body;
  }

  shakeVault(): void {
    if (!this.engine) return;
    const bodies = Matter.Composite.allBodies(this.engine.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      Matter.Body.applyForce(b, b.position, {
        x: (Math.random() - 0.5) * 0.008,
        y: -0.012 - Math.random() * 0.008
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

  private playCashDropSound(tier: 1 | 2 | 3 | 4): void {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs =
      tier === 4
        ? [1046, 1318, 1568, 2093, 2637]
        : tier === 3
          ? [1174, 1480, 1760, 2217]
          : tier === 2
            ? [1318, 1760, 2093]
            : [1568, 2093];
    const peakGain = tier === 4 ? 0.095 : tier === 3 ? 0.075 : tier === 2 ? 0.055 : 0.04;

    freqs.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tier >= 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(peakGain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }
}
