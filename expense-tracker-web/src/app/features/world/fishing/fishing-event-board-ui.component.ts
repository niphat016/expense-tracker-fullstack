import { CommonModule } from '@angular/common';
import { Component, HostListener, inject } from '@angular/core';
import { FishingEventService } from './fishing-event.service';
import { EVENT_SPECIAL_REWARDS, FISH_VARIANTS } from './fishing-events.config';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';

@Component({
  selector: 'app-fishing-event-board-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (evSvc.isBoardOpen()) {
      <div class="fev-backdrop" role="dialog" aria-modal="true" aria-label="กระดานอีเวนต์ตกปลาพิเศษ" (click)="evSvc.closeBoard()">
        <div class="fev-modal" (click)="$event.stopPropagation()">
          <div class="fev-head">
            <div>
              <h2 class="fev-title">🌠 กระดานอีเวนต์ตกปลาพิเศษ</h2>
              <span class="fev-sub">
                เวลาในเกม {{ clock.formattedTime() }} ({{ clock.timeBandLabel() }}) • อากาศ {{ weather.weatherLabel() }}
              </span>
            </div>
            <button type="button" class="fev-close" (click)="evSvc.closeBoard()" aria-label="ปิดกระดานอีเวนต์">✕</button>
          </div>

          @if (evSvc.feedbackText(); as fb) {
            <div class="fev-toast">{{ fb }}</div>
          }

          <div class="fev-scroll">
            <!-- Pity / Resonance Banner (no raw drop rate numbers exposed!) -->
            <div class="fev-pity-box">
              <span>{{ evSvc.pityHintTh() }}</span>
              <small>จับปลาสถานะพิเศษสะสม: {{ evSvc.state().totalVariantCatches }} ตัว (ไม่มีการซื้อโอกาสด้วยเงินจริง)</small>
            </div>

            <!-- Active Events Now -->
            <div class="fev-sec">🔥 อีเวนต์ที่กำลังเกิดขึ้นตอนนี้ ({{ evSvc.activeEvents().length }})</div>
            @if (evSvc.activeEvents().length === 0) {
              <p class="fev-muted">ยังไม่มีอีเวนต์พิเศษเปิดอยู่ในชั่วโมงนี้ ตรวจสอบรอบถัดไปและคำใบ้ด้านล่างได้เลย</p>
            } @else {
              <div class="fev-list">
                @for (ev of evSvc.activeEvents(); track ev.rule.id) {
                  <div class="fev-card active" [style.borderColor]="ev.variant.colorHex">
                    <div class="fev-card-top">
                      <span class="fev-name">{{ ev.rule.icon }} {{ ev.rule.nameTh }}</span>
                      <span class="fev-timer">⏱ {{ ev.remainingLabelTh }}</span>
                    </div>
                    <div class="fev-tags">
                      <span class="fev-var-pill" [style.background]="ev.variant.badgeBg">
                        {{ ev.variant.icon }} สถานะ {{ ev.variant.nameTh }} ({{ ev.variant.nameEn }})
                      </span>
                      <span class="fev-zone">📍 {{ ev.spotNamesTh.join(', ') }}</span>
                    </div>
                    <p class="fev-cond">เงื่อนไข: {{ ev.rule.conditionTh }}</p>
                    <p class="fev-hint">{{ ev.rule.advanceHintTh }}</p>
                  </div>
                }
              </div>
            }

            <!-- Upcoming Rotating Events -->
            <div class="fev-sec">🗓️ รอบอีเวนต์หมุนเวียนถัดไป (กลับมาตลอด ไม่พลาดถาวร)</div>
            <div class="fev-list">
              @for (up of evSvc.upcomingEvents(); track up.rule.id) {
                <div class="fev-card">
                  <div class="fev-card-top">
                    <span class="fev-name">{{ up.rule.icon }} {{ up.rule.nameTh }}</span>
                    <span class="fev-soon">{{ up.startsInLabelTh }}</span>
                  </div>
                  <div class="fev-tags">
                    <span class="fev-var-pill" [style.background]="up.variant.badgeBg">
                      {{ up.variant.icon }} {{ up.variant.nameTh }}
                    </span>
                    <span class="fev-zone">📍 {{ up.spotNamesTh.join(', ') }}</span>
                  </div>
                  <p class="fev-cond">เงื่อนไข: {{ up.rule.conditionTh }}</p>
                  <p class="fev-hint">💡 คำใบ้: {{ up.rule.advanceHintTh }}</p>
                </div>
              }
            </div>

            <!-- Event Special Rewards -->
            <div class="fev-sec">🎁 รางวัลพิเศษจากการสะสมปลาอีเวนต์</div>
            <div class="fev-list">
              @for (rew of rewards; track rew.id) {
                @let prog = evSvc.getRewardProgress(rew.id);
                @let claimed = evSvc.isRewardClaimed(rew.id);
                @let ready = !claimed && prog >= rew.targetVariantCatches;
                <div class="fev-rew" [class.ready]="ready" [class.done]="claimed">
                  <div class="fev-card-top">
                    <strong>{{ rew.titleTh }}</strong>
                    <span>{{ Math.min(prog, rew.targetVariantCatches) }}/{{ rew.targetVariantCatches }}</span>
                  </div>
                  <p class="fev-cond">{{ rew.descriptionTh }}</p>
                  <div class="fev-card-top" style="margin-top:4px;">
                    <span class="fev-rew-txt">
                      +{{ rew.rewardAnglerXp }} Angler XP
                      @if (rew.rewardDecorId) { • ของตกแต่งตู้ปลา }
                      @if (rew.rewardTitleTh) { • ฉายา "{{ rew.rewardTitleTh }}" }
                    </span>
                    @if (claimed) {
                      <span class="fev-claimed">✓ รับแล้ว</span>
                    } @else if (ready) {
                      <button type="button" class="fev-claim-btn" (click)="evSvc.claimEventReward(rew.id)">รับรางวัล</button>
                    } @else {
                      <span class="fev-soon">กำลังสะสม</span>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .fev-backdrop{position:fixed;inset:0;z-index:10145;background:#020814cc;backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:12px}
    .fev-modal{width:min(680px,100%);max-height:min(90vh,720px);background:#091728;border:1.5px solid #a855f766;border-radius:20px;color:#f1f5f9;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px #000b}
    .fev-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 16px;background:#131d36;border-bottom:1px solid #a855f733}
    .fev-title{margin:0;font:800 17px/1.2 inherit;color:#e9d5ff}.fev-sub{font-size:11px;color:#cbd5e1;display:block;margin-top:2px}
    .fev-close{width:34px;height:34px;border-radius:10px;border:1px solid #ffffff26;background:#ffffff14;color:#fff;cursor:pointer}
    .fev-toast{padding:8px 14px;background:#065f46;color:#d1fae5;font-size:12px;font-weight:700;text-align:center}
    .fev-scroll{flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:10px}
    .fev-pity-box{padding:9px 12px;border-radius:12px;background:#1e1b4b;border:1px solid #818cf855;font-size:12px;font-weight:700;color:#e0e7ff;display:flex;flex-direction:column;gap:2px}
    .fev-pity-box small{font-weight:500;font-size:10px;color:#c7d2fe}
    .fev-sec{font-size:12px;font-weight:800;color:#c4b5fd;margin-top:4px}.fev-muted{margin:0;font-size:12px;color:#94a3b8}
    .fev-list{display:flex;flex-direction:column;gap:8px}
    .fev-card,.fev-rew{padding:10px 12px;border-radius:13px;background:#0f2136;border:1px solid #ffffff1c;display:flex;flex-direction:column;gap:5px}
    .fev-card.active{background:#152842;box-shadow:0 0 18px #a855f726}
    .fev-rew.ready{border-color:#fbbf24;background:#1f2836}.fev-rew.done{opacity:.75;border-color:#10b98155}
    .fev-card-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px}
    .fev-name{font-weight:800}.fev-timer{padding:2px 8px;border-radius:99px;background:#10b98133;color:#6ee7b7;font-size:11px;font-weight:800}
    .fev-soon{font-size:11px;color:#94a3b8}.fev-tags{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11px}
    .fev-var-pill{padding:2px 8px;border-radius:99px;font-size:10px;font-weight:800;color:#fff}.fev-zone{color:#93c5fd}
    .fev-cond{margin:0;font-size:11px;color:#cbd5e1}.fev-hint{margin:0;font-size:11px;color:#fde68a}
    .fev-rew-txt{font-size:10px;color:#fde047}.fev-claimed{font-size:11px;font-weight:800;color:#34d399}
    .fev-claim-btn{border:none;border-radius:8px;padding:5px 10px;background:#f59e0b;color:#1c1002;font:800 11px/1 inherit;cursor:pointer}
  `]
})
export class FishingEventBoardUiComponent {
  readonly evSvc = inject(FishingEventService);
  readonly clock = inject(WorldClockService);
  readonly weather = inject(WeatherService);
  readonly rewards = EVENT_SPECIAL_REWARDS;
  readonly variants = FISH_VARIANTS;
  readonly Math = Math;

  @HostListener('window:keydown.escape')
  onEsc(): void {
    if (this.evSvc.isBoardOpen()) this.evSvc.closeBoard();
  }
}
