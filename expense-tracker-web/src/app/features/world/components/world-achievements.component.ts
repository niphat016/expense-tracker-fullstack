import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { WorldAchievement } from '../models/world.models';

@Component({
  selector: 'app-world-achievements',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="a-wrap" aria-label="ความสำเร็จใน Spendly World">
      <div class="a-head">
        <div>
          <h3 class="a-title">หอเกียรติยศและความสำเร็จ</h3>
          <p class="a-sub">ปลดล็อกอัตโนมัติเมื่อคุณสร้างวินัยทางการเงินครบตามเงื่อนไข</p>
        </div>
        <span class="a-count">ปลดล็อกแล้ว {{ unlockedCount() }} / {{ achievements.length }}</span>
      </div>

      <div class="a-grid">
        @for (a of achievements; track a.code) {
          <article class="a-card" [class.unlocked]="a.isUnlocked">
            <div class="a-icon" [class.unlocked]="a.isUnlocked">{{ a.isUnlocked ? '🏆' : '🔒' }}</div>
            <div class="a-body">
              <div class="a-top">
                <h4 class="a-name">{{ a.titleTh }}</h4>
                <span class="a-xp">+{{ a.xpReward }} XP</span>
              </div>
              <p class="a-desc">{{ a.descriptionTh }}</p>
              <div class="a-prog-row">
                <span>{{ a.isUnlocked ? 'ปลดล็อกแล้ว' : 'ความคืบหน้า' }}</span>
                <span>{{ a.currentProgress }} / {{ a.targetProgress }}</span>
              </div>
              <div class="a-track">
                <div class="a-fill" [class.unlocked]="a.isUnlocked" [style.width.%]="(a.currentProgress / (a.targetProgress || 1)) * 100"></div>
              </div>
            </div>
          </article>
        }
      </div>
    </section>
  `,
  styles: [`
    .a-wrap { display: flex; flex-direction: column; gap: 14px; }
    .a-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .a-title { margin: 0; font-size: 16px; font-weight: 800; color: #FFFFFF; }
    .a-sub { margin: 2px 0 0; font-size: 11.5px; color: #94A3B8; }
    .a-count { font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 999px; background: #0F172A; border: 1px solid #334155; color: #F4C76A; }
    .a-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 640px) { .a-grid { grid-template-columns: 1fr 1fr; } }
    .a-card { background: rgba(15, 23, 42, 0.85); border: 1px solid #1E293B; border-radius: 16px; padding: 13px; display: flex; gap: 12px; align-items: flex-start; }
    .a-card.unlocked { border-color: rgba(244, 199, 106, 0.5); }
    .a-icon { width: 42px; height: 42px; border-radius: 13px; background: #0B1120; border: 1px solid #1E293B; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
    .a-icon.unlocked { background: rgba(244, 199, 106, 0.15); border-color: rgba(244, 199, 106, 0.4); }
    .a-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
    .a-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .a-name { margin: 0; font-size: 13.5px; font-weight: 800; color: #FFFFFF; }
    .a-xp { font-size: 11px; font-weight: 800; color: #6EE7B7; flex-shrink: 0; }
    .a-desc { margin: 0; font-size: 11.5px; color: #94A3B8; }
    .a-prog-row { display: flex; justify-content: space-between; font-size: 10.5px; color: #CBD5E1; margin-top: 2px; }
    .a-track { height: 6px; border-radius: 999px; background: #1E293B; overflow: hidden; }
    .a-fill { height: 100%; border-radius: 999px; background: #10B981; }
    .a-fill.unlocked { background: #F4C76A; }
  `]
})
export class WorldAchievementsComponent {
  @Input({ required: true }) achievements: WorldAchievement[] = [];

  unlockedCount(): number {
    return this.achievements.filter((a) => a.isUnlocked).length;
  }
}
