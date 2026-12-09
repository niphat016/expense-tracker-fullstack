import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { WorldQuest } from '../models/world.models';

@Component({
  selector: 'app-world-quests',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="q-wrap" aria-label="ภารกิจประจำเกาะ">
      <div class="q-head">
        <div>
          <h3 class="q-title">ภารกิจเสริมสร้างวินัยการเงิน</h3>
          <p class="q-sub">ทุกภารกิจอ้างอิงจากพฤติกรรมการบันทึกและการวางแผนจริง</p>
        </div>
        <div class="q-filters">
          @for (f of filters; track f.key) {
            <button type="button" (click)="filter.set(f.key)" class="q-filter-btn" [class.active]="filter() === f.key">
              {{ f.label }}
            </button>
          }
        </div>
      </div>

      <div class="q-grid">
        @for (q of filteredQuests(); track q.code) {
          <article class="q-card" [class.claimable]="q.canClaim">
            <div class="q-card-top">
              <div>
                <span class="q-cat">{{ categoryLabel(q.category) }}</span>
                <h4 class="q-card-title">{{ q.titleTh }}</h4>
                <p class="q-card-desc">{{ q.descriptionTh }}</p>
              </div>
              <span class="q-xp">+{{ q.xpReward }} XP</span>
            </div>

            <div class="q-prog-wrap">
              <div class="q-prog-row">
                <span>ความคืบหน้า</span>
                <span>{{ q.currentProgress }} / {{ q.targetProgress }}</span>
              </div>
              <div class="q-track">
                <div class="q-fill" [style.width.%]="(q.currentProgress / (q.targetProgress || 1)) * 100"></div>
              </div>
            </div>

            <div class="q-actions">
              @if (q.isClaimed) {
                <span class="q-done-pill">✓ รับรางวัลแล้ว</span>
              } @else if (q.canClaim) {
                <button type="button" [disabled]="busyCode === 'quest:' + q.code" (click)="claim.emit(q.code)" class="q-claim-btn">
                  {{ busyCode === 'quest:' + q.code ? 'กำลังรับ...' : 'รับรางวัล +' + q.xpReward + ' XP' }}
                </button>
              } @else {
                <span class="q-wait-pill">กำลังดำเนินการ</span>
              }
            </div>
          </article>
        }
      </div>
    </section>
  `,
  styles: [`
    .q-wrap { display: flex; flex-direction: column; gap: 14px; }
    .q-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
    .q-title { margin: 0; font-size: 16px; font-weight: 800; color: #FFFFFF; }
    .q-sub { margin: 2px 0 0; font-size: 11.5px; color: #94A3B8; }
    .q-filters { display: flex; flex-wrap: wrap; gap: 6px; }
    .q-filter-btn { padding: 6px 12px; border-radius: 10px; border: 1px solid #334155; background: #0F172A; color: #CBD5E1; font-size: 11.5px; font-weight: 700; cursor: pointer; }
    .q-filter-btn.active { background: #10B981; color: #062825; border-color: #6EE7B7; }
    .q-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 640px) { .q-grid { grid-template-columns: 1fr 1fr; } }
    .q-card { background: rgba(15, 23, 42, 0.9); border: 1px solid #1E293B; border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .q-card.claimable { background: rgba(6, 40, 37, 0.7); border-color: rgba(16, 185, 129, 0.55); }
    .q-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .q-cat { display: inline-block; font-size: 10px; font-weight: 800; padding: 2px 8px; border-radius: 999px; background: rgba(56, 189, 248, 0.15); color: #7DD3FC; margin-bottom: 4px; }
    .q-card-title { margin: 0; font-size: 13.5px; font-weight: 800; color: #FFFFFF; }
    .q-card-desc { margin: 3px 0 0; font-size: 11.5px; color: #94A3B8; }
    .q-xp { flex-shrink: 0; font-size: 11.5px; font-weight: 800; padding: 4px 9px; border-radius: 10px; background: rgba(16, 185, 129, 0.18); color: #6EE7B7; border: 1px solid rgba(16, 185, 129, 0.35); }
    .q-prog-wrap { display: flex; flex-direction: column; gap: 5px; }
    .q-prog-row { display: flex; justify-content: space-between; font-size: 11px; color: #CBD5E1; font-weight: 600; }
    .q-track { height: 7px; border-radius: 999px; background: #1E293B; overflow: hidden; }
    .q-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #10B981, #5EEAD4); }
    .q-actions { display: flex; justify-content: flex-end; }
    .q-claim-btn { padding: 7px 14px; border-radius: 10px; border: none; background: #10B981; color: #062825; font-size: 11.5px; font-weight: 800; cursor: pointer; }
    .q-claim-btn:disabled { opacity: 0.5; }
    .q-done-pill { font-size: 11px; font-weight: 700; color: #6EE7B7; padding: 5px 10px; border-radius: 10px; background: rgba(16, 185, 129, 0.12); }
    .q-wait-pill { font-size: 11px; color: #94A3B8; padding: 5px 10px; border-radius: 10px; background: #0B1120; border: 1px solid #1E293B; }
  `]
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
