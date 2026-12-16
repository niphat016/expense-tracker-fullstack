import { CommonModule } from '@angular/common';
import { Component, HostListener, Input, ViewEncapsulation, inject } from '@angular/core';
import { FishingService } from './fishing.service';
import { FishJournalService } from './fish-journal.service';
import { FishThumbnailService } from './fish-thumbnail.service';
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
import { FISH_VARIANTS } from './fishing-events.config';

@Component({
  selector: 'app-fishing-ui',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [CommonModule],
  template: `
    @if (fishing.baitToast(); as bt) {
      <div class="f-toast">{{ bt }}</div>
    }

    <!-- 0. Smooth Dark Fade Veil for Skip Travel (0.25s) -->
    @if (fishing.sceneSvc.fadeOverlayAlpha() > 0.01) {
      <div class="f-fade-veil" [style.opacity]="fishing.sceneSvc.fadeOverlayAlpha()"></div>
    }

    <!-- 0b. Dev State Machine Live Pill (dev only, hidden behind catch modal) -->
    @if (clock.isDev && fishing.sceneSvc.sceneState() !== 'WORLD' && !fishing.lastCatch()) {
      <div class="f-sm-dev">SM: {{ fishing.sceneSvc.sceneState() }}</div>
    }

    <!-- 0c. Confirmation Modal when switching spot during bite / struggle -->
    @if (fishing.sceneSvc.confirmSwitchSpot(); as targetSpot) {
      <div class="f-backdrop" (click)="fishing.cancelSwitchDuringFight()">
        <div class="f-confirm-box" (click)="$event.stopPropagation()">
          <h4>⚠️ ปลากำลังกินเบ็ด ออกจากจุดนี้?</h4>
          <p>หากเดินทางไป <strong>{{ targetSpot.nameTh }}</strong> ตอนนี้ ปลาจะหลุดและเสียเหยื่อ 1 ชิ้น</p>
          <div class="f-catch-actions">
            <button type="button" class="f-btn gold" (click)="fishing.confirmSwitchDuringFight()">ออกจากจุดนี้</button>
            <button type="button" class="f-btn ghost" (click)="fishing.cancelSwitchDuringFight()">อยู่สู้ต่อ</button>
          </div>
        </div>
      </div>
    }

    <!-- 1. Spot Selector Modal -->
    @if (fishing.spotSelectorOpen() && !fishing.sceneSvc.isTransitioning()) {
      <div class="f-backdrop" (click)="fishing.closeSpotSelector()">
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
              <button type="button" class="f-close" (click)="fishing.closeSpotSelector()">✕</button>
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
                  [disabled]="fishing.sceneSvc.isTransitioning()"
                  (click)="fishing.selectSpotAndTravel(spot.id, playerLevel)">
                  {{ unlocked ? (fishing.sceneSvc.sceneState() === 'FISHING' && fishing.activeSpotId() === spot.id ? 'อยู่ที่นี่' : 'ไปตกปลา') : '🔒 ล็อก' }}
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
              <button type="button" class="f-dev-btn gold" (click)="fishing.devAddBaits(50)">+50 เหยื่อทุกชนิด</button>
              <button type="button" class="f-dev-btn gold" (click)="fishing.devForceLegendaryCondition('tiger-shark')">บังคับปลาตำนาน</button>
              <button type="button" class="f-dev-btn" (click)="fishing.selectSpotAndTravel('river', playerLevel)">สลับจุด→แม่น้ำ</button>
              <button type="button" class="f-dev-btn danger" (click)="fishing.devResetJournal()">ล้างสมุด</button>
            </div>
          }
        </div>
      </div>
    }

    <!-- 2. Traveling HUD (ONLY during TRAVELING; NO fishing HUD, NO dark panel!) -->
    @if (fishing.sceneSvc.sceneState() === 'TRAVELING') {
      <div class="f-travel-bar">
        <div class="f-travel-text" style="flex:1">
          <strong>🚶 กำลังเดินไปยัง {{ fishing.sceneSvc.travelSpotName() || fishing.activeSpot().nameTh }}...</strong>
          <div class="st-track" style="height:7px;margin-top:4px">
            <div class="st-fill prog" [style.width.%]="fishing.sceneSvc.travelProgress()"></div>
          </div>
        </div>
        <div class="f-travel-acts">
          @if (fishing.canSkipTravel()) {
            <button type="button" class="f-btn gold" (click)="fishing.skipTravel()">⚡ ข้าม</button>
          }
          <button type="button" class="f-btn ghost" (click)="fishing.cancelTravel()">ยกเลิก</button>
        </div>
      </div>
    }

    <!-- 3. Active 3D Fishing HUD (ONLY when sceneState === 'FISHING'!) -->
    @if (
      fishing.sceneSvc.sceneState() === 'FISHING' &&
      (fishing.phase() === 'ready' ||
      fishing.phase() === 'casting' ||
      fishing.phase() === 'waiting' ||
      fishing.phase() === 'bite' ||
      fishing.phase() === 'struggling' ||
      fishing.phase() === 'escaped' ||
      fishing.phase() === 'snapped')
    ) {
      <div class="f-3d-top">
        <div class="f-spot-badge">
          🎣 <strong>{{ fishing.activeSpot().nameTh }}</strong>
          <span>• {{ clock.timeBandLabel() }} • {{ weather.weatherLabel() }} • เบ็ด T{{ journal.rodTier() }}</span>
        </div>
        <div class="f-top-btns">
          <button type="button" class="f-shop-mini" [disabled]="fishing.sceneSvc.isTransitioning()" (click)="fishing.openSpotSelector()">📍 เปลี่ยนจุด</button>
          <button type="button" class="f-shop-mini" (click)="fishing.openBag()">
            🎒 กระเป๋า ({{ fishing.inventory.items().length }}/{{ fishing.inventory.bagConfig().maxSlots }})
          </button>
          <button type="button" class="f-shop-mini" (click)="fishing.openShop()">🏪 ร้าน</button>
          <button type="button" class="f-exit-btn" (click)="fishing.closeFishing()">ออก</button>
        </div>
      </div>

      <div class="f-game-hud">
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

        <!-- Minimal floating status cue over 3D water (no dark 2D box!) -->
        @if (fishing.phase() === 'casting' || fishing.phase() === 'waiting' || fishing.phase() === 'bite') {
          @let pending = fishing.pendingCatch();
          @let isLegend = pending?.species?.rarity === 'legendary';
          <div class="f-cue-pill" [class.biting]="fishing.phase() === 'bite'" [class.legend]="isLegend">
            @if (fishing.phase() === 'casting') {
              <span>🎣 กำลังเหวี่ยงสายเบ็ดลงน้ำ...</span>
            } @else if (fishing.phase() === 'waiting') {
              @if (isLegend) {
                <span class="legend-hint-txt">✨ เงาปลาตำนานเรืองแสงสีทองกำลังว่ายเข้ามา!</span>
              } @else {
                <span>👀 จ้องทุ่นบนผิวน้ำ 3D... รอทุ่นจม!</span>
              }
              @if (journal.hasMagnifier() && pending) {
                <span class="f-mag-inline" [style.color]="rarityMeta[pending.species.rarity].color">
                  • 🔍 {{ rarityMeta[pending.species.rarity].labelTh }}
                </span>
              }
            } @else if (fishing.phase() === 'bite') {
              <span class="bite-alert">⚡ ทุ่นจมแล้ว! แตะดึงทันที!</span>
            }
          </div>
        }

        <!-- Stardew-Style Struggle Phase ("ดึงสู้") scaled by Fish Rarity & Rod Tier -->
        @if (fishing.phase() === 'struggling') {
          @let pending = fishing.pendingCatch();
          @let inZone = fishing.struggleInZone();
          <div class="f-struggle-stage" [class.thrashing]="!inZone">
            <div class="st-head">
              <span class="st-title">
                ⚔️ {{ pending?.species?.nameTh }}
                @if (pending) {
                  <em [style.color]="rarityMeta[pending.species.rarity].color">({{ rarityMeta[pending.species.rarity].labelTh }})</em>
                }
              </span>
              <span class="st-state" [class.warn]="!inZone">
                {{ inZone ? '🟢 เกาะปลาอยู่! กำลังดึงเข้าฝั่ง' : '🔴 หลุดโซน! ปลากำลังว่ายหนี!' }}
              </span>
            </div>

            <!-- Stardew-Style Catch Bar: Hold to push right, release to drift left -->
            <div class="st-meter">
              <div class="st-lbl">
                <span>เลี้ยงแถบเขียวให้เกาะตัวปลา (กดค้าง = ขวา / ปล่อย = ซ้าย)</span>
                <span>{{ inZone ? '✓ ล็อกเป้า' : '✕ หลุดเป้า' }}</span>
              </div>
              <div class="st-sd-track">
                <div
                  class="st-sd-bar"
                  [class.hit]="inZone"
                  [style.left.%]="fishing.struggleBarPos()"
                  [style.width.%]="fishing.struggleBarSize()"></div>
                <div
                  class="st-sd-fish"
                  [class.dart]="fishing.struggleThrashing()"
                  [style.left.%]="fishing.struggleFishPos()">🐟</div>
              </div>
            </div>

            <!-- Real Distance Tug-of-War Meter (rises in zone, DROPS when off-target!) -->
            <div class="st-meter">
              <div class="st-lbl">
                <span>ระยะดึงเข้าฝั่ง (เหลือ {{ fishing.struggleDistanceM() }} ม.)</span>
                <strong [style.color]="inZone ? '#6ee7b7' : '#f87171'">{{ fishing.struggleProgress() }}%</strong>
              </div>
              <div class="st-track">
                <div
                  class="st-fill prog"
                  [class.losing]="!inZone"
                  [style.width.%]="fishing.struggleProgress()"></div>
              </div>
            </div>

            <button
              type="button"
              class="f-hold-btn"
              [class.holding]="fishing.isHoldingReel()"
              [class.danger]="!inZone"
              (pointerdown)="fishing.setHoldingReel(true)"
              (pointerup)="fishing.setHoldingReel(false)"
              (pointerleave)="fishing.setHoldingReel(false)"
              (pointercancel)="fishing.setHoldingReel(false)"
              (mousedown)="fishing.setHoldingReel(true)"
              (mouseup)="fishing.setHoldingReel(false)"
              (touchstart)="$event.preventDefault(); fishing.setHoldingReel(true)"
              (touchend)="fishing.setHoldingReel(false)">
              {{ fishing.isHoldingReel() ? '👉 กำลังดันแถบไปขวา (ปล่อยเพื่อไหลซ้าย)' : '✊ กดค้าง / Spacebar เพื่อเลื่อนแถบจับปลา!' }}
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
            @if (c.variant; as vid) {
              <span class="f-rarity-pill" [style.background]="variants[vid].colorHex">
                {{ variants[vid].icon }} {{ variants[vid].nameTh }}
              </span>
            }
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

          @if (thumbs.getThumb(c.species.id); as thumbUrl) {
            <img [src]="thumbUrl" [alt]="c.species.nameTh" class="f-catch-img" />
          } @else {
            <div class="f-catch-icon" [style.color]="c.species.tintHex">🐟</div>
          }
          <h3 class="f-catch-name">
            {{ c.species.nameTh }}
            @if (c.variant; as vid) {
              <span [style.color]="variants[vid].colorHex">({{ variants[vid].nameTh }})</span>
            }
          </h3>
          <p class="f-catch-lore">{{ c.species.loreTh }}</p>

          <div class="f-catch-stats">
            <div>
              <span>ขนาด / น้ำหนัก</span>
              <strong>{{ formatSize(c.species, c.sizeCm) }} • {{ c.weightKg }} กก.</strong>
            </div>
            <div>
              <span>{{ c.storedInBag ? 'ราคาตลาดวันนี้' : 'ขายด่วน (กระเป๋าเต็ม)' }}</span>
              <strong>🪙 {{ c.storedInBag ? '~' : '+' }}{{ c.price | number }}</strong>
            </div>
          </div>
          <p class="f-bag-note">
            {{ c.storedInBag ? '🎒 เก็บปลาลงกระเป๋าแล้ว! นำไปวางขายที่ร้านปลาในหมู่บ้านช่วงเย็น (17:00–21:00 น.)' : '⚠️ กระเป๋าเต็ม จึงปล่อยคืนและรับค่าชดเชยอัตโนมัติ' }}
          </p>

          <div class="f-catch-actions">
            <button type="button" class="f-btn primary" (click)="fishing.castLine()">🎣 ตกต่อเลย</button>
            <button type="button" class="f-btn ghost" (click)="fishing.closeFishing()">เสร็จสิ้น</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .f-fade-veil{position:fixed;inset:0;z-index:10140;background:#020617;pointer-events:none}
    .f-sm-dev{position:fixed;top:140px;left:10px;z-index:10096;padding:3px 9px;border-radius:99px;background:#0f172ae0;border:1px solid #38bdf8;color:#7dd3fc;font:800 10px monospace;pointer-events:none}
    .f-confirm-box{width:min(340px,100%);padding:16px;border-radius:18px;background:#0c1e30;border:1.5px solid #f59e0b;color:#f8fafc;text-align:center}
    .f-confirm-box h4{margin:0 0 6px;font:800 15px inherit;color:#fde68a}.f-confirm-box p{margin:0 0 12px;font-size:12px;color:#cbd5e1}
    .f-toast{position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:10130;background:#0a1c2a;border:1px solid #34d399;color:#ecfdf5;padding:7px 14px;border-radius:99px;font:700 12px inherit;pointer-events:none;max-width:92vw;text-align:center}
    .f-backdrop{position:fixed;inset:0;z-index:10105;background:#050d18b3;backdrop-filter:blur(6px);display:grid;place-items:center;padding:14px}
    .f-modal{width:min(560px,100%);max-height:86vh;overflow-y:auto;background:#0b1929;border:1px solid #38bdf866;border-radius:20px;padding:15px;color:#f8fafc}
    .f-head,.st-head,.st-lbl,.f-spot-card,.f-travel-bar,.f-3d-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .f-head{align-items:flex-start;margin-bottom:10px}
    .f-head-acts,.f-top-btns,.f-travel-acts,.f-bait-bar,.f-spot-tags,.f-dev-box,.f-mini-baits,.f-catch-badges,.watch-chips,.f-spot-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
    .f-shop-btn,.f-shop-mini{padding:5px 9px;border-radius:9px;border:1px solid #f59e0b;background:#fbbf2429;color:#fde68a;font:800 11px inherit;cursor:pointer}
    .f-title{margin:0;font:800 17px inherit}.f-sub{margin:3px 0 0;font-size:11px;color:#94a3b8}.f-bonus{color:#34d399;font-weight:700}
    .f-close,.f-exit-btn{padding:5px 9px;border-radius:9px;border:1px solid #ffffff29;background:#ffffff14;color:#e2e8f0;font-size:11px;cursor:pointer}
    .f-bait-bar{margin-bottom:10px}
    .f-bait-chip,.f-mini-bait{display:flex;align-items:center;gap:4px;padding:5px 9px;border-radius:99px;border:1px solid #94a3b840;background:#ffffff0d;color:#e2e8f0;font-size:11px;cursor:pointer}
    .f-bait-chip.active,.f-mini-bait.active{border-color:#34d399;background:#10b98142;color:#fff}
    .f-bait-chip:disabled,.f-mini-bait:disabled,.f-go-btn:disabled{opacity:.38;cursor:not-allowed}
    .f-spot-list,.f-game-hud,.f-struggle-stage,.st-meter,.f-travel-text{display:flex;flex-direction:column;gap:8px}
    .f-spot-card{padding:10px;border-radius:14px;background:#ffffff0d;border:1px solid #94a3b82e}
    .f-spot-card.locked{opacity:.55}.f-spot-name{margin:0;font:800 14px inherit}.f-spot-desc{margin:3px 0 5px;font-size:11px;color:#cbd5e1}
    .f-avail-pill,.f-tag,.f-rarity-pill,.f-trophy-pill,.f-new-pill,.f-rec-pill,.f-lvl-pill{padding:2px 8px;border-radius:99px;font:800 10.5px inherit}
    .f-avail-pill,.f-tag.guide,.f-lvl-pill{background:#38bdf833;color:#bae6fd}
    .f-tag{background:#ffffff14;color:#cbd5e1}.f-tag.ok,.f-rec-pill{background:#10b98138;color:#6ee7b7}.f-tag.lock{background:#f43f5e33;color:#fda4af}
    .f-go-btn,.f-main-btn,.f-hold-btn,.f-btn{border:0;border-radius:12px;font-weight:800;cursor:pointer}
    .f-go-btn,.f-main-btn.cast,.f-btn.primary{background:linear-gradient(135deg,#10b981,#0ea5e9);color:#06211c}
    .f-go-btn{padding:9px 14px;font-size:12px;white-space:nowrap}
    .f-dev-box{margin-top:10px;padding-top:9px;border-top:1px dashed #ffffff29;gap:5px}
    .f-dev-lbl{font:700 10px inherit;color:#fbbf24}
    .f-dev-btn{font-size:10px;padding:3px 7px;border-radius:6px;border:1px solid #fbbf2459;background:#fbbf241f;color:#fef08a;cursor:pointer}
    .f-dev-btn.gold{background:#f59e0b47;border-color:#fbbf24}.f-dev-btn.danger{background:#f43f5e38;border-color:#f43f5e;color:#fecdd3}
    .f-travel-bar,.f-game-hud{position:fixed;bottom:82px;left:50%;transform:translateX(-50%);z-index:10095;width:min(430px,calc(100vw - 24px));padding:10px;border-radius:18px;background:#0a1624cc;border:1px solid #38bdf84d;color:#f8fafc}
    .f-3d-top{position:fixed;top:calc(104px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:10095;width:min(540px,calc(100vw - 20px));padding:7px 12px;border-radius:14px;background:#0a1624c8;border:1px solid #38bdf859;color:#f8fafc}
    .f-travel-text{gap:2px;font-size:12px}.f-travel-text span,.f-spot-badge span,.f-catch-stats span{font-size:10px;color:#cbd5e1}.f-spot-badge{font-size:12px}
    .f-watch-strip{padding:6px 8px;border-radius:10px;background:#0ea5e91f;border:1px solid #38bdf847;font-size:10px}
    .watch-title{display:block;font-weight:800;color:#7dd3fc;margin-bottom:3px}.watch-chip{padding:2px 6px;border-radius:6px;background:#0f172aa6}
    .f-cue-pill{text-align:center;padding:6px 12px;border-radius:99px;background:#0b1929c7;border:1px solid #7dd3fc59;font-size:12px;font-weight:700;color:#e0f2fe}
    .f-cue-pill.biting{border-color:#fbbf24;background:#f59e0b42}.f-cue-pill.legend{border-color:#fbbf24}
    .f-mag-inline{font-weight:800}.f-stars{color:#fbbf24;font-size:11px;letter-spacing:1px}
    .legend-hint-txt,.bite-alert,.st-title{color:#fde047;font-weight:800}
    .f-struggle-stage{padding:10px;border-radius:14px;background:#0b1626db;border:1.5px solid #34d399;gap:7px}
    .f-struggle-stage.thrashing{border-color:#ef4444;box-shadow:0 0 18px #ef444459}
    .st-head{font-size:11px}.st-title em{font-style:normal;color:#cbd5e1;font-weight:600;margin-left:4px}.st-state{font-weight:800;color:#6ee7b7}.st-state.warn{color:#fca5a5}
    .st-meter{gap:3px}.st-lbl{font-size:10px;color:#cbd5e1}
    .st-track,.st-sd-track{position:relative;border-radius:99px;overflow:hidden}
    .st-track{height:11px;background:#ffffff1f}
    .st-sd-track{height:28px;background:#0c4a6e;border:1.5px solid #38bdf866}
    .st-sd-bar{position:absolute;inset-block:2px;border-radius:99px;background:#10b98188;border:1.5px solid #6ee7b7}
    .st-sd-bar.hit{background:#34d399cc;box-shadow:0 0 10px #34d399aa}
    .st-sd-fish{position:absolute;top:50%;transform:translate(-50%,-50%);font-size:18px;line-height:1;pointer-events:none}
    .st-sd-fish.dart{filter:drop-shadow(0 0 6px #f87171)}
    .st-fill{height:100%}.st-fill.prog{background:linear-gradient(90deg,#38bdf8,#34d399)}.st-fill.prog.losing{background:#ef4444}
    .f-hold-btn,.f-main-btn{width:100%;padding:12px;font-size:14px}
    .f-hold-btn{background:linear-gradient(135deg,#10b981,#0ea5e9);color:#06211c;user-select:none;touch-action:none}
    .f-hold-btn.holding,.f-main-btn.bite,.f-btn.gold{background:#f59e0b;color:#1c1002}
    .f-hold-btn.danger{background:#ef4444;color:#fff}
    .f-bag-note{margin:0 0 10px;font-size:11px;color:#6ee7b7;font-weight:700}
    .f-escaped-msg{text-align:center;font-size:12px;color:#fca5a5}.f-snapped-msg{text-align:center;font:700 12px/1.3 inherit;color:#fecdd3;background:#ef444433;border:1px solid #f87171;border-radius:10px;padding:7px}
    .f-mini-baits,.f-catch-badges{justify-content:center}.f-main-btn.wait{background:#94a3b838;color:#cbd5e1}
    .f-btn{padding:9px 12px;font-size:12px}.f-btn.ghost{background:#ffffff1a;color:#e2e8f0}
    .f-catch-card{position:relative;width:min(350px,100%);padding:18px;border-radius:22px;background:#0c1e30;border:2px solid var(--rarity-color,#38bdf8);text-align:center;color:#f8fafc;overflow:hidden}
    .f-catch-card.trophy-card{border-color:#fbbf24}.f-catch-badges{margin-bottom:10px}.f-rarity-pill{color:#0b1322}.f-trophy-pill{background:#fbbf24;color:#1c1002}.f-new-pill{background:#fbbf2438;color:#fde047}
    .f-catch-icon{font-size:52px;line-height:1.1}.f-catch-img{width:116px;height:116px;object-fit:contain;margin:2px auto;display:block;filter:drop-shadow(0 8px 14px #0008)}.f-catch-name{margin:6px 0 4px;font:800 20px/1.2 inherit}.f-catch-lore{margin:0 0 12px;font-size:12px;color:#cbd5e1}
    .f-catch-stats,.f-catch-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .f-catch-stats{margin-bottom:12px}.f-catch-stats div{padding:8px;border-radius:12px;background:#ffffff0f;display:flex;flex-direction:column}.f-catch-stats strong{font-size:15px}
  `]
})
export class FishingUiComponent {
  @Input() playerLevel = 1;

  readonly fishing = inject(FishingService);
  readonly journal = inject(FishJournalService);
  readonly thumbs = inject(FishThumbnailService);
  readonly clock = inject(WorldClockService);
  readonly weather = inject(WeatherService);

  readonly spots = FISHING_SPOTS;
  readonly baits = BAIT_CATALOG;
  readonly rarityMeta = RARITY_META;
  readonly variants = FISH_VARIANTS;
  readonly knowledgeMeta = KNOWLEDGE_LEVEL_META;
  readonly devWeathers: Array<{ id: WorldWeatherKind | null; label: string }> = [
    { id: 'clear', label: 'ฟ้าใส' },
    { id: 'cloudy', label: 'เมฆครึ้ม' },
    { id: 'rain', label: 'ฝนตก' },
    { id: null, label: 'อากาศจริง' }
  ];

  @HostListener('window:keydown.space', ['$event'])
  onSpaceDown(ev: Event): void {
    if (this.fishing.phase() === 'struggling') {
      ev.preventDefault();
      this.fishing.setHoldingReel(true);
    }
  }

  @HostListener('window:keyup.space')
  onSpaceUp(): void {
    if (this.fishing.phase() === 'struggling') {
      this.fishing.setHoldingReel(false);
    }
  }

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
