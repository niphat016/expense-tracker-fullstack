import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-privacy-center',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="pc-shell">
      <div class="pc-card">
        <div class="pc-title">การตั้งค่าความเป็นส่วนตัว &amp; AI</div>
        <label class="pc-toggle">
          <input type="checkbox" [checked]="aiConsent()" (change)="toggleAiConsent()" />
          <span>อนุญาตให้ส่งสรุปตัวเลขที่ไม่ระบุตัวตนไปยัง Gemini AI เพื่อวิเคราะห์</span>
        </label>
        <div class="pc-sub">หากปิด ระบบจะใช้เครื่องมือวิเคราะห์แบบ Deterministic ภายในเซิร์ฟเวอร์แทนโดยไม่ส่งข้อมูลออกภายนอก</div>
      </div>

      <div class="pc-card">
        <div class="pc-title">ส่งออกข้อมูลส่วนบุคคลทั้งหมด (Personal Data Export)</div>
        <p class="pc-sub">ดาวน์โหลดรายการธุรกรรม งบประมาณ รายการประจำ ค่าสมาชิก และประวัติกระทบยอดเฉพาะบัญชีของคุณในรูปแบบ JSON</p>
        <button type="button" class="pc-btn pri" [disabled]="isExporting()" (click)="exportAllData()">
          {{ isExporting() ? 'กำลังเตรียมไฟล์...' : 'ดาวน์โหลดข้อมูลส่วนบุคคล (.json)' }}
        </button>
      </div>

      <div class="pc-card">
        <div class="pc-title">การจัดการ Session ที่เชื่อมต่อ</div>
        <p class="pc-sub">หากสงสัยว่ามีอุปกรณ์อื่นเข้าสู่ระบบอยู่ สามารถเพิกถอน Session อื่นทั้งหมดได้ทันที (เพิ่ม TokenVersion ในระบบ)</p>
        <button type="button" class="pc-btn" (click)="revokeSessions()">ออกจากระบบอุปกรณ์อื่นทั้งหมด (Revoke Sessions)</button>
      </div>

      <div class="pc-card danger-zone">
        <div class="pc-title" style="color:#E11D48;">ลบบัญชีถาวร (Account Deletion)</div>
        <p class="pc-sub">การลบบัญชีจะยกเลิกการเชื่อมต่อคู่รักและลบข้อมูลทางการเงินทั้งหมดของคุณอย่างถาวร กรุณายืนยันรหัสผ่านและพิมพ์คำว่า DELETE</p>
        <input type="password" [(ngModel)]="deletePassword" class="pc-input" placeholder="รหัสผ่านปัจจุบัน" />
        <input type="text" [(ngModel)]="deleteConfirmText" class="pc-input" placeholder="พิมพ์ DELETE เพื่อยืนยัน" />
        <button type="button" class="pc-btn danger" [disabled]="isDeleting()" (click)="deleteAccount()">
          {{ isDeleting() ? 'กำลังดำเนินการ...' : 'ยืนยันลบบัญชีถาวร' }}
        </button>
      </div>
    </div>
  `,
  styles: [`
    .pc-shell { display: flex; flex-direction: column; gap: 12px; }
    .pc-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 16px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    :host-context(html.dark-theme) .pc-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .pc-card.danger-zone { border-color: rgba(244,63,94,0.35); }
    .pc-title { font-size: 13.5px; font-weight: 800; }
    .pc-sub { margin: 0; font-size: 11.5px; color: #64748B; line-height: 1.45; }
    :host-context(html.dark-theme) .pc-sub { color: #94A3B8; }
    .pc-toggle { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; cursor: pointer; }
    .pc-input { padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 13px; width: 100%; box-sizing: border-box; }
    .pc-btn { padding: 9px 12px; border-radius: 10px; border: 1px solid rgba(148,163,184,0.35); background: transparent; color: inherit; font-weight: 700; font-size: 12.5px; cursor: pointer; }
    .pc-btn.pri { background: linear-gradient(135deg, #10B981, #059669); border-color: transparent; color: #fff; }
    .pc-btn.danger { background: rgba(244,63,94,0.15); border-color: #E11D48; color: #E11D48; }
  `]
})
export class PrivacyCenterComponent {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);

  aiConsent = signal<boolean>(typeof localStorage !== 'undefined' ? localStorage.getItem('spendly_ai_consent') !== '0' : true);
  isExporting = signal<boolean>(false);
  isDeleting = signal<boolean>(false);
  deletePassword = '';
  deleteConfirmText = '';

  toggleAiConsent(): void {
    const next = !this.aiConsent();
    this.aiConsent.set(next);
    if (typeof localStorage !== 'undefined') localStorage.setItem('spendly_ai_consent', next ? '1' : '0');
    this.toast.show(next ? 'เปิดใช้งานการวิเคราะห์ผ่าน Gemini AI แล้ว' : 'ปิดการส่งข้อมูลไป AI ภายนอกแล้ว', 'info');
  }

  exportAllData(): void {
    this.isExporting.set(true);
    this.http.get(`${environment.apiUrl}/privacy/export`).subscribe({
      next: (data) => {
        this.isExporting.set(false);
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `spendly-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast.show('ส่งออกข้อมูลส่วนบุคคลแล้ว', 'success');
      },
      error: () => { this.isExporting.set(false); this.toast.show('ไม่สามารถส่งออกข้อมูลได้', 'info'); }
    });
  }

  revokeSessions(): void {
    this.http.post<{ message: string }>(`${environment.apiUrl}/privacy/revoke-sessions`, {}).subscribe({
      next: (res) => this.toast.show(res.message || 'เพิกถอน Session อื่นแล้ว', 'success'),
      error: () => this.toast.show('ไม่สามารถเพิกถอน Session ได้', 'info')
    });
  }

  deleteAccount(): void {
    if (!this.deletePassword || this.deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      this.toast.show('กรุณากรอกรหัสผ่านและพิมพ์ DELETE เพื่อยืนยัน', 'info');
      return;
    }
    this.isDeleting.set(true);
    this.http.post(`${environment.apiUrl}/privacy/delete-account`, {
      password: this.deletePassword,
      confirmText: this.deleteConfirmText.trim()
    }).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.toast.show('ลบบัญชีเรียบร้อยแล้ว', 'info');
        this.auth.logout();
      },
      error: (err) => {
        this.isDeleting.set(false);
        this.toast.show(err?.error?.message || 'ไม่สามารถลบบัญชีได้', 'info');
      }
    });
  }
}
