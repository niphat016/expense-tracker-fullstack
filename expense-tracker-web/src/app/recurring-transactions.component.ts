import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { ToastService } from './toast.service';
import { ThaiCalendarPickerComponent } from './thai-calendar-picker.component';

export interface RecurringRule {
  recurringId: number;
  userId: number;
  title: string;
  transType: 'Expense' | 'Income';
  amount: number;
  categoryId: number;
  categoryName: string;
  paymentMethod: string;
  frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom';
  intervalValue: number;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
  startDate: string;
  endDate?: string | null;
  nextRunDate: string;
  lastRunDate?: string | null;
  autoCreateTransaction: boolean;
  isActive: boolean;
  notes?: string | null;
}

export interface RecurringOccurrence {
  occurrenceId: number;
  recurringId: number;
  title: string;
  scheduledDate: string;
  status: string;
  createdTransId?: number | null;
  amount: number;
  transType: 'Expense' | 'Income';
  categoryName: string;
  processedAt: string;
}

export interface RecurringOverview {
  rules: RecurringRule[];
  recentOccurrences: RecurringOccurrence[];
  upcoming: RecurringRule[];
}

@Component({
  selector: 'app-recurring-transactions',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="rec-shell">
      <!-- Summary KPI Strip -->
      <div class="rec-kpi-grid">
        <div class="rec-kpi-card">
          <div class="rec-kpi-label">รายการที่เปิดใช้งาน</div>
          <div class="rec-kpi-val">{{ activeCount() }} รายการ</div>
        </div>
        <div class="rec-kpi-card">
          <div class="rec-kpi-label">ยอดรายจ่ายประจำ/เดือน (ประมาณ)</div>
          <div class="rec-kpi-val expense">฿{{ monthlyExpenseEstimate() | number:'1.0-0' }}</div>
        </div>
      </div>

      <!-- Action Bar -->
      <div class="rec-actions-bar">
        <button type="button" class="rec-btn-primary" (click)="openCreateModal()">
          <lucide-icon name="plus" [size]="16" [strokeWidth]="2.4" />
          <span>เพิ่มรายการประจำ</span>
        </button>
        <button type="button" class="rec-btn-secondary" [disabled]="isProcessing()" (click)="processDueNow()">
          <lucide-icon name="refresh-cw" [size]="15" [strokeWidth]="2.2" />
          <span>{{ isProcessing() ? 'กำลังตรวจสอบ...' : 'ตรวจสอบครบกำหนด' }}</span>
        </button>
      </div>

      <!-- Filter Tabs -->
      <div class="rec-tabs">
        <button type="button" [class.active]="viewTab() === 'rules'" (click)="viewTab.set('rules')">
          กฎทั้งหมด ({{ rules().length }})
        </button>
        <button type="button" [class.active]="viewTab() === 'upcoming'" (click)="viewTab.set('upcoming')">
          ใกล้ถึงกำหนด 7 วัน ({{ upcoming().length }})
        </button>
        <button type="button" [class.active]="viewTab() === 'history'" (click)="viewTab.set('history')">
          ประวัติ ({{ occurrences().length }})
        </button>
      </div>

      @if (isLoading()) {
        <div class="rec-empty">กำลังโหลดข้อมูลรายการประจำ...</div>
      } @else if (viewTab() === 'rules') {
        @if (rules().length === 0) {
          <div class="rec-empty">
            <div style="font-size: 28px; margin-bottom: 8px;">🔁</div>
            <div style="font-weight: 700; color: #E2E8F0;">ยังไม่มีรายการประจำ</div>
            <div style="font-size: 12px; color: #94A3B8; margin-top: 4px;">
              เพิ่มค่าเช่า ค่าน้ำ ค่าไฟ เงินเดือน หรือค่าสมัครรายเดือนเพื่อให้ระบบบันทึกให้อัตโนมัติ
            </div>
          </div>
        } @else {
          <div class="rec-list">
            @for (r of rules(); track r.recurringId) {
              <div class="rec-card" [class.paused]="!r.isActive">
                <div class="rec-card-top">
                  <div>
                    <div class="rec-title-row">
                      <span class="rec-title">{{ r.title }}</span>
                      <span class="rec-status-badge" [class.active]="r.isActive" [class.paused]="!r.isActive">
                        {{ r.isActive ? 'ทำงานอยู่' : 'หยุดชั่วคราว' }}
                      </span>
                    </div>
                    <div class="rec-meta">
                      <span>{{ r.categoryName }}</span>
                      <span>•</span>
                      <span>{{ r.paymentMethod }}</span>
                      <span>•</span>
                      <span>{{ formatFrequency(r) }}</span>
                    </div>
                  </div>
                  <div class="rec-amount" [class.income]="r.transType === 'Income'" [class.expense]="r.transType === 'Expense'">
                    {{ r.transType === 'Income' ? '+' : '-' }}฿{{ r.amount | number:'1.0-2' }}
                  </div>
                </div>

                <div class="rec-dates-row">
                  <span>รอบถัดไป: <strong>{{ formatThaiDate(r.nextRunDate) }}</strong></span>
                  @if (r.lastRunDate) {
                    <span>ล่าสุด: {{ formatThaiDate(r.lastRunDate) }}</span>
                  }
                </div>

                <div class="rec-card-actions">
                  <button type="button" class="rec-mini-btn" (click)="toggleRule(r)">
                    {{ r.isActive ? '⏸ หยุดชั่วคราว' : '▶ เปิดใช้งาน' }}
                  </button>
                  <button type="button" class="rec-mini-btn" [disabled]="!r.isActive" (click)="skipRule(r)">
                    ⏭ ข้ามรอบถัดไป
                  </button>
                  <button type="button" class="rec-mini-btn" (click)="openEditModal(r)">
                    ✏️ แก้ไข
                  </button>
                  <button type="button" class="rec-mini-btn danger" (click)="deleteRule(r)">
                    🗑️ ลบ
                  </button>
                </div>
              </div>
            }
          </div>
        }
      } @else if (viewTab() === 'upcoming') {
        @if (upcoming().length === 0) {
          <div class="rec-empty">ไม่มีรายการประจำที่ครบกำหนดใน 7 วันข้างหน้า</div>
        } @else {
          <div class="rec-list">
            @for (u of upcoming(); track u.recurringId) {
              <div class="rec-card">
                <div class="rec-card-top">
                  <div>
                    <div class="rec-title">{{ u.title }}</div>
                    <div class="rec-meta">ครบกำหนด {{ formatThaiDate(u.nextRunDate) }} • {{ u.categoryName }}</div>
                  </div>
                  <div class="rec-amount" [class.income]="u.transType === 'Income'" [class.expense]="u.transType === 'Expense'">
                    {{ u.transType === 'Income' ? '+' : '-' }}฿{{ u.amount | number:'1.0-2' }}
                  </div>
                </div>
              </div>
            }
          </div>
        }
      } @else {
        @if (occurrences().length === 0) {
          <div class="rec-empty">ยังไม่มีประวัติการสร้างรายการอัตโนมัติ</div>
        } @else {
          <div class="rec-list">
            @for (o of occurrences(); track o.occurrenceId) {
              <div class="rec-card">
                <div class="rec-card-top">
                  <div>
                    <div class="rec-title">{{ o.title }}</div>
                    <div class="rec-meta">
                      {{ formatThaiDate(o.scheduledDate) }} • {{ o.categoryName }} •
                      <span [style.color]="o.status === 'Created' ? '#34D399' : '#FBBF24'">
                        {{ o.status === 'Created' ? 'สร้างรายการแล้ว' : o.status === 'Skipped' ? 'ข้ามรอบนี้' : 'รอดำเนินการ' }}
                      </span>
                    </div>
                  </div>
                  <div class="rec-amount" [class.income]="o.transType === 'Income'" [class.expense]="o.transType === 'Expense'">
                    {{ o.transType === 'Income' ? '+' : '-' }}฿{{ o.amount | number:'1.0-2' }}
                  </div>
                </div>
              </div>
            }
          </div>
        }
      }

      <!-- Create/Edit Modal -->
      @if (showModal()) {
        <div class="rec-modal-backdrop" (click)="closeModal()">
          <div class="rec-modal" (click)="$event.stopPropagation()">
            <div class="rec-modal-head">
              <h3>{{ editingId() ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำใหม่' }}</h3>
              <button type="button" class="rec-close-btn" (click)="closeModal()">✕</button>
            </div>

            <div class="rec-form">
              <div class="rec-type-switch">
                <button type="button" [class.active-exp]="form.transType === 'Expense'" (click)="form.transType = 'Expense'">รายจ่าย</button>
                <button type="button" [class.active-inc]="form.transType === 'Income'" (click)="form.transType = 'Income'">รายรับ</button>
              </div>

              <label class="rec-field">
                <span>ชื่อรายการ</span>
                <input type="text" [(ngModel)]="form.title" placeholder="เช่น ค่าเช่าห้อง, เงินเดือน, เน็ตบ้าน" maxlength="120" />
              </label>

              <div class="rec-row-2">
                <label class="rec-field">
                  <span>จำนวนเงิน (บาท)</span>
                  <input type="number" [(ngModel)]="form.amount" min="1" step="0.01" placeholder="0.00" />
                </label>
                <label class="rec-field">
                  <span>หมวดหมู่</span>
                  <select [(ngModel)]="form.categoryId">
                    @for (c of filteredCategories(); track c.categoryID) {
                      <option [ngValue]="c.categoryID">{{ c.categoryName }}</option>
                    }
                  </select>
                </label>
              </div>

              <div class="rec-row-2">
                <label class="rec-field">
                  <span>ช่องทางชำระเงิน</span>
                  <select [(ngModel)]="form.paymentMethod">
                    <option value="โอนเงิน">โอนเงิน</option>
                    <option value="เงินสด">เงินสด</option>
                    <option value="บัตรเครดิต">บัตรเครดิต</option>
                    <option value="PromptPay">PromptPay</option>
                  </select>
                </label>
                <label class="rec-field">
                  <span>ความถี่</span>
                  <select [(ngModel)]="form.frequency">
                    <option value="Daily">รายวัน (Daily)</option>
                    <option value="Weekly">รายสัปดาห์ (Weekly)</option>
                    <option value="Monthly">รายเดือน (Monthly)</option>
                    <option value="Yearly">รายปี (Yearly)</option>
                    <option value="Custom">ทุกๆ N วัน (Custom)</option>
                  </select>
                </label>
              </div>

              @if (form.frequency === 'Custom') {
                <label class="rec-field">
                  <span>ทำซ้ำทุกๆ (วัน)</span>
                  <input type="number" [(ngModel)]="form.intervalValue" min="1" max="365" />
                </label>
              }

              <div class="rec-row-2">
                <div class="rec-field">
                  <span>วันเริ่มต้น</span>
                  <app-thai-calendar-picker
                    mode="single"
                    [startDate]="form.startDate"
                    (startDateChange)="form.startDate = $event"
                  />
                </div>
                <div class="rec-field">
                  <span>วันสิ้นสุด (ไม่บังคับ)</span>
                  <app-thai-calendar-picker
                    mode="single"
                    [startDate]="form.endDate"
                    (startDateChange)="form.endDate = $event"
                  />
                </div>
              </div>

              <label class="rec-checkbox">
                <input type="checkbox" [(ngModel)]="form.autoCreateTransaction" />
                <span>สร้างธุรกรรมให้อัตโนมัติเมื่อถึงกำหนด</span>
              </label>

              <label class="rec-field">
                <span>หมายเหตุ (ไม่บังคับ)</span>
                <input type="text" [(ngModel)]="form.notes" placeholder="รายละเอียดเพิ่มเติม" maxlength="300" />
              </label>

              <div class="rec-modal-foot">
                <button type="button" class="rec-btn-secondary" (click)="closeModal()">ยกเลิก</button>
                <button type="button" class="rec-btn-primary" [disabled]="isSaving()" (click)="saveRule()">
                  {{ isSaving() ? 'กำลังบันทึก...' : 'บันทึก' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .rec-shell { display: flex; flex-direction: column; gap: 14px; color: #F8FAFC; }
    .rec-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .rec-kpi-card {
      background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(52, 211, 153, 0.2);
      border-radius: 16px; padding: 12px 14px;
    }
    .rec-kpi-label { font-size: 11px; color: #94A3B8; margin-bottom: 4px; }
    .rec-kpi-val { font-size: 17px; font-weight: 800; color: #F8FAFC; }
    .rec-kpi-val.expense { color: #FB7185; }
    .rec-actions-bar { display: flex; gap: 8px; flex-wrap: wrap; }
    .rec-btn-primary {
      flex: 1; min-width: 140px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 10px 14px; border-radius: 12px; border: none; font-weight: 700; font-size: 13px;
      background: linear-gradient(135deg, #10B981, #059669); color: #fff; cursor: pointer;
    }
    .rec-btn-secondary {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 10px 14px; border-radius: 12px; border: 1px solid rgba(148, 163, 184, 0.25);
      background: rgba(30, 41, 59, 0.8); color: #E2E8F0; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .rec-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; background: rgba(15, 23, 42, 0.65); padding: 4px; border-radius: 12px; }
    .rec-tabs button {
      border: none; background: transparent; color: #94A3B8; padding: 8px 6px; border-radius: 9px;
      font-size: 11px; font-weight: 600; cursor: pointer;
    }
    .rec-tabs button.active { background: linear-gradient(135deg, #10B981, #059669); color: #FFFFFF; font-weight: 700; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25); }
    .rec-list { display: flex; flex-direction: column; gap: 10px; }
    .rec-card {
      background: rgba(15, 23, 42, 0.78); border: 1px solid rgba(148, 163, 184, 0.16);
      border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 8px;
    }
    .rec-card.paused { opacity: 0.72; }
    .rec-card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .rec-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .rec-title { font-size: 14px; font-weight: 700; color: #F8FAFC; }
    .rec-status-badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; }
    .rec-status-badge.active { background: rgba(16, 185, 129, 0.18); color: #34D399; }
    .rec-status-badge.paused { background: rgba(245, 158, 11, 0.18); color: #FBBF24; }
    .rec-meta { font-size: 11px; color: #94A3B8; display: flex; gap: 5px; flex-wrap: wrap; margin-top: 3px; }
    .rec-amount { font-size: 15px; font-weight: 800; white-space: nowrap; }
    .rec-amount.income { color: #34D399; }
    .rec-amount.expense { color: #FB7185; }
    .rec-dates-row { display: flex; justify-content: space-between; font-size: 11px; color: #CBD5E1; flex-wrap: wrap; gap: 6px; }
    .rec-card-actions { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(148, 163, 184, 0.12); }
    .rec-mini-btn {
      border: 1px solid rgba(148, 163, 184, 0.22); background: rgba(30, 41, 59, 0.7);
      color: #E2E8F0; border-radius: 8px; padding: 5px 9px; font-size: 11px; cursor: pointer;
    }
    .rec-mini-btn.danger { color: #FDA4AF; border-color: rgba(244, 63, 94, 0.35); }
    .rec-mini-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .rec-empty {
      text-align: center; padding: 28px 16px; background: rgba(15, 23, 42, 0.6);
      border-radius: 16px; border: 1px dashed rgba(148, 163, 184, 0.25); font-size: 13px; color: #94A3B8;
    }
    .rec-modal-backdrop {
      position: fixed; inset: 0; background: rgba(2, 6, 23, 0.78); z-index: 1000;
      display: flex; align-items: center; justify-content: center; padding: 14px;
    }
    .rec-modal {
      width: 100%; max-width: 440px; max-height: 90vh; overflow-y: auto;
      background: #0F172A; border: 1px solid rgba(52, 211, 153, 0.25); border-radius: 20px; padding: 16px;
    }
    .rec-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .rec-modal-head h3 { margin: 0; font-size: 16px; font-weight: 800; }
    .rec-close-btn { border: none; background: rgba(30, 41, 59, 0.9); color: #CBD5E1; width: 30px; height: 30px; border-radius: 8px; cursor: pointer; }
    .rec-form { display: flex; flex-direction: column; gap: 10px; }
    .rec-type-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rec-type-switch button { padding: 8px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.2); background: rgba(30,41,59,0.6); color: #94A3B8; font-weight: 700; cursor: pointer; }
    .rec-type-switch button.active-exp { background: rgba(244, 63, 94, 0.2); border-color: #FB7185; color: #FDA4AF; }
    .rec-type-switch button.active-inc { background: rgba(16, 185, 129, 0.2); border-color: #34D399; color: #6EE7B7; }
    .rec-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .rec-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: #CBD5E1; }
    .rec-field input, .rec-field select {
      background: #1E293B; border: 1px solid rgba(148, 163, 184, 0.25); color: #F8FAFC;
      border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box;
    }
    .rec-checkbox { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #E2E8F0; }
    .rec-modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
  `]
})
export class RecurringTransactionsComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private apiUrl = `${environment.apiUrl}/Recurring`;

  @Input() categories: Category[] = [];
  @Output() transactionsChanged = new EventEmitter<void>();
  @Output() upcomingChanged = new EventEmitter<RecurringRule[]>();

  rules = signal<RecurringRule[]>([]);
  occurrences = signal<RecurringOccurrence[]>([]);
  upcoming = signal<RecurringRule[]>([]);
  viewTab = signal<'rules' | 'upcoming' | 'history'>('rules');
  isLoading = signal<boolean>(false);
  isProcessing = signal<boolean>(false);
  isSaving = signal<boolean>(false);
  showModal = signal<boolean>(false);
  editingId = signal<number | null>(null);

  activeCount = computed(() => this.rules().filter(r => r.isActive).length);
  monthlyExpenseEstimate = computed(() => {
    return this.rules()
      .filter(r => r.isActive && r.transType === 'Expense')
      .reduce((sum, r) => {
        const mult =
          r.frequency === 'Daily' ? 30 / Math.max(1, r.intervalValue) :
          r.frequency === 'Weekly' ? 4.33 / Math.max(1, r.intervalValue) :
          r.frequency === 'Monthly' ? 1 / Math.max(1, r.intervalValue) :
          r.frequency === 'Yearly' ? 1 / (12 * Math.max(1, r.intervalValue)) :
          30 / Math.max(1, r.intervalValue);
        return sum + r.amount * mult;
      }, 0);
  });

  form = this.createEmptyForm();

  filteredCategories = computed(() => {
    const list = this.categories || [];
    const matching = list.filter(c => !c.transType || c.transType === this.form.transType);
    return matching.length > 0 ? matching : list;
  });

  ngOnInit(): void {
    this.loadOverview();
  }

  private createEmptyForm() {
    const today = new Date().toISOString().slice(0, 10);
    return {
      title: '',
      transType: 'Expense' as 'Expense' | 'Income',
      amount: 0,
      categoryId: this.categories[0]?.categoryID || 1,
      paymentMethod: 'โอนเงิน',
      frequency: 'Monthly' as 'Daily' | 'Weekly' | 'Monthly' | 'Yearly' | 'Custom',
      intervalValue: 1,
      startDate: today,
      endDate: '',
      autoCreateTransaction: true,
      isActive: true,
      notes: ''
    };
  }

  loadOverview(): void {
    this.isLoading.set(true);
    this.http.get<RecurringOverview>(this.apiUrl).subscribe({
      next: (res) => {
        this.rules.set(res.rules || []);
        this.occurrences.set(res.recentOccurrences || []);
        this.upcoming.set(res.upcoming || []);
        this.upcomingChanged.emit(res.upcoming || []);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.show('ไม่สามารถโหลดรายการประจำได้', 'info');
      }
    });
  }

  processDueNow(): void {
    this.isProcessing.set(true);
    this.http.post<{ processedCount: number; createdCount: number }>(`${this.apiUrl}/process-due`, {}).subscribe({
      next: (res) => {
        this.isProcessing.set(false);
        if (res.createdCount > 0) {
          this.toast.show(`สร้างรายการประจำที่ถึงกำหนด ${res.createdCount} รายการแล้ว`, 'success');
          this.transactionsChanged.emit();
        } else {
          this.toast.show('ยังไม่มีรายการประจำที่ถึงกำหนดเพิ่มเติม', 'info');
        }
        this.loadOverview();
      },
      error: () => {
        this.isProcessing.set(false);
        this.toast.show('ตรวจสอบรายการที่ถึงกำหนดไม่สำเร็จ', 'info');
      }
    });
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.form = this.createEmptyForm();
    if (this.filteredCategories().length > 0) {
      this.form.categoryId = this.filteredCategories()[0].categoryID;
    }
    this.showModal.set(true);
  }

  openEditModal(r: RecurringRule): void {
    this.editingId.set(r.recurringId);
    this.form = {
      title: r.title,
      transType: r.transType,
      amount: r.amount,
      categoryId: r.categoryId,
      paymentMethod: r.paymentMethod,
      frequency: r.frequency,
      intervalValue: r.intervalValue || 1,
      startDate: r.startDate,
      endDate: r.endDate || '',
      autoCreateTransaction: r.autoCreateTransaction,
      isActive: r.isActive,
      notes: r.notes || ''
    };
    this.showModal.set(true);
  }

  closeModal(): void {
    this.showModal.set(false);
  }

  saveRule(): void {
    if (!this.form.title.trim()) {
      this.toast.show('กรุณากรอกชื่อรายการประจำ', 'info');
      return;
    }
    if (!this.form.amount || this.form.amount <= 0) {
      this.toast.show('กรุณากรอกจำนวนเงินมากกว่า 0', 'info');
      return;
    }
    this.isSaving.set(true);
    const payload = {
      title: this.form.title.trim(),
      transType: this.form.transType,
      amount: Number(this.form.amount),
      categoryId: Number(this.form.categoryId),
      paymentMethod: this.form.paymentMethod,
      frequency: this.form.frequency,
      intervalValue: this.form.frequency === 'Custom' ? Math.max(1, Number(this.form.intervalValue || 1)) : 1,
      startDate: this.form.startDate,
      endDate: this.form.endDate ? this.form.endDate : null,
      autoCreateTransaction: this.form.autoCreateTransaction,
      isActive: this.form.isActive,
      notes: this.form.notes?.trim() || null
    };

    const id = this.editingId();
    const req$ = id
      ? this.http.put(`${this.apiUrl}/${id}`, payload)
      : this.http.post(this.apiUrl, payload);

    req$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showModal.set(false);
        this.toast.show(id ? 'อัปเดตรายการประจำแล้ว' : 'เพิ่มรายการประจำแล้ว', 'success');
        this.loadOverview();
      },
      error: (err) => {
        this.isSaving.set(false);
        this.toast.show(err?.error?.message || 'บันทึกรายการประจำไม่สำเร็จ', 'info');
      }
    });
  }

  toggleRule(r: RecurringRule): void {
    this.http.patch(`${this.apiUrl}/${r.recurringId}/toggle`, { isActive: !r.isActive }).subscribe({
      next: () => {
        this.toast.show(!r.isActive ? 'เปิดใช้งานรายการประจำแล้ว' : 'หยุดชั่วคราวแล้ว', 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('เปลี่ยนสถานะไม่สำเร็จ', 'info')
    });
  }

  skipRule(r: RecurringRule): void {
    this.http.post(`${this.apiUrl}/${r.recurringId}/skip`, {}).subscribe({
      next: () => {
        this.toast.show(`ข้ามรอบวันที่ ${this.formatThaiDate(r.nextRunDate)} แล้ว`, 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('ไม่สามารถข้ามรอบถัดไปได้', 'info')
    });
  }

  deleteRule(r: RecurringRule): void {
    this.http.delete(`${this.apiUrl}/${r.recurringId}`).subscribe({
      next: () => {
        this.toast.show('ลบกฎรายการประจำแล้ว (ธุรกรรมเดิมยังอยู่ครบ)', 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('ลบรายการประจำไม่สำเร็จ', 'info')
    });
  }

  formatFrequency(r: RecurringRule): string {
    switch (r.frequency) {
      case 'Daily': return 'ทุกวัน';
      case 'Weekly': return 'ทุกสัปดาห์';
      case 'Monthly': return 'ทุกเดือน';
      case 'Yearly': return 'ทุกปี';
      default: return `ทุก ${r.intervalValue} วัน`;
    }
  }

  formatThaiDate(iso?: string | null): string {
    if (!iso) return '-';
    const parts = iso.slice(0, 10).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return iso;
    const [y, m, d] = parts;
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return `${d} ${months[m - 1] || ''} ${y + 543}`;
  }
}
