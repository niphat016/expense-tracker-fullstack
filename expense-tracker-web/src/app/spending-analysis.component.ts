import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { ThaiCalendarPickerComponent } from './thai-calendar-picker.component';

interface SpendingAnalysisResponse {
  periodStart: string;
  periodEnd: string;
  totalIncome: number;
  totalExpense: number;
  previousExpense: number;
  expenseChangePercent: number;
  thisWeekExpense: number;
  lastWeekExpense: number;
  weekdayExpense: number;
  weekendExpense: number;
  topCategories: Array<{
    categoryId: number;
    categoryName: string;
    amount: number;
    count: number;
    percentage: number;
    previousAmount: number;
    growthPercent: number;
  }>;
  topMerchants: Array<{
    merchant: string;
    amount: number;
    count: number;
    averageAmount: number;
    lastDate: string;
  }>;
  monthlyTrends: Array<{ month: string; income: number; expense: number }>;
  anomalies: Array<{
    transId: number;
    transDate: string;
    description: string;
    categoryName: string;
    amount: number;
    categoryAverage: number;
    explanation: string;
  }>;
}

@Component({
  selector: 'app-spending-analysis',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="sa-shell">
      <!-- Filters Card -->
      <div class="sa-card">
        <div class="sa-title">ตัวกรองการวิเคราะห์การใช้จ่าย</div>
        <div class="sa-filter-grid">
          <div>
            <span class="sa-lbl">ช่วงวันที่</span>
            <app-thai-calendar-picker
              mode="range"
              [startDate]="startDate"
              [endDate]="endDate"
              (startDateChange)="startDate = $event"
              (endDateChange)="endDate = $event" />
          </div>
          <div>
            <span class="sa-lbl">กระเป๋าเงิน</span>
            <select [(ngModel)]="walletFilter" class="sa-input">
              <option value="">ทุกกระเป๋าเงิน</option>
              <option value="กระเป๋าสตางค์">กระเป๋าสตางค์</option>
              <option value="เงินสด">เงินสด</option>
              <option value="บัญชีธนาคาร">บัญชีธนาคาร</option>
              <option value="โอนเงิน">โอนเงิน</option>
              <option value="บัตรเครดิต">บัตรเครดิต</option>
            </select>
          </div>
          <div>
            <span class="sa-lbl">หมวดหมู่</span>
            <select [(ngModel)]="categoryFilter" class="sa-input">
              <option [ngValue]="0">ทุกหมวดหมู่</option>
              @for (c of categories; track c.categoryID) {
                <option [ngValue]="c.categoryID">{{ c.categoryName }}</option>
              }
            </select>
          </div>
          <div>
            <span class="sa-lbl">ประเภทรายการ</span>
            <select [(ngModel)]="typeFilter" class="sa-input">
              <option value="ALL">ทั้งหมด</option>
              <option value="EXPENSE">รายจ่าย</option>
              <option value="INCOME">รายรับ</option>
            </select>
          </div>
        </div>
        <div class="sa-search-row">
          <input type="text" [(ngModel)]="merchantFilter" class="sa-input" placeholder="ค้นหาร้านค้า / คำอธิบาย..." />
          <button type="button" class="sa-apply-btn" (click)="loadAnalysis()">วิเคราะห์</button>
        </div>
      </div>

      @if (isLoading()) {
        <div class="sa-card">กำลังวิเคราะห์ข้อมูลการใช้จ่าย...</div>
      } @else if (data(); as d) {
        <!-- Weekly & Period Summary -->
        <div class="sa-kpi-grid">
          <div class="sa-card sa-kpi">
            <span>รายจ่ายช่วงที่เลือก</span>
            <strong class="exp">฿{{ d.totalExpense | number:'1.0-0' }}</strong>
            <small>เทียบช่วงก่อน: {{ d.expenseChangePercent >= 0 ? '+' : '' }}{{ d.expenseChangePercent }}%</small>
          </div>
          <div class="sa-card sa-kpi">
            <span>สัปดาห์นี้ vs สัปดาห์ก่อน</span>
            <strong>฿{{ d.thisWeekExpense | number:'1.0-0' }}</strong>
            <small>สัปดาห์ก่อน ฿{{ d.lastWeekExpense | number:'1.0-0' }}</small>
          </div>
          <div class="sa-card sa-kpi">
            <span>วันธรรมดา (จ-ศ)</span>
            <strong>฿{{ d.weekdayExpense | number:'1.0-0' }}</strong>
          </div>
          <div class="sa-card sa-kpi">
            <span>วันหยุด (ส-อา)</span>
            <strong>฿{{ d.weekendExpense | number:'1.0-0' }}</strong>
          </div>
        </div>

        <!-- Anomalies -->
        <div class="sa-card">
          <div class="sa-title">รายการใช้จ่ายสูงผิดปกติ (อิงค่าเฉลี่ยหมวดหมู่)</div>
          @if (d.anomalies.length === 0) {
            <div class="sa-empty">ไม่พบรายการที่สูงกว่าค่าเฉลี่ยหมวดหมู่อย่างมีนัยสำคัญ</div>
          } @else {
            <div class="sa-list">
              @for (a of d.anomalies; track a.transId) {
                <div class="sa-anomaly">
                  <div class="sa-row-top">
                    <strong>{{ a.description }} ({{ a.categoryName }})</strong>
                    <span class="exp">-฿{{ a.amount | number:'1.0-0' }}</span>
                  </div>
                  <div class="sa-sub">{{ a.transDate }} • {{ a.explanation }}</div>
                </div>
              }
            </div>
          }
        </div>

        <!-- Top Categories & Growth -->
        <div class="sa-card">
          <div class="sa-title">หมวดหมู่ใช้จ่ายสูงสุด &amp; อัตราเติบโต</div>
          @if (d.topCategories.length === 0) {
            <div class="sa-empty">ไม่มีข้อมูลรายจ่ายในช่วงที่เลือก</div>
          } @else {
            <div class="sa-list">
              @for (c of d.topCategories; track c.categoryId) {
                <div class="sa-item">
                  <div class="sa-row-top">
                    <span>{{ c.categoryName }} ({{ c.count }})</span>
                    <strong>฿{{ c.amount | number:'1.0-0' }} ({{ c.percentage }}%)</strong>
                  </div>
                  <div class="sa-bar-bg"><div class="sa-bar-fill" [style.width.%]="c.percentage"></div></div>
                  <div class="sa-sub">เทียบช่วงก่อน: {{ c.growthPercent >= 0 ? '+' : '' }}{{ c.growthPercent }}%</div>
                </div>
              }
            </div>
          }
        </div>

        <!-- Top Merchants -->
        <div class="sa-card">
          <div class="sa-title">ร้านค้า / รายการที่ใช้จ่ายบ่อย</div>
          @if (d.topMerchants.length === 0) {
            <div class="sa-empty">ไม่มีข้อมูลร้านค้า</div>
          } @else {
            <div class="sa-list">
              @for (m of d.topMerchants; track m.merchant) {
                <div class="sa-merch-row">
                  <div>
                    <div style="font-weight:700;font-size:13px;">{{ m.merchant }}</div>
                    <div class="sa-sub">{{ m.count }} ครั้ง • เฉลี่ย ฿{{ m.averageAmount | number:'1.0-0' }}/ครั้ง</div>
                  </div>
                  <strong class="exp">฿{{ m.amount | number:'1.0-0' }}</strong>
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .sa-shell { display: flex; flex-direction: column; gap: 12px; }
    .sa-card { background: var(--card-bg, #FFFFFF); border: 1px solid rgba(148,163,184,0.22); border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 9px; }
    :host-context(html.dark-theme) .sa-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .sa-title { font-size: 13.5px; font-weight: 800; }
    .sa-filter-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sa-lbl { display: block; font-size: 11px; color: #64748B; margin-bottom: 3px; }
    :host-context(html.dark-theme) .sa-lbl { color: #94A3B8; }
    .sa-input { width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12.5px; }
    :host-context(html.dark-theme) .sa-input { background: #1E293B; color: #F8FAFC; }
    .sa-search-row { display: flex; gap: 8px; }
    .sa-apply-btn { padding: 8px 14px; border-radius: 10px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
    .sa-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sa-kpi span { font-size: 11px; color: #64748B; }
    :host-context(html.dark-theme) .sa-kpi span { color: #94A3B8; }
    .sa-kpi strong { font-size: 15px; font-weight: 800; }
    .sa-kpi small { font-size: 10.5px; color: #64748B; }
    .exp { color: #E11D48; }
    :host-context(html.dark-theme) .exp { color: #FB7185; }
    .sa-list { display: flex; flex-direction: column; gap: 9px; }
    .sa-row-top { display: flex; justify-content: space-between; font-size: 12.5px; gap: 8px; }
    .sa-bar-bg { height: 6px; border-radius: 999px; background: rgba(148,163,184,0.2); overflow: hidden; margin: 4px 0; }
    .sa-bar-fill { height: 100%; background: linear-gradient(90deg, #10B981, #34D399); border-radius: 999px; }
    .sa-sub { font-size: 11px; color: #64748B; line-height: 1.4; }
    :host-context(html.dark-theme) .sa-sub { color: #94A3B8; }
    .sa-anomaly { padding: 9px 10px; border-radius: 10px; background: rgba(245,158,11,0.12); border: 1px solid rgba(245,158,11,0.3); }
    .sa-merch-row { display: flex; justify-content: space-between; align-items: center; padding-bottom: 7px; border-bottom: 1px solid rgba(148,163,184,0.14); }
    .sa-empty { text-align: center; padding: 12px; font-size: 12px; color: #94A3B8; }
  `]
})
export class SpendingAnalysisComponent implements OnInit {
  private http = inject(HttpClient);
  @Input() categories: Category[] = [];

  startDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  endDate = new Date().toISOString().slice(0, 10);
  walletFilter = '';
  categoryFilter = 0;
  typeFilter = 'ALL';
  merchantFilter = '';

  isLoading = signal<boolean>(false);
  data = signal<SpendingAnalysisResponse | null>(null);

  ngOnInit(): void {
    this.loadAnalysis();
  }

  loadAnalysis(): void {
    let params = new HttpParams();
    if (this.startDate) params = params.set('startDate', this.startDate);
    if (this.endDate) params = params.set('endDate', this.endDate);
    if (this.walletFilter) params = params.set('wallet', this.walletFilter);
    if (this.categoryFilter > 0) params = params.set('categoryId', String(this.categoryFilter));
    if (this.merchantFilter.trim()) params = params.set('merchant', this.merchantFilter.trim());
    if (this.typeFilter) params = params.set('transType', this.typeFilter);

    this.isLoading.set(true);
    this.http.get<SpendingAnalysisResponse>(`${environment.apiUrl}/spending-analysis`, { params }).subscribe({
      next: (res) => { this.data.set(res); this.isLoading.set(false); },
      error: () => this.isLoading.set(false)
    });
  }
}
