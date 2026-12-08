import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Transaction } from './transaction.model';
import { TransactionService } from './transaction.service';
import { ToastService } from './toast.service';

export interface LocalBackupSnapshot {
  id?: number;
  createdAt: string;
  count: number;
  transactions: Transaction[];
}

const DB_NAME = 'ExpenseTrackerLocalVault';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const LAST_BACKUP_KEY = 'et_last_local_backup_ms';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

@Injectable({
  providedIn: 'root'
})
export class AutoBackupService {
  private transactionService = inject(TransactionService);
  private toastService = inject(ToastService);

  isRunningMaintenance = signal<boolean>(false);
  private startupScheduled = false;

  scheduleStartupCheck(transactions: Transaction[]): void {
    if (this.startupScheduled || typeof window === 'undefined') return;
    this.startupScheduled = true;

    setTimeout(() => {
      void this.executeStartupFlow(transactions);
    }, 3000);
  }

  private async executeStartupFlow(transactions: Transaction[]): Promise<void> {
    // 1. Silent Local Snapshot (every 24h) into IndexedDB
    try {
      const lastMs = Number(localStorage.getItem(LAST_BACKUP_KEY) || '0');
      if (Date.now() - lastMs >= ONE_DAY_MS) {
        await this.saveSnapshotToIndexedDb(transactions);
        localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
      }
    } catch {
      // Ignore IndexedDB quota/private-mode errors
    }

    // 2. Check DB stats -> Auto-Download & Clean if >= 80%
    try {
      const stats = await firstValueFrom(this.transactionService.getDbStats());
      if (stats.isNearFull || stats.usagePercent >= 80) {
        this.downloadBackupJson(transactions);
        const res = await firstValueFrom(this.transactionService.autoMaintainDb());
        this.toastService.show(
          `DB ใกล้เต็ม — สำรองไฟล์ลงเครื่องและเคลียร์พื้นที่อัตโนมัติเรียบร้อย (เหลือ ${res.afterMB.toFixed(1)} MB)`,
          'info'
        );
      }
    } catch {
      // Ignore network/offline errors during silent check
    }
  }

  async runManualTest(transactions: Transaction[]): Promise<void> {
    if (this.isRunningMaintenance()) return;
    this.isRunningMaintenance.set(true);
    try {
      await this.saveSnapshotToIndexedDb(transactions);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
      }
      this.downloadBackupJson(transactions);

      const res = await firstValueFrom(this.transactionService.autoMaintainDb());
      this.toastService.show(
        `สำรองข้อมูล & เคลียร์พื้นที่เรียบร้อย (${res.beforeMB.toFixed(1)} -> ${res.afterMB.toFixed(1)} MB)`,
        'success'
      );
    } catch {
      this.toastService.show('สำรองไฟล์ลงเครื่องแล้ว (ไม่สามารถติดต่อเซิร์ฟเวอร์)', 'info');
    } finally {
      this.isRunningMaintenance.set(false);
    }
  }

  async downloadLatestOfflineBackup(fallbackTransactions: Transaction[]): Promise<void> {
    try {
      const latest = await this.getLatestSnapshot();
      if (latest && latest.transactions.length > 0) {
        this.downloadBackupJson(latest.transactions, latest.createdAt.slice(0, 10));
        this.toastService.show(`ดาวน์โหลดไฟล์สำรองล่าสุด (${latest.count} รายการ) แล้ว`, 'success');
        return;
      }
    } catch {
      // Fallback to in-memory list
    }

    if (fallbackTransactions.length > 0) {
      this.downloadBackupJson(fallbackTransactions);
      this.toastService.show(`ดาวน์โหลดข้อมูลปัจจุบัน (${fallbackTransactions.length} รายการ) แล้ว`, 'info');
    } else {
      this.toastService.show('ยังไม่มีข้อมูลสำรองในเครื่อง', 'info');
    }
  }

  downloadBackupJson(transactions: Transaction[], dateOverride?: string): void {
    const dateStr = dateOverride || new Date().toISOString().slice(0, 10);
    const payload = {
      exportedAt: new Date().toISOString(),
      count: transactions.length,
      transactions
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-auto-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async saveSnapshotToIndexedDb(transactions: Transaction[]): Promise<void> {
    const db = await this.openDb();
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const snapshot: LocalBackupSnapshot = {
        createdAt: new Date().toISOString(),
        count: transactions.length,
        transactions
      };
      store.add(snapshot);

      // Keep at most 5 latest snapshots
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const keys = (keysReq.result || []) as number[];
        if (keys.length > 5) {
          const toDelete = keys.slice(0, keys.length - 5);
          for (const k of toDelete) {
            store.delete(k);
          }
        }
      };

      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  async getAllSnapshots(): Promise<LocalBackupSnapshot[]> {
    const db = await this.openDb();
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const allReq = store.getAll();
      const items = await new Promise<LocalBackupSnapshot[]>((resolve, reject) => {
        allReq.onsuccess = () => resolve((allReq.result || []) as LocalBackupSnapshot[]);
        allReq.onerror = () => reject(allReq.error);
      });
      return items.slice().reverse();
    } finally {
      db.close();
    }
  }

  async getLatestSnapshot(): Promise<LocalBackupSnapshot | null> {
    const db = await this.openDb();
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const allReq = store.getAll();
      const items = await new Promise<LocalBackupSnapshot[]>((resolve, reject) => {
        allReq.onsuccess = () => resolve((allReq.result || []) as LocalBackupSnapshot[]);
        allReq.onerror = () => reject(allReq.error);
      });
      if (!items.length) return null;
      return items[items.length - 1];
    } finally {
      db.close();
    }
  }
}
