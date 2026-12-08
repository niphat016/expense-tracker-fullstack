import { Component, DestroyRef, OnInit, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideAngularModule } from 'lucide-angular';
import { TransactionService } from './transaction.service';
import { AuthService } from './auth.service';
import { SignalrService } from './signalr.service';
import { ToastService } from './toast.service';
import { launchConfetti } from './confetti.util';
import { BankVaultComponent } from './bank-vault.component';
import { TripLedgerComponent } from './trip-ledger.component';
import { SavingsGoalsComponent } from './savings-goals.component';
import {
  generatePromptPayQR,
  maskPromptPayId,
  normalizePromptPayId,
  renderSettlementCardPng
} from './promptpay.util';
import { CoupleIouSummary, CoupleStatus, SavingJar, SavingJarLog, TripLedger } from './transaction.model';

@Component({
  selector: 'app-couple',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, BankVaultComponent, TripLedgerComponent, SavingsGoalsComponent],
  template: `
    <div class="couple-stack">
      <!-- Mode Switcher: ตู้เซฟรวม / เป้าหมายการออม (Goals) / ทริป & อีเวนต์ -->
      <div class="couple-mode-tabs triple">
        <button
          type="button"
          (click)="coupleSubMode.set('couple')"
          [class.active]="coupleSubMode() === 'couple'">
          <lucide-icon name="heart" [size]="14" [strokeWidth]="2" />
          <span>ตู้เซฟรวม</span>
        </button>
        <button
          type="button"
          (click)="coupleSubMode.set('goals')"
          [class.active]="coupleSubMode() === 'goals'">
          <lucide-icon name="target" [size]="14" [strokeWidth]="2" />
          <span>เป้าหมายออม</span>
        </button>
        <button
          type="button"
          (click)="coupleSubMode.set('trip')"
          [class.active]="coupleSubMode() === 'trip'">
          <lucide-icon name="plane" [size]="14" [strokeWidth]="2" />
          <span>ทริป & อีเวนต์</span>
        </button>
      </div>

      @if (coupleSubMode() === 'trip') {
        <app-trip-ledger
          [coupleStatus]="status()"
          [myPromptPay]="myPromptPayInput"
          [partnerPromptPay]="partnerPromptPayInput"
          (activeTripsChanged)="activeTripsChanged.emit($event)" />
      } @else if (coupleSubMode() === 'goals') {
        <app-savings-goals />
      } @else {
      @if (liveSyncToast()) {
        <div class="live-sync-toast inline-icon-row">
          <lucide-icon name="sparkles" [size]="15" [strokeWidth]="2" class="shrink-0" />
          <span>{{ liveSyncToast() }}</span>
        </div>
      }

      <!-- กรณียังไม่ได้จับคู่บัญชี -->
      @if (status() && !status()!.isLinked) {
        <section class="couple-card">
          <div class="couple-card-head">
            <div class="couple-icon-badge heart">
              <lucide-icon name="heart" [size]="22" [strokeWidth]="2" />
            </div>
            <div>
              <h3 class="budget-title">เชื่อมต่อบัญชีคู่รัก</h3>
              <div class="budget-subtitle">แชร์รหัสเชิญ 6 หลัก หรือกรอกรหัสของแฟนเพื่อเริ่มจดยอดหารและออมเงินร่วมกัน</div>
            </div>
          </div>

          <div class="invite-code-box">
            <span class="invite-code-label">รหัสเชิญของคุณ</span>
            <div class="invite-code-row">
              <strong class="invite-code-value">{{ status()!.inviteCode }}</strong>
              <button type="button" (click)="copyInviteCode()" class="btn-export-csv inline-icon-row">
                <lucide-icon [name]="copiedCode() ? 'check' : 'copy'" [size]="15" [strokeWidth]="2" />
                <span>{{ copiedCode() ? 'คัดลอกแล้ว' : 'คัดลอกรหัส' }}</span>
              </button>
            </div>
          </div>

          <div class="join-couple-row">
            <input
              type="text"
              maxlength="6"
              [ngModel]="joinCodeInput()"
              (ngModelChange)="joinCodeInput.set($event.toUpperCase()); coupleError.set(null)"
              placeholder="กรอกรหัส 6 หลักของแฟน..."
              class="form-control join-code-input"
            />
            <button
              type="button"
              (click)="joinPartner()"
              [disabled]="isJoining() || joinCodeInput().trim().length !== 6"
              class="btn btn-primary inline-icon-row justify-center">
              <lucide-icon name="link-2" [size]="16" [strokeWidth]="2" />
              <span>{{ isJoining() ? 'กำลังเชื่อม...' : 'เชื่อมต่อ' }}</span>
            </button>
          </div>

          @if (coupleError()) {
            <div class="slip-status error inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
              <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ coupleError() }}</span>
            </div>
          }
        </section>

        <!-- การ์ดคู่ 2 คอลัมน์: สแกนจ่ายเคลียร์ยอด & ตู้เซฟออมเงิน -->
        <div class="more-hub-grid">
          <div class="emerald-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="more-hub-icon" style="width:34px;height:34px;">
                  <lucide-icon name="qr-code" [size]="18" [strokeWidth]="2" />
                </span>
                <strong style="font-size:13.5px;">สแกนจ่ายเคลียร์ยอด</strong>
              </div>
              <p style="margin:0;font-size:11.5px;color:#64748B;">เปิดการ์ด QR พร้อมเพย์ 3 มิติ + ประทับตรา PAID</p>
            </div>
            <button type="button" (click)="openSettlementCard()" class="emerald-primary-pill-btn" style="padding:8px 12px;font-size:12.5px;">
              <lucide-icon name="qr-code" [size]="14" [strokeWidth]="2.2" />
              <span>ใช้ QR นี้</span>
            </button>
          </div>

          <div class="emerald-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="more-hub-icon" style="width:34px;height:34px;">
                  <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
                </span>
                <strong style="font-size:13.5px;">ตู้เซฟออมเงิน</strong>
              </div>
              <p style="margin:0;font-size:11.5px;color:#64748B;">หยอดเหรียญฟิสิกส์ 3 มิติเข้ากระปุกออมสิน</p>
            </div>
            <button type="button" (click)="openVaultDepositModal()" class="emerald-primary-pill-btn" style="padding:8px 12px;font-size:12.5px;">
              <lucide-icon name="coins" [size]="14" [strokeWidth]="2.2" />
              <span>ฝากเงิน</span>
            </button>
          </div>
        </div>

        <!-- ตั้งค่าพร้อมเพย์คู่รัก -->
        <section class="couple-card promptpay-config-card">
          <div class="couple-section-header" style="margin-bottom: 8px;">
            <div>
              <h3 class="budget-title inline-icon-row">
                <lucide-icon name="qr-code" [size]="17" [strokeWidth]="2" />
                <span>พร้อมเพย์สำหรับเคลียร์ยอด</span>
              </h3>
              <div class="budget-subtitle">ใช้สร้าง QR Code โอนเงินเข้าบัญชีอัตโนมัติ</div>
            </div>
            <button
              type="button"
              (click)="savePromptPaySettings()"
              [disabled]="isSavingPromptPay()"
              class="btn-budget-config inline-icon-row">
              <lucide-icon name="save" [size]="14" [strokeWidth]="2" />
              <span>{{ isSavingPromptPay() ? 'กำลังบันทึก...' : 'บันทึก' }}</span>
            </button>
          </div>
          <div class="promptpay-fields-grid">
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">พร้อมเพย์ของฉัน (เบอร์ / บัตรฯ)</label>
              <input
                type="tel"
                [(ngModel)]="myPromptPayInput"
                placeholder="เช่น 0812345678"
                class="form-control"
              />
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">พร้อมเพย์ของ {{ status()!.partnerUsername || 'คู่รัก' }} (สำรอง)</label>
              <input
                type="tel"
                [(ngModel)]="partnerPromptPayInput"
                placeholder="กรอกเผื่ออีกฝั่งยังไม่ตั้งค่า"
                class="form-control"
              />
            </div>
          </div>
        </section>
      }

      <!-- ส่วนที่ 1: ยอดค้างระหว่างเรา (Couple IOU Tracker) -->
      @if (status()?.isLinked) {
        <section class="couple-card">
          <div class="couple-section-header">
            <div>
              <h3 class="budget-title inline-icon-row">
                <lucide-icon name="arrow-right-left" [size]="17" [strokeWidth]="2" />
                <span>ยอดค้างระหว่างเรา</span>
              </h3>
              <div class="budget-subtitle">เชื่อมต่อกับ {{ status()!.partnerUsername }}</div>
            </div>

            <button type="button" (click)="openIouSheet()" class="btn-budget-config inline-icon-row">
              <lucide-icon name="plus" [size]="15" [strokeWidth]="2" />
              <span>เพิ่มรายการหาร</span>
            </button>
          </div>

          <div
            class="iou-balance-banner"
            [class.positive]="iouSummary().netBalance > 0"
            [class.negative]="iouSummary().netBalance < 0"
            [class.even]="iouSummary().netBalance === 0">
            <div class="iou-balance-text">
              @if (iouSummary().netBalance > 0) {
                <span>ยอดที่ต้องเคลียร์กัน ({{ status()!.partnerUsername }} ค้างคุณ)</span>
                <strong class="iou-amount">+{{ iouSummary().netBalance | number:'1.2-2' }} ฿</strong>
              } @else if (iouSummary().netBalance < 0) {
                <span>ยอดที่ต้องเคลียร์กัน (คุณค้าง {{ status()!.partnerUsername }})</span>
                <strong class="iou-amount">{{ (iouSummary().netBalance * -1) | number:'1.2-2' }} ฿</strong>
              } @else {
                <span>ยอดที่ต้องเคลียร์กัน: 0.00 ฿ — เคลียร์กันครบแล้ว</span>
              }
            </div>

            @if (iouSummary().items.length > 0) {
              <div class="iou-banner-actions">
                <button
                  type="button"
                  (click)="showIouDetails.set(!showIouDetails())"
                  class="emerald-see-all-btn"
                  style="background:rgba(255,255,255,0.85);border-radius:999px;padding:6px 12px;">
                  <span>{{ showIouDetails() ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียด' }}</span>
                  <lucide-icon [name]="showIouDetails() ? 'chevron-up' : 'chevron-right'" [size]="14" [strokeWidth]="2.2" />
                </button>
                @if (iouSummary().netBalance !== 0) {
                  <button
                    type="button"
                    (click)="openSettlementCard()"
                    class="btn-settlement-qr inline-icon-row">
                    <lucide-icon name="qr-code" [size]="15" [strokeWidth]="2" />
                    <span>สร้างการ์ด QR เคลียร์ยอด</span>
                  </button>
                }
                <button
                  type="button"
                  (click)="settleAll()"
                  [disabled]="isSettling()"
                  class="btn-settle-all inline-icon-row">
                  <lucide-icon name="circle-check" [size]="15" [strokeWidth]="2" />
                  <span>{{ isSettling() ? 'กำลังเคลียร์...' : 'เคลียร์ยอดทั้งหมด' }}</span>
                </button>
              </div>
            }
          </div>

          @if (iouSummary().items.length > 0 && showIouDetails()) {
            <div class="iou-list">
              @for (item of iouSummary().items; track item.iouId) {
                <div class="iou-item-row">
                  <div class="iou-item-info">
                    <div class="iou-item-title">{{ item.description }}</div>
                    <div class="iou-item-meta">
                      {{ item.paidByUserId === status()!.currentUserId ? 'คุณจ่าย' : item.paidByUsername + ' จ่าย' }}
                      • ยอดเต็ม {{ item.totalAmount | number:'1.2-2' }} ฿ • {{ item.iouDate }}
                    </div>
                  </div>
                  <div
                    class="iou-item-split"
                    [class.positive]="item.paidByUserId === status()!.currentUserId"
                    [class.negative]="item.paidByUserId !== status()!.currentUserId">
                    {{ item.paidByUserId === status()!.currentUserId ? '+' : '-' }}{{ item.splitAmount | number:'1.2-2' }} ฿
                  </div>
                </div>
              }
            </div>
          } @else {
            <div class="budget-empty">
              ยังไม่มีรายการรอเคลียร์ — กด <strong>"เพิ่มรายการหาร"</strong> หรือติ๊กหาร 2 ตอนจดรายจ่ายได้ทันที
            </div>
          }
        </section>

        <!-- การ์ดคู่ 2 คอลัมน์: สแกนจ่ายเคลียร์ยอด & ตู้เซฟออมเงิน -->
        <div class="more-hub-grid">
          <div class="emerald-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="more-hub-icon" style="width:34px;height:34px;">
                  <lucide-icon name="qr-code" [size]="18" [strokeWidth]="2" />
                </span>
                <strong style="font-size:13.5px;">สแกนจ่ายเคลียร์ยอด</strong>
              </div>
              <p style="margin:0;font-size:11.5px;color:#64748B;">เปิดการ์ด QR พร้อมเพย์ 3 มิติ + ประทับตรา PAID</p>
            </div>
            <button type="button" (click)="openSettlementCard()" class="emerald-primary-pill-btn" style="padding:8px 12px;font-size:12.5px;">
              <lucide-icon name="qr-code" [size]="14" [strokeWidth]="2.2" />
              <span>ใช้ QR นี้</span>
            </button>
          </div>

          <div class="emerald-card" style="margin-bottom:0;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="more-hub-icon" style="width:34px;height:34px;">
                  <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
                </span>
                <strong style="font-size:13.5px;">ตู้เซฟออมเงิน</strong>
              </div>
              <p style="margin:0;font-size:11.5px;color:#64748B;">หยอดเหรียญฟิสิกส์ 3 มิติเข้ากระปุกออมสิน</p>
            </div>
            <button type="button" (click)="openVaultDepositModal()" class="emerald-primary-pill-btn" style="padding:8px 12px;font-size:12.5px;">
              <lucide-icon name="coins" [size]="14" [strokeWidth]="2.2" />
              <span>ฝากเงิน</span>
            </button>
          </div>
        </div>

        <!-- ตั้งค่าพร้อมเพย์คู่รัก -->
        <section class="couple-card promptpay-config-card">
          <div class="couple-section-header" style="margin-bottom: 8px;">
            <div>
              <h3 class="budget-title inline-icon-row">
                <lucide-icon name="qr-code" [size]="17" [strokeWidth]="2" />
                <span>พร้อมเพย์สำหรับเคลียร์ยอด</span>
              </h3>
              <div class="budget-subtitle">ใช้สร้าง QR Code โอนเงินเข้าบัญชีอัตโนมัติ</div>
            </div>
            <button
              type="button"
              (click)="savePromptPaySettings()"
              [disabled]="isSavingPromptPay()"
              class="btn-budget-config inline-icon-row">
              <lucide-icon name="save" [size]="14" [strokeWidth]="2" />
              <span>{{ isSavingPromptPay() ? 'กำลังบันทึก...' : 'บันทึก' }}</span>
            </button>
          </div>
          <div class="promptpay-fields-grid">
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">พร้อมเพย์ของฉัน (เบอร์ / บัตรฯ)</label>
              <input
                type="tel"
                [(ngModel)]="myPromptPayInput"
                placeholder="เช่น 0812345678"
                class="form-control"
              />
            </div>
            <div class="form-group" style="margin-bottom: 0;">
              <label class="form-label">พร้อมเพย์ของ {{ status()!.partnerUsername || 'คู่รัก' }} (สำรอง)</label>
              <input
                type="tel"
                [(ngModel)]="partnerPromptPayInput"
                placeholder="กรอกเผื่ออีกฝั่งยังไม่ตั้งค่า"
                class="form-control"
              />
            </div>
          </div>
        </section>
      }

      <!-- ส่วนที่ 2: กระปุกออมสินคู่รัก (Live Sync) -->
      <section class="couple-card">
        <div class="couple-section-header">
          <div>
            <h3 class="budget-title inline-icon-row">
              <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
              <span>กระปุกออมสินคู่รัก</span>
            </h3>
            <div class="budget-subtitle">
              อัปเดตยอดออมแบบเรียลไทม์ทั้ง 2 ฝั่ง
              @if (signalrService.connected()) {
                <span class="live-dot-badge">
                  <span class="live-ping-wrap" aria-hidden="true">
                    <span class="live-ping-ring"></span>
                    <span class="live-ping-dot"></span>
                  </span>
                  <span>Live</span>
                </span>
              }
            </div>
          </div>

          <button type="button" (click)="openJarSheet()" class="btn-budget-config inline-icon-row">
            <lucide-icon name="plus" [size]="15" [strokeWidth]="2" />
            <span>สร้างกระปุกออมสิน</span>
          </button>
        </div>

        @if (savingJars().length > 0) {
          <div class="goals-list">
            @for (jar of savingJars(); track jar.jarId) {
              <div class="goal-item-card jar-anim-card staggered-item" [style.--index]="$index">
                @if (jarFloats()[jar.jarId]; as fl) {
                  @for (f of [fl]; track f.key) {
                    <div
                      class="jar-float-delta"
                      [class.positive]="f.delta > 0"
                      [class.negative]="f.delta < 0">
                      {{ f.delta > 0 ? '+' : '-' }}{{ (f.delta > 0 ? f.delta : -f.delta) | number:'1.0-2' }} ฿
                    </div>
                  }
                }

                <div class="goal-item-top">
                  <div class="goal-title-group">
                    <div
                      class="goal-icon-circle jar-piggy-wrap"
                      [class.bounce]="jarAnimState()[jar.jarId] === 'deposit'"
                      [class.shake]="jarAnimState()[jar.jarId] === 'withdraw'">
                      @if (jarAnimState()[jar.jarId] === 'deposit') {
                        <svg class="jar-coin-drop" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <circle cx="12" cy="12" r="10" fill="#FBBF24" stroke="#D97706" stroke-width="2" />
                          <text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="#78350F">฿</text>
                        </svg>
                      }
                      <lucide-icon [name]="jar.icon || 'piggy-bank'" [size]="19" [strokeWidth]="2" />
                    </div>
                    <div>
                      <div class="goal-name">{{ jar.title }}</div>
                      <div class="goal-amounts">
                        <strong>{{ getDisplayedJarAmount(jar) | number:'1.2-2' }}</strong> / {{ jar.targetAmount | number:'1.2-2' }} ฿
                        ({{ getJarPct(jar) | number:'1.0-0' }}%)
                      </div>
                    </div>
                  </div>

                  <div class="goal-card-btns">
                    <button type="button" (click)="openEditJarSheet(jar)" class="btn-goal-del" aria-label="แก้ไขกระปุก Live">
                      <lucide-icon name="pencil" [size]="15" [strokeWidth]="2" />
                    </button>
                    <button type="button" (click)="deleteJar(jar.jarId)" class="btn-goal-del" aria-label="ลบกระปุก Live">
                      <lucide-icon name="trash-2" [size]="15" [strokeWidth]="2" />
                    </button>
                  </div>
                </div>

                <app-bank-vault
                  [jarId]="jar.jarId"
                  [currentAmount]="jar.currentAmount"
                  [targetAmount]="jar.targetAmount"
                  [logs]="jar.logs"
                  [partnerUsername]="status()?.partnerUsername || ''" />

                <div class="budget-bar-track" style="margin-top: 10px;">
                  <div class="budget-bar-fill safe" [style.width.%]="getJarBarWidth(jar)">
                    <span class="budget-bar-shimmer"></span>
                  </div>
                </div>

                <div class="jar-quick-btns">
                  <button type="button" (click)="quickDepositJar(jar.jarId, 100)" [disabled]="jarBusyId() === jar.jarId" class="jar-quick-chip">+100</button>
                  <button type="button" (click)="quickDepositJar(jar.jarId, 500)" [disabled]="jarBusyId() === jar.jarId" class="jar-quick-chip">+500</button>
                  <button type="button" (click)="quickDepositJar(jar.jarId, 1000)" [disabled]="jarBusyId() === jar.jarId" class="jar-quick-chip">+1,000</button>
                  <button type="button" (click)="openJarDepositSheet(jar)" class="jar-quick-chip custom">กรอกเอง</button>
                </div>

                @if (jar.logs && jar.logs.length > 0) {
                  <div class="jar-logs-list">
                    @for (log of jar.logs.slice(0, 5); track log.logId) {
                      <div class="jar-log-row">
                        <div class="jar-log-main">
                          <span>{{ log.username }} หยอด +{{ log.amount | number:'1.0-2' }} ฿</span>
                          <span class="jar-log-time">{{ formatLogTime(log.createdAt) }}</span>
                        </div>
                        <div class="jar-log-actions">
                          <button type="button" (click)="openEditLogSheet(log)" class="jar-log-btn" aria-label="แก้ไขรายการหยอด">
                            <lucide-icon name="pencil" [size]="12" [strokeWidth]="2" />
                          </button>
                          <button type="button" (click)="deleteJarLog(log.logId)" [disabled]="jarBusyId() === jar.jarId" class="jar-log-btn del" aria-label="ลบรายการหยอด">
                            <lucide-icon name="trash-2" [size]="12" [strokeWidth]="2" />
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        } @else {
          <div class="budget-empty">
            ยังไม่มีกระปุกออมสิน — กด <strong>"สร้างกระปุกออมสิน"</strong> เพื่อออมเงินและซิงก์ยอดกับแฟนแบบเรียลไทม์
          </div>
        }
      </section>
      }
    </div>

    <!-- Bottom Sheet: เพิ่มรายการสำรองจ่าย (IOU) -->
    @if (showIouSheet()) {
      <div class="sheet-backdrop" (click)="showIouSheet.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="arrow-right-left" [size]="18" [strokeWidth]="2" />
              <span>เพิ่มรายการสำรองจ่าย</span>
            </h3>
            <button type="button" (click)="showIouSheet.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>ใครเป็นคนจ่ายเงิน?</label>
              <div class="segmented-tabs" style="margin-bottom: 0;">
                <button
                  type="button"
                  (click)="iouPaidBy.set(status()!.currentUserId)"
                  class="seg-btn"
                  [class.active]="iouPaidBy() === status()!.currentUserId">
                  ฉันจ่าย
                </button>
                <button
                  type="button"
                  (click)="iouPaidBy.set(status()!.partnerUserId!)"
                  class="seg-btn"
                  [class.active]="iouPaidBy() === status()!.partnerUserId">
                  {{ status()!.partnerUsername }} จ่าย
                </button>
              </div>
            </div>

            <div class="sheet-field">
              <label>รายละเอียด</label>
              <input type="text" [(ngModel)]="iouDesc" placeholder="เช่น ค่าชาบู, ค่าตั๋วหนัง" class="form-control" />
            </div>

            <div class="date-pair">
              <div class="sheet-field">
                <label>ยอดเต็มบิล (บาท)</label>
                <input type="number" [(ngModel)]="iouTotal" (ngModelChange)="onIouTotalChange($event)" placeholder="0.00" class="form-control" />
              </div>
              <div class="sheet-field">
                <label>ยอดหารค้างจ่าย (บาท)</label>
                <input type="number" [(ngModel)]="iouSplit" placeholder="0.00" class="form-control" />
              </div>
            </div>

            <div class="sheet-field">
              <label>วันที่</label>
              <input type="date" [(ngModel)]="iouDate" class="form-control" />
            </div>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="showIouSheet.set(false)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitIou()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังบันทึก...' : 'บันทึกรายการ' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: สร้างกระปุกออมสิน Live Sync -->
    @if (showJarSheet()) {
      <div class="sheet-backdrop" (click)="showJarSheet.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
              <span>สร้างกระปุกเป้าหมาย Live Sync</span>
            </h3>
            <button type="button" (click)="showJarSheet.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>ชื่อเป้าหมาย</label>
              <input type="text" [(ngModel)]="jarTitle" placeholder="เช่น ทริปญี่ปุ่น, ซื้อคอนโด" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>ยอดเป้าหมาย (บาท)</label>
              <input type="number" [(ngModel)]="jarTarget" placeholder="30000" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>เลือกไอคอน</label>
              <div class="goal-icon-picker">
                @for (ic of ['piggy-bank', 'plane', 'utensils', 'gift']; track ic) {
                  <button
                    type="button"
                    (click)="jarIcon = ic"
                    class="goal-icon-opt"
                    [class.active]="jarIcon === ic">
                    <lucide-icon [name]="ic" [size]="18" [strokeWidth]="2" />
                  </button>
                }
              </div>
            </div>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="showJarSheet.set(false)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitJar()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังสร้าง...' : 'สร้างกระปุก' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: หยอดกระปุก Live Sync แบบกรอกเอง -->
    @if (depositingJar()) {
      <div class="sheet-backdrop" (click)="depositingJar.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="coins" [size]="18" [strokeWidth]="2" />
              <span>หยอดกระปุก: {{ depositingJar()!.title }}</span>
            </h3>
            <button type="button" (click)="depositingJar.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>จำนวนเงิน (บาท)</label>
              <input type="number" [(ngModel)]="jarCustomAmount" placeholder="500" class="form-control" />
            </div>

            <label class="couple-split-checkbox" style="margin-bottom: 4px;">
              <input
                type="checkbox"
                [ngModel]="jarDeductFromBalance()"
                (ngModelChange)="jarDeductFromBalance.set($event)"
              />
              <lucide-icon name="wallet" [size]="15" [strokeWidth]="2" class="shrink-0" />
              <span>หักจากยอดเงินคงเหลือหลักด้วย</span>
            </label>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="depositingJar.set(null)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitCustomJarDeposit()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="coins" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังบันทึก...' : 'ยืนยัน' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: แก้ไขข้อมูลกระปุก Live Sync -->
    @if (editingJar()) {
      <div class="sheet-backdrop" (click)="editingJar.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="pencil" [size]="18" [strokeWidth]="2" />
              <span>แก้ไขกระปุก: {{ editingJar()!.title }}</span>
            </h3>
            <button type="button" (click)="editingJar.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>ชื่อเป้าหมาย</label>
              <input type="text" [(ngModel)]="editJarTitle" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>ยอดเป้าหมาย (บาท)</label>
              <input type="number" [(ngModel)]="editJarTarget" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>ยอดสะสมปัจจุบัน (บาท)</label>
              <input type="number" [(ngModel)]="editJarCurrent" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>เลือกไอคอน</label>
              <div class="goal-icon-picker">
                @for (ic of ['piggy-bank', 'plane', 'utensils', 'gift']; track ic) {
                  <button
                    type="button"
                    (click)="editJarIcon = ic"
                    class="goal-icon-opt"
                    [class.active]="editJarIcon === ic">
                    <lucide-icon [name]="ic" [size]="18" [strokeWidth]="2" />
                  </button>
                }
              </div>
            </div>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="editingJar.set(null)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitEditJar()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: แก้ไขยอดประวัติการหยอดเงิน -->
    @if (editingLog()) {
      <div class="sheet-backdrop" (click)="editingLog.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="pencil" [size]="18" [strokeWidth]="2" />
              <span>แก้ไขยอดหยอดกระปุก</span>
            </h3>
            <button type="button" (click)="editingLog.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>จำนวนเงินใหม่ (บาท)</label>
              <input type="number" [(ngModel)]="editLogAmount" class="form-control" />
            </div>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="editingLog.set(null)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitEditLog()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังบันทึก...' : 'บันทึก' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Modal ตู้เซฟออมเงินฟิสิกส์ & ฝากเงิน (Physics Bank Vault Deposit Modal) -->
    @if (showVaultDepositModal()) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="showVaultDepositModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
              <span>ตู้เซฟออมเงินฟิสิกส์ (ฝากเงินออม)</span>
            </h3>
            <button type="button" (click)="showVaultDepositModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          @if (savingJars().length === 0) {
            <div class="budget-empty" style="margin: 12px 0;">
              ยังไม่มีกระปุกออมสิน — สร้างกระปุกแรกเพื่อเริ่มหยอดเหรียญฟิสิกส์ 3 มิติ
            </div>
            <button type="button" (click)="showVaultDepositModal.set(false); openJarSheet()" class="emerald-primary-pill-btn">
              <lucide-icon name="plus" [size]="16" [strokeWidth]="2.4" />
              <span>สร้างกระปุกออมสินแรก</span>
            </button>
          } @else {
            @if (selectedVaultJar(); as vJar) {
              <div class="sheet-form" style="gap: 12px;">
                @if (savingJars().length > 1) {
                  <div class="sheet-field">
                    <label>เลือกกระปุกออมสิน</label>
                    <select [ngModel]="selectedVaultJarId()" (ngModelChange)="selectedVaultJarId.set(+$event)" class="form-control">
                      @for (j of savingJars(); track j.jarId) {
                        <option [ngValue]="j.jarId">{{ j.title }} (฿{{ j.currentAmount | number:'1.0-0' }} / ฿{{ j.targetAmount | number:'1.0-0' }})</option>
                      }
                    </select>
                  </div>
                }

                <app-bank-vault
                  [jarId]="vJar.jarId"
                  [currentAmount]="vJar.currentAmount"
                  [targetAmount]="vJar.targetAmount"
                  [title]="vJar.title" />

                <div class="sheet-field">
                  <label>จำนวนเงินที่ต้องการฝาก (บาท)</label>
                  <input type="number" [(ngModel)]="vaultDepositAmount" placeholder="เช่น 500" class="form-control" />
                  <div style="display:flex;gap:8px;margin-top:6px;">
                    <button type="button" (click)="vaultDepositAmount = 100" class="jar-quick-chip">+100</button>
                    <button type="button" (click)="vaultDepositAmount = 500" class="jar-quick-chip">+500</button>
                    <button type="button" (click)="vaultDepositAmount = 1000" class="jar-quick-chip">+1,000</button>
                  </div>
                </div>

                <div class="sheet-actions">
                  <button type="button" (click)="showVaultDepositModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
                  <button
                    type="button"
                    (click)="submitVaultDeposit()"
                    [disabled]="isSubmitting() || vaultDepositAmount <= 0"
                    class="emerald-primary-pill-btn"
                    style="flex:1;">
                    <lucide-icon name="coins" [size]="16" [strokeWidth]="2.2" />
                    <span>{{ isSubmitting() ? 'กำลังฝากเงิน...' : 'ยืนยันฝากเงิน' }}</span>
                  </button>
                </div>
              </div>
            }
          }
        </div>
      </div>
    }

    <!-- Modal: การ์ดสรุปบิลเคลียร์ยอดค้างพร้อม QR Code พร้อมเพย์ -->
    @if (showSettlementModal()) {
      <div class="sheet-backdrop" (click)="showSettlementModal.set(false)">
        <div class="sheet-dialog settlement-sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="qr-code" [size]="18" [strokeWidth]="2" />
              <span>การ์ดสรุปบิลเคลียร์ยอด</span>
            </h3>
            <button type="button" (click)="showSettlementModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="settlement-flip-scene">
            <div
              class="settlement-flip-inner"
              [class.flipped]="isCardFlipped()"
              [class.stamp-shaking]="showPaidStamp()">
              <!-- Front Face -->
              <div
                class="settlement-card-preview settlement-card-face front"
                [style.pointer-events]="isCardFlipped() ? 'none' : 'auto'"
                [style.z-index]="isCardFlipped() ? 1 : 2">
                <div class="settlement-foil-sweep" aria-hidden="true"></div>

                @if (showPaidStamp()) {
                  <div class="paid-ink-stamp" aria-hidden="true">PAID • เคลียร์แล้ว</div>
                }

                <div class="settlement-card-top">
                  <div class="settlement-card-title">สรุปยอดเคลียร์บิลคู่รัก</div>
                  <div class="settlement-card-date">{{ settlementDateLabel() }}</div>
                </div>

                <div class="settlement-transfer-pill">
                  <strong>{{ settlementInfo().payerName }}</strong>
                  <span>โอนให้</span>
                  <strong>{{ settlementInfo().receiverName }}</strong>
                </div>

                <div class="settlement-net-amount">
                  {{ settlementInfo().netAmount | number:'1.2-2' }} ฿
                </div>

                <div class="settlement-qr-box">
                  <div class="settlement-qr-header">Thai QR Payment • PromptPay</div>
                  @if (settlementQrUrl()) {
                    <img [src]="settlementQrUrl()!" alt="PromptPay QR Code" class="settlement-qr-img" />
                    <div class="settlement-qr-id">
                      พร้อมเพย์: {{ maskedReceiverPromptPay() }}
                    </div>
                  } @else {
                    <div class="settlement-qr-missing">
                      <p>ยังไม่มีเลขพร้อมเพย์ของ {{ settlementInfo().receiverName }}</p>
                      <div class="settlement-inline-pp">
                        <input
                          type="tel"
                          [(ngModel)]="inlineReceiverPromptPay"
                          placeholder="กรอกเบอร์ 10 หลัก หรือเลขบัตร 13 หลัก"
                          class="form-control"
                        />
                        <button type="button" (click)="applyInlinePromptPay()" class="btn btn-primary btn-sm">
                          สร้าง QR
                        </button>
                      </div>
                    </div>
                  }
                </div>

                @if (settlementRecentItems().length > 0) {
                  <div class="settlement-items-box">
                    <div class="settlement-items-label">รายการค้างล่าสุด ({{ settlementRecentItems().length }} รายการ)</div>
                    @for (item of settlementRecentItems().slice(0, 3); track item.iouId) {
                      <div class="settlement-item-line">
                        <span>{{ item.description }}</span>
                        <strong>{{ item.splitAmount | number:'1.2-2' }} ฿</strong>
                      </div>
                    }
                  </div>
                }

                @if (iouSummary().items.length > 0) {
                  <button type="button" (click)="isCardFlipped.set(true)" class="settlement-flip-btn inline-icon-row">
                    <lucide-icon name="rotate-ccw" [size]="13" [strokeWidth]="2.2" />
                    <span>พลิกดูรายการทั้งหมด ({{ iouSummary().items.length }})</span>
                  </button>
                }
              </div>

              <!-- Back Face -->
              <div
                class="settlement-card-preview settlement-card-face back"
                [style.pointer-events]="isCardFlipped() ? 'auto' : 'none'"
                [style.z-index]="isCardFlipped() ? 2 : 1"
                (click)="isCardFlipped.set(false)">
                <div class="settlement-card-top">
                  <div class="settlement-card-title">รายการหารบิลทั้งหมด</div>
                  <div class="settlement-card-date">รวม {{ iouSummary().items.length }} รายการ</div>
                </div>

                <div class="settlement-back-list" (click)="$event.stopPropagation()">
                  @for (item of iouSummary().items; track item.iouId) {
                    <div class="settlement-item-line">
                      <div class="settlement-back-item-meta">
                        <span>{{ item.description }}</span>
                        <small>{{ item.paidByUserId === status()?.currentUserId ? 'คุณจ่าย' : item.paidByUsername + ' จ่าย' }} • {{ item.iouDate }}</small>
                      </div>
                      <strong>{{ item.splitAmount | number:'1.2-2' }} ฿</strong>
                    </div>
                  }
                </div>

                <button
                  type="button"
                  (click)="$event.stopPropagation(); isCardFlipped.set(false)"
                  class="settlement-flip-btn inline-icon-row">
                  <lucide-icon name="qr-code" [size]="13" [strokeWidth]="2.2" />
                  <span>พลิกกลับหน้า QR Code</span>
                </button>
              </div>
            </div>
          </div>

          @if (settlementError()) {
            <div class="slip-status error inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
              <lucide-icon name="alert-triangle" [size]="15" [strokeWidth]="2" class="shrink-0" />
              <span>{{ settlementError() }}</span>
            </div>
          }

          <div class="settlement-actions-stack">
            <div class="settlement-share-row">
              <button
                type="button"
                (click)="shareSettlementCard()"
                [disabled]="isExportingCard() || !settlementQrUrl()"
                class="btn btn-secondary inline-icon-row justify-center">
                <lucide-icon name="share-2" [size]="15" [strokeWidth]="2" />
                <span>แชร์ส่งเข้าแชท</span>
              </button>
              <button
                type="button"
                (click)="downloadSettlementCard()"
                [disabled]="isExportingCard() || !settlementQrUrl()"
                class="btn btn-secondary inline-icon-row justify-center">
                <lucide-icon name="download" [size]="15" [strokeWidth]="2" />
                <span>บันทึกรูปภาพ</span>
              </button>
            </div>

            <button
              type="button"
              (click)="settleFromCard()"
              [disabled]="isSettling()"
              class="btn btn-primary inline-icon-row justify-center"
              style="width: 100%; background: linear-gradient(135deg, #059669, #10B981); border-color: #059669;">
              <lucide-icon name="circle-check" [size]="16" [strokeWidth]="2" />
              <span>{{ isSettling() ? 'กำลังเคลียร์ยอด...' : 'โอนแล้ว — เคลียร์ยอดเป็น 0.00 ฿' }}</span>
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class CoupleComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  signalrService = inject(SignalrService);

  initialMode = input<'couple' | 'trip'>('couple');
  statusChanged = output<CoupleStatus>();
  balanceChanged = output<void>();
  activeTripsChanged = output<TripLedger[]>();

  showIouDetails = signal<boolean>(true);
  showVaultDepositModal = signal<boolean>(false);
  selectedVaultJarId = signal<number | null>(null);
  vaultDepositAmount = 500;
  coupleSubMode = signal<'couple' | 'goals' | 'trip'>('couple');

  selectedVaultJar = computed(() => {
    const jars = this.savingJars();
    if (jars.length === 0) return null;
    const id = this.selectedVaultJarId();
    return jars.find(j => j.jarId === id) ?? jars[0];
  });

  openVaultDepositModal() {
    const jars = this.savingJars();
    if (jars.length > 0 && !this.selectedVaultJarId()) {
      this.selectedVaultJarId.set(jars[0].jarId);
    }
    this.vaultDepositAmount = 500;
    this.showVaultDepositModal.set(true);
  }

  submitVaultDeposit() {
    const jar = this.selectedVaultJar();
    const amount = Number(this.vaultDepositAmount || 0);
    if (!jar || amount <= 0 || this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.transactionService.depositSavingJar(jar.jarId, amount, true).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.showVaultDepositModal.set(false);
        this.toastService.show(`ฝากเงินออม +฿${amount.toLocaleString()} เข้า "${jar.title}" แล้ว!`, 'success');
        this.loadSavingJars();
        this.balanceChanged.emit();
      },
      error: () => {
        this.isSubmitting.set(false);
        this.toastService.show('ไม่สามารถฝากเงินได้ กรุณาลองใหม่', 'info');
      }
    });
  }

  scrollToVaultSection() {
    this.openVaultDepositModal();
  }
  private modeSyncEffect = effect(() => {
    this.coupleSubMode.set(this.initialMode());
  });

  status = signal<CoupleStatus | null>(null);
  iouSummary = signal<CoupleIouSummary>({ netBalance: 0, partnerUsername: null, items: [] });
  savingJars = signal<SavingJar[]>([]);
  jarFloats = signal<Record<number, { delta: number; key: number }>>({});
  jarAnimState = signal<Record<number, 'deposit' | 'withdraw'>>({});
  displayedJarAmounts = signal<Record<number, number>>({});
  liveSyncToast = signal<string | null>(null);
  jarBusyId = signal<number | null>(null);
  private syncToastTimer: ReturnType<typeof setTimeout> | null = null;
  private floatSeq = 0;
  private jarRafIds: Record<number, number> = {};

  showJarSheet = signal<boolean>(false);
  depositingJar = signal<SavingJar | null>(null);
  editingJar = signal<SavingJar | null>(null);
  editingLog = signal<SavingJarLog | null>(null);
  jarDeductFromBalance = signal<boolean>(true);
  jarTitle = '';
  jarTarget = 0;
  jarIcon = 'piggy-bank';
  jarCustomAmount = 0;
  editJarTitle = '';
  editJarTarget = 0;
  editJarCurrent = 0;
  editJarIcon = 'piggy-bank';
  editLogAmount = 0;

  joinCodeInput = signal<string>('');
  copiedCode = signal<boolean>(false);
  isJoining = signal<boolean>(false);
  isSettling = signal<boolean>(false);
  coupleError = signal<string | null>(null);

  // PromptPay & Settlement Card state
  myPromptPayInput = '';
  partnerPromptPayInput = '';
  isSavingPromptPay = signal<boolean>(false);
  showSettlementModal = signal<boolean>(false);
  settlementQrUrl = signal<string | null>(null);
  settlementError = signal<string | null>(null);
  inlineReceiverPromptPay = '';
  isExportingCard = signal<boolean>(false);
  showPaidStamp = signal<boolean>(false);
  isCardFlipped = signal<boolean>(false);

  // Sheet state
  showIouSheet = signal<boolean>(false);
  isSubmitting = signal<boolean>(false);
  sheetError = signal<string | null>(null);

  // IOU form
  iouPaidBy = signal<number>(0);
  iouDesc = '';
  iouTotal = 0;
  iouSplit = 0;
  iouDate = new Date().toISOString().split('T')[0];

  ngOnInit() {
    if (typeof localStorage !== 'undefined') {
      this.myPromptPayInput = localStorage.getItem('et_my_promptpay') || '';
      this.partnerPromptPayInput = localStorage.getItem('et_partner_promptpay') || '';
    }
    this.signalrService.start();
    this.signalrService.syncEvents$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(evt => {
        this.loadSavingJars(true);
        if (this.status()?.isLinked) {
          this.loadIous();
        }
        if (evt.message && evt.actorUserId !== this.status()?.currentUserId) {
          this.showLiveToast(evt.message);
        }
      });
    this.loadAll();
  }

  loadAll() {
    this.transactionService.getCoupleStatus().subscribe({
      next: (st) => {
        this.status.set(st);
        if (st.promptPayId) {
          this.myPromptPayInput = st.promptPayId;
          if (typeof localStorage !== 'undefined') localStorage.setItem('et_my_promptpay', st.promptPayId);
        }
        if (st.partnerPromptPayId) {
          this.partnerPromptPayInput = st.partnerPromptPayId;
          if (typeof localStorage !== 'undefined') localStorage.setItem('et_partner_promptpay', st.partnerPromptPayId);
        }
        this.statusChanged.emit(st);
        if (st.isLinked) {
          this.loadIous();
        }
        this.loadSavingJars(false);
      }
    });
  }

  loadSavingJars(triggerAnim = false) {
    this.transactionService.getSavingJars().subscribe({
      next: (jars) => this.setSavingJarsWithAnimations(jars, triggerAnim)
    });
  }

  private setSavingJarsWithAnimations(nextJars: SavingJar[], triggerAnim: boolean) {
    const prevMap = new Map(this.savingJars().map(j => [j.jarId, j.currentAmount]));
    this.savingJars.set(nextJars);

    const displayed = { ...this.displayedJarAmounts() };
    for (const jar of nextJars) {
      const prevAmount = prevMap.get(jar.jarId);
      if (triggerAnim && prevAmount !== undefined && jar.currentAmount !== prevAmount) {
        this.triggerJarEffects(jar.jarId, prevAmount, jar.currentAmount);
        if (jar.targetAmount > 0 && prevAmount < jar.targetAmount && jar.currentAmount >= jar.targetAmount) {
          launchConfetti();
        }
      } else if (displayed[jar.jarId] === undefined || !triggerAnim) {
        displayed[jar.jarId] = jar.currentAmount;
      }
    }
    this.displayedJarAmounts.set(displayed);
  }

  private applyUpdatedJar(updated: SavingJar) {
    const prev = this.savingJars().find(j => j.jarId === updated.jarId);
    const oldAmount = prev ? prev.currentAmount : updated.currentAmount;
    this.savingJars.update(list => list.map(j => (j.jarId === updated.jarId ? updated : j)));
    if (updated.currentAmount !== oldAmount) {
      this.triggerJarEffects(updated.jarId, oldAmount, updated.currentAmount);
      if (updated.targetAmount > 0 && oldAmount < updated.targetAmount && updated.currentAmount >= updated.targetAmount) {
        launchConfetti();
      }
    } else {
      this.displayedJarAmounts.update(m => ({ ...m, [updated.jarId]: updated.currentAmount }));
    }
  }

  private triggerJarEffects(jarId: number, fromVal: number, toVal: number) {
    const delta = Number((toVal - fromVal).toFixed(2));
    if (delta === 0) return;

    const seq = ++this.floatSeq;
    const animType: 'deposit' | 'withdraw' = delta > 0 ? 'deposit' : 'withdraw';

    this.jarFloats.update(m => ({ ...m, [jarId]: { delta, key: seq } }));
    this.jarAnimState.update(m => ({ ...m, [jarId]: animType }));

    setTimeout(() => {
      this.jarFloats.update(m => {
        if (m[jarId]?.key !== seq) return m;
        const copy = { ...m };
        delete copy[jarId];
        return copy;
      });
    }, 1250);

    setTimeout(() => {
      this.jarAnimState.update(m => {
        if (m[jarId] !== animType) return m;
        const copy = { ...m };
        delete copy[jarId];
        return copy;
      });
    }, 700);

    if (this.jarRafIds[jarId]) {
      cancelAnimationFrame(this.jarRafIds[jarId]);
    }
    const startVal = this.displayedJarAmounts()[jarId] ?? fromVal;
    const startTime = performance.now();
    const duration = 500;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (toVal - startVal) * eased;
      this.displayedJarAmounts.update(m => ({ ...m, [jarId]: current }));
      if (t < 1) {
        this.jarRafIds[jarId] = requestAnimationFrame(tick);
      } else {
        this.displayedJarAmounts.update(m => ({ ...m, [jarId]: toVal }));
        delete this.jarRafIds[jarId];
      }
    };
    this.jarRafIds[jarId] = requestAnimationFrame(tick);
  }

  private showLiveToast(msg: string) {
    if (this.syncToastTimer) clearTimeout(this.syncToastTimer);
    this.liveSyncToast.set(msg);
    this.syncToastTimer = setTimeout(() => {
      this.liveSyncToast.set(null);
      this.syncToastTimer = null;
    }, 5000);
  }

  loadIous() {
    this.transactionService.getCoupleIous().subscribe({
      next: (res) => this.iouSummary.set(res)
    });
  }

  async copyInviteCode() {
    const code = this.status()?.inviteCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      this.copiedCode.set(true);
      this.toastService.show('คัดลอกรหัสเชิญสำเร็จ', 'success');
      setTimeout(() => this.copiedCode.set(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  joinPartner() {
    const code = this.joinCodeInput().trim();
    if (code.length !== 6) return;

    this.isJoining.set(true);
    this.coupleError.set(null);

    this.transactionService.joinCouple(code).subscribe({
      next: (st) => {
        this.isJoining.set(false);
        this.status.set(st);
        this.statusChanged.emit(st);
        this.loadIous();
        this.loadSavingJars(false);
      },
      error: (err) => {
        this.isJoining.set(false);
        this.coupleError.set(err.error?.message || 'ไม่สามารถเชื่อมต่อบัญชีได้');
      }
    });
  }

  settleAll() {
    this.isSettling.set(true);
    this.transactionService.settleCoupleIous().subscribe({
      next: () => {
        this.isSettling.set(false);
        this.loadIous();
        launchConfetti();
      },
      error: () => this.isSettling.set(false)
    });
  }

  savePromptPaySettings() {
    const myDigits = normalizePromptPayId(this.myPromptPayInput);
    const partnerDigits = normalizePromptPayId(this.partnerPromptPayInput);
    if (myDigits && myDigits.length !== 10 && myDigits.length !== 13) {
      this.toastService.show('พร้อมเพย์ของฉันต้องเป็นเบอร์ 10 หลัก หรือบัตรฯ 13 หลัก', 'info');
      return;
    }
    if (partnerDigits && partnerDigits.length !== 10 && partnerDigits.length !== 13) {
      this.toastService.show('พร้อมเพย์ของคู่รักต้องเป็นเบอร์ 10 หลัก หรือบัตรฯ 13 หลัก', 'info');
      return;
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('et_my_promptpay', myDigits);
      localStorage.setItem('et_partner_promptpay', partnerDigits);
    }
    this.myPromptPayInput = myDigits;
    this.partnerPromptPayInput = partnerDigits;

    this.isSavingPromptPay.set(true);
    this.transactionService.updatePromptPayId(myDigits || null).subscribe({
      next: () => {
        this.isSavingPromptPay.set(false);
        this.toastService.show('บันทึกเลขพร้อมเพย์เรียบร้อย', 'success');
      },
      error: () => {
        this.isSavingPromptPay.set(false);
        this.toastService.show('บันทึกพร้อมเพย์ลงเครื่องแล้ว', 'info');
      }
    });
  }

  settlementInfo() {
    const net = this.iouSummary().netBalance;
    const me = this.authService.currentUsername() || 'ฉัน';
    const partner = this.status()?.partnerUsername || 'คู่รัก';
    const iOwePartner = net < 0;
    const payerName = iOwePartner ? me : partner;
    const receiverName = iOwePartner ? partner : me;
    const receiverPromptPay = iOwePartner
      ? normalizePromptPayId(this.status()?.partnerPromptPayId || this.partnerPromptPayInput || '')
      : normalizePromptPayId(this.status()?.promptPayId || this.myPromptPayInput || '');
    return {
      iOwePartner,
      payerName,
      receiverName,
      netAmount: Math.abs(net),
      receiverPromptPay
    };
  }

  settlementDateLabel(): string {
    return new Date().toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  settlementRecentItems() {
    return (this.iouSummary().items || []).slice(0, 5);
  }

  maskedReceiverPromptPay(): string {
    return maskPromptPayId(this.settlementInfo().receiverPromptPay || this.inlineReceiverPromptPay);
  }

  async openSettlementCard() {
    this.settlementError.set(null);
    this.settlementQrUrl.set(null);
    this.inlineReceiverPromptPay = '';
    this.showPaidStamp.set(false);
    this.isCardFlipped.set(false);
    this.showSettlementModal.set(true);

    const info = this.settlementInfo();
    if (info.receiverPromptPay) {
      await this.regenerateSettlementQr(info.receiverPromptPay, info.netAmount);
    }
  }

  async applyInlinePromptPay() {
    const digits = normalizePromptPayId(this.inlineReceiverPromptPay);
    if (digits.length !== 10 && digits.length !== 13) {
      this.settlementError.set('กรุณากรอกเบอร์โทรศัพท์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก');
      return;
    }

    const info = this.settlementInfo();
    if (info.iOwePartner) {
      this.partnerPromptPayInput = digits;
      if (typeof localStorage !== 'undefined') localStorage.setItem('et_partner_promptpay', digits);
    } else {
      this.myPromptPayInput = digits;
      if (typeof localStorage !== 'undefined') localStorage.setItem('et_my_promptpay', digits);
      this.transactionService.updatePromptPayId(digits).subscribe({ error: () => {} });
    }
    await this.regenerateSettlementQr(digits, info.netAmount);
  }

  private async regenerateSettlementQr(promptPayId: string, amount: number) {
    try {
      this.settlementError.set(null);
      const url = await generatePromptPayQR(promptPayId, amount);
      this.settlementQrUrl.set(url);
    } catch (err: unknown) {
      this.settlementError.set(err instanceof Error ? err.message : 'ไม่สามารถสร้าง QR Code ได้');
    }
  }

  private async buildSettlementPngFile(): Promise<File> {
    const info = this.settlementInfo();
    const promptPayId = info.receiverPromptPay || normalizePromptPayId(this.inlineReceiverPromptPay);
    const qrUrl = this.settlementQrUrl();
    if (!qrUrl || !promptPayId) {
      throw new Error('กรุณาระบุเลขพร้อมเพย์เพื่อสร้าง QR Code ก่อน');
    }

    const blob = await renderSettlementCardPng({
      payerName: info.payerName,
      receiverName: info.receiverName,
      netAmount: info.netAmount,
      dateLabel: this.settlementDateLabel(),
      promptPayId,
      qrDataUrl: qrUrl,
      items: this.settlementRecentItems().map(i => ({
        title: i.description,
        amount: i.splitAmount,
        subtitle: i.iouDate
      }))
    });

    return new File([blob], `couple-settlement-${Date.now()}.png`, { type: 'image/png' });
  }

  async shareSettlementCard() {
    this.isExportingCard.set(true);
    this.settlementError.set(null);
    try {
      const file = await this.buildSettlementPngFile();
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: 'สรุปยอดเคลียร์บิลคู่รัก'
        });
        this.toastService.show('เปิดหน้าต่างแชร์รูปภาพแล้ว', 'couple');
      } else {
        this.triggerPngDownload(file);
        this.toastService.show('อุปกรณ์นี้ไม่รองรับแชร์ไฟล์โดยตรง — บันทึกรูปภาพแทนแล้ว', 'info');
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.settlementError.set(err instanceof Error ? err.message : 'ไม่สามารถแชร์รูปภาพได้');
      }
    } finally {
      this.isExportingCard.set(false);
    }
  }

  async downloadSettlementCard() {
    this.isExportingCard.set(true);
    this.settlementError.set(null);
    try {
      const file = await this.buildSettlementPngFile();
      this.triggerPngDownload(file);
      this.toastService.show('บันทึกรูปภาพการ์ดเคลียร์ยอดแล้ว', 'success');
    } catch (err: unknown) {
      this.settlementError.set(err instanceof Error ? err.message : 'ไม่สามารถบันทึกรูปภาพได้');
    } finally {
      this.isExportingCard.set(false);
    }
  }

  private triggerPngDownload(file: File) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  settleFromCard() {
    if (this.isSettling() || this.showPaidStamp()) return;
    this.isSettling.set(true);
    this.isCardFlipped.set(false);
    this.showPaidStamp.set(true);
    this.playStampSlamSound();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(40);
    }

    setTimeout(() => {
      this.transactionService.settleCoupleIous().subscribe({
        next: () => {
          this.isSettling.set(false);
          this.showPaidStamp.set(false);
          this.showSettlementModal.set(false);
          this.loadIous();
          launchConfetti();
          this.toastService.show('เคลียร์ยอดค้างเป็น 0.00 ฿ เรียบร้อย!', 'couple');
        },
        error: () => {
          this.isSettling.set(false);
          this.showPaidStamp.set(false);
        }
      });
    }, 650);
  }

  private playStampSlamSound() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      setTimeout(() => ctx.close().catch(() => {}), 300);
    } catch {
      // Ignore audio restriction
    }
  }

  openIouSheet() {
    this.iouPaidBy.set(this.status()?.currentUserId || 0);
    this.iouDesc = '';
    this.iouTotal = 0;
    this.iouSplit = 0;
    this.iouDate = new Date().toISOString().split('T')[0];
    this.sheetError.set(null);
    this.showIouSheet.set(true);
  }

  onIouTotalChange(val: number) {
    const num = Number(val);
    if (!isNaN(num) && num > 0) {
      this.iouSplit = Number((num / 2).toFixed(2));
    }
  }

  submitIou() {
    if (!this.iouDesc.trim() || this.iouSplit <= 0) {
      this.sheetError.set('กรุณากรอกรายละเอียดและยอดหารค้างจ่ายที่มากกว่า 0');
      return;
    }

    this.isSubmitting.set(true);
    this.sheetError.set(null);

    this.transactionService
      .createCoupleIou({
        paidByUserId: this.iouPaidBy(),
        description: this.iouDesc.trim(),
        totalAmount: this.iouTotal > 0 ? this.iouTotal : this.iouSplit * 2,
        splitAmount: this.iouSplit,
        iouDate: this.iouDate
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.showIouSheet.set(false);
          this.loadIous();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.sheetError.set(err.error?.message || 'ไม่สามารถบันทึกรายการได้');
        }
      });
  }

  openJarSheet() {
    this.jarTitle = '';
    this.jarTarget = 0;
    this.jarIcon = 'piggy-bank';
    this.sheetError.set(null);
    this.showJarSheet.set(true);
  }

  submitJar() {
    if (!this.jarTitle.trim() || this.jarTarget <= 0) {
      this.sheetError.set('กรุณากรอกชื่อเป้าหมายและยอดเป้าหมายที่มากกว่า 0');
      return;
    }
    this.isSubmitting.set(true);
    this.sheetError.set(null);
    this.transactionService.createSavingJar({
      title: this.jarTitle.trim(),
      targetAmount: this.jarTarget,
      icon: this.jarIcon,
      partnerUserID: this.status()?.partnerUserId ?? null
    }).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.showJarSheet.set(false);
        this.loadSavingJars();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.sheetError.set(err.error?.message || 'ไม่สามารถสร้างกระปุกได้');
      }
    });
  }

  quickDepositJar(jarId: number, amount: number) {
    this.jarBusyId.set(jarId);
    this.transactionService.depositSavingJar(jarId, amount, true).subscribe({
      next: (updated) => {
        this.jarBusyId.set(null);
        this.applyUpdatedJar(updated);
        this.balanceChanged.emit();
      },
      error: () => this.jarBusyId.set(null)
    });
  }

  openJarDepositSheet(jar: SavingJar) {
    this.jarCustomAmount = 0;
    this.jarDeductFromBalance.set(true);
    this.sheetError.set(null);
    this.depositingJar.set(jar);
  }

  submitCustomJarDeposit() {
    const jar = this.depositingJar();
    if (!jar || !this.jarCustomAmount) {
      this.sheetError.set('กรุณาระบุจำนวนเงิน');
      return;
    }
    const deduct = this.jarDeductFromBalance();
    this.isSubmitting.set(true);
    this.transactionService.depositSavingJar(jar.jarId, this.jarCustomAmount, deduct).subscribe({
      next: (updated) => {
        this.isSubmitting.set(false);
        this.depositingJar.set(null);
        this.applyUpdatedJar(updated);
        if (deduct) {
          this.balanceChanged.emit();
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.sheetError.set(err.error?.message || 'ไม่สามารถอัปเดตยอดกระปุกได้');
      }
    });
  }

  openEditJarSheet(jar: SavingJar) {
    this.editJarTitle = jar.title;
    this.editJarTarget = jar.targetAmount;
    this.editJarCurrent = jar.currentAmount;
    this.editJarIcon = jar.icon || 'piggy-bank';
    this.sheetError.set(null);
    this.editingJar.set(jar);
  }

  submitEditJar() {
    const jar = this.editingJar();
    if (!jar || !this.editJarTitle.trim() || this.editJarTarget <= 0) {
      this.sheetError.set('กรุณากรอกชื่อเป้าหมายและยอดเป้าหมายที่มากกว่า 0');
      return;
    }
    this.isSubmitting.set(true);
    this.sheetError.set(null);
    this.transactionService.updateSavingJar(jar.jarId, {
      title: this.editJarTitle.trim(),
      targetAmount: this.editJarTarget,
      currentAmount: Math.max(0, this.editJarCurrent),
      icon: this.editJarIcon
    }).subscribe({
      next: (updated) => {
        this.isSubmitting.set(false);
        this.editingJar.set(null);
        this.applyUpdatedJar(updated);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.sheetError.set(err.error?.message || 'ไม่สามารถแก้ไขกระปุกได้');
      }
    });
  }

  openEditLogSheet(log: SavingJarLog) {
    this.editLogAmount = log.amount;
    this.sheetError.set(null);
    this.editingLog.set(log);
  }

  submitEditLog() {
    const log = this.editingLog();
    if (!log || !this.editLogAmount) {
      this.sheetError.set('กรุณาระบุจำนวนเงิน');
      return;
    }
    this.isSubmitting.set(true);
    this.sheetError.set(null);
    this.transactionService.updateSavingJarLog(log.logId, this.editLogAmount).subscribe({
      next: (updated) => {
        this.isSubmitting.set(false);
        this.editingLog.set(null);
        this.applyUpdatedJar(updated);
        this.balanceChanged.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.sheetError.set(err.error?.message || 'ไม่สามารถแก้ไขรายการหยอดได้');
      }
    });
  }

  deleteJarLog(logId: number) {
    this.transactionService.deleteSavingJarLog(logId).subscribe({
      next: (updated) => {
        this.applyUpdatedJar(updated);
        this.balanceChanged.emit();
      }
    });
  }

  deleteJar(jarId: number) {
    this.transactionService.deleteSavingJar(jarId).subscribe({
      next: () => {
        this.savingJars.update(list => list.filter(j => j.jarId !== jarId));
        this.balanceChanged.emit();
      }
    });
  }

  getDisplayedJarAmount(jar: SavingJar): number {
    return this.displayedJarAmounts()[jar.jarId] ?? jar.currentAmount;
  }

  getJarPct(jar: SavingJar): number {
    if (jar.targetAmount <= 0) return 0;
    return (this.getDisplayedJarAmount(jar) / jar.targetAmount) * 100;
  }

  getJarBarWidth(jar: SavingJar): number {
    return Math.min(100, Math.max(0, this.getJarPct(jar)));
  }

  formatLogTime(iso: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
}
