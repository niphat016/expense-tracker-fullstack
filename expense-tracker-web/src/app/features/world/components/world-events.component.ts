import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { WorldActivity, WorldEvent, WorldStoryChapter } from '../models/world.models';

@Component({
  selector: 'app-world-events',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-label="เทศกาลและประวัติความคืบหน้า">
      <div class="lg:col-span-6 space-y-3">
        <div>
          <h3 class="text-lg font-bold text-white">เทศกาลและกิจกรรมตามฤดูกาล</h3>
          <p class="text-xs text-slate-400">กิจกรรมพิเศษที่ช่วยกระตุ้นวินัยการออมและการบันทึก</p>
        </div>

        @for (ev of events; track ev.code) {
          <article class="rounded-2xl border border-emerald-500/30 bg-slate-900/85 p-4 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full" [style.backgroundColor]="ev.themeColor"></span>
                <h4 class="text-sm font-bold text-white">{{ ev.titleTh }}</h4>
              </div>
              <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {{ ev.isActive ? 'กำลังจัดกิจกรรม' : 'เร็วๆ นี้' }}
              </span>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed">{{ ev.descriptionTh }}</p>
            <div class="rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 text-[11px] text-amber-200">
              🎁 {{ ev.bonusSummaryTh }}
            </div>
          </article>
        }
      </div>

      <div class="lg:col-span-6 space-y-3">
        <div>
          <h3 class="text-lg font-bold text-white">บันทึกการเติบโตของโลก</h3>
          <p class="text-xs text-slate-400">ประวัติการรับ XP และเหตุการณ์สำคัญล่าสุด</p>
        </div>

        <div class="rounded-2xl border border-slate-700/70 bg-slate-900/85 divide-y divide-slate-800">
          @if (history.length === 0) {
            <div class="p-6 text-center text-xs text-slate-400">
              ยังไม่มีประวัติในโลกมรกต ลองทำภารกิจแรกเพื่อรับ XP ได้เลย!
            </div>
          } @else {
            @for (item of history; track item.activityId) {
              <div class="px-4 py-3 flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-semibold text-slate-200 truncate">{{ item.titleTh }}</p>
                  <p class="text-[11px] text-slate-400">{{ formatThaiDate(item.createdAtUtc) }}</p>
                </div>
                <span class="text-xs font-bold text-emerald-400 shrink-0">+{{ item.xpDelta }} XP</span>
              </div>
            }
          }
        </div>
      </div>

      <!-- World Story Chapters -->
      @if (storyChapters.length > 0) {
        <div class="lg:col-span-12 space-y-3 pt-2">
          <div>
            <h3 class="text-lg font-bold text-white">เรื่องราวการเดินทางของเกาะมรกต</h3>
            <p class="text-xs text-slate-400">ปลดล็อกบทเรื่องราวใหม่เมื่อโลกของคุณเติบโตขึ้น</p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            @for (ch of storyChapters; track ch.code) {
              <article class="rounded-2xl border p-4 space-y-2"
                [ngClass]="ch.isUnlocked ? 'bg-slate-900/85 border-emerald-500/35' : 'bg-slate-950/60 border-slate-800 opacity-75'">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-emerald-300">{{ ch.titleTh }}</span>
                  <span class="text-xs">{{ ch.isUnlocked ? '📖' : '🔒' }}</span>
                </div>
                <p class="text-xs text-slate-300 leading-relaxed">
                  {{ ch.isUnlocked ? ch.narrativeTh : 'เงื่อนไข: ' + ch.unlockHintTh }}
                </p>
              </article>
            }
          </div>
        </div>
      }
    </section>
  `
})
export class WorldEventsComponent {
  @Input({ required: true }) events: WorldEvent[] = [];
  @Input() storyChapters: WorldStoryChapter[] = [];
  @Input({ required: true }) history: WorldActivity[] = [];

  formatThaiDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat('th-TH-u-ca-buddhist', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }
}
