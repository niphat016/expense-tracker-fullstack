import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { TransactionService } from './transaction.service';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { CoupleStatus, TripLedger } from './transaction.model';
import { generatePromptPayQR, maskPromptPayId, normalizePromptPayId } from './promptpay.util';
import { ThaiCalendarPickerComponent } from './thai-calendar-picker.component';

@Component({
  selector: 'app-trip-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="trip-ledger-stack">
      <section class="couple-card">
        <div class="couple-section-header">
          <div>
            <h3 class="budget-title inline-icon-row">
              <lucide-icon name="plane" [size]="18" [strokeWidth]="2" />
              <span>สมุดบัญชีทริป & อีเวนต์</span>
            </h3>
            <div class="budget-subtitle">แยกยอดเฉพาะทริป ไม่ปนกับงบรายเดือนปกติ</div>
          </div>

          <button type="button" (click)="openCreateTripModal()" class="emerald-primary-pill-btn" style="width:auto;padding:8px 14px;font-size:12.5px;">
            <lucide-icon name="plus" [size]="15" [strokeWidth]="2.4" />
            <span>สร้างทริปใหม่</span>
          </button>
        </div>

        @if (trips().length > 0) {
          <div class="trip-pills-bar">
            @for (trip of trips(); track trip.id) {
              <button
                type="button"
                (click)="selectedTripId.set(trip.id)"
                class="trip-select-pill"
                [class.active]="selectedTrip()?.id === trip.id"
                [class.completed]="trip.status === 'COMPLETED'">
                <span>{{ trip.name }}</span>
                @if (trip.status === 'COMPLETED') {
                  <small>ปิดแล้ว</small>
                }
              </button>
            }
          </div>
        } @else if (!isLoading()) {
          <div class="budget-empty">
            ยังไม่มีทริปหรืออีเวนต์ — กด <strong>"สร้างทริปใหม่"</strong> เพื่อเริ่มจดค่าใช้จ่ายแยกเฉพาะทริป
          </div>
        }
      </section>

      @if (selectedTrip(); as trip) {
        <!-- Emerald Trip Banner Card -->
        <section class="emerald-hero-card" style="margin-bottom: 12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:11.5px;color:#A7F3D0;font-weight:600;display:flex;align-items:center;gap:5px;white-space:nowrap;">
              <lucide-icon name="map-pin" [size]="13" [strokeWidth]="2.2" />
              <span>ทริป & อีเวนต์</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <button
                type="button"
                (click)="openEditTripModal(trip)"
                class="theme-toggle-btn"
                style="width:30px;height:30px;border-radius:9px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.2);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;"
                title="แก้ไขทริป"
                aria-label="แก้ไขทริป">
                <lucide-icon name="pencil" [size]="13" [strokeWidth]="2.2" />
              </button>
              <button
                type="button"
                (click)="deletingTrip.set(trip)"
                class="theme-toggle-btn"
                style="width:30px;height:30px;border-radius:9px;background:rgba(239,68,68,0.22);border:1px solid rgba(248,113,113,0.35);color:#FECACA;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;"
                title="ลบทริป"
                aria-label="ลบทริป">
                <lucide-icon name="trash-2" [size]="13" [strokeWidth]="2.2" />
              </button>
              <button type="button" (click)="openAddExpenseModal()" class="emerald-primary-pill-btn" style="width:auto;padding:6px 12px;font-size:12px;">
                <lucide-icon name="plus" [size]="13" [strokeWidth]="2.4" />
                <span>เพิ่มรายการ</span>
              </button>
            </div>
          </div>

          <h3 style="margin:8px 0 4px;font-size:20px;font-weight:800;color:#fff;line-height:1.25;">{{ trip.name }}</h3>
          <div style="font-size:12.5px;color:rgba(209,250,229,0.9);white-space:nowrap;display:inline-flex;align-items:center;gap:5px;">
            <lucide-icon name="calendar" [size]="13" [strokeWidth]="2.2" />
            <span>{{ formatThaiDateRange(trip.startDate, trip.endDate) }}</span>
          </div>

          <div style="margin-top: 14px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#ECFDF5;margin-bottom:6px;">
              <span>ใช้ไป <strong>฿{{ tripSummary().totalSpent | number:'1.0-0' }}</strong></span>
              <span>งบ ฿{{ trip.budget | number:'1.0-0' }} ({{ tripSummary().pct | number:'1.0-0' }}%)</span>
            </div>
            @if (trip.budget > 0) {
              <div class="budget-bar-track" style="background:rgba(255,255,255,0.18);">
                <div
                  class="budget-bar-fill"
                  [class.safe]="tripSummary().pct < 80"
                  [class.warning]="tripSummary().pct >= 80 && tripSummary().pct < 100"
                  [class.danger]="tripSummary().pct >= 100"
                  [style.width.%]="tripSummary().barWidth"></div>
              </div>
            }
          </div>
        </section>

        <!-- แถบสลับ รายการในทริป / สรุปทริป -->
        <section class="couple-card">
          <div class="emerald-type-switch" style="margin-bottom: 12px;" role="tablist">
            <button
              type="button"
              (click)="tripViewMode.set('items')"
              class="emerald-type-btn"
              [class.active-income]="tripViewMode() === 'items'">
              รายการในทริป ({{ trip.expenses.length }})
            </button>
            <button
              type="button"
              (click)="tripViewMode.set('summary')"
              class="emerald-type-btn"
              [class.active-income]="tripViewMode() === 'summary'">
              สรุปทริป & เคลียร์ยอด
            </button>
          </div>

          @if (tripViewMode() === 'summary') {
          <!-- Per-person paid & Settlement -->
          <div class="trip-settlement-box">
            <div class="trip-paid-grid">
              <div>
                <span>{{ trip.ownerUsername }} ออกไป</span>
                <strong>{{ tripSummary().ownerPaid | number:'1.2-2' }} ฿</strong>
              </div>
              <div>
                <span>{{ trip.partnerUsername || 'คู่รัก' }} ออกไป</span>
                <strong>{{ tripSummary().partnerPaid | number:'1.2-2' }} ฿</strong>
              </div>
            </div>

            <div class="trip-net-banner" [class.even]="tripSummary().transferAmount === 0">
              @if (tripSummary().transferAmount > 0) {
                <span>
                  <strong>{{ tripSummary().payerName }}</strong> ต้องโอนคืน
                  <strong>{{ tripSummary().receiverName }}</strong>
                </span>
                <strong>{{ tripSummary().transferAmount | number:'1.2-2' }} ฿</strong>
              } @else {
                <span>ยอดทริปนี้ลงตัวพอดี ไม่มีใครค้างกัน</span>
              }
            </div>

            <div class="trip-settle-actions">
              @if (tripSummary().transferAmount > 0) {
                <button type="button" (click)="openTripQrModal()" class="btn-settlement-qr inline-icon-row">
                  <lucide-icon name="qr-code" [size]="14" [strokeWidth]="2" />
                  <span>สร้างการ์ด QR พร้อมเพย์เคลียร์ยอดทริป</span>
                </button>
              }
              @if (trip.status === 'ACTIVE') {
                <button type="button" (click)="markTripCompleted(trip.id)" class="btn-settle-all inline-icon-row">
                  <lucide-icon name="circle-check" [size]="14" [strokeWidth]="2" />
                  <span>ปิดทริป</span>
                </button>
              }
            </div>
          </div>
          }

          @if (tripViewMode() === 'items') {
          <!-- Trip Expenses List -->
          @if (trip.expenses.length > 0) {
            <div class="iou-list" style="margin-top: 4px;">
              @for (exp of trip.expenses; track exp.id) {
                <div class="iou-item-row" style="cursor: pointer;" (click)="openEditExpenseModal(exp)">
                  <div class="iou-item-info">
                    <div class="iou-item-title">{{ exp.title }}</div>
                    <div class="iou-item-meta">
                      {{ exp.category }} • {{ exp.paidByUsername }} จ่าย •
                      {{ exp.splitType === 'EQUAL' ? 'หาร 2' : (exp.splitType === 'OWNER_ONLY' ? trip.ownerUsername + ' คนเดียว' : (trip.partnerUsername || 'คู่รัก') + ' คนเดียว') }}
                      • {{ formatThaiShortDate(exp.expenseDate) }}
                    </div>
                  </div>
                  <div class="trip-exp-right">
                    <span class="trip-exp-amt">{{ exp.amount | number:'1.2-2' }} ฿</span>
                    <button type="button" (click)="$event.stopPropagation(); openEditExpenseModal(exp)" class="jar-log-btn" aria-label="แก้ไขรายการทริป">
                      <lucide-icon name="pencil" [size]="13" [strokeWidth]="2" />
                    </button>
                    <button type="button" (click)="$event.stopPropagation(); removeExpense(trip.id, exp.id)" class="jar-log-btn del" aria-label="ลบรายการทริป">
                      <lucide-icon name="trash-2" [size]="13" [strokeWidth]="2" />
                    </button>
                  </div>
                </div>
              }
            </div>
          } @else {
            <div class="budget-empty" style="margin-top: 10px;">
              ยังไม่มีรายการในทริปนี้ — กด <strong>"+ เพิ่มรายการ"</strong> เพื่อเพิ่มรายการแรก
            </div>
          }
          }
        </section>
      }
    </div>

    <!-- Modal ยืนยันการลบทริป -->
    @if (deletingTrip(); as dTrip) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="deletingTrip.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row" style="color:#DC2626;">
              <lucide-icon name="trash-2" [size]="18" [strokeWidth]="2.2" />
              <span>ยืนยันการลบทริป</span>
            </h3>
            <button type="button" (click)="deletingTrip.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <p style="margin:0 0 14px;font-size:13.5px;line-height:1.5;">
            ต้องการลบทริป <strong>"{{ dTrip.name }}"</strong> ใช่หรือไม่? รายการค่าใช้จ่ายทั้งหมดในทริปนี้ ({{ dTrip.expenses.length }} รายการ) จะถูกลบออกถาวรด้วย
          </p>
          <div class="sheet-actions">
            <button type="button" (click)="deletingTrip.set(null)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="confirmDeleteTrip()" [disabled]="isSaving()" class="btn btn-danger-outline" style="flex:1;background:#EF4444;color:#fff;border-color:#EF4444;">
              {{ isSaving() ? 'กำลังลบ...' : 'ยืนยันลบทริป' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal สร้าง / แก้ไขทริป -->
    @if (showCreateTripModal()) {
      <div class="sheet-backdrop" (click)="showCreateTripModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon [name]="editingTripId() ? 'pencil' : 'plane'" [size]="18" [strokeWidth]="2" />
              <span>{{ editingTripId() ? 'แก้ไขข้อมูลทริป' : 'สร้างทริป / อีเวนต์ใหม่' }}</span>
            </h3>
            <button type="button" (click)="showCreateTripModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="form-group">
            <label class="form-label">ชื่อทริป / อีเวนต์</label>
            <input type="text" [(ngModel)]="tripNameInput" placeholder="เช่น ทริปเที่ยวญี่ปุ่น, ทริปเขาใหญ่" class="form-control" />
          </div>
          <div class="form-group">
            <label class="form-label">งบประมาณทริป (บาท)</label>
            <input type="number" min="0" [(ngModel)]="tripBudgetInput" placeholder="15000" class="form-control" />
          </div>
          <!-- Inline Emerald Date Range Calendar Picker -->
          <div class="form-group" style="margin-bottom: 10px;">
            <label class="form-label">เลือกช่วงวันเดินทาง (แตะวันไป และวันกลับ)</label>
            <div class="emerald-cal-card">
              <div class="emerald-cal-summary">
                <span>ไป: {{ formatThaiShortDate(tripStartSig()) }} → กลับ: {{ formatThaiShortDate(tripEndSig()) }}</span>
                <span>({{ tripDaysCount() }} วัน)</span>
              </div>

              <div class="emerald-cal-header">
                <button type="button" (click)="shiftCalMonth(-1)" class="emerald-cal-nav-btn" aria-label="เดือนก่อนหน้า">
                  <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2.2" />
                </button>
                <strong style="font-size: 13.5px;">{{ calMonthTitle() }}</strong>
                <button type="button" (click)="shiftCalMonth(1)" class="emerald-cal-nav-btn" aria-label="เดือนถัดไป">
                  <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2.2" />
                </button>
              </div>

              <div class="emerald-cal-weekdays">
                <span>อา</span><span>จ</span><span>อ</span><span>พ</span><span>พฤ</span><span>ศ</span><span>ส</span>
              </div>

              <div class="emerald-cal-grid">
                @for (cell of calDays(); track $index) {
                  @if (cell === null) {
                    <div></div>
                  } @else {
                    <button
                      type="button"
                      (click)="onCalDayTap(cell.iso)"
                      class="emerald-cal-day"
                      [class.edge]="cell.isStart || cell.isEnd"
                      [class.in-range]="cell.isInRange"
                      [class.today-ring]="cell.isToday">
                      {{ cell.day }}
                    </button>
                  }
                }
              </div>
            </div>
          </div>

          <div class="sheet-actions">
            <button type="button" (click)="showCreateTripModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="submitCreateTrip()" [disabled]="isSaving()" class="btn emerald-save-btn inline-icon-row justify-center">
              <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
              <span>{{ isSaving() ? 'กำลังบันทึก...' : (editingTripId() ? 'บันทึกการแก้ไขทริป' : 'สร้างทริป') }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal จดค่าใช้จ่ายเฉพาะทริป -->
    @if (showAddExpenseModal() && selectedTrip(); as trip) {
      <div class="sheet-backdrop" (click)="showAddExpenseModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="receipt" [size]="18" [strokeWidth]="2" />
              <span>จดค่าใช้จ่าย: {{ trip.name }}</span>
            </h3>
            <button type="button" (click)="showAddExpenseModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="form-group">
            <label class="form-label">รายการ</label>
            <input type="text" [(ngModel)]="expTitleInput" placeholder="เช่น ค่าโรงแรม, ค่าตั๋วรถไฟ" class="form-control" />
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label">จำนวนเงิน (บาท)</label>
              <input type="number" min="1" [(ngModel)]="expAmountInput" placeholder="0.00" class="form-control" />
            </div>
            <div class="form-group">
              <label class="form-label">หมวดหมู่ทริป</label>
              <select [(ngModel)]="expCategoryInput" class="form-control">
                <option value="อาหาร">อาหาร</option>
                <option value="ที่พัก">ที่พัก</option>
                <option value="เดินทาง">เดินทาง</option>
                <option value="ช้อปปิ้ง">ช้อปปิ้ง</option>
                <option value="กิจกรรม">กิจกรรม</option>
                <option value="ทั่วไป">ทั่วไป</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">ใครเป็นคนจ่าย</label>
            <div class="emerald-payer-grid">
              <button
                type="button"
                (click)="expPaidByInput = trip.userId"
                class="emerald-payer-card"
                [class.active]="expPaidByInput === trip.userId">
                <span style="display:flex;align-items:center;gap:9px;min-width:0;">
                  <span class="emerald-payer-avatar" style="background:#10B981;">{{ (trip.ownerUsername || 'U').slice(0,1).toUpperCase() }}</span>
                  <span style="min-width:0;">
                    <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ trip.ownerUsername }}</div>
                    <div style="font-size:10.5px;opacity:0.75;">คนออกเงิน</div>
                  </span>
                </span>
                @if (expPaidByInput === trip.userId) {
                  <lucide-icon name="check" [size]="16" [strokeWidth]="2.5" style="color:#10B981;flex-shrink:0;" />
                }
              </button>

              @if (trip.partnerUserId) {
                <button
                  type="button"
                  (click)="expPaidByInput = trip.partnerUserId!"
                  class="emerald-payer-card"
                  [class.active]="expPaidByInput === trip.partnerUserId">
                  <span style="display:flex;align-items:center;gap:9px;min-width:0;">
                    <span class="emerald-payer-avatar" style="background:#EC4899;">{{ (trip.partnerUsername || 'P').slice(0,1).toUpperCase() }}</span>
                    <span style="min-width:0;">
                      <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ trip.partnerUsername || 'คู่รัก' }}</div>
                      <div style="font-size:10.5px;opacity:0.75;">คนออกเงิน</div>
                    </span>
                  </span>
                  @if (expPaidByInput === trip.partnerUserId) {
                    <lucide-icon name="check" [size]="16" [strokeWidth]="2.5" style="color:#10B981;flex-shrink:0;" />
                  }
                </button>
              }
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">รูปแบบการหาร</label>
            <div class="emerald-split-grid">
              <button type="button" (click)="expSplitTypeInput = 'EQUAL'" class="emerald-split-btn" [class.active]="expSplitTypeInput === 'EQUAL'">หาร 2</button>
              <button type="button" (click)="expSplitTypeInput = 'OWNER_ONLY'" class="emerald-split-btn" [class.active]="expSplitTypeInput === 'OWNER_ONLY'">{{ trip.ownerUsername }} จ่ายเอง</button>
              <button type="button" (click)="expSplitTypeInput = 'PARTNER_ONLY'" class="emerald-split-btn" [class.active]="expSplitTypeInput === 'PARTNER_ONLY'">{{ trip.partnerUsername || 'คู่รัก' }} จ่ายเอง</button>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">วันที่</label>
            <app-thai-calendar-picker mode="single" [startDate]="expDateInput" (startDateChange)="expDateInput = $event" />
          </div>

          <div class="sheet-actions">
            <button type="button" (click)="showAddExpenseModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="submitAddExpense()" [disabled]="isSaving()" class="btn emerald-save-btn inline-icon-row justify-center">
              <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
              <span>{{ isSaving() ? 'กำลังบันทึก...' : (editingExpenseId() ? 'บันทึกการแก้ไข' : 'บันทึกรายการทริป') }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal การ์ด QR เคลียร์ยอดทริป -->
    @if (showTripQrModal()) {
      <div class="sheet-backdrop" (click)="showTripQrModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="qr-code" [size]="18" [strokeWidth]="2" />
              <span>QR เคลียร์ยอดทริป</span>
            </h3>
            <button type="button" (click)="showTripQrModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="settlement-card-preview">
            <div class="settlement-card-title">{{ selectedTrip()?.name }}</div>
            <div class="settlement-transfer-pill">
              <strong>{{ tripSummary().payerName }}</strong>
              <span>โอนให้</span>
              <strong>{{ tripSummary().receiverName }}</strong>
            </div>
            <div class="settlement-net-amount">{{ tripSummary().transferAmount | number:'1.2-2' }} ฿</div>

            <div class="settlement-qr-box">
              <div class="settlement-qr-header">Thai QR Payment • PromptPay</div>
              @if (tripQrUrl()) {
                <img [src]="tripQrUrl()!" alt="Trip PromptPay QR" class="settlement-qr-img" />
                <div class="settlement-qr-id">พร้อมเพย์: {{ maskedTripPromptPay() }}</div>
              } @else {
                <div class="settlement-qr-missing">
                  <p>กรอกเลขพร้อมเพย์ของ {{ tripSummary().receiverName }}</p>
                  <div class="settlement-inline-pp">
                    <input type="tel" [(ngModel)]="tripInlinePromptPay" placeholder="0812345678" class="form-control" />
                    <button type="button" (click)="generateTripQrInline()" class="btn btn-primary btn-sm">สร้าง QR</button>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `
})
export class TripLedgerComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);

  coupleStatus = input<CoupleStatus | null>(null);
  myPromptPay = input<string>('');
  partnerPromptPay = input<string>('');

  activeTripsChanged = output<TripLedger[]>();

  trips = signal<TripLedger[]>([]);
  selectedTripId = signal<number | null>(null);
  tripViewMode = signal<'items' | 'summary'>('items');
  isLoading = signal<boolean>(false);
  isSaving = signal<boolean>(false);

  editingTripId = signal<number | null>(null);
  deletingTrip = signal<TripLedger | null>(null);
  editingExpenseId = signal<number | null>(null);
  showCreateTripModal = signal<boolean>(false);
  showAddExpenseModal = signal<boolean>(false);
  showTripQrModal = signal<boolean>(false);
  tripQrUrl = signal<string | null>(null);
  tripInlinePromptPay = '';

  tripNameInput = '';
  tripBudgetInput = 0;
  tripStartInput = new Date().toISOString().split('T')[0];
  tripEndInput = new Date().toISOString().split('T')[0];
  tripStartSig = signal<string>(new Date().toISOString().split('T')[0]);
  tripEndSig = signal<string>(new Date().toISOString().split('T')[0]);
  calViewYear = signal<number>(new Date().getFullYear());
  calViewMonth = signal<number>(new Date().getMonth());
  calPickPhase = signal<'start' | 'end'>('start');

  calMonthTitle = computed(() => {
    const fullMonths = [
      'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
      'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ];
    return `${fullMonths[this.calViewMonth()]} ${this.calViewYear() + 543}`;
  });

  tripDaysCount = computed(() => {
    const s = new Date(this.tripStartSig());
    const e = new Date(this.tripEndSig());
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    const diff = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
    return Math.max(1, diff);
  });

  calDays = computed(() => {
    const y = this.calViewYear();
    const m = this.calViewMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const startIso = this.tripStartSig();
    const endIso = this.tripEndSig();
    const todayIso = new Date().toISOString().slice(0, 10);

    const cells: Array<{ day: number; iso: string; isStart: boolean; isEnd: boolean; isInRange: boolean; isToday: boolean } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        iso,
        isStart: iso === startIso,
        isEnd: iso === endIso,
        isInRange: !!startIso && !!endIso && iso > startIso && iso < endIso,
        isToday: iso === todayIso
      });
    }
    return cells;
  });

  shiftCalMonth(delta: number): void {
    let m = this.calViewMonth() + delta;
    let y = this.calViewYear();
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    this.calViewMonth.set(m);
    this.calViewYear.set(y);
  }

  onCalDayTap(iso: string): void {
    if (this.calPickPhase() === 'start') {
      this.tripStartSig.set(iso);
      this.tripEndSig.set(iso);
      this.tripStartInput = iso;
      this.tripEndInput = iso;
      this.calPickPhase.set('end');
    } else {
      if (iso < this.tripStartSig()) {
        this.tripStartSig.set(iso);
        this.tripEndSig.set(iso);
        this.tripStartInput = iso;
        this.tripEndInput = iso;
        this.calPickPhase.set('end');
      } else {
        this.tripEndSig.set(iso);
        this.tripEndInput = iso;
        this.calPickPhase.set('start');
      }
    }
  }

  formatThaiShortDate(iso: string): string {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const m = (iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return iso;
    return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
  }

  expTitleInput = '';
  expAmountInput = 0;
  expCategoryInput = 'อาหาร';
  expPaidByInput = 0;
  expSplitTypeInput: 'EQUAL' | 'OWNER_ONLY' | 'PARTNER_ONLY' = 'EQUAL';
  expDateInput = new Date().toISOString().split('T')[0];

  selectedTrip = computed(() => {
    const id = this.selectedTripId();
    const list = this.trips();
    return list.find(t => t.id === id) || list[0] || null;
  });

  tripSummary = computed(() => {
    const trip = this.selectedTrip();
    if (!trip) {
      return {
        totalSpent: 0,
        pct: 0,
        barWidth: 0,
        ownerPaid: 0,
        partnerPaid: 0,
        transferAmount: 0,
        payerName: '',
        receiverName: '',
        receiverIsOwner: true
      };
    }

    let totalSpent = 0;
    let ownerPaid = 0;
    let partnerPaid = 0;
    let ownerShare = 0;
    let partnerShare = 0;

    for (const e of trip.expenses) {
      totalSpent += e.amount;
      if (e.paidByUserId === trip.userId) {
        ownerPaid += e.amount;
      } else {
        partnerPaid += e.amount;
      }

      if (e.splitType === 'OWNER_ONLY') {
        ownerShare += e.amount;
      } else if (e.splitType === 'PARTNER_ONLY') {
        partnerShare += e.amount;
      } else {
        ownerShare += e.amount / 2;
        partnerShare += e.amount / 2;
      }
    }

    // Positive => partner owes owner; Negative => owner owes partner
    const netOwnerBalance = Number((ownerPaid - ownerShare).toFixed(2));
    const transferAmount = Math.abs(netOwnerBalance);
    const receiverIsOwner = netOwnerBalance >= 0;
    const ownerName = trip.ownerUsername || 'ฉัน';
    const partnerName = trip.partnerUsername || 'คู่รัก';

    const pct = trip.budget > 0 ? (totalSpent / trip.budget) * 100 : 0;
    return {
      totalSpent,
      pct,
      barWidth: Math.min(pct, 100),
      ownerPaid,
      partnerPaid,
      transferAmount,
      payerName: receiverIsOwner ? partnerName : ownerName,
      receiverName: receiverIsOwner ? ownerName : partnerName,
      receiverIsOwner
    };
  });

  ngOnInit(): void {
    this.loadTrips();
  }

  loadTrips(): void {
    this.isLoading.set(true);
    this.transactionService.getTrips().subscribe({
      next: (list) => {
        this.isLoading.set(false);
        this.trips.set(list);
        const curId = this.selectedTripId();
        if ((!curId || !list.some(t => t.id === curId)) && list.length > 0) {
          this.selectedTripId.set(list[0].id);
        } else if (list.length === 0) {
          this.selectedTripId.set(null);
        }
        this.activeTripsChanged.emit(list.filter(t => t.status === 'ACTIVE'));
      },
      error: () => this.isLoading.set(false)
    });
  }

  formatThaiDateRange(startStr: string, endStr: string): string {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const parse = (raw: string) => {
      const m = (raw || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return null;
      return { y: Number(m[1]) + 543, m: Number(m[2]) - 1, d: Number(m[3]) };
    };
    const s = parse(startStr);
    const e = parse(endStr);
    if (!s || !e) return `${startStr || ''} - ${endStr || ''}`.trim();
    if (s.y === e.y && s.m === e.m) {
      if (s.d === e.d) return `${s.d} ${months[s.m]} ${s.y}`;
      return `${s.d} - ${e.d} ${months[s.m]} ${s.y}`;
    }
    if (s.y === e.y) {
      return `${s.d} ${months[s.m]} - ${e.d} ${months[e.m]} ${e.y}`;
    }
    return `${s.d} ${months[s.m]} ${s.y} - ${e.d} ${months[e.m]} ${e.y}`;
  }

  openCreateTripModal(): void {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    this.editingTripId.set(null);
    this.tripNameInput = '';
    this.tripBudgetInput = 0;
    this.tripStartInput = today;
    this.tripEndInput = today;
    this.tripStartSig.set(today);
    this.tripEndSig.set(today);
    this.calViewYear.set(now.getFullYear());
    this.calViewMonth.set(now.getMonth());
    this.calPickPhase.set('start');
    this.showCreateTripModal.set(true);
  }

  openEditTripModal(trip: TripLedger): void {
    this.editingTripId.set(trip.id);
    this.tripNameInput = trip.name;
    this.tripBudgetInput = trip.budget;
    const sDate = (trip.startDate || '').slice(0, 10);
    const eDate = (trip.endDate || '').slice(0, 10);
    this.tripStartInput = sDate;
    this.tripEndInput = eDate;
    this.tripStartSig.set(sDate);
    this.tripEndSig.set(eDate);
    const m = sDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      this.calViewYear.set(Number(m[1]));
      this.calViewMonth.set(Number(m[2]) - 1);
    }
    this.calPickPhase.set('start');
    this.showCreateTripModal.set(true);
  }

  submitCreateTrip(): void {
    if (!this.tripNameInput.trim() || this.isSaving()) return;
    this.isSaving.set(true);
    const payload = {
      name: this.tripNameInput.trim(),
      budget: Number(this.tripBudgetInput || 0),
      startDate: this.tripStartInput,
      endDate: this.tripEndInput
    };
    const editId = this.editingTripId();
    if (editId !== null) {
      this.transactionService.updateTrip(editId, payload).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showCreateTripModal.set(false);
          this.editingTripId.set(null);
          this.loadTrips();
          this.toastService.show('แก้ไขข้อมูลทริปเรียบร้อยแล้ว', 'success');
        },
        error: () => this.isSaving.set(false)
      });
      return;
    }

    this.transactionService.createTrip(payload).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.showCreateTripModal.set(false);
        this.selectedTripId.set(res.id);
        this.loadTrips();
        this.toastService.show('สร้างสมุดบัญชีทริปเรียบร้อย', 'couple');
      },
      error: () => this.isSaving.set(false)
    });
  }

  confirmDeleteTrip(): void {
    const trip = this.deletingTrip();
    if (!trip || this.isSaving()) return;
    this.isSaving.set(true);
    this.transactionService.deleteTrip(trip.id).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.deletingTrip.set(null);
        this.loadTrips();
        this.toastService.show(`ลบทริป "${trip.name}" เรียบร้อยแล้ว`, 'info');
      },
      error: () => this.isSaving.set(false)
    });
  }

  openAddExpenseModal(): void {
    const trip = this.selectedTrip();
    if (!trip) return;
    this.editingExpenseId.set(null);
    this.expTitleInput = '';
    this.expAmountInput = 0;
    this.expCategoryInput = 'อาหาร';
    this.expPaidByInput = this.coupleStatus()?.currentUserId || trip.userId;
    this.expSplitTypeInput = 'EQUAL';
    this.expDateInput = new Date().toISOString().split('T')[0];
    this.showAddExpenseModal.set(true);
  }

  openEditExpenseModal(exp: { id: number; paidByUserId: number; title: string; category: string; amount: number; splitType: 'EQUAL' | 'OWNER_ONLY' | 'PARTNER_ONLY'; expenseDate: string }): void {
    this.editingExpenseId.set(exp.id);
    this.expTitleInput = exp.title;
    this.expAmountInput = exp.amount;
    this.expCategoryInput = exp.category || 'อาหาร';
    this.expPaidByInput = exp.paidByUserId;
    this.expSplitTypeInput = exp.splitType || 'EQUAL';
    this.expDateInput = (exp.expenseDate || '').slice(0, 10);
    this.showAddExpenseModal.set(true);
  }

  submitAddExpense(): void {
    const trip = this.selectedTrip();
    if (!trip || !this.expTitleInput.trim() || Number(this.expAmountInput) <= 0 || this.isSaving()) return;
    this.isSaving.set(true);
    const payload = {
      paidByUserId: this.expPaidByInput,
      title: this.expTitleInput.trim(),
      category: this.expCategoryInput,
      amount: Number(this.expAmountInput),
      splitType: this.expSplitTypeInput,
      expenseDate: this.expDateInput
    };
    const editExpId = this.editingExpenseId();
    if (editExpId !== null) {
      this.transactionService.updateTripExpense(trip.id, editExpId, payload).subscribe({
        next: () => {
          this.isSaving.set(false);
          this.showAddExpenseModal.set(false);
          this.editingExpenseId.set(null);
          this.loadTrips();
          this.toastService.show('แก้ไขรายการทริปเรียบร้อยแล้ว', 'success');
        },
        error: () => this.isSaving.set(false)
      });
      return;
    }

    this.transactionService.addTripExpense(trip.id, payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showAddExpenseModal.set(false);
        this.loadTrips();
        this.toastService.show('บันทึกรายการทริปแล้ว', 'success');
      },
      error: () => this.isSaving.set(false)
    });
  }

  removeExpense(tripId: number, expenseId: number): void {
    this.transactionService.deleteTripExpense(tripId, expenseId).subscribe({
      next: () => this.loadTrips()
    });
  }

  markTripCompleted(tripId: number): void {
    this.transactionService.completeTrip(tripId).subscribe({
      next: () => {
        this.loadTrips();
        this.toastService.show('ปิดทริปเรียบร้อยแล้ว', 'couple');
      }
    });
  }

  async openTripQrModal(): Promise<void> {
    this.tripQrUrl.set(null);
    this.tripInlinePromptPay = '';
    this.showTripQrModal.set(true);

    const summary = this.tripSummary();
    const trip = this.selectedTrip();
    const me = this.authService.currentUsername() || '';
    const receiverIsMe = summary.receiverName === me || (trip && summary.receiverIsOwner && trip.userId === this.coupleStatus()?.currentUserId);
    const id = normalizePromptPayId(receiverIsMe ? this.myPromptPay() : this.partnerPromptPay());
    if (id) {
      this.tripInlinePromptPay = id;
      const url = await generatePromptPayQR(id, summary.transferAmount);
      this.tripQrUrl.set(url);
    }
  }

  async generateTripQrInline(): Promise<void> {
    const id = normalizePromptPayId(this.tripInlinePromptPay);
    if (id.length !== 10 && id.length !== 13) return;
    const url = await generatePromptPayQR(id, this.tripSummary().transferAmount);
    this.tripQrUrl.set(url);
  }

  maskedTripPromptPay(): string {
    return maskPromptPayId(this.tripInlinePromptPay);
  }
}
