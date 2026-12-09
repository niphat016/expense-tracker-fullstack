import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';
import { ToastService } from './toast.service';

interface WalletCurrencyCfg {
  walletName: string;
  currencyCode: string;
  manualExchangeRate: number;
  updatedAt?: string | null;
  source: string;
}

@Component({
  selector: 'app-multi-currency',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="mc-shell">
      <div class="mc-note">
        สกุลเงินหลักของรายงานคือ <strong>THB</strong> • ระบบเก็บรักษาจำนวนเงินและอัตราแลกเปลี่ยนเดิมของทุกรายการย้อนหลังไว้ไม่เปลี่ยนแปลง
      </div>
      @for (w of wallets(); track w.walletName) {
        <div class="mc-card">
          <div class="mc-head">
            <strong>{{ w.walletName }}</strong>
            <span class="mc-tag">{{ w.source }}</span>
          </div>
          <div class="mc-row">
            <label>
              <span>สกุลเงิน</span>
              <select [(ngModel)]="w.currencyCode">
                @for (c of supportedCurrencies(); track c) {
                  <option [value]="c">{{ c }}</option>
                }
              </select>
            </label>
            <label>
              <span>อัตราแลกเปลี่ยน (1 หน่วย = ? THB)</span>
              <input type="number" step="0.0001" min="0.0001" [(ngModel)]="w.manualExchangeRate" />
            </label>
          </div>
          <button type="button" class="mc-btn" (click)="saveWallet(w)">บันทึกสกุลเงินกระเป๋านี้</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .mc-shell { display: flex; flex-direction: column; gap: 10px; }
    .mc-note { font-size: 11.5px; color: #64748B; padding: 9px 11px; border-radius: 10px; background: rgba(16,185,129,0.1); border: 1px solid rgba(16,185,129,0.25); }
    .mc-card { background: #FFFFFF; border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    :host-context(html.dark-theme) .mc-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .mc-head { display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    .mc-tag { font-size: 10px; padding: 2px 7px; border-radius: 999px; background: rgba(16,185,129,0.15); color: #10B981; font-weight: 700; }
    .mc-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 11px; }
    .mc-row label { display: flex; flex-direction: column; gap: 3px; }
    .mc-row select, .mc-row input { padding: 7px 9px; border-radius: 9px; border: 1px solid rgba(148,163,184,0.3); background: transparent; color: inherit; font-size: 12.5px; }
    :host-context(html.dark-theme) .mc-row select { background: #1E293B; color: #F8FAFC; }
    .mc-btn { padding: 7px 10px; border-radius: 9px; border: none; background: #10B981; color: #fff; font-weight: 700; font-size: 12px; cursor: pointer; }
  `]
})
export class MultiCurrencyComponent implements OnInit {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  wallets = signal<WalletCurrencyCfg[]>([]);
  supportedCurrencies = signal<string[]>(['THB', 'USD', 'JPY', 'EUR', 'GBP', 'SGD']);

  ngOnInit(): void {
    this.http.get<{ wallets: WalletCurrencyCfg[]; supportedCurrencies: string[] }>(`${environment.apiUrl}/wallet-currency`).subscribe({
      next: (res) => {
        this.wallets.set(res.wallets || []);
        if (res.supportedCurrencies?.length) this.supportedCurrencies.set(res.supportedCurrencies);
      }
    });
  }

  saveWallet(w: WalletCurrencyCfg): void {
    this.http.put(`${environment.apiUrl}/wallet-currency`, {
      walletName: w.walletName,
      currencyCode: w.currencyCode,
      manualExchangeRate: Number(w.manualExchangeRate || 1)
    }).subscribe({
      next: () => this.toast.show(`บันทึกสกุลเงิน ${w.currencyCode} สำหรับ ${w.walletName} แล้ว`, 'success'),
      error: () => this.toast.show('บันทึกไม่สำเร็จ', 'info')
    });
  }
}
