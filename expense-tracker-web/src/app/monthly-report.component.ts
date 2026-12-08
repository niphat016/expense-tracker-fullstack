import { Component, Input, OnChanges, OnInit, SimpleChanges, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';
import { Transaction } from './transaction.model';

export interface MonthlyReportDto {
  year: number;
  month: number;
  monthLabel: string;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  goalDepositsTotal: number;
  savingsRatePercent: number;
  previousMonthIncome: number;
  previousMonthExpense: number;
  incomeChangePercent: number;
  expenseChangePercent: number;
  categoryBreakdown: Array<{
    categoryId: number;
    categoryName: string;
    amount: number;
    count: number;
    percentage: number;
    budgetLimit: number;
    budgetUsedPercent: number;
  }>;
  paymentMethodBreakdown: Array<{
    paymentMethod: string;
    amount: number;
    count: number;
    percentage: number;
  }>;
  dailySeries: Array<{ day: number; date: string; income: number; expense: number }>;
  topTransactions: Transaction[];
  autoSummary: string;
}

@Component({
  selector: 'app-monthly-report',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="rep-shell">
      <!-- Header & Exports -->
      <div class="rep-header">
        <div>
          <div class="rep-title">รายงานการเงินประจำเดือน</div>
          <div class="rep-sub">{{ report()?.monthLabel || '' }}</div>
        </div>
        <div class="rep-export-btns">
          <button type="button" class="rep-btn" (click)="exportCsv()">
            <lucide-icon name="file-spreadsheet" [size]="15" [strokeWidth]="2" />
            <span>CSV</span>
          </button>
          <button type="button" class="rep-btn primary" (click)="exportPrintablePdf()">
            <lucide-icon name="printer" [size]="15" [strokeWidth]="2" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      @if (isLoading()) {
        <div class="rep-card">กำลังสร้างรายงานประจำเดือน...</div>
      } @else if (report(); as r) {
        <!-- Auto Summary -->
        <div class="rep-summary-banner">
          <lucide-icon name="sparkles" [size]="17" [strokeWidth]="2.2" />
          <span>{{ r.autoSummary }}</span>
        </div>

        <!-- Core KPIs -->
        <div class="rep-kpi-grid">
          <div class="rep-kpi">
            <span>รายรับรวม</span>
            <strong class="inc">+฿{{ r.totalIncome | number:'1.0-0' }}</strong>
            <small>เทียบเดือนก่อน: {{ r.incomeChangePercent >= 0 ? '+' : '' }}{{ r.incomeChangePercent }}%</small>
          </div>
          <div class="rep-kpi">
            <span>รายจ่ายรวม</span>
            <strong class="exp">-฿{{ r.totalExpense | number:'1.0-0' }}</strong>
            <small>เทียบเดือนก่อน: {{ r.expenseChangePercent >= 0 ? '+' : '' }}{{ r.expenseChangePercent }}%</small>
          </div>
          <div class="rep-kpi">
            <span>เงินออมสุทธิ (รับ - จ่าย)</span>
            <strong [class.inc]="r.netSavings >= 0" [class.exp]="r.netSavings < 0">
              ฿{{ r.netSavings | number:'1.0-0' }}
            </strong>
            <small>อัตราการออม {{ r.savingsRatePercent }}%</small>
          </div>
          <div class="rep-kpi">
            <span>ฝากเข้าเป้าหมายออม (Goals)</span>
            <strong style="color:#38BDF8;">฿{{ r.goalDepositsTotal | number:'1.0-0' }}</strong>
            <small>แยกจากยอดออมสุทธิทั่วไป</small>
          </div>
        </div>

        <!-- Category Breakdown vs Budget -->
        <div class="rep-card">
          <div class="rep-card-title">สัดส่วนรายจ่ายตามหมวดหมู่ &amp; งบประมาณ</div>
          @if (r.categoryBreakdown.length === 0) {
            <div class="rep-empty">ไม่มีรายจ่ายในเดือนนี้</div>
          } @else {
            <div class="rep-cat-list">
              @for (c of r.categoryBreakdown; track c.categoryId) {
                <div class="rep-cat-item">
                  <div class="rep-cat-top">
                    <span>{{ c.categoryName }} ({{ c.count }} รายการ)</span>
                    <strong>฿{{ c.amount | number:'1.0-0' }} ({{ c.percentage }}%)</strong>
                  </div>
                  <div class="rep-bar-bg">
                    <div class="rep-bar-fill" [style.width.%]="c.percentage"></div>
                  </div>
                  @if (c.budgetLimit > 0) {
                    <div class="rep-budget-note" [class.over]="c.budgetUsedPercent > 100">
                      งบที่ตั้งไว้: ฿{{ c.budgetLimit | number:'1.0-0' }} (ใช้ไป {{ c.budgetUsedPercent }}%)
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>

        <!-- Payment Method Breakdown -->
        <div class="rep-card">
          <div class="rep-card-title">ช่องทางชำระเงิน</div>
          @if (r.paymentMethodBreakdown.length === 0) {
            <div class="rep-empty">ไม่มีข้อมูลช่องทางชำระเงิน</div>
          } @else {
            <div class="rep-pay-grid">
              @for (p of r.paymentMethodBreakdown; track p.paymentMethod) {
                <div class="rep-pay-pill">
                  <span>{{ p.paymentMethod }}</span>
                  <strong>฿{{ p.amount | number:'1.0-0' }} ({{ p.percentage }}%)</strong>
                </div>
              }
            </div>
          }
        </div>

        <!-- Top 5 Expenses -->
        <div class="rep-card">
          <div class="rep-card-title">รายจ่ายสูงสุด 5 อันดับแรก</div>
          @if (r.topTransactions.length === 0) {
            <div class="rep-empty">ไม่มีรายการ</div>
          } @else {
            <div class="rep-top-list">
              @for (t of r.topTransactions; track t.transID) {
                <div class="rep-top-row">
                  <div>
                    <div class="rep-top-name">{{ t.description || t.categoryName }}</div>
                    <div class="rep-top-sub">{{ t.transDate }} • {{ t.categoryName }}</div>
                  </div>
                  <strong class="exp">-฿{{ t.amount | number:'1.0-2' }}</strong>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .rep-shell { display: flex; flex-direction: column; gap: 12px; color: #F8FAFC; }
    .rep-header { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; background: rgba(15,23,42,0.75); border: 1px solid rgba(52,211,153,0.2); border-radius: 16px; padding: 12px 14px; }
    .rep-title { font-size: 15px; font-weight: 800; }
    .rep-sub { font-size: 12px; color: #34D399; font-weight: 700; }
    .rep-export-btns { display: flex; gap: 6px; }
    .rep-btn { display: inline-flex; align-items: center; gap: 5px; padding: 7px 11px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.8); color: #E2E8F0; font-size: 12px; font-weight: 700; cursor: pointer; }
    .rep-btn.primary { background: linear-gradient(135deg, #10B981, #059669); border-color: transparent; color: #fff; }
    .rep-summary-banner { display: flex; gap: 9px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: rgba(16,185,129,0.14); border: 1px solid rgba(52,211,153,0.3); font-size: 12.5px; line-height: 1.5; color: #ECFDF5; }
    .rep-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .rep-kpi { background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.15); border-radius: 14px; padding: 11px 12px; display: flex; flex-direction: column; gap: 3px; }
    .rep-kpi span { font-size: 11px; color: #94A3B8; }
    .rep-kpi strong { font-size: 16px; font-weight: 800; }
    .rep-kpi small { font-size: 10.5px; color: #CBD5E1; }
    .inc { color: #34D399; }
    .exp { color: #FB7185; }
    .rep-card { background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.15); border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 10px; }
    .rep-card-title { font-size: 13.5px; font-weight: 800; color: #F8FAFC; }
    .rep-empty { font-size: 12px; color: #94A3B8; text-align: center; padding: 12px; }
    .rep-cat-list { display: flex; flex-direction: column; gap: 10px; }
    .rep-cat-top { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
    .rep-bar-bg { height: 7px; border-radius: 999px; background: rgba(30,41,59,0.9); overflow: hidden; }
    .rep-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #10B981, #34D399); }
    .rep-budget-note { font-size: 10.5px; color: #94A3B8; margin-top: 3px; }
    .rep-budget-note.over { color: #FB7185; font-weight: 700; }
    .rep-pay-grid { display: flex; flex-wrap: wrap; gap: 8px; }
    .rep-pay-pill { flex: 1 1 130px; background: rgba(30,41,59,0.7); border: 1px solid rgba(148,163,184,0.16); border-radius: 12px; padding: 9px 11px; display: flex; flex-direction: column; gap: 2px; font-size: 11.5px; }
    .rep-top-list { display: flex; flex-direction: column; gap: 8px; }
    .rep-top-row { display: flex; justify-content: space-between; align-items: center; padding-bottom: 7px; border-bottom: 1px solid rgba(148,163,184,0.12); font-size: 12.5px; }
    .rep-top-name { font-weight: 700; }
    .rep-top-sub { font-size: 11px; color: #94A3B8; }
  `]
})
export class MonthlyReportComponent implements OnInit, OnChanges {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  @Input() selectedMonthYm: string = new Date().toISOString().slice(0, 7);

  report = signal<MonthlyReportDto | null>(null);
  isLoading = signal<boolean>(false);

  ngOnInit(): void {
    this.loadReport();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedMonthYm'] && !changes['selectedMonthYm'].firstChange) {
      this.loadReport();
    }
  }

  loadReport(): void {
    const parts = (this.selectedMonthYm || '').split('-').map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = parts[1] || (new Date().getMonth() + 1);
    this.isLoading.set(true);
    this.http.get<MonthlyReportDto>(`${environment.apiUrl}/reports/monthly?year=${y}&month=${m}`).subscribe({
      next: (res) => {
        this.report.set(res);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.show('ไม่สามารถโหลดรายงานประจำเดือนได้', 'info');
      }
    });
  }

  exportCsv(): void {
    const r = this.report();
    if (!r) return;
    const rows = [
      ['รายงานการเงินประจำเดือน', r.monthLabel],
      ['รายรับรวม', r.totalIncome.toFixed(2)],
      ['รายจ่ายรวม', r.totalExpense.toFixed(2)],
      ['เงินออมสุทธิ (รับ-จ่าย)', r.netSavings.toFixed(2)],
      ['ฝากเข้าเป้าหมายออม (Goals)', r.goalDepositsTotal.toFixed(2)],
      [],
      ['หมวดหมู่', 'จำนวนรายการ', 'ยอดใช้จ่าย', 'สัดส่วน (%)', 'งบประมาณ'],
      ...r.categoryBreakdown.map(c => [c.categoryName, String(c.count), c.amount.toFixed(2), String(c.percentage), c.budgetLimit.toFixed(2)])
    ];
    const csv = '\uFEFF' + rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendly-report-${r.year}-${String(r.month).padStart(2, '0')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    this.toast.show('ดาวน์โหลดรายงาน CSV แล้ว', 'success');
  }

  exportPrintablePdf(): void {
    const r = this.report();
    if (!r || typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=840,height=920');
    if (!win) {
      this.toast.show('กรุณาอนุญาตป๊อปอัปเพื่อส่งออก PDF', 'info');
      return;
    }
    const catRows = r.categoryBreakdown
      .map(c => `<tr><td>${c.categoryName}</td><td>${c.count}</td><td>฿${c.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td><td>${c.percentage}%</td></tr>`)
      .join('');
    win.document.write(`<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8"/>
<title>รายงานการเงิน ${r.monthLabel} - Spendly Emerald</title>
<style>
  body { font-family: 'Prompt', 'Noto Sans Thai', 'Sarabun', sans-serif; color: #0F172A; padding: 28px; }
  h1 { color: #059669; margin: 0 0 4px; font-size: 22px; }
  .sub { color: #475569; margin-bottom: 18px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px; }
  .kpi small { color: #64748B; display: block; }
  .kpi strong { font-size: 16px; }
  .summary { background: #ECFDF5; border: 1px solid #10B981; padding: 12px; border-radius: 10px; margin-bottom: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #E2E8F0; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #F1F5F9; }
</style>
</head>
<body>
  <h1>Spendly Emerald — รายงานการเงินประจำเดือน</h1>
  <div class="sub">ประจำเดือน ${r.monthLabel}</div>
  <div class="summary">${r.autoSummary}</div>
  <div class="kpis">
    <div class="kpi"><small>รายรับรวม</small><strong>฿${r.totalIncome.toLocaleString()}</strong></div>
    <div class="kpi"><small>รายจ่ายรวม</small><strong>฿${r.totalExpense.toLocaleString()}</strong></div>
    <div class="kpi"><small>เงินออมสุทธิ</small><strong>฿${r.netSavings.toLocaleString()}</strong></div>
    <div class="kpi"><small>ฝากเข้า Goals</small><strong>฿${r.goalDepositsTotal.toLocaleString()}</strong></div>
  </div>
  <h3>สัดส่วนรายจ่ายตามหมวดหมู่</h3>
  <table>
    <thead><tr><th>หมวดหมู่</th><th>จำนวนรายการ</th><th>ยอดรวม</th><th>สัดส่วน</th></tr></thead>
    <tbody>${catRows || '<tr><td colspan="4">ไม่มีข้อมูล</td></tr>'}</tbody>
  </table>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  }
}
