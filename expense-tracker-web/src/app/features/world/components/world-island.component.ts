import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, signal } from '@angular/core';
import { WorldCompanion, WorldRegion } from '../models/world.models';

interface IsoZonePos {
  code: string;
  x: number;
  y: number;
}

@Component({
  selector: 'app-world-island',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      class="relative w-full h-full overflow-hidden select-none touch-none transition-colors duration-700"
      [ngClass]="skyClass()"
      (pointerdown)="onPointerDown($event)"
      (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp()"
      (pointercancel)="onPointerUp()"
      (wheel)="onWheel($event)">

      <!-- Night Stars -->
      @if (timeOfDay === 'night') {
        <div class="absolute inset-0 pointer-events-none">
          <span class="star top-[10%] left-[14%]"></span>
          <span class="star top-[18%] left-[36%]"></span>
          <span class="star top-[12%] right-[22%]"></span>
          <span class="star top-[25%] right-[12%]"></span>
          <span class="star top-[8%] left-[62%]"></span>
          <span class="star top-[22%] left-[78%]"></span>
        </div>
      }

      <!-- Zoom Controls (Right Side Mid) -->
      <div class="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5" (pointerdown)="$event.stopPropagation()">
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

      <!-- 2.5D Isometric Diorama SVG Scene -->
      <svg
        viewBox="0 0 960 680"
        preserveAspectRatio="xMidYMid slice"
        class="w-full h-full transition-transform duration-150 ease-out cursor-grab active:cursor-grabbing"
        [style.transform]="'translate(' + panX() + 'px,' + panY() + 'px) scale(' + zoom() + ')'"
        role="img"
        aria-label="เกาะลอยฟ้า Spendly World 2.5D Isometric">
        <defs>
          <radialGradient id="isoSunGlow" cx="50%" cy="22%" r="55%">
            <stop offset="0%" [attr.stop-color]="timeOfDay === 'sunset' ? '#FBBF24' : (timeOfDay === 'night' ? '#38BDF8' : '#A7F3D0')" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#062825" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="isoGrassTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" [attr.stop-color]="timeOfDay === 'night' ? '#115E59' : '#34D399'" />
            <stop offset="55%" [attr.stop-color]="timeOfDay === 'night' ? '#0D4A42' : '#10B981'" />
            <stop offset="100%" [attr.stop-color]="timeOfDay === 'night' ? '#062825' : '#059669'" />
          </linearGradient>
          <linearGradient id="isoSoilRim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#926239" />
            <stop offset="100%" stop-color="#5C3A21" />
          </linearGradient>
          <linearGradient id="isoCliffLeft" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#334155" />
            <stop offset="100%" stop-color="#0F172A" />
          </linearGradient>
          <linearGradient id="isoCliffRight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1E293B" />
            <stop offset="100%" stop-color="#090D16" />
          </linearGradient>
          <linearGradient id="isoWater" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#7DD3FC" />
            <stop offset="100%" stop-color="#0284C7" />
          </linearGradient>
          <linearGradient id="waterfallGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#BAE6FD" stop-opacity="0.95" />
            <stop offset="70%" stop-color="#38BDF8" stop-opacity="0.85" />
            <stop offset="100%" stop-color="#E0F2FE" stop-opacity="0.1" />
          </linearGradient>
          <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="8" stdDeviation="8" flood-color="#020617" flood-opacity="0.45" />
          </filter>
        </defs>

        <!-- Atmosphere Glow -->
        <rect x="0" y="0" width="960" height="680" fill="url(#isoSunGlow)" />

        <!-- Drifting Cozy Clouds -->
        <g class="cloud-slow opacity-55">
          <g transform="translate(130, 95)">
            <ellipse cx="0" cy="0" rx="48" ry="16" fill="#F8FAFC" />
            <ellipse cx="26" cy="-10" rx="30" ry="14" fill="#F8FAFC" />
            <ellipse cx="-24" cy="-6" rx="26" ry="12" fill="#F8FAFC" />
          </g>
          <g transform="translate(770, 120)">
            <ellipse cx="0" cy="0" rx="54" ry="17" fill="#F8FAFC" />
            <ellipse cx="-28" cy="-10" rx="32" ry="14" fill="#F8FAFC" />
          </g>
        </g>

        <!-- 2.5D Isometric Island Base (Cliff Facets + Soil Rim + Grass Diamond) -->
        <g filter="url(#softShadow)">
          <!-- Left Cliff Facet -->
          <polygon points="145,355 480,525 480,625 225,475" fill="url(#isoCliffLeft)" />
          <!-- Right Cliff Facet -->
          <polygon points="815,355 480,525 480,625 735,475" fill="url(#isoCliffRight)" />
          <!-- Center Rocky Facet Highlights -->
          <polygon points="340,454 480,525 480,625 385,555" fill="#475569" opacity="0.35" />
          <polygon points="615,456 480,525 480,625 565,555" fill="#0F172A" opacity="0.45" />

          <!-- Soil Rim -->
          <polygon points="145,342 480,512 480,528 145,358" fill="url(#isoSoilRim)" />
          <polygon points="815,342 480,512 480,528 815,358" fill="#5C3A21" />

          <!-- Top Lush Isometric Grass Platform -->
          <polygon points="480,172 815,342 480,512 145,342" fill="url(#isoGrassTop)" stroke="#A7F3D0" stroke-opacity="0.45" stroke-width="2" />
          <!-- Inner Elevated Terrace (Mountain & Dream District) -->
          <polygon points="480,192 665,286 480,380 295,286" fill="#10B981" opacity="0.22" />
        </g>

        <!-- Crystal Lake Basin & Cascading Waterfall -->
        <g>
          <ellipse cx="475" cy="395" rx="84" ry="42" fill="url(#isoWater)" stroke="#BAE6FD" stroke-width="2" stroke-opacity="0.7" />
          <ellipse cx="475" cy="395" rx="60" ry="26" fill="none" stroke="#E0F2FE" stroke-width="1.5" stroke-dasharray="6 6" class="water-ripple" />
          <!-- River flowing to cliff edge -->
          <path d="M475,432 L475,512" stroke="#38BDF8" stroke-width="24" stroke-linecap="round" opacity="0.9" />
          <!-- Waterfall cascading off front cliff -->
          <rect x="463" y="510" width="24" height="105" rx="8" fill="url(#waterfallGrad)" />
          <line x1="471" y1="515" x2="471" y2="600" stroke="#F0F9FF" stroke-width="2" stroke-dasharray="8 6" class="waterfall-flow" />
          <line x1="479" y1="520" x2="479" y2="605" stroke="#F0F9FF" stroke-width="2" stroke-dasharray="6 8" class="waterfall-flow" />
          <ellipse cx="475" cy="614" rx="22" ry="7" fill="#E0F2FE" opacity="0.45" />
        </g>

        <!-- Wooden Bridge & Stone Stepping Paths -->
        <g>
          <path d="M295,355 Q380,385 415,395 M540,395 Q610,365 655,342 M370,295 Q475,260 580,295"
            fill="none" stroke="#FDE68A" stroke-width="8" stroke-linecap="round" stroke-dasharray="2 14" opacity="0.78" />
          <!-- Isometric Wooden Bridge over River -->
          <polygon points="445,455 505,455 512,470 438,470" fill="#B45309" stroke="#FDE68A" stroke-width="1.5" />
          <line x1="448" y1="452" x2="502" y2="452" stroke="#F59E0B" stroke-width="2.5" />
        </g>

        <!-- Cozy Multi-Shade Trees & Bushes -->
        <g pointer-events="none">
          <g transform="translate(225, 325)">
            <ellipse cx="0" cy="14" rx="14" ry="6" fill="#062825" opacity="0.35" />
            <rect x="-3" y="0" width="6" height="14" fill="#78350F" />
            <polygon points="0,-24 -16,2 16,2" fill="#047857" />
            <polygon points="0,-34 -12,-10 12,-10" fill="#10B981" />
          </g>
          <g transform="translate(725, 330)">
            <ellipse cx="0" cy="14" rx="14" ry="6" fill="#062825" opacity="0.35" />
            <rect x="-3" y="0" width="6" height="14" fill="#78350F" />
            <polygon points="0,-26 -16,2 16,2" fill="#065F46" />
            <polygon points="0,-36 -12,-10 12,-10" fill="#34D399" />
          </g>
          <g transform="translate(385, 232)">
            <ellipse cx="0" cy="12" rx="12" ry="5" fill="#062825" opacity="0.35" />
            <rect x="-2.5" y="0" width="5" height="12" fill="#78350F" />
            <circle cx="0" cy="-10" r="14" fill="#059669" />
            <circle cx="-5" cy="-14" r="9" fill="#34D399" />
          </g>
        </g>

        <!-- Future Expansion Floating Satellite Island -->
        <g transform="translate(785, 160)" class="island-bob">
          <polygon points="-58,15 0,44 58,15 0,68" fill="#1E293B" />
          <polygon points="0,-14 62,15 0,44 -62,15" fill="#134E4A" stroke="#F4C76A" stroke-width="1.8" />
        </g>

        <!-- 8 Interactive 2.5D Isometric Landmarks / Buildings -->
        @for (region of regions; track region.code) {
          @if (getPos(region.code); as pos) {
            <g
              [attr.transform]="'translate(' + pos.x + ',' + pos.y + ')'"
              class="cursor-pointer"
              (pointerdown)="$event.stopPropagation()"
              (click)="onSelectRegion(region.code)"
              role="button"
              [attr.aria-label]="region.nameTh">

              <!-- Selection Glow Ring -->
              @if (selectedCode === region.code) {
                <ellipse cx="0" cy="14" rx="46" ry="23" fill="#F4C76A" fill-opacity="0.18" stroke="#F4C76A" stroke-width="2.5" stroke-dasharray="6 4" class="selection-spin" />
              }

              <!-- Ground Shadow -->
              <ellipse cx="0" cy="14" rx="34" ry="16" fill="#020617" opacity="0.32" />

              @switch (region.code) {
                @case ('emerald-village') {
                  <!-- Cozy Isometric Cottage -->
                  <polygon points="-24,6 0,18 0,-8 -24,-20" fill="#FEF3C7" />
                  <polygon points="0,18 24,6 24,-20 0,-8" fill="#FDE68A" />
                  <!-- Pitched Roof -->
                  <polygon points="-28,-18 0,-36 28,-18 0,-4" fill="#047857" stroke="#A7F3D0" stroke-width="1.2" />
                  <!-- Door & Lit Window -->
                  <polygon points="-14,11 -6,15 -6,1 -14,-3" fill="#78350F" />
                  <polygon points="8,7 17,2 17,-7 8,-2" [attr.fill]="timeOfDay === 'day' ? '#38BDF8' : '#FBBF24'" />
                }
                @case ('savings-forest') {
                  <!-- Elder Emerald Tree -->
                  <rect x="-6" y="-8" width="12" height="24" rx="3" fill="#78350F" />
                  <circle cx="0" cy="-22" r="24" fill="#047857" />
                  <circle cx="-12" cy="-16" r="15" fill="#10B981" />
                  <circle cx="12" cy="-18" r="14" fill="#34D399" />
                  @if (getStage(region) >= 2) {
                    <circle cx="-6" cy="-22" r="3.5" fill="#F4C76A" />
                    <circle cx="8" cy="-15" r="3.5" fill="#F4C76A" />
                  }
                }
                @case ('crystal-lake') {
                  <!-- Crystal Fountain -->
                  <ellipse cx="0" cy="8" rx="22" ry="11" fill="#38BDF8" opacity="0.8" />
                  <polygon points="0,-32 12,-10 0,4 -12,-10" fill="#67E8F9" stroke="#ECFEFF" stroke-width="1.5" />
                }
                @case ('achievement-mountain') {
                  <!-- Isometric Mountain & Summit Beacon -->
                  <polygon points="-32,14 0,-36 32,14" fill="#475569" />
                  <polygon points="0,-36 32,14 4,14" fill="#334155" />
                  <polygon points="-10,-20 0,-36 10,-20 0,-15" fill="#F8FAFC" />
                  <circle cx="0" cy="-40" r="6" [attr.fill]="region.isUnlocked ? '#F4C76A' : '#64748B'" />
                }
                @case ('dream-district') {
                  <!-- Cozy Windmill Observatory -->
                  <polygon points="-16,12 16,12 10,-24 -10,-24" fill="#FFF9ED" stroke="#CBD5E1" stroke-width="1" />
                  <polygon points="-13,-24 0,-38 13,-24" fill="#6366F1" />
                  <g transform="translate(0, -18)" class="windmill-spin">
                    <line x1="-22" y1="0" x2="22" y2="0" stroke="#F4C76A" stroke-width="3" stroke-linecap="round" />
                    <line x1="0" y1="-22" x2="0" y2="22" stroke="#F4C76A" stroke-width="3" stroke-linecap="round" />
                  </g>
                }
                @case ('adventure-harbor') {
                  <!-- Harbor Pier & Sailboat -->
                  <polygon points="-24,10 18,10 24,18 -18,18" fill="#92400E" />
                  <polygon points="-8,2 18,2 12,10 -12,10" fill="#F8FAFC" />
                  <polygon points="2,2 2,-24 16,-6" fill="#2DD4BF" />
                }
                @case ('collectors-garden') {
                  <!-- Glass Botanical Dome -->
                  <ellipse cx="0" cy="10" rx="24" ry="11" fill="#065F46" />
                  <path d="M-22,10 A22,24 0 0,1 22,10 Z" fill="#A7F3D0" fill-opacity="0.35" stroke="#6EE7B7" stroke-width="1.8" />
                  <circle cx="-6" cy="4" r="4" fill="#F472B6" />
                  <circle cx="6" cy="5" r="4" fill="#F4C76A" />
                }
                @default {
                  <!-- Sky Citadel -->
                  <polygon points="-16,12 0,20 16,12 16,-16 0,-24 -16,-16" fill="#F4C76A" opacity="0.9" />
                  <polygon points="-12,-16 0,-36 12,-16" fill="#FDE68A" />
                }
              }

              <!-- Lock Overlay if Locked -->
              @if (!region.isUnlocked) {
                <circle cx="18" cy="-22" r="11" fill="#0F172A" stroke="#64748B" stroke-width="1.5" />
                <text x="18" y="-18" text-anchor="middle" font-size="11">🔒</text>
              }

              <!-- Floating Label Pill -->
              <g transform="translate(0, 32)">
                <rect x="-54" y="-10" width="108" height="20" rx="10"
                  [attr.fill]="selectedCode === region.code ? '#10B981' : '#020617'"
                  [attr.fill-opacity]="selectedCode === region.code ? '0.95' : '0.78'" />
                <text y="4" text-anchor="middle" font-size="10.5" font-weight="700"
                  [attr.fill]="selectedCode === region.code ? '#062825' : '#ECFDF5'">
                  {{ region.nameTh }}
                </text>
              </g>
            </g>
          }
        }

        <!-- Live Walking Companion "น้องมรกต" on the Island Path -->
        @if (companion) {
          <g
            [style.transform]="'translate(' + companionPos().x + 'px,' + companionPos().y + 'px)'"
            class="companion-walker cursor-pointer"
            (pointerdown)="$event.stopPropagation()"
            (click)="onTapCompanion()"
            role="button"
            aria-label="แตะน้องมรกตเพื่อทักทาย">

            <!-- Ground Shadow -->
            <ellipse cx="0" cy="14" rx="15" ry="6" fill="#020617" opacity="0.4" />

            <!-- Aura Glow -->
            @if (companion.auraCode === 'firefly-dance') {
              <circle cx="0" cy="-8" r="24" fill="#F4C76A" opacity="0.2" />
            } @else {
              <circle cx="0" cy="-8" r="20" [attr.fill]="skinColor()" opacity="0.16" />
            }

            <!-- Character Body (Bobs / Jumps on Tap) -->
            <g [ngClass]="companionJumping() ? 'companion-jump' : 'companion-bob'">
              <!-- Ears -->
              <polygon points="-12,-14 -8,-30 -1,-18" [attr.fill]="skinColor()" />
              <polygon points="12,-14 8,-30 1,-18" [attr.fill]="skinColor()" />
              <!-- Accessory: Leaf Crown -->
              @if (companion.accessoryCode === 'leaf-crown') {
                <path d="M-9,-21 Q0,-28 9,-21" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" />
              }
              <!-- Body & Head -->
              <ellipse cx="0" cy="2" rx="12" ry="10" [attr.fill]="skinColor()" />
              <circle cx="0" cy="-10" r="12" [attr.fill]="skinColor()" />
              <ellipse cx="0" cy="-7" rx="8.5" ry="6.5" fill="#FFF9ED" />
              <!-- Accessory: Explorer Scarf -->
              @if (companion.accessoryCode === 'explorer-scarf') {
                <path d="M-10,-1 Q0,5 10,-1 L8,4 Q0,9 -8,4 Z" fill="#F4C76A" />
              }
              <!-- Blinking Eyes & Smile -->
              <circle cx="-4.5" cy="-11" r="1.8" fill="#062825" class="eye-blink" />
              <circle cx="4.5" cy="-11" r="1.8" fill="#062825" class="eye-blink" />
              <path d="M-2.5,-6 Q0,-4 2.5,-6" fill="none" stroke="#062825" stroke-width="1.3" stroke-linecap="round" />
            </g>

            <!-- Speech Bubble when Tapped -->
            @if (speechText(); as bubble) {
              <g transform="translate(0, -48)">
                <rect x="-82" y="-24" width="164" height="30" rx="12" fill="#FFF9ED" stroke="#10B981" stroke-width="1.5" />
                <polygon points="-5,6 5,6 0,12" fill="#FFF9ED" />
                <text y="-5" text-anchor="middle" font-size="10" font-weight="700" fill="#062825">
                  {{ bubble }}
                </text>
              </g>
            }
          </g>
        }

        <!-- Floating Firefly Motes (Sunset & Night) -->
        @if (timeOfDay !== 'day') {
          <g class="firefly-group pointer-events-none">
            <circle cx="290" cy="310" r="3" fill="#F4C76A" opacity="0.85" />
            <circle cx="430" cy="260" r="2.5" fill="#A7F3D0" opacity="0.85" />
            <circle cx="620" cy="320" r="3" fill="#F4C76A" opacity="0.8" />
            <circle cx="510" cy="430" r="2.5" fill="#6EE7B7" opacity="0.8" />
          </g>
        }
      </svg>

      <!-- Selected Building / Region Cozy Floating Card (Bottom-Center above Dock) -->
      @if (showInfoCard() && selectedRegion; as region) {
        <div
          (pointerdown)="$event.stopPropagation()"
          class="absolute left-3 right-3 sm:left-auto sm:right-14 bottom-24 z-20 sm:w-[340px] rounded-3xl bg-slate-950/88 backdrop-blur-xl border border-emerald-400/35 p-4 shadow-2xl space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full" [style.backgroundColor]="region.themeColor"></span>
                <h3 class="text-sm font-extrabold text-white">{{ region.nameTh }}</h3>
                <span class="text-[10px] px-2 py-0.5 rounded-full border"
                  [ngClass]="region.isUnlocked ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'">
                  {{ region.isUnlocked ? 'ปลดล็อกแล้ว' : 'ล็อกอยู่' }}
                </span>
              </div>
              <p class="text-[11px] text-slate-300 mt-1 leading-relaxed">{{ region.descriptionTh }}</p>
            </div>
            <button
              type="button"
              (click)="showInfoCard.set(false)"
              aria-label="ปิดรายละเอียดโซน"
              class="w-7 h-7 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-xs shrink-0">
              ✕
            </button>
          </div>

          @if (!region.isUnlocked) {
            <div class="rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-1.5 text-[11px] text-amber-200">
              🔒 เงื่อนไข: {{ region.unlockRequirementTh }}
            </div>
          }

          @for (lm of region.landmarks; track lm.code) {
            <div class="rounded-2xl bg-slate-900/90 border border-slate-800 p-2.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-emerald-300 truncate">{{ lm.nameTh }}</span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 shrink-0">
                  ขั้น {{ lm.stage }}/{{ lm.maxStage }}
                </span>
              </div>
              <div class="flex items-center justify-between text-[10px] text-slate-400">
                <span>{{ lm.stageLabelTh }}</span>
                <span class="text-emerald-400">{{ lm.linkedMetricTh }}</span>
              </div>
              <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A] transition-all duration-500"
                  [style.width.%]="lm.progressPercent"></div>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .star {
      position: absolute;
      width: 3px;
      height: 3px;
      border-radius: 9999px;
      background: #FEF9C3;
      box-shadow: 0 0 8px #FEF9C3;
    }
    .companion-walker {
      transition: transform 2.6s ease-in-out;
    }
    @media (prefers-reduced-motion: no-preference) {
      .cloud-slow { animation: driftCloud 22s ease-in-out infinite alternate; }
      .island-bob { animation: bobSlow 5s ease-in-out infinite; }
      .windmill-spin { animation: spinSlow 9s linear infinite; }
      .waterfall-flow { animation: flowDown 1.1s linear infinite; }
      .companion-bob { animation: bobSlow 2.6s ease-in-out infinite; }
      .companion-jump { animation: happyJump 0.55s ease-out; }
      .firefly-group { animation: bobSlow 3.5s ease-in-out infinite; }
      @keyframes driftCloud { from { transform: translateX(-18px); } to { transform: translateX(22px); } }
      @keyframes bobSlow { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
      @keyframes spinSlow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      @keyframes flowDown { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -28; } }
      @keyframes happyJump { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(-16px); } }
    }
  `]
})
export class WorldIslandComponent implements OnInit, OnDestroy {
  @Input({ required: true }) regions: WorldRegion[] = [];
  @Input() selectedCode = 'emerald-village';
  @Input() selectedRegion: WorldRegion | null = null;
  @Input() companion: WorldCompanion | null = null;
  @Input() timeOfDay: 'day' | 'sunset' | 'night' = 'day';
  @Output() selectRegion = new EventEmitter<string>();

  readonly zoom = signal(1);
  readonly panX = signal(0);
  readonly panY = signal(0);
  readonly showInfoCard = signal(false);
  readonly companionJumping = signal(false);
  readonly speechText = signal<string | null>(null);
  readonly companionPos = signal<{ x: number; y: number }>({ x: 350, y: 375 });

  private dragging = false;
  private startX = 0;
  private startY = 0;
  private basePanX = 0;
  private basePanY = 0;

  private walkTimer: ReturnType<typeof setInterval> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private jumpTimer: ReturnType<typeof setTimeout> | null = null;
  private waypointIdx = 0;

  private readonly waypoints = [
    { x: 350, y: 375 },
    { x: 425, y: 355 },
    { x: 560, y: 375 },
    { x: 480, y: 315 },
    { x: 315, y: 345 }
  ];

  private readonly zonePositions: Record<string, IsoZonePos> = {
    'emerald-village': { code: 'emerald-village', x: 285, y: 345 },
    'savings-forest': { code: 'savings-forest', x: 375, y: 270 },
    'crystal-lake': { code: 'crystal-lake', x: 475, y: 385 },
    'achievement-mountain': { code: 'achievement-mountain', x: 490, y: 235 },
    'dream-district': { code: 'dream-district', x: 605, y: 290 },
    'adventure-harbor': { code: 'adventure-harbor', x: 620, y: 388 },
    'collectors-garden': { code: 'collectors-garden', x: 335, y: 412 },
    'future-expansion': { code: 'future-expansion', x: 785, y: 152 }
  };

  ngOnInit(): void {
    const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reducedMotion) {
      this.walkTimer = setInterval(() => {
        this.waypointIdx = (this.waypointIdx + 1) % this.waypoints.length;
        this.companionPos.set(this.waypoints[this.waypointIdx]);
      }, 4200);
    }
  }

  ngOnDestroy(): void {
    if (this.walkTimer) clearInterval(this.walkTimer);
    if (this.speechTimer) clearTimeout(this.speechTimer);
    if (this.jumpTimer) clearTimeout(this.jumpTimer);
  }

  skyClass(): string {
    switch (this.timeOfDay) {
      case 'sunset': return 'bg-gradient-to-b from-[#3B1D4A] via-[#9A3412] to-[#062825]';
      case 'night': return 'bg-gradient-to-b from-[#050816] via-[#0B1736] to-[#062825]';
      default: return 'bg-gradient-to-b from-[#0F4C5C] via-[#136F63] to-[#062825]';
    }
  }

  getPos(code: string): IsoZonePos | undefined {
    return this.zonePositions[code];
  }

  getStage(region: WorldRegion): number {
    return region.landmarks?.[0]?.stage ?? 1;
  }

  skinColor(): string {
    switch (this.companion?.skinCode) {
      case 'golden-meadow': return '#F4C76A';
      case 'aurora-spirit': return '#2DD4BF';
      default: return '#10B981';
    }
  }

  onSelectRegion(code: string): void {
    this.selectRegion.emit(code);
    this.showInfoCard.set(true);
  }

  onTapCompanion(): void {
    this.companionJumping.set(true);
    if (this.jumpTimer) clearTimeout(this.jumpTimer);
    this.jumpTimer = setTimeout(() => this.companionJumping.set(false), 600);

    const greetings = [
      `สวัสดี! เกาะมรกตสดใสมากเลย`,
      `อย่าลืมเช็กภารกิจรับ XP นะ!`,
      `วินัยการออมสร้างโลกของเรา 🌿`
    ];
    const msg = greetings[Math.floor(Math.random() * greetings.length)];
    this.speechText.set(msg);
    if (this.speechTimer) clearTimeout(this.speechTimer);
    this.speechTimer = setTimeout(() => this.speechText.set(null), 3200);
  }

  zoomIn(): void {
    this.zoom.update((z) => Math.min(1.65, Number((z + 0.15).toFixed(2))));
  }

  zoomOut(): void {
    this.zoom.update((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))));
  }

  resetView(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
  }

  onWheel(ev: WheelEvent): void {
    ev.preventDefault();
    if (ev.deltaY < 0) this.zoomIn();
    else this.zoomOut();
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
    this.panX.set(Math.max(-180, Math.min(180, this.basePanX + dx)));
    this.panY.set(Math.max(-120, Math.min(120, this.basePanY + dy)));
  }

  onPointerUp(): void {
    this.dragging = false;
  }
}
