import { Component, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

interface WealthMilestone {
  amount: number;
  title: string;
}

@Component({
  selector: 'app-wealth-simulator',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <section class="chart-card wealth-sim-card">
      <div class="chart-card-header">
        <div>
          <h3 class="chart-title inline-icon-row">
            <lucide-icon name="clock" [size]="17" [strokeWidth]="2" />
            <span>ไทม์แมชชีนจำลองเงินเก็บ</span>
          </h3>
          <div class="chart-subtitle">ลองเลื่อนสไลเดอร์เพื่อดูพลังการออมทบต้นในอนาคต</div>
        </div>
      </div>

      <div class="wealth-hero-box">
        <div class="wealth-hero-label">ยอดเงินเก็บคาดการณ์ในอีก {{ timeframeLabel() }}</div>
        <div class="wealth-hero-amount">{{ simulation().total | number:'1.0-0' }} ฿</div>
        <div class="wealth-hero-sub">
          เงินต้น {{ simulation().principal | number:'1.0-0' }} ฿
          <span>•</span>
          ดอกเบี้ยทบต้น +{{ simulation().interest | number:'1.0-0' }} ฿
        </div>
      </div>

      <div class="wealth-slider-block">
        <div class="wealth-slider-head">
          <span>ออมได้วันละ</span>
          <strong>{{ dailySaving() | number:'1.0-0' }} ฿/วัน</strong>
        </div>
        <input
          type="range"
          min="0"
          max="500"
          step="10"
          [ngModel]="dailySaving()"
          (ngModelChange)="dailySaving.set(+$event)"
          class="wealth-range-input"
          aria-label="จำนวนเงินที่ประหยัดได้ต่อวัน"
        />
        <div class="wealth-range-scale">
          <span>0 ฿</span>
          <span>250 ฿</span>
          <span>500 ฿</span>
        </div>
      </div>

      <div class="wealth-duration-pills">
        @for (opt of durationOptions; track opt.months) {
          <button
            type="button"
            (click)="months.set(opt.months)"
            [class.active]="months() === opt.months">
            {{ opt.label }}
          </button>
        }
      </div>

      <div class="wealth-curve-wrap">
        <svg viewBox="0 0 320 96" class="wealth-curve-svg" aria-hidden="true">
          <defs>
            <linearGradient id="wealthFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#10B981" stop-opacity="0.34" />
              <stop offset="100%" stop-color="#10B981" stop-opacity="0.02" />
            </linearGradient>
          </defs>
          <path [attr.d]="simulation().areaPath" fill="url(#wealthFillGrad)" />
          <path [attr.d]="simulation().linePath" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" />
          <circle [attr.cx]="simulation().endX" [attr.cy]="simulation().endY" r="4.5" fill="#10B981" stroke="#FFFFFF" stroke-width="2" />
        </svg>
      </div>

      <div class="wealth-milestones">
        @for (m of milestones; track m.amount) {
          <div class="wealth-milestone-chip" [class.unlocked]="simulation().total >= m.amount">
            <lucide-icon [name]="simulation().total >= m.amount ? 'award' : 'target'" [size]="13" [strokeWidth]="2.2" />
            <span>{{ m.title }} ({{ m.amount | number:'1.0-0' }} ฿)</span>
          </div>
        }
      </div>
    </section>
  `
})
export class WealthSimulatorComponent {
  dailySaving = signal<number>(100);
  months = signal<number>(12);

  readonly durationOptions = [
    { label: '3 เดือน', months: 3 },
    { label: '6 เดือน', months: 6 },
    { label: '1 ปี', months: 12 },
    { label: '3 ปี', months: 36 }
  ];

  readonly milestones: WealthMilestone[] = [
    { amount: 15000, title: 'ครบค่าตั๋วเครื่องบิน' },
    { amount: 50000, title: 'ครบเป้ากระปุกคู่รัก' },
    { amount: 150000, title: 'ครบเงินดาวน์/สำรอง' }
  ];

  timeframeLabel = computed(() => {
    const found = this.durationOptions.find(o => o.months === this.months());
    return found ? found.label : `${this.months()} เดือน`;
  });

  simulation = computed(() => {
    const daily = Math.max(0, this.dailySaving());
    const totalMonths = Math.max(1, this.months());
    const monthlyAdd = daily * 30;
    const monthlyRate = 0.035 / 12;

    const points: number[] = [0];
    let balance = 0;
    for (let m = 1; m <= totalMonths; m++) {
      balance = (balance + monthlyAdd) * (1 + monthlyRate);
      points.push(balance);
    }

    const total = Math.round(balance);
    const principal = Math.round(monthlyAdd * totalMonths);
    const interest = Math.max(0, total - principal);

    const w = 320;
    const h = 96;
    const padX = 10;
    const padY = 12;
    const maxVal = Math.max(1, total);

    const coords = points.map((val, idx) => {
      const x = padX + (idx / totalMonths) * (w - padX * 2);
      const y = h - padY - (val / maxVal) * (h - padY * 2);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    const linePath = coords
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ');
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L ${last.x} ${h - padY} L ${coords[0].x} ${h - padY} Z`;

    return {
      total,
      principal,
      interest,
      linePath,
      areaPath,
      endX: last.x,
      endY: last.y
    };
  });
}
