import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { WorldStateService } from './services/world-state.service';
import { WorldSfxService } from './services/world-sfx.service';
import { WorldClockService } from './services/world-clock.service';
import { WeatherService } from './services/weather.service';
import { FishingService } from './fishing/fishing.service';
import { FishingUiComponent } from './fishing/fishing-ui.component';
import { FishingShopComponent } from './fishing/fishing-shop.component';
import { AnglerRankModalComponent } from './fishing/angler-rank-modal.component';
import { FishStallUiComponent } from './fishing/fish-stall-ui.component';
import { FishBagUiComponent } from './fishing/fish-bag-ui.component';
import { AquariumHallUiComponent } from './fishing/aquarium-hall-ui.component';
import { AquariumService } from './fishing/aquarium.service';
import { FishingEventBoardUiComponent } from './fishing/fishing-event-board-ui.component';
import { FishingEventService } from './fishing/fishing-event.service';
import { FishStallService } from './fishing/fish-stall.service';
import { FishInventoryService } from './fishing/fish-inventory.service';
import { FishMarketService } from './fishing/fish-market.service';
import { EventCalendarService } from './events/event-calendar.service';
import { EventUiComponent } from './events/event-ui.component';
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
    WorldEventsComponent,
    FishingUiComponent,
    FishingShopComponent,
    AnglerRankModalComponent,
    FishStallUiComponent,
    FishBagUiComponent,
    AquariumHallUiComponent,
    FishingEventBoardUiComponent,
    EventUiComponent
  ],
  template: `
    <div class="world-viewport" [class.embedded]="embedded">
      @if (world.state(); as s) {
        <app-world-island
          [regions]="s.regions"
          [quests]="s.quests"
          [collectibles]="s.collectibles"
          [selectedCode]="world.selectedRegionCode()"
          [selectedRegion]="world.selectedRegion()"
          [companion]="s.companion"
          [timeOfDay]="clock.visualTimeOfDay()"
          [weather]="weatherSvc.sceneWeather()"
          [lockedFishingSpots]="fishing.anglerRank.lockedActiveSpots()"
          [quality]="world.quality()"
          [photoMode]="world.photoMode()"
          [embedded]="embedded"
          [burstTrigger]="world.xpPopup()?.id ?? 0"
          (selectRegion)="world.selectRegion($event)"
          (claimQuest)="world.claimQuest($event)"
          (discoverCollectible)="world.discoverCollectible($event)"
          (dailyGemCollected)="onDailyGemCollected($event)"
          (openQuests)="openModal('quests')"
          (openRoomModal)="openModal($event)" />
      } @else if (world.loading()) {
        <div class="world-center-state">
          <div class="loading-badge">🏝️</div>
          <p class="state-text">กำลังโหลดเกาะมรกต...</p>
        </div>
      } @else if (world.error()) {
        <div class="world-center-state">
          <p class="state-text error">{{ world.error() }}</p>
          <button type="button" (click)="world.load(true)" class="retry-btn">ลองโหลดใหม่</button>
        </div>
      }

      @if (!world.photoMode()) {
      <!-- UNIFIED TOP HUD BAR (pointer-events: none wrapper; auto only on interactive pills/buttons) -->
      <div class="hud-top-bar" [class.embedded]="embedded">
        <div class="hud-left-col">
          <div class="hud-profile-pill">
            @if (embedded) {
              <button type="button" (click)="exitWorld.emit()" aria-label="กลับหน้าการเงิน" class="hud-back-btn">
                <lucide-icon name="arrow-left" [size]="16" />
              </button>
            } @else {
              <a routerLink="/" aria-label="กลับหน้าการเงิน" class="hud-back-btn">
                <lucide-icon name="arrow-left" [size]="16" />
              </a>
            }
            <div class="hud-lv-badge">
              <span class="lv-lbl">LV</span>
              <span class="lv-num">{{ world.state()?.profile?.level ?? 1 }}</span>
            </div>
            <div class="hud-meta">
              <div class="hud-meta-top">
                <span class="hud-brand">SPENDLY WORLD <span class="ver-tag">v-world-16</span></span>
                @if (world.state(); as s) {
                  <span class="hud-xp-count">💎 {{ s.profile.totalXp }}</span>
                }
              </div>
              @if (world.state(); as s) {
                <div class="hud-bar-row">
                  <div class="xp-track">
                    <div class="xp-fill" [style.width.%]="(s.profile.xpIntoLevel / (s.profile.xpForNextLevel || 1)) * 100"></div>
                  </div>
                  <span class="streak-pill">🔥{{ s.profile.currentStreak }}</span>
                </div>
              }
            </div>
          </div>

          @if (world.xpPopup(); as pop) {
            <div class="hud-xp-popup">✨ +{{ pop.amount }} XP • {{ pop.label }}</div>
          }
          <div class="daily-gem-pill">💎 คริสตัลวันนี้ {{ dailyGemsCount }}/4</div>
        </div>

        <div class="hud-top-actions">
          <button type="button" (click)="fishing.openBag()" aria-label="เปิดกระเป๋าปลาและตลาดขายปลา" class="hud-btn">
            <span>🎒</span>
            <span class="hud-btn-text">กระเป๋าปลา ({{ fishInv.items().length }})</span>
          </button>
          <button type="button" (click)="fishStall.openModal()" aria-label="เปิดร้านขายปลาในหมู่บ้าน" class="hud-btn">
            <span>🏪</span>
            <span class="hud-btn-text">ร้านปลาของฉัน</span>
          </button>
          <button type="button" (click)="aquarium.openModal()" aria-label="เปิดพิพิธภัณฑ์ตู้ปลา" class="hud-btn">
            <span>🏛️</span>
            <span class="hud-btn-text">พิพิธภัณฑ์ ({{ aquarium.displayedCount() }})</span>
          </button>
          <button type="button" (click)="fishEvents.openBoard()" aria-label="เปิดกระดานอีเวนต์ตกปลาพิเศษ" class="hud-btn">
            <span>🌠</span>
            <span class="hud-btn-text">อีเวนต์ปลา ({{ fishEvents.activeEvents().length }})</span>
          </button>
          <button type="button" (click)="fishing.anglerRank.openModal()" aria-label="เปิดหน้า Angler Rank" class="hud-btn">
            <span>🏅</span>
            <span class="hud-btn-text">Rank {{ fishing.anglerRank.rank() }}</span>
          </button>
          <button
            type="button"
            (click)="sfx.toggleMute()"
            [attr.aria-label]="sfx.muted() ? 'เปิดเสียงเกม' : 'ปิดเสียงเกม'"
            class="hud-btn"
            [class.active]="!sfx.muted()">
            <span>{{ sfx.muted() ? '🔇' : '🔊' }}</span>
          </button>
          <span class="hud-btn" style="cursor:default" [attr.aria-label]="'ช่วงเวลาในเกม: ' + timeLabel() + ' ' + clock.formattedTime()">
            <span>{{ timeIcon() }}</span>
            <span class="hud-btn-text">{{ timeLabel() }} {{ clock.formattedTime() }}</span>
          </span>
          <span class="hud-btn" style="cursor:default" [attr.aria-label]="'สภาพอากาศปัจจุบัน: ' + weatherLabel()">
            <span>{{ weatherIcon() }}</span>
            <span class="hud-btn-text">{{ weatherLabel() }}</span>
          </span>
          <button type="button" (click)="onCycleQuality()" [attr.aria-label]="'ปรับคุณภาพกราฟิก: ' + world.quality()" class="hud-btn">
            <span>⚙️</span>
          </button>
          <button type="button" (click)="sfx.playTap(); world.photoMode.set(true)" aria-label="โหมดถ่ายภาพ" class="hud-btn">
            <span>📷</span>
          </button>
          <button
            type="button"
            (click)="world.showMiniMap.set(!world.showMiniMap())"
            aria-label="เปิดแผนที่โซน"
            class="hud-btn"
            [class.active]="world.showMiniMap()">
            <span>🗺️</span>
            <span class="hud-btn-text">แผนที่</span>
          </button>
        </div>
      </div>
      } @else {
        <div class="photo-bar">
          <button type="button" (click)="capturePhoto()" class="photo-snap-btn">📷 บันทึกภาพเกาะ</button>
          <button type="button" (click)="world.photoMode.set(false)" class="photo-exit-btn">✕ ออก</button>
        </div>
      }

      <!-- MINI-MAP DRAWER -->
      @if (world.showMiniMap() && world.state(); as s) {
        <aside class="minimap-drawer" [class.embedded]="embedded" aria-label="แผนที่ย่อ 8 โซน">
          <div class="minimap-head">
            <span>สำรวจทั้ง 8 โซน</span>
            <button type="button" (click)="world.showMiniMap.set(false)" class="minimap-close">✕</button>
          </div>
          @for (region of s.regions; track region.code) {
            <button
              type="button"
              (click)="jumpToRegion(region.code)"
              class="minimap-item"
              [class.selected]="world.selectedRegionCode() === region.code">
              <div style="min-width:0;text-align:left;">
                <div class="mm-name">{{ region.nameTh }}</div>
                <div class="mm-sub">{{ region.isUnlocked ? ('ขั้น ' + (region.landmarks[0]?.stage ?? 1) + '/5') : region.unlockRequirementTh }}</div>
              </div>
              <span>{{ region.isUnlocked ? '✨' : '🔒' }}</span>
            </button>
          }
        </aside>
      }

      @if (world.isOffline()) {
        <div class="offline-pill">ออฟไลน์ (อ่านอย่างเดียว)</div>
      }

      @if (world.toast(); as toastMsg) {
        <div class="world-toast" [class.embedded]="embedded">{{ toastMsg }}</div>
      }

      <!-- FLOATING GAME DOCK -->
      @if (!world.photoMode()) {
      <nav class="world-dock" [class.embedded]="embedded" aria-label="เมนูด็อกเกม Spendly World">
        <button
          type="button"
          (click)="openFishing()"
          class="dock-btn"
          [class.active]="fishing.phase() !== 'closed'">
          <span class="dock-emoji">🎣</span>
          <span class="dock-label">ตกปลา</span>
          @if (fishing.totalBaits() > 0) {
            <span class="dock-badge">{{ fishing.totalBaits() }}</span>
          }
        </button>
        @for (item of dockItems; track item.key) {
          <button
            type="button"
            (click)="openModal(item.key)"
            class="dock-btn"
            [class.active]="world.activeModal() === item.key">
            <span class="dock-emoji">{{ item.emoji }}</span>
            <span class="dock-label">{{ item.label }}</span>
            @if (item.key === 'quests' && world.claimableQuestsCount() > 0) {
              <span class="dock-badge">{{ world.claimableQuestsCount() }}</span>
            }
            @if (item.key === 'collections' && world.discoverableCollectiblesCount() > 0) {
              <span class="dock-badge">{{ world.discoverableCollectiblesCount() }}</span>
            }
          </button>
        }
      </nav>
      }

      <!-- GAME MODAL / BOTTOM SHEET -->
      @if (world.activeModal(); as modalKey) {
        @if (world.state(); as s) {
          <div class="game-modal-backdrop" (click)="closeModal()">
            <div class="game-modal" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
              <div class="game-modal-header">
                <div class="game-modal-title-row">
                  <span>{{ modalMeta(modalKey).emoji }}</span>
                  <h2>{{ modalMeta(modalKey).title }}</h2>
                </div>
                <button type="button" (click)="closeModal()" aria-label="ปิดหน้าต่าง" class="game-modal-close">✕</button>
              </div>
              <div class="game-modal-body">
                @switch (modalKey) {
                  @case ('quests') {
                    <app-world-quests [quests]="s.quests" [busyCode]="world.busyAction()" (claim)="world.claimQuest($event)" />
                  }
                  @case ('collections') {
                    <app-world-collections [collectibles]="s.collectibles" [busyCode]="world.busyAction()" (discover)="world.discoverCollectible($event)" />
                  }
                  @case ('companion') {
                    <app-world-companion [companion]="s.companion" [busy]="world.busyAction() === 'companion'" (saveCustomization)="world.updateCompanion($event)" />
                  }
                  @case ('achievements') {
                    <app-world-achievements [achievements]="s.achievements" />
                  }
                  @case ('events') {
                    <app-world-events [events]="s.events" [storyChapters]="s.storyChapters ?? []" [history]="s.recentHistory" />
                  }
                }
              </div>
            </div>
          </div>
        }
      }
      <!-- FISHING MINIGAME & SPOT SELECTOR OVERLAY -->
      <app-fishing-ui [playerLevel]="world.state()?.profile?.level ?? 1" />
      <app-fishing-shop />
      <app-angler-rank-modal />
      <app-fish-stall-ui />
      <app-fish-bag-ui />
      <app-aquarium-hall-ui />
      <app-fishing-event-board-ui />
      @if (!world.photoMode() && fishing.sceneSvc.sceneState() === 'WORLD' && !islandRef?.inHouse()) {
        <app-event-ui />
      }
    </div>
  `,
  styles: [`
    :host{display:block;width:100%}
    .world-viewport,.world-viewport *{box-sizing:border-box}
    .world-viewport{position:fixed;inset:0;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;z-index:9999;overflow:hidden;background:#062825;color:#F1F5F9;user-select:none;-webkit-user-select:none;touch-action:none;overscroll-behavior:contain}
    .world-center-state{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:linear-gradient(180deg,#0D4A42,#062825)}
    .loading-badge{width:54px;height:54px;border-radius:18px;background:rgba(16,185,129,.2);border:1px solid rgba(16,185,129,.45);display:flex;align-items:center;justify-content:center;font-size:26px}
    .state-text{margin:0;font-size:13px;font-weight:700;color:#A7F3D0}.state-text.error{color:#FDA4AF}
    .retry-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .hud-top-bar{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));left:calc(10px + env(safe-area-inset-left,0px));right:calc(10px + env(safe-area-inset-right,0px));max-width:calc(100vw - 20px);z-index:10020;display:flex;flex-direction:column;align-items:stretch;gap:6px;pointer-events:none}
    .hud-left-col{display:flex;flex-direction:column;gap:6px;min-width:0;max-width:100%;pointer-events:none}
    .hud-top-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px;align-self:flex-end;max-width:100%;pointer-events:auto}
    @media(min-width:640px){.hud-top-bar{flex-direction:row;align-items:flex-start;justify-content:space-between}.hud-left-col{max-width:440px}.hud-top-actions{align-self:flex-start}}
    .hud-profile-pill,.hud-btn,.minimap-drawer,.world-dock{background:rgba(11,17,32,.84);backdrop-filter:blur(10px);border:1px solid rgba(16,185,129,.36)}
    .hud-profile-pill{pointer-events:auto;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    .hud-back-btn{width:30px;height:30px;border-radius:10px;background:#0F172A;border:1px solid #334155;color:#E2E8F0;display:flex;align-items:center;justify-content:center;text-decoration:none;flex-shrink:0}
    .hud-lv-badge{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#34D399,#059669);color:#062825;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;flex-shrink:0}
    .lv-lbl{font-size:8px;line-height:1}.lv-num{font-size:14px;line-height:1.05}
    .hud-meta{min-width:0;flex:1}
    .hud-meta-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:800}
    .hud-brand{color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ver-tag{font-size:9px;font-weight:700;padding:1px 5px;border-radius:6px;background:rgba(16,185,129,.22);color:#6EE7B7;margin-left:3px;vertical-align:middle}.hud-xp-count{color:#6EE7B7;flex-shrink:0}
    .hud-bar-row{display:flex;align-items:center;gap:6px;margin-top:3px}
    .xp-track{flex:1;height:7px;border-radius:999px;background:#1E293B;overflow:hidden}
    .xp-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#10B981,#F4C76A);transition:width .5s ease}
    .streak-pill{font-size:10px;font-weight:800;color:#F4C76A;flex-shrink:0}
    .hud-xp-popup{pointer-events:auto;align-self:flex-start;padding:5px 12px;border-radius:999px;background:linear-gradient(90deg,#34D399,#F4C76A);color:#062825;font-size:11px;font-weight:900;box-shadow:0 8px 20px rgba(16,185,129,.45)}
    .daily-gem-pill{pointer-events:none;align-self:flex-start;padding:3px 10px;border-radius:999px;background:rgba(11,17,32,.78);border:1px solid rgba(244,199,106,.4);color:#FDE68A;font-size:10px;font-weight:800}
    .hud-btn{height:34px;padding:0 10px;border-radius:12px;color:#ECFDF5;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)}
    .hud-btn.active{background:#10B981;color:#062825;border-color:#6EE7B7}
    .hud-btn-text{display:none}@media(min-width:640px){.hud-btn-text{display:inline}}
    .minimap-drawer{position:fixed;top:106px;right:52px;z-index:10035;width:240px;max-height:56%;overflow-y:auto;border-radius:18px;padding:10px;box-shadow:0 16px 36px rgba(0,0,0,.55);display:flex;flex-direction:column;gap:6px;pointer-events:auto}
    .minimap-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:#6EE7B7;padding:2px 4px}
    .minimap-close,.game-modal-close{border-radius:999px;border:1px solid #334155;background:#0F172A;color:#CBD5E1;cursor:pointer}
    .minimap-close{width:24px;height:24px;font-size:12px}
    .minimap-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:12px;background:#0F172A;border:1px solid #1E293B;color:#E2E8F0;cursor:pointer}
    .minimap-item.selected{background:rgba(16,185,129,.18);border-color:#10B981;color:#fff}
    .mm-name{font-size:12px;font-weight:700}.mm-sub{font-size:10px;color:#94A3B8}
    .offline-pill{position:absolute;top:102px;left:10px;z-index:25;padding:4px 10px;border-radius:999px;background:rgba(245,158,11,.2);border:1px solid rgba(245,158,11,.45);color:#FDE68A;font-size:10px;font-weight:700;pointer-events:none}
    .world-toast{position:absolute;top:102px;left:50%;transform:translateX(-50%);z-index:50;padding:8px 14px;border-radius:14px;background:#10B981;color:#062825;font-size:12px;font-weight:800;box-shadow:0 10px 24px rgba(0,0,0,.4);max-width:88%;text-align:center;pointer-events:none}
    .world-dock{position:fixed;bottom:calc(14px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:10020;display:flex;align-items:center;gap:4px;padding:6px 8px;border-radius:22px;box-shadow:0 12px 30px rgba(0,0,0,.5);max-width:calc(100vw - 16px);overflow-x:auto;pointer-events:auto}
    .dock-btn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:54px;padding:6px 8px;border-radius:15px;border:0;background:transparent;color:#E2E8F0;cursor:pointer}
    .dock-btn:hover{background:rgba(30,41,59,.8)}.dock-btn.active{background:#10B981;color:#062825;font-weight:800;box-shadow:0 4px 14px rgba(16,185,129,.4)}
    .dock-emoji{font-size:17px;line-height:1}.dock-label{font-size:10px;font-weight:700;margin-top:3px;white-space:nowrap}
    .dock-badge{position:absolute;top:1px;right:2px;min-width:15px;height:15px;padding:0 4px;border-radius:999px;background:#F4C76A;color:#062825;font-size:9px;font-weight:900;display:flex;align-items:center;justify-content:center}
    .game-modal-backdrop{position:fixed;inset:0;z-index:10120;background:rgba(2,6,23,.74);display:flex;align-items:flex-end;justify-content:center}
    @media(min-width:640px){.game-modal-backdrop{align-items:center;padding:16px}}
    .game-modal{width:100%;max-width:720px;max-height:84%;display:flex;flex-direction:column;border-radius:22px 22px 0 0;background:#0B1120;border:1px solid rgba(16,185,129,.4);box-shadow:0 20px 50px rgba(0,0,0,.65);overflow:hidden}
    @media(min-width:640px){.game-modal{border-radius:22px}}
    .game-modal-header{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:rgba(6,40,37,.9);border-bottom:1px solid #1E293B}
    .game-modal-title-row{display:flex;align-items:center;gap:8px}.game-modal-title-row h2{margin:0;font-size:15px;font-weight:800;color:#fff}
    .game-modal-close{width:30px;height:30px;font-size:13px}
    .game-modal-body{flex:1;overflow-y:auto;padding:14px 16px}
    .photo-bar{position:absolute;bottom:calc(20px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:40;display:flex;gap:8px;padding:6px;border-radius:999px;background:rgba(11,17,32,.86);border:1px solid rgba(16,185,129,.45);backdrop-filter:blur(10px)}
    .photo-snap-btn{padding:8px 14px;border-radius:999px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .photo-exit-btn{padding:8px 12px;border-radius:999px;border:1px solid #334155;background:#0F172A;color:#E2E8F0;font-size:12px;font-weight:700;cursor:pointer}
  `]
})
export class WorldShellComponent implements OnInit, OnDestroy {
  @ViewChild(WorldIslandComponent) islandRef?: WorldIslandComponent;
  @Input() embedded = false;
  @Output() exitWorld = new EventEmitter<void>();
  readonly world = inject(WorldStateService);
  readonly sfx = inject(WorldSfxService);
  readonly clock = inject(WorldClockService);
  readonly weatherSvc = inject(WeatherService);
  readonly fishing = inject(FishingService);
  readonly fishInv = inject(FishInventoryService);
  readonly fishMarket = inject(FishMarketService);
  readonly fishStall = inject(FishStallService);
  readonly aquarium = inject(AquariumService);
  readonly fishEvents = inject(FishingEventService);
  readonly eventCal = inject(EventCalendarService);
  dailyGemsCount = 0;

  readonly dockItems: { key: DockModalKey; label: string; emoji: string; title: string }[] = [
    { key: 'quests', label: 'ภารกิจ', emoji: '📜', title: 'กระดานภารกิจประจำเกาะ' },
    { key: 'collections', label: 'สะสม', emoji: '🌿', title: 'สมุดสะสมแห่งเกาะมรกต' },
    { key: 'companion', label: 'คู่หู', emoji: '🦊', title: 'ปรับแต่งคู่หู น้องมรกต' },
    { key: 'achievements', label: 'รางวัล', emoji: '🏆', title: 'หอเกียรติยศและความสำเร็จ' },
    { key: 'events', label: 'เรื่องราว', emoji: '✨', title: 'เทศกาล & เรื่องราวของเกาะ' }
  ];

  ngOnInit(): void {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    try {
      const d = new Date();
      const key = `spendly_world_daily_gems_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const raw = localStorage.getItem(key);
      this.dailyGemsCount = raw ? (JSON.parse(raw) as number[]).length : 0;
    } catch {}
    void this.world.load().then(() => {
      const s = this.world.state();
      if (s) {
        this.fishing.initForUser(s.profile.userId, s.signals, s.profile.currentStreak);
        this.fishInv.initForUser(s.profile.userId);
        this.fishMarket.initForUser(s.profile.userId);
        this.fishStall.initForUser(s.profile.userId);
        this.aquarium.initForUser(s.profile.userId);
        this.fishEvents.initForUser(s.profile.userId);
        this.eventCal.initForUser(s.profile.userId);
      }
    });
    this.fishing.onTravelRequest = (spot) => {
      this.islandRef?.startFishingTravel(spot, () => this.fishing.onArrivedAtSpot(spot.id));
    };
    this.fishing.onSkipTravelRequest = (spot) => {
      this.islandRef?.teleportToFishingSpot(spot);
    };
    this.fishing.onFishingAction = (action, spot) => {
      this.islandRef?.handleFishingAction(action, spot);
    };
    this.fishing.onExitFishing = () => {
      this.islandRef?.exitFishingView();
    };
    this.fishing.anglerRank.onSpotUnlocked = (spot) => {
      this.islandRef?.playSpotUnlockAnimation(spot);
    };
    this.fishStall.onCustomerVisit3D = () => {
      this.islandRef?.focusHarborStall();
    };
  }

  openFishing(): void {
    this.world.activeModal.set(null);
    this.world.showMiniMap.set(false);
    this.fishing.openSpotSelector();
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
  }

  openModal(key: DockModalKey): void {
    this.sfx.playCardOpen();
    this.world.showMiniMap.set(false);
    this.world.activeModal.set(this.world.activeModal() === key ? null : key);
  }

  closeModal(): void {
    this.sfx.playTap();
    this.world.activeModal.set(null);
  }

  jumpToRegion(code: string): void {
    this.sfx.playTap();
    void this.world.selectRegion(code);
    this.world.showMiniMap.set(false);
  }

  modalMeta(key: DockModalKey) {
    return this.dockItems.find((d) => d.key === key) ?? this.dockItems[0];
  }

  timeIcon(): string {
    switch (this.clock.timeBand()) {
      case 'dawn': return '🌅';
      case 'dusk': return '🌇';
      case 'night': return '🌙';
      default: return '☀️';
    }
  }

  timeLabel(): string {
    switch (this.clock.timeBand()) {
      case 'dawn': return 'เช้า';
      case 'dusk': return 'เย็น';
      case 'night': return 'ดึก';
      default: return 'กลางวัน';
    }
  }

  weatherIcon(): string {
    switch (this.weatherSvc.sceneWeather()) {
      case 'rain': return '🌧️';
      case 'wind': return '🍃';
      case 'snow': return '❄️';
      default: return '🌤️';
    }
  }

  weatherLabel(): string {
    switch (this.weatherSvc.sceneWeather()) {
      case 'rain': return 'ฝนตก';
      case 'wind': return 'เมฆครึ้ม';
      case 'snow': return 'หิมะตก';
      default: return 'ฟ้าใส';
    }
  }

  onDailyGemCollected(count: number): void {
    this.dailyGemsCount = count;
    if (count >= 4) {
      this.world.triggerXpPopup(10, 'เก็บคริสตัลครบ 4/4 วันนี้! 🎉');
      this.world.showToast('ยินดีด้วย! เก็บคริสตัลประจำวันครบ 4/4 แล้ว 🎉');
    } else {
      this.world.triggerXpPopup(10, `คริสตัลวันนี้ ${count}/4`);
    }
  }

  capturePhoto(): void {
    this.sfx.playCardOpen();
    const ok = this.islandRef?.captureScreenshot();
    this.world.showToast(ok ? 'บันทึกภาพ Spendly World แล้ว 📸' : 'ไม่สามารถบันทึกภาพได้ในขณะนี้');
  }

  onCycleQuality(): void {
    this.sfx.playTap();
    this.world.cycleQuality();
    const q = this.world.quality();
    const label = q === 'high' ? 'สูง (High)' : q === 'low' ? 'ประหยัด (Low)' : 'ปานกลาง (Medium)';
    this.world.showToast(`⚙️ คุณภาพกราฟิก: ${label}`);
  }
}
