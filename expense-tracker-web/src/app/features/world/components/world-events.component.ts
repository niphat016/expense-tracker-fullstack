import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { WorldActivity, WorldEvent, WorldStoryChapter } from '../models/world.models';

@Component({
  selector: 'app-world-events',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="e-wrap" aria-label="เทศกาลและเรื่องราว">
      <div class="e-cols">
        <div class="e-col">
          <h3 class="e-title">เทศกาลตามฤดูกาล</h3>
          @for (ev of events; track ev.code) {
            <article class="e-card">
              <div class="e-top">
                <span class="e-name">{{ ev.titleTh }}</span>
                <span class="e-badge">{{ ev.isActive ? 'กำลังจัดกิจกรรม' : 'เร็วๆ นี้' }}</span>
              </div>
              <p class="e-desc">{{ ev.descriptionTh }}</p>
              <div class="e-bonus">🎁 {{ ev.bonusSummaryTh }}</div>
            </article>
          }
        </div>

        <div class="e-col">
          <h3 class="e-title">บันทึกการเติบโต</h3>
          <div class="e-history">
            @if (history.length === 0) {
              <div class="e-empty">ยังไม่มีประวัติในโลกมรกต ลองทำภารกิจแรกเพื่อรับ XP ได้เลย!</div>
            } @else {
              @for (item of history; track item.activityId) {
                <div class="e-hist-row">
                  <div style="min-width:0;">
                    <div class="e-hist-title">{{ item.titleTh }}</div>
                    <div class="e-hist-date">{{ formatThaiDate(item.createdAtUtc) }}</div>
                  </div>
                  <span class="e-hist-xp">+{{ item.xpDelta }} XP</span>
                </div>
              }
            }
          </div>
        </div>
      </div>

      @if (storyChapters.length > 0) {
        <div class="e-story-wrap">
          <h3 class="e-title">เรื่องราวการเดินทางของเกาะมรกต</h3>
          <div class="e-story-grid">
            @for (ch of storyChapters; track ch.code) {
              <article class="e-story-card" [class.unlocked]="ch.isUnlocked">
                <div class="e-top">
                  <span class="e-story-title">{{ ch.titleTh }}</span>
                  <span>{{ ch.isUnlocked ? '📖' : '🔒' }}</span>
                </div>
                <p class="e-desc">{{ ch.isUnlocked ? ch.narrativeTh : 'เงื่อนไข: ' + ch.unlockHintTh }}</p>
              </article>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    .e-wrap { display: flex; flex-direction: column; gap: 16px; }
    .e-cols { display: grid; grid-template-columns: 1fr; gap: 14px; }
    @media (min-width: 768px) { .e-cols { grid-template-columns: 1fr 1fr; } }
    .e-col { display: flex; flex-direction: column; gap: 10px; }
    .e-title { margin: 0; font-size: 15px; font-weight: 800; color: #FFFFFF; }
    .e-card { background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 16px; padding: 13px; display: flex; flex-direction: column; gap: 8px; }
    .e-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .e-name { font-size: 13.5px; font-weight: 800; color: #FFFFFF; }
    .e-badge { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(16, 185, 129, 0.18); color: #6EE7B7; }
    .e-desc { margin: 0; font-size: 11.5px; color: #CBD5E1; line-height: 1.45; }
    .e-bonus { font-size: 11px; color: #FDE68A; background: #0B1120; border: 1px solid #1E293B; border-radius: 10px; padding: 7px 10px; }
    .e-history { background: rgba(15, 23, 42, 0.9); border: 1px solid #1E293B; border-radius: 16px; overflow: hidden; }
    .e-empty { padding: 20px; text-align: center; font-size: 11.5px; color: #94A3B8; }
    .e-hist-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 13px; border-bottom: 1px solid #1E293B; }
    .e-hist-row:last-child { border-bottom: none; }
    .e-hist-title { font-size: 12px; font-weight: 700; color: #E2E8F0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .e-hist-date { font-size: 10.5px; color: #94A3B8; margin-top: 2px; }
    .e-hist-xp { font-size: 11.5px; font-weight: 800; color: #6EE7B7; flex-shrink: 0; }
    .e-story-wrap { display: flex; flex-direction: column; gap: 10px; }
    .e-story-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 640px) { .e-story-grid { grid-template-columns: repeat(2, 1fr); } }
    .e-story-card { background: rgba(11, 17, 32, 0.85); border: 1px solid #1E293B; border-radius: 16px; padding: 13px; display: flex; flex-direction: column; gap: 6px; opacity: 0.75; }
    .e-story-card.unlocked { background: rgba(15, 23, 42, 0.9); border-color: rgba(16, 185, 129, 0.38); opacity: 1; }
    .e-story-title { font-size: 12.5px; font-weight: 800; color: #6EE7B7; }
  `]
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
