import { Component, DestroyRef, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { TransactionService } from './transaction.service';
import { Budget, BudgetUpsertRequest, Category, Transaction } from './transaction.model';

interface BudgetProgressItem {
  categoryId: number;
  categoryName: string;
  monthlyLimit: number;
  spent: number;
  remaining: number;
  percentage: number;
  barWidth: number;
  status: 'safe' | 'warning' | 'danger';
  statusLabel: string;
  txCount: number;
}

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

@Component({
  selector: 'app-budget-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <section class="budget-card">
      <div class="budget-card-header">
        <div>
          <h3 class="budget-title inline-icon-row">
            <lucide-icon name="target" [size]="17" [strokeWidth]="2" />
            <span>งบประมาณเดือนนี้</span>
          </h3>
          <div class="budget-subtitle">{{ selectedMonthLabel() }}</div>
        </div>

        <div class="budget-header-actions">
          <div class="month-picker-bar compact">
            <button type="button" (click)="shiftMonth(-1)" class="month-nav-btn" aria-label="เดือนก่อนหน้า">
              <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2" />
            </button>
            <input
              type="month"
              [ngModel]="selectedMonth()"
              (ngModelChange)="onMonthChange($event)"
              class="month-input"
              aria-label="เลือกเดือนงบประมาณ"
            />
            <button type="button" (click)="shiftMonth(1)" class="month-nav-btn" aria-label="เดือนถัดไป">
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
          </div>

          <button type="button" (click)="openBudgetModal()" class="emerald-primary-pill-btn" style="width:auto;padding:8px 14px;font-size:12.5px;">
            <lucide-icon name="plus" [size]="15" [strokeWidth]="2.4" />
            <span>ตั้งงบประมาณใหม่</span>
          </button>
        </div>
      </div>

      @if (budgetProgressList().length > 0) {
        <!-- เกจครึ่งวงกลมภาพรวมงบประมาณ -->
        <div class="spending-gauge-wrap" style="margin: 6px 0 10px;">
          <svg viewBox="0 0 220 124" class="spending-gauge-svg" aria-hidden="true">
            <path
              d="M 24 108 A 86 86 0 0 1 196 108"
              fill="none"
              class="gauge-track-arc"
              stroke-width="16"
              stroke-linecap="round" />
            <path
              d="M 24 108 A 86 86 0 0 1 196 108"
              fill="none"
              [attr.stroke]="overallBudgetGauge().color"
              stroke-width="16"
              stroke-linecap="round"
              [attr.stroke-dasharray]="overallBudgetGauge().arcLen"
              [attr.stroke-dashoffset]="overallBudgetGauge().dashOffset"
              class="gauge-fill-arc" />
          </svg>
          <div class="spending-gauge-center">
            <strong [style.color]="overallBudgetGauge().color">{{ overallBudgetGauge().pct | number:'1.0-0' }}%</strong>
            <span>ใช้ไปแล้ว</span>
          </div>
        </div>
        <div class="spending-gauge-footer" style="margin-bottom: 12px;">
          ใช้ไป <strong>{{ overallBudgetGauge().spent | number:'1.0-0' }} ฿</strong> /
          {{ overallBudgetGauge().limit | number:'1.0-0' }} ฿
        </div>

        @if (warningBannerText(); as warnMsg) {
          <div class="emerald-duplicate-alert" style="margin-bottom: 12px; flex-direction: row; align-items: center;">
            <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2.2" />
            <span>{{ warnMsg }}</span>
          </div>
        }

        <div class="budget-list">
          @for (item of budgetProgressList(); track item.categoryId) {
            <div
              class="budget-item budget-item-clickable"
              [class.shake-alert]="!!shakeAlert()[item.categoryId]"
              (click)="openCategoryDrillDown(item)">
              <div class="budget-item-top">
                <div class="budget-cat-name">
                  <span>{{ item.categoryName }}</span>
                  <span class="budget-status-pill" [ngClass]="item.status">
                    {{ item.statusLabel }}
                  </span>
                </div>
                <div class="budget-pct-right">
                  <span class="budget-pct-text" [ngClass]="item.status">
                    {{ getDisplayPercentage(item) | number:'1.0-1' }}%
                  </span>
                  <lucide-icon name="chevron-right" [size]="15" [strokeWidth]="2" class="budget-drill-chevron" />
                </div>
              </div>

              <div class="budget-bar-track">
                <div
                  class="budget-bar-fill"
                  [ngClass]="item.status"
                  [style.width.%]="getDisplayBarWidth(item)">
                  <span class="budget-bar-shimmer"></span>
                </div>
                @if (getDisplayBarWidth(item) > 0) {
                  <div
                    class="budget-tip-anchor"
                    [style.left.%]="getDisplayBarWidth(item)">
                    <span class="budget-tip-glow" [ngClass]="item.status"></span>
                    @for (pulseId of [arrivalPulse()[item.categoryId] || 0]; track pulseId) {
                      @if (pulseId > 0) {
                        <span class="budget-tip-ripple" [ngClass]="item.status"></span>
                      }
                    }
                  </div>
                }
              </div>

              <div class="budget-item-meta">
                <span>
                  ใช้ไป <strong>{{ getDisplaySpent(item) | number:'1.2-2' }}</strong> / {{ item.monthlyLimit | number:'1.2-2' }} ฿
                </span>
                <span [class.over-text]="item.remaining < 0">
                  @if (item.remaining >= 0) {
                    (คงเหลือ {{ item.remaining | number:'1.2-2' }} ฿)
                  } @else {
                    (เกินงบ {{ (item.remaining * -1) | number:'1.2-2' }} ฿)
                  }
                </span>
              </div>
              <div class="budget-drill-hint">
                <span>แตะดูรายการ ({{ item.txCount }})</span>
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="budget-empty">
          ยังไม่ได้ตั้งงบประมาณรายเดือน — กด <strong>"ตั้งงบประมาณ"</strong> เพื่อกำหนดวงเงินแต่ละหมวดหมู่
        </div>
      }
    </section>

    <!-- Modal ตั้งงบประมาณรายเดือน -->
    @if (showModal()) {
      <div class="sheet-backdrop" (click)="closeBudgetModal()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="settings" [size]="18" [strokeWidth]="2" />
              <span>ตั้งงบประมาณรายเดือน</span>
            </h3>
            <button type="button" (click)="closeBudgetModal()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <p class="budget-modal-hint">
            กรอกวงเงินต่อเดือนสำหรับหมวดหมู่รายจ่ายที่ต้องการควบคุม (ใส่ 0 หรือเว้นว่างเพื่อลบงบของหมวดนั้น)
          </p>

          <div class="budget-form-list">
            @for (cat of expenseCategories(); track cat.categoryID) {
              <div class="budget-form-row">
                <label class="budget-form-label" [for]="'budget-' + cat.categoryID">
                  {{ cat.categoryName }}
                </label>
                <div class="budget-input-wrap">
                  <input
                    [id]="'budget-' + cat.categoryID"
                    type="number"
                    min="0"
                    step="100"
                    [ngModel]="draftLimits()[cat.categoryID] ?? ''"
                    (ngModelChange)="updateDraftLimit(cat.categoryID, $event)"
                    placeholder="ไม่จำกัด"
                    class="form-control budget-num-input"
                  />
                  <span class="budget-unit">฿</span>
                </div>
              </div>
            }
          </div>

          @if (saveError()) {
            <div class="slip-status error inline-icon-row" style="margin-top: 12px; margin-bottom: 0;">
              <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ saveError() }}</span>
            </div>
          }

          <div class="sheet-actions" style="margin-top: 16px;">
            <button type="button" (click)="closeBudgetModal()" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="saveAllBudgets()" [disabled]="isSaving()" class="btn btn-primary inline-icon-row justify-center">
              <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
              <span>{{ isSaving() ? 'กำลังบันทึก...' : 'บันทึกงบประมาณ' }}</span>
            </button>
          </div>
        </div>
      </div>
    }
    <!-- Modal: รายการรายจ่ายย่อยในหมวดงบประมาณ (Drill-Down) -->
    @if (selectedDrillCategory(); as drill) {
      <div class="sheet-backdrop" (click)="closeCategoryDrillDown()">
        <div class="sheet-dialog budget-drill-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <div class="budget-drill-head-left">
              <h3>{{ drill.categoryName }}</h3>
              <span class="budget-status-pill" [ngClass]="drill.status">{{ drill.statusLabel }}</span>
            </div>
            <button type="button" (click)="closeCategoryDrillDown()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="budget-drill-summary">
            <div>
              <span>เดือน {{ selectedMonthLabel() }}</span>
              <strong>ใช้ไป {{ drill.spent | number:'1.2-2' }} / {{ drill.monthlyLimit | number:'1.2-2' }} ฿</strong>
            </div>
            <div class="budget-drill-sort-pills">
              <button
                type="button"
                (click)="drillSortBy.set('date')"
                [class.active]="drillSortBy() === 'date'">
                วันที่ล่าสุด
              </button>
              <button
                type="button"
                (click)="drillSortBy.set('amount')"
                [class.active]="drillSortBy() === 'amount'">
                ยอดเงินมากสุด
              </button>
            </div>
          </div>

          @if (drillDownTransactions().length > 0) {
            <div class="budget-drill-list">
              @for (tx of drillDownTransactions(); track tx.transID) {
                <div class="budget-drill-row">
                  <div class="budget-drill-info">
                    <div class="budget-drill-title">
                      <span>{{ tx.description || tx.categoryName }}</span>
                      @if (isSplitTx(tx)) {
                        <span class="budget-split-tag">หารกับแฟน</span>
                      }
                    </div>
                    <div class="budget-drill-meta">
                      {{ formatThaiShortDate(tx.transDate) }} • {{ tx.paymentMethod || 'เงินสด' }}
                    </div>
                  </div>
                  <div class="budget-drill-amount">-{{ tx.amount | number:'1.2-2' }} ฿</div>
                </div>
              }
            </div>
          } @else {
            <div class="budget-empty" style="margin-top: 12px;">
              ยังไม่มีรายการรายจ่ายในหมวดนี้
            </div>
          }
        </div>
      </div>
    }
  `
})
export class BudgetTrackerComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private destroyRef = inject(DestroyRef);

  transactions = input<Transaction[]>([]);
  categories = input<Category[]>([]);

  budgets = signal<Budget[]>([]);
  selectedMonth = signal<string>(this.getCurrentYearMonth());

  showModal = signal<boolean>(false);
  selectedDrillCategory = signal<BudgetProgressItem | null>(null);
  drillSortBy = signal<'date' | 'amount'>('date');
  draftLimits = signal<Record<number, number | null>>({});
  isSaving = signal<boolean>(false);
  saveError = signal<string | null>(null);

  displayMetrics = signal<Record<number, { barWidth: number; spent: number; percentage: number }>>({});
  arrivalPulse = signal<Record<number, number>>({});
  shakeAlert = signal<Record<number, boolean>>({});

  private prevTargets = new Map<number, { barWidth: number; spent: number; percentage: number }>();
  private tweenRafId: number | null = null;
  private arrivalTimerId: ReturnType<typeof setTimeout> | null = null;
  private shakeTimerId: ReturnType<typeof setTimeout> | null = null;

  selectedMonthLabel = computed(() => this.formatThaiMonth(this.selectedMonth()));

  expenseCategories = computed(() =>
    this.categories().filter(c => c.transType === 'EXPENSE')
  );

  budgetProgressList = computed<BudgetProgressItem[]>(() => {
    const monthPrefix = this.selectedMonth();
    const spentByCategory = new Map<number, number>();
    const countByCategory = new Map<number, number>();

    for (const t of this.transactions()) {
      if (t.transType !== 'EXPENSE') continue;
      if (!(t.transDate || '').startsWith(monthPrefix)) continue;
      spentByCategory.set(t.categoryID, (spentByCategory.get(t.categoryID) || 0) + t.amount);
      countByCategory.set(t.categoryID, (countByCategory.get(t.categoryID) || 0) + 1);
    }

    return this.budgets()
      .filter(b => b.monthlyLimit > 0)
      .map(b => {
        const spent = spentByCategory.get(b.categoryId) || 0;
        const remaining = b.monthlyLimit - spent;
        const percentage = b.monthlyLimit > 0 ? (spent / b.monthlyLimit) * 100 : 0;
        const barWidth = Math.min(percentage, 100);

        let status: 'safe' | 'warning' | 'danger' = 'safe';
        let statusLabel = 'ปกติ';
        if (percentage >= 100) {
          status = 'danger';
          statusLabel = 'เกินงบ!';
        } else if (percentage >= 80) {
          status = 'warning';
          statusLabel = 'ใกล้เต็มงบ';
        }

        return {
          categoryId: b.categoryId,
          categoryName: b.categoryName,
          monthlyLimit: b.monthlyLimit,
          spent,
          remaining,
          percentage,
          barWidth,
          status,
          statusLabel,
          txCount: countByCategory.get(b.categoryId) || 0
        };
      });
  });

  overallBudgetGauge = computed(() => {
    const list = this.budgetProgressList();
    const spent = list.reduce((s, x) => s + x.spent, 0);
    const limit = list.reduce((s, x) => s + x.monthlyLimit, 0);
    const rawPct = limit > 0 ? (spent / limit) * 100 : 0;
    const pct = Math.min(100, Math.max(0, rawPct));
    const arcLen = 270.18;
    const dashOffset = arcLen - (arcLen * pct) / 100;
    let color = '#10B981';
    if (rawPct >= 100) color = '#EF4444';
    else if (rawPct >= 80) color = '#F59E0B';
    return { spent, limit, pct: rawPct, arcLen, dashOffset, color };
  });

  warningBannerText = computed(() => {
    const alerts = this.budgetProgressList().filter(b => b.status !== 'safe');
    if (alerts.length === 0) return null;
    const over = alerts.filter(a => a.status === 'danger');
    if (over.length > 0) {
      return `เตือน: หมวด ${over.map(o => o.categoryName).join(', ')} ใช้จ่ายเกินงบที่ตั้งไว้แล้ว!`;
    }
    return `ใกล้เต็มงบ: หมวด ${alerts.map(a => a.categoryName).join(', ')} ใช้เกิน 80% แล้ว`;
  });

  drillDownTransactions = computed<Transaction[]>(() => {
    const drill = this.selectedDrillCategory();
    if (!drill) return [];
    const monthPrefix = this.selectedMonth();
    const targetName = (drill.categoryName || '').trim().toLowerCase();

    const filtered = this.transactions().filter(t => {
      if (t.transType !== 'EXPENSE') return false;
      if (!(t.transDate || '').startsWith(monthPrefix)) return false;
      if (t.categoryID === drill.categoryId) return true;
      return (t.categoryName || '').trim().toLowerCase() === targetName;
    });

    const sortBy = this.drillSortBy();
    return [...filtered].sort((a, b) => {
      if (sortBy === 'amount') {
        return b.amount - a.amount || b.transID - a.transID;
      }
      const cmp = (b.transDate || '').localeCompare(a.transDate || '');
      return cmp !== 0 ? cmp : b.transID - a.transID;
    });
  });

  openCategoryDrillDown(item: BudgetProgressItem) {
    this.drillSortBy.set('date');
    this.selectedDrillCategory.set(item);
  }

  closeCategoryDrillDown() {
    this.selectedDrillCategory.set(null);
  }

  isSplitTx(tx: Transaction): boolean {
    const d = (tx.description || '').toLowerCase();
    return d.includes('หาร') || d.includes('split');
  }

  formatThaiShortDate(dateStr: string): string {
    const parts = (dateStr || '').slice(0, 10).split('-');
    if (parts.length !== 3) return dateStr;
    const yearTh = (Number(parts[0]) + 543) % 100;
    const monthIdx = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    const monthName = THAI_MONTHS_SHORT[monthIdx] || parts[1];
    return `${day} ${monthName} ${yearTh}`;
  }

  constructor() {
    effect(() => {
      const list = this.budgetProgressList();
      this.animateProgressUpdates(list);
    });

    this.destroyRef.onDestroy(() => {
      if (this.tweenRafId !== null) cancelAnimationFrame(this.tweenRafId);
      if (this.arrivalTimerId !== null) clearTimeout(this.arrivalTimerId);
      if (this.shakeTimerId !== null) clearTimeout(this.shakeTimerId);
    });
  }

  getDisplayBarWidth(item: BudgetProgressItem): number {
    return this.displayMetrics()[item.categoryId]?.barWidth ?? 0;
  }

  getDisplaySpent(item: BudgetProgressItem): number {
    return this.displayMetrics()[item.categoryId]?.spent ?? 0;
  }

  getDisplayPercentage(item: BudgetProgressItem): number {
    return this.displayMetrics()[item.categoryId]?.percentage ?? 0;
  }

  private animateProgressUpdates(list: BudgetProgressItem[]) {
    if (this.tweenRafId !== null) {
      cancelAnimationFrame(this.tweenRafId);
      this.tweenRafId = null;
    }
    if (this.arrivalTimerId !== null) {
      clearTimeout(this.arrivalTimerId);
      this.arrivalTimerId = null;
    }
    if (this.shakeTimerId !== null) {
      clearTimeout(this.shakeTimerId);
      this.shakeTimerId = null;
    }

    if (list.length === 0) {
      this.prevTargets.clear();
      this.displayMetrics.set({});
      return;
    }

    const changedIds: number[] = [];
    const overBudgetIds: number[] = [];
    const startMap: Record<number, { barWidth: number; spent: number; percentage: number }> = {};

    for (const item of list) {
      const prev = this.prevTargets.get(item.categoryId) ?? { barWidth: 0, spent: 0, percentage: 0 };
      startMap[item.categoryId] = { ...prev };

      if (prev.barWidth !== item.barWidth || prev.spent !== item.spent) {
        if (item.barWidth > 0) {
          changedIds.push(item.categoryId);
        }
        if (item.percentage >= 100) {
          overBudgetIds.push(item.categoryId);
        }
      }
    }

    // ตั้งค่าจุดเริ่มต้น (0% ในครั้งแรก หรือค่าเดิมเมื่อมียอดเพิ่ม)
    this.displayMetrics.set(startMap);

    // หน่วง 1 frame เพื่อให้ CSS transition width ทำงานจากจุดเริ่มต้นไปยังเป้าหมาย
    requestAnimationFrame(() => {
      const nextWidthMap: Record<number, { barWidth: number; spent: number; percentage: number }> = { ...startMap };
      for (const item of list) {
        nextWidthMap[item.categoryId] = {
          barWidth: item.barWidth,
          spent: startMap[item.categoryId].spent,
          percentage: startMap[item.categoryId].percentage
        };
      }
      this.displayMetrics.set(nextWidthMap);

      const durationMs = 850;
      const startTime = performance.now();

      const step = (now: number) => {
        const progress = Math.min((now - startTime) / durationMs, 1);
        const eased = 1 - Math.pow(1 - progress, 3);

        const frameMap: Record<number, { barWidth: number; spent: number; percentage: number }> = {};
        for (const item of list) {
          const from = startMap[item.categoryId];
          frameMap[item.categoryId] = {
            barWidth: item.barWidth,
            spent: from.spent + (item.spent - from.spent) * eased,
            percentage: from.percentage + (item.percentage - from.percentage) * eased
          };
        }
        this.displayMetrics.set(frameMap);

        if (progress < 1) {
          this.tweenRafId = requestAnimationFrame(step);
        } else {
          this.tweenRafId = null;
        }
      };

      this.tweenRafId = requestAnimationFrame(step);
    });

    for (const item of list) {
      this.prevTargets.set(item.categoryId, {
        barWidth: item.barWidth,
        spent: item.spent,
        percentage: item.percentage
      });
    }

    if (changedIds.length > 0) {
      this.arrivalTimerId = setTimeout(() => {
        this.arrivalPulse.update(curr => {
          const next = { ...curr };
          for (const id of changedIds) {
            next[id] = (next[id] || 0) + 1;
          }
          return next;
        });

        if (overBudgetIds.length > 0) {
          const shakes: Record<number, boolean> = {};
          for (const id of overBudgetIds) shakes[id] = true;
          this.shakeAlert.set(shakes);

          this.shakeTimerId = setTimeout(() => {
            this.shakeAlert.set({});
            this.shakeTimerId = null;
          }, 550);
        }
        this.arrivalTimerId = null;
      }, 880);
    }
  }

  ngOnInit() {
    this.loadBudgets();
  }

  loadBudgets() {
    this.transactionService.getBudgets().subscribe({
      next: (res) => this.budgets.set(res),
      error: () => {
        // กรณีโหลดไม่สำเร็จ ให้คงค่าเดิมไว้โดยไม่ขัดขวางการใช้งานหน้าหลัก
      }
    });
  }

  openBudgetModal() {
    const map: Record<number, number | null> = {};
    for (const b of this.budgets()) {
      map[b.categoryId] = b.monthlyLimit;
    }
    this.draftLimits.set(map);
    this.saveError.set(null);
    this.showModal.set(true);
  }

  closeBudgetModal() {
    if (this.isSaving()) return;
    this.showModal.set(false);
    this.saveError.set(null);
  }

  updateDraftLimit(categoryId: number, value: any) {
    const num = value === '' || value === null || value === undefined ? null : Number(value);
    this.draftLimits.update(curr => ({
      ...curr,
      [categoryId]: num !== null && !isNaN(num) ? num : null
    }));
  }

  saveAllBudgets() {
    const currentByCat = new Map<number, number>(
      this.budgets().map(b => [b.categoryId, b.monthlyLimit])
    );
    const drafts = this.draftLimits();
    const payload: BudgetUpsertRequest[] = this.expenseCategories()
      .map(cat => {
        const raw = drafts[cat.categoryID];
        const nextLimit = raw !== null && raw !== undefined && raw > 0 ? raw : 0;
        const prevLimit = currentByCat.get(cat.categoryID) || 0;
        if (nextLimit === prevLimit) return null;
        return {
          categoryId: cat.categoryID,
          monthlyLimit: nextLimit
        };
      })
      .filter((item): item is BudgetUpsertRequest => item !== null);

    if (payload.length === 0) {
      this.showModal.set(false);
      return;
    }

    this.isSaving.set(true);
    this.saveError.set(null);

    this.transactionService.saveBudget(payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showModal.set(false);
        this.loadBudgets();
      },
      error: (err) => {
        this.isSaving.set(false);
        this.saveError.set(err.error?.message || 'ไม่สามารถบันทึกงบประมาณได้ กรุณาลองใหม่');
      }
    });
  }

  onMonthChange(value: string) {
    if (value && /^\d{4}-\d{2}$/.test(value)) {
      this.selectedMonth.set(value);
    }
  }

  shiftMonth(delta: number) {
    const [yearStr, monthStr] = this.selectedMonth().split('-');
    const date = new Date(Number(yearStr), Number(monthStr) - 1 + delta, 1);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    this.selectedMonth.set(`${y}-${m}`);
  }

  private getCurrentYearMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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
