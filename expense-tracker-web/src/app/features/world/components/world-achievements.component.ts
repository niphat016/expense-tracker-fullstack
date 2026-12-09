import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { WorldAchievement } from '../models/world.models';

@Component({
  selector: 'app-world-achievements',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="space-y-4" aria-label="ความสำเร็จใน Spendly World">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-lg font-bold text-white">หอเกียรติยศและความสำเร็จ</h3>
          <p class="text-xs text-slate-400">ปลดล็อกอัตโนมัติเมื่อคุณสร้างวินัยทางการเงินครบตามเงื่อนไข</p>
        </div>
        <span class="text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-amber-300">
          ปลดล็อกแล้ว {{ unlockedCount() }} / {{ achievements.length }}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        @for (a of achievements; track a.code) {
          <article class="rounded-2xl border p-4 flex items-start gap-3.5 transition"
            [ngClass]="a.isUnlocked
              ? 'bg-slate-900/90 border-amber-400/45 shadow-lg shadow-amber-500/5'
              : 'bg-slate-950/65 border-slate-800/80 opacity-85'">
            <div class="w-11 h-11 rounded-2xl flex items-center justify-center text-xl shrink-0 border"
              [ngClass]="a.isUnlocked ? 'bg-amber-400/15 border-amber-400/40' : 'bg-slate-900 border-slate-800'">
              {{ a.isUnlocked ? '🏆' : '🔒' }}
            </div>
            <div class="flex-1 min-w-0 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <h4 class="text-sm font-bold text-white truncate">{{ a.titleTh }}</h4>
                <span class="text-[11px] font-semibold text-emerald-300 shrink-0">+{{ a.xpReward }} XP</span>
              </div>
              <p class="text-xs text-slate-400">{{ a.descriptionTh }}</p>
              <div class="space-y-1">
                <div class="flex justify-between text-[11px] text-slate-300">
                  <span>{{ a.isUnlocked ? 'ปลดล็อกแล้ว' : 'ความคืบหน้า' }}</span>
                  <span>{{ a.currentProgress }} / {{ a.targetProgress }}</span>
                </div>
                <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div class="h-full rounded-full transition-all"
                    [ngClass]="a.isUnlocked ? 'bg-amber-400' : 'bg-emerald-500'"
                    [style.width.%]="(a.currentProgress / (a.targetProgress || 1)) * 100"></div>
                </div>
              </div>
            </div>
          </article>
        }
      </div>
    </section>
  `
})
export class WorldAchievementsComponent {
  @Input({ required: true }) achievements: WorldAchievement[] = [];

  unlockedCount(): number {
    return this.achievements.filter((a) => a.isUnlocked).length;
  }
}
