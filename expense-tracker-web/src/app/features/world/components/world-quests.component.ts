import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { WorldQuest } from '../models/world.models';

@Component({
  selector: 'app-world-quests',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="space-y-4" aria-label="ภารกิจประจำเกาะ">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-white">ภารกิจเสริมสร้างวินัยการเงิน</h3>
          <p class="text-xs text-slate-400">ทุกภารกิจอ้างอิงจากพฤติกรรมการบันทึกและการวางแผนจริง</p>
        </div>
        <div class="flex items-center gap-1.5">
          @for (f of filters; track f.key) {
            <button
              type="button"
              (click)="filter.set(f.key)"
              class="px-3 py-1.5 rounded-xl text-xs font-medium border transition"
              [ngClass]="filter() === f.key
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-semibold'
                : 'bg-slate-900/80 text-slate-300 border-slate-700/70 hover:border-emerald-500/40'">
              {{ f.label }}
            </button>
          }
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        @for (q of filteredQuests(); track q.code) {
          <article class="rounded-2xl border p-4 space-y-3 transition"
            [ngClass]="q.canClaim
              ? 'bg-emerald-950/50 border-emerald-400/60 shadow-lg shadow-emerald-500/10'
              : 'bg-slate-900/80 border-slate-700/70'">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="inline-block text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border mb-1.5"
                  [ngClass]="q.category === 'daily'
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : (q.category === 'weekly'
                        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30')">
                  {{ categoryLabel(q.category) }}
                </span>
                <h4 class="text-sm font-bold text-white">{{ q.titleTh }}</h4>
                <p class="text-xs text-slate-400 mt-0.5">{{ q.descriptionTh }}</p>
              </div>
              <span class="shrink-0 text-xs font-bold px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                +{{ q.xpReward }} XP
              </span>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs text-slate-300">
                <span>ความคืบหน้า</span>
                <span class="font-semibold">{{ q.currentProgress }} / {{ q.targetProgress }}</span>
              </div>
              <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all"
                  [style.width.%]="(q.currentProgress / (q.targetProgress || 1)) * 100"></div>
              </div>
            </div>

            <div class="flex justify-end">
              @if (q.isClaimed) {
                <span class="text-xs font-semibold text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  ✓ รับรางวัลแล้ว
                </span>
              } @else if (q.canClaim) {
                <button
                  type="button"
                  [disabled]="busyCode === 'quest:' + q.code"
                  (click)="claim.emit(q.code)"
                  class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs shadow-md shadow-emerald-500/20 transition disabled:opacity-50">
                  {{ busyCode === 'quest:' + q.code ? 'กำลังรับรางวัล...' : 'รับรางวัล +' + q.xpReward + ' XP' }}
                </button>
              } @else {
                <span class="text-xs text-slate-400 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-slate-800">
                  กำลังดำเนินการ
                </span>
              }
            </div>
          </article>
        }
      </div>
    </section>
  `
})
export class WorldQuestsComponent {
  @Input({ required: true }) set quests(val: WorldQuest[]) {
    this._quests.set(val);
  }
  @Input() busyCode: string | null = null;
  @Output() claim = new EventEmitter<string>();

  private readonly _quests = signal<WorldQuest[]>([]);
  readonly filter = signal<'all' | 'daily' | 'weekly' | 'milestone'>('all');

  readonly filters = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'daily', label: 'รายวัน' },
    { key: 'weekly', label: 'รายสัปดาห์' },
    { key: 'milestone', label: 'หมุดหมาย' }
  ] as const;

  readonly filteredQuests = computed(() => {
    const f = this.filter();
    const list = this._quests();
    return f === 'all' ? list : list.filter((q) => q.category === f);
  });

  categoryLabel(cat: string): string {
    switch (cat) {
      case 'daily': return 'รายวัน';
      case 'weekly': return 'รายสัปดาห์';
      default: return 'หมุดหมาย';
    }
  }
}
