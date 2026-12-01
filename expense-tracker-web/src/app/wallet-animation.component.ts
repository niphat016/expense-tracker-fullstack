import { Component, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

export type WalletFlowType = 'รายรับ' | 'รายจ่าย';

@Component({
  selector: 'app-wallet-animation',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (active()) {
      @for (runId of [playId()]; track runId) {
        <div
          class="wallet-anim-overlay"
          [class.income]="flowType() === 'รายรับ'"
          [class.expense]="flowType() === 'รายจ่าย'"
          aria-hidden="true">

          <div class="wallet-stage">
            <!-- ตัวเลขจำนวนเงินลอยขึ้น -->
            <div
              class="wallet-amount-float"
              [class.income]="flowType() === 'รายรับ'"
              [class.expense]="flowType() === 'รายจ่าย'">
              {{ flowType() === 'รายรับ' ? '+' : '-' }}{{ amount() | number:'1.2-2' }} ฿
            </div>

            <!-- ธนบัตร SVG 3 ใบลอยเข้า-ออกกระเป๋า -->
            <div class="banknote-layer">
              @for (n of [1, 2, 3]; track n) {
                <svg
                  class="banknote-svg"
                  [ngClass]="(flowType() === 'รายรับ' ? 'bill-in-' : 'bill-out-') + n"
                  viewBox="0 0 96 52"
                  xmlns="http://www.w3.org/2000/svg">
                  <defs>
                    <linearGradient [attr.id]="'billGrad-' + runId + '-' + n" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#34D399" />
                      <stop offset="55%" stop-color="#10B981" />
                      <stop offset="100%" stop-color="#0EA5E9" />
                    </linearGradient>
                  </defs>
                  <rect x="2" y="2" width="92" height="48" rx="8" [attr.fill]="'url(#billGrad-' + runId + '-' + n + ')'" stroke="#ECFDF5" stroke-width="2" />
                  <rect x="8" y="8" width="80" height="36" rx="5" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-dasharray="4 2" />
                  <circle cx="48" cy="26" r="11" fill="rgba(255,255,255,0.22)" />
                  <text x="48" y="31" text-anchor="middle" fill="#FFFFFF" font-size="15" font-weight="800" font-family="system-ui, sans-serif">฿</text>
                </svg>
              }
            </div>

            <!-- กราฟิก SVG กระเป๋าตังค์โมเดิร์น -->
            <svg
              class="wallet-svg"
              [class.bounce]="flowType() === 'รายรับ'"
              [class.shake]="flowType() === 'รายจ่าย'"
              viewBox="0 0 140 106"
              xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient [attr.id]="'walletBody-' + runId" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#1E293B" />
                  <stop offset="100%" stop-color="#0F172A" />
                </linearGradient>
                <linearGradient [attr.id]="'walletFlap-' + runId" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#334155" />
                  <stop offset="100%" stop-color="#1E293B" />
                </linearGradient>
              </defs>

              <!-- ช่องด้านหลังสำหรับใส่ธนบัตร -->
              <rect x="14" y="14" width="106" height="24" rx="8" fill="#0F172A" stroke="#475569" stroke-width="1.5" />

              <!-- ตัวกระเป๋าหนังโมเดิร์น -->
              <rect x="10" y="24" width="114" height="72" rx="16" [attr.fill]="'url(#walletBody-' + runId + ')'" stroke="#475569" stroke-width="2" />
              <rect x="17" y="31" width="100" height="58" rx="11" fill="none" stroke="rgba(148,163,184,0.35)" stroke-width="1.2" stroke-dasharray="4 3" />

              <!-- ฝาพับ + กระดุมโลหะ -->
              <path d="M 88 46 H 128 C 132 46 134 49 134 53 V 69 C 134 73 132 76 128 76 H 88 C 80 76 74 70 74 61 C 74 52 80 46 88 46 Z"
                [attr.fill]="'url(#walletFlap-' + runId + ')'" stroke="#64748B" stroke-width="1.8" />
              <circle cx="91" cy="61" r="6" fill="#FBBF24" stroke="#FEF3C7" stroke-width="1.5" />
            </svg>
          </div>
        </div>
      }
    }
  `
})
export class WalletAnimationComponent {
  private destroyRef = inject(DestroyRef);
  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  active = signal<boolean>(false);
  playId = signal<number>(0);
  flowType = signal<WalletFlowType>('รายรับ');
  amount = signal<number>(0);

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.hideTimer !== null) {
        clearTimeout(this.hideTimer);
      }
    });
  }

  trigger(type: WalletFlowType, amount: number) {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    this.flowType.set(type);
    this.amount.set(Math.abs(Number(amount) || 0));
    this.playId.update(n => n + 1);
    this.active.set(true);

    this.hideTimer = setTimeout(() => {
      this.active.set(false);
      this.hideTimer = null;
    }, 1650);
  }
}
