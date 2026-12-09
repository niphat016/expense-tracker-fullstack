import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { WorldStateService } from './services/world-state.service';
import { WorldTab } from './models/world.models';
import { WorldIslandComponent } from './components/world-island.component';
import { WorldQuestsComponent } from './components/world-quests.component';
import { WorldCollectionsComponent } from './components/world-collections.component';
import { WorldAchievementsComponent } from './components/world-achievements.component';
import { WorldCompanionComponent } from './components/world-companion.component';
import { WorldEventsComponent } from './components/world-events.component';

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
    <div [ngClass]="embedded ? 'text-slate-100 pb-6 overflow-x-hidden space-y-4' : 'min-h-screen bg-[#0B1120] text-slate-100 pb-16 overflow-x-hidden'">
      <!-- Top World Header -->
      <header [ngClass]="embedded ? 'rounded-3xl border border-emerald-500/25 bg-[#062825]/95 overflow-hidden' : 'sticky top-0 z-30 border-b border-emerald-500/20 bg-[#062825]/95 backdrop-blur-md'">
        <div class="max-w-5xl mx-auto px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            @if (!embedded) {
              <a
                routerLink="/"
                class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/80 text-xs font-semibold text-slate-200 hover:border-emerald-400 hover:text-emerald-300 transition shrink-0">
                <lucide-icon name="arrow-left" class="w-4 h-4" />
                <span>กลับหน้าการเงิน</span>
              </a>
            }
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h1 class="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                  SPENDLY WORLD
                </h1>
                @if (world.state(); as s) {
                  <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-[11px] font-bold shrink-0">
                    Lv.{{ s.profile.level }}
                  </span>
                }
              </div>
              <p class="text-[11px] text-emerald-200/80 truncate">
                {{ world.state()?.profile?.activeTitle || 'Your Money Builds Your World' }}
              </p>
            </div>
          </div>

          @if (world.state(); as s) {
            <div class="flex items-center gap-2.5">
              <div class="hidden sm:flex flex-col items-end min-w-[140px]">
                <div class="w-full flex justify-between text-[11px] text-emerald-200 font-medium mb-1">
                  <span>XP {{ s.profile.xpIntoLevel }}/{{ s.profile.xpForNextLevel }}</span>
                  <span>รวม {{ s.profile.totalXp }}</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-emerald-500/20">
                  <div class="h-full rounded-full bg-gradient-to-r from-emerald-400 to-[#F4C76A] transition-all duration-500"
                    [style.width.%]="(s.profile.xpIntoLevel / (s.profile.xpForNextLevel || 1)) * 100"></div>
                </div>
              </div>
              <div class="px-3 py-1.5 rounded-xl bg-slate-900/85 border border-amber-400/30 text-xs font-semibold text-amber-300">
                🔥 {{ s.profile.currentStreak }} วัน
              </div>
            </div>
          }
        </div>

        <!-- Internal World Sub-Navigation -->
        <nav class="max-w-5xl mx-auto px-3 sm:px-6 pb-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar" aria-label="เมนูหลักใน Spendly World">
          @for (tab of tabs; track tab.key) {
            <button
              type="button"
              (click)="world.selectTab(tab.key)"
              class="relative shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap"
              [ngClass]="world.activeTab() === tab.key
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/25'
                : 'bg-slate-900/75 text-slate-300 border-slate-700/70 hover:border-emerald-500/40 hover:text-white'">
              <span>{{ tab.emoji }}</span>
              <span>{{ tab.label }}</span>
              @if (tab.key === 'quests' && world.claimableQuestsCount() > 0) {
                <span class="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
                  {{ world.claimableQuestsCount() }}
                </span>
              }
              @if (tab.key === 'collections' && world.discoverableCollectiblesCount() > 0) {
                <span class="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950">
                  {{ world.discoverableCollectiblesCount() }}
                </span>
              }
            </button>
          }
        </nav>
      </header>

      <!-- Toast Notification -->
      @if (world.toast(); as toastMsg) {
        <div class="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-emerald-500 text-slate-950 font-semibold text-xs sm:text-sm shadow-2xl border border-emerald-300 max-w-[90vw] text-center">
          {{ toastMsg }}
        </div>
      }

      <main [ngClass]="embedded ? 'space-y-4' : 'max-w-5xl mx-auto px-3 sm:px-6 pt-5 space-y-5'">
        @if (world.isOffline()) {
          <div class="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>โหมดออฟไลน์: กำลังแสดงข้อมูลโลกล่าสุดแบบอ่านอย่างเดียว (การรับรางวัล XP ต้องออนไลน์)</span>
            <button type="button" (click)="world.load(true)" class="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-semibold shrink-0">
              ลองเชื่อมต่อ
            </button>
          </div>
        }

        @if (world.loading() && !world.state()) {
          <!-- Skeleton Loading -->
          <div class="space-y-4 animate-pulse">
            <div class="h-44 rounded-3xl bg-slate-900 border border-slate-800"></div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div class="h-24 rounded-2xl bg-slate-900 border border-slate-800"></div>
              <div class="h-24 rounded-2xl bg-slate-900 border border-slate-800"></div>
              <div class="h-24 rounded-2xl bg-slate-900 border border-slate-800"></div>
              <div class="h-24 rounded-2xl bg-slate-900 border border-slate-800"></div>
            </div>
          </div>
        } @else if (world.error() && !world.state()) {
          <div class="rounded-3xl border border-rose-500/40 bg-rose-950/30 p-6 text-center space-y-3">
            <p class="text-sm font-semibold text-rose-200">{{ world.error() }}</p>
            <button
              type="button"
              (click)="world.load(true)"
              class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs">
              โหลดข้อมูลใหม่อีกครั้ง
            </button>
          </div>
        } @else if (world.state(); as s) {
          @switch (world.activeTab()) {
            @case ('overview') {
              <div class="space-y-5">
                <!-- Hero Companion + Island Summary -->
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div class="lg:col-span-7 rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-[#062825] via-[#0D4A42] to-[#0B1120] p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div class="space-y-2">
                      <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        🌿 เกาะมรกตของคุณกำลังเติบโต
                      </span>
                      <h2 class="text-xl sm:text-2xl font-extrabold text-white">
                        ยินดีต้อนรับสู่โลกของ {{ s.companion.name }}
                      </h2>
                      <p class="text-sm text-emerald-100/85 leading-relaxed">
                        “{{ s.companion.greetingTh }}”
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        (click)="world.selectTab('island')"
                        class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition">
                        สำรวจเกาะ & แผนที่
                      </button>
                      <button
                        type="button"
                        (click)="world.selectTab('quests')"
                        class="px-4 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-emerald-400/40 text-emerald-200 font-semibold text-xs transition">
                        ดูภารกิจ ({{ world.claimableQuestsCount() }} รอรับรางวัล)
                      </button>
                    </div>
                  </div>

                  <!-- World Progress KPI Cards -->
                  <div class="lg:col-span-5 grid grid-cols-2 gap-3">
                    <div class="rounded-2xl bg-slate-900/85 border border-slate-700/70 p-4">
                      <p class="text-[11px] text-slate-400">โซนที่ปลดล็อก</p>
                      <p class="text-2xl font-extrabold text-emerald-400 mt-1">{{ s.profile.unlockedRegionsCount }}/{{ s.regions.length }}</p>
                      <p class="text-[11px] text-slate-400 mt-1">พื้นที่บนเกาะ</p>
                    </div>
                    <div class="rounded-2xl bg-slate-900/85 border border-slate-700/70 p-4">
                      <p class="text-[11px] text-slate-400">ของสะสม</p>
                      <p class="text-2xl font-extrabold text-amber-300 mt-1">{{ s.profile.discoveredCollectiblesCount }}/{{ s.collectibles.length }}</p>
                      <p class="text-[11px] text-slate-400 mt-1">ค้นพบแล้ว</p>
                    </div>
                    <div class="rounded-2xl bg-slate-900/85 border border-slate-700/70 p-4">
                      <p class="text-[11px] text-slate-400">ความสำเร็จ</p>
                      <p class="text-2xl font-extrabold text-sky-300 mt-1">{{ s.profile.unlockedAchievementsCount }}/{{ s.achievements.length }}</p>
                      <p class="text-[11px] text-slate-400 mt-1">หอเกียรติยศ</p>
                    </div>
                    <div class="rounded-2xl bg-slate-900/85 border border-slate-700/70 p-4">
                      <p class="text-[11px] text-slate-400">วินัย 30 วันล่าสุด</p>
                      <p class="text-2xl font-extrabold text-teal-300 mt-1">{{ s.signals.activeDaysLast30 }}</p>
                      <p class="text-[11px] text-slate-400 mt-1">วันที่มีการบันทึก</p>
                    </div>
                  </div>
                </div>

                <!-- Quick Interactive Island Preview -->
                <app-world-island
                  [regions]="s.regions"
                  [selectedCode]="world.selectedRegionCode()"
                  [selectedRegion]="world.selectedRegion()"
                  (selectRegion)="world.selectRegion($event)" />
              </div>
            }
            @case ('island') {
              <app-world-island
                [regions]="s.regions"
                [selectedCode]="world.selectedRegionCode()"
                [selectedRegion]="world.selectedRegion()"
                (selectRegion)="world.selectRegion($event)" />
            }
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
            @case ('achievements') {
              <app-world-achievements [achievements]="s.achievements" />
            }
            @case ('companion') {
              <app-world-companion
                [companion]="s.companion"
                [busy]="world.busyAction() === 'companion'"
                (saveCustomization)="world.updateCompanion($event)" />
            }
            @case ('events') {
              <app-world-events [events]="s.events" [storyChapters]="s.storyChapters ?? []" [history]="s.recentHistory" />
            }
          }
        }
      </main>
    </div>
  `
})
export class WorldShellComponent implements OnInit {
  @Input() embedded = false;
  readonly world = inject(WorldStateService);

  readonly tabs: { key: WorldTab; label: string; emoji: string }[] = [
    { key: 'overview', label: 'ภาพรวม', emoji: '🏝️' },
    { key: 'island', label: 'เกาะ & แผนที่', emoji: '🗺️' },
    { key: 'quests', label: 'ภารกิจ', emoji: '📜' },
    { key: 'collections', label: 'สมุดสะสม', emoji: '🌿' },
    { key: 'achievements', label: 'ความสำเร็จ', emoji: '🏆' },
    { key: 'companion', label: 'คู่หู', emoji: '🦊' },
    { key: 'events', label: 'เทศกาล & เรื่องราว', emoji: '✨' }
  ];

  ngOnInit(): void {
    void this.world.load();
  }
}
