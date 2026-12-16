import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FishStallService } from './fish-stall.service';
import { FishInventoryService } from './fish-inventory.service';
import { FishMarketService } from './fish-market.service';
import { FishThumbnailService } from './fish-thumbnail.service';
import { FishingService } from './fishing.service';
import { AnglerRankService } from './angler-rank.service';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';
import { FISH_STALL_CONFIG } from './fishing.config';

@Component({
  selector: 'app-fish-stall-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (stall.stallToast(); as msg) {
      <div class="st-toast">{{ msg }}</div>
    }

    <!-- Live Customer Speech Bubble on Harbor Scene -->
    @if (stall.lastCustomerVisit(); as vis) {
      <div class="st-speech" [class.bought]="vis.bought">
        <span>{{ vis.bought ? '💬' : '🚶' }} {{ vis.speechTh }}</span>
      </div>
    }

    @if (stall.modalOpen()) {
      @let s = stall.state();
      @let slotInfo = stall.timeSlotInfo();
      <div class="st-backdrop" (click)="stall.closeModal()">
        <div class="st-modal" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <header class="st-head">
            <div>
              <h3>🏪 ร้านขายปลาของฉัน • หมู่บ้านมรกต (★ {{ stall.reputationStars() }}/5)</h3>
              <p class="st-sub">
                🕒 {{ stall.effectiveHour() }}:00 น. • {{ slotInfo.labelTh }}
                @if (stall.weatherCustomerMult() < 1) {
                  <span class="rain-tag">• 🌧️ ฝนตก (ลูกค้า ×{{ stall.weatherCustomerMult() }})</span>
                }
              </p>
            </div>
            <div class="st-head-r">
              <span class="st-coin">🪙 {{ fishing.data().coins | number }}</span>
              <button type="button" class="st-close" (click)="stall.closeModal()">✕</button>
            </div>
          </header>

          <!-- Offline Earnings Banner -->
          @if (s.pendingOffline; as off) {
            <div class="st-offline">
              <div>
                <strong>🌙 รายได้ออฟไลน์ ({{ off.hoursSimulated }} ชม. สูงสุด 8 ชม.)</strong>
                <span>ขายได้ {{ off.soldCount }} ตัว • รวม +{{ off.coinsEarned | number }} เหรียญ</span>
              </div>
              <button type="button" class="st-btn gold" (click)="stall.collectOfflineEarnings()">💰 เก็บเงิน</button>
            </div>
          }

          @if (!s.unlocked) {
            <!-- Unlock Lock Card -->
            <div class="st-unlock-card">
              <div class="st-u-ico">🏪</div>
              <h4>ปลดล็อกแผงขายปลาที่ท่าเรือ</h4>
              <p>ตั้งราคาขายเอง (0.5–3× ราคาตลาด), มีลูกค้าชาวบ้านเดินมาซื้ออัตโนมัติ และสะสมรายได้ออฟไลน์สูงสุด 8 ชม.</p>
              <div class="st-u-reqs">
                <span [class.ok]="anglerRank.rank() >= cfg.requiredRank">
                  {{ anglerRank.rank() >= cfg.requiredRank ? '✅' : '🔒' }} ต้องถึง Angler Rank {{ cfg.requiredRank }}
                </span>
                <span [class.ok]="fishing.data().coins >= cfg.unlockPrice">
                  {{ fishing.data().coins >= cfg.unlockPrice ? '✅' : '🪙' }} ค่าซื้อล็อก {{ cfg.unlockPrice }} เหรียญ
                </span>
              </div>
              <button
                type="button"
                class="st-btn gold full"
                [disabled]="anglerRank.rank() < cfg.requiredRank || fishing.data().coins < cfg.unlockPrice"
                (click)="stall.unlockStall()">
                🏪 ซื้อล็อกแผงปลา ({{ cfg.unlockPrice }} เหรียญ)
              </button>
            </div>
          } @else {
            <!-- Tabs -->
            <div class="st-tabs">
              <button type="button" class="st-tab" [class.active]="tab() === 'pricing'" (click)="tab.set('pricing')">
                🐟 ตู้โชว์ & ตั้งราคา ({{ s.displayItems.length }}/{{ s.maxSlots }})
              </button>
              <button type="button" class="st-tab" [class.active]="tab() === 'pnl'" (click)="tab.set('pnl')">
                📊 กำไร/ขาดทุน
              </button>
              <button type="button" class="st-tab" [class.active]="tab() === 'orders'" (click)="tab.set('orders')">
                📜 ออเดอร์ ({{ openOrdersCount() }})
              </button>
            </div>

            <!-- Open / Close Control Strip -->
            <div class="st-ctrl">
              <div class="st-ctrl-info">
                <strong>สถานะ: {{ s.isOpen ? '🟢 กำลังเปิดขาย' : '🔴 ปิดแผงอยู่' }}</strong>
                <span>ค่าเช่า {{ cfg.dailyRentCoins }}/วัน • น้ำแข็ง {{ cfg.dailyIceCoins }}/วัน ({{ s.hasIceToday ? '🧊 ใส่น้ำแข็งแล้ว' : 'ไม่มีน้ำแข็ง' }})</span>
              </div>
              @if (s.isOpen) {
                <button type="button" class="st-btn ghost" (click)="stall.closeStall()">ปิดแผง</button>
              } @else {
                <button type="button" class="st-btn primary" [disabled]="!slotInfo.canOpen" (click)="stall.openStall(true)">
                  เปิดแผง (+น้ำแข็ง)
                </button>
              }
            </div>

            <!-- TAB 1: DISPLAY CASE & PRICING -->
            @if (tab() === 'pricing') {
              <div class="st-body">
                @if (s.displayItems.length === 0) {
                  <p class="st-empty">ยังไม่มีปลาในตู้โชว์ — ย้ายปลาจากกระเป๋าด้านล่างมาวางขายได้เลย</p>
                } @else {
                  <div class="st-list">
                    @for (slot of s.displayItems; track slot.fish.uid) {
                      @let mkt = marketPrice(slot.fish.speciesId);
                      @let fresh = stall.getDisplayFreshnessPct(slot.fish);
                      @let ratio = (slot.pricePerKg / (mkt || 1)).toFixed(2);
                      <div class="st-item">
                        <div class="st-item-top">
                          <div style="display:flex;align-items:center;gap:8px">
                            @if (thumbs.getThumb(slot.fish.speciesId); as tImg) {
                              <img [src]="tImg" [alt]="slot.fish.nameTh" style="width:42px;height:42px;object-fit:contain;border-radius:8px;background:#0f172a;padding:2px" />
                            }
                            <div>
                              <strong>{{ slot.fish.nameTh }} ({{ slot.fish.weightKg }} กก.)</strong>
                              <span class="st-meta">ความสด {{ fresh }}% • อ้างอิงตลาด {{ mkt }} 🪙/กก.</span>
                            </div>
                          </div>
                          <button type="button" class="st-mini" (click)="stall.returnFishToBag(slot.fish.uid)">เก็บกลับ</button>
                        </div>
                        <div class="st-price-row">
                          <input
                            type="range"
                            [min]="minPrice(mkt)"
                            [max]="maxPrice(mkt)"
                            [value]="slot.pricePerKg"
                            (input)="onPriceSlide(slot.fish.uid, $event)" />
                          <strong class="st-price-val">{{ slot.pricePerKg }} 🪙/กก. ({{ ratio }}×)</strong>
                        </div>
                      </div>
                    }
                  </div>
                }

                <div class="st-bag-sec">
                  <div class="st-sec-h">🎒 ปลาในกระเป๋า ({{ inv.items().length }} ตัว • แตะที่ตัวปลาเพื่อลงตู้โชว์)</div>
                  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px;margin-top:6px">
                    @for (f of inv.items(); track f.uid) {
                      <button
                        type="button"
                        class="st-bag-chip"
                        style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:8px 6px;border-radius:12px;text-align:center"
                        [disabled]="s.displayItems.length >= s.maxSlots"
                        (click)="stall.moveFishToDisplay(f.uid)">
                        @if (thumbs.getThumb(f.speciesId); as bImg) {
                          <img [src]="bImg" [alt]="f.nameTh" style="width:52px;height:52px;object-fit:contain;filter:drop-shadow(0 3px 5px rgba(0,0,0,.5))" />
                        } @else {
                          <span style="font-size:28px">🐟</span>
                        }
                        <span style="font-size:10.5px;font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{{ f.nameTh }}</span>
                        <span style="font-size:9.5px;color:#94a3b8">{{ f.weightKg }} กก. • +ลงตู้</span>
                      </button>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- TAB 2: DAILY P&L & UPGRADES -->
            @if (tab() === 'pnl') {
              <div class="st-body">
                <div class="st-pnl-grid">
                  <div class="pnl-box"><span>รายรับวันนี้</span><strong class="pos">+{{ s.dailyPnl.revenue | number }} 🪙</strong></div>
                  <div class="pnl-box"><span>ค่าเช่าล็อก</span><strong class="neg">-{{ s.dailyPnl.rentPaid }} 🪙</strong></div>
                  <div class="pnl-box"><span>ค่าน้ำแข็งตู้โชว์</span><strong class="neg">-{{ s.dailyPnl.icePaid }} 🪙</strong></div>
                  <div class="pnl-box hi">
                    <span>กำไรสุทธิวันนี้</span>
                    <strong [class.pos]="stall.netProfitToday() >= 0" [class.neg]="stall.netProfitToday() < 0">
                      {{ stall.netProfitToday() >= 0 ? '+' : '' }}{{ stall.netProfitToday() | number }} 🪙
                    </strong>
                  </div>
                </div>
                <div class="st-stats-row">
                  <span>🛒 ซื้อแล้ว: <strong>{{ s.dailyPnl.customersBought }} คน</strong></span>
                  <span>🚶 เดินจากไป: <strong>{{ s.dailyPnl.customersLeft }} คน</strong></span>
                  <span>🏆 ขายดีสุด: <strong>{{ stall.topSellerToday() }}</strong></span>
                </div>
                <div class="st-upg-row">
                  <span>📦 ตู้โชว์ปัจจุบัน: <strong>{{ s.maxSlots }} ช่อง</strong></span>
                  @if (s.maxSlots < 12) {
                    <button type="button" class="st-btn gold" [disabled]="fishing.data().coins < 650" (click)="stall.upgradeSlots(12)">
                      อัปเป็น 12 ช่อง (650 🪙)
                    </button>
                  } @else if (s.maxSlots < 16) {
                    <button type="button" class="st-btn gold" [disabled]="fishing.data().coins < 1400" (click)="stall.upgradeSlots(16)">
                      อัปเป็น 16 ช่อง (1,400 🪙)
                    </button>
                  } @else {
                    <span class="pos">✓ สูงสุดแล้ว</span>
                  }
                </div>
              </div>
            }

            <!-- TAB 3: SPECIAL CUSTOMER ORDERS -->
            @if (tab() === 'orders') {
              <div class="st-body">
                <div class="st-list">
                  @for (ord of s.orders; track ord.id) {
                    <div class="st-item">
                      <div class="st-item-top">
                        <div>
                          <strong>📜 {{ ord.customerNameTh }} ต้องการ {{ ord.speciesNameTh }}</strong>
                          <span class="st-meta">น้ำหนัก ≥ {{ ord.minWeightKg }} กก. • ก่อน {{ ord.deadlineHour }}:00 น. • โบนัส ×{{ ord.bonusMult }}</span>
                        </div>
                        @if (ord.completed) {
                          <span class="pos">✓ ส่งแล้ว</span>
                        } @else {
                          <button type="button" class="st-btn gold" (click)="stall.deliverSpecialOrder(ord.id)">ส่งปลา</button>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            }
          }

          <!-- DEV TESTING PANEL -->
          @if (clock.isDev) {
            <div class="st-dev">
              <span class="st-dev-lbl">🛠️ DEV แผงปลา:</span>
              <button type="button" class="st-dev-btn gold" (click)="stall.devSetupStallDemo()">ตั้งแผง+ปลาตัวอย่าง</button>
              <button type="button" class="st-dev-btn gold" (click)="stall.processCustomerVisit()">เร่งลูกค้ามาทันที</button>
              <button type="button" class="st-dev-btn" (click)="stall.devStallHourOverride.set(18)">18:00 (พีค)</button>
              <button type="button" class="st-dev-btn" (click)="stall.devStallHourOverride.set(11)">11:00 (กลางวัน)</button>
              <button type="button" class="st-dev-btn" (click)="stall.devStallHourOverride.set(23)">23:00 (ปิด)</button>
              <button type="button" class="st-dev-btn" (click)="weather.setDevWeather('rain')">🌧️ ฝนตก</button>
              <button type="button" class="st-dev-btn" (click)="stall.devSimulateOffline(6)">🌙 ออฟไลน์ 6 ชม.</button>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .st-toast{position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:10145;background:#0a1f30;border:1px solid #34d399;color:#ecfdf5;padding:7px 14px;border-radius:99px;font:700 12px/1.3 inherit;pointer-events:none}
    .st-speech{position:fixed;bottom:148px;left:50%;transform:translateX(-50%);z-index:10026;padding:7px 14px;border-radius:99px;background:rgba(15,23,42,.94);border:1.5px solid #94a3b8;color:#f8fafc;font:700 12px/1.3 inherit;box-shadow:0 8px 24px rgba(0,0,0,.45)}
    .st-speech.bought{border-color:#34d399;color:#a7f3d0}
    .st-backdrop{position:fixed;inset:0;z-index:10130;background:rgba(4,12,24,.75);backdrop-filter:blur(8px);display:grid;place-items:center;padding:14px}
    .st-modal{width:min(580px,100%);max-height:86vh;display:flex;flex-direction:column;gap:10px;background:#0b1929;border:1px solid rgba(56,189,248,.4);border-radius:20px;padding:16px;color:#f8fafc}
    .st-head,.st-ctrl,.st-item-top,.st-price-row,.st-offline,.st-upg-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .st-head{align-items:flex-start}.st-head h3{margin:0;font-size:16px;font-weight:800}.st-sub{margin:3px 0 0;font-size:11px;color:#94a3b8}.rain-tag{color:#7dd3fc;font-weight:700}
    .st-head-r{display:flex;align-items:center;gap:6px}.st-coin{padding:4px 10px;border-radius:99px;background:#fbbf2429;border:1px solid #f59e0b;color:#fde68a;font:800 12px/1 inherit}
    .st-close{width:30px;height:30px;border-radius:10px;border:1px solid #ffffff26;background:#ffffff14;color:#e2e8f0;cursor:pointer}
    .st-offline{padding:9px 12px;border-radius:12px;background:rgba(251,191,36,.15);border:1px solid #f59e0b;font-size:12px}
    .st-offline div{display:flex;flex-direction:column;gap:2px}.st-offline span{font-size:11px;color:#fde68a}
    .st-unlock-card{text-align:center;padding:16px;border-radius:16px;background:rgba(255,255,255,.04);border:1px solid #1e293b;display:flex;flex-direction:column;gap:10px}
    .st-u-ico{font-size:44px}.st-unlock-card h4{margin:0;font-size:16px}.st-unlock-card p{margin:0;font-size:12px;color:#cbd5e1}
    .st-u-reqs{display:flex;justify-content:center;gap:12px;flex-wrap:wrap;font-size:11.5px;color:#fda4af}.st-u-reqs .ok{color:#6ee7b7;font-weight:700}
    .st-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .st-tab{padding:7px 6px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font:700 11px/1.2 inherit;cursor:pointer}
    .st-tab.active{border-color:#34d399;background:rgba(16,185,129,.22);color:#fff}
    .st-ctrl{padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid #1e293b;font-size:11.5px}
    .st-ctrl-info{display:flex;flex-direction:column;gap:2px}.st-ctrl-info span{font-size:10.5px;color:#94a3b8}
    .st-body{overflow-y:auto;display:flex;flex-direction:column;gap:10px;max-height:46vh}
    .st-list{display:flex;flex-direction:column;gap:7px}.st-empty{text-align:center;font-size:12px;color:#94a3b8;margin:10px 0}
    .st-item{padding:10px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid #1e293b;display:flex;flex-direction:column;gap:7px;font-size:12px}
    .st-meta{display:block;font-size:10.5px;color:#94a3b8;margin-top:2px}
    .st-price-row input{flex:1;accent-color:#fbbf24}.st-price-val{font-size:12px;color:#fde68a;white-space:nowrap}
    .st-bag-sec{padding-top:8px;border-top:1px dashed #334155}.st-sec-h{font-size:11.5px;font-weight:800;color:#cbd5e1;margin-bottom:6px}
    .st-bag-chips{display:flex;flex-wrap:wrap;gap:6px}
    .st-bag-chip{padding:5px 9px;border-radius:99px;border:1px solid #38bdf866;background:#0ea5e926;color:#e0f2fe;font-size:11px;cursor:pointer}
    .st-pnl-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .pnl-box{padding:10px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid #1e293b;display:flex;flex-direction:column;gap:3px;font-size:11px;color:#94a3b8}
    .pnl-box strong{font-size:16px}.pnl-box.hi{border-color:#fbbf24;background:rgba(251,191,36,.08)}
    .pos{color:#6ee7b7}.neg{color:#fda4af}
    .st-stats-row{display:flex;flex-wrap:wrap;gap:10px;padding:9px 11px;border-radius:10px;background:#0f172a;font-size:11.5px;color:#cbd5e1}
    .st-upg-row{padding:9px 11px;border-radius:10px;background:rgba(255,255,255,.04);font-size:12px}
    .st-btn{padding:7px 12px;border-radius:10px;border:0;font:800 11.5px/1 inherit;cursor:pointer}
    .st-btn.gold{background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1c1002}
    .st-btn.primary{background:linear-gradient(135deg,#10b981,#0ea5e9);color:#06211c}
    .st-btn.ghost{background:#ffffff1a;color:#e2e8f0}.st-btn.full{width:100%;padding:11px}
    .st-btn:disabled{opacity:.4;cursor:not-allowed}
    .st-mini{padding:4px 8px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#cbd5e1;font-size:10.5px;cursor:pointer}
    .st-dev{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding-top:8px;border-top:1px dashed #334155}
    .st-dev-lbl{font-size:10px;font-weight:800;color:#fbbf24}
    .st-dev-btn{font-size:10px;padding:3px 7px;border-radius:6px;border:1px solid #fbbf2459;background:#fbbf241f;color:#fef08a;cursor:pointer}
    .st-dev-btn.gold{background:#f59e0b47;border-color:#fbbf24;font-weight:700}
  `]
})
export class FishStallUiComponent {
  readonly stall = inject(FishStallService);
  readonly inv = inject(FishInventoryService);
  readonly market = inject(FishMarketService);
  readonly thumbs = inject(FishThumbnailService);
  readonly fishing = inject(FishingService);
  readonly anglerRank = inject(AnglerRankService);
  readonly clock = inject(WorldClockService);
  readonly weather = inject(WeatherService);

  readonly tab = signal<'pricing' | 'pnl' | 'orders'>('pricing');
  readonly cfg = FISH_STALL_CONFIG;

  marketPrice(speciesId: string): number {
    return this.market.getQuoteForSpecies(speciesId)?.todayPricePerKg ?? 30;
  }

  minPrice(mkt: number): number {
    return Math.max(5, Math.round(mkt * this.cfg.minPriceMult));
  }

  maxPrice(mkt: number): number {
    return Math.max(20, Math.round(mkt * this.cfg.maxPriceMult));
  }

  onPriceSlide(uid: string, ev: Event): void {
    const val = Number((ev.target as HTMLInputElement).value);
    this.stall.setDisplayPricePerKg(uid, val);
  }

  openOrdersCount(): number {
    return this.stall.state().orders.filter((o) => !o.completed).length;
  }
}
