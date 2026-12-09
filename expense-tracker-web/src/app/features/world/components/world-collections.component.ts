import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { WorldCollectible } from '../models/world.models';

@Component({
  selector: 'app-world-collections',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="space-y-4" aria-label="สมุดสะสมแห่งเกาะมรกต">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-white">สมุดสะสมพฤกษชาติและวัตถุล้ำค่า</h3>
          <p class="text-xs text-slate-400">ค้นพบของสะสมตามโซนต่างๆ เพื่อบันทึกเรื่องราวของเกาะ (+45 XP ต่อชิ้น)</p>
        </div>
        <div class="text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-emerald-300">
          ค้นพบแล้ว {{ discoveredCount() }} / {{ collectibles.length }} ชิ้น
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        @for (item of collectibles; track item.code) {
          <article class="rounded-2xl border p-4 flex flex-col justify-between gap-3 transition"
            [ngClass]="item.isDiscovered
              ? 'bg-slate-900/90 border-emerald-500/40'
              : (item.canDiscover
                  ? 'bg-emerald-950/45 border-amber-400/60 shadow-lg shadow-amber-500/10'
                  : 'bg-slate-950/60 border-slate-800 opacity-80')">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-2xl">{{ item.isDiscovered ? rarityIcon(item.category) : (item.canDiscover ? '✨' : '❓') }}</span>
                <span class="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border"
                  [ngClass]="rarityBadgeClass(item.rarity)">
                  {{ item.rarity }}
                </span>
              </div>
              <h4 class="text-sm font-bold text-white">
                {{ item.isDiscovered || item.canDiscover ? item.nameTh : '??? (ยังไม่ค้นพบ)' }}
              </h4>
              <p class="text-xs text-slate-300 leading-relaxed">
                {{ item.isDiscovered ? item.loreTh : item.descriptionTh }}
              </p>
            </div>

            <div class="pt-1">
              @if (item.isDiscovered) {
                <span class="block text-center text-[11px] font-medium text-emerald-400 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  ✓ บันทึกในสมุดสะสมแล้ว
                </span>
              } @else if (item.canDiscover) {
                <button
                  type="button"
                  [disabled]="busyCode === 'collect:' + item.code"
                  (click)="discover.emit(item.code)"
                  class="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition disabled:opacity-50">
                  {{ busyCode === 'collect:' + item.code ? 'กำลังเก็บ...' : 'เก็บเข้าสมุดสะสม (+45 XP)' }}
                </button>
              } @else {
                <p class="text-[11px] text-slate-400 bg-slate-900/80 rounded-xl px-2.5 py-1.5 border border-slate-800">
                  เงื่อนไข: {{ item.discoverHintTh }}
                </p>
              }
            </div>
          </article>
        }
      </div>
    </section>
  `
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

  rarityBadgeClass(rarity: string): string {
    switch (rarity) {
      case 'legendary': return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
      case 'epic': return 'bg-purple-500/20 text-purple-300 border-purple-400/50';
      case 'rare': return 'bg-sky-500/20 text-sky-300 border-sky-400/50';
      default: return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  }
}
