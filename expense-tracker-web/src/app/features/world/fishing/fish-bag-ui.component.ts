import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FishingService } from './fishing.service';
import { FishInventoryService, InventoryFishItem } from './fish-inventory.service';
import { FishMarketService } from './fish-market.service';
import { FishStallService } from './fish-stall.service';
import { FishThumbnailService } from './fish-thumbnail.service';
import { BAG_TIERS, BagTierId, RARITY_META } from './fishing.config';

@Component({
  selector: 'app-fish-bag-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (fishing.bagOpen()) {
      <div class="bp-backdrop" (click)="fishing.closeBag()">
        <div class="bp-window" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <header class="bp-head">
            <div class="bp-title-wrap">
              <span class="bp-bag-ico">{{ inv.bagConfig().icon }}</span>
              <div>
                <h3>กระเป๋าเก็บปลา ({{ inv.bagConfig().nameTh }})</h3>
                <div class="bp-wbar-row">
                  <div class="bp-wbar">
                    <div
                      class="bp-wfill"
                      [class.warn]="inv.isOverweight()"
                      [style.width.%]="weightPct()"></div>
                  </div>
                  <span class="bp-wtxt">{{ inv.currentWeightKg() }}/{{ inv.bagConfig().maxWeightKg }} กก. • {{ inv.items().length }}/{{ inv.bagConfig().maxSlots }} ช่อง</span>
                </div>
              </div>
            </div>
            <button type="button" class="bp-close" (click)="fishing.closeBag()">✕</button>
          </header>

          <div class="bp-tabs">
            <button type="button" class="bp-tab" [class.active]="tab() === 'slots'" (click)="tab.set('slots')">
              🎒 ช่องกระเป๋า ({{ inv.items().length }}/{{ inv.bagConfig().maxSlots }})
            </button>
            <button type="button" class="bp-tab" [class.active]="tab() === 'upgrade'" (click)="tab.set('upgrade')">
              ⬆️ อัปเกรดกระเป๋า
            </button>
          </div>

          @if (feedback()) {
            <div class="bp-toast">{{ feedback() }}</div>
          }

          @if (tab() === 'slots') {
            <div class="bp-body">
              <!-- RPG Backpack Slot Grid -->
              <div class="bp-grid">
                @for (slot of slotCells(); track slot.index) {
                  @if (slot.item; as item) {
                    @let fresh = inv.getFreshnessPct(item);
                    @let thumb = thumbs.getThumb(item.speciesId);
                    <button
                      type="button"
                      class="bp-cell filled"
                      [class.selected]="selectedUid() === item.uid"
                      [style.borderColor]="rarityMeta[item.rarity].color"
                      (click)="selectItem(item.uid)">
                      @if (item.isTrophy) {
                        <span class="bp-badge-tl">🏆</span>
                      }
                      @if (item.lockedForKeep) {
                        <span class="bp-badge-tr">🔒</span>
                      }
                      @if (thumb) {
                        <img [src]="thumb" [alt]="item.nameTh" class="bp-fish-img" />
                      } @else {
                        <span class="bp-fish-fallback">🐟</span>
                      }
                      <span class="bp-cell-name">{{ item.nameTh }}</span>
                      <span class="bp-cell-kg">{{ item.weightKg }} กก.</span>
                      <div class="bp-fresh-track">
                        <div
                          class="bp-fresh-fill"
                          [class.low]="fresh < 40"
                          [style.width.%]="fresh"></div>
                      </div>
                    </button>
                  } @else {
                    <div class="bp-cell empty">
                      <span class="bp-empty-dot">ว่าง</span>
                    </div>
                  }
                }
              </div>

              <!-- Selected Fish Detail Card -->
              @if (selectedItem(); as sel) {
                @let sFresh = inv.getFreshnessPct(sel);
                @let sPrice = market.estimateWholesalePrice(sel);
                @let sThumb = thumbs.getThumb(sel.speciesId);
                <div class="bp-detail">
                  <div class="bp-det-left">
                    @if (sThumb) {
                      <img [src]="sThumb" [alt]="sel.nameTh" class="bp-det-img" />
                    } @else {
                      <span class="bp-det-fallback">🐟</span>
                    }
                    <div>
                      <div class="bp-det-name">
                        <strong>{{ sel.nameTh }}</strong>
                        <span class="bp-rar" [style.background]="rarityMeta[sel.rarity].color">
                          {{ rarityMeta[sel.rarity].labelTh }}
                        </span>
                      </div>
                      <div class="bp-det-meta">
                        ขนาด {{ sel.sizeCm }} ซม. • หนัก {{ sel.weightKg }} กก. • ความสด {{ sFresh }}% • อ้างอิง ~🪙{{ sPrice | number }}
                      </div>
                    </div>
                  </div>
                  <div class="bp-det-acts">
                    <button type="button" class="bp-btn ghost" (click)="inv.toggleLock(sel.uid)">
                      {{ sel.lockedForKeep ? '🔒 ล็อกอยู่' : '🔓 ล็อกเก็บ' }}
                    </button>
                    <button type="button" class="bp-btn gold" (click)="goToVillageStall()">
                      🏪 ไปลงตู้โชว์ร้านปลา
                    </button>
                  </div>
                </div>
              } @else {
                <div class="bp-footer-bar">
                  @if (inv.state().bagTier === 'cooler') {
                    <button type="button" class="bp-btn ghost" (click)="buyIce()">❄️ ซื้อน้ำแข็ง (15🪙)</button>
                  } @else {
                    <span class="bp-tip">แตะที่ช่องปลาเพื่อดูรายละเอียด หรือนำไปลงตู้โชว์ที่ร้านปลาในหมู่บ้าน</span>
                  }
                  <button type="button" class="bp-btn gold" (click)="goToVillageStall()">
                    🏪 เปิดร้านปลาในหมู่บ้าน
                  </button>
                </div>
              }
            </div>
          }

          @if (tab() === 'upgrade') {
            <div class="bp-body">
              <div class="bp-upg-list">
                @for (tier of bagTiers; track tier.id) {
                  @let owned = isTierOwned(tier.id);
                  @let rankOk = fishing.anglerRank.rank() >= tier.requiredRank;
                  <div class="bp-upg-row" [class.owned]="owned">
                    <div>
                      <strong>{{ tier.icon }} {{ tier.nameTh }}</strong>
                      <div class="bp-det-meta">
                        {{ tier.maxSlots }} ช่อง • รับน้ำหนัก {{ tier.maxWeightKg }} กก. • ความสดลด {{ tier.freshnessDecayPerHour }}%/ชม.
                      </div>
                    </div>
                    @if (owned) {
                      <span class="bp-owned">✓ ใช้งานแล้ว</span>
                    } @else {
                      <button
                        type="button"
                        class="bp-btn gold"
                        [disabled]="!rankOk || fishing.data().coins < tier.price"
                        (click)="upgradeBag(tier.id, tier.nameTh)">
                        {{ !rankOk ? ('🔒 Rank ' + tier.requiredRank) : ('🪙 ' + (tier.price | number)) }}
                      </button>
                    }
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
    .bp-backdrop{position:fixed;inset:0;z-index:10120;background:rgba(2,6,23,.72);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:12px}
    .bp-window{width:min(540px,100%);max-height:86dvh;display:flex;flex-direction:column;border-radius:22px;background:linear-gradient(180deg,#1a1410,#0f172a);border:2px solid #92400e;box-shadow:0 24px 60px rgba(0,0,0,.78);color:#f8fafc;overflow:hidden}
    .bp-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:13px 15px;background:rgba(120,53,15,.35);border-bottom:1px solid rgba(217,119,6,.35)}
    .bp-title-wrap{display:flex;align-items:center;gap:10px;min-width:0;flex:1}
    .bp-bag-ico{font-size:28px;line-height:1}
    .bp-head h3{margin:0;font-size:15px;font-weight:800;color:#fef3c7}
    .bp-wbar-row{display:flex;align-items:center;gap:8px;margin-top:4px}
    .bp-wbar{width:92px;height:7px;border-radius:99px;background:#1e293b;overflow:hidden;flex-shrink:0}
    .bp-wfill{height:100%;background:#34d399;transition:width .2s}.bp-wfill.warn{background:#f59e0b}
    .bp-wtxt{font-size:10.5px;color:#cbd5e1;white-space:nowrap}
    .bp-close{width:30px;height:30px;border-radius:999px;border:1px solid #475569;background:#0f172a;color:#e2e8f0;cursor:pointer;flex-shrink:0}
    .bp-tabs{display:flex;gap:6px;padding:8px 14px;background:rgba(15,23,42,.75);border-bottom:1px solid #1e293b}
    .bp-tab{flex:1;padding:7px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#94a3b8;font-size:11.5px;font-weight:800;cursor:pointer}
    .bp-tab.active{background:#d97706;color:#1c1002;border-color:#fbbf24}
    .bp-toast{margin:8px 14px 0;padding:7px 12px;border-radius:10px;background:rgba(16,185,129,.22);border:1px solid #10b981;color:#a7f3d0;font-size:12px;font-weight:700;text-align:center}
    .bp-body{flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:12px}
    .bp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
    .bp-cell{position:relative;aspect-ratio:1/1.08;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 5px 8px;gap:2px}
    .bp-cell.empty{background:rgba(15,23,42,.55);border:1.5px dashed #334155}
    .bp-empty-dot{font-size:10px;color:#475569;font-weight:700}
    .bp-cell.filled{background:radial-gradient(circle at 50% 35%,rgba(56,189,248,.16),rgba(15,23,42,.92));border:1.5px solid #475569;cursor:pointer;color:#f8fafc;transition:transform .12s,box-shadow .12s}
    .bp-cell.filled:hover{transform:translateY(-2px)}.bp-cell.selected{box-shadow:0 0 0 2px #fbbf24,0 8px 18px rgba(0,0,0,.5)}
    .bp-badge-tl{position:absolute;top:4px;left:5px;font-size:11px}.bp-badge-tr{position:absolute;top:4px;right:5px;font-size:11px}
    .bp-fish-img{width:56px;height:56px;object-fit:contain;filter:drop-shadow(0 4px 6px rgba(0,0,0,.55))}
    .bp-fish-fallback{font-size:32px;line-height:1}
    .bp-cell-name{font-size:10px;font-weight:800;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .bp-cell-kg{font-size:9.5px;color:#94a3b8}
    .bp-fresh-track{position:absolute;bottom:4px;left:8px;right:8px;height:4px;border-radius:99px;background:#1e293b;overflow:hidden}
    .bp-fresh-fill{height:100%;background:#34d399}.bp-fresh-fill.low{background:#f43f5e}
    .bp-detail{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:14px;background:#111c30;border:1px solid #334155}
    .bp-det-left{display:flex;align-items:center;gap:10px}
    .bp-det-img{width:54px;height:54px;object-fit:contain;border-radius:10px;background:rgba(15,23,42,.8);padding:3px}
    .bp-det-fallback{font-size:34px}
    .bp-det-name{display:flex;align-items:center;gap:6px;font-size:13px}
    .bp-rar{font-size:10px;padding:1px 7px;border-radius:99px;color:#0b1322;font-weight:800}
    .bp-det-meta{font-size:11px;color:#94a3b8;margin-top:2px}
    .bp-det-acts,.bp-footer-bar{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
    .bp-tip{font-size:11px;color:#94a3b8}
    .bp-btn{padding:7px 12px;border-radius:10px;border:0;font-size:11.5px;font-weight:800;cursor:pointer}
    .bp-btn.gold{background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1c1002}
    .bp-btn.ghost{background:#1e293b;color:#e2e8f0;border:1px solid #334155}
    .bp-btn:disabled{opacity:.42;cursor:not-allowed}
    .bp-upg-list{display:flex;flex-direction:column;gap:8px}
    .bp-upg-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:#111c30;border:1px solid #1e293b}
    .bp-upg-row.owned{border-color:rgba(16,185,129,.45);background:rgba(16,185,129,.08)}
    .bp-owned{font-size:11px;font-weight:800;color:#6ee7b7}
  `]
})
export class FishBagUiComponent {
  readonly fishing = inject(FishingService);
  readonly inv = inject(FishInventoryService);
  readonly market = inject(FishMarketService);
  readonly thumbs = inject(FishThumbnailService);
  private readonly stall = inject(FishStallService);

  readonly tab = signal<'slots' | 'upgrade'>('slots');
  readonly selectedUid = signal<string | null>(null);
  readonly feedback = signal<string | null>(null);
  readonly rarityMeta = RARITY_META;
  readonly bagTiers = BAG_TIERS;

  readonly weightPct = computed(() =>
    Math.min(100, Math.round((this.inv.currentWeightKg() / Math.max(1, this.inv.bagConfig().maxWeightKg)) * 100))
  );

  readonly slotCells = computed<Array<{ index: number; item: InventoryFishItem | null }>>(() => {
    const max = this.inv.bagConfig().maxSlots;
    const list = this.inv.items();
    return Array.from({ length: max }, (_, i) => ({ index: i, item: list[i] ?? null }));
  });

  readonly selectedItem = computed<InventoryFishItem | null>(() => {
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.inv.items().find((i) => i.uid === uid) ?? null;
  });

  selectItem(uid: string): void {
    this.selectedUid.set(this.selectedUid() === uid ? null : uid);
  }

  private flash(msg: string): void {
    this.feedback.set(msg);
    setTimeout(() => this.feedback.set(null), 2600);
  }

  goToVillageStall(): void {
    this.fishing.closeBag();
    this.stall.openModal();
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
