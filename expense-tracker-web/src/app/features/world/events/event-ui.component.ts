import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { EventCalendarService } from './event-calendar.service';

@Component({
  selector: 'app-event-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (events.claimToast(); as msg) {
      <div class="ev-toast">{{ msg }}</div>
    }

    <!-- 1. NEW YEAR FESTIVE OVERLAY (Lanterns + Fireworks + Midnight Countdown) -->
    @if (events.isNewYearActive()) {
      <div class="ev-garland ny" aria-hidden="true">
        <span>🏮</span><span>✨</span><span>🏮</span><span>🎇</span><span>🏮</span><span>✨</span><span>🏮</span><span>🎆</span><span>🏮</span>
      </div>
      <div class="ev-fireworks" aria-hidden="true">
        <span class="fw fw1">🎆</span>
        <span class="fw fw2">🎇</span>
        <span class="fw fw3">✨</span>
      </div>
      @if (events.newYearCountdown(); as cd) {
        <button type="button" class="ev-countdown-pill" (click)="openActiveById('new-year')">
          <span class="cd-lbl">🎆 {{ cd.labelTh }}</span>
          <strong class="cd-time">{{ cd.timeText }}</strong>
          <span class="cd-sub">โคมไฟ & พลุที่ท่าเรือ • รับรางวัล 3 วันติด</span>
        </button>
      }
    }

    <!-- 2. CHRISTMAS FESTIVE OVERLAY (Tree Lights + Snow Sparkles + Santa-on-Boat Badge) -->
    @if (events.isChristmasActive()) {
      <div class="ev-garland xmas" aria-hidden="true">
        <i class="bulb r"></i><i class="bulb g"></i><i class="bulb y"></i>
        <i class="bulb r"></i><i class="bulb g"></i><i class="bulb y"></i>
        <i class="bulb r"></i><i class="bulb g"></i><i class="bulb y"></i>
        <i class="bulb r"></i><i class="bulb g"></i><i class="bulb y"></i>
      </div>
      <div class="ev-snow" aria-hidden="true">
        <span>❄️</span><span>✨</span><span>❄️</span><span>✨</span><span>❄️</span>
      </div>
      <button type="button" class="ev-santa-pill" (click)="openActiveById('christmas')">
        <span>🎅⛵ ซานต้าจอดเรือส่งของขวัญที่ท่าเรือแล้ว!</span>
        <strong>🎄 แตะรับของขวัญคริสต์มาส</strong>
      </button>
    }

    <!-- 3. COMPACT ISLAND FESTIVAL BANNER + CALENDAR BUTTON -->
    @if (events.bannerItem(); as b) {
      <div class="ev-banner-wrap">
        <button type="button" class="ev-banner" [class.live]="b.isActiveNow" (click)="events.openDetail(b.event)">
          <span class="ev-b-ico">{{ b.event.icon }}</span>
          <span class="ev-b-txt">
            @if (b.isActiveNow) {
              <strong>กำลังจัด: {{ b.event.shortNameTh }}</strong>
              @if (b.event.calmTheme) { <em>(ธีมสงบ)</em> }
            } @else {
              <strong>อีก {{ b.daysUntil }} วัน: {{ b.event.shortNameTh }}</strong>
            }
          </span>
        </button>
        <button type="button" class="ev-cal-btn" (click)="events.openCalendar()" aria-label="เปิดปฏิทินเทศกาล 60 วัน">
          🗓️ ปฏิทิน
        </button>
      </div>
    }

    <!-- 4. FESTIVAL DETAIL & REWARD CLAIM MODAL -->
    @if (events.detailEvent(); as ev) {
      @let isLive = isEventLive(ev.id);
      <div class="ev-backdrop" (click)="events.closeDetail()">
        <div class="ev-modal" (click)="$event.stopPropagation()">
          <div class="ev-head">
            <div>
              <div class="ev-kicker">
                {{ ev.icon }} เทศกาลเกาะมรกต
                @if (ev.statusTag) { <span class="ev-tag warn">{{ ev.statusTag }}</span> }
                @if (ev.calmTheme) { <span class="ev-tag calm">🕯️ ธีมสงบ (งดเสียงดัง)</span> }
              </div>
              <h3>{{ ev.nameTh }}</h3>
            </div>
            <button type="button" class="ev-close" (click)="events.closeDetail()">✕</button>
          </div>

          <p class="ev-ann">{{ ev.announcementTh }}</p>
          <p class="ev-desc">{{ ev.descriptionTh }}</p>

          @if (ev.specialFishTh && ev.specialFishTh.length > 0) {
            <div class="ev-box">
              <strong>🐟 ปลาพิเศษประจำเทศกาล:</strong> {{ ev.specialFishTh.join(', ') }}
            </div>
          }

          @if (events.clockRollbackWarning()) {
            <div class="ev-warn">⚠️ ตรวจพบเวลาเครื่องย้อนหลัง ระบบล็อกการรับรางวัลชั่วคราวเพื่อความปลอดภัย</div>
          }

          <div class="ev-sec-lbl">
            <span>🎁 รางวัลประจำเทศกาล (รับได้ 1 ครั้งต่อเทศกาล)</span>
            @if (ev.id === 'new-year' && isLive) {
              <strong>ล็อกอินแล้ว {{ events.getLoginStreakForEvent(ev) }}/3 วัน</strong>
            }
          </div>
          <p class="ev-cond">เงื่อนไข: {{ ev.claimConditionTh }}</p>

          <div class="ev-rewards">
            @for (rw of ev.rewards; track rw.id) {
              @let claimed = events.isRewardClaimed(ev, rw);
              @let canClaim = events.canClaimReward(ev, rw);
              <div class="ev-rw-row" [class.claimed]="claimed">
                <span>{{ rw.icon }} {{ rw.labelTh }}</span>
                @if (claimed) {
                  <span class="ev-done">✓ รับแล้ว</span>
                } @else if (canClaim) {
                  <button type="button" class="ev-claim-btn" (click)="events.claimReward(ev, rw)">รับรางวัล</button>
                } @else {
                  <span class="ev-lock">{{ isLive ? 'ยังไม่ครบเงื่อนไข' : 'รอวันเทศกาล' }}</span>
                }
              </div>
            }
          </div>
        </div>
      </div>
    }

    <!-- 5. 60-DAY FESTIVAL CALENDAR & ISLAND CALENDAR MODAL -->
    @if (events.calendarOpen()) {
      @let isl = events.currentIslandDate();
      @let moon = events.currentMoonPhase();
      <div class="ev-backdrop" (click)="events.closeCalendar()">
        <div class="ev-modal wide" (click)="$event.stopPropagation()">
          <div class="ev-head">
            <div>
              <h3>🗓️ ปฏิทินเทศกาล (60 วันข้างหน้า)</h3>
              <p class="ev-sub">
                {{ isl.seasonIcon }} ปฏิทินเกาะ: ปีที่ {{ isl.islandYear }} • {{ isl.seasonLabelTh }} วันที่ {{ isl.dayInSeason }}/20
                • {{ moon.labelTh }}
              </p>
            </div>
            <button type="button" class="ev-close" (click)="events.closeCalendar()">✕</button>
          </div>

          <div class="ev-cal-list">
            @for (item of events.upcoming60Days(); track item.event.id + item.startDateIso) {
              <button type="button" class="ev-cal-row" [class.live]="item.isActiveNow" (click)="events.closeCalendar(); events.openDetail(item.event)">
                <div class="ev-cal-left">
                  <span class="ev-cal-ico">{{ item.event.icon }}</span>
                  <div>
                    <div class="ev-cal-name">
                      {{ item.event.nameTh }}
                      @if (item.event.statusTag) { <span class="ev-tag warn">{{ item.event.statusTag }}</span> }
                      @if (item.event.calmTheme) { <span class="ev-tag calm">สงบ</span> }
                    </div>
                    <div class="ev-cal-date">
                      {{ item.startDateIso }}{{ item.endDateIso !== item.startDateIso ? ' – ' + item.endDateIso : '' }}
                    </div>
                  </div>
                </div>
                <span class="ev-cal-days" [class.live]="item.isActiveNow">
                  {{ item.isActiveNow ? 'กำลังจัด!' : 'อีก ' + item.daysUntil + ' วัน' }}
                </span>
              </button>
            }
          </div>

          @if (events.pendingVerificationEvents().length > 0) {
            <div class="ev-pending">
              <strong>⏳ เทศกาลที่รอตรวจสอบวันที่ (ยังไม่กำหนดวัน):</strong>
              @for (p of events.pendingVerificationEvents(); track p.id) {
                <span>{{ p.icon }} {{ p.nameTh }} ({{ p.statusTag }})</span>
              }
            </div>
          }

          @if (events.isDev) {
            <div class="ev-dev">
              <span class="ev-dev-lbl">🛠️ DEV ทดสอบวันที่/เทศกาล:</span>
              <button type="button" class="ev-dev-btn gold" (click)="events.devSetFakeDate('2026-12-31T23:58:30+07:00'); events.devForceEvent(null)">🎆 ปีใหม่ 31 ธ.ค. 23:58</button>
              <button type="button" class="ev-dev-btn gold" (click)="events.devSetFakeDate('2026-12-25T19:00:00+07:00'); events.devForceEvent(null)">🎄 คริสต์มาส 25 ธ.ค.</button>
              <button type="button" class="ev-dev-btn" (click)="events.devSetFakeDate('2027-02-21T10:00:00+07:00'); events.devForceEvent(null)">🕯️ มาฆบูชา (สงบ)</button>
              <button type="button" class="ev-dev-btn" (click)="events.devSetFakeDate(null); events.devForceEvent(null)">📅 วันจริง</button>
              <button type="button" class="ev-dev-btn" (click)="events.devForceEvent('new-year')">บังคับเปิดปีใหม่</button>
              <button type="button" class="ev-dev-btn" (click)="events.devForceEvent('christmas')">บังคับเปิดคริสต์มาส</button>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .ev-toast{position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:10140;background:#0a1f30;border:1px solid #34d399;color:#ecfdf5;padding:7px 14px;border-radius:99px;font:700 12px/1.3 inherit;pointer-events:none}
    .ev-garland{position:fixed;top:0;inset-inline:0;z-index:10018;display:flex;justify-content:space-around;padding:4px 16px;pointer-events:none;font-size:18px}
    .ev-garland.ny{background:linear-gradient(180deg,rgba(180,83,9,.32),transparent)}
    .ev-garland.xmas{background:linear-gradient(180deg,rgba(153,27,27,.28),transparent);padding:7px 16px}
    .bulb{width:10px;height:10px;border-radius:50%;display:block;animation:ev-blink 1.3s infinite alternate}
    .bulb.r{background:#ef4444;box-shadow:0 0 10px #ef4444}.bulb.g{background:#22c55e;box-shadow:0 0 10px #22c55e;animation-delay:.4s}.bulb.y{background:#fbbf24;box-shadow:0 0 10px #fbbf24;animation-delay:.8s}
    .ev-fireworks,.ev-snow{position:fixed;inset:0;z-index:10016;pointer-events:none;overflow:hidden}
    .fw{position:absolute;font-size:32px;animation:ev-burst 2.2s infinite ease-out}
    .fw1{left:14%;top:22%}.fw2{right:16%;top:18%;animation-delay:.7s}.fw3{left:48%;top:15%;animation-delay:1.4s}
    .ev-snow{display:flex;justify-content:space-around;padding-top:12vh;font-size:20px;opacity:.8;animation:ev-drift 4s ease-in-out infinite alternate}
    .ev-countdown-pill,.ev-santa-pill{position:fixed;top:62px;left:50%;transform:translateX(-50%);z-index:10025;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 16px;border-radius:16px;cursor:pointer;color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.45)}
    .ev-countdown-pill{background:linear-gradient(135deg,rgba(124,45,18,.92),rgba(15,23,42,.95));border:1.5px solid #fbbf24}
    .ev-santa-pill{background:linear-gradient(135deg,rgba(153,27,27,.92),rgba(6,78,59,.94));border:1.5px solid #fde047;font-size:11.5px}
    .cd-lbl{font-size:11px;font-weight:800;color:#fde68a}.cd-time{font-size:22px;font-weight:900;letter-spacing:2px;color:#fff}.cd-sub{font-size:10px;color:#cbd5e1}
    .ev-banner-wrap{position:fixed;top:116px;left:10px;z-index:10019;display:flex;align-items:center;gap:5px;max-width:calc(100vw - 20px)}
    .ev-banner{display:flex;align-items:center;gap:6px;padding:5px 11px;border-radius:99px;background:rgba(11,17,32,.86);border:1px solid rgba(251,191,36,.45);color:#fef3c7;font-size:11px;cursor:pointer;backdrop-filter:blur(8px)}
    .ev-banner.live{background:linear-gradient(135deg,rgba(180,83,9,.88),rgba(15,23,42,.9));border-color:#fbbf24}
    .ev-b-ico{font-size:14px}.ev-b-txt em{font-style:normal;color:#93c5fd;margin-left:4px}
    .ev-cal-btn{padding:5px 9px;border-radius:99px;background:rgba(11,17,32,.86);border:1px solid rgba(56,189,248,.45);color:#bae6fd;font-size:11px;font-weight:800;cursor:pointer}
    .ev-backdrop{position:fixed;inset:0;z-index:10135;background:rgba(4,12,24,.75);backdrop-filter:blur(8px);display:grid;place-items:center;padding:14px}
    .ev-modal{width:min(500px,100%);max-height:85vh;overflow-y:auto;background:#0b1929;border:1px solid rgba(251,191,36,.4);border-radius:20px;padding:16px;color:#f8fafc;display:flex;flex-direction:column;gap:10px}
    .ev-modal.wide{width:min(560px,100%)}
    .ev-head,.ev-sec-lbl,.ev-rw-row,.ev-cal-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .ev-head{align-items:flex-start}.ev-head h3{margin:2px 0 0;font-size:16px;font-weight:800}
    .ev-kicker{font-size:11px;font-weight:800;color:#fde68a;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .ev-sub,.ev-desc,.ev-cond{margin:0;font-size:11.5px;color:#94a3b8}.ev-ann{margin:0;font-size:12.5px;color:#f8fafc;line-height:1.45}
    .ev-close{width:30px;height:30px;border-radius:10px;border:1px solid #ffffff26;background:#ffffff14;color:#e2e8f0;cursor:pointer}
    .ev-tag{padding:1px 7px;border-radius:99px;font-size:10px;font-weight:800}
    .ev-tag.warn{background:rgba(245,158,11,.25);color:#fde68a}.ev-tag.calm{background:rgba(56,189,248,.22);color:#bae6fd}
    .ev-box{padding:8px 10px;border-radius:10px;background:rgba(56,189,248,.12);border:1px solid rgba(56,189,248,.3);font-size:11.5px;color:#e0f2fe}
    .ev-warn{padding:8px 10px;border-radius:10px;background:rgba(239,68,68,.18);border:1px solid #ef4444;font-size:11.5px;color:#fecdd3}
    .ev-sec-lbl{font-size:12px;font-weight:800;color:#e2e8f0}
    .ev-rewards,.ev-cal-list{display:flex;flex-direction:column;gap:7px}
    .ev-rw-row{padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid #1e293b;font-size:12px}
    .ev-rw-row.claimed{border-color:rgba(52,211,153,.4);background:rgba(16,185,129,.08)}
    .ev-claim-btn{padding:6px 12px;border-radius:9px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1c1002;font-size:11.5px;font-weight:800;cursor:pointer}
    .ev-done{font-size:11px;font-weight:800;color:#6ee7b7}.ev-lock{font-size:11px;color:#94a3b8}
    .ev-cal-row{width:100%;text-align:left;padding:9px 11px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid #1e293b;color:#f8fafc;cursor:pointer}
    .ev-cal-row.live{border-color:#fbbf24;background:rgba(251,191,36,.1)}
    .ev-cal-left{display:flex;align-items:center;gap:10px}.ev-cal-ico{font-size:20px}
    .ev-cal-name{font-size:12.5px;font-weight:800;display:flex;align-items:center;gap:5px;flex-wrap:wrap}.ev-cal-date{font-size:10.5px;color:#94a3b8}
    .ev-cal-days{font-size:11px;font-weight:800;color:#7dd3fc;white-space:nowrap}.ev-cal-days.live{color:#fde047}
    .ev-pending{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px dashed #334155;font-size:11px;color:#cbd5e1;display:flex;flex-wrap:wrap;gap:8px}
    .ev-dev{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding-top:8px;border-top:1px dashed #334155}
    .ev-dev-lbl{font-size:10px;font-weight:800;color:#fbbf24}
    .ev-dev-btn{font-size:10px;padding:4px 8px;border-radius:7px;border:1px solid #fbbf2459;background:#fbbf241f;color:#fef08a;cursor:pointer}
    .ev-dev-btn.gold{background:#f59e0b47;border-color:#fbbf24;font-weight:700}
    @keyframes ev-blink{from{opacity:.45;transform:scale(.9)}to{opacity:1;transform:scale(1.15)}}
    @keyframes ev-burst{0%{transform:scale(.5);opacity:0}30%{transform:scale(1.25);opacity:1}100%{transform:scale(1.6) translateY(-16px);opacity:0}}
    @keyframes ev-drift{from{transform:translateY(0)}to{transform:translateY(14px)}}
  `]
})
export class EventUiComponent {
  readonly events = inject(EventCalendarService);

  isEventLive(id: string): boolean {
    return this.events.activeEvents().some((e) => e.id === id);
  }

  openActiveById(id: string): void {
    const found = this.events.catalog().find((e) => e.id === id);
    if (found) this.events.openDetail(found);
  }
}
