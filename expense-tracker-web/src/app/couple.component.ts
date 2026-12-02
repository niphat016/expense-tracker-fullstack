import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { TransactionService } from './transaction.service';
import { CoupleIouSummary, CoupleStatus, SavingsGoal } from './transaction.model';

@Component({
  selector: 'app-couple',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="couple-stack">
      <!-- พิมพ์จดด่วนด้วย AI (คู่รัก & กระปุกออมเงิน) -->
      <section class="ai-quick-card" style="margin-bottom: 0;">
        <div class="ai-quick-label inline-icon-row">
          <lucide-icon name="sparkles" [size]="14" [strokeWidth]="2" />
          <span>พิมพ์จดด่วนด้วย AI</span>
        </div>
        <div class="ai-quick-row">
          <input
            type="text"
            [ngModel]="quickCoupleText()"
            (ngModelChange)="quickCoupleText.set($event)"
            (keydown.enter)="submitQuickCoupleAi()"
            [disabled]="isParsingCoupleText()"
            placeholder="เช่น กินชาบู 480 หารกัน หรือ หยอดกระปุกเที่ยว 500..."
            class="ai-quick-input"
          />
          <button
            type="button"
            (click)="submitQuickCoupleAi()"
            [disabled]="isParsingCoupleText() || !quickCoupleText().trim()"
            class="ai-quick-btn inline-icon-row">
            <lucide-icon [name]="isParsingCoupleText() ? 'refresh-cw' : 'sparkles'" [size]="15" [strokeWidth]="2" [class.spinning]="isParsingCoupleText()" />
            <span>{{ isParsingCoupleText() ? 'กำลังวิเคราะห์...' : 'วิเคราะห์' }}</span>
          </button>
        </div>

        @if (coupleAiStatus()) {
          <div class="slip-status inline-icon-row" style="margin-top: 10px; margin-bottom: 0;" [class.success]="!coupleAiStatus()!.isError" [class.error]="coupleAiStatus()!.isError">
            <lucide-icon [name]="coupleAiStatus()!.isError ? 'alert-triangle' : 'circle-check'" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>{{ coupleAiStatus()!.message }}</span>
          </div>
        }
      </section>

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
  `
})
export class CoupleComponent implements OnInit {
  private transactionService = inject(TransactionService);

  statusChanged = output<CoupleStatus>();

  status = signal<CoupleStatus | null>(null);
  iouSummary = signal<CoupleIouSummary>({ netBalance: 0, partnerUsername: null, items: [] });
  goals = signal<SavingsGoal[]>([]);

  joinCodeInput = signal<string>('');
  copiedCode = signal<boolean>(false);
  isJoining = signal<boolean>(false);
  isSettling = signal<boolean>(false);
  coupleError = signal<string | null>(null);

  // AI Quick Input state
  quickCoupleText = signal<string>('');
  isParsingCoupleText = signal<boolean>(false);
  coupleAiStatus = signal<{ message: string; isError: boolean } | null>(null);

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
  pendingAiDepositAmount = 0;

  ngOnInit() {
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
      }
    });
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

  openGoalSheet(prefillName = '', pendingDeposit = 0) {
    this.goalName = prefillName;
    this.goalTarget = 0;
    this.goalIcon = 'piggy-bank';
    this.pendingAiDepositAmount = pendingDeposit;
    this.sheetError.set(null);
    this.showGoalSheet.set(true);
  }

  submitQuickCoupleAi() {
    const text = this.quickCoupleText().trim();
    if (!text || this.isParsingCoupleText()) return;

    this.isParsingCoupleText.set(true);
    this.coupleAiStatus.set(null);

    this.transactionService.parseCoupleText(text).subscribe({
      next: (res) => {
        if (res.actionType === 'GOAL_DEPOSIT') {
          const amount = Number(res.amount || 0);
          if (res.goalId && amount > 0) {
            this.transactionService.depositSavingsGoal(res.goalId, amount).subscribe({
              next: (updated) => {
                this.isParsingCoupleText.set(false);
                this.quickCoupleText.set('');
                this.goals.update(list => list.map(g => (g.goalId === updated.goalId ? updated : g)));
                this.coupleAiStatus.set({
                  message: `หยอดกระปุก "${updated.goalName}" +${amount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿ เรียบร้อยแล้ว`,
                  isError: false
                });
              },
              error: (err) => {
                this.isParsingCoupleText.set(false);
                this.coupleAiStatus.set({
                  message: err.error?.message || 'ไม่สามารถหยอดกระปุกได้',
                  isError: true
                });
              }
            });
            return;
          }

          this.isParsingCoupleText.set(false);
          if (!res.goalId) {
            this.quickCoupleText.set('');
            this.openGoalSheet(res.goalName || '', amount > 0 ? amount : 0);
            this.coupleAiStatus.set({
              message:
                amount > 0
                  ? `ยังไม่มีกระปุก "${res.goalName || 'เป้าหมายใหม่'}" — ตั้งเป้าหมายเพื่อสร้างและหยอด ${amount.toLocaleString('th-TH')} ฿ ได้ทันที`
                  : `ยังไม่มีกระปุก "${res.goalName || 'เป้าหมายใหม่'}" — กรอกเป้าหมายเพื่อสร้างกระปุกใหม่ได้เลย`,
              isError: false
            });
          } else {
            this.coupleAiStatus.set({
              message: 'กรุณาระบุจำนวนเงินที่ต้องการหยอดกระปุกให้ชัดเจน',
              isError: true
            });
          }
          return;
        }

        // ActionType === 'IOU'
        if (!this.status()?.isLinked) {
          this.isParsingCoupleText.set(false);
          this.coupleAiStatus.set({
            message: 'กรุณาเชื่อมต่อบัญชีคู่รักก่อนบันทึกรายการหาร',
            isError: true
          });
          return;
        }

        const totalAmount = Number(res.totalAmount || 0);
        const splitAmount = Number(res.splitAmount || (totalAmount > 0 ? Number((totalAmount / 2).toFixed(2)) : 0));
        const desc = (res.description || text).trim();

        if (splitAmount <= 0) {
          this.isParsingCoupleText.set(false);
          this.coupleAiStatus.set({
            message: 'ไม่พบยอดเงินในข้อความ กรุณาระบุจำนวนเงินด้วยนะครับ',
            isError: true
          });
          return;
        }

        const isPartnerPayer = res.paidBy === 'PARTNER' && !!this.status()!.partnerUserId;
        const paidByUserId = isPartnerPayer ? this.status()!.partnerUserId! : this.status()!.currentUserId;
        const payerLabel = isPartnerPayer ? `${this.status()!.partnerUsername || 'แฟน'}จ่าย` : 'คุณจ่าย';
        const effectiveTotal = totalAmount > 0 ? totalAmount : splitAmount;

        this.transactionService
          .createCoupleIou({
            paidByUserId,
            description: desc,
            totalAmount: effectiveTotal,
            splitAmount,
            iouDate: new Date().toISOString().split('T')[0]
          })
          .subscribe({
            next: () => {
              this.isParsingCoupleText.set(false);
              this.quickCoupleText.set('');
              this.loadIous();
              const fmt = (n: number) =>
                n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
              this.coupleAiStatus.set({
                message: `บันทึก: ${desc} ${fmt(effectiveTotal)} ฿ (${payerLabel} / ยอดหาร ${fmt(splitAmount)} ฿)`,
                isError: false
              });
            },
            error: (err) => {
              this.isParsingCoupleText.set(false);
              this.coupleAiStatus.set({
                message: err.error?.message || 'ไม่สามารถบันทึกรายการหารได้',
                isError: true
              });
            }
          });
      },
      error: (err) => {
        this.isParsingCoupleText.set(false);
        const backendMsg =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || err?.error?.title || err?.message;
        this.coupleAiStatus.set({
          message: backendMsg || `ไม่สามารถวิเคราะห์ข้อความได้ (HTTP ${err?.status || 'Error'})`,
          isError: true
        });
      }
    });
  }

  submitGoal() {
    if (!this.goalName.trim() || this.goalTarget <= 0) {
      this.sheetError.set('กรุณากรอกชื่อเป้าหมายและจำนวนเงินที่มากกว่า 0');
      return;
    }

    this.isSubmitting.set(true);
    this.sheetError.set(null);

    const pendingDeposit = this.pendingAiDepositAmount;
    const trimmedName = this.goalName.trim();

    this.transactionService
      .createSavingsGoal({
        goalName: trimmedName,
        targetAmount: this.goalTarget,
        iconName: this.goalIcon
      })
      .subscribe({
        next: () => {
          this.pendingAiDepositAmount = 0;
          if (pendingDeposit > 0) {
            this.transactionService.getSavingsGoals().subscribe({
              next: (list) => {
                this.goals.set(list);
                const created = list.find(g => g.goalName === trimmedName) ?? list[list.length - 1];
                if (created) {
                  this.transactionService.depositSavingsGoal(created.goalId, pendingDeposit).subscribe({
                    next: (updated) => {
                      this.isSubmitting.set(false);
                      this.showGoalSheet.set(false);
                      this.goals.update(curr => curr.map(g => (g.goalId === updated.goalId ? updated : g)));
                      this.coupleAiStatus.set({
                        message: `สร้างกระปุก "${updated.goalName}" และหยอด +${pendingDeposit.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ฿ เรียบร้อยแล้ว`,
                        isError: false
                      });
                    },
                    error: () => {
                      this.isSubmitting.set(false);
                      this.showGoalSheet.set(false);
                    }
                  });
                } else {
                  this.isSubmitting.set(false);
                  this.showGoalSheet.set(false);
                }
              },
              error: () => {
                this.isSubmitting.set(false);
                this.showGoalSheet.set(false);
                this.loadGoals();
              }
            });
          } else {
            this.isSubmitting.set(false);
            this.showGoalSheet.set(false);
            this.loadGoals();
          }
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
}
