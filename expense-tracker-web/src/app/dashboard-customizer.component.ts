import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';

export interface DashboardWidgetConfig {
  id: string;
  title: string;
  visible: boolean;
  size: 'full' | 'compact';
  order: number;
}

@Component({
  selector: 'app-dashboard-customizer',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="dc-shell">
      <div class="dc-head">
        <div>
          <strong>จัดวางหน้าหลัก (Dashboard Layout)</strong>
          <div class="dc-sub">ซ่อน แสดง สลับลำดับ หรือเปลี่ยนขนาด Widget ตามสไตล์ของคุณ</div>
        </div>
        <button type="button" class="dc-reset-btn" (click)="resetDefault()">คืนค่าเริ่มต้น</button>
      </div>

      <div class="dc-list">
        @for (w of localWidgets(); track w.id; let idx = $index) {
          <div class="dc-row">
            <label class="dc-check">
              <input type="checkbox" [checked]="w.visible" (change)="toggleVisible(idx)" />
              <span>{{ w.title }}</span>
            </label>
            <div class="dc-ctrls">
              <button type="button" (click)="toggleSize(idx)">{{ w.size === 'compact' ? 'กะทัดรัด' : 'เต็มแถว' }}</button>
              <button type="button" [disabled]="idx === 0" (click)="move(idx, -1)">↑</button>
              <button type="button" [disabled]="idx === localWidgets().length - 1" (click)="move(idx, 1)">↓</button>
            </div>
          </div>
        }
      </div>

      <button type="button" class="dc-save-btn" [disabled]="isSaving()" (click)="saveLayout()">
        {{ isSaving() ? 'กำลังบันทึก...' : 'บันทึกการจัดวางหน้าหลัก' }}
      </button>
    </div>
  `,
  styles: [`
    .dc-shell { display: flex; flex-direction: column; gap: 12px; }
    .dc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap; }
    .dc-sub { font-size: 11px; color: #64748B; }
    .dc-reset-btn { border: 1px solid rgba(148,163,184,0.35); background: transparent; color: inherit; border-radius: 9px; padding: 5px 10px; font-size: 11.5px; cursor: pointer; }
    .dc-list { display: flex; flex-direction: column; gap: 8px; }
    .dc-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px; border-radius: 12px; background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); }
    :host-context(html.dark-theme) .dc-row { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .dc-check { display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
    .dc-ctrls { display: flex; gap: 4px; }
    .dc-ctrls button { border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; border-radius: 7px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .dc-ctrls button:disabled { opacity: 0.4; cursor: not-allowed; }
    .dc-save-btn { padding: 10px 14px; border-radius: 12px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-weight: 700; font-size: 13px; cursor: pointer; }
  `]
})
export class DashboardCustomizerComponent {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  @Input() set widgets(val: DashboardWidgetConfig[]) {
    this.localWidgets.set((val || []).map(w => ({ ...w })).sort((a, b) => a.order - b.order));
  }
  @Output() layoutUpdated = new EventEmitter<DashboardWidgetConfig[]>();

  localWidgets = signal<DashboardWidgetConfig[]>([]);
  isSaving = signal<boolean>(false);

  toggleVisible(idx: number): void {
    const next = this.localWidgets().map((w, i) => i === idx ? { ...w, visible: !w.visible } : w);
    this.localWidgets.set(next);
  }

  toggleSize(idx: number): void {
    const next = this.localWidgets().map((w, i) => i === idx ? { ...w, size: w.size === 'full' ? 'compact' as const : 'full' as const } : w);
    this.localWidgets.set(next);
  }

  move(idx: number, delta: number): void {
    const arr = [...this.localWidgets()];
    const target = idx + delta;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    this.localWidgets.set(arr.map((w, i) => ({ ...w, order: i + 1 })));
  }

  saveLayout(): void {
    this.isSaving.set(true);
    const payload = { widgets: this.localWidgets().map((w, i) => ({ ...w, order: i + 1 })) };
    this.http.put<{ widgets: DashboardWidgetConfig[] }>(`${environment.apiUrl}/dashboard-layout`, payload).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        this.layoutUpdated.emit(res.widgets || payload.widgets);
        this.toast.show('บันทึกการจัดวางหน้าหลักแล้ว', 'success');
      },
      error: () => {
        this.isSaving.set(false);
        this.toast.show('บันทึกการจัดวางไม่สำเร็จ', 'info');
      }
    });
  }

  resetDefault(): void {
    this.http.post<{ widgets: DashboardWidgetConfig[] }>(`${environment.apiUrl}/dashboard-layout/reset`, {}).subscribe({
      next: (res) => {
        this.localWidgets.set(res.widgets || []);
        this.layoutUpdated.emit(res.widgets || []);
        this.toast.show('คืนค่าการจัดวางเริ่มต้นแล้ว', 'info');
      }
    });
  }
}
