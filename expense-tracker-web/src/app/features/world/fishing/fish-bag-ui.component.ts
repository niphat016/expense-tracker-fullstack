import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FishingService } from './fishing.service';
import { FishInventoryService, InventoryFishItem } from './fish-inventory.service';
import { FishMarketService } from './fish-market.service';
import { BAG_TIERS, BagTierId, RARITY_META } from './fishing.config';

@Component({
  selector: 'app-fish-bag-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (fishing.bagOpen()) {
      <div class="bg-backdrop" (click)="fishing.closeBag()">
        <div class="bg-modal" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <header class="bg-head">
            <div>
              <h3>{{ inv.bagConfig().icon }} กระเป๋าปลา & ตลาดรับซื้อ</h3>
              <p class="bg-sub">
                {{ inv.bagConfig().nameTh }} •
                {{ inv.items().length }}/{{ inv.bagConfig().maxSlots }} ตัว •
                {{ inv.currentWeightKg() }}/{{ inv.bagConfig().maxWeightKg }} กก.
                @if (inv.hasLowFreshnessWarning()) {
                  <span class="bg-warn">• ⚠️ มีปลาใกล้ไม่สด!</span>
                }
              </p>
            </div>
            <div class="bg-head-r">
              <span class="bg-coin">🪙 {{ fishing.data().coins | number }}</span>
              <button type="button" class="bg-close" (click)="fishing.closeBag()">✕</button>
            </div>
          </header>

          <div class="bg-tabs">
            <button type="button" class="bg-tab" [class.active]="tab() === 'bag'" (click)="tab.set('bag')">
              🎒 ขายปลาในกระเป๋า ({{ inv.items().length }})
            </button>
            <button type="button" class="bg-tab" [class.active]="tab() === 'market'" (click)="tab.set('market')">
              📊 ราคาตลาดวันนี้
            </button>
            <button type="button" class="bg-tab" [class.active]="tab() === 'upgrade'" (click)="tab.set('upgrade')">
              ⬆️ อัปเกรดกระเป๋า
            </button>
          </div>

          @if (feedback()) {
            <div class="bg-toast">{{ feedback() }}</div>
          }

          @if (tab() === 'bag') {
            <div class="bg-bar">
              <span class="bg-est">มูลค่ารวมที่ขายได้: <strong>🪙 {{ totalSellableValue() | number }}</strong></span>
              <div class="bg-bar-acts">
                @if (inv.state().bagTier === 'cooler') {
                  <button type="button" class="bg-btn ghost" (click)="buyIce()">❄️ น้ำแข็ง (15🪙)</button>
                }
                <button
                  type="button"
                  class="bg-btn gold"
                  [disabled]="sellableCount() === 0"
                  (click)="sellAll()">
                  💰 ขายทั้งหมด ({{ sellableCount() }})
                </button>
              </div>
            </div>

            <div class="bg-body">
              @if (inv.items().length === 0) {
                <div class="bg-empty">
                  <div class="bg-empty-ico">🎣</div>
                  <p>ยังไม่มีปลาในกระเป๋า</p>
                  <small>ไปตกปลาที่ทะเลสาบ แม่น้ำ หรือท่าเรือ แล้วนำกลับมาขายที่นี่เพื่อรับเหรียญได้เลย!</small>
                </div>
              } @else {
                <div class="bg-list">
                  @for (item of inv.items(); track item.uid) {
                    @let fresh = inv.getFreshnessPct(item);
                    @let price = market.estimateWholesalePrice(item);
                    <div class="bg-row" [class.locked]="item.lockedForKeep">
                      <div class="bg-info">
                        <div class="bg-name-row">
                          <span class="bg-dot" [style.background]="rarityMeta[item.rarity].color"></span>
                          <strong>{{ item.nameTh }}</strong>
                          @if (item.isTrophy) {
                            <span class="bg-tag gold">🏆 Trophy</span>
                          }
                          <span class="bg-tag" [class.low]="fresh < 40">
                            {{ fresh >= 70 ? '✨ สด' : fresh >= 40 ? '💧 ปกติ' : '⚠️ ช้ำ' }} {{ fresh }}%
                          </span>
                        </div>
                        <div class="bg-meta">
                          {{ item.sizeCm }} ซม. • {{ item.weightKg }} กก. • {{ rarityMeta[item.rarity].labelTh }}
                        </div>
                      </div>
                      <div class="bg-acts">
                        <button
                          type="button"
                          class="bg-lock"
                          [title]="item.lockedForKeep ? 'ปลดล็อกเพื่อขาย' : 'ล็อกเก็บไว้ (ไม่โดนขายทั้งหมด)'"
                          (click)="inv.toggleLock(item.uid)">
                          {{ item.lockedForKeep ? '🔒' : '🔓' }}
                        </button>
                        <button
                          type="button"
                          class="bg-sell"
                          [disabled]="item.lockedForKeep"
                          (click)="sellOne(item)">
                          ขาย +🪙{{ price | number }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }

          @if (tab() === 'market') {
            <div class="bg-body">
              <p class="bg-hint">ราคาตลาดรับซื้อปรับเปลี่ยนทุกวันบนเกาะ (ขายชนิดเดิมซ้ำหลายตัวในวันเดียวกันราคาจะลดลงทีละ 8% สูงสุด 50%)</p>
              <div class="bg-list">
                @for (q of marketQuotes(); track q.species.id) {
                  <div class="bg-row">
                    <div class="bg-info">
                      <div class="bg-name-row">
                        <span class="bg-dot" [style.background]="rarityMeta[q.species.rarity].color"></span>
                        <strong>{{ q.species.nameTh }}</strong>
                        <span class="bg-tag">{{ rarityMeta[q.species.rarity].labelTh }}</span>
                      </div>
                      <div class="bg-meta">ดัชนีตลาด ×{{ q.demandIndex.toFixed(2) }}</div>
                    </div>
                    <div class="bg-price-col">
                      <strong>🪙 {{ q.todayPricePerKg | number }}/กก.</strong>
                      <span class="bg-trend" [class.up]="q.trend === 'up'" [class.down]="q.trend === 'down'">
                        {{ q.trend === 'up' ? '📈 ขึ้น' : q.trend === 'down' ? '📉 ลง' : '➖ ทรงตัว' }}
                      </span>
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          @if (tab() === 'upgrade') {
            <div class="bg-body">
              <div class="bg-list">
                @for (tier of bagTiers; track tier.id) {
                  @let owned = isTierOwned(tier.id);
                  @let rankOk = fishing.anglerRank.rank() >= tier.requiredRank;
                  <div class="bg-row" [class.owned]="owned">
                    <div class="bg-info">
                      <div class="bg-name-row">
                        <span>{{ tier.icon }}</span>
                        <strong>{{ tier.nameTh }}</strong>
                        <span class="bg-tag">Rank {{ tier.requiredRank }}+</span>
                      </div>
                      <div class="bg-meta">
                        จุ {{ tier.maxSlots }} ตัว • รับน้ำหนัก {{ tier.maxWeightKg }} กก. • ความสดลด {{ tier.freshnessDecayPerHour }}%/ชม.
                      </div>
                    </div>
                    <div class="bg-acts">
                      @if (owned) {
                        <span class="bg-owned">✓ ใช้งานแล้ว</span>
                      } @else {
                        <button
                          type="button"
                          class="bg-sell"
                          [disabled]="!rankOk || fishing.data().coins < tier.price"
                          (click)="upgradeBag(tier.id, tier.nameTh)">
                          {{ !rankOk ? ('🔒 Rank ' + tier.requiredRank) : ('🪙 ' + (tier.price | number)) }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .bg-backdrop{position:fixed;inset:0;z-index:10120;background:rgba(2,6,23,.76);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:12px}
    .bg-modal{width:100%;max-width:560px;max-height:86dvh;display:flex;flex-direction:column;border-radius:20px;background:#0B1220;border:1px solid rgba(52,211,153,.4);box-shadow:0 24px 60px rgba(0,0,0,.7);color:#F1F5F9;overflow:hidden}
    .bg-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:14px 16px;background:rgba(6,40,37,.9);border-bottom:1px solid #1E293B}
    .bg-head h3{margin:0;font-size:15px;font-weight:800;color:#fff}
    .bg-sub{margin:3px 0 0;font-size:11px;color:#94A3B8}
    .bg-warn{color:#FBBF24;font-weight:700}
    .bg-head-r{display:flex;align-items:center;gap:8px;flex-shrink:0}
    .bg-coin{padding:4px 10px;border-radius:999px;background:rgba(251,191,36,.16);border:1px solid rgba(251,191,36,.45);color:#FDE68A;font-size:12px;font-weight:800}
    .bg-close{width:30px;height:30px;border-radius:999px;border:1px solid #334155;background:#0F172A;color:#CBD5E1;cursor:pointer}
    .bg-tabs{display:flex;gap:6px;padding:10px 14px 6px;border-bottom:1px solid #1E293B}
    .bg-tab{flex:1;padding:7px 8px;border-radius:10px;border:1px solid #1E293B;background:#0F172A;color:#94A3B8;font-size:11px;font-weight:700;cursor:pointer}
    .bg-tab.active{background:#10B981;color:#062825;border-color:#6EE7B7}
    .bg-toast{margin:8px 14px 0;padding:7px 12px;border-radius:10px;background:rgba(16,185,129,.2);border:1px solid #10B981;color:#A7F3D0;font-size:12px;font-weight:700;text-align:center}
    .bg-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;background:#0F172A;border-bottom:1px solid #1E293B;font-size:12px}
    .bg-est strong{color:#FDE68A}
    .bg-bar-acts{display:flex;gap:6px}
    .bg-btn{padding:6px 12px;border-radius:10px;border:0;font-size:11px;font-weight:800;cursor:pointer}
    .bg-btn.gold{background:linear-gradient(135deg,#FBBF24,#F59E0B);color:#1E1B08}
    .bg-btn.ghost{background:#1E293B;color:#E2E8F0;border:1px solid #334155}
    .bg-btn:disabled{opacity:.45;cursor:not-allowed}
    .bg-body{flex:1;overflow-y:auto;padding:12px 14px}
    .bg-empty{text-align:center;padding:28px 14px;color:#94A3B8}
    .bg-empty-ico{font-size:36px;margin-bottom:6px}
    .bg-empty p{margin:0 0 4px;font-size:14px;font-weight:700;color:#E2E8F0}
    .bg-hint{margin:0 0 10px;font-size:11px;color:#94A3B8}
    .bg-list{display:flex;flex-direction:column;gap:8px}
    .bg-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#111B2E;border:1px solid #1E293B}
    .bg-row.locked{border-color:rgba(251,191,36,.35)}
    .bg-row.owned{border-color:rgba(16,185,129,.45);background:rgba(16,185,129,.08)}
    .bg-info{min-width:0;flex:1}
    .bg-name-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px}
    .bg-dot{width:8px;height:8px;border-radius:999px;flex-shrink:0}
    .bg-tag{font-size:10px;padding:1px 6px;border-radius:999px;background:#1E293B;color:#CBD5E1;font-weight:700}
    .bg-tag.gold{background:rgba(251,191,36,.2);color:#FDE68A}
    .bg-tag.low{background:rgba(244,63,94,.2);color:#FDA4AF}
    .bg-meta{font-size:11px;color:#94A3B8;margin-top:3px}
    .bg-acts{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .bg-lock{width:30px;height:30px;border-radius:8px;border:1px solid #334155;background:#0F172A;cursor:pointer}
    .bg-sell{padding:6px 10px;border-radius:10px;border:0;background:#10B981;color:#062825;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap}
    .bg-sell:disabled{opacity:.4;cursor:not-allowed}
    .bg-owned{font-size:11px;font-weight:800;color:#6EE7B7}
    .bg-price-col{display:flex;flex-direction:column;align-items:flex-end;font-size:12px;color:#FDE68A;flex-shrink:0}
    .bg-trend{font-size:10px;color:#94A3B8}.bg-trend.up{color:#34D399}.bg-trend.down{color:#FB7185}
  `]
})
export class FishBagUiComponent {
  readonly fishing = inject(FishingService);
  readonly inv = inject(FishInventoryService);
  readonly market = inject(FishMarketService);

  readonly tab = signal<'bag' | 'market' | 'upgrade'>('bag');
  readonly feedback = signal<string | null>(null);
  readonly rarityMeta = RARITY_META;
  readonly bagTiers = BAG_TIERS;

  readonly sellableCount = computed(() =>
    this.inv.items().filter((i) => !i.lockedForKeep && !i.boundOrderId).length
  );

  readonly totalSellableValue = computed(() =>
    this.inv
      .items()
      .filter((i) => !i.lockedForKeep && !i.boundOrderId)
      .reduce((sum, item, idx) => sum + this.market.estimateWholesalePrice(item, idx > 0 ? 0 : 0), 0)
  );

  readonly marketQuotes = computed(() => this.market.getAllQuotes());

  private flash(msg: string): void {
    this.feedback.set(msg);
    setTimeout(() => this.feedback.set(null), 2600);
  }

  sellOne(item: InventoryFishItem): void {
    const coins = this.market.sellItem(item.uid, (amt) => this.fishing.addCoins(amt));
    if (coins > 0) {
      this.flash(`💰 ขาย ${item.nameTh} (${item.weightKg} กก.) ได้ +${coins.toLocaleString()} เหรียญ`);
    }
  }

  sellAll(): void {
    const res = this.market.sellAllUnlocked((amt) => this.fishing.addCoins(amt));
    if (res.soldCount > 0) {
      this.flash(`💰 ขายปลาทั้งหมด ${res.soldCount} ตัว รับ +${res.totalCoins.toLocaleString()} เหรียญ!`);
    }
  }

  buyIce(): void {
    if (this.inv.buyIceCube((amt) => this.fishing.spendCoins(amt))) {
      this.flash('❄️ ซื้อน้ำแข็งแล้ว! ชะลอความสดลดลงครึ่งหนึ่งเป็นเวลา 8 ชม.');
    } else {
      this.flash('⚠️ เหรียญไม่พอ (ต้องใช้ 15 เหรียญ)');
    }
  }

  isTierOwned(tierId: BagTierId): boolean {
    const curIdx = BAG_TIERS.findIndex((b) => b.id === this.inv.state().bagTier);
    const tIdx = BAG_TIERS.findIndex((b) => b.id === tierId);
    return tIdx <= curIdx;
  }

  upgradeBag(tierId: BagTierId, nameTh: string): void {
    const ok = this.inv.upgradeBag(tierId, this.fishing.anglerRank.rank(), (amt) => this.fishing.spendCoins(amt));
    if (ok) {
      this.flash(`🎉 อัปเกรดเป็น ${nameTh} สำเร็จ!`);
    } else {
      this.flash('⚠️ Rank หรือเหรียญยังไม่เพียงพอ');
    }
  }
}
