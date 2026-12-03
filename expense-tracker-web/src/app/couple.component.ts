import { Component, DestroyRef, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideAngularModule } from 'lucide-angular';
import { TransactionService } from './transaction.service';
import { SignalrService } from './signalr.service';
import { CoupleIouSummary, CoupleStatus, SavingJar, SavingJarLog, SavingsGoal } from './transaction.model';

@Component({
  selector: 'app-couple',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="couple-stack">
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
                <span>คุณสำรองจ่ายให้ {{ status()!.partnerUsername }} อยู่</span>
                <strong class="iou-amount">+{{ iouSummary().netBalance | number:'1.2-2' }} ฿</strong>
              } @else if (iouSummary().netBalance < 0) {
                <span>คุณค้างจ่าย {{ status()!.partnerUsername }} อยู่</span>
                <strong class="iou-amount">{{ (iouSummary().netBalance * -1) | number:'1.2-2' }} ฿</strong>
              } @else {
                <span>ยอดค้างเป็น 0.00 ฿ — เคลียร์กันครบแล้ว</span>
              }
            </div>

            @if (iouSummary().items.length > 0) {
              <button
                type="button"
                (click)="settleAll()"
                [disabled]="isSettling()"
                class="btn-settle-all inline-icon-row">
                <lucide-icon name="circle-check" [size]="15" [strokeWidth]="2" />
                <span>{{ isSettling() ? 'กำลังเคลียร์...' : 'เคลียร์ยอดทั้งหมด' }}</span>
              </button>
            }
          </div>

          @if (iouSummary().items.length > 0) {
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
      }

      <!-- ส่วนที่ 1.5: กระปุกเป้าหมายคู่รัก Live Sync (Shared Saving Jars) -->
      <section class="couple-card">
        <div class="couple-section-header">
          <div>
            <h3 class="budget-title inline-icon-row">
              <lucide-icon name="sparkles" [size]="17" [strokeWidth]="2" />
              <span>กระปุกเป้าหมายคู่รัก (Live Sync)</span>
            </h3>
            <div class="budget-subtitle">
              อัปเดตยอดออมแบบเรียลไทม์ทั้ง 2 ฝั่ง
              @if (signalrService.connected()) {
                <span class="live-dot-badge">Live</span>
              }
            </div>
          </div>

          <button type="button" (click)="openJarSheet()" class="btn-budget-config inline-icon-row">
            <lucide-icon name="plus" [size]="15" [strokeWidth]="2" />
            <span>สร้างกระปุก Live</span>
          </button>
        </div>

        @if (savingJars().length > 0) {
          <div class="goals-list">
            @for (jar of savingJars(); track jar.jarId) {
              <div class="goal-item-card jar-anim-card">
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
            ยังไม่มีกระปุก Live Sync — กด <strong>"สร้างกระปุก Live"</strong> เพื่อออมเงินและซิงก์ยอดกับแฟนแบบเรียลไทม์
          </div>
        }
      </section>

      <!-- ส่วนที่ 2: กระปุกออมเงินเป้าหมายร่วมกัน (Shared Savings Goals) -->
      <section class="couple-card">
        <div class="couple-section-header">
          <div>
            <h3 class="budget-title inline-icon-row">
              <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
              <span>กระปุกออมเงินเป้าหมาย</span>
            </h3>
            <div class="budget-subtitle">
              {{ status()?.isLinked ? 'เป้าหมายร่วมกับ ' + status()!.partnerUsername : 'เป้าหมายการออมส่วนตัวของคุณ' }}
            </div>
          </div>

          <button type="button" (click)="openGoalSheet()" class="btn-budget-config inline-icon-row">
            <lucide-icon name="plus" [size]="15" [strokeWidth]="2" />
            <span>สร้างกระปุกใหม่</span>
          </button>
        </div>

        @if (goals().length > 0) {
          <div class="goals-list">
            @for (goal of goals(); track goal.goalId) {
              <div class="goal-item-card">
                <div class="goal-item-top">
                  <div class="goal-title-group">
                    <div class="goal-icon-circle">
                      <lucide-icon [name]="goal.iconName || 'piggy-bank'" [size]="19" [strokeWidth]="2" />
                    </div>
                    <div>
                      <div class="goal-name">{{ goal.goalName }}</div>
                      <div class="goal-amounts">
                        <strong>{{ goal.currentAmount | number:'1.2-2' }}</strong> / {{ goal.targetAmount | number:'1.2-2' }} ฿
                        ({{ getGoalPct(goal) | number:'1.0-0' }}%)
                      </div>
                    </div>
                  </div>

                  <div class="goal-card-btns">
                    <button type="button" (click)="openDepositSheet(goal)" class="btn-goal-deposit inline-icon-row">
                      <lucide-icon name="plus" [size]="14" [strokeWidth]="2" />
                      <span>หยอดกระปุก</span>
                    </button>
                    <button type="button" (click)="deleteGoal(goal.goalId)" class="btn-goal-del" aria-label="ลบกระปุก">
                      <lucide-icon name="trash-2" [size]="15" [strokeWidth]="2" />
                    </button>
                  </div>
                </div>

                <div class="budget-bar-track" style="margin-top: 10px;">
                  <div
                    class="budget-bar-fill safe"
                    [style.width.%]="getGoalBarWidth(goal)">
                    <span class="budget-bar-shimmer"></span>
                  </div>
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="budget-empty">
            ยังไม่มีกระปุกเป้าหมาย — กด <strong>"สร้างกระปุกใหม่"</strong> เพื่อเริ่มเก็บเงินด้วยกัน
          </div>
        }
      </section>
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

    <!-- Bottom Sheet: สร้างกระปุกเป้าหมายใหม่ -->
    @if (showGoalSheet()) {
      <div class="sheet-backdrop" (click)="showGoalSheet.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="piggy-bank" [size]="18" [strokeWidth]="2" />
              <span>สร้างกระปุกเป้าหมายใหม่</span>
            </h3>
            <button type="button" (click)="showGoalSheet.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>ชื่อเป้าหมาย</label>
              <input type="text" [(ngModel)]="goalName" placeholder="เช่น ทริปญี่ปุ่น, กองทุนฉุกเฉิน" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>จำนวนเงินเป้าหมาย (บาท)</label>
              <input type="number" [(ngModel)]="goalTarget" placeholder="10000" class="form-control" />
            </div>

            <div class="sheet-field">
              <label>เลือกไอคอน</label>
              <div class="goal-icon-picker">
                @for (ic of ['piggy-bank', 'plane', 'utensils', 'gift']; track ic) {
                  <button
                    type="button"
                    (click)="goalIcon = ic"
                    class="goal-pick-btn"
                    [class.selected]="goalIcon === ic">
                    <lucide-icon [name]="ic" [size]="20" [strokeWidth]="2" />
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
              <button type="button" (click)="showGoalSheet.set(false)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitGoal()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังสร้าง...' : 'สร้างกระปุก' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: หยอดกระปุก -->
    @if (depositingGoal()) {
      <div class="sheet-backdrop" (click)="depositingGoal.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon [name]="depositingGoal()!.iconName || 'piggy-bank'" [size]="18" [strokeWidth]="2" />
              <span>หยอดกระปุก: {{ depositingGoal()!.goalName }}</span>
            </h3>
            <button type="button" (click)="depositingGoal.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="sheet-form">
            <div class="sheet-field">
              <label>จำนวนเงิน (ใส่ค่าติดลบหากต้องการถอนออก)</label>
              <input type="number" [(ngModel)]="depositAmount" placeholder="500" class="form-control" />
            </div>

            @if (sheetError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" />
                <span>{{ sheetError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button type="button" (click)="depositingGoal.set(null)" class="btn btn-secondary">ยกเลิก</button>
              <button type="button" (click)="submitDeposit()" [disabled]="isSubmitting()" class="btn btn-primary inline-icon-row justify-center">
                <lucide-icon name="coins" [size]="16" [strokeWidth]="2" />
                <span>{{ isSubmitting() ? 'กำลังบันทึก...' : 'ยืนยัน' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet: สร้างกระปุก Live Sync -->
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
  `
})
export class CoupleComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private destroyRef = inject(DestroyRef);
  signalrService = inject(SignalrService);

  statusChanged = output<CoupleStatus>();
  balanceChanged = output<void>();

  status = signal<CoupleStatus | null>(null);
  iouSummary = signal<CoupleIouSummary>({ netBalance: 0, partnerUsername: null, items: [] });
  goals = signal<SavingsGoal[]>([]);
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

  // Sheet state
  showIouSheet = signal<boolean>(false);
  showGoalSheet = signal<boolean>(false);
  depositingGoal = signal<SavingsGoal | null>(null);
  isSubmitting = signal<boolean>(false);
  sheetError = signal<string | null>(null);

  // IOU form
  iouPaidBy = signal<number>(0);
  iouDesc = '';
  iouTotal = 0;
  iouSplit = 0;
  iouDate = new Date().toISOString().split('T')[0];

  // Goal form
  goalName = '';
  goalTarget = 0;
  goalIcon = 'piggy-bank';
  depositAmount = 0;

  ngOnInit() {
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
        this.statusChanged.emit(st);
        if (st.isLinked) {
          this.loadIous();
        }
        this.loadGoals();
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

  loadGoals() {
    this.transactionService.getSavingsGoals().subscribe({
      next: (res) => this.goals.set(res)
    });
  }

  async copyInviteCode() {
    const code = this.status()?.inviteCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      this.copiedCode.set(true);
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
        this.loadGoals();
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
      },
      error: () => this.isSettling.set(false)
    });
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

  openGoalSheet() {
    this.goalName = '';
    this.goalTarget = 0;
    this.goalIcon = 'piggy-bank';
    this.sheetError.set(null);
    this.showGoalSheet.set(true);
  }

  submitGoal() {
    if (!this.goalName.trim() || this.goalTarget <= 0) {
      this.sheetError.set('กรุณากรอกชื่อเป้าหมายและจำนวนเงินที่มากกว่า 0');
      return;
    }

    this.isSubmitting.set(true);
    this.sheetError.set(null);

    this.transactionService
      .createSavingsGoal({
        goalName: this.goalName.trim(),
        targetAmount: this.goalTarget,
        iconName: this.goalIcon
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.showGoalSheet.set(false);
          this.loadGoals();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.sheetError.set(err.error?.message || 'ไม่สามารถสร้างกระปุกได้');
        }
      });
  }

  openDepositSheet(goal: SavingsGoal) {
    this.depositAmount = 0;
    this.sheetError.set(null);
    this.depositingGoal.set(goal);
  }

  submitDeposit() {
    const goal = this.depositingGoal();
    if (!goal || !this.depositAmount) {
      this.sheetError.set('กรุณาระบุจำนวนเงิน');
      return;
    }

    this.isSubmitting.set(true);
    this.sheetError.set(null);

    this.transactionService.depositSavingsGoal(goal.goalId, this.depositAmount).subscribe({
      next: (updated) => {
        this.isSubmitting.set(false);
        this.depositingGoal.set(null);
        this.goals.update(list => list.map(g => (g.goalId === updated.goalId ? updated : g)));
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.sheetError.set(err.error?.message || 'ไม่สามารถอัปเดตยอดกระปุกได้');
      }
    });
  }

  deleteGoal(goalId: number) {
    this.transactionService.deleteSavingsGoal(goalId).subscribe({
      next: () => this.goals.update(list => list.filter(g => g.goalId !== goalId))
    });
  }

  getGoalPct(goal: SavingsGoal): number {
    if (goal.targetAmount <= 0) return 0;
    return (goal.currentAmount / goal.targetAmount) * 100;
  }

  getGoalBarWidth(goal: SavingsGoal): number {
    return Math.min(100, Math.max(0, this.getGoalPct(goal)));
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
      next: () => this.savingJars.update(list => list.filter(j => j.jarId !== jarId))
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
