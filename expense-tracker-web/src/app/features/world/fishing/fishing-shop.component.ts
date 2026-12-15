import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FishingService } from './fishing.service';
import { FishJournalService } from './fish-journal.service';
import { AnglerRankService } from './angler-rank.service';
import {
  FishingSpotId,
  ROD_TIERS,
  RodTier,
  SHOP_GUIDES,
  SHOP_TOOLS,
  ShopToolId
} from './fishing.config';

@Component({
  selector: 'app-fishing-shop',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (fishing.shopOpen()) {
      <div class="shop-backdrop" (click)="fishing.closeShop()">
        <div class="shop-modal" (click)="$event.stopPropagation()">
          <div class="shop-head">
            <div>
              <h3>🏪 ร้านอุปกรณ์ตกปลา (ใช้เหรียญเท่านั้น)</h3>
              <p class="shop-sub">สะสมเหรียญจากการตกปลาเพื่ออัปเกรดคู่มือ เครื่องมือ และเบ็ดตกปลา</p>
            </div>
            <div class="shop-head-right">
              <span class="coin-pill">🪙 {{ fishing.data().coins | number }} เหรียญ</span>
              <button type="button" class="close-btn" (click)="fishing.closeShop()">✕</button>
            </div>
          </div>

          <div class="shop-tabs">
            <button type="button" class="stab" [class.active]="tab() === 'guides'" (click)="tab.set('guides')">
              📘 คู่มือจุดตกปลา ({{ journal.state().ownedGuides.length }}/5)
            </button>
            <button type="button" class="stab" [class.active]="tab() === 'tools'" (click)="tab.set('tools')">
              🧰 อุปกรณ์พิเศษ ({{ journal.state().ownedTools.length }}/4)
            </button>
            <button type="button" class="stab" [class.active]="tab() === 'rods'" (click)="tab.set('rods')">
              🎣 เบ็ดและสาย (T{{ journal.rodTier() }}/5)
            </button>
          </div>

          @if (feedback()) {
            <div class="shop-feedback">{{ feedback() }}</div>
          }

          <div class="shop-body">
            @if (tab() === 'guides') {
              <div class="shop-grid">
                @for (g of guides; track g.id) {
                  <div class="shop-card" [class.owned]="journal.hasGuide(g.spotId)">
                    <div class="card-icon">{{ g.icon }}</div>
                    <div class="card-info">
                      <div class="card-title">{{ g.nameTh }}</div>
                      <div class="card-desc">{{ g.descriptionTh }}</div>
                    </div>
                    <div class="card-action">
                      @if (journal.hasGuide(g.spotId)) {
                        <span class="owned-badge">✓ ซื้อแล้ว</span>
                      } @else {
                        <button
                          type="button"
                          class="buy-btn"
                          [disabled]="fishing.data().coins < g.price"
                          (click)="buyGuide(g.spotId, g.nameTh)"
                        >
                          🪙 {{ g.price | number }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            @if (tab() === 'tools') {
              <div class="shop-grid">
                @for (t of tools; track t.id) {
                  <div class="shop-card" [class.owned]="journal.hasTool(t.id)">
                    <div class="card-icon">{{ t.icon }}</div>
                    <div class="card-info">
                      <div class="card-title">{{ t.nameTh }}</div>
                      <div class="card-desc">{{ t.descriptionTh }}</div>
                    </div>
                    <div class="card-action">
                      @if (journal.hasTool(t.id)) {
                        <span class="owned-badge">✓ มีแล้ว</span>
                      } @else {
                        <button
                          type="button"
                          class="buy-btn"
                          [disabled]="fishing.data().coins < t.price"
                          (click)="buyTool(t.id, t.nameTh)"
                        >
                          🪙 {{ t.price | number }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            @if (tab() === 'rods') {
              <div class="shop-grid">
                @for (r of rods; track r.tier) {
                  <div class="shop-card" [class.owned]="journal.rodTier() >= r.tier">
                    <div class="card-icon">{{ r.icon }}</div>
                    <div class="card-info">
                      <div class="card-title">{{ r.nameTh }}</div>
                      <div class="card-desc">{{ r.descriptionTh }}</div>
                    </div>
                    <div class="card-action">
                      @if (journal.rodTier() >= r.tier) {
                        <span class="owned-badge">
                          {{ journal.rodTier() === r.tier ? '✓ ใช้งานอยู่' : '✓ ปลดล็อกแล้ว' }}
                        </span>
                      } @else if (anglerRank.rank() < r.requiredRank) {
                        <span class="lock-badge">🔒 ต้องถึง Rank {{ r.requiredRank }}</span>
                      } @else if (r.tier > journal.rodTier() + 1) {
                        <span class="lock-badge">ต้องมี T{{ r.tier - 1 }} ก่อน</span>
                      } @else {
                        <button
                          type="button"
                          class="buy-btn"
                          [disabled]="fishing.data().coins < r.price"
                          (click)="buyRod(r.tier, r.nameTh)"
                        >
                          🪙 {{ r.price | number }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .shop-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10120;
      background: rgba(6, 15, 28, 0.72);
      backdrop-filter: blur(8px);
      display: grid;
      place-items: center;
      padding: 14px;
    }
    .shop-modal {
      width: min(600px, 100%);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      background: linear-gradient(180deg, rgba(13, 28, 46, 0.98), rgba(9, 20, 35, 0.98));
      border: 1px solid rgba(56, 189, 248, 0.35);
      border-radius: 20px;
      padding: 16px;
      color: #f8fafc;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
    }
    .shop-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 12px;
    }
    .shop-head h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
    }
    .shop-sub {
      margin: 3px 0 0;
      font-size: 11px;
      color: #94a3b8;
    }
    .shop-head-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .coin-pill {
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(251, 191, 36, 0.18);
      border: 1px solid rgba(251, 191, 36, 0.45);
      color: #fde68a;
      font-size: 12px;
      font-weight: 800;
    }
    .close-btn {
      width: 30px;
      height: 30px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.08);
      color: #e2e8f0;
      cursor: pointer;
    }
    .shop-tabs {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }
    .stab {
      border: 1px solid rgba(148, 163, 184, 0.2);
      background: rgba(255, 255, 255, 0.04);
      color: #cbd5e1;
      border-radius: 11px;
      padding: 8px 6px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .stab.active {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.28), rgba(56, 189, 248, 0.25));
      border-color: rgba(52, 211, 153, 0.65);
      color: #ffffff;
    }
    .shop-feedback {
      margin-bottom: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: rgba(16, 185, 129, 0.2);
      border: 1px solid rgba(52, 211, 153, 0.45);
      color: #a7f3d0;
      font-size: 12px;
      font-weight: 700;
      text-align: center;
    }
    .shop-body {
      overflow-y: auto;
      padding-right: 2px;
    }
    .shop-grid {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .shop-card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 11px 12px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(148, 163, 184, 0.18);
    }
    .shop-card.owned {
      border-color: rgba(52, 211, 153, 0.4);
      background: rgba(16, 185, 129, 0.08);
    }
    .card-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.7);
      display: grid;
      place-items: center;
      font-size: 20px;
      flex-shrink: 0;
    }
    .card-info {
      flex: 1;
      min-width: 0;
    }
    .card-title {
      font-size: 13px;
      font-weight: 800;
      color: #f8fafc;
    }
    .card-desc {
      margin-top: 2px;
      font-size: 11px;
      color: #94a3b8;
      line-height: 1.35;
    }
    .card-action {
      flex-shrink: 0;
    }
    .buy-btn {
      padding: 7px 12px;
      border-radius: 10px;
      border: 0;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      color: #0b1322;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .buy-btn:disabled {
      background: rgba(148, 163, 184, 0.2);
      color: #64748b;
      cursor: not-allowed;
    }
    .owned-badge {
      padding: 5px 10px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.22);
      color: #6ee7b7;
      font-size: 11px;
      font-weight: 800;
    }
    .lock-badge {
      padding: 5px 9px;
      border-radius: 999px;
      background: rgba(100, 116, 139, 0.25);
      color: #94a3b8;
      font-size: 10px;
      font-weight: 700;
    }
  `]
})
export class FishingShopComponent {
  readonly fishing = inject(FishingService);
  readonly journal = inject(FishJournalService);
  readonly anglerRank = inject(AnglerRankService);

  readonly tab = signal<'guides' | 'tools' | 'rods'>('guides');
  readonly feedback = signal<string | null>(null);

  readonly guides = SHOP_GUIDES;
  readonly tools = SHOP_TOOLS;
  readonly rods = ROD_TIERS;

  buyGuide(spotId: FishingSpotId, nameTh: string): void {
    const ok = this.journal.buyGuide(spotId, (amt) => this.fishing.spendCoins(amt));
    if (ok) {
      this.showFeedback(`ซื้อ ${nameTh} สำเร็จ! ปลาทั่วไปในจุดนี้ขึ้นความรู้ระดับ 3 แล้ว 📘`);
    }
  }

  buyTool(toolId: ShopToolId, nameTh: string): void {
    const ok = this.journal.buyTool(toolId, (amt) => this.fishing.spendCoins(amt));
    if (ok) {
      this.showFeedback(`ซื้อ ${nameTh} สำเร็จ! พร้อมใช้งานทันที ✨`);
    }
  }

  buyRod(tier: RodTier, nameTh: string): void {
    const ok = this.journal.upgradeRod(tier, this.anglerRank.rank(), (amt) => this.fishing.spendCoins(amt));
    if (ok) {
      this.showFeedback(`อัปเกรดเป็น ${nameTh} สำเร็จ! 🎣`);
    }
  }

  private showFeedback(msg: string): void {
    this.feedback.set(msg);
    setTimeout(() => this.feedback.set(null), 3200);
  }
}
