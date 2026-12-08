import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { SpendingAnalysisComponent } from './spending-analysis.component';
import { FinancialHealthComponent } from './financial-health.component';

interface IntelligenceOverview {
  dataPeriod: string;
  actualIncome: number;
  actualExpense: number;
  actualNet: number;
  previousMonthExpense: number;
  topCategoryName: string;
  topCategoryAmount: number;
  fastestGrowingCategory: string;
  fastestGrowingDelta: number;
  upcomingRecurringCount: number;
  upcomingRecurringTotal: number;
  upcomingSubscriptionsCount: number;
  upcomingSubscriptionsTotal: number;
  estimatedMonthEndExpense: number;
  estimatedMonthEndRemaining: number;
  assumptionNote: string;
}

interface ForecastResponse {
  horizonDays: number;
  actualBalance: number;
  projectedEndBalance: number;
  dailyVariableEstimate: number;
  expectedIncome: number;
  expectedRecurringExpense: number;
  expectedSubscriptionExpense: number;
  expectedBillsAndScenario: number;
  confidenceLevel: string;
  assumptions: string;
  dailySeries: Array<{ date: string; projectedBalance: number; dayIncome: number; dayExpense: number }>;
}

@Component({
  selector: 'app-intelligence-center',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, SpendingAnalysisComponent, FinancialHealthComponent],
  template: `
    <div class="ic-shell">
      <!-- Sub-mode Tabs -->
      <div class="ic-tabs">
        <button type="button" [class.active]="subView() === 'overview'" (click)="subView.set('overview')">ภาพรวม AI</button>
        <button type="button" [class.active]="subView() === 'forecast'" (click)="subView.set('forecast')">พยากรณ์เงินสด</button>
        <button type="button" [class.active]="subView() === 'analysis'" (click)="subView.set('analysis')">วิเคราะห์จ่าย</button>
        <button type="button" [class.active]="subView() === 'health'" (click)="subView.set('health')">สุขภาพเงิน</button>
      </div>

      @if (subView() === 'overview') {
        <!-- Natural Language Q&A -->
        <div class="ic-card">
          <div class="ic-title">
            <lucide-icon name="sparkles" [size]="16" [strokeWidth]="2.2" />
            <span>ถามผู้ช่วยการเงิน Spendly AI</span>
          </div>
          <div class="ic-chips">
            @for (q of quickQuestions; track q) {
              <button type="button" class="ic-chip" (click)="askQuestion(q)">{{ q }}</button>
            }
          </div>
          <div class="ic-ask-row">
            <input type="text" [(ngModel)]="questionInput" placeholder="พิมพ์คำถามเกี่ยวกับการเงินของคุณ..." (keyup.enter)="askQuestion(questionInput)" />
            <button type="button" class="ic-btn" [disabled]="isAsking()" (click)="askQuestion(questionInput)">
              {{ isAsking() ? 'กำลังคิด...' : 'ถาม AI' }}
            </button>
          </div>
          @if (aiAnswer(); as ans) {
            <div class="ic-answer">
              <div class="ic-ans-meta">แหล่งข้อมูล: {{ ans.source }} • ช่วงข้อมูล {{ ans.dataPeriod }}</div>
              <div>{{ ans.answer }}</div>
            </div>
          }
        </div>

        @if (overview(); as ov) {
          <div class="ic-kpi-grid">
            <div class="ic-card ic-kpi">
              <span>รายรับจริง (เดือนนี้)</span>
              <strong class="inc">+฿{{ ov.actualIncome | number:'1.0-0' }}</strong>
            </div>
            <div class="ic-card ic-kpi">
              <span>รายจ่ายจริง (เดือนนี้)</span>
              <strong class="exp">-฿{{ ov.actualExpense | number:'1.0-0' }}</strong>
            </div>
            <div class="ic-card ic-kpi">
              <span>คาดการณ์คงเหลือสิ้นเดือน (ประมาณ)</span>
              <strong [class.inc]="ov.estimatedMonthEndRemaining >= 0" [class.exp]="ov.estimatedMonthEndRemaining < 0">
                ฿{{ ov.estimatedMonthEndRemaining | number:'1.0-0' }}
              </strong>
            </div>
            <div class="ic-card ic-kpi">
              <span>หมวดที่โตเร็วสุด</span>
              <strong>{{ ov.fastestGrowingCategory }}</strong>
              <small>{{ ov.fastestGrowingDelta >= 0 ? '+' : '' }}฿{{ ov.fastestGrowingDelta | number:'1.0-0' }}</small>
            </div>
          </div>

          <div class="ic-note">{{ ov.assumptionNote }}</div>
        }
      }

      @if (subView() === 'forecast') {
        <div class="ic-card">
          <div class="ic-title">พยากรณ์กระแสเงินสด (Cash Flow Forecast)</div>
          <div class="ic-horizon-row">
            <button type="button" [class.active]="horizonDays === 7" (click)="setHorizon(7)">7 วัน</button>
            <button type="button" [class.active]="horizonDays === 30" (click)="setHorizon(30)">30 วัน</button>
            <button type="button" [class.active]="horizonDays === 60" (click)="setHorizon(60)">60 วัน</button>
          </div>

          <!-- Scenario Simulation Controls -->
          <div class="ic-sim-grid">
            <label><span>รายจ่ายวางแผนเพิ่ม (฿)</span><input type="number" [(ngModel)]="simPlannedExpense" /></label>
            <label><span>รายรับพิเศษเพิ่ม (฿)</span><input type="number" [(ngModel)]="simExtraIncome" /></label>
            <label><span>ออมเพิ่ม (฿)</span><input type="number" [(ngModel)]="simSavingsDelta" /></label>
            <label><span>ปรับรายการประจำ (฿)</span><input type="number" [(ngModel)]="simRecurringDelta" /></label>
          </div>
          <button type="button" class="ic-btn" (click)="loadForecast()">จำลองสถานการณ์</button>
        </div>

        @if (forecast(); as fc) {
          <div class="ic-kpi-grid">
            <div class="ic-card ic-kpi">
              <span>ยอดเงินจริงปัจจุบัน (Actual)</span>
              <strong>฿{{ fc.actualBalance | number:'1.0-0' }}</strong>
            </div>
            <div class="ic-card ic-kpi">
              <span>ยอดคาดการณ์อีก {{ fc.horizonDays }} วัน (Estimate)</span>
              <strong [class.inc]="fc.projectedEndBalance >= 0" [class.exp]="fc.projectedEndBalance < 0">
                ฿{{ fc.projectedEndBalance | number:'1.0-0' }}
              </strong>
              <small>ความมั่นใจ: {{ fc.confidenceLevel }}</small>
            </div>
          </div>
          <div class="ic-note">{{ fc.assumptions }}</div>

          <!-- Compact projection milestones -->
          <div class="ic-card">
            <div class="ic-title">แนวโน้มยอดคงเหลือตามช่วงเวลา</div>
            <div class="ic-proj-list">
              @for (p of sampledSeries(fc.dailySeries); track p.date) {
                <div class="ic-proj-row">
                  <span>{{ p.date }}</span>
                  <strong>฿{{ p.projectedBalance | number:'1.0-0' }}</strong>
                </div>
              }
            </div>
          </div>
        }
      }

      @if (subView() === 'analysis') {
        <app-spending-analysis [categories]="categories" />
      }

      @if (subView() === 'health') {
        <app-financial-health />
      }
    </div>
  `,
  styles: [`
    .ic-shell { display: flex; flex-direction: column; gap: 12px; }
    .ic-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .ic-tabs button { border: 1px solid rgba(148,163,184,0.28); background: rgba(148,163,184,0.1); color: #475569; padding: 8px 4px; border-radius: 10px; font-size: 11px; font-weight: 700; cursor: pointer; white-space: nowrap; }
    :host-context(html.dark-theme) .ic-tabs button { background: rgba(30,41,59,0.75); color: #94A3B8; }
    .ic-tabs button.active { background: linear-gradient(135deg, #10B981, #059669); border-color: #34D399; color: #FFFFFF; }
    .ic-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 9px; }
    :host-context(html.dark-theme) .ic-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .ic-title { display: flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 800; }
    .ic-chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .ic-chip { border: 1px solid rgba(16,185,129,0.35); background: rgba(16,185,129,0.1); color: #059669; border-radius: 999px; padding: 4px 10px; font-size: 11px; cursor: pointer; }
    :host-context(html.dark-theme) .ic-chip { color: #34D399; }
    .ic-ask-row { display: flex; gap: 8px; }
    .ic-ask-row input, .ic-sim-grid input { flex: 1; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12.5px; width: 100%; box-sizing: border-box; }
    :host-context(html.dark-theme) .ic-ask-row input, :host-context(html.dark-theme) .ic-sim-grid input { background: #1E293B; color: #F8FAFC; }
    .ic-btn { padding: 8px 14px; border-radius: 10px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
    .ic-answer { padding: 10px 12px; border-radius: 12px; background: rgba(16,185,129,0.1); border: 1px solid rgba(16,185,129,0.28); font-size: 12.5px; line-height: 1.5; }
    .ic-ans-meta { font-size: 10.5px; color: #059669; font-weight: 700; margin-bottom: 4px; }
    :host-context(html.dark-theme) .ic-ans-meta { color: #34D399; }
    .ic-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .ic-kpi span { font-size: 11px; color: #64748B; }
    :host-context(html.dark-theme) .ic-kpi span { color: #94A3B8; }
    .ic-kpi strong { font-size: 15px; font-weight: 800; }
    .ic-kpi small { font-size: 10.5px; color: #64748B; }
    .inc { color: #10B981; }
    .exp { color: #E11D48; }
    .ic-note { font-size: 11px; color: #64748B; padding: 8px 10px; border-radius: 10px; background: rgba(148,163,184,0.1); line-height: 1.4; }
    :host-context(html.dark-theme) .ic-note { color: #94A3B8; }
    .ic-horizon-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .ic-horizon-row button { padding: 7px; border-radius: 9px; border: 1px solid rgba(148,163,184,0.25); background: transparent; color: inherit; font-size: 12px; font-weight: 700; cursor: pointer; }
    .ic-horizon-row button.active { background: #10B981; color: #fff; border-color: #10B981; }
    .ic-sim-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 11px; }
    .ic-sim-grid label { display: flex; flex-direction: column; gap: 3px; }
    .ic-proj-list { display: flex; flex-direction: column; gap: 6px; }
    .ic-proj-row { display: flex; justify-content: space-between; font-size: 12.5px; padding-bottom: 5px; border-bottom: 1px solid rgba(148,163,184,0.14); }
  `]
})
export class IntelligenceCenterComponent implements OnInit {
  private http = inject(HttpClient);
  @Input() categories: Category[] = [];

  subView = signal<'overview' | 'forecast' | 'analysis' | 'health'>('overview');
  overview = signal<IntelligenceOverview | null>(null);
  forecast = signal<ForecastResponse | null>(null);
  aiAnswer = signal<{ answer: string; source: string; dataPeriod: string } | null>(null);
  isAsking = signal<boolean>(false);

  questionInput = '';
  quickQuestions = [
    'เดือนนี้ใช้จ่ายไปเท่าไหร่?',
    'หมวดไหนเพิ่มขึ้นมากที่สุด?',
    'บิลที่กำลังจะถึงกำหนดมีอะไรบ้าง?',
    'สิ้นเดือนน่าจะเหลือเงินเท่าไหร่?',
    'เป้าหมายออมตอนนี้เป็นอย่างไร?'
  ];

  horizonDays = 30;
  simPlannedExpense = 0;
  simExtraIncome = 0;
  simSavingsDelta = 0;
  simRecurringDelta = 0;

  ngOnInit(): void {
    this.http.get<IntelligenceOverview>(`${environment.apiUrl}/intelligence/overview`).subscribe({
      next: (res) => this.overview.set(res),
      error: () => {}
    });
    this.loadForecast();
  }

  askQuestion(q: string): void {
    const text = (q || '').trim();
    if (!text) return;
    this.questionInput = text;
    this.isAsking.set(true);
    this.http.post<{ answer: string; source: string; dataPeriod: string }>(`${environment.apiUrl}/intelligence/ask`, { question: text }).subscribe({
      next: (res) => { this.aiAnswer.set(res); this.isAsking.set(false); },
      error: () => this.isAsking.set(false)
    });
  }

  setHorizon(days: number): void {
    this.horizonDays = days;
    this.loadForecast();
  }

  loadForecast(): void {
    const url = `${environment.apiUrl}/forecast?horizonDays=${this.horizonDays}&plannedExpense=${this.simPlannedExpense || 0}&savingsDelta=${this.simSavingsDelta || 0}&extraIncome=${this.simExtraIncome || 0}&recurringDelta=${this.simRecurringDelta || 0}`;
    this.http.get<ForecastResponse>(url).subscribe({
      next: (res) => this.forecast.set(res),
      error: () => {}
    });
  }

  sampledSeries(list: ForecastResponse['dailySeries']) {
    if (!list || list.length <= 7) return list || [];
    const step = Math.max(1, Math.floor(list.length / 6));
    return list.filter((_, idx) => idx === 0 || idx === list.length - 1 || idx % step === 0);
  }
}
