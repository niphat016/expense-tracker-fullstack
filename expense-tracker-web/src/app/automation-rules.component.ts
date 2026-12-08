import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { Category } from './transaction.model';
import { ToastService } from './toast.service';

interface AutomationRule {
  ruleId: number;
  name: string;
  priority: number;
  isEnabled: boolean;
  matchField: string;
  matchOperator: string;
  matchValue: string;
  targetCategoryId: number;
  targetCategoryName: string;
  tagsCsv?: string | null;
  labelText?: string | null;
}

interface RuleExecution {
  executionId: number;
  ruleName: string;
  matchedSummary: string;
  wasConfirmed: boolean;
  executedAt: string;
}

@Component({
  selector: 'app-automation-rules',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="ar-shell">
      <div class="ar-info">
        <lucide-icon name="zap" [size]="16" [strokeWidth]="2.2" />
        <span>กฎอัตโนมัติทำงานใน <strong>โหมดคำแนะนำ (Suggestion Mode)</strong> — ระบบจะแนะนำหมวดหมู่ให้คุณยืนยันก่อนบันทึก และไม่แก้ข้อมูลย้อนหลังโดยพลการ</span>
      </div>

      <button type="button" class="ar-add-btn" (click)="showModal.set(true)">+ สร้างกฎอัตโนมัติใหม่</button>

      @if (conflicts().length > 0) {
        <div class="ar-conflict">
          <strong>⚠️ พบกฎที่อาจซ้ำซ้อน:</strong>
          @for (c of conflicts(); track c) {
            <div>• {{ c }}</div>
          }
        </div>
      }

      @if (rules().length === 0) {
        <div class="ar-empty">ยังไม่มีกฎอัตโนมัติ เช่น ถ้าคำอธิบายมี "Grab" ให้แนะนำหมวด "เดินทาง"</div>
      } @else {
        <div class="ar-list">
          @for (r of rules(); track r.ruleId) {
            <div class="ar-card" [class.off]="!r.isEnabled">
              <div class="ar-top">
                <div>
                  <strong>{{ r.name }}</strong>
                  <span class="ar-prio">Priority {{ r.priority }}</span>
                </div>
                <span class="ar-badge" [class.on]="r.isEnabled">{{ r.isEnabled ? 'เปิดอยู่' : 'ปิด' }}</span>
              </div>
              <div class="ar-cond">
                IF <code>{{ r.matchField }}</code> {{ r.matchOperator }} "<strong>{{ r.matchValue }}</strong>" → แนะนำหมวด <strong>{{ r.targetCategoryName }}</strong>
              </div>
              <div class="ar-actions">
                <button type="button" (click)="toggle(r)">{{ r.isEnabled ? '⏸ ปิดกฎ' : '▶ เปิดกฎ' }}</button>
                <button type="button" class="danger" (click)="remove(r.ruleId)">🗑️ ลบ</button>
              </div>
            </div>
          }
        </div>
      }

      @if (executions().length > 0) {
        <div class="ar-card">
          <strong style="font-size:13px;">ประวัติการแนะนำล่าสุด</strong>
          @for (ex of executions().slice(0, 6); track ex.executionId) {
            <div style="font-size:11.5px;color:#64748B;">• {{ ex.matchedSummary }}</div>
          }
        </div>
      }

      @if (showModal()) {
        <div class="ar-backdrop" (click)="showModal.set(false)">
          <div class="ar-modal" (click)="$event.stopPropagation()">
            <div class="ar-modal-head">
              <h3>สร้างกฎคำแนะนำอัตโนมัติ</h3>
              <button type="button" (click)="showModal.set(false)">✕</button>
            </div>
            <div class="ar-form">
              <label><span>ชื่อกฎ</span><input type="text" [(ngModel)]="form.name" placeholder="เช่น ค่าเดินทาง Grab" /></label>
              <div class="ar-row-2">
                <label>
                  <span>เงื่อนไขฟิลด์</span>
                  <select [(ngModel)]="form.matchField">
                    <option value="Description">คำอธิบาย / ร้านค้า</option>
                    <option value="Wallet">กระเป๋าเงิน</option>
                    <option value="Amount">จำนวนเงิน</option>
                    <option value="TransType">ประเภท (INCOME/EXPENSE)</option>
                  </select>
                </label>
                <label>
                  <span>ตัวดำเนินการ</span>
                  <select [(ngModel)]="form.matchOperator">
                    <option value="Contains">มีคำว่า (Contains)</option>
                    <option value="Equals">ตรงกับ (Equals)</option>
                    <option value="GreaterThan">มากกว่า (&gt;)</option>
                    <option value="LessThan">น้อยกว่า (&lt;)</option>
                  </select>
                </label>
              </div>
              <div class="ar-row-2">
                <label><span>ค่าที่จับคู่</span><input type="text" [(ngModel)]="form.matchValue" placeholder="เช่น Grab, Starbucks, 500" /></label>
                <label><span>ลำดับความสำคัญ (1=สูงสุด)</span><input type="number" [(ngModel)]="form.priority" min="1" max="999" /></label>
              </div>
              <label>
                <span>หมวดหมู่ที่แนะนำ</span>
                <select [(ngModel)]="form.targetCategoryId">
                  @for (c of categories; track c.categoryID) {
                    <option [ngValue]="c.categoryID">{{ c.categoryName }}</option>
                  }
                </select>
              </label>
              <div class="ar-modal-foot">
                <button type="button" class="sec" (click)="showModal.set(false)">ยกเลิก</button>
                <button type="button" class="pri" (click)="create()">บันทึกกฎ</button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .ar-shell { display: flex; flex-direction: column; gap: 12px; }
    .ar-info { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.28); font-size: 12px; line-height: 1.45; }
    .ar-add-btn { padding: 10px 14px; border-radius: 12px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
    .ar-conflict { padding: 10px 12px; border-radius: 12px; background: rgba(245,158,11,0.14); border: 1px solid rgba(245,158,11,0.35); font-size: 12px; }
    .ar-list { display: flex; flex-direction: column; gap: 9px; }
    .ar-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 7px; }
    :host-context(html.dark-theme) .ar-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .ar-card.off { opacity: 0.65; }
    .ar-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
    .ar-prio { font-size: 10.5px; color: #64748B; margin-left: 6px; }
    .ar-badge { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: rgba(148,163,184,0.2); color: #64748B; font-weight: 700; }
    .ar-badge.on { background: rgba(16,185,129,0.18); color: #10B981; }
    .ar-cond { font-size: 12px; color: #475569; }
    :host-context(html.dark-theme) .ar-cond { color: #CBD5E1; }
    .ar-actions { display: flex; gap: 6px; }
    .ar-actions button { border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; border-radius: 8px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .ar-actions button.danger { color: #E11D48; border-color: rgba(244,63,94,0.35); }
    .ar-empty { text-align: center; padding: 20px 12px; font-size: 12px; color: #94A3B8; }
    .ar-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.78); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .ar-modal { width: 100%; max-width: 410px; background: #0F172A; color: #F8FAFC; border: 1px solid rgba(52,211,153,0.25); border-radius: 18px; padding: 16px; }
    .ar-modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .ar-modal-head h3 { margin: 0; font-size: 15px; }
    .ar-modal-head button { border: none; background: rgba(30,41,59,0.8); color: #CBD5E1; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; }
    .ar-form { display: flex; flex-direction: column; gap: 9px; }
    .ar-form label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #CBD5E1; }
    .ar-form input, .ar-form select { background: #1E293B; border: 1px solid rgba(148,163,184,0.25); color: #F8FAFC; border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .ar-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .ar-modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
    .ar-modal-foot .sec { padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.8); color: #E2E8F0; cursor: pointer; }
    .ar-modal-foot .pri { padding: 8px 14px; border-radius: 10px; border: none; background: #10B981; color: #fff; font-weight: 700; cursor: pointer; }
  `]
})
export class AutomationRulesComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private apiUrl = `${environment.apiUrl}/automation-rules`;

  @Input() categories: Category[] = [];

  rules = signal<AutomationRule[]>([]);
  conflicts = signal<string[]>([]);
  executions = signal<RuleExecution[]>([]);
  showModal = signal<boolean>(false);

  form = { name: '', priority: 10, isEnabled: true, matchField: 'Description', matchOperator: 'Contains', matchValue: '', targetCategoryId: 1 };

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.http.get<{ rules: AutomationRule[]; conflicts: string[]; executions: RuleExecution[] }>(this.apiUrl).subscribe({
      next: (res) => {
        this.rules.set(res.rules || []);
        this.conflicts.set(res.conflicts || []);
        this.executions.set(res.executions || []);
      },
      error: () => {}
    });
  }

  create(): void {
    if (!this.form.name.trim() || !this.form.matchValue.trim()) {
      this.toast.show('กรุณาระบุชื่อกฎและค่าจับคู่', 'info');
      return;
    }
    this.http.post(this.apiUrl, this.form).subscribe({
      next: () => {
        this.showModal.set(false);
        this.form.name = '';
        this.form.matchValue = '';
        this.toast.show('สร้างกฎอัตโนมัติแล้ว', 'success');
        this.loadAll();
      },
      error: () => this.toast.show('สร้างกฎไม่สำเร็จ', 'info')
    });
  }

  toggle(r: AutomationRule): void {
    this.http.patch(`${this.apiUrl}/${r.ruleId}/toggle`, { isActive: !r.isEnabled }).subscribe({
      next: () => this.loadAll()
    });
  }

  remove(id: number): void {
    this.http.delete(`${this.apiUrl}/${id}`).subscribe({
      next: () => { this.toast.show('ลบกฎแล้ว', 'info'); this.loadAll(); }
    });
  }
}
