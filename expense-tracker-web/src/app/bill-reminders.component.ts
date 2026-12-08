import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { ToastService } from './toast.service';
import { ThaiCalendarPickerComponent, formatThaiShortDate } from './thai-calendar-picker.component';

export interface BillItem {
  billId: number;
  source: 'Custom' | 'Recurring' | 'Subscription';
  title: string;
  amount: number;
  categoryId: number;
  categoryName: string;
  dueDate: string;
  status: string;
  dueState: 'Overdue' | 'DueToday' | 'Upcoming' | 'Paid' | 'Cancelled';
  snoozedUntil?: string | null;
  notes?: string | null;
}

interface BillPayment {
  paymentId: number;
  billId: number;
  title: string;
  paidAmount: number;
  paidDate: string;
}

@Component({
  selector: 'app-bill-reminders',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="bill-shell">
      <div class="bill-header">
        <button type="button" class="bill-add-btn" (click)="openCreate()">
          <lucide-icon name="plus" [size]="16" [strokeWidth]="2.4" />
          <span>เพิ่มบิลแจ้งเตือน</span>
        </button>
      </div>

      <div class="bill-tabs">
        <button type="button" [class.active]="tab() === 'due'" (click)="tab.set('due')">ค้าง &amp; ใกล้ถึงกำหนด ({{ dueBills().length }})</button>
        <button type="button" [class.active]="tab() === 'all'" (click)="tab.set('all')">ทั้งหมด ({{ bills().length }})</button>
        <button type="button" [class.active]="tab() === 'history'" (click)="tab.set('history')">ประวัติจ่าย ({{ payments().length }})</button>
      </div>

      @if (tab() !== 'history') {
        @if (displayedBills().length === 0) {
          <div class="bill-empty">ยังไม่มีบิลในหมวดนี้</div>
        } @else {
          <div class="bill-list">
            @for (b of displayedBills(); track b.billId + b.source) {
              <div class="bill-card">
                <div class="bill-top">
                  <div>
                    <div class="bill-title-row">
                      <strong>{{ b.title }}</strong>
                      <span class="bill-badge"
                        [class.overdue]="b.dueState === 'Overdue'"
                        [class.today]="b.dueState === 'DueToday'"
                        [class.paid]="b.dueState === 'Paid'">
                        {{ stateLabel(b.dueState) }}
                      </span>
                    </div>
                    <div class="bill-sub">{{ b.categoryName }} • ครบกำหนด {{ formatThai(b.dueDate) }}</div>
                  </div>
                  <strong class="bill-amt">฿{{ b.amount | number:'1.0-2' }}</strong>
                </div>

                @if (b.source === 'Custom' && b.status !== 'Paid' && b.status !== 'Cancelled') {
                  <div class="bill-actions">
                    <button type="button" class="pri" (click)="markPaid(b)">✅ จ่ายแล้ว</button>
                    <button type="button" (click)="snooze(b)">⏰ เลื่อน 3 วัน</button>
                    <button type="button" (click)="openEdit(b)">✏️ แก้ไข</button>
                    <button type="button" class="danger" (click)="cancel(b)">✕ ยกเลิก</button>
                  </div>
                }
              </div>
            }
          </div>
        }
      } @else {
        @if (payments().length === 0) {
          <div class="bill-empty">ยังไม่มีประวัติการชำระบิล</div>
        } @else {
          <div class="bill-list">
            @for (p of payments(); track p.paymentId) {
              <div class="bill-card">
                <div class="bill-top">
                  <div>
                    <strong>{{ p.title }}</strong>
                    <div class="bill-sub">ชำระเมื่อ {{ formatThai(p.paidDate) }}</div>
                  </div>
                  <strong style="color:#10B981;">฿{{ p.paidAmount | number:'1.0-2' }}</strong>
                </div>
              </div>
            }
          </div>
        }
      }

      @if (showModal()) {
        <div class="bill-backdrop" (click)="showModal.set(false)">
          <div class="bill-modal" (click)="$event.stopPropagation()">
            <div class="bill-modal-head">
              <h3>{{ editingId() ? 'แก้ไขบิลแจ้งเตือน' : 'เพิ่มบิลแจ้งเตือนใหม่' }}</h3>
              <button type="button" (click)="showModal.set(false)">✕</button>
            </div>
            <div class="bill-form">
              <label><span>ชื่อบิล</span><input type="text" [(ngModel)]="form.title" placeholder="เช่น ค่าบัตรเครดิต, ค่าไฟ" /></label>
              <div class="bill-row-2">
                <label><span>จำนวนเงิน (฿)</span><input type="number" [(ngModel)]="form.amount" min="1" /></label>
                <label>
                  <span>หมวดหมู่</span>
                  <select [(ngModel)]="form.categoryId">
                    @for (c of categories; track c.categoryID) {
                      <option [ngValue]="c.categoryID">{{ c.categoryName }}</option>
                    }
                  </select>
                </label>
              </div>
              <div>
                <span style="font-size:11px;">วันครบกำหนด</span>
                <app-thai-calendar-picker mode="single" [startDate]="form.dueDate" (startDateChange)="form.dueDate = $event" />
              </div>
              <label><span>หมายเหตุ</span><input type="text" [(ngModel)]="form.notes" /></label>
              <div class="bill-modal-foot">
                <button type="button" class="sec" (click)="showModal.set(false)">ยกเลิก</button>
                <button type="button" class="pri" (click)="save()">บันทึก</button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .bill-shell { display: flex; flex-direction: column; gap: 12px; }
    .bill-add-btn { width: 100%; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 14px; border-radius: 12px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
    .bill-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .bill-tabs button { border: 1px solid rgba(148,163,184,0.28); background: transparent; color: #64748B; padding: 8px 6px; border-radius: 10px; font-size: 11px; font-weight: 700; cursor: pointer; }
    :host-context(html.dark-theme) .bill-tabs button { background: rgba(30,41,59,0.75); color: #94A3B8; }
    .bill-tabs button.active { background: linear-gradient(135deg, #10B981, #059669); color: #fff; border-color: #34D399; }
    .bill-list { display: flex; flex-direction: column; gap: 9px; }
    .bill-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    :host-context(html.dark-theme) .bill-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .bill-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .bill-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13.5px; }
    .bill-badge { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: rgba(245,158,11,0.18); color: #D97706; font-weight: 700; }
    .bill-badge.overdue { background: rgba(244,63,94,0.2); color: #E11D48; }
    .bill-badge.today { background: rgba(249,115,22,0.2); color: #EA580C; }
    .bill-badge.paid { background: rgba(16,185,129,0.18); color: #10B981; }
    .bill-sub { font-size: 11px; color: #64748B; margin-top: 2px; }
    :host-context(html.dark-theme) .bill-sub { color: #94A3B8; }
    .bill-amt { font-size: 14.5px; color: #E11D48; white-space: nowrap; }
    :host-context(html.dark-theme) .bill-amt { color: #FB7185; }
    .bill-actions { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(148,163,184,0.14); }
    .bill-actions button { border: 1px solid rgba(148,163,184,0.28); background: transparent; color: inherit; border-radius: 8px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .bill-actions button.pri { background: rgba(16,185,129,0.15); border-color: #10B981; color: #10B981; font-weight: 700; }
    .bill-actions button.danger { color: #E11D48; border-color: rgba(244,63,94,0.35); }
    .bill-empty { text-align: center; padding: 24px 12px; color: #94A3B8; font-size: 12.5px; }
    .bill-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.78); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .bill-modal { width: 100%; max-width: 400px; background: #0F172A; color: #F8FAFC; border: 1px solid rgba(52,211,153,0.25); border-radius: 18px; padding: 16px; }
    .bill-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .bill-modal-head h3 { margin: 0; font-size: 15px; }
    .bill-modal-head button { border: none; background: rgba(30,41,59,0.8); color: #CBD5E1; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; }
    .bill-form { display: flex; flex-direction: column; gap: 9px; }
    .bill-form label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #CBD5E1; }
    .bill-form input, .bill-form select { background: #1E293B; border: 1px solid rgba(148,163,184,0.25); color: #F8FAFC; border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .bill-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .bill-modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
    .bill-modal-foot .sec { padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.8); color: #E2E8F0; cursor: pointer; }
    .bill-modal-foot .pri { padding: 8px 14px; border-radius: 10px; border: none; background: #10B981; color: #fff; font-weight: 700; cursor: pointer; }
  `]
})
export class BillRemindersComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private apiUrl = `${environment.apiUrl}/bill-reminders`;

  @Input() categories: Category[] = [];
  @Output() transactionsChanged = new EventEmitter<void>();

  tab = signal<'due' | 'all' | 'history'>('due');
  bills = signal<BillItem[]>([]);
  payments = signal<BillPayment[]>([]);
  showModal = signal<boolean>(false);
  editingId = signal<number | null>(null);

  dueBills = computed(() => this.bills().filter(b => b.dueState === 'Overdue' || b.dueState === 'DueToday' || b.dueState === 'Upcoming'));
  displayedBills = computed(() => this.tab() === 'due' ? this.dueBills() : this.bills());

  form = { title: '', amount: 0, categoryId: 1, dueDate: new Date().toISOString().slice(0, 10), notes: '' };

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.http.get<{ bills: BillItem[]; payments: BillPayment[] }>(this.apiUrl).subscribe({
      next: (res) => {
        this.bills.set(res.bills || []);
        this.payments.set(res.payments || []);
      },
      error: () => {}
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form = { title: '', amount: 0, categoryId: this.categories[0]?.categoryID || 1, dueDate: new Date().toISOString().slice(0, 10), notes: '' };
    this.showModal.set(true);
  }

  openEdit(b: BillItem): void {
    this.editingId.set(b.billId);
    this.form = { title: b.title, amount: b.amount, categoryId: b.categoryId, dueDate: b.dueDate, notes: b.notes || '' };
    this.showModal.set(true);
  }

  save(): void {
    if (!this.form.title.trim() || this.form.amount <= 0) {
      this.toast.show('กรุณาระบุชื่อบิลและจำนวนเงิน', 'info');
      return;
    }
    const id = this.editingId();
    const req$ = id ? this.http.put(`${this.apiUrl}/${id}`, this.form) : this.http.post(this.apiUrl, this.form);
    req$.subscribe({
      next: () => {
        this.showModal.set(false);
        this.toast.show('บันทึกบิลแจ้งเตือนแล้ว', 'success');
        this.loadAll();
      },
      error: () => this.toast.show('บันทึกบิลไม่สำเร็จ', 'info')
    });
  }

  markPaid(b: BillItem): void {
    this.http.post(`${this.apiUrl}/${b.billId}/pay`, { createTransaction: true }).subscribe({
      next: () => {
        this.toast.show(`บันทึกการชำระ "${b.title}" แล้ว`, 'success');
        this.transactionsChanged.emit();
        this.loadAll();
      },
      error: () => this.toast.show('ไม่สามารถบันทึกการชำระได้', 'info')
    });
  }

  snooze(b: BillItem): void {
    this.http.post(`${this.apiUrl}/${b.billId}/snooze`, { days: 3 }).subscribe({
      next: () => { this.toast.show('เลื่อนการแจ้งเตือนออกไป 3 วันแล้ว', 'info'); this.loadAll(); }
    });
  }

  cancel(b: BillItem): void {
    this.http.post(`${this.apiUrl}/${b.billId}/cancel`, {}).subscribe({
      next: () => { this.toast.show('ยกเลิกบิลแล้ว', 'info'); this.loadAll(); }
    });
  }

  stateLabel(s: string): string {
    switch (s) {
      case 'Overdue': return 'เกินกำหนด';
      case 'DueToday': return 'ครบกำหนดวันนี้';
      case 'Upcoming': return 'ใกล้ถึงกำหนด';
      case 'Paid': return 'จ่ายแล้ว';
      default: return 'ยกเลิกแล้ว';
    }
  }

  formatThai(iso: string): string {
    return formatThaiShortDate(iso);
  }
}
