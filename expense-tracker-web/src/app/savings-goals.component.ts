import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { TransactionService } from './transaction.service';
import { ToastService } from './toast.service';
import { launchConfetti } from './confetti.util';
import { GoalAnalyticsItem } from './transaction.model';
import { ThaiCalendarPickerComponent } from './thai-calendar-picker.component';

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

@Component({
  selector: 'app-savings-goals',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="goals-stack">
      @if (!selectedGoal()) {
        <!-- 1. Goals Overview -->
        <section class="goals-summary-card">
          <div class="goals-summary-top">
            <div>
              <div class="goals-summary-label">Total Savings</div>
              <div class="goals-summary-amount">{{ overviewStats().totalSaved | number:'1.2-2' }} ฿</div>
            </div>
            <button
              type="button"
              (click)="openQuickDeposit()"
              [disabled]="goals().length === 0"
              class="btn-goal-quick-deposit inline-icon-row">
              <lucide-icon name="plus" [size]="15" [strokeWidth]="2.4" />
              <span>ฝากเงินออม</span>
            </button>
          </div>

          <div class="goals-summary-stats">
            <div>
              <span>จำนวนเป้าหมาย</span>
              <strong>{{ overviewStats().count }} เป้าหมาย</strong>
            </div>
            <div>
              <span>เก็บได้แล้วรวม</span>
              <strong class="green">{{ overviewStats().totalSaved | number:'1.0-0' }} ฿</strong>
            </div>
            <div>
              <span>เป้าหมายรวมทั้งหมด</span>
              <strong>{{ overviewStats().totalTarget | number:'1.0-0' }} ฿</strong>
            </div>
          </div>
        </section>

        @if (goals().length > 0) {
          <div class="goals-bento-grid">
            @for (g of goals(); track g.id) {
              <div class="goal-bento-card" (click)="openGoalDetail(g)">
                <div class="goal-bento-head">
                  <span class="goal-bento-badge">Goal {{ $index + 1 }} • {{ g.category }}</span>
                  <button
                    type="button"
                    (click)="$event.stopPropagation(); removeGoal(g.id)"
                    class="goal-bento-del"
                    aria-label="ลบเป้าหมาย">
                    <lucide-icon name="trash-2" [size]="13" [strokeWidth]="2" />
                  </button>
                </div>

                <div class="goal-bento-icon-row">
                  <div class="goal-bento-icon">
                    <lucide-icon [name]="g.icon || 'target'" [size]="18" [strokeWidth]="2" />
                  </div>
                  <div class="goal-bento-title">{{ g.title }}</div>
                </div>

                <div class="goal-bento-amounts">
                  <div>
                    <span>เก็บได้</span>
                    <strong>{{ g.currentAmount | number:'1.0-0' }} ฿</strong>
                  </div>
                  <div class="right">
                    <span>เป้าหมาย</span>
                    <strong>{{ g.targetAmount | number:'1.0-0' }} ฿</strong>
                  </div>
                </div>

                <div class="budget-bar-track" style="height: 8px; margin-top: 8px;">
                  <div
                    class="budget-bar-fill"
                    [class.safe]="getPct(g) >= 50"
                    [class.warning]="getPct(g) < 50"
                    [style.width.%]="getBarWidth(g)"></div>
                </div>

                <div class="goal-bento-pct">{{ getPct(g) | number:'1.0-0' }}% Complete</div>
              </div>
            }
          </div>
        } @else if (!isLoading()) {
          <div class="budget-empty">
            ยังไม่มีเป้าหมายการออม — กดปุ่มด้านล่างเพื่อสร้างเป้าหมายแรกของคุณ
          </div>
        }

        <button type="button" (click)="openCreateModal()" class="btn-create-goal-capsule inline-icon-row justify-center">
          <lucide-icon name="plus" [size]="17" [strokeWidth]="2.4" />
          <span>สร้างเป้าหมายใหม่ (Create New Goal)</span>
        </button>
      } @else {
        <!-- 2. Goal Detail & Analytics -->
        @let goal = selectedGoal()!;
        <button type="button" (click)="selectedGoalId.set(null)" class="btn-goal-back inline-icon-row">
          <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2.2" />
          <span>กลับไปหน้ารวมเป้าหมาย</span>
        </button>

        <!-- AI Completion Forecast Banner -->
        <div class="goal-forecast-banner">
          <div class="goal-forecast-trophy">
            <lucide-icon name="award" [size]="20" [strokeWidth]="2.2" />
          </div>
          <div class="goal-forecast-text">
            <span>AI Goal Completion Forecast</span>
            <strong>{{ goalForecastText() }}</strong>
          </div>
        </div>

        <!-- Selected Goal Progress Card -->
        <section class="goals-summary-card">
          <div class="goal-detail-head">
            <div class="goal-bento-icon lg">
              <lucide-icon [name]="goal.icon || 'target'" [size]="22" [strokeWidth]="2" />
            </div>
            <div>
              <div class="goal-bento-badge">{{ goal.category }}</div>
              <h3 class="goal-detail-title">{{ goal.title }}</h3>
            </div>
          </div>

          <div class="goal-detail-amounts">
            <strong>{{ goal.currentAmount | number:'1.2-2' }} ฿</strong>
            <span>/ {{ goal.targetAmount | number:'1.2-2' }} ฿ ({{ getPct(goal) | number:'1.0-1' }}%)</span>
          </div>

          <div class="budget-bar-track" style="height: 12px; margin-top: 10px;">
            <div class="budget-bar-fill safe" [style.width.%]="getBarWidth(goal)">
              <span class="budget-bar-shimmer"></span>
            </div>
          </div>

          <!-- Milestones (25%, 50%, 75%, 100%) -->
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px;">
            @for (ms of [25, 50, 75, 100]; track ms) {
              <div style="text-align:center;font-size:11px;padding:4px;border-radius:8px;border:1px solid rgba(16,185,129,0.25);"
                   [style.background]="getPct(goal) >= ms ? 'rgba(16,185,129,0.18)' : 'transparent'"
                   [style.color]="getPct(goal) >= ms ? '#10B981' : '#94A3B8'">
                {{ getPct(goal) >= ms ? '✓' : '' }} {{ ms }}%
              </div>
            }
          </div>

          <!-- Planner Status & Scenario Simulator -->
          <div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.2);display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:12px;">
              <span>สถานะ: <strong>{{ goal.status || 'Active' }}</strong></span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                @if ((goal.status || 'Active') !== 'Active') {
                  <button type="button" (click)="setGoalStatus(goal.id, 'Active')" style="padding:4px 8px;border-radius:8px;border:1px solid #10B981;background:transparent;color:#10B981;font-size:11px;cursor:pointer;">▶ ออมต่อ</button>
                }
                @if ((goal.status || 'Active') === 'Active') {
                  <button type="button" (click)="setGoalStatus(goal.id, 'Paused')" style="padding:4px 8px;border-radius:8px;border:1px solid #F59E0B;background:transparent;color:#D97706;font-size:11px;cursor:pointer;">⏸ พักไว้</button>
                  <button type="button" (click)="setGoalStatus(goal.id, 'Completed')" style="padding:4px 8px;border-radius:8px;border:1px solid #10B981;background:transparent;color:#10B981;font-size:11px;cursor:pointer;">✓ สำเร็จ</button>
                }
                @if ((goal.status || 'Active') !== 'Archived') {
                  <button type="button" (click)="setGoalStatus(goal.id, 'Archived')" style="padding:4px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.4);background:transparent;color:#64748B;font-size:11px;cursor:pointer;">เก็บถาวร</button>
                }
              </div>
            </div>

            <div style="font-size:11.5px;color:#64748B;display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <span>จำลองออมเดือนละ (฿):</span>
                <input type="number" [(ngModel)]="simMonthlyContribution" min="100" step="500"
                       style="width:110px;padding:4px 8px;border-radius:8px;border:1px solid rgba(148,163,184,0.35);background:transparent;color:inherit;font-size:12px;" />
              </div>
              <div>
                ประมาณการเวลาถึงเป้า (เป็นการคำนวณวางแผน): <strong>{{ simulateGoalEta(goal) }}</strong>
              </div>
            </div>
          </div>
        </section>

        <!-- Goals Analytics Smooth Line Chart -->
        <section class="goals-summary-card">
          <div class="goal-analytics-head">
            <div>
              <h3 class="budget-title inline-icon-row">
                <lucide-icon name="trending-up" [size]="17" [strokeWidth]="2" />
                <span>Goals Analytics</span>
              </h3>
              <div class="budget-subtitle">ยอดเงินออมสะสมรายเดือนเทียบเส้นเป้าหมาย</div>
            </div>
            @if (selectedPoint(); as pt) {
              <div class="goal-chart-tooltip">
                <span>{{ pt.label }}</span>
                <strong>{{ pt.cumulative | number:'1.0-0' }} ฿</strong>
              </div>
            }
          </div>

          <div class="goal-chart-wrap">
            <svg viewBox="0 0 320 148" class="goal-analytics-svg" aria-label="Goals Analytics Chart">
              <defs>
                <linearGradient id="goalAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#10B981" stop-opacity="0.32" />
                  <stop offset="100%" stop-color="#10B981" stop-opacity="0.02" />
                </linearGradient>
              </defs>

              <!-- Target Pace Dashed Line -->
              <line
                [attr.x1]="16"
                [attr.y1]="analyticsChart().targetY"
                [attr.x2]="304"
                [attr.y2]="analyticsChart().targetY"
                stroke="#94A3B8"
                stroke-width="1.4"
                stroke-dasharray="5 4" />
              <text x="302" [attr.y]="analyticsChart().targetY - 5" text-anchor="end" fill="#64748B" font-size="9" font-weight="700">
                Target Pace ({{ goal.targetAmount | number:'1.0-0' }} ฿)
              </text>

              <!-- Smooth Area & Line -->
              <path [attr.d]="analyticsChart().areaPath" fill="url(#goalAreaGrad)" />
              <path [attr.d]="analyticsChart().linePath" fill="none" stroke="#10B981" stroke-width="2.8" stroke-linecap="round" />

              <!-- Interactive Month Points -->
              @for (p of analyticsChart().points; track p.label) {
                <g class="goal-chart-dot-group" (click)="selectedPointIdx.set($index)">
                  <circle [attr.cx]="p.x" [attr.cy]="p.y" r="12" fill="transparent" />
                  <circle
                    [attr.cx]="p.x"
                    [attr.cy]="p.y"
                    [attr.r]="selectedPointIdx() === $index ? 5.5 : 4"
                    [attr.fill]="selectedPointIdx() === $index ? '#2563EB' : '#10B981'"
                    stroke="#FFFFFF"
                    stroke-width="2" />
                  <text [attr.x]="p.x" y="138" text-anchor="middle" fill="#64748B" font-size="9.5" font-weight="600">
                    {{ p.label }}
                  </text>
                </g>
              }
            </svg>
          </div>
        </section>

        <button type="button" (click)="openDepositModal(goal)" class="btn-create-goal-capsule emerald inline-icon-row justify-center">
          <lucide-icon name="coins" [size]="17" [strokeWidth]="2.2" />
          <span>ฝากเงินเข้าเป้าหมายนี้ (Deposit Money)</span>
        </button>
      }
    </div>

    <!-- Modal สร้างเป้าหมายใหม่ -->
    @if (showCreateModal()) {
      <div class="sheet-backdrop" (click)="showCreateModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="target" [size]="18" [strokeWidth]="2" />
              <span>สร้างเป้าหมายการออมใหม่</span>
            </h3>
            <button type="button" (click)="showCreateModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="form-group">
            <label class="form-label">ชื่อเป้าหมาย</label>
            <input type="text" [(ngModel)]="newTitle" placeholder="เช่น ทริปญี่ปุ่น, MacBook ใหม่, กองทุนฉุกเฉิน" class="form-control" />
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">หมวดหมู่</label>
              <select [(ngModel)]="newCategory" (ngModelChange)="onCategoryChange($event)" class="form-control">
                <option value="ท่องเที่ยว">ท่องเที่ยว</option>
                <option value="ของขวัญ">ของขวัญ</option>
                <option value="ฉุกเฉิน">ฉุกเฉิน</option>
                <option value="อุปกรณ์ไอที">อุปกรณ์ไอที</option>
                <option value="ทั่วไป">ทั่วไป</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">ยอดเป้าหมาย (บาท)</label>
              <input type="number" min="1" [(ngModel)]="newTarget" placeholder="50000" class="form-control" />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">วันที่ตั้งเป้า (ไม่บังคับ)</label>
            <app-thai-calendar-picker mode="single" [startDate]="newTargetDate" [allowClear]="true" placeholder="เลือกวันที่เป้าหมาย" (startDateChange)="newTargetDate = $event" />
          </div>

          <div class="sheet-actions">
            <button type="button" (click)="showCreateModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="submitCreateGoal()" [disabled]="isSaving()" class="btn btn-primary inline-icon-row justify-center">
              <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
              <span>{{ isSaving() ? 'กำลังบันทึก...' : 'สร้างเป้าหมาย' }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ฝากเงินเข้าเป้าหมาย -->
    @if (depositTargetGoal(); as dg) {
      <div class="sheet-backdrop" (click)="depositTargetGoal.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="coins" [size]="18" [strokeWidth]="2" />
              <span>ฝากเงินเข้า: {{ dg.title }}</span>
            </h3>
            <button type="button" (click)="depositTargetGoal.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="form-group">
            <label class="form-label">จำนวนเงินฝาก (บาท)</label>
            <input type="number" min="1" [(ngModel)]="depositAmount" placeholder="1000" class="form-control" />
          </div>
          <div class="form-group">
            <label class="form-label">บันทึกเพิ่มเติม (ไม่บังคับ)</label>
            <input type="text" [(ngModel)]="depositNote" placeholder="เช่น ออมจากเงินเดือน" class="form-control" />
          </div>

          <div class="sheet-actions">
            <button type="button" (click)="depositTargetGoal.set(null)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="submitDeposit()" [disabled]="isSaving()" class="btn btn-primary inline-icon-row justify-center">
              <lucide-icon name="circle-check" [size]="16" [strokeWidth]="2" />
              <span>{{ isSaving() ? 'กำลังฝาก...' : 'ยืนยันการฝากเงิน' }}</span>
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class SavingsGoalsComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private toastService = inject(ToastService);

  goals = signal<GoalAnalyticsItem[]>([]);
  selectedGoalId = signal<number | null>(null);
  selectedPointIdx = signal<number | null>(null);
  isLoading = signal<boolean>(false);
  isSaving = signal<boolean>(false);

  showCreateModal = signal<boolean>(false);
  depositTargetGoal = signal<GoalAnalyticsItem | null>(null);

  newTitle = '';
  newCategory = 'ท่องเที่ยว';
  newIcon = 'plane';
  newTarget = 0;
  newTargetDate = '';

  depositAmount = 0;
  depositNote = '';

  selectedGoal = computed(() => {
    const id = this.selectedGoalId();
    if (!id) return null;
    return this.goals().find(g => g.id === id) || null;
  });

  overviewStats = computed(() => {
    const list = this.goals();
    const totalSaved = list.reduce((s, g) => s + Number(g.currentAmount || 0), 0);
    const totalTarget = list.reduce((s, g) => s + Number(g.targetAmount || 0), 0);
    return { count: list.length, totalSaved, totalTarget };
  });

  goalForecastText = computed(() => {
    const g = this.selectedGoal();
    if (!g) return '';
    if (g.currentAmount >= g.targetAmount) {
      return 'ยินดีด้วย! คุณเก็บเงินครบเป้าหมายนี้แล้ว';
    }
    const remaining = g.targetAmount - g.currentAmount;
    const deps = g.deposits || [];
    if (deps.length === 0 && g.currentAmount <= 0) {
      return 'เริ่มฝากเงินครั้งแรกเพื่อคำนวณวันสำเร็จอัตโนมัติ';
    }

    const firstDate = deps.length > 0 ? new Date(deps[0].depositDate) : new Date(g.createdAt);
    const daysElapsed = Math.max(7, Math.round((Date.now() - firstDate.getTime()) / (1000 * 60 * 60 * 24)));
    const dailyRate = Math.max(1, g.currentAmount / daysElapsed);
    const daysNeeded = Math.min(3650, Math.ceil(remaining / dailyRate));
    const estDate = new Date();
    estDate.setDate(estDate.getDate() + daysNeeded);

    const formatted = estDate.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return `คาดว่าจะเก็บครบเป้าหมายภายในวันที่ ${formatted}`;
  });

  analyticsChart = computed(() => {
    const g = this.selectedGoal();
    const w = 320;
    const topPad = 24;
    const bottomPad = 118;
    const leftPad = 20;
    const rightPad = 300;

    if (!g) {
      return { targetY: 32, linePath: '', areaPath: '', points: [] as { x: number; y: number; label: string; cumulative: number }[] };
    }

    // Build last 6 months cumulative curve
    const now = new Date();
    const months: { key: string; label: string }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push({ key, label: THAI_MONTHS_SHORT[d.getMonth()] });
    }

    const monthlySum = new Map<string, number>();
    let priorTotal = 0;
    const firstKey = months[0].key;
    for (const dep of g.deposits || []) {
      const mk = (dep.depositDate || '').slice(0, 7);
      if (mk < firstKey) {
        priorTotal += dep.amount;
      } else {
        monthlySum.set(mk, (monthlySum.get(mk) || 0) + dep.amount);
      }
    }

    // If goal has CurrentAmount from legacy deposits without T_GoalDeposit rows, anchor current month
    const totalLogged = (g.deposits || []).reduce((s, d) => s + d.amount, 0);
    if (g.currentAmount > totalLogged) {
      const curKey = months[months.length - 1].key;
      monthlySum.set(curKey, (monthlySum.get(curKey) || 0) + (g.currentAmount - totalLogged));
    }

    let running = priorTotal;
    const rawValues = months.map(m => {
      running += monthlySum.get(m.key) || 0;
      return { label: m.label, cumulative: running };
    });

    const maxVal = Math.max(1, g.targetAmount, ...rawValues.map(v => v.cumulative));
    const toY = (val: number) =>
      Number((bottomPad - (val / maxVal) * (bottomPad - topPad)).toFixed(1));

    const points = rawValues.map((v, idx) => {
      const x = Number((leftPad + (idx / (rawValues.length - 1)) * (rightPad - leftPad)).toFixed(1));
      const y = toY(v.cumulative);
      return { x, y, label: v.label, cumulative: v.cumulative };
    });

    // Smooth cubic bezier path
    let linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      const midX = ((prev.x + cur.x) / 2).toFixed(1);
      linePath += ` C ${midX} ${prev.y}, ${midX} ${cur.y}, ${cur.x} ${cur.y}`;
    }

    const last = points[points.length - 1];
    const areaPath = `${linePath} L ${last.x} ${bottomPad} L ${points[0].x} ${bottomPad} Z`;

    return {
      targetY: toY(g.targetAmount),
      linePath,
      areaPath,
      points
    };
  });

  selectedPoint = computed(() => {
    const pts = this.analyticsChart().points;
    if (!pts.length) return null;
    const idx = this.selectedPointIdx();
    return idx !== null && pts[idx] ? pts[idx] : pts[pts.length - 1];
  });

  ngOnInit(): void {
    this.loadGoals();
  }

  loadGoals(): void {
    this.isLoading.set(true);
    this.transactionService.getGoalsAnalytics().subscribe({
      next: (list) => {
        this.isLoading.set(false);
        this.goals.set(list);
      },
      error: () => this.isLoading.set(false)
    });
  }

  getPct(g: GoalAnalyticsItem): number {
    return g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
  }

  getBarWidth(g: GoalAnalyticsItem): number {
    return this.getPct(g);
  }

  openGoalDetail(g: GoalAnalyticsItem): void {
    this.selectedPointIdx.set(null);
    this.selectedGoalId.set(g.id);
  }

  openCreateModal(): void {
    this.newTitle = '';
    this.newCategory = 'ท่องเที่ยว';
    this.newIcon = 'plane';
    this.newTarget = 0;
    this.newTargetDate = '';
    this.showCreateModal.set(true);
  }

  onCategoryChange(cat: string): void {
    if (cat === 'ท่องเที่ยว') this.newIcon = 'plane';
    else if (cat === 'ของขวัญ') this.newIcon = 'gift';
    else if (cat === 'ฉุกเฉิน') this.newIcon = 'heart-pulse';
    else if (cat === 'อุปกรณ์ไอที') this.newIcon = 'gamepad-2';
    else this.newIcon = 'target';
  }

  submitCreateGoal(): void {
    if (!this.newTitle.trim() || Number(this.newTarget) <= 0 || this.isSaving()) return;
    this.isSaving.set(true);
    this.transactionService.createGoalItem({
      title: this.newTitle.trim(),
      category: this.newCategory,
      icon: this.newIcon,
      targetAmount: Number(this.newTarget),
      targetDate: this.newTargetDate || null
    }).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showCreateModal.set(false);
        this.loadGoals();
        this.toastService.show('สร้างเป้าหมายการออมเรียบร้อย', 'success');
      },
      error: () => this.isSaving.set(false)
    });
  }

  openQuickDeposit(): void {
    const first = this.goals()[0];
    if (first) this.openDepositModal(first);
  }

  openDepositModal(g: GoalAnalyticsItem): void {
    this.depositAmount = 0;
    this.depositNote = '';
    this.depositTargetGoal.set(g);
  }

  submitDeposit(): void {
    const g = this.depositTargetGoal();
    if (!g || Number(this.depositAmount) <= 0 || this.isSaving()) return;
    this.isSaving.set(true);
    const amt = Number(this.depositAmount);
    this.transactionService.depositGoalItem(g.id, {
      amount: amt,
      note: this.depositNote.trim() || null
    }).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.depositTargetGoal.set(null);
        this.playCoinSound();
        if (res.currentAmount >= g.targetAmount) {
          launchConfetti();
        }
        this.loadGoals();
        this.toastService.show(`ฝากเงิน +${amt.toLocaleString('th-TH')} ฿ เข้าเป้าหมายแล้ว`, 'success');
      },
      error: () => this.isSaving.set(false)
    });
  }

  removeGoal(id: number): void {
    this.transactionService.deleteGoalItem(id).subscribe({
      next: () => {
        if (this.selectedGoalId() === id) this.selectedGoalId.set(null);
        this.loadGoals();
      }
    });
  }

  private http = inject(HttpClient);
  simMonthlyContribution = 2000;

  setGoalStatus(goalId: number, status: 'Active' | 'Paused' | 'Completed' | 'Archived'): void {
    this.http.patch(`${environment.apiUrl}/goals/${goalId}/status`, { status }).subscribe({
      next: () => {
        this.toastService.show(`อัปเดตสถานะเป้าหมายเป็น ${status} แล้ว`, 'info');
        this.loadGoals();
      }
    });
  }

  simulateGoalEta(g: GoalAnalyticsItem): string {
    const rem = Math.max(0, g.targetAmount - g.currentAmount);
    if (rem <= 0) return 'ถึงเป้าหมายแล้ว 🎉';
    const monthly = Math.max(100, Number(this.simMonthlyContribution || 2000));
    const months = Math.ceil(rem / monthly);
    const eta = new Date();
    eta.setMonth(eta.getMonth() + months);
    return `อีก ${months} เดือน (${THAI_MONTHS_SHORT[eta.getMonth()]} ${eta.getFullYear() + 543})`;
  }

  private playCoinSound(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1568, now);
      osc.frequency.exponentialRampToValueAtTime(2093, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      setTimeout(() => ctx.close().catch(() => {}), 250);
    } catch {
      // Ignore
    }
  }
}
