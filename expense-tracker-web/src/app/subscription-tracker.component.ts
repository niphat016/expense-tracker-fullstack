import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { ToastService } from './toast.service';
import { ThaiCalendarPickerComponent, formatThaiShortDate } from './thai-calendar-picker.component';

export interface SubscriptionItem {
  subscriptionId: number;
  serviceName: string;
  categoryId: number;
  categoryName: string;
  amount: number;
  billingCycle: 'Monthly' | 'Quarterly' | 'Yearly';
  nextBillingDate: string;
  reminderDaysBefore: number;
  status: 'Active' | 'Paused' | 'Cancelled';
  autoLogExpense: boolean;
  notes?: string | null;
  monthlyEquivalent: number;
  annualEquivalent: number;
}

interface SubscriptionOverview {
  items: SubscriptionItem[];
  totalMonthlyCost: number;
  totalAnnualCost: number;
  upcomingRenewals: SubscriptionItem[];
}

@Component({
  selector: 'app-subscription-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="sub-shell">
      <div class="sub-kpi-grid">
        <div class="sub-kpi">
          <span>ค่าสมาชิกเฉลี่ย/เดือน</span>
          <strong>฿{{ totalMonthly() | number:'1.0-2' }}</strong>
        </div>
        <div class="sub-kpi">
          <span>รวมค่าสมาชิกรายปี</span>
          <strong style="color:#FBBF24;">฿{{ totalAnnual() | number:'1.0-0' }}</strong>
        </div>
      </div>

      <button type="button" class="sub-add-btn" (click)="openCreate()">
        <lucide-icon name="plus" [size]="16" [strokeWidth]="2.4" />
        <span>เพิ่มค่าสมาชิก (Subscription)</span>
      </button>

      @if (upcoming().length > 0) {
        <div class="sub-alert-box">
          <strong>🔔 ใกล้ครบกำหนดต่ออายุ ({{ upcoming().length }} รายการ)</strong>
          @for (u of upcoming(); track u.subscriptionId) {
            <div class="sub-alert-row">
              <span>{{ u.serviceName }} (฿{{ u.amount | number:'1.0-0' }})</span>
              <span>{{ formatThai(u.nextBillingDate) }}</span>
            </div>
          }
        </div>
      }

      @if (items().length === 0) {
        <div class="sub-empty">ยังไม่มีรายการค่าสมาชิก เช่น Netflix, Spotify, iCloud หรือฟิตเนส</div>
      } @else {
        <div class="sub-list">
          @for (s of items(); track s.subscriptionId) {
            <div class="sub-card" [class.dim]="s.status !== 'Active'">
              <div class="sub-top">
                <div>
                  <div class="sub-name-row">
                    <strong>{{ s.serviceName }}</strong>
                    <span class="sub-status" [class.active]="s.status === 'Active'">
                      {{ s.status === 'Active' ? 'ใช้งานอยู่' : s.status === 'Paused' ? 'หยุดชั่วคราว' : 'ยกเลิกแล้ว' }}
                    </span>
                  </div>
                  <div class="sub-meta">
                    {{ s.categoryName }} • {{ cycleLabel(s.billingCycle) }} • รอบถัดไป {{ formatThai(s.nextBillingDate) }}
                  </div>
                </div>
                <div class="sub-price">
                  <div>฿{{ s.amount | number:'1.0-2' }}</div>
                  <small>~฿{{ s.monthlyEquivalent | number:'1.0-0' }}/ด.</small>
                </div>
              </div>

              <div class="sub-actions">
                @if (s.status === 'Active') {
                  <button type="button" (click)="setStatus(s, 'Paused')">⏸ พักไว้</button>
                  <button type="button" (click)="setStatus(s, 'Cancelled')">🚫 ยกเลิก</button>
                } @else {
                  <button type="button" (click)="setStatus(s, 'Active')">▶ เปิดใช้</button>
                }
                <button type="button" (click)="openEdit(s)">✏️ แก้ไข</button>
                <button type="button" class="danger" (click)="deleteSub(s)">🗑️ ลบ</button>
              </div>
            </div>
          }
        </div>
      }

      @if (showModal()) {
        <div class="sub-backdrop" (click)="showModal.set(false)">
          <div class="sub-modal" (click)="$event.stopPropagation()">
            <div class="sub-modal-head">
              <h3>{{ editingId() ? 'แก้ไขค่าสมาชิก' : 'เพิ่มค่าสมาชิกใหม่' }}</h3>
              <button type="button" (click)="showModal.set(false)">✕</button>
            </div>
            <div class="sub-form">
              <label class="sub-field">
                <span>ชื่อบริการ</span>
                <input type="text" [(ngModel)]="form.serviceName" placeholder="เช่น Netflix, Spotify, ChatGPT" maxlength="120" />
              </label>
              <div class="sub-row-2">
                <label class="sub-field">
                  <span>ราคา (บาท)</span>
                  <input type="number" step="0.01" min="1" [(ngModel)]="form.amount" />
                </label>
                <label class="sub-field">
                  <span>รอบบิล</span>
                  <select [(ngModel)]="form.billingCycle">
                    <option value="Monthly">รายเดือน (Monthly)</option>
                    <option value="Quarterly">รายไตรมาส (3 เดือน)</option>
                    <option value="Yearly">รายปี (Yearly)</option>
                  </select>
                </label>
              </div>
              <div class="sub-row-2">
                <label class="sub-field">
                  <span>หมวดหมู่</span>
                  <select [(ngModel)]="form.categoryId">
                    @for (c of expenseCategories(); track c.categoryID) {
                      <option [ngValue]="c.categoryID">{{ c.categoryName }}</option>
                    }
                  </select>
                </label>
                <label class="sub-field">
                  <span>แจ้งเตือนล่วงหน้า (วัน)</span>
                  <input type="number" min="0" max="30" [(ngModel)]="form.reminderDaysBefore" />
                </label>
              </div>
              <div class="sub-field">
                <span>วันตัดรอบถัดไป</span>
                <app-thai-calendar-picker
                  mode="single"
                  [startDate]="form.nextBillingDate"
                  (startDateChange)="form.nextBillingDate = $event" />
              </div>
              <label class="sub-field">
                <span>หมายเหตุ</span>
                <input type="text" [(ngModel)]="form.notes" placeholder="แพ็กเกจ / บัญชีที่ผูกไว้" maxlength="300" />
              </label>
              <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#E2E8F0;">
                <input type="checkbox" [(ngModel)]="form.autoLogExpense" />
                <span>บันทึกรายจ่ายอัตโนมัติเมื่อถึงวันตัดรอบ</span>
              </label>
              <div class="sub-modal-foot">
                <button type="button" class="sub-btn-sec" (click)="showModal.set(false)">ยกเลิก</button>
                <button type="button" class="sub-btn-pri" [disabled]="isSaving()" (click)="save()">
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
    .sub-shell { display: flex; flex-direction: column; gap: 12px; color: #F8FAFC; }
    .sub-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sub-kpi { background: rgba(15,23,42,0.75); border: 1px solid rgba(52,211,153,0.2); border-radius: 14px; padding: 11px 12px; display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #94A3B8; }
    .sub-kpi strong { font-size: 16px; color: #34D399; font-weight: 800; }
    .sub-add-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 14px; border-radius: 12px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
    .sub-alert-box { background: rgba(245,158,11,0.14); border: 1px solid rgba(251,191,36,0.35); border-radius: 14px; padding: 10px 12px; font-size: 12px; display: flex; flex-direction: column; gap: 5px; }
    .sub-alert-row { display: flex; justify-content: space-between; color: #FDE68A; }
    .sub-empty { text-align: center; padding: 24px 12px; color: #94A3B8; font-size: 12.5px; background: rgba(15,23,42,0.6); border-radius: 14px; }
    .sub-list { display: flex; flex-direction: column; gap: 9px; }
    .sub-card { background: rgba(15,23,42,0.78); border: 1px solid rgba(148,163,184,0.16); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .sub-card.dim { opacity: 0.68; }
    .sub-top { display: flex; justify-content: space-between; gap: 8px; }
    .sub-name-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .sub-status { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: rgba(148,163,184,0.2); color: #CBD5E1; font-weight: 700; }
    .sub-status.active { background: rgba(16,185,129,0.2); color: #34D399; }
    .sub-meta { font-size: 11px; color: #94A3B8; margin-top: 2px; }
    .sub-price { text-align: right; font-weight: 800; font-size: 14px; color: #FB7185; white-space: nowrap; }
    .sub-price small { display: block; font-size: 10px; color: #94A3B8; font-weight: 500; }
    .sub-actions { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(148,163,184,0.12); }
    .sub-actions button { border: 1px solid rgba(148,163,184,0.22); background: rgba(30,41,59,0.7); color: #E2E8F0; border-radius: 8px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .sub-actions button.danger { color: #FDA4AF; border-color: rgba(244,63,94,0.35); }
    .sub-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.78); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .sub-modal { width: 100%; max-width: 420px; background: #0F172A; border: 1px solid rgba(52,211,153,0.25); border-radius: 18px; padding: 16px; }
    .sub-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .sub-modal-head h3 { margin: 0; font-size: 15px; font-weight: 800; }
    .sub-modal-head button { border: none; background: rgba(30,41,59,0.85); color: #CBD5E1; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; }
    .sub-form { display: flex; flex-direction: column; gap: 9px; }
    .sub-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sub-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: #CBD5E1; }
    .sub-field input, .sub-field select { background: #1E293B; border: 1px solid rgba(148,163,184,0.25); color: #F8FAFC; border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .sub-modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
    .sub-btn-sec { padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.8); color: #E2E8F0; font-size: 12px; cursor: pointer; }
    .sub-btn-pri { padding: 8px 14px; border-radius: 10px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; }
  `]
})
export class SubscriptionTrackerComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private apiUrl = `${environment.apiUrl}/Subscriptions`;

  @Input() categories: Category[] = [];
  @Output() upcomingChanged = new EventEmitter<SubscriptionItem[]>();

  items = signal<SubscriptionItem[]>([]);
  totalMonthly = signal<number>(0);
  totalAnnual = signal<number>(0);
  upcoming = signal<SubscriptionItem[]>([]);
  showModal = signal<boolean>(false);
  editingId = signal<number | null>(null);
  isSaving = signal<boolean>(false);

  expenseCategories = computed(() => {
    const exp = (this.categories || []).filter(c => !c.transType || c.transType.toUpperCase() === 'EXPENSE');
    return exp.length > 0 ? exp : (this.categories || []);
  });

  form = this.emptyForm();

  ngOnInit(): void {
    this.loadOverview();
  }

  private emptyForm() {
    return {
      serviceName: '',
      categoryId: this.categories[0]?.categoryID || 1,
      amount: 0,
      billingCycle: 'Monthly' as 'Monthly' | 'Quarterly' | 'Yearly',
      nextBillingDate: new Date().toISOString().slice(0, 10),
      reminderDaysBefore: 3,
      status: 'Active' as 'Active' | 'Paused' | 'Cancelled',
      autoLogExpense: false,
      notes: ''
    };
  }

  loadOverview(): void {
    this.http.get<SubscriptionOverview>(this.apiUrl).subscribe({
      next: (res) => {
        this.items.set(res.items || []);
        this.totalMonthly.set(res.totalMonthlyCost || 0);
        this.totalAnnual.set(res.totalAnnualCost || 0);
        this.upcoming.set(res.upcomingRenewals || []);
        this.upcomingChanged.emit(res.upcomingRenewals || []);
      },
      error: () => this.toast.show('ไม่สามารถโหลดรายการค่าสมาชิกได้', 'info')
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form = this.emptyForm();
    if (this.expenseCategories().length > 0) {
      this.form.categoryId = this.expenseCategories()[0].categoryID;
    }
    this.showModal.set(true);
  }

  openEdit(s: SubscriptionItem): void {
    this.editingId.set(s.subscriptionId);
    this.form = {
      serviceName: s.serviceName,
      categoryId: s.categoryId,
      amount: s.amount,
      billingCycle: s.billingCycle,
      nextBillingDate: s.nextBillingDate,
      reminderDaysBefore: s.reminderDaysBefore,
      status: s.status,
      autoLogExpense: s.autoLogExpense,
      notes: s.notes || ''
    };
    this.showModal.set(true);
  }

  save(): void {
    if (!this.form.serviceName.trim() || !this.form.amount || this.form.amount <= 0) {
      this.toast.show('กรุณากรอกชื่อบริการและราคาให้ครบถ้วน', 'info');
      return;
    }
    this.isSaving.set(true);
    const payload = {
      serviceName: this.form.serviceName.trim(),
      categoryId: Number(this.form.categoryId),
      amount: Number(this.form.amount),
      billingCycle: this.form.billingCycle,
      nextBillingDate: this.form.nextBillingDate,
      reminderDaysBefore: Number(this.form.reminderDaysBefore || 3),
      status: this.form.status,
      autoLogExpense: this.form.autoLogExpense,
      notes: this.form.notes?.trim() || null
    };
    const id = this.editingId();
    const req$ = id ? this.http.put(`${this.apiUrl}/${id}`, payload) : this.http.post(this.apiUrl, payload);
    req$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showModal.set(false);
        this.toast.show(id ? 'อัปเดตค่าสมาชิกแล้ว' : 'เพิ่มค่าสมาชิกแล้ว', 'success');
        this.loadOverview();
      },
      error: (err) => {
        this.isSaving.set(false);
        this.toast.show(err?.error?.message || 'บันทึกค่าสมาชิกไม่สำเร็จ', 'info');
      }
    });
  }

  setStatus(s: SubscriptionItem, status: 'Active' | 'Paused' | 'Cancelled'): void {
    this.http.patch(`${this.apiUrl}/${s.subscriptionId}/status`, { status }).subscribe({
      next: () => {
        this.toast.show('อัปเดตสถานะสมาชิกแล้ว', 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('เปลี่ยนสถานะไม่สำเร็จ', 'info')
    });
  }

  deleteSub(s: SubscriptionItem): void {
    this.http.delete(`${this.apiUrl}/${s.subscriptionId}`).subscribe({
      next: () => {
        this.toast.show('ลบรายการสมาชิกแล้ว', 'info');
        this.loadOverview();
      },
      error: () => this.toast.show('ลบรายการไม่สำเร็จ', 'info')
    });
  }

  cycleLabel(cycle: string): string {
    return cycle === 'Yearly' ? 'รายปี' : cycle === 'Quarterly' ? 'ราย 3 เดือน' : 'รายเดือน';
  }

  formatThai(iso: string): string {
    return formatThaiShortDate(iso);
  }
}
