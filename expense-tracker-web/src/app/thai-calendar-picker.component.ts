import { Component, computed, effect, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';

const THAI_MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

export function formatThaiShortDate(iso: string): string {
  const m = (iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${Number(m[3])} ${THAI_MONTHS_SHORT[Number(m[2]) - 1]} ${Number(m[1]) + 543}`;
}

@Component({
  selector: 'app-thai-calendar-picker',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    @if (!inline()) {
      <button
        type="button"
        (click)="toggleOpen()"
        class="form-control"
        style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;text-align:left;width:100%;">
        <span style="display:inline-flex;align-items:center;gap:7px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          <lucide-icon name="calendar" [size]="15" [strokeWidth]="2.1" style="color:#10B981;flex-shrink:0;" />
          <span>{{ triggerLabel() }}</span>
        </span>
        <lucide-icon [name]="isOpen() ? 'chevron-up' : 'chevron-down'" [size]="15" [strokeWidth]="2" style="color:#64748B;flex-shrink:0;" />
      </button>
    }

    @if (inline() || isOpen()) {
      <div class="emerald-cal-card" [style.margin-top]="inline() ? '0' : '8px'" [style.margin-bottom]="inline() ? '0' : '4px'">
        @if (mode() === 'range') {
          <div class="emerald-cal-summary">
            <span>
              @if (startDate() || endDate()) {
                ตั้งแต่: {{ formatDate(startDate()) || '-' }} → ถึง: {{ formatDate(endDate() || startDate()) || '-' }} ({{ daysCount() }} วัน)
              } @else {
                แตะเลือกวันเริ่มต้น และวันสิ้นสุด
              }
            </span>
            @if (allowClear() && (startDate() || endDate())) {
              <button
                type="button"
                (click)="clearRange()"
                style="border:none;background:rgba(239,68,68,0.16);color:#EF4444;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;">
                ล้างวันที่
              </button>
            }
          </div>
        } @else if (allowClear() && startDate()) {
          <div class="emerald-cal-summary">
            <span>วันที่เลือก: {{ formatDate(startDate()) }}</span>
            <button
              type="button"
              (click)="clearRange()"
              style="border:none;background:rgba(239,68,68,0.16);color:#EF4444;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:700;cursor:pointer;">
              ล้างวันที่
            </button>
          </div>
        }

        <div class="emerald-cal-header">
          <button type="button" (click)="shiftMonth(-1)" class="emerald-cal-nav-btn" aria-label="เดือนก่อนหน้า">
            <lucide-icon name="chevron-left" [size]="16" [strokeWidth]="2.2" />
          </button>
          <strong style="font-size: 13.5px;">{{ monthTitle() }}</strong>
          <button type="button" (click)="shiftMonth(1)" class="emerald-cal-nav-btn" aria-label="เดือนถัดไป">
            <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2.2" />
          </button>
        </div>

        <div class="emerald-cal-weekdays">
          <span>อา</span><span>จ</span><span>อ</span><span>พ</span><span>พฤ</span><span>ศ</span><span>ส</span>
        </div>

        <div class="emerald-cal-grid">
          @for (cell of days(); track $index) {
            @if (cell === null) {
              <div></div>
            } @else {
              <button
                type="button"
                (click)="onDayTap(cell.iso)"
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
    }
  `
})
export class ThaiCalendarPickerComponent {
  mode = input<'single' | 'range'>('single');
  startDate = input<string>('');
  endDate = input<string>('');
  allowClear = input<boolean>(false);
  inline = input<boolean>(false);
  placeholder = input<string>('เลือกวันที่');

  startDateChange = output<string>();
  endDateChange = output<string>();
  rangeCleared = output<void>();

  isOpen = signal<boolean>(false);
  pickPhase = signal<'start' | 'end'>('start');
  viewYear = signal<number>(new Date().getFullYear());
  viewMonth = signal<number>(new Date().getMonth());

  private syncMonthEffect = effect(() => {
    const s = (this.startDate() || '').slice(0, 10);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      this.viewYear.set(Number(m[1]));
      this.viewMonth.set(Number(m[2]) - 1);
    }
  });

  monthTitle = computed(() =>
    `${THAI_MONTHS_FULL[this.viewMonth()]} ${this.viewYear() + 543}`
  );

  triggerLabel = computed(() => {
    const s = this.startDate();
    const e = this.endDate();
    if (this.mode() === 'range') {
      if (!s && !e) return this.placeholder();
      const fs = formatThaiShortDate(s) || 'เริ่มต้น';
      const fe = formatThaiShortDate(e || s) || 'สิ้นสุด';
      return `${fs} → ${fe}`;
    }
    return formatThaiShortDate(s) || this.placeholder();
  });

  daysCount = computed(() => {
    const s = new Date(this.startDate());
    const e = new Date(this.endDate() || this.startDate());
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000) + 1);
  });

  days = computed(() => {
    const y = this.viewYear();
    const m = this.viewMonth();
    const firstDow = new Date(y, m, 1).getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const sIso = (this.startDate() || '').slice(0, 10);
    const eIso = (this.endDate() || '').slice(0, 10);
    const todayIso = new Date().toISOString().slice(0, 10);

    const cells: Array<{ day: number; iso: string; isStart: boolean; isEnd: boolean; isInRange: boolean; isToday: boolean } | null> = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isStart = !!sIso && iso === sIso;
      const isEnd = this.mode() === 'range' && !!eIso && iso === eIso;
      const isInRange = this.mode() === 'range' && !!sIso && !!eIso && iso > sIso && iso < eIso;
      cells.push({ day: d, iso, isStart, isEnd, isInRange, isToday: iso === todayIso });
    }
    return cells;
  });

  formatDate(iso: string): string {
    return formatThaiShortDate(iso);
  }

  toggleOpen(): void {
    this.isOpen.set(!this.isOpen());
  }

  shiftMonth(delta: number): void {
    let m = this.viewMonth() + delta;
    let y = this.viewYear();
    if (m < 0) { m = 11; y -= 1; }
    else if (m > 11) { m = 0; y += 1; }
    this.viewMonth.set(m);
    this.viewYear.set(y);
  }

  onDayTap(iso: string): void {
    if (this.mode() === 'single') {
      this.startDateChange.emit(iso);
      if (!this.inline()) this.isOpen.set(false);
      return;
    }

    if (this.pickPhase() === 'start') {
      this.startDateChange.emit(iso);
      this.endDateChange.emit(iso);
      this.pickPhase.set('end');
    } else {
      const curStart = (this.startDate() || '').slice(0, 10);
      if (curStart && iso < curStart) {
        this.startDateChange.emit(iso);
        this.endDateChange.emit(iso);
        this.pickPhase.set('end');
      } else {
        this.endDateChange.emit(iso);
        this.pickPhase.set('start');
        if (!this.inline()) this.isOpen.set(false);
      }
    }
  }

  clearRange(): void {
    this.startDateChange.emit('');
    this.endDateChange.emit('');
    this.pickPhase.set('start');
    this.rangeCleared.emit();
  }
}
