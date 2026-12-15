import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { AnglerRankService } from './angler-rank.service';
import { FishingService } from './fishing.service';
import { WorldClockService } from '../services/world-clock.service';
import { ANGLER_RANKS, AnglerRank } from './fishing.config';

@Component({
  selector: 'app-angler-rank-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <!-- 1. ANGLER RANK PROGRESS MODAL -->
    @if (rankSvc.modalOpen()) {
      @let cur = rankSvc.currentRankConfig();
      @let next = rankSvc.nextRankConfig();
      <div class="rk-backdrop" (click)="rankSvc.closeModal()">
        <div class="rk-modal" (click)="$event.stopPropagation()">
          <header class="rk-head">
            <div class="rk-badge-wrap">
              <div class="rk-badge">{{ cur.badgeIcon }}</div>
              <div>
                <div class="rk-kicker">ANGLER RANK (แยกจากเลเวลแอป)</div>
                <h3 class="rk-title">Rank {{ cur.rank }} • {{ cur.titleTh }}</h3>
              </div>
            </div>
            <button type="button" class="rk-close" (click)="rankSvc.closeModal()">✕</button>
          </header>

          <!-- XP Progress Bar -->
          <div class="rk-xp-card">
            <div class="rk-xp-row">
              <span>Angler XP สะสม</span>
              @if (next) {
                <strong>{{ rankSvc.xp() | number }} / {{ next.requiredXp | number }} XP</strong>
              } @else {
                <strong>{{ rankSvc.xp() | number }} XP (สูงสุดแล้ว!)</strong>
              }
            </div>
            <div class="rk-xp-track">
              <div class="rk-xp-fill" [style.width.%]="rankSvc.xpProgressPct()"></div>
            </div>
          </div>

          <!-- Mastery Gates for Next Rank -->
          @if (next) {
            <div class="rk-section">
              <div class="rk-sec-title">
                <span>🎯 ด่านความชำนาญเพื่อขึ้น Rank {{ next.rank }} ({{ next.titleTh }})</span>
                <span class="rk-status" [class.ok]="rankSvc.allGatesMet()">
                  {{ rankSvc.allGatesMet() ? '✓ ผ่านครบแล้ว' : 'ยังไม่ครบ' }}
                </span>
              </div>
              <div class="rk-gates">
                @for (g of rankSvc.gateProgress(); track g.condition.id) {
                  <div class="rk-gate-row" [class.met]="g.met">
                    <span>{{ g.met ? '✅' : '⬜' }} {{ g.condition.labelTh }}</span>
                    <strong>{{ g.current }} / {{ g.target }}</strong>
                  </div>
                }
              </div>

              <div class="rk-next-reward">
                <strong>🎁 รางวัลที่จะปลดล็อกที่ Rank {{ next.rank }}:</strong>
                <span>{{ next.rewardSummaryTh }}</span>
              </div>

              @if (rankSvc.canAdvanceRank()) {
                <button type="button" class="rk-up-btn" (click)="rankSvc.tryAdvanceRank()">
                  ✨ เลื่อนเป็น Rank {{ next.rank }} เดี๋ยวนี้!
                </button>
              }
            </div>
          }

          <!-- Roadmap R1-R8 -->
          <div class="rk-section">
            <div class="rk-sec-title"><span>🗺️ เส้นทางนักตกปลา Rank 1–8</span></div>
            <div class="rk-roadmap">
              @for (r of allRanks; track r.rank) {
                <div class="rk-step" [class.done]="rankSvc.rank() >= r.rank" [class.current]="rankSvc.rank() === r.rank">
                  <span class="rk-step-num">R{{ r.rank }}</span>
                  <div class="rk-step-info">
                    <strong>{{ r.badgeIcon }} {{ r.titleTh }}</strong>
                    <span>{{ r.rewardSummaryTh }} ({{ r.requiredXp | number }} XP)</span>
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- Dev Controls -->
          @if (clock.isDev) {
            <div class="rk-dev">
              <span class="rk-dev-lbl">🛠️ DEV ทดสอบ Rank:</span>
              @for (r of devRankList; track r) {
                <button type="button" class="rk-dev-btn" (click)="rankSvc.devSetRank(r, true)">R{{ r }}</button>
              }
              <button type="button" class="rk-dev-btn gold" (click)="rankSvc.devAddXp(500)">+500 XP</button>
              <button type="button" class="rk-dev-btn gold" (click)="rankSvc.devPassCurrentGate()">ผ่านด่านทันที</button>
              <button type="button" class="rk-dev-btn gold" (click)="fishing.devAddCoins(5000)">+5,000 เหรียญ</button>
              <button type="button" class="rk-dev-btn danger" (click)="rankSvc.devResetRank()">รีเซ็ต R1</button>
            </div>
          }
        </div>
      </div>
    }

    <!-- 2. RANK-UP & NEW SPOT UNLOCK CELEBRATION CARD (with fireworks burst) -->
    @if (rankSvc.celebration(); as cel) {
      <div class="rk-cel-backdrop" (click)="rankSvc.dismissCelebration()">
        <div class="rk-fireworks" aria-hidden="true">
          <span>✨</span><span>🎆</span><span>💎</span><span>🎇</span><span>🌟</span>
        </div>
        <div class="rk-cel-card" (click)="$event.stopPropagation()">
          <div class="rk-cel-pill">🎉 ANGLER RANK UP!</div>
          <div class="rk-cel-icon">{{ cel.badgeIcon }}</div>
          <h3>Rank {{ cel.newRank }} • {{ cel.titleTh }}</h3>
          <p class="rk-cel-sub">{{ cel.rewardSummaryTh }}</p>
          @if (cel.unlockedSpot) {
            <div class="rk-unlock-box">
              <strong>🗺️ ปลดล็อกจุดตกปลาใหม่!</strong>
              <div>{{ cel.unlockedSpot.nameTh }} — {{ cel.unlockedSpot.hazardLabelTh }}</div>
            </div>
          }
          @if (cel.unlockedRod) {
            <div class="rk-unlock-box rod">
              <strong>🎣 ปลดล็อกสิทธิ์ซื้อเบ็ดใหม่!</strong>
              <div>{{ cel.unlockedRod.nameTh }} (🪙 {{ cel.unlockedRod.price | number }})</div>
            </div>
          }
          <button type="button" class="rk-up-btn" (click)="rankSvc.dismissCelebration()">เยี่ยมเลย! ไปสำรวจกัน</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .rk-backdrop,.rk-cel-backdrop{position:fixed;inset:0;z-index:10125;background:rgba(4,12,24,.75);backdrop-filter:blur(8px);display:grid;place-items:center;padding:14px}
    .rk-modal{width:min(560px,100%);max-height:86vh;overflow-y:auto;background:#0b1929;border:1px solid rgba(56,189,248,.4);border-radius:20px;padding:16px;color:#f8fafc;display:flex;flex-direction:column;gap:12px}
    .rk-head,.rk-xp-row,.rk-sec-title,.rk-gate-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .rk-badge-wrap{display:flex;align-items:center;gap:10px}
    .rk-badge{width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#0ea5e9,#10b981);display:grid;place-items:center;font-size:24px}
    .rk-kicker{font-size:10px;font-weight:800;color:#7dd3fc;letter-spacing:.5px}
    .rk-title{margin:2px 0 0;font-size:17px;font-weight:800}
    .rk-close{width:30px;height:30px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:#e2e8f0;cursor:pointer}
    .rk-xp-card{padding:11px 12px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(148,163,184,.2);display:flex;flex-direction:column;gap:6px;font-size:12px}
    .rk-xp-track{height:10px;border-radius:999px;background:#1e293b;overflow:hidden}
    .rk-xp-fill{height:100%;background:linear-gradient(90deg,#10b981,#fbbf24);transition:width .4s ease}
    .rk-section{display:flex;flex-direction:column;gap:8px}
    .rk-sec-title{font-size:12px;font-weight:800;color:#e2e8f0}
    .rk-status{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(244,63,94,.2);color:#fda4af}
    .rk-status.ok{background:rgba(16,185,129,.22);color:#6ee7b7}
    .rk-gates,.rk-roadmap{display:flex;flex-direction:column;gap:6px}
    .rk-gate-row{padding:8px 10px;border-radius:10px;background:rgba(15,23,42,.8);border:1px solid #1e293b;font-size:12px}
    .rk-gate-row.met{border-color:rgba(52,211,153,.45);color:#a7f3d0}
    .rk-next-reward{padding:9px 11px;border-radius:12px;background:rgba(251,191,36,.12);border:1px solid rgba(251,191,36,.35);font-size:11.5px;display:flex;flex-direction:column;gap:2px;color:#fde68a}
    .rk-up-btn{width:100%;padding:11px;border-radius:12px;border:0;background:linear-gradient(135deg,#fbbf24,#f59e0b);color:#1c1002;font-size:13px;font-weight:900;cursor:pointer}
    .rk-step{display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(148,163,184,.14);opacity:.65}
    .rk-step.done{opacity:1;border-color:rgba(52,211,153,.35)}
    .rk-step.current{border-color:#fbbf24;background:rgba(251,191,36,.1)}
    .rk-step-num{padding:3px 7px;border-radius:8px;background:#1e293b;font-size:11px;font-weight:800;color:#7dd3fc}
    .rk-step-info{display:flex;flex-direction:column;font-size:11.5px}
    .rk-step-info span{font-size:10.5px;color:#94a3b8}
    .rk-dev{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding-top:8px;border-top:1px dashed rgba(255,255,255,.16)}
    .rk-dev-lbl{font-size:10px;font-weight:800;color:#fbbf24}
    .rk-dev-btn{font-size:10px;padding:3px 7px;border-radius:6px;border:1px solid rgba(251,191,36,.35);background:rgba(251,191,36,.12);color:#fef08a;cursor:pointer}
    .rk-dev-btn.gold{background:rgba(245,158,11,.28);border-color:#fbbf24;font-weight:700}
    .rk-dev-btn.danger{background:rgba(244,63,94,.2);border-color:#f43f5e;color:#fecdd3}
    .rk-fireworks{position:fixed;inset:0;pointer-events:none;display:flex;justify-content:space-around;align-items:flex-start;padding-top:12vh;font-size:34px;animation:rk-pop 1.2s ease-out infinite alternate}
    .rk-cel-card{width:min(380px,100%);padding:22px 18px;border-radius:22px;background:linear-gradient(180deg,#11263d,#091624);border:2px solid #fbbf24;text-align:center;color:#f8fafc;box-shadow:0 24px 64px rgba(0,0,0,.7);display:flex;flex-direction:column;gap:10px}
    .rk-cel-pill{align-self:center;padding:4px 12px;border-radius:999px;background:#fbbf24;color:#1c1002;font-size:11px;font-weight:900}
    .rk-cel-icon{font-size:52px;line-height:1.1}
    .rk-cel-card h3{margin:0;font-size:20px;font-weight:900}
    .rk-cel-sub{margin:0;font-size:12px;color:#cbd5e1}
    .rk-unlock-box{padding:10px;border-radius:12px;background:rgba(16,185,129,.16);border:1px solid rgba(52,211,153,.45);font-size:12px;color:#a7f3d0}
    .rk-unlock-box.rod{background:rgba(56,189,248,.16);border-color:rgba(56,189,248,.45);color:#bae6fd}
    @keyframes rk-pop{from{transform:translateY(0) scale(.92);opacity:.7}to{transform:translateY(-14px) scale(1.15);opacity:1}}
  `]
})
export class AnglerRankModalComponent {
  readonly rankSvc = inject(AnglerRankService);
  readonly fishing = inject(FishingService);
  readonly clock = inject(WorldClockService);

  readonly allRanks = ANGLER_RANKS;
  readonly devRankList: AnglerRank[] = [1, 2, 3, 4, 5, 6, 7, 8];
}
