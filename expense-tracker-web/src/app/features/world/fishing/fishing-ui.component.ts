import { CommonModule } from '@angular/common';
import { Component, Input, ViewEncapsulation, inject } from '@angular/core';
import { FishingService } from './fishing.service';
import { FishJournalService } from './fish-journal.service';
import {
  BAIT_CATALOG,
  FISHING_SPOTS,
  FishSpeciesConfig,
  KNOWLEDGE_LEVEL_META,
  RARITY_META,
  TIME_BAND_LABELS,
  WorldWeatherKind,
  formatSizeDisplay
} from './fishing.config';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';

@Component({
  selector: 'app-fishing-ui',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule],
  template: `
    @if (fishing.baitToast(); as bt) {
      <div class="f-toast">{{ bt }}</div>
    }

    <!-- 1. Spot Selector Modal -->
    @if (fishing.phase() === 'spot-list') {
      <div class="f-backdrop" (click)="fishing.closeFishing()">
        <div class="f-modal" (click)="$event.stopPropagation()">
          <header class="f-head">
            <div>
              <h3 class="f-title">🎣 เลือกจุดตกปลา</h3>
              <p class="f-sub">
                🕒 {{ clock.formattedTime() }} ({{ clock.timeBandLabel() }}) • 🌤️ {{ weather.weatherLabel() }}
                @if (fishing.rareBonusMultiplier() > 1) {
                  <span class="f-bonus">• โบนัสคุมงบ หายาก ×{{ fishing.rareBonusMultiplier() }}</span>
                }
              </p>
            </div>
            <div class="f-head-acts">
              <button type="button" class="f-shop-btn" (click)="fishing.anglerRank.openModal()">
                🏅 Rank {{ fishing.anglerRank.rank() }}
              </button>
              <button type="button" class="f-shop-btn" (click)="fishing.openShop()">
                🏪 ร้านขาย (🪙 {{ fishing.data().coins | number }})
              </button>
              <button type="button" class="f-close" (click)="fishing.closeFishing()">✕</button>
            </div>
          </header>

          <!-- 24-Hour Weather Forecast Strip (2-hour blocks) + Opt-In Legendary Alert -->
          <div class="f-watch-strip">
            <div class="f-head" style="margin-bottom:4px">
              <span class="watch-title" style="margin:0">🌤️ พยากรณ์อากาศ 24 ชม. (ทุก 2 ชม.)</span>
              <button type="button" class="f-dev-btn" (click)="fishing.toggleLegendaryAlerts()">
                {{ fishing.data().alertsEnabled ? '🔔 แจ้งเตือนปลาตำนาน: เปิด (≤2/วัน)' : '🔕 แจ้งเตือนปลาตำนาน: ปิด' }}
              </button>
            </div>
            <div class="watch-chips">
              @for (fc of weather.getForecast24h(); track fc.startMs) {
                <span class="watch-chip">{{ fc.labelHour }} {{ fc.icon }}</span>
              }
            </div>
            @if (fishing.upcomingKnownLegendaryForecast().length > 0) {
              <div style="margin-top:5px;color:#fde68a;font-size:10px;font-weight:700">
                @for (lf of fishing.upcomingKnownLegendaryForecast().slice(0, 2); track lf.species.id) {
                  <div>👑 {{ lf.species.nameTh }} จะตรงเงื่อนไขที่ {{ lf.spotName }} เวลา {{ lf.hourLabel }} ({{ lf.weatherLabel }}{{ lf.isAlt ? ' • ช่วงเย็น ×0.5' : '' }})</div>
                }
              </div>
            }
          </div>

          <!-- Bait Selector Belt -->
          <div class="f-bait-bar">
            @for (b of baits; track b.id) {
              <button
                type="button"
                class="f-bait-chip"
                [class.active]="fishing.selectedBait() === b.id"
                [disabled]="(fishing.data().baits[b.id] || 0) <= 0"
                (click)="fishing.chooseBait(b.id)"
                [title]="b.descriptionTh + ' (' + b.earnRuleTh + ')'">
                <span>{{ b.icon }} {{ b.nameTh }}</span>
                <strong>×{{ fishing.data().baits[b.id] || 0 }}</strong>
              </button>
            }
          </div>

          <!-- 5 Fishing Spots -->
          <div class="f-spot-list">
            @for (spot of spots; track spot.id) {
              @let unlocked = fishing.anglerRank.isSpotUnlocked(spot);
              @let countNow = fishing.getAvailableCountForSpot(spot.id);
              @let visited = fishing.data().visitedSpots.includes(spot.id);
              <article class="f-spot-card" [class.locked]="!unlocked">
                <div class="f-spot-info">
                  <div class="f-spot-row">
                    <h4 class="f-spot-name">{{ spot.nameTh }}</h4>
                    <span class="f-stars">{{ difficultyStars(spot.difficultyStars) }}</span>
                    @if (!spot.comingSoon) {
                      <span class="f-avail-pill">🐟 ตอนนี้ {{ countNow }} ชนิด</span>
                      <span class="f-tag">⏭️ ช่วงถัดไป {{ fishing.getNextSlotAvailableCountForSpot(spot.id) }} ชนิด</span>
                    }
                  </div>
                  <p class="f-spot-desc">{{ spot.descriptionTh }}</p>
                  <div class="f-spot-tags">
                    <span class="f-tag">⚡ {{ spot.hazardLabelTh }}</span>
                    @if (spot.comingSoon) {
                      <span class="f-tag lock">🔒 เร็วๆ นี้ (Rank {{ spot.requiredRank }})</span>
                    } @else if (!unlocked) {
                      <span class="f-tag lock">🔒 ต้องถึง Rank {{ spot.requiredRank }}</span>
                    } @else if (visited) {
                      <span class="f-tag ok">✓ เคยไปแล้ว (ข้ามการเดินได้)</span>
                    } @else {
                      <span class="f-tag">🚶 เดินไปตามเส้นทางดิน</span>
                    }
                    @if (journal.hasGuide(spot.id)) {
                      <span class="f-tag guide">📘 มีคู่มือแล้ว</span>
                    }
                  </div>
                </div>
                <button
                  type="button"
                  class="f-go-btn"
                  [disabled]="!unlocked"
                  (click)="fishing.selectSpotAndTravel(spot.id, playerLevel)">
                  {{ unlocked ? 'ไปตกปลา' : 'ล็อก' }}
                </button>
              </article>
            }
          </div>

          <!-- Dev-only Testing Control Panel -->
          @if (clock.isDev) {
            <div class="f-dev-box">
              <span class="f-dev-lbl">DEV:</span>
              <button type="button" class="f-dev-btn" (click)="clock.setDevHour(6)">06:00</button>
              <button type="button" class="f-dev-btn" (click)="clock.setDevHour(12)">12:00</button>
              <button type="button" class="f-dev-btn" (click)="clock.setDevHour(18)">18:00</button>
              <button type="button" class="f-dev-btn" (click)="clock.setDevHour(22)">22:00</button>
              <button type="button" class="f-dev-btn" (click)="clock.setDevHour(null)">เวลาจริง</button>
              @for (w of devWeathers; track w.id) {
                <button type="button" class="f-dev-btn" (click)="weather.setDevWeather(w.id)">{{ w.label }}</button>
              }
              <button type="button" class="f-dev-btn gold" (click)="fishing.devAddCoins(5000)">+5,000 เหรียญ</button>
              <button type="button" class="f-dev-btn gold" (click)="fishing.devForceLegendaryCondition('tiger-shark')">บังคับปลาตำนาน</button>
              <button type="button" class="f-dev-btn danger" (click)="fishing.devResetJournal()">ล้างสมุด</button>
            </div>
          }
        </div>
      </div>
    }

    <!-- 2. Traveling HUD -->
    @if (fishing.phase() === 'traveling') {
      <div class="f-travel-bar">
        <div class="f-travel-text">
          <strong>🚶 กำลังเดินไปยัง {{ fishing.activeSpot().nameTh }}...</strong>
          <span>เดินตามเส้นทางดินบนเกาะ</span>
        </div>
        <div class="f-travel-acts">
          @if (fishing.canSkipTravel()) {
            <button type="button" class="f-btn gold" (click)="fishing.skipTravel()">⚡ ข้ามการเดิน</button>
          }
          <button type="button" class="f-btn ghost" (click)="fishing.closeFishing()">ยกเลิก</button>
        </div>
      </div>
    }

    <!-- 3. Active Fishing Minigame HUD -->
    @if (
      fishing.phase() === 'ready' ||
      fishing.phase() === 'casting' ||
      fishing.phase() === 'waiting' ||
      fishing.phase() === 'bite' ||
      fishing.phase() === 'struggling' ||
      fishing.phase() === 'escaped' ||
      fishing.phase() === 'snapped'
    ) {
      <div class="f-game-hud">
        <div class="f-game-top">
          <div class="f-spot-badge">
            🎣 <strong>{{ fishing.activeSpot().nameTh }}</strong>
            <span>• {{ clock.timeBandLabel() }} • {{ weather.weatherLabel() }} • เบ็ด Lv.{{ journal.rodTier() }} • 🪙 {{ fishing.data().coins | number }}</span>
          </div>
          <div class="f-top-btns">
            <button type="button" class="f-shop-mini" (click)="fishing.openShop()">🏪 ร้าน</button>
            <button type="button" class="f-exit-btn" (click)="fishing.closeFishing()">ออก</button>
          </div>
        </div>

        <!-- Pocket Watch (นาฬิกาพก) live schedule strip when owned -->
        @if (journal.hasWatch() && fishing.phase() === 'ready') {
          <div class="f-watch-strip">
            <span class="watch-title">⏱️ นาฬิกาพก (ช่วงเวลาปลาจุดนี้):</span>
            <div class="watch-chips">
              @for (sp of fishing.activeSpotSpecies().slice(0, 6); track sp.id) {
                <span class="watch-chip">
                  {{ sp.nameTh }}: {{ formatTimeBands(sp) }}
                </span>
              }
            </div>
          </div>
        }

        <!-- Water Minigame Stage -->
        @if (fishing.phase() === 'casting' || fishing.phase() === 'waiting' || fishing.phase() === 'bite') {
          @let pending = fishing.pendingCatch();
          @let isLegend = pending?.species?.rarity === 'legendary';
          <div class="f-water-stage" [class.biting]="fishing.phase() === 'bite'" [class.legend-stage]="isLegend">
            <!-- Approaching Fish Shadow -->
            @if (fishing.phase() === 'waiting' || fishing.phase() === 'bite') {
              <div
                class="f-fish-shadow"
                [class.legendary]="isLegend"
                [style.left.%]="12 + fishing.shadowProgress() * 0.34"
                [style.transform]="'scale(' + shadowScale() + ')'">
                <span class="f-shadow-body"></span>
                <span class="f-shadow-tail"></span>
              </div>

              <!-- Magnifier (แว่นขยาย) rarity indicator -->
              @if (journal.hasMagnifier() && pending) {
                <span
                  class="f-mag-badge"
                  [style.borderColor]="rarityMeta[pending.species.rarity].color"
                  [style.color]="rarityMeta[pending.species.rarity].color">
                  🔍 {{ rarityMeta[pending.species.rarity].labelTh }}
                </span>
              }
            }

            <!-- Bobber (with River current drift & Harbor fake wave shake!) -->
            <div
              class="f-bobber"
              [class.dip]="fishing.phase() === 'bite'"
              [class.fake]="fishing.waveFakeShake()"
              [style.marginLeft.px]="fishing.bobberDriftPx()">
              <div class="f-bobber-ring"></div>
              <div class="f-bobber-dot"></div>
            </div>

            <div class="f-stage-hint">
              @if (fishing.phase() === 'casting') {
                <span>กำลังเหวี่ยงสายเบ็ด...</span>
              } @else if (fishing.phase() === 'waiting') {
                @if (isLegend) {
                  <span class="legend-hint-txt">✨ เงาปลาขนาดมหึมาเรืองแสงสีทองกำลังว่ายเข้ามา!</span>
                } @else {
                  <span>เงาปลากำลังว่ายเข้ามาใกล้ทุ่น... รอทุ่นจม!</span>
                }
              } @else if (fishing.phase() === 'bite') {
                <span class="bite-alert">⚡ ทุ่นจมแล้ว! แตะดึงทันที! ({{ fishing.biteWindowMs() }}ms)</span>
              }
            </div>
          </div>
        }

        <!-- Struggle Phase ("ดึงสู้") for Legendary Fish -->
        @if (fishing.phase() === 'struggling') {
          @let pending = fishing.pendingCatch();
          <div class="f-struggle-stage" [class.thrashing]="fishing.struggleThrashing()">
            <div class="st-head">
              <span class="st-title">⚔️ ดึงสู้กับปลาตำนาน! {{ pending?.species?.nameTh }}</span>
              <span class="st-state" [class.warn]="fishing.struggleThrashing()">
                {{ fishing.struggleThrashing() ? '🔥 ปลาดิ้นแรง! ปล่อยปุ่มก่อน!' : '✅ จังหวะดี! กดค้างเพื่อดึง!' }}
              </span>
            </div>

            <div class="st-meter">
              <div class="st-lbl">
                <span>แรงตึงสายเบ็ด (อย่าให้ถึง 100%)</span>
                <strong>{{ fishing.struggleTension() }}%</strong>
              </div>
              <div class="st-track">
                <div class="st-safe-zone"></div>
                <div
                  class="st-fill tension"
                  [class.danger]="fishing.struggleTension() >= 78"
                  [style.width.%]="fishing.struggleTension()"></div>
              </div>
            </div>

            <div class="st-meter">
              <div class="st-lbl">
                <span>ระยะดึงเข้าฝั่ง</span>
                <strong>{{ fishing.struggleProgress() }}%</strong>
              </div>
              <div class="st-track">
                <div class="st-fill prog" [style.width.%]="fishing.struggleProgress()"></div>
              </div>
            </div>

            <button
              type="button"
              class="f-hold-btn"
              [class.holding]="fishing.isHoldingReel()"
              (pointerdown)="fishing.setHoldingReel(true)"
              (pointerup)="fishing.setHoldingReel(false)"
              (pointerleave)="fishing.setHoldingReel(false)"
              (pointercancel)="fishing.setHoldingReel(false)">
              {{ fishing.isHoldingReel() ? '⚡ กำลังดึงสู้! (ปล่อยเมื่อแดง)' : '✊ กดค้างเพื่อดึงเบ็ดสู้!' }}
            </button>
          </div>
        }

        @if (fishing.phase() === 'escaped') {
          <div class="f-escaped-msg">💨 ปลาหลุดไปแล้ว! รอจังหวะทุ่นจมแล้วค่อยแตะนะ</div>
        }

        @if (fishing.phase() === 'snapped') {
          <div class="f-snapped-msg">💥 {{ fishing.snapReason() || 'สายเบ็ดขาด!' }}</div>
        }

        <!-- Quick Bait Switch when ready -->
        @if (fishing.phase() === 'ready' || fishing.phase() === 'escaped' || fishing.phase() === 'snapped') {
          <div class="f-mini-baits">
            @for (b of baits; track b.id) {
              <button
                type="button"
                class="f-mini-bait"
                [class.active]="fishing.selectedBait() === b.id"
                [disabled]="(fishing.data().baits[b.id] || 0) <= 0"
                (click)="fishing.chooseBait(b.id)">
                {{ b.icon }} {{ fishing.data().baits[b.id] || 0 }}
              </button>
            }
          </div>
        }

        <!-- Main Action Button -->
        @if (fishing.phase() !== 'struggling') {
          <div class="f-action-row">
            @if (fishing.phase() === 'ready' || fishing.phase() === 'escaped' || fishing.phase() === 'snapped') {
              <button type="button" class="f-main-btn cast" (click)="fishing.castLine()">
                🎣 เหวี่ยงเบ็ด ({{ activeBaitName() }})
              </button>
            } @else if (fishing.phase() === 'casting') {
              <button type="button" class="f-main-btn wait" disabled>กำลังเหวี่ยงสาย...</button>
            } @else if (fishing.phase() === 'waiting') {
              <button type="button" class="f-main-btn wait" (click)="fishing.reelIn()">
                รอทุ่นจม... (อย่าเพิ่งดึง)
              </button>
            } @else if (fishing.phase() === 'bite') {
              <button type="button" class="f-main-btn bite" (click)="fishing.reelIn()">
                ⚡ แตะดึงเบ็ดเดี๋ยวนี้!
              </button>
            }
          </div>
        }
      </div>
    }

    <!-- 4. Caught Fish Card Modal -->
    @if (fishing.phase() === 'caught' && fishing.lastCatch(); as c) {
      @let rMeta = rarityMeta[c.species.rarity];
      <div class="f-backdrop" (click)="fishing.castLine()">
        <div
          class="f-catch-card"
          [class.trophy-card]="c.isTrophy"
          [style.--rarity-color]="rMeta.color"
          (click)="$event.stopPropagation()">
          <div class="f-catch-glow"></div>
          <div class="f-catch-badges">
            <span class="f-rarity-pill" [style.background]="rMeta.color">{{ rMeta.labelTh }}</span>
            @if (c.isTrophy) {
              <span class="f-trophy-pill">🏆 Trophy (×2 เหรียญ)</span>
            }
            @if (c.isNewSpecies) {
              <span class="f-new-pill">✨ ชนิดใหม่ในสมุดปลา!</span>
            } @else if (c.isNewRecord) {
              <span class="f-rec-pill">📏 สถิติใหม่!</span>
            }
            @if (c.newLevel > c.prevLevel) {
              <span class="f-lvl-pill">📚 ความรู้ Lv.{{ c.newLevel }} ({{ knowledgeMeta[c.newLevel].labelTh }})</span>
            }
            @if (fishing.anglerRank.lastXpGain(); as xpG) {
              <span class="f-lvl-pill">🏅 +{{ xpG.total }} Angler XP</span>
            }
          </div>

          <div class="f-catch-icon" [style.color]="c.species.tintHex">🐟</div>
          <h3 class="f-catch-name">{{ c.species.nameTh }}</h3>
          <p class="f-catch-lore">{{ c.species.loreTh }}</p>

          <div class="f-catch-stats">
            <div>
              <span>ขนาด</span>
              <strong>{{ formatSize(c.species, c.sizeCm) }}</strong>
            </div>
            <div>
              <span>เหรียญที่ได้รับ</span>
              <strong>🪙 +{{ c.price | number }}</strong>
            </div>
          </div>

          <div class="f-catch-actions">
            <button type="button" class="f-btn primary" (click)="fishing.castLine()">🎣 ตกต่อเลย</button>
            <button type="button" class="f-btn ghost" (click)="fishing.closeFishing()">เสร็จสิ้น</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .f-toast{position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:10130;background:#0a1c2a;border:1px solid #34d399;color:#ecfdf5;padding:7px 14px;border-radius:99px;font:700 12px/1.3 inherit;pointer-events:none;max-width:92vw;text-align:center}
    .f-backdrop{position:fixed;inset:0;z-index:10105;background:#050d18b3;backdrop-filter:blur(8px);display:grid;place-items:center;padding:14px}
    .f-modal{width:min(560px,100%);max-height:86vh;overflow-y:auto;background:#0b1929;border:1px solid #38bdf866;border-radius:20px;padding:15px;color:#f8fafc}
    .f-head,.f-game-top,.st-head,.st-lbl,.f-spot-card,.f-travel-bar{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .f-head{align-items:flex-start;margin-bottom:10px}
    .f-head-acts,.f-top-btns,.f-travel-acts,.f-bait-bar,.f-spot-tags,.f-dev-box,.f-mini-baits,.f-catch-badges,.watch-chips,.f-spot-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
    .f-shop-btn,.f-shop-mini{padding:5px 9px;border-radius:9px;border:1px solid #f59e0b;background:#fbbf2429;color:#fde68a;font:800 11px/1 inherit;cursor:pointer}
    .f-title{margin:0;font:800 17px/1.2 inherit}.f-sub{margin:3px 0 0;font-size:11px;color:#94a3b8}.f-bonus{color:#34d399;font-weight:700}
    .f-close,.f-exit-btn{padding:5px 9px;border-radius:9px;border:1px solid #ffffff29;background:#ffffff14;color:#e2e8f0;font-size:11px;cursor:pointer}
    .f-bait-bar{margin-bottom:10px}
    .f-bait-chip,.f-mini-bait{display:flex;align-items:center;gap:4px;padding:5px 9px;border-radius:99px;border:1px solid #94a3b840;background:#ffffff0d;color:#e2e8f0;font-size:11px;cursor:pointer}
    .f-bait-chip.active,.f-mini-bait.active{border-color:#34d399;background:#10b98142;color:#fff}
    .f-bait-chip:disabled,.f-mini-bait:disabled,.f-go-btn:disabled{opacity:.38;cursor:not-allowed}
    .f-spot-list,.f-game-hud,.f-struggle-stage,.st-meter,.f-travel-text{display:flex;flex-direction:column;gap:8px}
    .f-spot-card{padding:10px;border-radius:14px;background:#ffffff0d;border:1px solid #94a3b82e}
    .f-spot-card.locked{opacity:.55}.f-spot-name{margin:0;font:800 14px/1.2 inherit}.f-spot-desc{margin:3px 0 5px;font-size:11px;color:#cbd5e1}
    .f-avail-pill,.f-tag,.f-rarity-pill,.f-trophy-pill,.f-new-pill,.f-rec-pill,.f-lvl-pill{padding:2px 8px;border-radius:99px;font:800 10.5px/1.3 inherit}
    .f-avail-pill,.f-tag.guide,.f-lvl-pill{background:#38bdf833;color:#bae6fd}
    .f-tag{background:#ffffff14;color:#cbd5e1}.f-tag.ok,.f-rec-pill{background:#10b98138;color:#6ee7b7}.f-tag.lock{background:#f43f5e33;color:#fda4af}
    .f-go-btn,.f-main-btn,.f-hold-btn,.f-btn{border:0;border-radius:12px;font-weight:800;cursor:pointer}
    .f-go-btn,.f-main-btn.cast,.f-btn.primary{background:linear-gradient(135deg,#10b981,#0ea5e9);color:#06211c}
    .f-go-btn{padding:9px 14px;font-size:12px;white-space:nowrap}
    .f-dev-box{margin-top:10px;padding-top:9px;border-top:1px dashed #ffffff29;gap:5px}
    .f-dev-lbl{font:700 10px/1 inherit;color:#fbbf24}
    .f-dev-btn{font-size:10px;padding:3px 7px;border-radius:6px;border:1px solid #fbbf2459;background:#fbbf241f;color:#fef08a;cursor:pointer}
    .f-dev-btn.gold{background:#f59e0b47;border-color:#fbbf24}.f-dev-btn.danger{background:#f43f5e38;border-color:#f43f5e;color:#fecdd3}
    .f-travel-bar,.f-game-hud{position:fixed;bottom:82px;left:50%;transform:translateX(-50%);z-index:10095;width:min(440px,calc(100vw - 24px));padding:12px;border-radius:18px;background:#0a1624f2;border:1px solid #38bdf859;color:#f8fafc}
    .f-travel-text{gap:2px;font-size:12px}.f-travel-text span,.f-spot-badge span,.f-catch-stats span{font-size:10px;color:#94a3b8}.f-spot-badge{font-size:12px}
    .f-watch-strip{padding:6px 8px;border-radius:10px;background:#0ea5e91f;border:1px solid #38bdf847;font-size:10px}
    .watch-title{display:block;font-weight:800;color:#7dd3fc;margin-bottom:3px}.watch-chip{padding:2px 6px;border-radius:6px;background:#0f172aa6}
    .f-water-stage{position:relative;height:82px;border-radius:12px;background:#0e5a74;border:1px solid #7dd3fc52;overflow:hidden}
    .f-water-stage.legend-stage{background:#1c2538;border-color:#fbbf24}
    .f-water-stage.biting{border-color:#fbbf24;box-shadow:inset 0 0 18px #fbbf2466}
    .f-mag-badge{position:absolute;top:6px;right:8px;padding:2px 8px;border-radius:99px;background:#0a1624;border:1px solid;font:800 10px/1.2 inherit}
    .f-fish-shadow{position:absolute;top:42%;display:flex;align-items:center;opacity:.7;transition:left .08s linear}
    .f-shadow-body{width:24px;height:11px;border-radius:50%;background:#071929}
    .f-shadow-tail{border:6px solid transparent;border-right:9px solid #071929;margin-left:-3px}
    .f-fish-shadow.legendary{opacity:1;filter:drop-shadow(0 0 12px #fbbf24)}
    .f-fish-shadow.legendary .f-shadow-body{width:38px;height:17px;background:#fbbf24}
    .f-fish-shadow.legendary .f-shadow-tail{border:9px solid transparent;border-right:14px solid #f59e0b}
    .f-bobber{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:22px;height:22px;display:grid;place-items:center}
    .f-bobber-dot{width:14px;height:14px;border-radius:50%;background:#ef4444;border:2px solid #fff}
    .f-bobber-ring{position:absolute;inset:-8px;border-radius:50%;border:2px solid #ffffff66;animation:f-ripple 1.4s infinite}
    .f-bobber.dip,.f-bobber.fake{animation:f-shake .14s infinite}.f-bobber.dip .f-bobber-dot{transform:translateY(6px) scale(.85);background:#fbbf24}.f-stars{color:#fbbf24;font-size:11px;letter-spacing:1px}
    .f-stage-hint{position:absolute;bottom:6px;inset-inline:0;text-align:center;font-size:11px;color:#e0f2fe}
    .legend-hint-txt,.bite-alert,.st-title{color:#fde047;font-weight:800}
    .f-struggle-stage{padding:10px;border-radius:12px;background:#111d30;border:1.5px solid #f59e0b;gap:7px}
    .f-struggle-stage.thrashing{border-color:#ef4444}
    .st-head{font-size:11px}.st-state{font-weight:700;color:#6ee7b7}.st-state.warn{color:#fca5a5}
    .st-meter{gap:3px}.st-lbl{font-size:10px;color:#cbd5e1}
    .st-track{position:relative;height:12px;border-radius:99px;background:#ffffff1a;overflow:hidden}
    .st-safe-zone{position:absolute;left:25%;width:53%;inset-block:0;background:#10b98138;border-inline:1px dashed #f87171}
    .st-fill{height:100%;transition:width .05s linear}.st-fill.tension{background:#fbbf24}.st-fill.tension.danger{background:#ef4444}.st-fill.prog{background:#34d399}
    .f-hold-btn,.f-main-btn{width:100%;padding:12px;font-size:14px}
    .f-hold-btn,.f-main-btn.bite,.f-btn.gold{background:#f59e0b;color:#1c1002}
    .f-hold-btn{user-select:none;touch-action:none}.f-hold-btn.holding{background:#ef4444;color:#fff}
    .f-escaped-msg{text-align:center;font-size:12px;color:#fca5a5}.f-snapped-msg{text-align:center;font:700 12px/1.3 inherit;color:#fecdd3;background:#ef444433;border:1px solid #f87171;border-radius:10px;padding:7px}
    .f-mini-baits,.f-catch-badges{justify-content:center}.f-main-btn.wait{background:#94a3b838;color:#cbd5e1}
    .f-btn{padding:9px 12px;font-size:12px}.f-btn.ghost{background:#ffffff1a;color:#e2e8f0}
    .f-catch-card{position:relative;width:min(350px,100%);padding:18px;border-radius:22px;background:#0c1e30;border:2px solid var(--rarity-color,#38bdf8);text-align:center;color:#f8fafc;overflow:hidden}
    .f-catch-card.trophy-card{border-color:#fbbf24}.f-catch-glow{display:none}
    .f-catch-badges{margin-bottom:10px}.f-rarity-pill{color:#0b1322}.f-trophy-pill{background:#fbbf24;color:#1c1002}.f-new-pill{background:#fbbf2438;color:#fde047}
    .f-catch-icon{font-size:52px;line-height:1.1}.f-catch-name{margin:6px 0 4px;font:800 20px/1.2 inherit}.f-catch-lore{margin:0 0 12px;font-size:12px;color:#cbd5e1}
    .f-catch-stats,.f-catch-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .f-catch-stats{margin-bottom:12px}.f-catch-stats div{padding:8px;border-radius:12px;background:#ffffff0f;display:flex;flex-direction:column}.f-catch-stats strong{font-size:15px}
    @keyframes f-ripple{0%{transform:scale(.7);opacity:.7}100%{transform:scale(1.65);opacity:0}}
    @keyframes f-shake{0%{transform:translate(-54%,-46%)}50%{transform:translate(-46%,-52%)}100%{transform:translate(-52%,-48%)}}
  `]
})
export class FishingUiComponent {
  @Input() playerLevel = 1;

  readonly fishing = inject(FishingService);
  readonly journal = inject(FishJournalService);
  readonly clock = inject(WorldClockService);
  readonly weather = inject(WeatherService);

  readonly spots = FISHING_SPOTS;
  readonly baits = BAIT_CATALOG;
  readonly rarityMeta = RARITY_META;
  readonly knowledgeMeta = KNOWLEDGE_LEVEL_META;
  readonly devWeathers: Array<{ id: WorldWeatherKind | null; label: string }> = [
    { id: 'clear', label: 'ฟ้าใส' },
    { id: 'cloudy', label: 'เมฆครึ้ม' },
    { id: 'rain', label: 'ฝนตก' },
    { id: null, label: 'อากาศจริง' }
  ];

  activeBaitName(): string {
    const id = this.fishing.selectedBait();
    return this.baits.find((b) => b.id === id)?.nameTh ?? 'เหยื่อรวม';
  }

  shadowScale(): number {
    const p = this.fishing.pendingCatch();
    if (!p) return 1;
    if (p.species.rarity === 'legendary') return 1.55;
    return Math.max(0.65, Math.min(1.6, p.sizeCm / 42));
  }

  formatSize(species: FishSpeciesConfig, sizeCm: number): string {
    return formatSizeDisplay(species, sizeCm, this.journal.hasRuler());
  }

  formatTimeBands(species: FishSpeciesConfig): string {
    if (species.timeBands.length === 4) return '24 ชม.';
    return species.timeBands.map((t) => TIME_BAND_LABELS[t].split(' ')[0]).join('/');
  }

  difficultyStars(n: number): string {
    return '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));
  }
}
