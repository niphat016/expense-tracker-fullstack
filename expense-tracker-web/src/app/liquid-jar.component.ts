import { Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-liquid-jar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="liquid-jar-shell">
      <div class="liquid-jar-frame">
        <svg viewBox="0 0 180 190" class="liquid-jar-svg" role="img" [attr.aria-label]="'ความคืบหน้ากระปุกออมสิน ' + (progressPct() | number:'1.0-0') + '%'">
          <defs>
            <linearGradient [attr.id]="gradId()" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.92" />
              <stop offset="50%" stop-color="#818CF8" stop-opacity="0.92" />
              <stop offset="100%" stop-color="#EC4899" stop-opacity="0.95" />
            </linearGradient>
            <linearGradient [attr.id]="gradBackId()" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0EA5E9" stop-opacity="0.45" />
              <stop offset="100%" stop-color="#DB2777" stop-opacity="0.45" />
            </linearGradient>
            <linearGradient [attr.id]="lidId()" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="rgba(226, 232, 240, 0.25)" />
              <stop offset="50%" stop-color="rgba(255, 255, 255, 0.48)" />
              <stop offset="100%" stop-color="rgba(148, 163, 184, 0.22)" />
            </linearGradient>
            <clipPath [attr.id]="clipId()">
              <path d="M 52 28 L 128 28 Q 134 38 148 48 Q 154 53 154 64 L 154 158 Q 154 174 136 174 L 44 174 Q 26 174 26 158 L 26 64 Q 26 53 32 48 Q 46 38 52 28 Z" />
            </clipPath>
          </defs>

          <!-- Translucent Glass Lid -->
          <rect x="46" y="12" width="88" height="14" rx="6" [attr.fill]="'url(#' + lidId() + ')'" stroke="rgba(226, 232, 240, 0.55)" stroke-width="1.2" />

          <!-- Jar Interior Backdrop -->
          <path
            d="M 52 28 L 128 28 Q 134 38 148 48 Q 154 53 154 64 L 154 158 Q 154 174 136 174 L 44 174 Q 26 174 26 158 L 26 64 Q 26 53 32 48 Q 46 38 52 28 Z"
            fill="rgba(15, 23, 42, 0.42)" />

          <!-- Clipped Liquid Waves & Bubbles -->
          <g [attr.clip-path]="'url(#' + clipId() + ')'">
            <g class="liquid-level-group" [style.transform]="'translateY(' + liquidTranslateY() + 'px)'">
              <!-- Back Wave -->
              <path
                class="liquid-wave-back"
                [attr.fill]="'url(#' + gradBackId() + ')'"
                d="M 0 12 Q 22 4 45 12 T 90 12 T 135 12 T 180 12 T 225 12 T 270 12 T 315 12 T 360 12 L 360 190 L 0 190 Z" />
              <!-- Front Wave -->
              <path
                class="liquid-wave-front"
                [attr.fill]="'url(#' + gradId() + ')'"
                d="M 0 14 Q 22 22 45 14 T 90 14 T 135 14 T 180 14 T 225 14 T 270 14 T 315 14 T 360 14 L 360 190 L 0 190 Z" />
            </g>

            @if (progressPct() > 4) {
              <circle class="jar-bubble b1" cx="56" cy="164" r="3" />
              <circle class="jar-bubble b2" cx="92" cy="168" r="2.2" />
              <circle class="jar-bubble b3" cx="122" cy="162" r="3.4" />
              <circle class="jar-bubble b4" cx="74" cy="166" r="2" />
              <circle class="jar-bubble b5" cx="108" cy="165" r="2.6" />
            }
          </g>

          <!-- Glass Highlights & Glowing Rim -->
          <path
            d="M 52 28 L 128 28 Q 134 38 148 48 Q 154 53 154 64 L 154 158 Q 154 174 136 174 L 44 174 Q 26 174 26 158 L 26 64 Q 26 53 32 48 Q 46 38 52 28 Z"
            fill="none"
            stroke="rgba(148, 163, 184, 0.45)"
            stroke-width="1.8" />
          <line x1="36" y1="66" x2="36" y2="152" stroke="rgba(255, 255, 255, 0.28)" stroke-width="2.5" stroke-linecap="round" />
          <line x1="144" y1="74" x2="144" y2="146" stroke="rgba(255, 255, 255, 0.14)" stroke-width="1.5" stroke-linecap="round" />
        </svg>

        <div class="liquid-jar-center-pct">{{ progressPct() | number:'1.0-0' }}%</div>
      </div>

      <div class="liquid-jar-amounts">
        <span class="current">{{ currentAmount() | number:'1.0-0' }}</span>
        <span class="sep">/</span>
        <span class="target">{{ targetAmount() | number:'1.0-0' }} ฿</span>
      </div>
    </div>
  `
})
export class LiquidJarComponent {
  jarId = input<number>(0);
  currentAmount = input<number>(0);
  targetAmount = input<number>(1000);

  progressPct = computed(() => {
    const t = Math.max(1, Number(this.targetAmount() || 1));
    return Math.min(100, Math.max(0, (Number(this.currentAmount() || 0) / t) * 100));
  });

  // Jar liquid height spans y=36 (100%) to y=174 (0%)
  liquidTranslateY = computed(() => {
    const pct = this.progressPct() / 100;
    return Number((174 - pct * 138).toFixed(1));
  });

  gradId = computed(() => `jarLiqGrad-${this.jarId()}`);
  gradBackId = computed(() => `jarLiqBack-${this.jarId()}`);
  lidId = computed(() => `jarLidGrad-${this.jarId()}`);
  clipId = computed(() => `jarBodyClip-${this.jarId()}`);
}
