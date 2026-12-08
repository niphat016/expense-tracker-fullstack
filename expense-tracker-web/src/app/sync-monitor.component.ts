import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { AutoBackupService, OfflineQueueItem } from './auto-backup.service';
import { Transaction } from './transaction.model';
import { TransactionService } from './transaction.service';
import { ToastService } from './toast.service';

interface SyncHistoryItem {
  syncId: number;
  syncType: string;
  status: string;
  itemsProcessed: number;
  errorMessage?: string | null;
  idempotencyKey?: string | null;
  createdAt: string;
}

interface SyncStatusResponse {
  serverTimeUtc: string;
  databaseConnected: boolean;
  transactionCount: number;
  lastSuccessfulSyncAt?: string | null;
  recentHistory: SyncHistoryItem[];
}

@Component({
  selector: 'app-sync-monitor',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="sync-shell">
      <!-- Live Connection Banner -->
      <div class="sync-banner" [class.offline]="!isOnline()">
        <div class="sync-banner-left">
          <span class="sync-dot" [class.online]="isOnline()"></span>
          <div>
            <strong>{{ isOnline() ? 'เชื่อมต่อ Cloud ปกติ' : 'โหมดออฟไลน์ (Offline)' }}</strong>
            <div class="sync-sub">
              @if (status(); as s) {
                รายการบน Cloud: {{ s.transactionCount }} รายการ • ซิงก์ล่าสุด: {{ formatDateTime(s.lastSuccessfulSyncAt) }}
              } @else {
                กำลังตรวจสอบสถานะเซิร์ฟเวอร์...
              }
            </div>
          </div>
        </div>
        <button type="button" class="sync-btn" [disabled]="isSyncing()" (click)="syncNow()">
          <lucide-icon name="refresh-cw" [size]="14" [strokeWidth]="2.2" />
          <span>{{ isSyncing() ? 'กำลังซิงก์...' : 'ซิงก์ทันที' }}</span>
        </button>
      </div>

      <!-- Offline Queue & Conflict Resolution -->
      <div class="sync-card">
        <div class="sync-head">
          <strong>คิวรายการออฟไลน์ (Offline Queue)</strong>
          <span class="sync-pill">{{ queue().length }} รายการ</span>
        </div>
        @if (queue().length === 0) {
          <div class="sync-empty">ไม่มีรายการค้างส่ง — ข้อมูลทั้งหมดซิงก์ตรงกับ Cloud แล้ว</div>
        } @else {
          <div class="sync-list">
            @for (q of queue(); track q.idempotencyKey) {
              <div class="sync-row">
                <div>
                  <div class="sync-row-title">{{ q.description }} (฿{{ q.amount | number:'1.0-2' }})</div>
                  <div class="sync-sub">{{ q.transDate }} • สถานะ: {{ q.status }}</div>
                </div>
                <div class="sync-row-btns">
                  <button type="button" class="sync-mini-btn pri" (click)="retryQueueItem(q)">ลองส่งใหม่</button>
                  <button type="button" class="sync-mini-btn" (click)="discardQueueItem(q.idempotencyKey)">ใช้ข้อมูลเซิร์ฟเวอร์</button>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Safe JSON Restore -->
      <div class="sync-card">
        <div class="sync-head">
          <strong>กู้คืนข้อมูลจากไฟล์ JSON (Safe Restore)</strong>
        </div>
        <p class="sync-desc">
          ระบบจะตรวจสอบโครงสร้างไฟล์ JSON และบันทึก Snapshot ปัจจุบันลง IndexedDB ไว้เป็นจุดกู้คืนก่อนนำเข้าเสมอ
        </p>
        <div class="sync-actions">
          <button type="button" class="sync-btn" (click)="backupService.downloadBackupJson(transactions)">
            <lucide-icon name="download" [size]="14" [strokeWidth]="2" />
            <span>สำรอง JSON ปัจจุบัน</span>
          </button>
          <label class="sync-btn pri">
            <lucide-icon name="upload" [size]="14" [strokeWidth]="2" />
            <span>{{ isRestoring() ? 'กำลังกู้คืน...' : 'เลือกไฟล์ JSON เพื่อกู้คืน' }}</span>
            <input type="file" accept=".json,application/json" (change)="onRestoreFile($event)" hidden [disabled]="isRestoring()" />
          </label>
        </div>
        @if (restoreMessage()) {
          <div class="sync-restore-msg">{{ restoreMessage() }}</div>
        }
      </div>

      <!-- Server Sync History -->
      <div class="sync-card">
        <div class="sync-head">
          <strong>ประวัติการซิงก์และสำรองข้อมูล</strong>
        </div>
        @if ((status()?.recentHistory?.length || 0) === 0) {
          <div class="sync-empty">ยังไม่มีประวัติการซิงก์บนเซิร์ฟเวอร์</div>
        } @else {
          <div class="sync-list">
            @for (h of status()!.recentHistory; track h.syncId) {
              <div class="sync-row">
                <div>
                  <div class="sync-row-title">{{ h.syncType }} • {{ h.itemsProcessed }} รายการ</div>
                  <div class="sync-sub">{{ formatDateTime(h.createdAt) }}</div>
                </div>
                <span class="sync-status-tag" [class.ok]="h.status === 'Success'">{{ h.status }}</span>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .sync-shell { display: flex; flex-direction: column; gap: 12px; color: #F8FAFC; }
    .sync-banner { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; background: rgba(16,185,129,0.14); border: 1px solid rgba(52,211,153,0.3); border-radius: 16px; padding: 12px 14px; }
    .sync-banner.offline { background: rgba(245,158,11,0.14); border-color: rgba(251,191,36,0.35); }
    .sync-banner-left { display: flex; align-items: center; gap: 10px; }
    .sync-dot { width: 10px; height: 10px; border-radius: 999px; background: #FBBF24; }
    .sync-dot.online { background: #34D399; box-shadow: 0 0 8px #34D399; }
    .sync-sub { font-size: 11px; color: #94A3B8; margin-top: 2px; }
    .sync-card { background: rgba(15,23,42,0.75); border: 1px solid rgba(148,163,184,0.16); border-radius: 16px; padding: 13px 14px; display: flex; flex-direction: column; gap: 9px; }
    .sync-head { display: flex; justify-content: space-between; align-items: center; font-size: 13.5px; }
    .sync-pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(16,185,129,0.18); color: #34D399; font-weight: 700; }
    .sync-desc { margin: 0; font-size: 12px; color: #CBD5E1; line-height: 1.45; }
    .sync-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .sync-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.85); color: #E2E8F0; font-size: 12px; font-weight: 700; cursor: pointer; }
    .sync-btn.pri { background: linear-gradient(135deg, #10B981, #059669); border-color: transparent; color: #fff; }
    .sync-empty { text-align: center; padding: 14px; font-size: 12px; color: #94A3B8; }
    .sync-list { display: flex; flex-direction: column; gap: 8px; }
    .sync-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding: 9px 10px; border-radius: 10px; background: rgba(30,41,59,0.6); border: 1px solid rgba(148,163,184,0.14); }
    .sync-row-title { font-size: 12.5px; font-weight: 700; }
    .sync-row-btns { display: flex; gap: 6px; }
    .sync-mini-btn { border: 1px solid rgba(148,163,184,0.25); background: rgba(15,23,42,0.8); color: #E2E8F0; border-radius: 8px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .sync-mini-btn.pri { border-color: rgba(52,211,153,0.4); color: #34D399; }
    .sync-status-tag { font-size: 10.5px; padding: 2px 8px; border-radius: 999px; background: rgba(244,63,94,0.2); color: #FDA4AF; font-weight: 700; }
    .sync-status-tag.ok { background: rgba(16,185,129,0.2); color: #34D399; }
    .sync-restore-msg { font-size: 12px; color: #6EE7B7; background: rgba(16,185,129,0.14); padding: 8px 10px; border-radius: 10px; }
  `]
})
export class SyncMonitorComponent implements OnInit {
  private http = inject(HttpClient);
  private txService = inject(TransactionService);
  private toast = inject(ToastService);
  backupService = inject(AutoBackupService);

  @Input() transactions: Transaction[] = [];
  @Output() transactionsChanged = new EventEmitter<void>();

  isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  status = signal<SyncStatusResponse | null>(null);
  queue = signal<OfflineQueueItem[]>([]);
  isSyncing = signal<boolean>(false);
  isRestoring = signal<boolean>(false);
  restoreMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.queue.set(this.backupService.getOfflineQueue());
    this.loadStatus();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.isOnline.set(true));
      window.addEventListener('offline', () => this.isOnline.set(false));
    }
  }

  loadStatus(): void {
    this.http.get<SyncStatusResponse>(`${environment.apiUrl}/Sync/status`).subscribe({
      next: (res) => {
        this.status.set(res);
        this.isOnline.set(true);
      },
      error: () => {
        this.isOnline.set(typeof navigator !== 'undefined' ? navigator.onLine : false);
      }
    });
  }

  async syncNow(): Promise<void> {
    this.isSyncing.set(true);
    try {
      await firstValueFrom(this.http.post(`${environment.apiUrl}/Sync/log`, {
        syncType: 'ManualSync',
        status: 'Success',
        itemsProcessed: this.transactions.length,
        idempotencyKey: `manual_${Date.now()}`
      }));
      await this.backupService.saveSnapshotToIndexedDb(this.transactions);
      this.toast.show('ซิงก์และบันทึกจุดสำรองเรียบร้อยแล้ว', 'success');
      this.loadStatus();
    } catch {
      this.toast.show('ซิงก์ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อ', 'info');
    } finally {
      this.isSyncing.set(false);
    }
  }

  async retryQueueItem(item: OfflineQueueItem): Promise<void> {
    try {
      await firstValueFrom(this.txService.createTransaction({
        transDate: item.transDate,
        description: item.description,
        amount: item.amount,
        categoryID: item.categoryID,
        paymentMethod: item.paymentMethod
      }));
      await firstValueFrom(this.http.post(`${environment.apiUrl}/Sync/retry`, {
        idempotencyKey: item.idempotencyKey,
        syncType: 'OfflineQueue',
        itemsProcessed: 1
      }));
      this.backupService.removeOfflineQueueItem(item.idempotencyKey);
      this.queue.set(this.backupService.getOfflineQueue());
      this.transactionsChanged.emit();
      this.loadStatus();
      this.toast.show('ส่งรายการค้างซิงก์ขึ้น Cloud สำเร็จ', 'success');
    } catch {
      this.toast.show('ยังไม่สามารถส่งรายการนี้ได้', 'info');
    }
  }

  discardQueueItem(idempotencyKey: string): void {
    this.backupService.removeOfflineQueueItem(idempotencyKey);
    this.queue.set(this.backupService.getOfflineQueue());
    this.toast.show('เลือกใช้ข้อมูลจากเซิร์ฟเวอร์และล้างคิวรายการนี้แล้ว', 'info');
  }

  onRestoreFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const validated = this.backupService.validateBackupJson(String(reader.result || ''));
      if (!validated.valid) {
        this.toast.show(validated.error || 'ไฟล์สำรองไม่ถูกต้อง', 'info');
        return;
      }
      this.isRestoring.set(true);
      try {
        await this.backupService.saveSnapshotToIndexedDb(this.transactions);
        let restored = 0;
        for (const row of validated.transactions) {
          await firstValueFrom(this.txService.createTransaction({
            transDate: row.transDate,
            description: row.description,
            amount: row.amount,
            categoryID: row.categoryID,
            paymentMethod: row.paymentMethod
          }));
          restored++;
        }
        await firstValueFrom(this.http.post(`${environment.apiUrl}/Sync/log`, {
          syncType: 'Restore',
          status: 'Success',
          itemsProcessed: restored,
          idempotencyKey: `restore_${Date.now()}`
        }));
        this.restoreMessage.set(`กู้คืนสำเร็จ ${restored} รายการ (สร้างจุดกู้คืนก่อนหน้าใน IndexedDB แล้ว)`);
        this.transactionsChanged.emit();
        this.loadStatus();
        this.toast.show(`กู้คืนข้อมูล ${restored} รายการสำเร็จ`, 'success');
      } catch {
        this.toast.show('เกิดข้อผิดพลาดระหว่างกู้คืนข้อมูล', 'info');
      } finally {
        this.isRestoring.set(false);
        input.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  formatDateTime(iso?: string | null): string {
    if (!iso) return 'ยังไม่มี';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString('th-TH')} ${d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}`;
  }
}
