import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { WorldStateService } from './services/world-state.service';
import { WorldIslandComponent } from './components/world-island.component';
import { WorldQuestsComponent } from './components/world-quests.component';
import { WorldCollectionsComponent } from './components/world-collections.component';
import { WorldAchievementsComponent } from './components/world-achievements.component';
import { WorldCompanionComponent } from './components/world-companion.component';
import { WorldEventsComponent } from './components/world-events.component';

type DockModalKey = 'quests' | 'collections' | 'companion' | 'achievements' | 'events';

@Component({
  selector: 'app-world-shell',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LucideAngularModule,
    WorldIslandComponent,
    WorldQuestsComponent,
    WorldCollectionsComponent,
    WorldAchievementsComponent,
    WorldCompanionComponent,
    WorldEventsComponent
  ],
  template: `
    <div
      class="relative w-full overflow-hidden bg-[#062825] text-slate-100 select-none"
      [ngClass]="embedded ? 'h-[calc(100dvh-155px)] min-h-[540px] rounded-3xl border border-emerald-500/30 shadow-2xl' : 'h-[100dvh]'">

      <!-- Full-Viewport 2.5D Canvas + Desktop Side HUD -->
      @if (world.state(); as s) {
        <div class="w-full h-full flex">
          <div class="relative flex-1 h-full min-w-0">
            <app-world-island
              [regions]="s.regions"
              [selectedCode]="world.selectedRegionCode()"
              [selectedRegion]="world.selectedRegion()"
              [companion]="s.companion"
              [timeOfDay]="world.timeOfDay()"
              [burstTrigger]="world.xpPopup()?.id ?? 0"
              (selectRegion)="world.selectRegion($event)" />
          </div>

          <!-- Desktop Right Translucent Game Panel (Hidden on Mobile) -->
          <aside
            class="hidden lg:flex w-80 h-full flex-col justify-between gap-3 p-4 pt-16 pb-20 bg-slate-950/75 backdrop-blur-xl border-l border-emerald-500/25 overflow-y-auto z-20"
            aria-label="แผงข้อมูลเกม Spendly World">
            <div class="space-y-3">
              <!-- Compact Stat Pills -->
              <div class="grid grid-cols-3 gap-1.5 text-center">
                <div class="rounded-2xl bg-slate-900/85 border border-emerald-500/25 p-2">
                  <div class="text-[10px] text-slate-400">โซน</div>
                  <div class="text-sm font-extrabold text-emerald-300">{{ s.profile.unlockedRegionsCount }}/{{ s.regions.length }}</div>
                </div>
                <div class="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-2">
                  <div class="text-[10px] text-slate-400">สะสม</div>
                  <div class="text-sm font-extrabold text-amber-300">{{ s.profile.discoveredCollectiblesCount }}/{{ s.collectibles.length }}</div>
                </div>
                <div class="rounded-2xl bg-slate-900/85 border border-sky-400/25 p-2">
                  <div class="text-[10px] text-slate-400">รางวัล</div>
                  <div class="text-sm font-extrabold text-sky-300">{{ s.profile.unlockedAchievementsCount }}/{{ s.achievements.length }}</div>
                </div>
              </div>

              <!-- Selected Zone Card -->
              @if (world.selectedRegion(); as region) {
                <div class="rounded-3xl bg-slate-900/85 border border-emerald-500/30 p-3.5 space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-white truncate">{{ region.nameTh }}</span>
                    <span
                      class="text-[10px] px-2 py-0.5 rounded-full border shrink-0"
                      [ngClass]="region.isUnlocked ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'">
                      {{ region.isUnlocked ? 'ปลดล็อก' : 'ล็อก' }}
                    </span>
                  </div>
                  @for (lm of region.landmarks; track lm.code) {
                    <div class="space-y-1">
                      <div class="flex justify-between text-[11px]">
                        <span class="text-emerald-300 font-semibold truncate">{{ lm.nameTh }}</span>
                        <span class="text-slate-400 shrink-0">ขั้น {{ lm.stage }}/{{ lm.maxStage }}</span>
                      </div>
                      <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A]"
                          [style.width.%]="lm.progressPercent"></div>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Companion Status Pill -->
              <div class="rounded-3xl bg-emerald-950/60 border border-emerald-500/30 p-3.5 space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-extrabold text-white">🦊 {{ s.companion.name }}</span>
                  <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">คู่หู</span>
                </div>
                <p class="text-[11px] text-emerald-100/85 leading-relaxed line-clamp-2">“{{ s.companion.greetingTh }}”</p>
              </div>
            </div>
          </aside>
        </div>
      } @else if (world.loading()) {
        <div class="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#0F4C5C] to-[#062825]">
          <div class="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-2xl animate-pulse">
            🏝️
          </div>
          <p class="text-xs font-semibold text-emerald-200">กำลังโหลดเกาะมรกต...</p>
        </div>
      } @else if (world.error()) {
        <div class="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#062825]">
          <p class="text-sm font-semibold text-rose-200">{{ world.error() }}</p>
          <button
            type="button"
            (click)="world.load(true)"
            class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs">
            ลองโหลดใหม่
          </button>
        </div>
      }

      <!-- TOP-LEFT GAME HUD: Profile, Level & Emerald XP Bar -->
      <div class="absolute top-3 left-3 z-30 flex flex-col gap-2 max-w-[62vw] sm:max-w-[320px]">
        <div class="flex items-center gap-2 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/35 px-2.5 py-2 shadow-xl">
          @if (!embedded) {
            <a
              routerLink="/"
              aria-label="กลับหน้าการเงิน"
              class="w-8 h-8 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200 hover:border-emerald-400 flex items-center justify-center shrink-0 transition">
              <lucide-icon name="arrow-left" class="w-4 h-4" />
            </a>
          }
          <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 font-extrabold text-xs flex flex-col items-center justify-center shrink-0 shadow-md">
            <span class="text-[8px] leading-none uppercase opacity-80">LV</span>
            <span class="text-sm leading-tight">{{ world.state()?.profile?.level ?? 1 }}</span>
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2 text-[11px] font-bold">
              <span class="text-white truncate">SPENDLY WORLD</span>
              @if (world.state(); as s) {
                <span class="text-emerald-300 shrink-0">💎 {{ s.profile.totalXp }}</span>
              }
            </div>
            @if (world.state(); as s) {
              <div class="mt-1 flex items-center gap-1.5">
                <div class="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden border border-emerald-500/20">
                  <div
                    class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A] transition-all duration-700"
                    [style.width.%]="(s.profile.xpIntoLevel / (s.profile.xpForNextLevel || 1)) * 100"></div>
                </div>
                <span class="text-[9px] text-amber-300 font-bold shrink-0">🔥{{ s.profile.currentStreak }}</span>
              </div>
            }
          </div>
        </div>

        <!-- Floating +XP Reward Juice Pop-up -->
        @if (world.xpPopup(); as pop) {
          <div class="xp-float inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A] text-slate-950 text-xs font-extrabold shadow-2xl border border-white/40">
            <span>✨ +{{ pop.amount }} XP</span>
            <span class="opacity-85">• {{ pop.label }}</span>
          </div>
        }
      </div>

      <!-- TOP-RIGHT GAME HUD: Time-of-Day & Mini-Map -->
      <div class="absolute top-3 right-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          (click)="world.cycleTimeOfDay()"
          [attr.aria-label]="'สลับเวลาฉาก: ' + timeLabel()"
          class="h-9 px-2.5 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-emerald-400/35 text-xs font-semibold text-emerald-100 hover:border-emerald-300 flex items-center gap-1 shadow-xl transition active:scale-95">
          <span>{{ timeIcon() }}</span>
          <span class="hidden sm:inline">{{ timeLabel() }}</span>
        </button>
        <button
          type="button"
          (click)="world.showMiniMap.set(!world.showMiniMap())"
          aria-label="เปิดแผนที่โซน"
          class="h-9 px-2.5 rounded-2xl backdrop-blur-md border text-xs font-semibold flex items-center gap-1 shadow-xl transition active:scale-95"
          [ngClass]="world.showMiniMap()
            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
            : 'bg-slate-950/75 text-emerald-100 border-emerald-400/35 hover:border-emerald-300'">
          <span>🗺️</span>
          <span class="hidden sm:inline">แผนที่</span>
        </button>
      </div>

      <!-- Mini-Map Quick Jump Drawer (Accessible List Alternative) -->
      @if (world.showMiniMap() && world.state(); as s) {
        <aside
          class="absolute top-14 right-3 z-30 w-64 max-h-[60vh] overflow-y-auto rounded-3xl bg-slate-950/92 backdrop-blur-xl border border-emerald-400/40 p-3 shadow-2xl space-y-2"
          aria-label="แผนที่ย่อ 8 โซน">
          <div class="flex items-center justify-between px-1">
            <span class="text-xs font-bold text-emerald-300">สำรวจทั้ง 8 โซน</span>
            <button type="button" (click)="world.showMiniMap.set(false)" class="text-xs text-slate-400 hover:text-white">✕</button>
          </div>
          @for (region of s.regions; track region.code) {
            <button
              type="button"
              (click)="jumpToRegion(region.code)"
              class="w-full text-left rounded-2xl px-3 py-2 border transition flex items-center justify-between gap-2"
              [ngClass]="world.selectedRegionCode() === region.code
                ? 'bg-emerald-500/20 border-emerald-400 text-white'
                : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-emerald-500/40'">
              <div class="min-w-0">
                <div class="text-xs font-bold truncate">{{ region.nameTh }}</div>
                <div class="text-[10px] opacity-75 truncate">
                  {{ region.isUnlocked ? ('ขั้น ' + (region.landmarks[0]?.stage ?? 1) + '/5') : region.unlockRequirementTh }}
                </div>
              </div>
              <span class="text-xs shrink-0">{{ region.isUnlocked ? '✨' : '🔒' }}</span>
            </button>
          }
        </aside>
      }

      <!-- Offline Indicator Pill -->
      @if (world.isOffline()) {
        <div class="absolute top-16 left-3 z-20 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-semibold text-amber-200 backdrop-blur-md">
          ออฟไลน์ (อ่านอย่างเดียว)
        </div>
      }

      <!-- Toast Notification -->
      @if (world.toast(); as toastMsg) {
        <div class="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-emerald-500 text-slate-950 font-bold text-xs shadow-2xl border border-emerald-200 max-w-[88%] text-center">
          {{ toastMsg }}
        </div>
      }

      <!-- BOTTOM FLOATING GAME DOCK -->
      <nav
        class="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 rounded-3xl bg-slate-950/82 backdrop-blur-xl border border-emerald-400/35 shadow-2xl max-w-[96%]"
        aria-label="เมนูด็อกเกม Spendly World">
        @for (item of dockItems; track item.key) {
          <button
            type="button"
            (click)="openModal(item.key)"
            class="relative flex flex-col items-center justify-center px-2.5 sm:px-3.5 py-1.5 rounded-2xl transition active:scale-95 min-w-[54px] sm:min-w-[66px]"
            [ngClass]="world.activeModal() === item.key
              ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-lg shadow-emerald-500/30'
              : 'text-slate-200 hover:bg-slate-800/80'">
            <span class="text-base sm:text-lg leading-none">{{ item.emoji }}</span>
            <span class="text-[10px] font-bold mt-1 whitespace-nowrap">{{ item.label }}</span>
            @if (item.key === 'quests' && world.claimableQuestsCount() > 0) {
              <span class="absolute -top-1 -right-0.5 px-1.5 rounded-full text-[9px] font-extrabold bg-amber-400 text-slate-950 shadow">
                {{ world.claimableQuestsCount() }}
              </span>
            }
            @if (item.key === 'collections' && world.discoverableCollectiblesCount() > 0) {
              <span class="absolute -top-1 -right-0.5 px-1.5 rounded-full text-[9px] font-extrabold bg-amber-400 text-slate-950 shadow">
                {{ world.discoverableCollectiblesCount() }}
              </span>
            }
          </button>
        }
      </nav>

      <!-- GAME MODAL / BOTTOM SHEET OVERLAY -->
      @if (world.activeModal(); as modalKey) {
        @if (world.state(); as s) {
          <div
            class="absolute inset-0 z-40 bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            (click)="closeModal()">
            <div
              class="w-full sm:max-w-3xl max-h-[82%] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#0B1120]/96 border border-emerald-500/35 shadow-2xl overflow-hidden modal-pop"
              (click)="$event.stopPropagation()"
              role="dialog"
              aria-modal="true">
              <div class="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-[#062825]/80">
                <div class="flex items-center gap-2">
                  <span class="text-lg">{{ modalMeta(modalKey).emoji }}</span>
                  <h2 class="text-sm sm:text-base font-extrabold text-white">{{ modalMeta(modalKey).title }}</h2>
                </div>
                <button
                  type="button"
                  (click)="closeModal()"
                  aria-label="ปิดหน้าต่าง"
                  class="w-8 h-8 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-sm">
                  ✕
                </button>
              </div>

              <div class="flex-1 overflow-y-auto p-4 sm:p-5">
                @switch (modalKey) {
                  @case ('quests') {
                    <app-world-quests
                      [quests]="s.quests"
                      [busyCode]="world.busyAction()"
                      (claim)="world.claimQuest($event)" />
                  }
                  @case ('collections') {
                    <app-world-collections
                      [collectibles]="s.collectibles"
                      [busyCode]="world.busyAction()"
                      (discover)="world.discoverCollectible($event)" />
                  }
                  @case ('companion') {
                    <app-world-companion
                      [companion]="s.companion"
                      [busy]="world.busyAction() === 'companion'"
                      (saveCustomization)="world.updateCompanion($event)" />
                  }
                  @case ('achievements') {
                    <app-world-achievements [achievements]="s.achievements" />
                  }
                  @case ('events') {
                    <app-world-events
                      [events]="s.events"
                      [storyChapters]="s.storyChapters ?? []"
                      [history]="s.recentHistory" />
                  }
                }
              </div>
            </div>
          </div>
        }
      }
    </div>
  `,
  styles: [`
    @media (prefers-reduced-motion: no-preference) {
      .xp-float {
        animation: xpBounce 0.45s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .modal-pop {
        animation: modalIn 0.22s ease-out;
      }
      @keyframes xpBounce {
        0% { opacity: 0; transform: translateY(10px) scale(0.9); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes modalIn {
        0% { opacity: 0; transform: translateY(14px) scale(0.98); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
    }
  `]
})
export class WorldShellComponent implements OnInit {
  @Input() embedded = false;
  readonly world = inject(WorldStateService);

  readonly dockItems: { key: DockModalKey; label: string; emoji: string; title: string }[] = [
    { key: 'quests', label: 'ภารกิจ', emoji: '📜', title: 'กระดานภารกิจประจำเกาะ' },
    { key: 'collections', label: 'สะสม', emoji: '🌿', title: 'สมุดสะสมแห่งเกาะมรกต' },
    { key: 'companion', label: 'คู่หู', emoji: '🦊', title: 'ปรับแต่งคู่หู น้องมรกต' },
    { key: 'achievements', label: 'รางวัล', emoji: '🏆', title: 'หอเกียรติยศและความสำเร็จ' },
    { key: 'events', label: 'เรื่องราว', emoji: '✨', title: 'เทศกาล & เรื่องราวของเกาะ' }
  ];

  ngOnInit(): void {
    void this.world.load();
  }

  openModal(key: DockModalKey): void {
    this.world.showMiniMap.set(false);
    this.world.activeModal.set(this.world.activeModal() === key ? null : key);
  }

  closeModal(): void {
    this.world.activeModal.set(null);
  }

  jumpToRegion(code: string): void {
    void this.world.selectRegion(code);
    this.world.showMiniMap.set(false);
  }

  modalMeta(key: DockModalKey) {
    return this.dockItems.find((d) => d.key === key) ?? this.dockItems[0];
  }

  timeIcon(): string {
    switch (this.world.timeOfDay()) {
      case 'sunset': return '🌅';
      case 'night': return '🌙';
      default: return '☀️';
    }
  }

  timeLabel(): string {
    switch (this.world.timeOfDay()) {
      case 'sunset': return 'ยามเย็น';
      case 'night': return 'กลางคืน';
      default: return 'กลางวัน';
    }
  }
}
