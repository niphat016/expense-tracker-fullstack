import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { TransactionService } from './transaction.service';
import { Budget, Category, Transaction } from './transaction.model';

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
}

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

@Component({
  selector: 'app-budget-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="budget-card">
      <div class="budget-card-header">
        <div>
          <h3 class="budget-title">🎯 งบประมาณเดือนนี้</h3>
          <div class="budget-subtitle">{{ selectedMonthLabel() }}</div>
        </div>

        <div class="budget-header-actions">
          <div class="month-picker-bar compact">
            <button type="button" (click)="shiftMonth(-1)" class="month-nav-btn" aria-label="เดือนก่อนหน้า">‹</button>
            <input
              type="month"
              [ngModel]="selectedMonth()"
              (ngModelChange)="onMonthChange($event)"
              class="month-input"
              aria-label="เลือกเดือนงบประมาณ"
            />
            <button type="button" (click)="shiftMonth(1)" class="month-nav-btn" aria-label="เดือนถัดไป">›</button>
          </div>

          <button type="button" (click)="openBudgetModal()" class="btn-budget-config">
            ⚙️ ตั้งงบประมาณ
          </button>
        </div>
      </div>

      @if (budgetProgressList().length > 0) {
        <div class="budget-list">
          @for (item of budgetProgressList(); track item.categoryId) {
            <div class="budget-item">
              <div class="budget-item-top">
                <div class="budget-cat-name">
                  <span>{{ item.categoryName }}</span>
                  <span class="budget-status-pill" [ngClass]="item.status">
                    {{ item.statusLabel }}
                  </span>
                </div>
                <div class="budget-pct-text" [ngClass]="item.status">
                  {{ item.percentage | number:'1.0-1' }}%
                </div>
              </div>

              <div class="budget-bar-track">
                <div
                  class="budget-bar-fill"
                  [ngClass]="item.status"
                  [style.width.%]="item.barWidth">
                </div>
              </div>

              <div class="budget-item-meta">
                <span>
                  ใช้ไป <strong>{{ item.spent | number:'1.2-2' }}</strong> / {{ item.monthlyLimit | number:'1.2-2' }} ฿
                </span>
                <span [class.over-text]="item.remaining < 0">
                  @if (item.remaining >= 0) {
                    (คงเหลือ {{ item.remaining | number:'1.2-2' }} ฿)
                  } @else {
                    (เกินงบ {{ (item.remaining * -1) | number:'1.2-2' }} ฿)
                  }
                </span>
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="budget-empty">
          ยังไม่ได้ตั้งงบประมาณรายเดือน — กด <strong>"⚙️ ตั้งงบประมาณ"</strong> เพื่อกำหนดวงเงินแต่ละหมวดหมู่
        </div>
      }
    </section>

    <!-- Modal ตั้งงบประมาณรายเดือน -->
    @if (showModal()) {
      <div class="sheet-backdrop" (click)="closeBudgetModal()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3>⚙️ ตั้งงบประมาณรายเดือน</h3>
            <button type="button" (click)="closeBudgetModal()" class="sheet-close" aria-label="ปิด">✕</button>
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
            <div class="slip-status error" style="margin-top: 12px; margin-bottom: 0;">
              ⚠️ {{ saveError() }}
            </div>
          }

          <div class="sheet-actions" style="margin-top: 16px;">
            <button type="button" (click)="closeBudgetModal()" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="saveAllBudgets()" [disabled]="isSaving()" class="btn btn-primary">
              {{ isSaving() ? 'กำลังบันทึก...' : '💾 บันทึกงบประมาณ' }}
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class BudgetTrackerComponent implements OnInit {
  private transactionService = inject(TransactionService);

  transactions = input<Transaction[]>([]);
  categories = input<Category[]>([]);

  budgets = signal<Budget[]>([]);
  selectedMonth = signal<string>(this.getCurrentYearMonth());

  showModal = signal<boolean>(false);
  draftLimits = signal<Record<number, number | null>>({});
  isSaving = signal<boolean>(false);
  saveError = signal<string | null>(null);

  selectedMonthLabel = computed(() => this.formatThaiMonth(this.selectedMonth()));

  expenseCategories = computed(() =>
    this.categories().filter(c => c.transType === 'EXPENSE')
  );

  budgetProgressList = computed<BudgetProgressItem[]>(() => {
    const monthPrefix = this.selectedMonth();
    const spentByCategory = new Map<number, number>();

    for (const t of this.transactions()) {
      if (t.transType !== 'EXPENSE') continue;
      if (!(t.transDate || '').startsWith(monthPrefix)) continue;
      spentByCategory.set(t.categoryID, (spentByCategory.get(t.categoryID) || 0) + t.amount);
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
        if (percentage > 100) {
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
          statusLabel
        };
      });
  });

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
    const requests = this.expenseCategories()
      .map(cat => {
        const raw = drafts[cat.categoryID];
        const nextLimit = raw !== null && raw !== undefined && raw > 0 ? raw : 0;
        const prevLimit = currentByCat.get(cat.categoryID) || 0;
        if (nextLimit === prevLimit) return null;
        return this.transactionService.saveBudget({
          categoryId: cat.categoryID,
          monthlyLimit: nextLimit
        });
      })
      .filter((req): req is NonNullable<typeof req> => req !== null);

    if (requests.length === 0) {
      this.showModal.set(false);
      return;
    }

    this.isSaving.set(true);
    this.saveError.set(null);

    (requests.length > 0 ? forkJoin(requests) : of([])).subscribe({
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
