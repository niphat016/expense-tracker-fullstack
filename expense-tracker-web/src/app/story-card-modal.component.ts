import {
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';

export interface StoryCardData {
  monthLabel: string;
  monthKey: string;
  streakCount: number;
  totalIncome: number;
  totalExpense: number;
  topCategoryName: string;
  topCategoryAmount: number;
  topCategoryPct: number;
}

@Component({
  selector: 'app-story-card-modal',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="sheet-backdrop" (click)="close.emit()">
      <div class="sheet-dialog story-modal-card" (click)="$event.stopPropagation()">
        <div class="sheet-handle"></div>
        <div class="sheet-header">
          <h3 class="inline-icon-row">
            <lucide-icon name="share-2" [size]="18" [strokeWidth]="2" />
            <span>การ์ดสรุปการเงิน IG Story</span>
          </h3>
          <button type="button" (click)="close.emit()" class="sheet-close" aria-label="ปิด">
            <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
          </button>
        </div>

        <!-- Privacy Toggle -->
        <div class="story-privacy-bar">
          <div class="inline-icon-row">
            <lucide-icon [name]="hideAmounts() ? 'eye-off' : 'eye'" [size]="16" [strokeWidth]="2" />
            <span>ซ่อนยอดเงินบาทจริง (เพื่อความเป็นส่วนตัว)</span>
          </div>
          <button
            type="button"
            role="switch"
            [attr.aria-checked]="hideAmounts()"
            (click)="hideAmounts.set(!hideAmounts())"
            class="ios-switch"
            [class.on]="hideAmounts()">
            <span class="ios-switch-thumb"></span>
          </button>
        </div>

        <!-- 9:16 High-Res Canvas Preview -->
        <div class="story-preview-wrap">
          <canvas
            #storyCanvas
            width="1080"
            height="1920"
            class="story-canvas-preview">
          </canvas>
        </div>

        @if (shareStatus()) {
          <div class="slip-status success inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
            <lucide-icon name="circle-check" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>{{ shareStatus() }}</span>
          </div>
        }

        <div class="split-actions">
          <button
            type="button"
            (click)="downloadPng()"
            class="btn btn-secondary inline-icon-row justify-center">
            <lucide-icon name="download" [size]="16" [strokeWidth]="2" />
            <span>บันทึกรูปภาพ (PNG)</span>
          </button>
          <button
            type="button"
            (click)="shareStory()"
            class="btn btn-primary inline-icon-row justify-center">
            <lucide-icon name="share-2" [size]="16" [strokeWidth]="2" />
            <span>แชร์ไปยัง IG / LINE</span>
          </button>
        </div>
      </div>
    </div>
  `
})
export class StoryCardModalComponent {
  data = input.required<StoryCardData>();
  close = output<void>();

  hideAmounts = signal<boolean>(true);
  shareStatus = signal<string | null>(null);

  private canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('storyCanvas');

  savingsRate = computed(() => {
    const d = this.data();
    if (d.totalIncome <= 0) return 0;
    return Math.round(((d.totalIncome - d.totalExpense) / d.totalIncome) * 100);
  });

  constructor() {
    effect(() => {
      const el = this.canvasRef()?.nativeElement;
      const d = this.data();
      const hidden = this.hideAmounts();
      if (!el) return;
      this.drawStoryCard(el, d, hidden);
    });
  }

  private drawStoryCard(canvas: HTMLCanvasElement, d: StoryCardData, hideAmounts: boolean) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    const font = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Thai", sans-serif';

    // 1. Background gradient (Mobile Banking Dark Mode)
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#0F172A');
    bgGrad.addColorStop(0.45, '#1E1B4B');
    bgGrad.addColorStop(1, '#0B1120');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Decorative ambient glows
    const drawOrb = (x: number, y: number, r: number, color: string) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawOrb(180, 320, 420, 'rgba(37, 99, 235, 0.28)');
    drawOrb(920, 1480, 460, 'rgba(16, 185, 129, 0.22)');

    // 2. Top Brand & Month Header
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    this.roundRect(ctx, 84, 120, 360, 68, 34);
    ctx.fill();

    ctx.fillStyle = '#93C5FD';
    ctx.font = `700 28px ${font}`;
    ctx.textAlign = 'left';
    ctx.fillText('EXPENSE TRACKER', 124, 164);

    // Streak Pill
    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    this.roundRect(ctx, 680, 120, 316, 68, 34);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FCD34D';
    ctx.font = `700 28px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Streak ${d.streakCount} วัน`, 838, 164);

    // Month Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 68px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(`สรุปการเงิน ${d.monthLabel}`, W / 2, 310);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 32px ${font}`;
    ctx.fillText('Monthly Financial Snapshot', W / 2, 365);

    // 3. Savings Rate Ring Card
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    this.roundRect(ctx, 84, 440, 912, 620, 44);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const cx = W / 2;
    const cy = 700;
    const radius = 180;
    const rate = this.savingsRate();
    const clampedPct = Math.max(0, Math.min(100, rate));

    // Track ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 30;
    ctx.stroke();

    // Progress ring
    if (clampedPct > 0) {
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + (Math.PI * 2 * clampedPct) / 100;
      const ringGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      ringGrad.addColorStop(0, '#10B981');
      ringGrad.addColorStop(1, '#34D399');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 30;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Center % text
    ctx.fillStyle = rate >= 0 ? '#34D399' : '#F87171';
    ctx.font = `800 84px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${rate}%`, cx, cy + 20);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 28px ${font}`;
    ctx.fillText('อัตราการออม', cx, cy + 70);

    // Savings Rate Caption
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 38px ${font}`;
    const savingsCaption = d.totalIncome <= 0
      ? 'ยังไม่มีรายรับในเดือนนี้'
      : rate >= 0
        ? `ออมได้ ${rate}% ของรายรับ`
        : `ใช้จ่ายเกินรายรับ ${Math.abs(rate)}%`;
    ctx.fillText(savingsCaption, cx, 985);

    // 4. Income vs Expense Mini Cards
    const fmtBaht = (v: number) =>
      `${v.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} ฿`;

    // Income Box
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    this.roundRect(ctx, 84, 1110, 436, 220, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#6EE7B7';
    ctx.font = `600 30px ${font}`;
    ctx.textAlign = 'left';
    ctx.fillText('รายรับรวม', 124, 1180);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 46px ${font}`;
    ctx.fillText(hideAmounts ? '•••• ฿' : `+${fmtBaht(d.totalIncome)}`, 124, 1265);

    // Expense Box
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    this.roundRect(ctx, 560, 1110, 436, 220, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FCA5A5';
    ctx.font = `600 30px ${font}`;
    ctx.fillText('รายจ่ายรวม', 600, 1180);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 46px ${font}`;
    ctx.fillText(hideAmounts ? '•••• ฿' : `-${fmtBaht(d.totalExpense)}`, 600, 1265);

    // 5. Top Spending Category Card
    ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
    this.roundRect(ctx, 84, 1380, 912, 280, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#93C5FD';
    ctx.font = `700 30px ${font}`;
    ctx.textAlign = 'left';
    ctx.fillText('หมวดหมู่ที่ใช้จ่ายสูงสุด', 130, 1455);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 48px ${font}`;
    const catTitle = d.topCategoryName || 'ยังไม่มีรายจ่าย';
    ctx.fillText(catTitle.length > 24 ? `${catTitle.slice(0, 23)}…` : catTitle, 130, 1535);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 34px ${font}`;
    const topSub = d.topCategoryAmount > 0
      ? hideAmounts
        ? `คิดเป็น ${d.topCategoryPct}% ของรายจ่ายทั้งหมด`
        : `${fmtBaht(d.topCategoryAmount)} (${d.topCategoryPct}% ของรายจ่ายทั้งหมด)`
      : 'เริ่มต้นจดรายจ่ายเพื่อดูหมวดหมู่ยอดฮิต';
    ctx.fillText(topSub, 130, 1605);

    // 6. Footer Watermark
    ctx.fillStyle = '#64748B';
    ctx.font = `600 28px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText('บันทึกไว วิเคราะห์ชัดด้วย AI • Expense Tracker', W / 2, 1800);
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  downloadPng() {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-story-${this.data().monthKey}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    this.showStatus('บันทึกรูปภาพ PNG เรียบร้อยแล้ว');
  }

  async shareStory() {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `expense-story-${this.data().monthKey}.png`, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `สรุปการเงิน ${this.data().monthLabel}`,
            text: `สรุปการเงินประจำเดือน ${this.data().monthLabel} จาก Expense Tracker`
          });
          return;
        } catch {
          // User cancelled share or share failed
          return;
        }
      }

      // Fallback: download PNG if Web Share file sharing is unavailable on this browser
      this.downloadPng();
      this.showStatus('เบราว์เซอร์นี้ยังไม่รองรับการแชร์ตรง ระบบดาวน์โหลดรูป PNG ให้แล้ว');
    }, 'image/png');
  }

  private showStatus(msg: string) {
    this.shareStatus.set(msg);
    setTimeout(() => this.shareStatus.set(null), 3000);
  }
}
