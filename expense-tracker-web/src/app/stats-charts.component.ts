import {
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Output,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { ToastService } from './toast.service';
import { WealthSimulatorComponent } from './wealth-simulator.component';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip
} from 'chart.js';
import { Category, Transaction, WeeklyDigest, SpendingRoast, SpendingCoachResponse } from './transaction.model';
import { TransactionService } from './transaction.service';
import { StoryCardData, StoryCardModalComponent } from './story-card-modal.component';
import { SpendingCalendarComponent } from './spending-calendar.component';
import { MonthlyReportComponent } from './monthly-report.component';
import { IntelligenceCenterComponent } from './intelligence-center.component';

Chart.register(
  DoughnutController,
  ArcElement,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  Filler,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

const CHART_PALETTE = [
  '#2563EB',
  '#F59E0B',
  '#10B981',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#F97316'
];

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

@Component({
  selector: 'app-stats-charts',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, StoryCardModalComponent, WealthSimulatorComponent, SpendingCalendarComponent, MonthlyReportComponent, IntelligenceCenterComponent],
  template: `
    <div class="charts-stack">
      <!-- Modern Emerald Stats Header & 3-Mode Selector -->
      <section class="emerald-card" style="padding: 14px 16px;">
        <div class="emerald-card-header" style="margin-bottom: 10px;">
          <h2 class="emerald-card-title" style="font-size: 18px; margin: 0;">สถิติ</h2>
          <div class="month-picker-bar compact">
            <button type="button" (click)="shiftMonth(-1)" class="month-nav-btn" aria-label="เดือนก่อนหน้า">
              <lucide-icon name="chevron-left" [size]="15" [strokeWidth]="2" />
            </button>
            <input
              type="month"
              [ngModel]="selectedMonth()"
              (ngModelChange)="onMonthChange($event)"
              class="month-input"
              aria-label="เลือกเดือน"
            />
            <button type="button" (click)="shiftMonth(1)" class="month-nav-btn" aria-label="เดือนถัดไป">
              <lucide-icon name="chevron-right" [size]="15" [strokeWidth]="2" />
            </button>
          </div>
        </div>

        <div class="notif-filter-row" style="margin-bottom: 0;" role="tablist" aria-label="โหมดสถิติ">
          <button
            type="button"
            (click)="statsMode.set('overview')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'overview'">
            ภาพรวม
          </button>
          <button
            type="button"
            (click)="statsMode.set('ai')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'ai'">
            วิเคราะห์ AI
          </button>
          <button
            type="button"
            (click)="statsMode.set('trends')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'trends'">
            แนวโน้ม
          </button>
          <button
            type="button"
            (click)="statsMode.set('calendar')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'calendar'">
            ปฏิทิน
          </button>
          <button
            type="button"
            (click)="statsMode.set('report')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'report'">
            รายงานเดือน
          </button>
          <button
            type="button"
            (click)="statsMode.set('intelligence')"
            class="notif-filter-pill"
            [class.active]="statsMode() === 'intelligence'">
            ศูนย์ AI
          </button>
        </div>
      </section>

      @if (statsMode() === 'overview') {
        <!-- 0. กราฟเส้นเปรียบเทียบ รายรับ vs รายจ่าย ตลอด 30 วัน -->
        <section class="chart-card">
          <div class="chart-card-header">
            <div>
              <h3 class="chart-title inline-icon-row">
                <lucide-icon name="trending-up" [size]="17" [strokeWidth]="2" />
                <span>รายรับ vs รายจ่าย (รายวัน)</span>
              </h3>
              <div class="chart-subtitle">{{ selectedMonthLabel() }}</div>
            </div>
          </div>
          <div class="bar-wrap" style="height: 205px;">
            <canvas #dailyLineCanvas></canvas>
          </div>
        </section>

        <!-- AI Insight Quick Card -->
        <section class="emerald-card" style="background: linear-gradient(135deg, rgba(16,185,129,0.1), rgba(6,40,37,0.06)); border-color: rgba(16,185,129,0.25);">
          <div style="display:flex;align-items:flex-start;gap:12px;">
            <div class="notif-icon-circle green" style="background: #10B981; color: #fff;">
              <lucide-icon name="sparkles" [size]="18" [strokeWidth]="2.2" />
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:13.5px;font-weight:700;margin-bottom:3px;">AI Insight</div>
              <p style="margin:0;font-size:12.5px;color:#475569;line-height:1.45;">
                @if (monthlyExpenseBreakdown().items.length > 0) {
                  คุณใช้จ่ายด้าน <strong>{{ monthlyExpenseBreakdown().items[0].categoryName }}</strong> มากที่สุด ({{ monthlyExpenseBreakdown().items[0].percentage }}%) แนะนำให้ลดลง 15% ในเดือนหน้า
                } @else {
                  บันทึกรายการในเดือนนี้เพื่อให้ AI วิเคราะห์จุดประหยัดให้อัตโนมัติ
                }
              </p>
              <button type="button" (click)="statsMode.set('ai'); toggleAiTool('coach')" class="emerald-see-all-btn" style="padding:6px 0 0;">
                <span>ดูคำแนะนำเพิ่มเติม</span>
                <lucide-icon name="chevron-right" [size]="14" [strokeWidth]="2.2" />
              </button>
            </div>
          </div>
        </section>
      }

      @if (statsMode() === 'ai') {
      <!-- แถบปุ่มลัดเครื่องมือ AI -->
      <div class="ai-tools-toggle-bar">
        <button
          type="button"
          (click)="toggleAiTool('coach')"
          class="ai-tool-toggle-btn"
          [class.active]="activeAiTool() === 'coach'">
          <lucide-icon name="trending-up" [size]="14" [strokeWidth]="2.2" />
          <span>พยากรณ์สิ้นเดือน</span>
        </button>
        <button
          type="button"
          (click)="toggleAiTool('health')"
          class="ai-tool-toggle-btn"
          [class.active]="activeAiTool() === 'health'">
          <lucide-icon name="sparkles" [size]="14" [strokeWidth]="2.2" />
          <span>วิเคราะห์การเงิน</span>
        </button>
        <button
          type="button"
          (click)="toggleAiTool('roast')"
          class="ai-tool-toggle-btn"
          [class.active]="activeAiTool() === 'roast'">
          <lucide-icon name="flame" [size]="14" [strokeWidth]="2.2" />
          <span>เช็กสภาพกระเป๋า</span>
        </button>
      </div>

      <!-- -1. AI Spending Coach & พยากรณ์เงินเหลือสิ้นเดือน -->
      @if (activeAiTool() === 'coach') {
      <section class="chart-card coach-card ai-tool-expand" [class.ai-thinking]="isLoadingCoach()">
        <div class="coach-header">
          <div>
            <h3 class="chart-title inline-icon-row">
              <lucide-icon name="trending-up" [size]="17" [strokeWidth]="2" />
              <span>AI Spending Coach • พยากรณ์สิ้นเดือน</span>
            </h3>
            <div class="chart-subtitle">{{ selectedMonthLabel() }} (วันที่ {{ coachForecast().elapsedDays }}/{{ coachForecast().daysInMonth }})</div>
          </div>
          <div class="ai-card-top-actions">
            <button
              type="button"
              (click)="askSpendingCoach()"
              [disabled]="isLoadingCoach()"
              class="btn-coach-ai inline-icon-row">
              <lucide-icon [name]="isLoadingCoach() ? 'refresh-cw' : 'sparkles'" [size]="14" [strokeWidth]="2" [class.spinning]="isLoadingCoach()" />
              <span>{{ isLoadingCoach() ? 'กำลังวิเคราะห์...' : 'ให้ Gemini AI วิเคราะห์จุดประหยัด' }}</span>
            </button>
            <button type="button" (click)="activeAiTool.set(null)" class="ai-collapse-btn inline-icon-row">
              <lucide-icon name="x" [size]="12" [strokeWidth]="2.4" />
              <span>ปิด</span>
            </button>
          </div>
        </div>

        <div class="coach-metrics-grid">
          <div class="coach-metric-box">
            <span class="coach-metric-label">ใช้เฉลี่ยต่อวัน</span>
            <strong class="coach-metric-val">{{ coachForecast().dailyAvg | number:'1.0-0' }} ฿/วัน</strong>
          </div>
          <div class="coach-metric-box">
            <span class="coach-metric-label">คาดการณ์รายจ่ายสิ้นเดือน</span>
            <strong class="coach-metric-val">{{ coachForecast().projectedExpense | number:'1.0-0' }} ฿</strong>
          </div>
          <div class="coach-metric-box wide">
            <span class="coach-metric-label">คาดการณ์เงินเหลือเก็บสิ้นเดือน</span>
            <strong
              class="coach-projected-balance"
              [class.positive]="coachForecast().projectedBalance >= 0"
              [class.negative]="coachForecast().projectedBalance < 0">
              ~{{ coachForecast().projectedBalance >= 0 ? '+' : '' }}{{ coachForecast().projectedBalance | number:'1.0-0' }} ฿
            </strong>
          </div>
        </div>

        @if (coachForecast().topSpike; as spike) {
          <div class="coach-spike-banner inline-icon-row">
            <lucide-icon name="alert-triangle" [size]="14" [strokeWidth]="2" class="shrink-0" />
            <span>
              หมวดที่พุ่งสูงสุดเทียบเดือนก่อน: <strong>{{ spike.categoryName }}</strong>
              (+{{ spike.pct | number:'1.0-0' }}% • {{ spike.currentAmount | number:'1.0-0' }} ฿)
            </span>
          </div>
        }

        @if (coachError()) {
          <div class="slip-status error inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
            <lucide-icon name="alert-triangle" [size]="15" [strokeWidth]="2" class="shrink-0" />
            <span>{{ coachError() }}</span>
          </div>
        }

        @if (coachResult(); as coach) {
          <div class="coach-ai-box">
            <div class="coach-ai-summary">{{ coach.summary }}</div>
            <div class="coach-daily-limit">
              แนะนำคุมรายจ่าย: <strong>ไม่เกิน {{ coach.recommendedDailyLimit | number:'1.0-0' }} ฿/วัน</strong>
            </div>
            <div class="coach-insights-list">
              @for (tip of coach.insights; track $index) {
                <div class="coach-insight-card">
                  <span class="coach-insight-num">{{ $index + 1 }}</span>
                  <span>{{ tip }}</span>
                </div>
              }
            </div>
          </div>
        }
      </section>
      }

      <!-- 0. AI วิเคราะห์สุขภาพการเงินประจำเดือน -->
      @if (activeAiTool() === 'health') {
      <section class="ai-insights-card ai-tool-expand">
        <div class="ai-insights-header">
          <div class="ai-card-head-row">
            <div>
              <h3 class="chart-title inline-icon-row">
                <lucide-icon name="sparkles" [size]="17" [strokeWidth]="2" />
                <span>AI วิเคราะห์สุขภาพการเงิน</span>
              </h3>
              <div class="chart-subtitle">สรุปภาพรวมและคำแนะนำสำหรับ {{ selectedMonthLabel() }}</div>
            </div>
            <button type="button" (click)="activeAiTool.set(null)" class="ai-collapse-btn inline-icon-row">
              <lucide-icon name="x" [size]="12" [strokeWidth]="2.4" />
              <span>ปิด</span>
            </button>
          </div>

          <div class="stats-action-row">
            <button
              type="button"
              (click)="openWeeklyDigestModal()"
              class="btn-weekly-digest inline-icon-row">
              <lucide-icon name="calendar" [size]="15" [strokeWidth]="2" />
              <span>ดูสรุปรอบ 7 วันล่าสุด</span>
            </button>

            <button
              type="button"
              (click)="showStoryModal.set(true)"
              class="btn-story-share inline-icon-row">
              <lucide-icon name="share-2" [size]="15" [strokeWidth]="2" />
              <span>สร้างการ์ดแชร์ IG Story</span>
            </button>

            <button
              type="button"
              (click)="requestAiInsights()"
              [disabled]="isLoadingInsights()"
              class="ai-insights-btn inline-icon-row">
              <lucide-icon [name]="isLoadingInsights() ? 'refresh-cw' : 'sparkles'" [size]="15" [strokeWidth]="2" [class.spinning]="isLoadingInsights()" />
              <span>{{ isLoadingInsights() ? 'กำลังวิเคราะห์...' : 'ให้ AI วิเคราะห์การเงินเดือนนี้' }}</span>
            </button>
          </div>
        </div>

        @if (aiInsights()) {
          <div class="ai-insights-body">{{ aiInsights() }}</div>
        }

        @if (aiError()) {
          <div class="slip-status error inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
            <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>{{ aiError() }}</span>
          </div>
        }
      </section>
      }

      <!-- AI เช็กสภาพกระเป๋าตังค์ (7 วันล่าสุด) -->
      @if (activeAiTool() === 'roast') {
      <section class="chart-card roast-card ai-tool-expand">
        <div class="chart-card-header">
          <div>
            <h3 class="chart-title inline-icon-row">
              <lucide-icon name="flame" [size]="17" [strokeWidth]="2" [class.roast-wiggle]="isLoadingRoast() || isTypingRoast()" />
              <span>AI เช็กสภาพกระเป๋าตังค์ (7 วันล่าสุด)</span>
            </h3>
            <div class="chart-subtitle">เลือกคาแรกเตอร์แล้วให้ AI วิเคราะห์พฤติกรรมการใช้เงิน</div>
          </div>
          <button type="button" (click)="activeAiTool.set(null)" class="ai-collapse-btn inline-icon-row">
            <lucide-icon name="x" [size]="12" [strokeWidth]="2.4" />
            <span>ปิด</span>
          </button>
        </div>

        <div class="roast-persona-row">
          <button
            type="button"
            (click)="roastPersona.set('bestie')"
            class="roast-chip"
            [class.active]="roastPersona() === 'bestie'">
            เพื่อนสนิทเตือนสติ
          </button>
          <button
            type="button"
            (click)="roastPersona.set('savage')"
            class="roast-chip"
            [class.active]="roastPersona() === 'savage'">
            สายโหดจิกกัด
          </button>
          <button
            type="button"
            (click)="roastPersona.set('mom')"
            class="roast-chip"
            [class.active]="roastPersona() === 'mom'">
            ฟีลแม่บ่น
          </button>
        </div>

        <button
          type="button"
          (click)="requestSpendingRoast()"
          [disabled]="isLoadingRoast()"
          class="ai-insights-btn inline-icon-row"
          style="margin-top: 10px;">
          <lucide-icon [name]="isLoadingRoast() ? 'refresh-cw' : 'sparkles'" [size]="15" [strokeWidth]="2" [class.spinning]="isLoadingRoast()" />
          <span>{{ isLoadingRoast() ? 'กำลังวิเคราะห์...' : 'ให้ AI วิเคราะห์เลย' }}</span>
        </button>

        @if (roastError()) {
          <div class="slip-status error inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
            <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>{{ roastError() }}</span>
          </div>
        }

        @if (roastResult()) {
          <div class="roast-result-box">
            <div class="roast-headline">{{ roastResult()!.headline }}</div>
            <p class="roast-body">
              {{ displayedRoastText() }}@if (isTypingRoast()) {<span class="roast-cursor">|</span>}
            </p>
            @if (isTypingRoast()) {
              <button type="button" (click)="skipRoastTypewriter()" class="roast-skip-btn">
                ข้าม (แสดงข้อความเต็ม)
              </button>
            }

            <div class="roast-meta-grid">
              <div class="roast-meta-item leak">
                <span>จุดเงินรั่วไหลหลัก</span>
                <strong>{{ roastResult()!.leakSpot }}</strong>
              </div>
              <div class="roast-meta-item tip">
                <span>คำแนะนำที่ทำได้จริง</span>
                <strong>{{ roastResult()!.savingTip }}</strong>
              </div>
            </div>

            <button
              type="button"
              (click)="copyRoastText()"
              class="btn-export-csv inline-icon-row"
              style="width: 100%; margin-top: 10px;">
              <lucide-icon [name]="copiedRoast() ? 'check' : 'copy'" [size]="14" [strokeWidth]="2" />
              <span>{{ copiedRoast() ? 'คัดลอกข้อความแล้ว' : 'คัดลอกข้อความไปอวดแฟน' }}</span>
            </button>
          </div>
        }
      </section>
      }
      }

      @if (statsMode() === 'overview') {
      <!-- 1. กราฟโดนัท: สัดส่วนรายจ่ายตามหมวดหมู่ -->
      <section class="chart-card">
        <div class="chart-card-header">
          <div>
            <h3 class="chart-title inline-icon-row">
              <lucide-icon name="chart-pie" [size]="17" [strokeWidth]="2" />
              <span>สัดส่วนรายจ่ายตามหมวดหมู่</span>
            </h3>
            <div class="chart-subtitle">{{ selectedMonthLabel() }}</div>
          </div>

          <div class="month-picker-bar">
            <button type="button" (click)="shiftMonth(-1)" class="month-nav-btn" aria-label="เดือนก่อนหน้า">
              <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2" />
            </button>
            <input
              type="month"
              [ngModel]="selectedMonth()"
              (ngModelChange)="onMonthChange($event)"
              class="month-input"
              aria-label="เลือกเดือน"
            />
            <button type="button" (click)="shiftMonth(1)" class="month-nav-btn" aria-label="เดือนถัดไป">
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
          </div>
        </div>

        @if (monthlyExpenseBreakdown().items.length > 0) {
          <div class="doughnut-wrap">
            <canvas #doughnutCanvas></canvas>
            <div class="doughnut-center">
              <span class="doughnut-center-label">รายจ่ายรวม</span>
              <span class="doughnut-center-value">
                {{ monthlyExpenseBreakdown().total | number:'1.0-0' }} ฿
              </span>
            </div>
          </div>

          <div class="chart-legend-list">
            @for (item of monthlyExpenseBreakdown().items; track item.categoryName) {
              <div class="chart-legend-row">
                <div class="chart-legend-left">
                  <span class="chart-legend-dot" [style.background]="item.color"></span>
                  <span class="chart-legend-name">{{ item.categoryName }}</span>
                </div>
                <div class="chart-legend-right">
                  <span class="chart-legend-amount">{{ item.amount | number:'1.2-2' }} ฿</span>
                  <span class="chart-legend-pct">{{ item.percentage }}%</span>
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="chart-empty">
            <div class="chart-empty-icon">
              <lucide-icon name="inbox" [size]="28" [strokeWidth]="1.8" />
            </div>
            <div>ยังไม่มีข้อมูลรายจ่ายในเดือน {{ selectedMonthLabel() }}</div>
          </div>
        }
      </section>
      }

      @if (statsMode() === 'trends') {
      <!-- 2. กราฟแท่งเปรียบเทียบ: รายรับ vs รายจ่าย ย้อนหลัง 6 เดือน -->
      <section class="chart-card">
        <div class="chart-card-header">
          <div>
            <h3 class="chart-title inline-icon-row">
              <lucide-icon name="chart-column" [size]="17" [strokeWidth]="2" />
              <span>รายรับ vs รายจ่าย (ย้อนหลัง 6 เดือน)</span>
            </h3>
            <div class="chart-subtitle">แนวโน้มการเงินถึง {{ selectedMonthLabel() }}</div>
          </div>
        </div>

        @if (sixMonthTrend().hasAnyData) {
          <div class="bar-wrap">
            <canvas #barCanvas></canvas>
          </div>
        } @else {
          <div class="chart-empty">
            <div class="chart-empty-icon">
              <lucide-icon name="chart-column" [size]="28" [strokeWidth]="1.8" />
            </div>
            <div>ยังไม่มีข้อมูลรายรับ-รายจ่ายในช่วง 6 เดือนนี้</div>
          </div>
        }
      </section>
      }

      <!-- 3. ไทม์แมชชีนจำลองเงินเก็บ -->
      @if (statsMode() === 'calendar') {
        @defer (when statsMode() === 'calendar') {
          <app-spending-calendar
            [selectedMonthYm]="selectedMonth()"
            (requestAddForDate)="requestAddForDate.emit($event)"
            (requestEditTx)="requestEditTx.emit($event)"
            (requestDeleteTx)="requestDeleteTx.emit($event)" />
        }
      }

      @if (statsMode() === 'report') {
        @defer (when statsMode() === 'report') {
          <app-monthly-report [selectedMonthYm]="selectedMonth()" />
        }
      }

      @if (statsMode() === 'intelligence') {
        @defer (when statsMode() === 'intelligence') {
          <app-intelligence-center [categories]="categories()" />
        }
      }

      @if (statsMode() === 'ai' || statsMode() === 'trends') {
        <app-wealth-simulator />
      }
    </div>

    @if (showStoryModal()) {
      <app-story-card-modal
        [data]="storyCardData()"
        (close)="showStoryModal.set(false)" />
    }

    @if (showWeeklyDigestModal()) {
      <div class="sheet-backdrop" (click)="showWeeklyDigestModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="calendar" [size]="18" [strokeWidth]="2" />
              <span>สรุปรอบ 7 วันล่าสุด</span>
            </h3>
            <button type="button" (click)="showWeeklyDigestModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          @if (isLoadingDigest()) {
            <div class="budget-empty">กำลังสรุปข้อมูลรอบสัปดาห์...</div>
          } @else if (digestError()) {
            <div class="slip-status error inline-icon-row">
              <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ digestError() }}</span>
            </div>
          } @else if (weeklyDigest()) {
            <div class="weekly-digest-period">{{ weeklyDigest()!.periodText }}</div>

            <div class="weekly-digest-grid">
              <div class="weekly-digest-stat">
                <span>รายรับรวม</span>
                <strong class="fs-income">+{{ weeklyDigest()!.totalIncome | number:'1.2-2' }} ฿</strong>
              </div>
              <div class="weekly-digest-stat">
                <span>รายจ่ายรวม</span>
                <strong class="fs-expense">-{{ weeklyDigest()!.totalExpense | number:'1.2-2' }} ฿</strong>
              </div>
              <div class="weekly-digest-stat">
                <span>หมวดใช้เยอะสุด</span>
                <strong>{{ weeklyDigest()!.topCategory }}</strong>
              </div>
              <div class="weekly-digest-stat">
                <span>Streak ต่อเนื่อง</span>
                <strong>{{ weeklyDigest()!.streakDays }} วัน</strong>
              </div>
            </div>

            <pre class="weekly-digest-preview">{{ weeklyDigest()!.summaryText }}</pre>

            <div class="sheet-actions" style="margin-top: 12px;">
              <button type="button" (click)="showWeeklyDigestModal.set(false)" class="btn btn-secondary">ปิด</button>
              <button type="button" (click)="copyWeeklyDigest()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon [name]="copiedDigest() ? 'check' : 'copy'" [size]="15" [strokeWidth]="2" />
                <span>{{ copiedDigest() ? 'คัดลอกแล้ว' : 'คัดลอกข้อความสรุป' }}</span>
              </button>
            </div>
          }
        </div>
      </div>
    }
  `
})
export class StatsChartsComponent {
  private destroyRef = inject(DestroyRef);
  private transactionService = inject(TransactionService);
  private toastService = inject(ToastService);

  transactions = input<Transaction[]>([]);
  streakCount = input<number>(0);
  selectedMonth = signal<string>(this.getCurrentYearMonth());

  showStoryModal = signal<boolean>(false);
  showWeeklyDigestModal = signal<boolean>(false);
  isLoadingDigest = signal<boolean>(false);
  digestError = signal<string | null>(null);
  weeklyDigest = signal<WeeklyDigest | null>(null);
  copiedDigest = signal<boolean>(false);
  roastPersona = signal<'bestie' | 'savage' | 'mom'>('bestie');
  isLoadingRoast = signal<boolean>(false);
  roastResult = signal<SpendingRoast | null>(null);
  displayedRoastText = signal<string>('');
  isTypingRoast = signal<boolean>(false);
  roastError = signal<string | null>(null);
  copiedRoast = signal<boolean>(false);
  private roastTypeTimer: ReturnType<typeof setInterval> | null = null;
  isLoadingInsights = signal<boolean>(false);
  aiInsights = signal<string | null>(null);
  aiError = signal<string | null>(null);
  isLoadingCoach = signal<boolean>(false);
  coachResult = signal<SpendingCoachResponse | null>(null);
  coachError = signal<string | null>(null);
  categories = input<Category[]>([]);

  @Output() requestAddForDate = new EventEmitter<string>();
  @Output() requestEditTx = new EventEmitter<Transaction>();
  @Output() requestDeleteTx = new EventEmitter<Transaction>();

  statsMode = signal<'overview' | 'ai' | 'trends' | 'calendar' | 'report' | 'intelligence'>('overview');
  activeAiTool = signal<'coach' | 'health' | 'roast' | null>('coach');

  toggleAiTool(key: 'coach' | 'health' | 'roast') {
    this.activeAiTool.set(this.activeAiTool() === key ? null : key);
  }

  private dailyLineCanvas = viewChild<ElementRef<HTMLCanvasElement>>('dailyLineCanvas');
  private doughnutCanvas = viewChild<ElementRef<HTMLCanvasElement>>('doughnutCanvas');
  private barCanvas = viewChild<ElementRef<HTMLCanvasElement>>('barCanvas');

  private dailyLineChart: Chart<'line'> | null = null;
  private doughnutChart: Chart<'doughnut'> | null = null;
  private barChart: Chart<'bar'> | null = null;

  selectedMonthLabel = computed(() => this.formatThaiMonth(this.selectedMonth()));

  storyCardData = computed<StoryCardData>(() => {
    const monthPrefix = this.selectedMonth();
    let totalIncome = 0;
    let totalExpense = 0;

    for (const t of this.transactions()) {
      if (!(t.transDate || '').startsWith(monthPrefix)) continue;
      if (t.transType === 'INCOME') {
        totalIncome += t.amount;
      } else {
        totalExpense += t.amount;
      }
    }

    const breakdown = this.monthlyExpenseBreakdown();
    const top = breakdown.items[0];

    return {
      monthLabel: this.selectedMonthLabel(),
      monthKey: monthPrefix,
      streakCount: this.streakCount(),
      totalIncome,
      totalExpense,
      topCategoryName: top?.categoryName ?? '',
      topCategoryAmount: top?.amount ?? 0,
      topCategoryPct: top ? Number(top.percentage) : 0
    };
  });

  monthlyExpenseBreakdown = computed(() => {
    const monthPrefix = this.selectedMonth();
    const expenses = this.transactions().filter(
      t => t.transType === 'EXPENSE' && (t.transDate || '').startsWith(monthPrefix)
    );
    const total = expenses.reduce((sum, t) => sum + t.amount, 0);

    if (total <= 0) {
      return { total: 0, items: [] as { categoryName: string; amount: number; percentage: string; color: string }[] };
    }

    const grouped = new Map<string, number>();
    for (const item of expenses) {
      grouped.set(item.categoryName, (grouped.get(item.categoryName) || 0) + item.amount);
    }

    const items = Array.from(grouped.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([categoryName, amount], index) => ({
        categoryName,
        amount,
        percentage: ((amount / total) * 100).toFixed(1),
        color: CHART_PALETTE[index % CHART_PALETTE.length]
      }));

    return { total, items };
  });

  coachForecast = computed(() => {
    const monthPrefix = this.selectedMonth();
    const [yrStr, moStr] = monthPrefix.split('-');
    const yr = Number(yrStr) || new Date().getFullYear();
    const mo = Number(moStr) || (new Date().getMonth() + 1);
    const daysInMonth = new Date(yr, mo, 0).getDate();

    const now = new Date();
    const curPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const elapsedDays = monthPrefix === curPrefix ? Math.max(1, now.getDate()) : daysInMonth;

    const prevDate = new Date(yr, mo - 2, 1);
    const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    let totalIncome = 0;
    let totalExpense = 0;
    const curCatMap = new Map<string, number>();
    const prevCatMap = new Map<string, number>();

    for (const t of this.transactions()) {
      const d = t.transDate || '';
      if (d.startsWith(monthPrefix)) {
        if (t.transType === 'INCOME') {
          totalIncome += t.amount;
        } else {
          totalExpense += t.amount;
          curCatMap.set(t.categoryName, (curCatMap.get(t.categoryName) || 0) + t.amount);
        }
      } else if (d.startsWith(prevPrefix) && t.transType === 'EXPENSE') {
        prevCatMap.set(t.categoryName, (prevCatMap.get(t.categoryName) || 0) + t.amount);
      }
    }

    const dailyAvg = totalExpense / elapsedDays;
    const projectedExpense = dailyAvg * daysInMonth;
    const projectedBalance = totalIncome - projectedExpense;

    const allCats = new Set([...curCatMap.keys(), ...prevCatMap.keys()]);
    const comparisons = Array.from(allCats).map(categoryName => ({
      categoryName,
      currentAmount: curCatMap.get(categoryName) || 0,
      previousAmount: prevCatMap.get(categoryName) || 0
    }));

    let topSpike: { categoryName: string; pct: number; currentAmount: number } | null = null;
    for (const c of comparisons) {
      if (c.currentAmount <= 0 || c.previousAmount <= 0) continue;
      const pct = ((c.currentAmount - c.previousAmount) / c.previousAmount) * 100;
      if (pct > 5 && (!topSpike || pct > topSpike.pct)) {
        topSpike = { categoryName: c.categoryName, pct, currentAmount: c.currentAmount };
      }
    }

    return {
      totalIncome,
      totalExpense,
      elapsedDays,
      daysInMonth,
      dailyAvg,
      projectedExpense,
      projectedBalance,
      comparisons,
      topSpike
    };
  });

  askSpendingCoach() {
    if (this.isLoadingCoach()) return;
    const fc = this.coachForecast();
    this.isLoadingCoach.set(true);
    this.coachError.set(null);

    this.transactionService.getSpendingCoach({
      totalIncome: fc.totalIncome,
      totalExpense: fc.totalExpense,
      dayOfMonth: fc.elapsedDays,
      daysInMonth: fc.daysInMonth,
      categories: fc.comparisons
    }).subscribe({
      next: (res) => {
        this.isLoadingCoach.set(false);
        this.coachResult.set(res);
      },
      error: (err) => {
        this.isLoadingCoach.set(false);
        this.coachError.set(err?.error?.message || err?.message || 'ไม่สามารถวิเคราะห์ข้อมูลได้ในขณะนี้');
      }
    });
  }

  sixMonthTrend = computed(() => {
    const months = this.getLastSixMonths(this.selectedMonth());
    const incomeMap = new Map<string, number>(months.map(m => [m.key, 0]));
    const expenseMap = new Map<string, number>(months.map(m => [m.key, 0]));

    for (const t of this.transactions()) {
      const monthKey = (t.transDate || '').slice(0, 7);
      if (!incomeMap.has(monthKey)) continue;
      if (t.transType === 'INCOME') {
        incomeMap.set(monthKey, (incomeMap.get(monthKey) || 0) + t.amount);
      } else {
        expenseMap.set(monthKey, (expenseMap.get(monthKey) || 0) + t.amount);
      }
    }

    const incomes = months.map(m => incomeMap.get(m.key) || 0);
    const expenses = months.map(m => expenseMap.get(m.key) || 0);
    const hasAnyData = incomes.some(v => v > 0) || expenses.some(v => v > 0);

    return {
      labels: months.map(m => m.label),
      incomes,
      expenses,
      hasAnyData
    };
  });

  constructor() {
    effect(() => {
      const canvasRef = this.doughnutCanvas();
      const data = this.monthlyExpenseBreakdown();

      if (this.doughnutChart) {
        this.doughnutChart.destroy();
        this.doughnutChart = null;
      }

      if (!canvasRef || data.items.length === 0) return;

      this.doughnutChart = new Chart(canvasRef.nativeElement, {
        type: 'doughnut',
        data: {
          labels: data.items.map(i => i.categoryName),
          datasets: [
            {
              data: data.items.map(i => i.amount),
              backgroundColor: data.items.map(i => i.color),
              borderColor: '#FFFFFF',
              borderWidth: 2,
              hoverOffset: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          animation: {
            animateRotate: true,
            animateScale: false,
            duration: 800,
            easing: 'easeOutCubic'
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const val = Number(ctx.raw || 0);
                  const pct = data.total > 0 ? ((val / data.total) * 100).toFixed(1) : '0.0';
                  return ` ${ctx.label}: ${val.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿ (${pct}%)`;
                }
              }
            }
          }
        }
      });
    });

    effect(() => {
      const canvasRef = this.barCanvas();
      const trend = this.sixMonthTrend();

      if (this.barChart) {
        this.barChart.destroy();
        this.barChart = null;
      }

      if (!canvasRef || !trend.hasAnyData) return;

      this.barChart = new Chart(canvasRef.nativeElement, {
        type: 'bar',
        data: {
          labels: trend.labels,
          datasets: [
            {
              label: 'รายรับ',
              data: trend.incomes,
              backgroundColor: '#10B981',
              borderRadius: 6,
              maxBarThickness: 22
            },
            {
              label: 'รายจ่าย',
              data: trend.expenses,
              backgroundColor: '#EF4444',
              borderRadius: 6,
              maxBarThickness: 22
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 650,
            easing: 'easeOutCubic',
            delay: (ctx) => (ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * 35 + ctx.datasetIndex * 18 : 0)
          },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              align: 'end',
              labels: {
                usePointStyle: true,
                boxWidth: 8,
                font: { size: 12 }
              }
            },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const val = Number(ctx.raw || 0);
                  return ` ${ctx.dataset.label}: ${val.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { size: 11 }, color: '#64748B' }
            },
            y: {
              beginAtZero: true,
              grid: { color: '#F1F5F9' },
              ticks: {
                font: { size: 11 },
                color: '#64748B',
                callback: (val) => {
                  const num = Number(val);
                  if (num >= 1000) return `${(num / 1000).toFixed(num % 1000 === 0 ? 0 : 1)}k`;
                  return `${num}`;
                }
              }
            }
          }
        }
      });
    });

    effect(() => {
      const canvasRef = this.dailyLineCanvas();
      const monthPrefix = this.selectedMonth();
      const txs = this.transactions();

      if (this.dailyLineChart) {
        this.dailyLineChart.destroy();
        this.dailyLineChart = null;
      }

      if (!canvasRef) return;

      const [yrStr, moStr] = monthPrefix.split('-');
      const yr = Number(yrStr) || new Date().getFullYear();
      const mo = Number(moStr) || (new Date().getMonth() + 1);
      const daysInMonth = new Date(yr, mo, 0).getDate();
      const labels = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));
      const incByDay = new Array<number>(daysInMonth).fill(0);
      const expByDay = new Array<number>(daysInMonth).fill(0);

      for (const t of txs) {
        if (!(t.transDate || '').startsWith(monthPrefix)) continue;
        const day = Number((t.transDate || '').slice(8, 10));
        if (day >= 1 && day <= daysInMonth) {
          if (t.transType === 'INCOME') incByDay[day - 1] += t.amount;
          else expByDay[day - 1] += t.amount;
        }
      }

      this.dailyLineChart = new Chart(canvasRef.nativeElement, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'รายรับ',
              data: incByDay,
              borderColor: '#10B981',
              backgroundColor: 'rgba(16, 185, 129, 0.14)',
              fill: true,
              tension: 0.38,
              pointRadius: 2,
              borderWidth: 2.5
            },
            {
              label: 'รายจ่าย',
              data: expByDay,
              borderColor: '#EF4444',
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              fill: true,
              tension: 0.38,
              pointRadius: 2,
              borderWidth: 2.5
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              position: 'top',
              align: 'end',
              labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { maxTicksLimit: 10, font: { size: 10 }, color: '#64748B' } },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(148, 163, 184, 0.15)' },
              ticks: {
                font: { size: 10 },
                color: '#64748B',
                callback: (val) => {
                  const n = Number(val);
                  return n >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `${n}`;
                }
              }
            }
          }
        }
      });
    });

    this.destroyRef.onDestroy(() => {
      this.dailyLineChart?.destroy();
      this.doughnutChart?.destroy();
      this.barChart?.destroy();
    });
  }

  requestAiInsights() {
    if (this.isLoadingInsights()) return;

    const [yearStr, monthStr] = this.selectedMonth().split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);

    this.isLoadingInsights.set(true);
    this.aiError.set(null);

    this.transactionService.getAiInsights(month, year).subscribe({
      next: (res) => {
        this.isLoadingInsights.set(false);
        this.aiInsights.set(res.insights);
      },
      error: (err) => {
        this.isLoadingInsights.set(false);
        this.aiError.set(err.error?.message || err.message || 'ไม่สามารถวิเคราะห์ข้อมูลการเงินได้ กรุณาลองใหม่');
      }
    });
  }

  onMonthChange(value: string) {
    if (value && /^\d{4}-\d{2}$/.test(value)) {
      this.selectedMonth.set(value);
      this.aiInsights.set(null);
      this.aiError.set(null);
    }
  }

  shiftMonth(delta: number) {
    const [yearStr, monthStr] = this.selectedMonth().split('-');
    const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    this.selectedMonth.set(`${y}-${m}`);
    this.aiInsights.set(null);
    this.aiError.set(null);
  }

  private getCurrentYearMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  private getLastSixMonths(endYearMonth: string): { key: string; label: string }[] {
    const [yearStr, monthStr] = endYearMonth.split('-');
    const endYear = Number(yearStr);
    const endMonth = Number(monthStr) - 1;
    const result: { key: string; label: string }[] = [];

    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(endYear, endMonth - offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const thaiYearShort = String((y + 543) % 100).padStart(2, '0');
      result.push({ key, label: `${THAI_MONTHS_SHORT[m]} ${thaiYearShort}` });
    }

    return result;
  }

  private formatThaiMonth(yearMonth: string): string {
    const [yearStr, monthStr] = yearMonth.split('-');
    const year = Number(yearStr);
    const monthIdx = Number(monthStr) - 1;
    if (isNaN(year) || isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
      return yearMonth;
    }
    return `${THAI_MONTHS_SHORT[monthIdx]} ${year + 543}`;
  }

  openWeeklyDigestModal() {
    this.showWeeklyDigestModal.set(true);
    this.isLoadingDigest.set(true);
    this.digestError.set(null);
    this.copiedDigest.set(false);

    this.transactionService.getWeeklyDigest().subscribe({
      next: (res) => {
        this.weeklyDigest.set(res);
        this.isLoadingDigest.set(false);
      },
      error: (err) => {
        this.isLoadingDigest.set(false);
        this.digestError.set(err.error?.message || 'ไม่สามารถโหลดสรุปรอบสัปดาห์ได้');
      }
    });
  }

  async copyWeeklyDigest() {
    const text = this.weeklyDigest()?.summaryText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copiedDigest.set(true);
      setTimeout(() => this.copiedDigest.set(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  requestSpendingRoast() {
    if (this.isLoadingRoast()) return;
    this.isLoadingRoast.set(true);
    this.roastError.set(null);
    this.copiedRoast.set(false);

    this.transactionService.getSpendingRoast(this.roastPersona()).subscribe({
      next: (res) => {
        this.roastResult.set(res);
        this.isLoadingRoast.set(false);
        this.startRoastTypewriter(res.roastText || '');
      },
      error: (err) => {
        this.isLoadingRoast.set(false);
        const detail =
          typeof err?.error === 'string'
            ? err.error
            : [err?.error?.message, err?.error?.inner || err?.error?.detail].filter(Boolean).join(' — ') || err?.error?.title || err?.message;
        const statusLabel = err?.status ? `HTTP ${err.status}` : 'Error';
        this.roastError.set(
          detail
            ? `วิเคราะห์ไม่สำเร็จ (${statusLabel}): ${detail}`
            : `ไม่สามารถวิเคราะห์พฤติกรรมการใช้เงินได้ (${statusLabel})`
        );
      }
    });
  }

  private startRoastTypewriter(fullText: string) {
    if (this.roastTypeTimer) {
      clearInterval(this.roastTypeTimer);
      this.roastTypeTimer = null;
    }
    if (!fullText) {
      this.displayedRoastText.set('');
      this.isTypingRoast.set(false);
      return;
    }
    this.displayedRoastText.set('');
    this.isTypingRoast.set(true);
    let idx = 0;
    const totalMs = 1600;
    const tickMs = 24;
    const charsPerTick = Math.max(1, Math.ceil(fullText.length / (totalMs / tickMs)));

    this.roastTypeTimer = setInterval(() => {
      idx = Math.min(fullText.length, idx + charsPerTick);
      this.displayedRoastText.set(fullText.slice(0, idx));
      if (idx >= fullText.length) {
        if (this.roastTypeTimer) {
          clearInterval(this.roastTypeTimer);
          this.roastTypeTimer = null;
        }
        this.isTypingRoast.set(false);
      }
    }, tickMs);
  }

  skipRoastTypewriter() {
    if (this.roastTypeTimer) {
      clearInterval(this.roastTypeTimer);
      this.roastTypeTimer = null;
    }
    this.displayedRoastText.set(this.roastResult()?.roastText || '');
    this.isTypingRoast.set(false);
  }

  async copyRoastText() {
    const r = this.roastResult();
    if (!r) return;
    const text = `${r.headline}\n\n${r.roastText}\n\nจุดเงินรั่วไหล: ${r.leakSpot}\nคำแนะนำ: ${r.savingTip}`;
    try {
      await navigator.clipboard.writeText(text);
      this.copiedRoast.set(true);
      this.toastService.show('คัดลอกข้อความสำเร็จ', 'success');
      setTimeout(() => this.copiedRoast.set(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }
}
