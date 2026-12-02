import {
  Component,
  DestroyRef,
  ElementRef,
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
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip
} from 'chart.js';
import { Transaction } from './transaction.model';
import { TransactionService } from './transaction.service';
import { StoryCardData, StoryCardModalComponent } from './story-card-modal.component';

Chart.register(
  DoughnutController,
  ArcElement,
  BarController,
  BarElement,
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
  imports: [CommonModule, FormsModule, LucideAngularModule, StoryCardModalComponent],
  template: `
    <div class="charts-stack">
      <!-- 0. AI วิเคราะห์สุขภาพการเงินประจำเดือน -->
      <section class="ai-insights-card">
        <div class="ai-insights-header">
          <div>
            <h3 class="chart-title inline-icon-row">
              <lucide-icon name="sparkles" [size]="17" [strokeWidth]="2" />
              <span>AI วิเคราะห์สุขภาพการเงิน</span>
            </h3>
            <div class="chart-subtitle">สรุปภาพรวมและคำแนะนำสำหรับ {{ selectedMonthLabel() }}</div>
          </div>

          <div class="stats-action-row">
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
    </div>

    @if (showStoryModal()) {
      <app-story-card-modal
        [data]="storyCardData()"
        (close)="showStoryModal.set(false)" />
    }
  `
})
export class StatsChartsComponent {
  private destroyRef = inject(DestroyRef);
  private transactionService = inject(TransactionService);

  transactions = input<Transaction[]>([]);
  streakCount = input<number>(0);
  selectedMonth = signal<string>(this.getCurrentYearMonth());

  showStoryModal = signal<boolean>(false);
  isLoadingInsights = signal<boolean>(false);
  aiInsights = signal<string | null>(null);
  aiError = signal<string | null>(null);

  private doughnutCanvas = viewChild<ElementRef<HTMLCanvasElement>>('doughnutCanvas');
  private barCanvas = viewChild<ElementRef<HTMLCanvasElement>>('barCanvas');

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

    this.destroyRef.onDestroy(() => {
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
}
