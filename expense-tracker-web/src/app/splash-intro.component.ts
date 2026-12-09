import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-splash-intro',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (visible()) {
      <div
        class="splash-overlay"
        [class.leaving]="leaving()"
        (click)="dismiss()"
        role="status"
        aria-label="กำลังเข้าสู่ Spendly Emerald">
        <div class="splash-glow" aria-hidden="true"></div>

        <div class="splash-center">
          <div class="splash-logo-wrap">
            <div class="splash-logo-ring" aria-hidden="true"></div>
            <div class="splash-logo-badge">
              <svg viewBox="0 0 48 48" width="44" height="44" fill="none" aria-hidden="true">
                <rect x="4" y="4" width="40" height="40" rx="14" fill="url(#emGrad)" />
                <path d="M24 12v24M19 17.5c0-2 2.2-3.5 5-3.5s5 1.3 5 3.2c0 2.2-2.2 3.3-5 3.8-2.8.5-5 1.6-5 3.8 0 2.1 2.2 3.7 5 3.7s5-1.5 5-3.6"
                      stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" />
                <defs>
                  <linearGradient id="emGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stop-color="#34D399" />
                    <stop offset="100%" stop-color="#059669" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
          </div>

          <h1 class="splash-brand">
            <span class="splash-brand-text">Spendly Emerald</span>
          </h1>
          <p class="splash-tagline">Smart AI Personal Finance</p>
        </div>

        <div class="splash-skip">แตะหน้าจอเพื่อเข้าสู่แอป</div>
      </div>
    }
  `,
  styles: [`
    .splash-overlay {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      cursor: pointer;
      user-select: none;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
      background:
        radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.28), transparent 58%),
        linear-gradient(155deg, #062825 0%, #0D4A42 52%, #062825 100%);
      opacity: 1;
      transition: opacity 0.36s ease, transform 0.36s ease;
    }

    .splash-overlay.leaving {
      opacity: 0;
      transform: scale(1.03);
      pointer-events: none;
    }

    .splash-glow {
      position: absolute;
      width: 260px;
      height: 260px;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(16, 185, 129, 0.38) 0%, rgba(16, 185, 129, 0) 70%);
      filter: blur(18px);
      animation: splashPulse 1.6s ease-in-out infinite alternate;
      pointer-events: none;
    }

    .splash-center {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding: 0 20px;
      max-width: 100%;
      animation: splashPopIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .splash-logo-wrap {
      position: relative;
      width: 84px;
      height: 84px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 16px;
    }

    .splash-logo-ring {
      position: absolute;
      inset: -6px;
      border-radius: 28px;
      border: 1.5px solid rgba(52, 211, 153, 0.45);
      animation: splashRingExpand 1.2s ease-out both;
    }

    .splash-logo-badge {
      position: relative;
      width: 78px;
      height: 78px;
      border-radius: 24px;
      background: rgba(6, 40, 37, 0.85);
      border: 1px solid rgba(52, 211, 153, 0.5);
      box-shadow: 0 14px 34px rgba(16, 185, 129, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .splash-logo-badge::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(110deg, transparent 30%, rgba(255, 255, 255, 0.35) 50%, transparent 70%);
      transform: translateX(-120%);
      animation: splashSweep 1.15s ease-out 0.18s both;
    }

    .splash-brand {
      margin: 0;
      font-size: clamp(24px, 6vw, 32px);
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.15;
    }

    .splash-brand-text {
      background: linear-gradient(90deg, #ECFDF5 0%, #6EE7B7 45%, #FFFFFF 65%, #34D399 100%);
      background-size: 200% auto;
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      animation: splashTextShine 1.3s ease-out both;
    }

    .splash-tagline {
      margin: 6px 0 0;
      font-size: 13px;
      font-weight: 500;
      color: rgba(209, 250, 229, 0.82);
      letter-spacing: 0.04em;
    }

    .splash-skip {
      position: absolute;
      bottom: max(22px, env(safe-area-inset-bottom));
      font-size: 11.5px;
      color: rgba(167, 243, 208, 0.65);
      letter-spacing: 0.02em;
    }

    @keyframes splashPopIn {
      from { opacity: 0; transform: translateY(10px) scale(0.92); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes splashRingExpand {
      from { opacity: 0; transform: scale(0.8); }
      to { opacity: 1; transform: scale(1); }
    }

    @keyframes splashSweep {
      to { transform: translateX(140%); }
    }

    @keyframes splashTextShine {
      from { background-position: 100% center; }
      to { background-position: 0% center; }
    }

    @keyframes splashPulse {
      from { transform: scale(0.94); opacity: 0.75; }
      to { transform: scale(1.06); opacity: 1; }
    }

    @media (prefers-reduced-motion: reduce) {
      .splash-overlay,
      .splash-glow,
      .splash-center,
      .splash-logo-ring,
      .splash-logo-badge::after,
      .splash-brand-text {
        animation: none !important;
        transition: opacity 0.15s ease !important;
      }
    }
  `]
})
export class SplashIntroComponent implements OnInit, OnDestroy {
  visible = signal<boolean>(true);
  leaving = signal<boolean>(false);

  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 450 : 1250;

    this.leaveTimer = setTimeout(() => this.startLeave(), holdMs);
  }

  dismiss(): void {
    if (this.leaving()) return;
    if (this.leaveTimer !== null) {
      clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
    this.startLeave();
  }

  private startLeave(): void {
    this.leaving.set(true);
    this.hideTimer = setTimeout(() => {
      this.visible.set(false);
    }, 360);
  }

  ngOnDestroy(): void {
    if (this.leaveTimer !== null) {
      clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }
}
