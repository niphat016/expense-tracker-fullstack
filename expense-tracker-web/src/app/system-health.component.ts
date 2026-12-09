import { Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { AutoBackupService } from './auto-backup.service';
import { Transaction } from './transaction.model';
import { ToastService } from './toast.service';

interface SystemHealthResponse {
  appVersion: string;
  backendConnected: boolean;
  lastSuccessfulSyncAt?: string | null;
  transactionCount: number;
  aiServiceAvailable: boolean;
  serverTimeUtc: string;
}

@Component({
  selector: 'app-system-health',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="sh-shell">
      <div class="sh-banner" [class.ok]="overallStatus() === 'Healthy'" [class.warn]="overallStatus() !== 'Healthy'">
        <strong>สถานะระบบโดยรวม: {{ overallStatus() }}</strong>
        <div class="sh-sub">ตรวจสอบล่าสุด: {{ lastChecked() }} • เวอร์ชัน {{ health()?.appVersion || '2.2.0' }}</div>
      </div>

      <div class="sh-grid">
        <div class="sh-card"><span>การเชื่อมต่อ Backend</span><strong>{{ health()?.backendConnected ? 'เชื่อมต่อปกติ ✅' : 'ออฟไลน์ ⚠️' }}</strong></div>
        <div class="sh-card"><span>ซิงก์สำเร็จล่าสุด</span><strong>{{ health()?.lastSuccessfulSyncAt ? formatDt(health()!.lastSuccessfulSyncAt!) : 'ยังไม่มีประวัติ' }}</strong></div>
        <div class="sh-card"><span>รายการออฟไลน์ค้างส่ง</span><strong>{{ pendingCount() }} รายการ</strong></div>
        <div class="sh-card"><span>พื้นที่จัดเก็บในเครื่อง (IndexedDB)</span><strong>{{ idbAvailable() ? 'พร้อมใช้งาน ✅' : 'ไม่รองรับ' }}</strong></div>
        <div class="sh-card"><span>การสำรองข้อมูลล่าสุด (Local)</span><strong>{{ lastBackupText() }}</strong></div>
        <div class="sh-card"><span>บริการ Gemini AI</span><strong>{{ health()?.aiServiceAvailable ? 'พร้อมใช้งาน ✅' : 'Fallback Mode' }}</strong></div>
      </div>

      <div class="sh-actions">
        <button type="button" class="pri" (click)="createLocalBackup()">สำรองข้อมูลลงเครื่องทันที</button>
        <button type="button" (click)="refreshAll()">ตรวจสอบสุขภาพระบบอีกครั้ง</button>
      </div>
    </div>
  `,
  styles: [`
    .sh-shell { display: flex; flex-direction: column; gap: 12px; }
    .sh-banner { padding: 12px 14px; border-radius: 14px; border: 1px solid rgba(16,185,129,0.35); background: rgba(16,185,129,0.12); font-size: 13px; }
    .sh-banner.warn { border-color: rgba(245,158,11,0.4); background: rgba(245,158,11,0.12); }
    .sh-sub { font-size: 11px; color: #64748B; margin-top: 2px; }
    .sh-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .sh-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #64748B; }
    :host-context(html.dark-theme) .sh-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #94A3B8; }
    .sh-card strong { font-size: 12.5px; color: #0F172A; }
    :host-context(html.dark-theme) .sh-card strong { color: #F8FAFC; }
    .sh-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .sh-actions button { flex: 1; min-width: 140px; padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-weight: 700; font-size: 12px; cursor: pointer; }
    .sh-actions button.pri { background: #10B981; border-color: #10B981; color: #fff; }
  `]
})
export class SystemHealthComponent implements OnInit {
  private http = inject(HttpClient);
  private backup = inject(AutoBackupService);
  private toast = inject(ToastService);

  @Input() transactions: Transaction[] = [];
  @Output() requestRetrySync = new EventEmitter<void>();

  health = signal<SystemHealthResponse | null>(null);
  pendingCount = signal<number>(0);
  lastBackupText = signal<string>('กำลังตรวจสอบ...');
  lastChecked = signal<string>(new Date().toLocaleTimeString('th-TH'));
  idbAvailable = signal<boolean>(typeof indexedDB !== 'undefined');

  overallStatus = computed(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'Offline';
    if (this.pendingCount() > 0) return 'Sync Pending';
    if (this.health() && !this.health()!.backendConnected) return 'Error';
    return 'Healthy';
  });

  ngOnInit(): void {
    void this.refreshAll();
  }

  async refreshAll(): Promise<void> {
    this.lastChecked.set(new Date().toLocaleTimeString('th-TH'));
    this.pendingCount.set(this.backup.getOfflineQueue().length);
    try {
      const latest = await this.backup.getLatestSnapshot();
      this.lastBackupText.set(latest ? `${this.formatDt(latest.createdAt)} (${latest.count} รายการ)` : 'ยังไม่มี Snapshot');
    } catch {
      this.lastBackupText.set('ไม่สามารถเข้าถึงได้');
    }
    this.http.get<SystemHealthResponse>(`${environment.apiUrl}/system/health-summary`).subscribe({
      next: (res) => this.health.set(res),
      error: () => this.health.set({ appVersion: '2.2.0', backendConnected: false, transactionCount: this.transactions.length, aiServiceAvailable: false, serverTimeUtc: '' })
    });
  }

  async createLocalBackup(): Promise<void> {
    await this.backup.saveSnapshotToIndexedDb(this.transactions);
    this.toast.show('สร้าง Local Snapshot สำรองข้อมูลแล้ว', 'success');
    await this.refreshAll();
  }

  formatDt(iso: string): string {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : `${d.toLocaleDateString('th-TH')} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
  }
}
