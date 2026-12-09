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
    <div class="world-viewport" [class.embedded]="embedded">
      @if (world.state(); as s) {
        <div class="world-layout">
          <div class="world-canvas-wrap">
            <app-world-island
              [regions]="s.regions"
              [selectedCode]="world.selectedRegionCode()"
              [selectedRegion]="world.selectedRegion()"
              [companion]="s.companion"
              [timeOfDay]="world.timeOfDay()"
              [burstTrigger]="world.xpPopup()?.id ?? 0"
              (selectRegion)="world.selectRegion($event)" />
          </div>

          <aside class="world-side-panel" aria-label="แผงข้อมูลเกม Spendly World">
            <div class="stat-grid">
              <div class="stat-pill">
                <div class="stat-label">โซน</div>
                <div class="stat-val emerald">{{ s.profile.unlockedRegionsCount }}/{{ s.regions.length }}</div>
              </div>
              <div class="stat-pill">
                <div class="stat-label">สะสม</div>
                <div class="stat-val gold">{{ s.profile.discoveredCollectiblesCount }}/{{ s.collectibles.length }}</div>
              </div>
              <div class="stat-pill">
                <div class="stat-label">รางวัล</div>
                <div class="stat-val sky">{{ s.profile.unlockedAchievementsCount }}/{{ s.achievements.length }}</div>
              </div>
            </div>

            @if (world.selectedRegion(); as region) {
              <div class="side-card">
                <div class="side-card-head">
                  <span class="side-card-title">{{ region.nameTh }}</span>
                  <span class="status-chip" [class.unlocked]="region.isUnlocked">
                    {{ region.isUnlocked ? 'ปลดล็อก' : 'ล็อก' }}
                  </span>
                </div>
                @for (lm of region.landmarks; track lm.code) {
                  <div class="lm-item">
                    <div class="lm-head">
                      <span class="lm-title">{{ lm.nameTh }}</span>
                      <span class="lm-stage">ขั้น {{ lm.stage }}/{{ lm.maxStage }}</span>
                    </div>
                    <div class="xp-track">
                      <div class="xp-fill" [style.width.%]="lm.progressPercent"></div>
                    </div>
                  </div>
                }
              </div>
            }

            <div class="side-card companion-card">
              <div class="side-card-head">
                <span class="side-card-title">🦊 {{ s.companion.name }}</span>
                <span class="status-chip unlocked">คู่หู</span>
              </div>
              <p class="companion-quote">“{{ s.companion.greetingTh }}”</p>
            </div>
          </aside>
        </div>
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

      <!-- TOP-LEFT GAME HUD -->
      <div class="hud-top-left">
        <div class="hud-profile-pill">
          @if (!embedded) {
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
              <span class="hud-brand">SPENDLY WORLD</span>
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
      </div>

      <!-- TOP-RIGHT GAME HUD -->
      <div class="hud-top-right">
        <button type="button" (click)="world.cycleTimeOfDay()" [attr.aria-label]="'สลับเวลาฉาก: ' + timeLabel()" class="hud-btn">
          <span>{{ timeIcon() }}</span>
          <span class="hud-btn-text">{{ timeLabel() }}</span>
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

      <!-- MINI-MAP DRAWER -->
      @if (world.showMiniMap() && world.state(); as s) {
        <aside class="minimap-drawer" aria-label="แผนที่ย่อ 8 โซน">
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
        <div class="world-toast">{{ toastMsg }}</div>
      }

      <!-- BOTTOM FLOATING GAME DOCK -->
      <nav class="world-dock" aria-label="เมนูด็อกเกม Spendly World">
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
    </div>
  `,
  styles: [`
    :host{display:block;width:100%}
    .world-viewport{position:relative;width:100%;height:100dvh;overflow:hidden;background:#062825;color:#F1F5F9;user-select:none}
    .world-viewport.embedded{height:calc(100dvh - 158px);min-height:520px;border-radius:22px;border:1px solid rgba(16,185,129,.32);box-shadow:0 20px 40px rgba(0,0,0,.45)}
    .world-layout{display:flex;width:100%;height:100%}
    .world-canvas-wrap{position:relative;flex:1;height:100%;min-width:0}
    .world-side-panel{display:none;width:300px;height:100%;flex-direction:column;gap:12px;padding:62px 14px 78px;background:rgba(11,17,32,.82);backdrop-filter:blur(12px);border-left:1px solid rgba(16,185,129,.25);overflow-y:auto;z-index:20;box-sizing:border-box}
    @media(min-width:1024px){.world-side-panel{display:flex}}
    .stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}
    .stat-pill{background:rgba(15,23,42,.9);border:1px solid rgba(16,185,129,.25);border-radius:14px;padding:8px 4px}
    .stat-label{font-size:10px;color:#94A3B8}
    .stat-val{font-size:14px;font-weight:800;margin-top:2px}
    .stat-val.emerald{color:#6EE7B7}.stat-val.gold{color:#F4C76A}.stat-val.sky{color:#7DD3FC}
    .side-card{background:rgba(15,23,42,.88);border:1px solid rgba(16,185,129,.28);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:10px}
    .companion-card{background:rgba(6,40,37,.72)}
    .side-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .side-card-title{font-size:13px;font-weight:800;color:#fff}
    .status-chip{font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:#1E293B;color:#94A3B8}
    .status-chip.unlocked{background:rgba(16,185,129,.2);color:#6EE7B7}
    .lm-item{display:flex;flex-direction:column;gap:4px}
    .lm-head{display:flex;justify-content:space-between;font-size:11px}
    .lm-title{color:#6EE7B7;font-weight:700}.lm-stage{color:#94A3B8}
    .companion-quote{margin:0;font-size:11.5px;color:#D1FAE5;line-height:1.45}
    .world-center-state{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:linear-gradient(180deg,#0D4A42,#062825)}
    .loading-badge{width:54px;height:54px;border-radius:18px;background:rgba(16,185,129,.2);border:1px solid rgba(16,185,129,.45);display:flex;align-items:center;justify-content:center;font-size:26px}
    .state-text{margin:0;font-size:13px;font-weight:700;color:#A7F3D0}.state-text.error{color:#FDA4AF}
    .retry-btn{padding:8px 16px;border-radius:12px;border:0;background:#10B981;color:#062825;font-size:12px;font-weight:800;cursor:pointer}
    .hud-top-left{position:absolute;top:10px;left:10px;z-index:30;display:flex;flex-direction:column;gap:6px;max-width:62vw}
    .hud-profile-pill,.hud-btn,.minimap-drawer,.world-dock,.side-card,.stat-pill{background:rgba(11,17,32,.86);border:1px solid rgba(16,185,129,.35)}
    .hud-profile-pill{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    .hud-back-btn{width:30px;height:30px;border-radius:10px;background:#0F172A;border:1px solid #334155;color:#E2E8F0;display:flex;align-items:center;justify-content:center;text-decoration:none;flex-shrink:0}
    .hud-lv-badge{width:34px;height:34px;border-radius:10px;background:linear-gradient(135deg,#34D399,#059669);color:#062825;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;flex-shrink:0}
    .lv-lbl{font-size:8px;line-height:1}.lv-num{font-size:14px;line-height:1.05}
    .hud-meta{min-width:112px;flex:1}
    .hud-meta-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:800}
    .hud-brand{color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hud-xp-count{color:#6EE7B7;flex-shrink:0}
    .hud-bar-row{display:flex;align-items:center;gap:6px;margin-top:3px}
    .xp-track{flex:1;height:7px;border-radius:999px;background:#1E293B;overflow:hidden}
    .xp-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,#10B981,#F4C76A);transition:width .5s ease}
    .streak-pill{font-size:10px;font-weight:800;color:#F4C76A;flex-shrink:0}
    .hud-xp-popup{align-self:flex-start;padding:5px 12px;border-radius:999px;background:linear-gradient(90deg,#34D399,#F4C76A);color:#062825;font-size:11px;font-weight:900;box-shadow:0 8px 20px rgba(16,185,129,.45)}
    .hud-top-right{position:absolute;top:10px;right:10px;z-index:30;display:flex;align-items:center;gap:6px}
    .hud-btn{height:36px;padding:0 10px;border-radius:14px;color:#ECFDF5;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)}
    .hud-btn.active{background:#10B981;color:#062825;border-color:#6EE7B7}
    .hud-btn-text{display:none}@media(min-width:640px){.hud-btn-text{display:inline}}
    .minimap-drawer{position:absolute;top:52px;right:10px;z-index:35;width:240px;max-height:60%;overflow-y:auto;border-radius:18px;padding:10px;box-shadow:0 16px 36px rgba(0,0,0,.55);display:flex;flex-direction:column;gap:6px}
    .minimap-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:#6EE7B7;padding:2px 4px}
    .minimap-close,.game-modal-close{border-radius:999px;border:1px solid #334155;background:#0F172A;color:#CBD5E1;cursor:pointer}
    .minimap-close{width:24px;height:24px;font-size:12px}
    .minimap-item{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:12px;background:#0F172A;border:1px solid #1E293B;color:#E2E8F0;cursor:pointer}
    .minimap-item.selected{background:rgba(16,185,129,.18);border-color:#10B981;color:#fff}
    .mm-name{font-size:12px;font-weight:700}.mm-sub{font-size:10px;color:#94A3B8}
    .offline-pill{position:absolute;top:58px;left:10px;z-index:25;padding:4px 10px;border-radius:999px;background:rgba(245,158,11,.2);border:1px solid rgba(245,158,11,.45);color:#FDE68A;font-size:10px;font-weight:700}
    .world-toast{position:absolute;top:58px;left:50%;transform:translateX(-50%);z-index:50;padding:8px 14px;border-radius:14px;background:#10B981;color:#062825;font-size:12px;font-weight:800;box-shadow:0 10px 24px rgba(0,0,0,.4);max-width:88%;text-align:center}
    .world-dock{position:absolute;bottom:10px;left:50%;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:4px;padding:6px 8px;border-radius:22px;box-shadow:0 12px 30px rgba(0,0,0,.5);max-width:96%;overflow-x:auto}
    .dock-btn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:54px;padding:6px 8px;border-radius:15px;border:0;background:transparent;color:#E2E8F0;cursor:pointer}
    .dock-btn:hover{background:rgba(30,41,59,.8)}.dock-btn.active{background:#10B981;color:#062825;font-weight:800;box-shadow:0 4px 14px rgba(16,185,129,.4)}
    .dock-emoji{font-size:17px;line-height:1}.dock-label{font-size:10px;font-weight:700;margin-top:3px;white-space:nowrap}
    .dock-badge{position:absolute;top:1px;right:2px;min-width:15px;height:15px;padding:0 4px;border-radius:999px;background:#F4C76A;color:#062825;font-size:9px;font-weight:900;display:flex;align-items:center;justify-content:center}
    .game-modal-backdrop{position:absolute;inset:0;z-index:40;background:rgba(2,6,23,.7);display:flex;align-items:flex-end;justify-content:center}
    @media(min-width:640px){.game-modal-backdrop{align-items:center;padding:16px}}
    .game-modal{width:100%;max-width:720px;max-height:84%;display:flex;flex-direction:column;border-radius:22px 22px 0 0;background:#0B1120;border:1px solid rgba(16,185,129,.4);box-shadow:0 20px 50px rgba(0,0,0,.65);overflow:hidden}
    @media(min-width:640px){.game-modal{border-radius:22px}}
    .game-modal-header{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:rgba(6,40,37,.9);border-bottom:1px solid #1E293B}
    .game-modal-title-row{display:flex;align-items:center;gap:8px}.game-modal-title-row h2{margin:0;font-size:15px;font-weight:800;color:#fff}
    .game-modal-close{width:30px;height:30px;font-size:13px}
    .game-modal-body{flex:1;overflow-y:auto;padding:14px 16px}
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
