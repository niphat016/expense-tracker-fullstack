import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Transaction } from './transaction.model';
import { ToastService } from './toast.service';
import { ThaiCalendarPickerComponent, formatThaiShortDate } from './thai-calendar-picker.component';

interface AccountSummary {
  accountName: string;
  recordedBalance: number;
  transactionCount: number;
  lastReconciledDate?: string | null;
  lastStatus?: string | null;
}

interface ReconciliationRecord {
  reconciliationId: number;
  accountName: string;
  periodDate: string;
  recordedBalance: number;
  actualBalance: number;
  difference: number;
  status: string;
  adjustmentTransId?: number | null;
  notes?: string | null;
  createdAt: string;
}

interface ReconciliationOverview {
  accounts: AccountSummary[];
  history: ReconciliationRecord[];
}

const ACCOUNT_ALIASES: Record<string, string[]> = {
  'กระเป๋าสตางค์': ['กระเป๋าสตางค์', 'เงินสด'],
  'บัญชีธนาคาร': ['บัญชีธนาคาร', 'โอนจ่าย', 'โอนเงิน', 'PromptPay'],
  'บัตรเครดิต': ['บัตรเครดิต']
};

@Component({
  selector: 'app-reconciliation',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="recn-shell">
      <!-- Account Selector -->
      <div class="recn-card">
        <div class="recn-title">เลือกบัญชีสำหรับกระทบยอด (Reconcile)</div>
        <div class="recn-acc-tabs">
          @for (acc of accounts(); track acc.accountName) {
            <button
              type="button"
              class="recn-acc-btn"
              [class.active]="selectedAccount() === acc.accountName"
              (click)="selectAccount(acc.accountName)">
              <div class="recn-acc-name">{{ acc.accountName }}</div>
              <div class="recn-acc-bal">฿{{ acc.recordedBalance | number:'1.0-2' }}</div>
              <div class="recn-acc-sub">{{ acc.transactionCount }} รายการ</div>
            </button>
          }
        </div>
      </div>

      <!-- Balance Comparison Card -->
      <div class="recn-card">
        <div class="recn-row-2">
          <div class="recn-field">
            <span>ยอดในระบบ (Recorded)</span>
            <div class="recn-readonly-box">฿{{ currentRecordedBalance() | number:'1.2-2' }}</div>
          </div>
          <label class="recn-field">
            <span>ยอดจริงในบัญชี/กระเป๋า (Actual)</span>
            <input type="number" step="0.01" [(ngModel)]="actualBalanceInput" placeholder="0.00" />
          </label>
        </div>

        <div class="recn-row-2">
          <div class="recn-field">
            <span>วันที่กระทบยอด</span>
            <app-thai-calendar-picker
              mode="single"
              [startDate]="periodDate"
              (startDateChange)="periodDate = $event" />
          </div>
          <div class="recn-field">
            <span>ส่วนต่าง (Actual - Recorded)</span>
            <div class="recn-diff-box" [class.matched]="liveDifference() === 0" [class.unmatched]="liveDifference() !== 0">
              {{ liveDifference() === 0 ? 'ตรงกันพอดี ✅ (฿0.00)' : (liveDifference() > 0 ? '+' : '') + '฿' + (liveDifference() | number:'1.2-2') }}
            </div>
          </div>
        </div>

        @if (liveDifference() !== 0) {
          <label class="recn-checkbox">
            <input type="checkbox" [(ngModel)]="createAdjustment" />
            <span>สร้างรายการปรับยอดอัตโนมัติ (฿{{ absDiff() | number:'1.2-2' }}) เพื่อทำให้ยอดตรงกัน</span>
          </label>
        }

        <label class="recn-field">
          <span>หมายเหตุการตรวจสอบ</span>
          <input type="text" [(ngModel)]="notesInput" placeholder="เช่น ตรวจกับ statement ธนาคารแล้ว" maxlength="300" />
        </label>

        <div class="recn-actions">
          <label class="recn-csv-btn">
            <lucide-icon name="upload" [size]="14" [strokeWidth]="2" />
            <span>นำเข้า Statement CSV (ตรวจสอบ)</span>
            <input type="file" accept=".csv" (change)="onStatementCsvSelected($event)" hidden />
          </label>
          <button type="button" class="recn-save-btn" [disabled]="isSaving()" (click)="submitReconciliation()">
            {{ isSaving() ? 'กำลังบันทึก...' : 'บันทึกผลการกระทบยอด' }}
          </button>
        </div>

        @if (csvMatchSummary()) {
          <div class="recn-csv-note">{{ csvMatchSummary() }}</div>
        }
      </div>

      <!-- Transaction Checkmarks -->
      <div class="recn-card">
        <div class="recn-head-between">
          <div class="recn-title">ตรวจสอบรายการของ {{ selectedAccount() }}</div>
          <span class="recn-badge">ติ๊กแล้ว {{ checkedIds().size }} / {{ accountTransactions().length }}</span>
        </div>
        @if (accountTransactions().length === 0) {
          <div class="recn-empty">ยังไม่มีรายการในบัญชีนี้</div>
        } @else {
          <div class="recn-tx-list">
            @for (t of accountTransactions().slice(0, 25); track t.transID) {
              <label class="recn-tx-row" [class.checked]="checkedIds().has(t.transID)">
                <input type="checkbox" [checked]="checkedIds().has(t.transID)" (change)="toggleChecked(t.transID)" />
                <div class="recn-tx-info">
                  <div class="recn-tx-desc">{{ t.description || t.categoryName }}</div>
                  <div class="recn-tx-sub">{{ formatThai(t.transDate) }} • {{ t.categoryName }}</div>
                </div>
                <strong [class.inc]="t.transType === 'INCOME'" [class.exp]="t.transType !== 'INCOME'">
                  {{ t.transType === 'INCOME' ? '+' : '-' }}฿{{ t.amount | number:'1.0-2' }}
                </strong>
              </label>
            }
          </div>
        }
      </div>

      <!-- History -->
      <div class="recn-card">
        <div class="recn-title">ประวัติการกระทบยอด</div>
        @if (history().length === 0) {
          <div class="recn-empty">ยังไม่มีประวัติการกระทบยอด</div>
        } @else {
          <div class="recn-hist-list">
            @for (h of history(); track h.reconciliationId) {
              <div class="recn-hist-row">
                <div>
                  <div class="recn-hist-top">
                    <strong>{{ h.accountName }}</strong>
                    <span class="recn-status" [class.ok]="h.status === 'Matched' || h.status === 'Adjusted'">
                      {{ h.status === 'Matched' ? 'ตรงกัน' : h.status === 'Adjusted' ? 'ปรับยอดแล้ว' : 'ยังไม่ตรง' }}
                    </span>
                  </div>
                  <div class="recn-tx-sub">
                    {{ formatThai(h.periodDate) }} • ระบบ ฿{{ h.recordedBalance | number:'1.0-2' }} vs จริง ฿{{ h.actualBalance | number:'1.0-2' }}
                    (ต่าง {{ h.difference >= 0 ? '+' : '' }}฿{{ h.difference | number:'1.0-2' }})
                  </div>
                </div>
                @if (h.status !== 'Unresolved') {
                  <button type="button" class="recn-reopen-btn" (click)="reopen(h.reconciliationId)">เปิดตรวจใหม่</button>
                }
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .recn-shell { display: flex; flex-direction: column; gap: 12px; color: #F8FAFC; }
    .recn-card { background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.16); border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 10px; }
    .recn-title { font-size: 13.5px; font-weight: 800; }
    .recn-head-between { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .recn-badge { font-size: 11px; color: #34D399; background: rgba(16,185,129,0.15); padding: 3px 8px; border-radius: 999px; font-weight: 700; }
    .recn-acc-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .recn-acc-btn { text-align: left; padding: 9px 8px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.18); background: rgba(30,41,59,0.65); color: #E2E8F0; cursor: pointer; }
    .recn-acc-btn.active { border-color: #10B981; background: rgba(16,185,129,0.18); }
    .recn-acc-name { font-size: 11.5px; font-weight: 700; }
    .recn-acc-bal { font-size: 13px; font-weight: 800; color: #34D399; margin-top: 2px; }
    .recn-acc-sub { font-size: 10px; color: #94A3B8; }
    .recn-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .recn-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: #CBD5E1; }
    .recn-field input { background: #1E293B; border: 1px solid rgba(148,163,184,0.25); color: #F8FAFC; border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .recn-readonly-box { background: rgba(30,41,59,0.75); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 8px 10px; font-size: 13px; font-weight: 700; color: #E2E8F0; }
    .recn-diff-box { border-radius: 10px; padding: 8px 10px; font-size: 12.5px; font-weight: 800; }
    .recn-diff-box.matched { background: rgba(16,185,129,0.18); color: #34D399; border: 1px solid rgba(52,211,153,0.35); }
    .recn-diff-box.unmatched { background: rgba(244,63,94,0.18); color: #FDA4AF; border: 1px solid rgba(244,63,94,0.35); }
    .recn-checkbox { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #FDE68A; }
    .recn-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .recn-csv-btn { display: inline-flex; align-items: center; gap: 5px; padding: 9px 11px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.75); color: #E2E8F0; font-size: 11.5px; font-weight: 600; cursor: pointer; }
    .recn-save-btn { flex: 1; min-width: 150px; padding: 10px 14px; border-radius: 10px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-size: 12.5px; font-weight: 700; cursor: pointer; }
    .recn-csv-note { font-size: 11.5px; color: #6EE7B7; background: rgba(16,185,129,0.12); padding: 7px 10px; border-radius: 8px; }
    .recn-tx-list, .recn-hist-list { display: flex; flex-direction: column; gap: 7px; }
    .recn-tx-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: rgba(30,41,59,0.6); border: 1px solid rgba(148,163,184,0.14); cursor: pointer; }
    .recn-tx-row.checked { border-color: rgba(52,211,153,0.45); background: rgba(16,185,129,0.1); }
    .recn-tx-info { flex: 1; min-width: 0; }
    .recn-tx-desc { font-size: 12.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .recn-tx-sub { font-size: 10.5px; color: #94A3B8; }
    .inc { color: #34D399; }
    .exp { color: #FB7185; }
    .recn-hist-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 10px; background: rgba(30,41,59,0.55); border: 1px solid rgba(148,163,184,0.14); }
    .recn-hist-top { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
    .recn-status { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: rgba(245,158,11,0.2); color: #FBBF24; font-weight: 700; }
    .recn-status.ok { background: rgba(16,185,129,0.2); color: #34D399; }
    .recn-reopen-btn { border: 1px solid rgba(148,163,184,0.28); background: rgba(15,23,42,0.8); color: #E2E8F0; border-radius: 8px; padding: 5px 8px; font-size: 11px; cursor: pointer; white-space: nowrap; }
    .recn-empty { font-size: 12px; color: #94A3B8; text-align: center; padding: 12px; }
  `]
})
export class ReconciliationComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  @Input() transactions: Transaction[] = [];
  @Output() transactionsChanged = new EventEmitter<void>();

  accounts = signal<AccountSummary[]>([]);
  history = signal<ReconciliationRecord[]>([]);
  selectedAccount = signal<string>('กระเป๋าสตางค์');
  periodDate = new Date().toISOString().slice(0, 10);
  actualBalanceInput = 0;
  createAdjustment = false;
  notesInput = '';
  isSaving = signal<boolean>(false);
  checkedIds = signal<Set<number>>(new Set());
  csvMatchSummary = signal<string | null>(null);

  currentRecordedBalance = computed(() => {
    return this.accounts().find(a => a.accountName === this.selectedAccount())?.recordedBalance ?? 0;
  });

  liveDifference = computed(() => {
    const actual = Number(this.actualBalanceInput || 0);
    return Math.round((actual - this.currentRecordedBalance()) * 100) / 100;
  });

  absDiff = computed(() => Math.abs(this.liveDifference()));

  accountTransactions = computed(() => {
    const aliases = ACCOUNT_ALIASES[this.selectedAccount()] || [this.selectedAccount()];
    return (this.transactions || []).filter(t => aliases.includes(t.paymentMethod || 'เงินสด'));
  });

  ngOnInit(): void {
    this.loadOverview();
  }

  loadOverview(): void {
    this.http.get<ReconciliationOverview>(`${environment.apiUrl}/Reconciliation`).subscribe({
      next: (res) => {
        this.accounts.set(res.accounts || []);
        this.history.set(res.history || []);
        const current = (res.accounts || []).find(a => a.accountName === this.selectedAccount());
        if (current) {
          this.actualBalanceInput = current.recordedBalance;
        }
      },
      error: () => this.toast.show('ไม่สามารถโหลดข้อมูลกระทบยอดได้', 'info')
    });
  }

  selectAccount(name: string): void {
    this.selectedAccount.set(name);
    const acc = this.accounts().find(a => a.accountName === name);
    this.actualBalanceInput = acc?.recordedBalance ?? 0;
    this.checkedIds.set(new Set());
    this.csvMatchSummary.set(null);
  }

  toggleChecked(transId: number): void {
    const next = new Set(this.checkedIds());
    if (next.has(transId)) next.delete(transId);
    else next.add(transId);
    this.checkedIds.set(next);
  }

  onStatementCsvSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
      const nextChecked = new Set(this.checkedIds());
      let matchedCount = 0;
      for (const line of lines.slice(1)) {
        const nums = line.match(/-?\d+(\.\d+)?/g);
        if (!nums) continue;
        const amounts = nums.map(n => Math.abs(parseFloat(n))).filter(n => !isNaN(n) && n > 0);
        for (const tx of this.accountTransactions()) {
          if (amounts.some(a => Math.abs(a - tx.amount) < 0.01)) {
            if (!nextChecked.has(tx.transID)) matchedCount++;
            nextChecked.add(tx.transID);
          }
        }
      }
      this.checkedIds.set(nextChecked);
      this.csvMatchSummary.set(`อ่าน Statement ${Math.max(0, lines.length - 1)} แถว • จับคู่รายการอัตโนมัติ ${matchedCount} รายการ`);
    };
    reader.readAsText(file, 'utf-8');
  }

  submitReconciliation(): void {
    this.isSaving.set(true);
    const payload = {
      accountName: this.selectedAccount(),
      periodDate: this.periodDate,
      actualBalance: Number(this.actualBalanceInput || 0),
      checkedTransactionIds: Array.from(this.checkedIds()),
      createAdjustmentTransaction: this.liveDifference() !== 0 && this.createAdjustment,
      notes: this.notesInput?.trim() || null
    };
    this.http.post(`${environment.apiUrl}/Reconciliation`, payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.notesInput = '';
        this.createAdjustment = false;
        this.toast.show('บันทึกผลการกระทบยอดเรียบร้อยแล้ว', 'success');
        this.loadOverview();
        if (payload.createAdjustmentTransaction) {
          this.transactionsChanged.emit();
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        this.toast.show(err?.error?.message || 'บันทึกผลการกระทบยอดไม่สำเร็จ', 'info');
      }
    });
  }

  reopen(id: number): void {
    this.http.post(`${environment.apiUrl}/Reconciliation/${id}/reopen`, {}).subscribe({
      next: () => {
        this.toast.show('เปิดตรวจสอบรายการใหม่อีกครั้งแล้ว', 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('ไม่สามารถเปิดตรวจสอบใหม่ได้', 'info')
    });
  }

  formatThai(iso: string): string {
    return formatThaiShortDate(iso);
  }
}
