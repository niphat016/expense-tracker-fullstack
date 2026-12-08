import { Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Transaction } from './transaction.model';
import { ToastService } from './toast.service';

export interface CalendarDayCell {
  date: string;
  day: number;
  income: number;
  expense: number;
  net: number;
  transactionCount: number;
  intensityLevel: number;
}

export interface CalendarMonthResponse {
  year: number;
  month: number;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  maxDailyExpense: number;
  days: CalendarDayCell[];
}

export interface CalendarDayResponse {
  date: string;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  transactions: Transaction[];
}

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

@Component({
  selector: 'app-spending-calendar',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="cal-shell">
      <!-- Header + Mode Switch -->
      <div class="cal-header">
        <div class="cal-nav">
          <button type="button" class="cal-nav-btn" (click)="shiftPeriod(-1)" aria-label="ก่อนหน้า">
            <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2.2" />
          </button>
          <div class="cal-month-title">{{ monthHeaderLabel() }}</div>
          <button type="button" class="cal-nav-btn" (click)="shiftPeriod(1)" aria-label="ถัดไป">
            <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2.2" />
          </button>
        </div>

        <div class="cal-controls">
          <div class="cal-view-tabs">
            <button type="button" [class.active]="viewMode() === 'monthly'" (click)="viewMode.set('monthly')">เดือน</button>
            <button type="button" [class.active]="viewMode() === 'weekly'" (click)="viewMode.set('weekly')">สัปดาห์</button>
            <button type="button" [class.active]="viewMode() === 'daily'" (click)="openTodayOrSelected()">รายวัน</button>
          </div>
          <button type="button" class="cal-heat-btn" [class.active]="showHeatmap()" (click)="showHeatmap.set(!showHeatmap())">
            🔥 Heatmap
          </button>
        </div>
      </div>

      <!-- Monthly KPI strip -->
      @if (monthData(); as m) {
        <div class="cal-kpi-strip">
          <div class="cal-kpi">
            <span>รายรับ</span>
            <strong class="inc">+฿{{ m.totalIncome | number:'1.0-0' }}</strong>
          </div>
          <div class="cal-kpi">
            <span>รายจ่าย</span>
            <strong class="exp">-฿{{ m.totalExpense | number:'1.0-0' }}</strong>
          </div>
          <div class="cal-kpi">
            <span>สุทธิ</span>
            <strong [class.inc]="m.netBalance >= 0" [class.exp]="m.netBalance < 0">
              {{ m.netBalance >= 0 ? '+' : '' }}฿{{ m.netBalance | number:'1.0-0' }}
            </strong>
          </div>
        </div>
      }

      @if (isLoading()) {
        <div class="cal-loading">กำลังโหลดปฏิทินรายรับ-รายจ่าย...</div>
      } @else if (viewMode() === 'monthly') {
        <!-- Weekday Headers -->
        <div class="cal-weekdays">
          @for (wd of ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']; track wd) {
            <div>{{ wd }}</div>
          }
        </div>

        <!-- Month Grid -->
        <div class="cal-grid">
          @for (blank of leadingBlanks(); track $index) {
            <div class="cal-cell blank"></div>
          }
          @for (d of daysList(); track d.date) {
            <button
              type="button"
              class="cal-cell"
              [class.today]="d.date === todayIso"
              [class.selected]="selectedDate() === d.date"
              [class.heat-1]="showHeatmap() && d.intensityLevel === 1"
              [class.heat-2]="showHeatmap() && d.intensityLevel === 2"
              [class.heat-3]="showHeatmap() && d.intensityLevel === 3"
              [class.heat-4]="showHeatmap() && d.intensityLevel === 4"
              (click)="selectDay(d.date)">
              <span class="cal-day-num">{{ d.day }}</span>
              <div class="cal-dots">
                @if (d.income > 0) { <span class="dot inc"></span> }
                @if (d.expense > 0) { <span class="dot exp"></span> }
              </div>
              @if (d.expense > 0) {
                <span class="cal-mini-exp">-{{ compactNum(d.expense) }}</span>
              } @else if (d.income > 0) {
                <span class="cal-mini-inc">+{{ compactNum(d.income) }}</span>
              }
            </button>
          }
        </div>

        @if (showHeatmap()) {
          <div class="cal-legend">
            <span>ใช้จ่ายน้อย</span>
            <span class="lg-box l1"></span>
            <span class="lg-box l2"></span>
            <span class="lg-box l3"></span>
            <span class="lg-box l4"></span>
            <span>ใช้จ่ายมาก</span>
          </div>
        }
      } @else if (viewMode() === 'weekly') {
        <div class="cal-week-list">
          @for (d of currentWeekDays(); track d.date) {
            <button type="button" class="cal-week-row" (click)="selectDay(d.date)">
              <div>
                <div class="cal-week-date">{{ formatThaiFull(d.date) }}</div>
                <div class="cal-week-count">{{ d.transactionCount }} รายการ</div>
              </div>
              <div class="cal-week-amounts">
                @if (d.income > 0) { <span class="inc">+฿{{ d.income | number:'1.0-0' }}</span> }
                @if (d.expense > 0) { <span class="exp">-฿{{ d.expense | number:'1.0-0' }}</span> }
                @if (d.income === 0 && d.expense === 0) { <span style="color:#64748B;">ไม่มีรายการ</span> }
              </div>
            </button>
          }
        </div>
      } @else {
        <!-- Daily inline view -->
        <div class="cal-day-inline">
          <div class="cal-day-head">
            <strong>{{ formatThaiFull(selectedDate()) }}</strong>
            <button type="button" class="cal-add-btn" (click)="requestAddForDate.emit(selectedDate())">
              + เพิ่มรายการวันนี้
            </button>
          </div>
          @if (dayDetail(); as dd) {
            @if (dd.transactions.length === 0) {
              <div class="cal-empty-day">ไม่มีรายรับ-รายจ่ายในวันที่เลือก</div>
            } @else {
              <div class="cal-tx-list">
                @for (t of dd.transactions; track t.transID) {
                  <div class="cal-tx-row">
                    <div class="cal-tx-info">
                      <div class="cal-tx-title">{{ t.description || t.categoryName }}</div>
                      <div class="cal-tx-sub">{{ t.categoryName }} • {{ t.paymentMethod || 'เงินสด' }}</div>
                    </div>
                    <div class="cal-tx-right">
                      <span [class.inc]="t.transType === 'INCOME'" [class.exp]="t.transType !== 'INCOME'">
                        {{ t.transType === 'INCOME' ? '+' : '-' }}฿{{ t.amount | number:'1.0-2' }}
                      </span>
                      <div class="cal-tx-btns">
                        <button type="button" (click)="requestEditTx.emit(t)">✏️</button>
                        <button type="button" (click)="requestDeleteTx.emit(t)">🗑️</button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          }
        </div>
      }

      <!-- Bottom Sheet for tapped day in Monthly/Weekly mode -->
      @if (showDaySheet() && dayDetail(); as dd) {
        <div class="cal-sheet-backdrop" (click)="showDaySheet.set(false)">
          <div class="cal-sheet" (click)="$event.stopPropagation()">
            <div class="cal-sheet-head">
              <div>
                <h3>{{ formatThaiFull(dd.date) }}</h3>
                <div class="cal-sheet-sub">
                  รับ <span class="inc">+฿{{ dd.totalIncome | number:'1.0-0' }}</span> •
                  จ่าย <span class="exp">-฿{{ dd.totalExpense | number:'1.0-0' }}</span>
                </div>
              </div>
              <button type="button" class="cal-close-btn" (click)="showDaySheet.set(false)">✕</button>
            </div>

            <button type="button" class="cal-add-btn full" (click)="addFromSheet(dd.date)">
              + เพิ่มรายการในวันที่ {{ formatThaiFull(dd.date) }}
            </button>

            @if (dd.transactions.length === 0) {
              <div class="cal-empty-day">ไม่มีธุรกรรมในวันนี้</div>
            } @else {
              <div class="cal-tx-list">
                @for (t of dd.transactions; track t.transID) {
                  <div class="cal-tx-row">
                    <div class="cal-tx-info">
                      <div class="cal-tx-title">{{ t.description || t.categoryName }}</div>
                      <div class="cal-tx-sub">{{ t.categoryName }} • {{ t.paymentMethod || 'เงินสด' }}</div>
                    </div>
                    <div class="cal-tx-right">
                      <span [class.inc]="t.transType === 'INCOME'" [class.exp]="t.transType !== 'INCOME'">
                        {{ t.transType === 'INCOME' ? '+' : '-' }}฿{{ t.amount | number:'1.0-2' }}
                      </span>
                      <div class="cal-tx-btns">
                        <button type="button" (click)="showDaySheet.set(false); requestEditTx.emit(t)">✏️</button>
                        <button type="button" (click)="showDaySheet.set(false); requestDeleteTx.emit(t)">🗑️</button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .cal-shell { display: flex; flex-direction: column; gap: 12px; color: #F8FAFC; }
    .cal-header { display: flex; flex-direction: column; gap: 8px; background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(148,163,184,0.16); border-radius: 16px; padding: 12px; }
    .cal-nav { display: flex; align-items: center; justify-content: space-between; }
    .cal-nav-btn { width: 32px; height: 32px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.22); background: rgba(30,41,59,0.8); color: #F8FAFC; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
    .cal-month-title { font-size: 15px; font-weight: 800; color: #34D399; }
    .cal-controls { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .cal-view-tabs { display: flex; gap: 4px; background: rgba(2,6,23,0.45); padding: 3px; border-radius: 10px; }
    .cal-view-tabs button { border: none; background: transparent; color: #94A3B8; padding: 5px 10px; border-radius: 7px; font-size: 11.5px; font-weight: 600; cursor: pointer; }
    .cal-view-tabs button.active { background: linear-gradient(135deg, #10B981, #059669); color: #FFFFFF; font-weight: 700; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25); }
    .cal-heat-btn { border: 1px solid rgba(251,146,60,0.35); background: rgba(30,41,59,0.7); color: #FDBA74; padding: 5px 10px; border-radius: 9px; font-size: 11px; font-weight: 700; cursor: pointer; }
    .cal-heat-btn.active { background: rgba(249,115,22,0.25); border-color: #FB923C; }
    .cal-kpi-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .cal-kpi { background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(148,163,184,0.14); border-radius: 12px; padding: 8px 10px; display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: #94A3B8; }
    .cal-kpi strong { font-size: 13px; }
    .inc { color: #34D399; }
    .exp { color: #FB7185; }
    .cal-weekdays { display: grid; grid-template-columns: repeat(7, 1fr); text-align: center; font-size: 11px; font-weight: 700; color: #94A3B8; }
    .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
    .cal-cell {
      min-height: 54px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.12);
      background: rgba(15, 23, 42, 0.72); color: #F8FAFC; padding: 4px 2px;
      display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 2px; cursor: pointer;
    }
    .cal-cell.blank { background: transparent; border-color: transparent; cursor: default; }
    .cal-cell.today { border-color: #10B981; box-shadow: inset 0 0 0 1px rgba(16,185,129,0.5); }
    .cal-cell.selected { background: rgba(16,185,129,0.2); border-color: #34D399; }
    .cal-cell.heat-1 { background: rgba(16, 185, 129, 0.16); }
    .cal-cell.heat-2 { background: rgba(245, 158, 11, 0.22); }
    .cal-cell.heat-3 { background: rgba(249, 115, 22, 0.30); }
    .cal-cell.heat-4 { background: rgba(244, 63, 94, 0.35); }
    .cal-day-num { font-size: 11.5px; font-weight: 700; }
    .cal-dots { display: flex; gap: 3px; min-height: 5px; }
    .dot { width: 5px; height: 5px; border-radius: 999px; }
    .dot.inc { background: #34D399; }
    .dot.exp { background: #FB7185; }
    .cal-mini-exp { font-size: 9px; color: #FDA4AF; line-height: 1; }
    .cal-mini-inc { font-size: 9px; color: #6EE7B7; line-height: 1; }
    .cal-legend { display: flex; align-items: center; justify-content: flex-end; gap: 5px; font-size: 10.5px; color: #94A3B8; }
    .lg-box { width: 12px; height: 12px; border-radius: 3px; }
    .lg-box.l1 { background: rgba(16, 185, 129, 0.25); }
    .lg-box.l2 { background: rgba(245, 158, 11, 0.35); }
    .lg-box.l3 { background: rgba(249, 115, 22, 0.45); }
    .lg-box.l4 { background: rgba(244, 63, 94, 0.55); }
    .cal-week-list { display: flex; flex-direction: column; gap: 8px; }
    .cal-week-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(148,163,184,0.16); background: rgba(15,23,42,0.75); color: #F8FAFC; cursor: pointer; text-align: left; }
    .cal-week-date { font-size: 13px; font-weight: 700; }
    .cal-week-count { font-size: 11px; color: #94A3B8; }
    .cal-week-amounts { display: flex; flex-direction: column; align-items: flex-end; font-size: 12.5px; font-weight: 700; }
    .cal-loading, .cal-empty-day { text-align: center; padding: 24px 12px; color: #94A3B8; font-size: 12.5px; }
    .cal-sheet-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.78); z-index: 1000; display: flex; align-items: flex-end; justify-content: center; }
    .cal-sheet { width: 100%; max-width: 480px; max-height: 82vh; overflow-y: auto; background: #0F172A; border-top-left-radius: 22px; border-top-right-radius: 22px; border-top: 1px solid rgba(52,211,153,0.28); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .cal-sheet-head { display: flex; justify-content: space-between; align-items: flex-start; }
    .cal-sheet-head h3 { margin: 0; font-size: 15px; font-weight: 800; }
    .cal-sheet-sub { font-size: 12px; color: #CBD5E1; margin-top: 3px; }
    .cal-close-btn { border: none; background: rgba(30,41,59,0.85); color: #CBD5E1; width: 30px; height: 30px; border-radius: 8px; cursor: pointer; }
    .cal-add-btn { border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; padding: 8px 12px; border-radius: 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .cal-add-btn.full { width: 100%; padding: 10px; }
    .cal-tx-list { display: flex; flex-direction: column; gap: 8px; }
    .cal-tx-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px; border-radius: 12px; background: rgba(30,41,59,0.65); border: 1px solid rgba(148,163,184,0.14); }
    .cal-tx-title { font-size: 13px; font-weight: 700; }
    .cal-tx-sub { font-size: 11px; color: #94A3B8; }
    .cal-tx-right { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; }
    .cal-tx-btns { display: flex; gap: 4px; }
    .cal-tx-btns button { border: none; background: rgba(15,23,42,0.8); border-radius: 7px; padding: 4px 6px; cursor: pointer; font-size: 12px; }
    .cal-day-inline { background: rgba(15,23,42,0.72); border: 1px solid rgba(148,163,184,0.16); border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
    .cal-day-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  `]
})
export class SpendingCalendarComponent implements OnInit, OnChanges {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  @Input() selectedMonthYm: string = new Date().toISOString().slice(0, 7);
  @Output() requestAddForDate = new EventEmitter<string>();
  @Output() requestEditTx = new EventEmitter<Transaction>();
  @Output() requestDeleteTx = new EventEmitter<Transaction>();

  year = signal<number>(new Date().getFullYear());
  month = signal<number>(new Date().getMonth() + 1);
  viewMode = signal<'monthly' | 'weekly' | 'daily'>('monthly');
  showHeatmap = signal<boolean>(true);
  isLoading = signal<boolean>(false);

  todayIso = new Date().toISOString().slice(0, 10);
  selectedDate = signal<string>(this.todayIso);
  monthData = signal<CalendarMonthResponse | null>(null);
  dayDetail = signal<CalendarDayResponse | null>(null);
  showDaySheet = signal<boolean>(false);

  monthHeaderLabel = computed(() => `${THAI_MONTHS[this.month() - 1]} ${this.year() + 543}`);
  daysList = computed(() => this.monthData()?.days || []);
  leadingBlanks = computed(() => {
    const firstDow = new Date(this.year(), this.month() - 1, 1).getDay();
    return Array.from({ length: firstDow });
  });

  currentWeekDays = computed(() => {
    const days = this.daysList();
    if (days.length === 0) return [];
    const sel = this.selectedDate();
    const idx = Math.max(0, days.findIndex(d => d.date === sel));
    const start = Math.max(0, idx - (idx % 7));
    return days.slice(start, start + 7);
  });

  ngOnInit(): void {
    this.syncYmFromInput();
    this.loadMonth();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedMonthYm'] && !changes['selectedMonthYm'].firstChange) {
      this.syncYmFromInput();
      this.loadMonth();
    }
  }

  private syncYmFromInput(): void {
    const parts = (this.selectedMonthYm || '').split('-').map(Number);
    if (parts.length === 2 && parts[0] >= 2000 && parts[1] >= 1 && parts[1] <= 12) {
      this.year.set(parts[0]);
      this.month.set(parts[1]);
    }
  }

  shiftPeriod(delta: number): void {
    const dt = new Date(this.year(), this.month() - 1 + delta, 1);
    this.year.set(dt.getFullYear());
    this.month.set(dt.getMonth() + 1);
    this.loadMonth();
  }

  loadMonth(): void {
    this.isLoading.set(true);
    this.http.get<CalendarMonthResponse>(`${environment.apiUrl}/Calendar/month?year=${this.year()}&month=${this.month()}`).subscribe({
      next: (res) => {
        this.monthData.set(res);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.show('โหลดปฏิทินรายรับ-รายจ่ายไม่สำเร็จ', 'info');
      }
    });
  }

  openTodayOrSelected(): void {
    this.viewMode.set('daily');
    this.loadDayDetail(this.selectedDate(), false);
  }

  selectDay(dateIso: string): void {
    this.selectedDate.set(dateIso);
    this.loadDayDetail(dateIso, this.viewMode() !== 'daily');
  }

  private loadDayDetail(dateIso: string, openSheet: boolean): void {
    this.http.get<CalendarDayResponse>(`${environment.apiUrl}/Calendar/day?date=${dateIso}`).subscribe({
      next: (res) => {
        this.dayDetail.set(res);
        if (openSheet) this.showDaySheet.set(true);
      },
      error: () => this.toast.show('โหลดรายการรายวันไม่สำเร็จ', 'info')
    });
  }

  addFromSheet(dateIso: string): void {
    this.showDaySheet.set(false);
    this.requestAddForDate.emit(dateIso);
  }

  compactNum(val: number): string {
    if (val >= 1000) return `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k`;
    return `${Math.round(val)}`;
  }

  formatThaiFull(iso: string): string {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return iso;
    return `${d} ${THAI_MONTHS[m - 1]} ${y + 543}`;
  }
}
