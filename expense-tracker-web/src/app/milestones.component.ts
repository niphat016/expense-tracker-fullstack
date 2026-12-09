import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';
import { formatThaiShortDate } from './thai-calendar-picker.component';

interface MilestoneItem {
  milestoneId: number;
  isCustom: boolean;
  title: string;
  category: string;
  description?: string | null;
  completedDate: string;
  isArchived: boolean;
}

@Component({
  selector: 'app-milestones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="ms-shell">
      <div class="ms-head">
        <strong>เส้นทางความสำเร็จทางการเงิน (Milestones)</strong>
        <button type="button" class="ms-add-btn" (click)="showForm.set(!showForm())">+ เพิ่มเป้าหมายสำเร็จ</button>
      </div>

      @if (showForm()) {
        <div class="ms-card">
          <input type="text" [(ngModel)]="newTitle" placeholder="เช่น ปิดหนี้ก้อนแรกสำเร็จ!" />
          <input type="text" [(ngModel)]="newDesc" placeholder="รายละเอียด (ไม่บังคับ)" />
          <button type="button" class="ms-save-btn" (click)="create()">บันทึกความสำเร็จ</button>
        </div>
      }

      @for (m of items(); track m.milestoneId) {
        <div class="ms-card">
          <div class="ms-top">
            <div>
              <strong>🏆 {{ m.title }}</strong>
              <div class="ms-sub">{{ m.category }} • {{ formatThai(m.completedDate) }}</div>
            </div>
            <div style="display:flex;gap:5px;">
              <button type="button" class="ms-mini" (click)="shareSafe(m)">แชร์ (ไม่เปิดยอดเงิน)</button>
              @if (m.isCustom) {
                <button type="button" class="ms-mini" (click)="archive(m.milestoneId)">เก็บ</button>
              }
            </div>
          </div>
          @if (m.description) {
            <div class="ms-desc">{{ m.description }}</div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .ms-shell { display: flex; flex-direction: column; gap: 10px; }
    .ms-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13.5px; }
    .ms-add-btn { border: none; background: #10B981; color: #fff; padding: 6px 10px; border-radius: 9px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
    .ms-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 6px; }
    :host-context(html.dark-theme) .ms-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .ms-card input { padding: 8px 10px; border-radius: 9px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12.5px; }
    .ms-save-btn { padding: 8px; border-radius: 9px; border: none; background: #10B981; color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; }
    .ms-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; font-size: 13px; }
    .ms-sub { font-size: 11px; color: #64748B; }
    .ms-desc { font-size: 12px; color: #475569; }
    :host-context(html.dark-theme) .ms-desc { color: #CBD5E1; }
    .ms-mini { border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; border-radius: 7px; padding: 3px 7px; font-size: 10.5px; cursor: pointer; white-space: nowrap; }
  `]
})
export class MilestonesComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  items = signal<MilestoneItem[]>([]);
  showForm = signal<boolean>(false);
  newTitle = '';
  newDesc = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.http.get<MilestoneItem[]>(`${environment.apiUrl}/milestones`).subscribe({
      next: (res) => this.items.set(res || [])
    });
  }

  create(): void {
    if (!this.newTitle.trim()) return;
    this.http.post(`${environment.apiUrl}/milestones`, { title: this.newTitle.trim(), description: this.newDesc.trim() || null }).subscribe({
      next: () => {
        this.newTitle = '';
        this.newDesc = '';
        this.showForm.set(false);
        this.toast.show('บันทึกความสำเร็จแล้ว', 'success');
        this.load();
      }
    });
  }

  archive(id: number): void {
    this.http.patch(`${environment.apiUrl}/milestones/${id}/archive`, {}).subscribe({
      next: () => { this.toast.show('เก็บเข้าคลังแล้ว', 'info'); this.load(); }
    });
  }

  shareSafe(m: MilestoneItem): void {
    const text = `🏆 ความสำเร็จทางการเงินบน Spendly Emerald: "${m.title}" (${this.formatThai(m.completedDate)})`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    this.toast.show('คัดลอกข้อความแชร์แบบซ่อนยอดเงินแล้ว', 'success');
  }

  formatThai(iso: string): string {
    return formatThaiShortDate(iso);
  }
}
