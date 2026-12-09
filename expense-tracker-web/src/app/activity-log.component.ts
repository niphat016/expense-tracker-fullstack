import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../environments/environment';

interface AuditItem {
  auditId: number;
  actionType: string;
  entityType: string;
  entityId?: string | null;
  safeSummary: string;
  timestampUtc: string;
}

@Component({
  selector: 'app-activity-log',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="al-shell">
      <div class="al-filter-row">
        <input type="text" [(ngModel)]="searchText" placeholder="ค้นหากิจกรรม..." (keyup.enter)="loadLogs()" />
        <select [(ngModel)]="actionFilter" (change)="loadLogs()">
          <option value="">ทุกประเภท</option>
          <option value="TX_CREATE">สร้างรายการ</option>
          <option value="TX_DELETE">ลบรายการ</option>
          <option value="SECURITY_REVOKE">ความปลอดภัย</option>
          <option value="RECONCILE">กระทบยอด</option>
        </select>
        <button type="button" (click)="loadLogs()">ค้นหา</button>
      </div>

      @if (isLoading()) {
        <div class="al-empty">กำลังโหลดประวัติกิจกรรม...</div>
      } @else if (items().length === 0) {
        <div class="al-empty">ยังไม่มีบันทึกกิจกรรมในช่วงที่เลือก</div>
      } @else {
        <div class="al-list">
          @for (it of items(); track it.auditId) {
            <div class="al-card">
              <div class="al-top">
                <span class="al-badge">{{ it.actionType }}</span>
                <span class="al-time">{{ formatDt(it.timestampUtc) }}</span>
              </div>
              <div class="al-sum">{{ it.safeSummary }}</div>
              <div class="al-sub">หมวด: {{ it.entityType }}</div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .al-shell { display: flex; flex-direction: column; gap: 10px; }
    .al-filter-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .al-filter-row input, .al-filter-row select { flex: 1; min-width: 110px; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12px; }
    :host-context(html.dark-theme) .al-filter-row select { background: #1E293B; color: #F8FAFC; }
    .al-filter-row button { padding: 8px 12px; border-radius: 10px; border: none; background: #10B981; color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; }
    .al-list { display: flex; flex-direction: column; gap: 8px; }
    .al-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; }
    :host-context(html.dark-theme) .al-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .al-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .al-badge { font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(16,185,129,0.18); color: #10B981; }
    .al-time { font-size: 10.5px; color: #64748B; }
    .al-sum { font-size: 12.5px; font-weight: 600; }
    .al-sub { font-size: 10.5px; color: #94A3B8; }
    .al-empty { text-align: center; padding: 20px; font-size: 12px; color: #94A3B8; }
  `]
})
export class ActivityLogComponent implements OnInit {
  private http = inject(HttpClient);
  items = signal<AuditItem[]>([]);
  isLoading = signal<boolean>(false);
  searchText = '';
  actionFilter = '';

  ngOnInit(): void {
    this.loadLogs();
  }

  loadLogs(): void {
    let params = new HttpParams();
    if (this.searchText.trim()) params = params.set('search', this.searchText.trim());
    if (this.actionFilter) params = params.set('actionType', this.actionFilter);
    this.isLoading.set(true);
    this.http.get<{ items: AuditItem[] }>(`${environment.apiUrl}/audit-logs`, { params }).subscribe({
      next: (res) => { this.items.set(res.items || []); this.isLoading.set(false); },
      error: () => this.isLoading.set(false)
    });
  }

  formatDt(iso: string): string {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : `${d.toLocaleDateString('th-TH')} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
  }
}
