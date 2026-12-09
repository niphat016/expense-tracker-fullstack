import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { WorldCollectible } from '../models/world.models';

@Component({
  selector: 'app-world-collections',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="c-wrap" aria-label="สมุดสะสมแห่งเกาะมรกต">
      <div class="c-head">
        <div>
          <h3 class="c-title">สมุดสะสมพฤกษชาติและวัตถุล้ำค่า</h3>
          <p class="c-sub">ค้นพบของสะสมตามโซนต่างๆ (+45 XP ต่อชิ้น)</p>
        </div>
        <div class="c-count">ค้นพบแล้ว {{ discoveredCount() }} / {{ collectibles.length }} ชิ้น</div>
      </div>

      <div class="c-grid">
        @for (item of collectibles; track item.code) {
          <article class="c-card" [class.discovered]="item.isDiscovered" [class.ready]="item.canDiscover">
            <div class="c-card-body">
              <div class="c-top">
                <span class="c-emoji">{{ item.isDiscovered ? rarityIcon(item.category) : (item.canDiscover ? '✨' : '❓') }}</span>
                <span class="c-rarity">{{ item.rarity }}</span>
              </div>
              <h4 class="c-name">{{ item.isDiscovered || item.canDiscover ? item.nameTh : '??? (ยังไม่ค้นพบ)' }}</h4>
              <p class="c-desc">{{ item.isDiscovered ? item.loreTh : item.descriptionTh }}</p>
            </div>

            @if (item.isDiscovered) {
              <span class="c-done">✓ บันทึกในสมุดสะสมแล้ว</span>
            } @else if (item.canDiscover) {
              <button type="button" [disabled]="busyCode === 'collect:' + item.code" (click)="discover.emit(item.code)" class="c-btn">
                {{ busyCode === 'collect:' + item.code ? 'กำลังเก็บ...' : 'เก็บเข้าสมุด (+45 XP)' }}
              </button>
            } @else {
              <p class="c-hint">เงื่อนไข: {{ item.discoverHintTh }}</p>
            }
          </article>
        }
      </div>
    </section>
  `,
  styles: [`
    .c-wrap { display: flex; flex-direction: column; gap: 14px; }
    .c-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .c-title { margin: 0; font-size: 16px; font-weight: 800; color: #FFFFFF; }
    .c-sub { margin: 2px 0 0; font-size: 11.5px; color: #94A3B8; }
    .c-count { font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 999px; background: #0F172A; border: 1px solid #334155; color: #6EE7B7; }
    .c-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 600px) { .c-grid { grid-template-columns: 1fr 1fr; } }
    .c-card { background: rgba(15, 23, 42, 0.85); border: 1px solid #1E293B; border-radius: 16px; padding: 13px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
    .c-card.discovered { border-color: rgba(16, 185, 129, 0.45); }
    .c-card.ready { background: rgba(6, 40, 37, 0.65); border-color: rgba(244, 199, 106, 0.6); }
    .c-card-body { display: flex; flex-direction: column; gap: 6px; }
    .c-top { display: flex; justify-content: space-between; align-items: center; }
    .c-emoji { font-size: 22px; }
    .c-rarity { font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: #1E293B; color: #CBD5E1; }
    .c-name { margin: 0; font-size: 13.5px; font-weight: 800; color: #FFFFFF; }
    .c-desc { margin: 0; font-size: 11.5px; color: #CBD5E1; line-height: 1.45; }
    .c-done { text-align: center; font-size: 11px; font-weight: 700; color: #6EE7B7; padding: 6px; border-radius: 10px; background: rgba(16, 185, 129, 0.12); }
    .c-btn { width: 100%; padding: 8px; border-radius: 10px; border: none; background: #F4C76A; color: #062825; font-size: 11.5px; font-weight: 800; cursor: pointer; }
    .c-hint { margin: 0; font-size: 11px; color: #94A3B8; background: #0B1120; border: 1px solid #1E293B; border-radius: 10px; padding: 6px 10px; }
  `]
})
export class WorldCollectionsComponent {
  @Input({ required: true }) collectibles: WorldCollectible[] = [];
  @Input() busyCode: string | null = null;
  @Output() discover = new EventEmitter<string>();

  discoveredCount(): number {
    return this.collectibles.filter((c) => c.isDiscovered).length;
  }

  rarityIcon(cat: string): string {
    switch (cat) {
      case 'flora': return '🌿';
      case 'mineral': return '💎';
      case 'treasure': return '🌰';
      case 'legendary': return '🔮';
      default: return '🧭';
    }
  }
}
