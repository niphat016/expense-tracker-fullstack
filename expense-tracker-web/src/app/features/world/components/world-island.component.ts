import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { LucideAngularModule } from 'lucide-angular';
import { WorldRegion } from '../models/world.models';

interface RegionPin {
  code: string;
  x: number;
  y: number;
  emoji: string;
}

@Component({
  selector: 'app-world-island',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <section class="space-y-4" aria-label="แผนที่เกาะมรกตแบบโต้ตอบได้">
      <!-- Interactive SVG Island Canvas -->
      <div class="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-b from-[#062825] via-[#0B3B35] to-[#081A24] shadow-2xl">
        <!-- Top Map Controls -->
        <div class="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <div class="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-slate-950/75 backdrop-blur-md border border-emerald-500/30 px-3 py-1.5 text-xs text-emerald-200">
            <lucide-icon name="compass" class="w-3.5 h-3.5 text-emerald-400" />
            <span>ลากเพื่อเลื่อน • แตะโซนเพื่อสำรวจ</span>
          </div>
          <div class="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              (click)="zoomIn()"
              aria-label="ซูมเข้า"
              class="w-8 h-8 rounded-full bg-slate-950/80 border border-slate-700/80 text-slate-200 hover:border-emerald-400 flex items-center justify-center text-sm font-bold transition">
              +
            </button>
            <button
              type="button"
              (click)="zoomOut()"
              aria-label="ซูมออก"
              class="w-8 h-8 rounded-full bg-slate-950/80 border border-slate-700/80 text-slate-200 hover:border-emerald-400 flex items-center justify-center text-sm font-bold transition">
              −
            </button>
            <button
              type="button"
              (click)="resetView()"
              aria-label="รีเซ็ตมุมมอง"
              class="px-2.5 h-8 rounded-full bg-slate-950/80 border border-slate-700/80 text-slate-200 hover:border-emerald-400 text-[11px] font-medium transition">
              รีเซ็ต
            </button>
          </div>
        </div>

        <!-- Pan & Zoom Viewport -->
        <div
          class="relative h-[320px] sm:h-[380px] w-full touch-none select-none cursor-grab active:cursor-grabbing"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp()"
          (pointercancel)="onPointerUp()">
          <svg
            viewBox="0 0 800 520"
            class="w-full h-full transition-transform duration-150 ease-out"
            [style.transform]="'translate(' + panX() + 'px,' + panY() + 'px) scale(' + zoom() + ')'"
            role="img"
            aria-label="เกาะลอยฟ้า Spendly World">
            <defs>
              <radialGradient id="skyGlow" cx="50%" cy="35%" r="60%">
                <stop offset="0%" stop-color="#10B981" stop-opacity="0.28" />
                <stop offset="65%" stop-color="#0D4A42" stop-opacity="0.12" />
                <stop offset="100%" stop-color="#062825" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="islandBase" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#1E6B52" />
                <stop offset="55%" stop-color="#0D4A42" />
                <stop offset="100%" stop-color="#062825" />
              </linearGradient>
              <linearGradient id="islandRock" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#2D4B46" />
                <stop offset="100%" stop-color="#0F2024" />
              </linearGradient>
              <linearGradient id="crystalWater" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#10B981" stop-opacity="0.65" />
              </linearGradient>
            </defs>

            <!-- Atmosphere & Clouds -->
            <rect x="0" y="0" width="800" height="520" fill="url(#skyGlow)" />
            <g class="world-cloud opacity-35">
              <ellipse cx="145" cy="92" rx="56" ry="18" fill="#E2F8F3" />
              <ellipse cx="178" cy="86" rx="34" ry="14" fill="#E2F8F3" />
              <ellipse cx="645" cy="112" rx="64" ry="18" fill="#E2F8F3" />
              <ellipse cx="615" cy="105" rx="35" ry="14" fill="#E2F8F3" />
            </g>

            <!-- Floating Island Cliff Underside -->
            <path d="M120,285 Q400,470 680,285 L620,365 Q400,495 185,365 Z" fill="url(#islandRock)" opacity="0.95" />
            <path d="M105,275 Q220,165 405,175 Q595,165 695,275 Q560,365 400,365 Q235,365 105,275 Z" fill="url(#islandBase)" stroke="#34D399" stroke-opacity="0.35" stroke-width="2" />

            <!-- Crystal Lake & River -->
            <ellipse cx="375" cy="295" rx="74" ry="34" fill="url(#crystalWater)" />
            <path d="M408,212 Q420,248 395,275" stroke="#7DD3FC" stroke-width="10" stroke-linecap="round" fill="none" opacity="0.7" />

            <!-- Connecting Paths & Bridges -->
            <path d="M235,260 Q305,245 365,220 Q455,205 535,235 Q585,270 540,310 Q455,335 375,300 Q290,325 220,295 Z"
              fill="none" stroke="#F4C76A" stroke-width="3" stroke-dasharray="6 6" opacity="0.55" />

            <!-- Future Floating Satellite Island -->
            <g transform="translate(650, 128)">
              <path d="M-45,14 Q0,48 45,14 L30,30 Q0,52 -30,30 Z" fill="#1E293B" />
              <ellipse cx="0" cy="10" rx="48" ry="20" fill="#134E4A" stroke="#F4C76A" stroke-opacity="0.6" stroke-width="1.5" />
            </g>

            <!-- Interactive Region Pins -->
            @for (region of regions; track region.code) {
              @if (getPin(region.code); as pin) {
                <g
                  [attr.transform]="'translate(' + pin.x + ',' + pin.y + ')'"
                  class="cursor-pointer group"
                  (click)="onPinClick($event, region.code)"
                  role="button"
                  [attr.aria-label]="region.nameTh + (region.isUnlocked ? ' (ปลดล็อกแล้ว)' : ' (ล็อกอยู่)')">
                  <!-- Selection Ring -->
                  @if (selectedCode === region.code) {
                    <circle r="30" fill="none" stroke="#F4C76A" stroke-width="2.5" stroke-dasharray="4 3" />
                  }
                  <circle
                    r="23"
                    [attr.fill]="region.isUnlocked ? region.themeColor : '#1E293B'"
                    [attr.fill-opacity]="region.isUnlocked ? '0.92' : '0.88'"
                    [attr.stroke]="selectedCode === region.code ? '#FFF9ED' : (region.isUnlocked ? '#A7F3D0' : '#475569')"
                    stroke-width="2.2" />
                  <text y="6" text-anchor="middle" font-size="18">
                    {{ region.isUnlocked ? pin.emoji : '🔒' }}
                  </text>
                  <rect x="-56" y="27" width="112" height="20" rx="8" fill="#020617" fill-opacity="0.82" />
                  <text y="41" text-anchor="middle" font-size="10.5" font-weight="600" [attr.fill]="region.isUnlocked ? '#ECFDF5' : '#94A3B8'">
                    {{ region.nameTh }}
                  </text>
                </g>
              }
            }
          </svg>
        </div>
      </div>

      <!-- Accessible Region Quick-Select Strip (Keyboard & Screen-Reader Friendly) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2" role="list" aria-label="รายชื่อโซนทั้งหมดบนเกาะ">
        @for (region of regions; track region.code) {
          <button
            type="button"
            (click)="selectRegion.emit(region.code)"
            class="text-left rounded-2xl p-3 border transition active:scale-[0.98]"
            [ngClass]="selectedCode === region.code
              ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-lg shadow-emerald-500/15'
              : (region.isUnlocked
                  ? 'bg-slate-900/75 border-slate-700/70 text-slate-200 hover:border-emerald-500/40'
                  : 'bg-slate-950/60 border-slate-800/70 text-slate-400')">
            <div class="flex items-center justify-between gap-1.5">
              <span class="text-sm font-semibold truncate">{{ region.nameTh }}</span>
              <span class="text-xs">{{ region.isUnlocked ? (region.isVisited ? '✨' : '🆕') : '🔒' }}</span>
            </div>
            <p class="text-[11px] mt-1 truncate opacity-75">
              {{ region.isUnlocked ? ('แลนด์มาร์ก ' + region.landmarks.length + ' แห่ง') : region.unlockRequirementTh }}
            </p>
          </button>
        }
      </div>

      <!-- Selected Region Detail & Evolving Landmarks -->
      @if (selectedRegion; as region) {
        <div class="rounded-3xl border border-slate-700/70 bg-slate-900/85 p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="inline-block w-3 h-3 rounded-full" [style.backgroundColor]="region.themeColor"></span>
                <h3 class="text-lg font-bold text-white">{{ region.nameTh }}</h3>
                <span class="text-xs px-2.5 py-0.5 rounded-full border"
                  [ngClass]="region.isUnlocked ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'">
                  {{ region.isUnlocked ? 'ปลดล็อกแล้ว' : 'ยังไม่ปลดล็อก' }}
                </span>
              </div>
              <p class="text-sm text-slate-300 mt-1">{{ region.descriptionTh }}</p>
            </div>
            @if (!region.isUnlocked) {
              <div class="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200">
                เงื่อนไขปลดล็อก: {{ region.unlockRequirementTh }}
              </div>
            }
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            @for (lm of region.landmarks; track lm.code) {
              <div class="rounded-2xl bg-slate-950/75 border border-slate-800 p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <h4 class="font-semibold text-emerald-300 text-sm">{{ lm.nameTh }}</h4>
                  <span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    ขั้น {{ lm.stage }}/{{ lm.maxStage }}
                  </span>
                </div>
                <p class="text-xs text-slate-400">{{ lm.descriptionTh }}</p>
                <div class="space-y-1">
                  <div class="flex items-center justify-between text-[11px] text-slate-300">
                    <span>{{ lm.stageLabelTh }}</span>
                    <span class="text-emerald-400 font-medium">{{ lm.linkedMetricTh }}</span>
                  </div>
                  <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500"
                      [style.width.%]="lm.progressPercent"></div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    @media (prefers-reduced-motion: no-preference) {
      .world-cloud {
        animation: floatCloud 18s ease-in-out infinite alternate;
      }
      @keyframes floatCloud {
        from { transform: translateX(-10px); }
        to { transform: translateX(14px); }
      }
    }
  `]
})
export class WorldIslandComponent {
  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Output() selectRegion = new EventEmitter<string>();

  readonly zoom = signal(1);
  readonly panX = signal(0);
  readonly panY = signal(0);

  private dragging = false;
  private startX = 0;
  private startY = 0;
  private basePanX = 0;
  private basePanY = 0;

  private readonly pins: Record<string, RegionPin> = {
    'emerald-village': { code: 'emerald-village', x: 235, y: 255, emoji: '🏡' },
    'savings-forest': { code: 'savings-forest', x: 350, y: 215, emoji: '🌳' },
    'crystal-lake': { code: 'crystal-lake', x: 380, y: 300, emoji: '💎' },
    'achievement-mountain': { code: 'achievement-mountain', x: 485, y: 205, emoji: '⛰️' },
    'dream-district': { code: 'dream-district', x: 565, y: 255, emoji: '🕰️' },
    'adventure-harbor': { code: 'adventure-harbor', x: 530, y: 325, emoji: '⚓' },
    'collectors-garden': { code: 'collectors-garden', x: 230, y: 315, emoji: '🌺' },
    'future-expansion': { code: 'future-expansion', x: 650, y: 122, emoji: '✨' }
  };

  getPin(code: string): RegionPin | undefined {
    return this.pins[code];
  }

  zoomIn(): void {
    this.zoom.update((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))));
  }

  zoomOut(): void {
    this.zoom.update((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))));
  }

  resetView(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
  }

  onPointerDown(ev: PointerEvent): void {
    this.dragging = true;
    this.startX = ev.clientX;
    this.startY = ev.clientY;
    this.basePanX = this.panX();
    this.basePanY = this.panY();
  }

  onPointerMove(ev: PointerEvent): void {
    if (!this.dragging) return;
    const dx = ev.clientX - this.startX;
    const dy = ev.clientY - this.startY;
    this.panX.set(Math.max(-140, Math.min(140, this.basePanX + dx)));
    this.panY.set(Math.max(-90, Math.min(90, this.basePanY + dy)));
  }

  onPointerUp(): void {
    this.dragging = false;
  }

  onPinClick(ev: Event, code: string): void {
    ev.stopPropagation();
    this.selectRegion.emit(code);
  }
}
