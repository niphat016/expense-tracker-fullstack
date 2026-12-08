import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';
import { ThaiCalendarPickerComponent, formatThaiShortDate } from './thai-calendar-picker.component';

interface ReceiptDoc {
  receiptId: number;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  merchant?: string | null;
  purchaseDate?: string | null;
  purchaseAmount?: number | null;
  description?: string | null;
  ocrStatus: string;
  createdAt: string;
}

interface WarrantyItem {
  warrantyId: number;
  receiptId?: number | null;
  productName: string;
  merchant?: string | null;
  startDate: string;
  expirationDate: string;
  reminderDaysBefore: number;
  daysRemaining: number;
  notes?: string | null;
}

@Component({
  selector: 'app-receipt-vault',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, ThaiCalendarPickerComponent],
  template: `
    <div class="rv-shell">
      <div class="rv-tabs">
        <button type="button" [class.active]="tab() === 'receipts'" (click)="tab.set('receipts')">คลังใบเสร็จ ({{ receipts().length }})</button>
        <button type="button" [class.active]="tab() === 'warranties'" (click)="tab.set('warranties')">ใบรับประกัน ({{ warranties().length }})</button>
      </div>

      @if (tab() === 'receipts') {
        <div class="rv-search-row">
          <input type="text" [(ngModel)]="searchText" placeholder="ค้นหาร้านค้า / ชื่อไฟล์..." (keyup.enter)="loadVault()" />
          <button type="button" class="rv-btn-sec" (click)="loadVault()">ค้นหา</button>
          <label class="rv-btn-pri">
            <span>{{ isUploading() ? 'กำลังอัปโหลด...' : '+ อัปโหลดใบเสร็จ' }}</span>
            <input type="file" accept=".jpg,.jpeg,.png,.webp" (change)="onUpload($event)" hidden [disabled]="isUploading()" />
          </label>
        </div>

        @if (receipts().length === 0) {
          <div class="rv-empty">ยังไม่มีเอกสารในคลังส่วนตัว (ไฟล์ถูกเก็บแบบ Private เฉพาะบัญชีของคุณ)</div>
        } @else {
          <div class="rv-list">
            @for (r of receipts(); track r.receiptId) {
              <div class="rv-card">
                <div class="rv-top">
                  <div>
                    <strong>{{ r.merchant || r.fileName }}</strong>
                    <div class="rv-sub">
                      {{ r.purchaseDate ? formatThai(r.purchaseDate) : formatThai(r.createdAt.slice(0,10)) }} • OCR: {{ r.ocrStatus }}
                    </div>
                    @if (r.description) { <div class="rv-sub">{{ r.description }}</div> }
                  </div>
                  @if (r.purchaseAmount) {
                    <strong>฿{{ r.purchaseAmount | number:'1.0-2' }}</strong>
                  }
                </div>
                <div class="rv-actions">
                  <button type="button" (click)="previewReceipt(r.receiptId)">👁 ดูรูป (Private)</button>
                  <button type="button" (click)="openWarrantyForReceipt(r)">🛡️ เพิ่มประกันสินค้า</button>
                  <button type="button" class="danger" (click)="deleteReceipt(r.receiptId)">🗑️ ลบ</button>
                </div>
              </div>
            }
          </div>
        }
      } @else {
        <button type="button" class="rv-btn-pri full" (click)="openWarrantyModal()">+ เพิ่มบันทึกการรับประกันสินค้า</button>
        @if (warranties().length === 0) {
          <div class="rv-empty">ยังไม่มีข้อมูลการรับประกันสินค้า</div>
        } @else {
          <div class="rv-list">
            @for (w of warranties(); track w.warrantyId) {
              <div class="rv-card">
                <div class="rv-top">
                  <div>
                    <strong>{{ w.productName }}</strong>
                    <div class="rv-sub">{{ w.merchant || '-' }} • หมดอายุ {{ formatThai(w.expirationDate) }}</div>
                  </div>
                  <span class="rv-badge" [class.soon]="w.daysRemaining <= w.reminderDaysBefore">
                    {{ w.daysRemaining < 0 ? 'หมดประกันแล้ว' : 'เหลือ ' + w.daysRemaining + ' วัน' }}
                  </span>
                </div>
                <div class="rv-actions">
                  <button type="button" class="danger" (click)="deleteWarranty(w.warrantyId)">🗑️ ลบ</button>
                </div>
              </div>
            }
          </div>
        }
      }

      @if (previewUrl()) {
        <div class="rv-backdrop" (click)="closePreview()">
          <div class="rv-preview-box" (click)="$event.stopPropagation()">
            <img [src]="previewUrl()" alt="Private Receipt Preview" style="max-width:100%;max-height:75vh;border-radius:12px;" />
            <button type="button" class="rv-btn-sec" (click)="closePreview()">ปิดตัวอย่าง</button>
          </div>
        </div>
      }

      @if (showWarrantyModal()) {
        <div class="rv-backdrop" (click)="showWarrantyModal.set(false)">
          <div class="rv-modal" (click)="$event.stopPropagation()">
            <h3>เพิ่มบันทึกการรับประกันสินค้า</h3>
            <div class="rv-form">
              <label><span>ชื่อสินค้า</span><input type="text" [(ngModel)]="wForm.productName" placeholder="เช่น MacBook Air, ตู้เย็น" /></label>
              <label><span>ร้านค้า</span><input type="text" [(ngModel)]="wForm.merchant" placeholder="เช่น Apple Store" /></label>
              <div class="rv-row-2">
                <div><span style="font-size:11px;">วันเริ่มประกัน</span><app-thai-calendar-picker mode="single" [startDate]="wForm.startDate" (startDateChange)="wForm.startDate = $event" /></div>
                <div><span style="font-size:11px;">วันหมดประกัน</span><app-thai-calendar-picker mode="single" [startDate]="wForm.expirationDate" (startDateChange)="wForm.expirationDate = $event" /></div>
              </div>
              <div class="rv-modal-foot">
                <button type="button" class="rv-btn-sec" (click)="showWarrantyModal.set(false)">ยกเลิก</button>
                <button type="button" class="rv-btn-pri" (click)="saveWarranty()">บันทึก</button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .rv-shell { display: flex; flex-direction: column; gap: 12px; }
    .rv-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rv-tabs button { border: 1px solid rgba(148,163,184,0.28); background: transparent; color: #64748B; padding: 8px; border-radius: 10px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .rv-tabs button.active { background: linear-gradient(135deg, #10B981, #059669); color: #fff; border-color: #34D399; }
    .rv-search-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .rv-search-row input { flex: 1; min-width: 140px; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12.5px; }
    .rv-btn-sec { padding: 8px 11px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12px; cursor: pointer; }
    .rv-btn-pri { padding: 8px 12px; border-radius: 10px; border: none; background: linear-gradient(135deg, #10B981, #059669); color: #fff; font-size: 12px; font-weight: 700; cursor: pointer; text-align: center; }
    .rv-btn-pri.full { width: 100%; padding: 10px; }
    .rv-list { display: flex; flex-direction: column; gap: 9px; }
    .rv-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    :host-context(html.dark-theme) .rv-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .rv-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .rv-sub { font-size: 11px; color: #64748B; margin-top: 2px; }
    .rv-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .rv-actions button { border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; border-radius: 8px; padding: 4px 8px; font-size: 11px; cursor: pointer; }
    .rv-actions button.danger { color: #E11D48; border-color: rgba(244,63,94,0.35); }
    .rv-badge { font-size: 10.5px; padding: 2px 8px; border-radius: 999px; background: rgba(16,185,129,0.18); color: #10B981; font-weight: 700; white-space: nowrap; }
    .rv-badge.soon { background: rgba(245,158,11,0.2); color: #D97706; }
    .rv-empty { text-align: center; padding: 20px 12px; font-size: 12px; color: #94A3B8; }
    .rv-backdrop { position: fixed; inset: 0; background: rgba(2,6,23,0.82); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 14px; }
    .rv-preview-box { display: flex; flex-direction: column; align-items: center; gap: 10px; background: #0F172A; padding: 14px; border-radius: 16px; color: #fff; }
    .rv-modal { width: 100%; max-width: 400px; background: #0F172A; color: #F8FAFC; border: 1px solid rgba(52,211,153,0.25); border-radius: 18px; padding: 16px; }
    .rv-modal h3 { margin: 0 0 10px; font-size: 15px; }
    .rv-form { display: flex; flex-direction: column; gap: 9px; }
    .rv-form label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: #CBD5E1; }
    .rv-form input { background: #1E293B; border: 1px solid rgba(148,163,184,0.25); color: #F8FAFC; border-radius: 10px; padding: 8px 10px; font-size: 13px; width: 100%; box-sizing: border-box; }
    .rv-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .rv-modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }
  `]
})
export class ReceiptVaultComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  tab = signal<'receipts' | 'warranties'>('receipts');
  receipts = signal<ReceiptDoc[]>([]);
  warranties = signal<WarrantyItem[]>([]);
  isUploading = signal<boolean>(false);
  previewUrl = signal<string | null>(null);
  showWarrantyModal = signal<boolean>(false);
  searchText = '';

  wForm = {
    receiptId: null as number | null,
    productName: '',
    merchant: '',
    startDate: new Date().toISOString().slice(0, 10),
    expirationDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10)
  };

  ngOnInit(): void {
    this.loadVault();
  }

  loadVault(): void {
    const q = this.searchText.trim() ? `?search=${encodeURIComponent(this.searchText.trim())}` : '';
    this.http.get<{ receipts: ReceiptDoc[]; warranties: WarrantyItem[] }>(`${environment.apiUrl}/receipt-vault${q}`).subscribe({
      next: (res) => {
        this.receipts.set(res.receipts || []);
        this.warranties.set(res.warranties || []);
      },
      error: () => {}
    });
  }

  onUpload(ev: Event): void {
    const inp = ev.target as HTMLInputElement;
    const file = inp.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('runOcr', 'true');
    this.isUploading.set(true);
    this.http.post<{ ocrStatus: string }>(`${environment.apiUrl}/receipt-vault`, fd).subscribe({
      next: (res) => {
        this.isUploading.set(false);
        inp.value = '';
        this.toast.show(`อัปโหลดเข้าคลังส่วนตัวแล้ว (OCR: ${res.ocrStatus})`, 'success');
        this.loadVault();
      },
      error: (err) => {
        this.isUploading.set(false);
        inp.value = '';
        this.toast.show(err?.error?.message || 'อัปโหลดไม่สำเร็จ', 'info');
      }
    });
  }

  previewReceipt(id: number): void {
    this.http.get(`${environment.apiUrl}/receipt-vault/${id}/file`, { responseType: 'blob' }).subscribe({
      next: (blob) => this.previewUrl.set(URL.createObjectURL(blob)),
      error: () => this.toast.show('ไม่สามารถเปิดดูไฟล์นี้ได้', 'info')
    });
  }

  closePreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
  }

  deleteReceipt(id: number): void {
    this.http.delete(`${environment.apiUrl}/receipt-vault/${id}`).subscribe({
      next: () => { this.toast.show('ลบเอกสารแล้ว', 'info'); this.loadVault(); }
    });
  }

  openWarrantyModal(): void {
    this.wForm.receiptId = null;
    this.wForm.productName = '';
    this.wForm.merchant = '';
    this.showWarrantyModal.set(true);
  }

  openWarrantyForReceipt(r: ReceiptDoc): void {
    this.wForm.receiptId = r.receiptId;
    this.wForm.productName = r.description || r.fileName;
    this.wForm.merchant = r.merchant || '';
    this.showWarrantyModal.set(true);
  }

  saveWarranty(): void {
    if (!this.wForm.productName.trim()) {
      this.toast.show('กรุณาระบุชื่อสินค้า', 'info');
      return;
    }
    this.http.post(`${environment.apiUrl}/warranties`, this.wForm).subscribe({
      next: () => {
        this.showWarrantyModal.set(false);
        this.toast.show('บันทึกการรับประกันสินค้าแล้ว', 'success');
        this.loadVault();
      }
    });
  }

  deleteWarranty(id: number): void {
    this.http.delete(`${environment.apiUrl}/warranties/${id}`).subscribe({
      next: () => { this.toast.show('ลบบันทึกประกันแล้ว', 'info'); this.loadVault(); }
    });
  }

  formatThai(iso: string): string {
    return formatThaiShortDate(iso);
  }
}
