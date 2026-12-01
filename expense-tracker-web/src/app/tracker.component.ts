import { Component, DestroyRef, OnInit, inject, signal, computed, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, filter, map, switchMap, tap } from 'rxjs';
import { TransactionService } from './transaction.service';
import { AuthService } from './auth.service';
import { Category, Transaction, TransactionRequest, TransactionSummary } from './transaction.model';
import { StatsChartsComponent } from './stats-charts.component';
import { BudgetTrackerComponent } from './budget-tracker.component';
import { WalletAnimationComponent, WalletFlowType } from './wallet-animation.component';

@Component({
  selector: 'app-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule, StatsChartsComponent, BudgetTrackerComponent, WalletAnimationComponent],
  template: `
    <app-wallet-animation #walletAnim />

    <div class="bank-shell">
      <!-- 1. Top Bar กะทัดรัด -->
      <header class="bank-topbar">
        <div class="bank-brand">
          <span>💳</span>
          <span>Expense Tracker</span>
        </div>
        <div class="bank-user-group">
          <span class="user-chip">👤 {{ authService.currentUsername() }}</span>
          <button (click)="logout()" class="btn-logout-compact">ออกจากระบบ</button>
        </div>
      </header>

      <!-- 2. Unified Balance Card (การ์ดยอดเงินใบเดียวสไตล์แอปธนาคาร) -->
      <section class="balance-card">
        <div class="balance-header-row">
          <div class="balance-caption">ยอดเงินคงเหลือสุทธิ (Net Balance)</div>
          <button
            type="button"
            (click)="replayLastWalletAnimation()"
            class="balance-wallet-btn"
            title="แตะเพื่อดูอนิเมชั่นกระเป๋าตังค์">
            👛
          </button>
        </div>
        <div class="balance-main">{{ summary().netBalance | number:'1.2-2' }} ฿</div>

        <div class="balance-split">
          <div>
            <div class="balance-sub-label">รายรับรวม</div>
            <div class="balance-sub-val income">+{{ summary().totalIncome | number:'1.2-2' }} ฿</div>
          </div>
          <div>
            <div class="balance-sub-label">รายจ่ายรวม</div>
            <div class="balance-sub-val expense">-{{ summary().totalExpense | number:'1.2-2' }} ฿</div>
          </div>
        </div>
      </section>

      <!-- 3. Quick Actions (ปุ่มลัด 2 ปุ่มใหญ่ กดง่ายด้วยนิ้วโป้ง) -->
      <section class="quick-actions">
        <label class="action-btn primary" [class.disabled]="isParsingSlip()">
          <span>{{ isParsingSlip() ? '⏳ กำลังอ่านสลิป...' : '📷 สแกน/อัปโหลดสลิป' }}</span>
          <input
            type="file"
            accept="image/*"
            (change)="onSlipSelected($event)"
            [disabled]="isParsingSlip()"
            style="display: none;"
          />
        </label>

        <button (click)="openAddSheet()" class="action-btn secondary">
          <span>➕ จดรายการเอง</span>
        </button>
      </section>

      <!-- 3.2 พิมพ์จดด่วนด้วย AI -->
      <section class="ai-quick-card">
        <div class="ai-quick-label">✨ พิมพ์จดด่วนด้วย AI</div>
        <div class="ai-quick-row">
          <input
            type="text"
            [ngModel]="quickAiText()"
            (ngModelChange)="quickAiText.set($event)"
            (keydown.enter)="submitQuickAiText()"
            [disabled]="isParsingText()"
            placeholder="เช่น ข้าวมันไก่ 50 เงินสด..."
            class="ai-quick-input"
          />
          <button
            type="button"
            (click)="submitQuickAiText()"
            [disabled]="isParsingText() || !quickAiText().trim()"
            class="ai-quick-btn">
            {{ isParsingText() ? '⏳ กำลังวิเคราะห์...' : '✨ วิเคราะห์' }}
          </button>
        </div>
      </section>

      @if (slipStatus() && !showFormSheet()) {
        <div class="slip-status" [class.success]="!slipStatus()!.isError" [class.error]="slipStatus()!.isError">
          {{ slipStatus()!.message }}
        </div>
      }

      <!-- 3.5 การ์ดงบประมาณรายเดือน -->
      <app-budget-tracker [transactions]="transactions()" [categories]="categories()" />

      <!-- 4. Segmented Control สลับมุมมอง -->
      <div class="segmented-tabs">
        <button
          (click)="activeTab.set('feed')"
          class="seg-btn"
          [class.active]="activeTab() === 'feed'">
          รายการล่าสุด
        </button>
        <button
          (click)="activeTab.set('breakdown')"
          class="seg-btn"
          [class.active]="activeTab() === 'breakdown'">
          📊 สถิติ & กราฟ
        </button>
      </div>

      <!-- Tab 1: รายการเดินบัญชีสไตล์ Statement -->
      @if (activeTab() === 'feed') {
        <!-- ช่องค้นหา + ปุ่มตัวกรองแบบพับได้ -->
        <div class="search-bar-row">
          <input
            type="text"
            [ngModel]="searchKeyword()"
            (ngModelChange)="searchKeyword.set($event); bumpListAnim()"
            placeholder="ค้นหารายละเอียดรายการ..."
            class="search-input"
          />
          <button
            (click)="showFilters.set(!showFilters())"
            class="filter-toggle-btn"
            [class.active]="showFilters() || hasActiveFilters()">
            <span>🔍 ตัวกรอง</span>
            @if (hasActiveFilters()) {
              <span class="filter-dot" title="กำลังใช้ตัวกรอง"></span>
            }
          </button>
        </div>

        <!-- แถบเลือกประเภท (ทั้งหมด / รายรับ / รายจ่าย) + ปุ่มส่งออก CSV -->
        <div class="feed-toolbar-row">
          <div class="type-pill-group">
            <span class="type-pill-slider" [style.transform]="typeSliderTransform()"></span>
            <button
              type="button"
              (click)="setFilterTransType('ALL')"
              class="type-pill"
              [class.active]="filterTransType() === 'ALL'">
              ทั้งหมด
            </button>
            <button
              type="button"
              (click)="setFilterTransType('INCOME')"
              class="type-pill income"
              [class.active]="filterTransType() === 'INCOME'">
              รายรับ
            </button>
            <button
              type="button"
              (click)="setFilterTransType('EXPENSE')"
              class="type-pill expense"
              [class.active]="filterTransType() === 'EXPENSE'">
              รายจ่าย
            </button>
          </div>

          <button
            type="button"
            (click)="exportToCsv()"
            [disabled]="filteredTransactions().length === 0"
            class="btn-export-csv"
            title="ส่งออกรายการที่แสดงอยู่เป็นไฟล์ CSV">
            📥 ส่งออก CSV
          </button>
        </div>

        @if (showFilters()) {
          <div class="filter-drawer">
            <select [ngModel]="filterCategoryId()" (ngModelChange)="filterCategoryId.set($event); bumpListAnim()" class="form-control">
              <option [ngValue]="null">-- ทุกหมวดหมู่ --</option>
              @for (cat of categories(); track cat.categoryID) {
                <option [ngValue]="cat.categoryID">
                  {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
                </option>
              }
            </select>

            <select [ngModel]="filterPaymentMethod()" (ngModelChange)="filterPaymentMethod.set($event); bumpListAnim()" class="form-control">
              <option value="">-- ทุกช่องทางจ่าย --</option>
              <option value="เงินสด">เงินสด</option>
              <option value="โอนจ่าย">โอนจ่าย</option>
              <option value="บัตรเครดิต">บัตรเครดิต</option>
            </select>

            <div class="date-pair">
              <input type="date" [ngModel]="filterStartDate()" (ngModelChange)="filterStartDate.set($event); bumpListAnim()" title="วันที่เริ่มต้น" class="form-control">
              <input type="date" [ngModel]="filterEndDate()" (ngModelChange)="filterEndDate.set($event); bumpListAnim()" title="วันที่สิ้นสุด" class="form-control">
            </div>

            @if (hasActiveFilters()) {
              <button (click)="clearFilter()" class="btn btn-secondary">
                ล้างตัวกรองทั้งหมด
              </button>
            }
          </div>
        }

        <!-- การ์ดสรุปยอดเฉพาะรายการที่กำลังกรองอยู่ -->
        <div class="filtered-summary-card">
          <div class="filtered-summary-count">
            พบ <strong>{{ filteredSummary().count }}</strong> รายการ
            @if (hasActiveFilters()) {
              <span class="filtered-badge">กำลังกรอง</span>
            }
          </div>
          <div class="filtered-summary-amounts">
            <span class="fs-income">รับ +{{ filteredSummary().totalIncome | number:'1.2-2' }} ฿</span>
            <span class="fs-sep">|</span>
            <span class="fs-expense">จ่าย -{{ filteredSummary().totalExpense | number:'1.2-2' }} ฿</span>
          </div>
        </div>

        <!-- Clean Transaction Feed (คลิกเพื่อแก้ไขหรือลบ) -->
        <div class="statement-card">
          @for (item of filteredTransactions(); track item.transID + '-' + listAnimGen()) {
            <div
              class="statement-item"
              [style.--index]="$index"
              [class.income]="item.transType === 'INCOME'"
              [class.expense]="item.transType !== 'INCOME'"
              [class.new-highlight]="$first && newestHighlightType() !== null"
              [class.exiting]="exitingItemId() === item.transID"
              (click)="openEditSheet(item)">
              <div class="cat-avatar" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                {{ getCategoryIcon(item.categoryName, item.transType) }}
              </div>

              <div class="statement-body">
                <div class="statement-title">
                  {{ item.description || item.categoryName }}
                  @if (item.imageUrl) {
                    <span title="มีรูปแนบ" style="margin-left: 4px;">🖼️</span>
                  }
                </div>
                <div class="statement-meta">
                  {{ item.categoryName }} • {{ item.paymentMethod || 'เงินสด' }} • {{ item.transDate }}
                </div>
              </div>

              <div class="statement-amount" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                {{ item.transType === 'INCOME' ? '+' : '-' }}{{ item.amount | number:'1.2-2' }} ฿
              </div>
            </div>
          } @empty {
            <div class="statement-empty">
              ไม่พบรายการที่ตรงกับเงื่อนไข — กด "➕ จดรายการเอง" หรือ "📷 สแกนสลิป" เพื่อเริ่มต้น
            </div>
          }
        </div>
      }

      <!-- Tab 2: สถิติ & กราฟ -->
      @if (activeTab() === 'breakdown') {
        <app-stats-charts [transactions]="transactions()" />
      }
    </div>

    <!-- Bottom Sheet / Modal สำหรับเพิ่มรายการ ตรวจสลิป หรือแก้ไข/ลบรายการ -->
    @if (showFormSheet()) {
      <div class="sheet-backdrop" (click)="closeFormSheet()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>

          <div class="sheet-header">
            <h3>{{ editingId() ? '✏️ จัดการรายการ (#' + editingId() + ')' : '➕ บันทึกรายการใหม่' }}</h3>
            <button (click)="closeFormSheet()" class="sheet-close" aria-label="ปิด">✕</button>
          </div>

          @if (slipStatus()) {
            <div class="slip-status" [class.success]="!slipStatus()!.isError" [class.error]="slipStatus()!.isError">
              {{ slipStatus()!.message }}
            </div>
          }

          <div class="sheet-form">
            <div class="sheet-field">
              <label>📅 วันที่</label>
              <input type="date" [(ngModel)]="sheetItem.transDate" class="form-control">
            </div>

            <div class="sheet-field">
              <label class="label-with-badge">
                <span>🏷️ หมวดหมู่</span>
                @if (aiCategoryStatus() === 'analyzing') {
                  <span class="ai-cat-badge analyzing">✨ AI กำลังวิเคราะห์...</span>
                } @else if (aiCategoryStatus() === 'done') {
                  <span class="ai-cat-badge done">✨ AI เลือกให้</span>
                }
              </label>
              <select [(ngModel)]="sheetItem.categoryID" (ngModelChange)="onCategoryManualChange()" class="form-control">
                @for (cat of categories(); track cat.categoryID) {
                  <option [ngValue]="cat.categoryID">
                    {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
                  </option>
                }
              </select>
            </div>

            <div class="sheet-field">
              <label>📝 รายละเอียด <span style="color: #DC2626;">*</span></label>
              <input
                type="text"
                [(ngModel)]="sheetItem.description"
                (ngModelChange)="onDescriptionInput($event)"
                placeholder="เช่น กาแฟเย็น, ค่ารถไฟฟ้า, ซื้อเมาส์"
                class="form-control"
                [class.input-error]="descError()"
              />
            </div>

            <div class="date-pair">
              <div class="sheet-field">
                <label>💳 ช่องทางจ่าย</label>
                <select [(ngModel)]="sheetItem.paymentMethod" class="form-control">
                  <option value="เงินสด">เงินสด</option>
                  <option value="โอนจ่าย">โอนจ่าย</option>
                  <option value="บัตรเครดิต">บัตรเครดิต</option>
                </select>
              </div>

              <div class="sheet-field">
                <label>💰 จำนวนเงิน (บาท) <span style="color: #DC2626;">*</span></label>
                <input
                  type="number"
                  [(ngModel)]="sheetItem.amount"
                  (ngModelChange)="amountError.set(false); modalError.set(null)"
                  placeholder="0.00"
                  class="form-control"
                  [class.input-error]="amountError()"
                />
              </div>
            </div>

            <!-- ส่วนแนบรูปสิ่งของ/สินค้า (Optional) -->
            <div class="sheet-field">
              <label>🖼️ รูปภาพประกอบ (ไม่บังคับ)</label>

              @if (sheetItem.imageUrl) {
                <div class="photo-preview-wrap">
                  <a [href]="getFullImageUrl(sheetItem.imageUrl)" target="_blank" rel="noopener">
                    <img [src]="getFullImageUrl(sheetItem.imageUrl)" alt="รูปภาพประกอบรายการ" class="photo-preview-img" />
                  </a>
                  <button type="button" (click)="removeAttachment()" class="btn-remove-photo">✕ ลบรูป</button>
                </div>
              } @else {
                <label class="photo-attach-btn" [class.disabled]="isUploadingImage()">
                  <span>{{ isUploadingImage() ? '⏳ กำลังอัปโหลดรูป...' : '📷 ถ่ายรูป / แนบรูปสิ่งของ (ไม่บังคับ)' }}</span>
                  <input
                    type="file"
                    accept="image/*"
                    (change)="onAttachmentSelected($event)"
                    [disabled]="isUploadingImage()"
                    style="display: none;"
                  />
                </label>
              }
            </div>

            @if (sheetItem.slipUrl) {
              <div class="sheet-field">
                <button type="button" (click)="openSlipViewer(sheetItem.slipUrl)" class="btn-view-slip">
                  📄 ดูรูปสลิปโอนเงิน
                </button>
              </div>
            }

            @if (modalError()) {
              <div class="slip-status error" style="margin-bottom: 0;">⚠️ {{ modalError() }}</div>
            }

            <div class="sheet-actions">
              <button (click)="closeFormSheet()" class="btn btn-secondary">ยกเลิก</button>
              <button (click)="submitFormSheet()" [disabled]="isSaving() || isUploadingImage()" class="btn btn-primary">
                {{ isSaving() ? 'กำลังบันทึก...' : (editingId() ? '💾 บันทึกการแก้ไข' : '💾 บันทึกรายการ') }}
              </button>
            </div>

            @if (editingId()) {
              <button (click)="requestDeleteFromEdit()" class="btn btn-danger-outline" style="width: 100%; margin-top: 4px;">
                🗑️ ลบรายการนี้
              </button>
            }
          </div>
        </div>
      </div>
    }

    <!-- Modal ยืนยันการลบ -->
    @if (showDeleteModal()) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="closeDeleteModal()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3>⚠️ ยืนยันการลบรายการ</h3>
            <button (click)="closeDeleteModal()" class="sheet-close" aria-label="ปิด">✕</button>
          </div>

          <p style="color: #64748B; font-size: 14px; margin: 0 0 14px 0;">
            คุณแน่ใจหรือไม่ว่าต้องการลบรายการนี้ออกจากระบบ? การกระทำนี้ไม่สามารถย้อนกลับได้
          </p>

          @if (selectedItem(); as item) {
            <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px; margin-bottom: 14px; font-size: 13px; line-height: 1.6;">
              <div><strong>📅 วันที่:</strong> {{ item.transDate }}</div>
              <div><strong>🏷️ หมวดหมู่:</strong> {{ item.categoryName }}</div>
              <div><strong>📝 รายละเอียด:</strong> {{ item.description || '-' }}</div>
              <div><strong>💰 จำนวนเงิน:</strong> <strong>{{ item.amount | number:'1.2-2' }} บาท</strong></div>
            </div>
          }

          @if (deleteError()) {
            <div class="slip-status error">⚠️ {{ deleteError() }}</div>
          }

          <div class="sheet-actions">
            <button (click)="closeDeleteModal()" class="btn btn-secondary">ยกเลิก</button>
            <button (click)="confirmDelete()" [disabled]="isDeleting()" class="btn btn-danger">
              {{ isDeleting() ? 'กำลังลบ...' : 'ยืนยันลบ' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ดูรูปสลิปโอนเงินเต็มจอ -->
    @if (viewingSlipUrl()) {
      <div class="slip-viewer-backdrop" (click)="closeSlipViewer()">
        <div class="slip-viewer-card" (click)="$event.stopPropagation()">
          <div class="slip-viewer-header">
            <span>📄 รูปสลิปโอนเงิน</span>
            <button type="button" (click)="closeSlipViewer()" class="sheet-close" aria-label="ปิด">✕</button>
          </div>
          <div class="slip-viewer-body">
            <img [src]="getFullImageUrl(viewingSlipUrl())" alt="รูปสลิปโอนเงิน" class="slip-viewer-img" />
          </div>
        </div>
      </div>
    }
  `
})
export class TrackerComponent implements OnInit {
  private transactionService = inject(TransactionService);
  authService = inject(AuthService);

  transactions = signal<Transaction[]>([]);
  categories = signal<Category[]>([]);
  summary = signal<TransactionSummary>({
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0
  });

  activeTab = signal<'feed' | 'breakdown'>('feed');
  showFilters = signal<boolean>(false);

  filterTransType = signal<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  filterCategoryId = signal<number | null>(null);
  filterPaymentMethod = signal<string>('');
  filterStartDate = signal<string>('');
  filterEndDate = signal<string>('');
  searchKeyword = signal<string>('');

  hasActiveFilters = computed(() =>
    this.filterTransType() !== 'ALL' ||
    this.filterCategoryId() !== null ||
    this.filterPaymentMethod() !== '' ||
    this.filterStartDate() !== '' ||
    this.filterEndDate() !== '' ||
    this.searchKeyword().trim() !== ''
  );

  filteredTransactions = computed(() => {
    const type = this.filterTransType();
    const catId = this.filterCategoryId();
    const method = this.filterPaymentMethod().trim();
    const startDate = this.filterStartDate();
    const endDate = this.filterEndDate();
    const kw = this.searchKeyword().trim().toLowerCase();

    return this.transactions().filter(t => {
      if (type !== 'ALL' && t.transType !== type) return false;
      if (catId !== null && t.categoryID !== catId) return false;
      if (method && (t.paymentMethod || '') !== method) return false;
      if (startDate && (t.transDate || '') < startDate) return false;
      if (endDate && (t.transDate || '') > endDate) return false;
      if (kw) {
        const desc = (t.description || '').toLowerCase();
        const cat = (t.categoryName || '').toLowerCase();
        if (!desc.includes(kw) && !cat.includes(kw)) return false;
      }
      return true;
    });
  });

  filteredSummary = computed(() => {
    const list = this.filteredTransactions();
    let totalIncome = 0;
    let totalExpense = 0;
    for (const item of list) {
      if (item.transType === 'INCOME') {
        totalIncome += item.amount;
      } else {
        totalExpense += item.amount;
      }
    }
    return {
      count: list.length,
      totalIncome,
      totalExpense
    };
  });

  categoryBreakdown = computed(() => {
    const expenses = this.transactions().filter(t => t.transType === 'EXPENSE');
    const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);
    if (totalExpense === 0) return [];

    const grouped = new Map<string, number>();
    for (const item of expenses) {
      const current = grouped.get(item.categoryName) || 0;
      grouped.set(item.categoryName, current + item.amount);
    }

    return Array.from(grouped.entries())
      .map(([categoryName, amount]) => ({
        categoryName,
        amount,
        percentage: Math.round((amount / totalExpense) * 100)
      }))
      .sort((a, b) => b.amount - a.amount);
  });

  // Bottom Sheet / Modal state
  showFormSheet = signal<boolean>(false);
  editingId = signal<number | null>(null);
  editingOriginalItem = signal<Transaction | null>(null);
  sheetItem: TransactionRequest = this.createEmptyForm();
  isSaving = signal<boolean>(false);
  isUploadingImage = signal<boolean>(false);
  modalError = signal<string | null>(null);
  descError = signal<boolean>(false);
  amountError = signal<boolean>(false);

  isParsingSlip = signal<boolean>(false);
  isParsingText = signal<boolean>(false);
  quickAiText = signal<string>('');
  slipStatus = signal<{ isError: boolean; message: string } | null>(null);
  viewingSlipUrl = signal<string | null>(null);
  aiCategoryStatus = signal<'idle' | 'analyzing' | 'done'>('idle');
  private destroyRef = inject(DestroyRef);
  private descriptionInput$ = new Subject<string>();
  private isCategoryManuallySet = false;
  private walletAnim = viewChild<WalletAnimationComponent>('walletAnim');
  private lastWalletAnim: { type: WalletFlowType; amount: number } = { type: 'รายรับ', amount: 500 };

  listAnimGen = signal<number>(0);
  newestHighlightType = signal<'INCOME' | 'EXPENSE' | null>(null);
  exitingItemId = signal<number | null>(null);
  private highlightTimer: ReturnType<typeof setTimeout> | null = null;

  typeSliderTransform = computed(() => {
    switch (this.filterTransType()) {
      case 'INCOME': return 'translateX(100%)';
      case 'EXPENSE': return 'translateX(200%)';
      default: return 'translateX(0%)';
    }
  });

  // Delete Modal state
  showDeleteModal = signal<boolean>(false);
  selectedItem = signal<Transaction | null>(null);
  deleteError = signal<string | null>(null);
  isDeleting = signal<boolean>(false);

  ngOnInit() {
    this.loadCategories();
    this.loadData();
    this.loadSummary();

    this.descriptionInput$
      .pipe(
        map(v => v.trim()),
        debounceTime(700),
        distinctUntilChanged(),
        filter(text => text.length >= 2 && !this.isCategoryManuallySet && this.showFormSheet()),
        tap(() => this.aiCategoryStatus.set('analyzing')),
        switchMap(text =>
          this.transactionService.parseText(text).pipe(
            catchError(() => {
              this.aiCategoryStatus.set('idle');
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(res => {
        if (this.isCategoryManuallySet || !this.showFormSheet()) {
          this.aiCategoryStatus.set('idle');
          return;
        }
        this.sheetItem.categoryID = this.resolveCategoryId(res.categoryId, res.type);
        this.aiCategoryStatus.set('done');
      });
  }

  private createEmptyForm(): TransactionRequest {
    return {
      transDate: new Date().toISOString().split('T')[0],
      categoryID: 2,
      description: '',
      amount: 0,
      paymentMethod: 'เงินสด',
      imageUrl: null,
      slipUrl: null
    };
  }

  getFullImageUrl(imageUrl?: string | null): string | null {
    return this.transactionService.resolveImageUrl(imageUrl);
  }

  openSlipViewer(slipUrl?: string | null) {
    if (!slipUrl) return;
    this.viewingSlipUrl.set(slipUrl);
  }

  closeSlipViewer() {
    this.viewingSlipUrl.set(null);
  }

  getCategoryIcon(categoryName: string, transType: string): string {
    const name = (categoryName || '').toLowerCase();
    if (name.includes('อาหาร') || name.includes('เครื่องดื่ม')) return '🍽️';
    if (name.includes('เดินทาง') || name.includes('bts')) return '🚆';
    if (name.includes('เกม') || name.includes('ไอที')) return '🎮';
    if (name.includes('ช้อปปิ้ง') || name.includes('ของใช้')) return '🛍️';
    if (name.includes('ฟรีแลนซ์') || name.includes('พิเศษ')) return '💼';
    if (name.includes('เงินเดือน') || transType === 'INCOME') return '💰';
    return '🧾';
  }

  replayLastWalletAnimation() {
    this.walletAnim()?.trigger(this.lastWalletAnim.type, this.lastWalletAnim.amount);
  }

  logout() {
    this.authService.logout();
  }

  loadCategories() {
    this.transactionService.getCategories().subscribe(res => {
      this.categories.set(res);
    });
  }

  loadData() {
    this.transactionService
      .getTransactions(null, '', '', '', '')
      .subscribe(res => {
        this.transactions.set(res);
        this.bumpListAnim();
      });
  }

  bumpListAnim() {
    this.listAnimGen.update(n => n + 1);
  }

  setFilterTransType(type: 'ALL' | 'INCOME' | 'EXPENSE') {
    if (this.filterTransType() === type) return;
    this.filterTransType.set(type);
    this.bumpListAnim();
  }

  clearFilter() {
    this.filterTransType.set('ALL');
    this.filterCategoryId.set(null);
    this.filterPaymentMethod.set('');
    this.searchKeyword.set('');
    this.filterStartDate.set('');
    this.filterEndDate.set('');
    this.bumpListAnim();
  }

  exportToCsv() {
    const rows = this.filteredTransactions();
    if (rows.length === 0) return;

    const escapeCsv = (value: string | number | null | undefined): string => {
      const str = String(value ?? '');
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'รหัสรายการ',
      'วันที่',
      'ประเภท',
      'หมวดหมู่',
      'รายละเอียด',
      'ช่องทางจ่าย',
      'จำนวนเงิน (บาท)'
    ];

    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map(item =>
        [
          item.transID,
          item.transDate,
          item.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย',
          item.categoryName,
          item.description || '',
          item.paymentMethod || 'เงินสด',
          item.amount.toFixed(2)
        ]
          .map(escapeCsv)
          .join(',')
      )
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().split('T')[0];

    const link = document.createElement('a');
    link.href = url;
    link.download = `expense-tracker-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  loadSummary() {
    this.transactionService.getSummary().subscribe(res => {
      this.summary.set(res);
    });
  }

  submitQuickAiText() {
    const text = this.quickAiText().trim();
    if (!text || this.isParsingText()) return;

    this.isParsingText.set(true);
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    this.transactionService.parseText(text).subscribe({
      next: (res) => {
        this.isParsingText.set(false);
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.isCategoryManuallySet = false;
        this.aiCategoryStatus.set('done');

        const base = this.createEmptyForm();
        const resolvedCategoryId = this.resolveCategoryId(res.categoryId, res.type);
        this.sheetItem = {
          transDate: base.transDate,
          categoryID: resolvedCategoryId,
          amount: res.amount ?? 0,
          description: res.description || text,
          paymentMethod: res.paymentMethod || 'เงินสด',
          imageUrl: null,
          slipUrl: null
        };

        const matchedCat = this.categories().find(c => Number(c.categoryID) === resolvedCategoryId);
        const catText = matchedCat ? ` | หมวดหมู่: ${matchedCat.categoryName}` : '';
        const amountText = res.amount !== null && res.amount > 0 ? `${res.amount.toFixed(2)} บาท` : 'ไม่พบยอดเงิน (กรุณากรอกเพิ่ม)';
        this.slipStatus.set({
          isError: false,
          message: `✨ AI วิเคราะห์สำเร็จ (${res.type}): ยอด ${amountText}${catText} — ตรวจสอบแล้วกด "บันทึกรายการ" ได้เลย`
        });
        this.quickAiText.set('');
        this.showFormSheet.set(true);
      },
      error: (err) => {
        this.isParsingText.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถวิเคราะห์ข้อความได้';
        this.slipStatus.set({
          isError: true,
          message: `⚠️ AI วิเคราะห์ไม่สำเร็จ: ${detail}`
        });
      }
    });
  }

  onSlipSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isParsingSlip.set(true);
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    this.transactionService.parseSlip(file).subscribe({
      next: (res) => {
        this.isParsingSlip.set(false);
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.isCategoryManuallySet = false;
        this.aiCategoryStatus.set('done');

        const base = this.createEmptyForm();
        const resolvedCategoryId = this.resolveCategoryId(res.categoryId, res.type);
        this.sheetItem = {
          transDate: res.transDate || base.transDate,
          categoryID: resolvedCategoryId,
          amount: res.amount ?? 0,
          description: res.description || '',
          paymentMethod: res.paymentMethod || 'โอนจ่าย',
          imageUrl: null,
          slipUrl: res.slipUrl ?? null
        };

        const matchedCat = this.categories().find(c => Number(c.categoryID) === Number(this.sheetItem.categoryID));
        const catText = matchedCat ? ` | หมวดหมู่: ${matchedCat.categoryName}` : '';
        const amountText = res.amount !== null ? `${res.amount.toFixed(2)} บาท` : 'ไม่พบยอดเงินอัตโนมัติ (กรุณากรอกเพิ่ม)';
        this.slipStatus.set({
          isError: false,
          message: `✅ อ่านสลิปสำเร็จ (${res.engine}): ยอด ${amountText}${catText} — ตรวจสอบแล้วกด "บันทึกรายการ" ได้เลย`
        });
        this.showFormSheet.set(true);
        input.value = '';
      },
      error: (err) => {
        this.isParsingSlip.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถอ่านไฟล์สลิปได้';
        this.slipStatus.set({
          isError: true,
          message: `⚠️ อ่านสลิปไม่สำเร็จ: ${detail}`
        });
        input.value = '';
      }
    });
  }

  onAttachmentSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isUploadingImage.set(true);
    this.modalError.set(null);

    this.transactionService.uploadImage(file).subscribe({
      next: (res) => {
        this.isUploadingImage.set(false);
        this.sheetItem = {
          ...this.sheetItem,
          imageUrl: res.imageUrl
        };
        input.value = '';
      },
      error: (err) => {
        this.isUploadingImage.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถอัปโหลดรูปภาพได้';
        this.modalError.set(detail);
        input.value = '';
      }
    });
  }

  removeAttachment() {
    this.sheetItem = {
      ...this.sheetItem,
      imageUrl: null
    };
  }

  onCategoryManualChange() {
    this.isCategoryManuallySet = true;
    this.aiCategoryStatus.set('idle');
    this.sheetItem.categoryID = Number(this.sheetItem.categoryID);
  }

  onDescriptionInput(value: string) {
    this.descError.set(false);
    this.modalError.set(null);
    if (this.isCategoryManuallySet) return;

    if ((value || '').trim().length < 2) {
      this.aiCategoryStatus.set('idle');
    }
    this.descriptionInput$.next(value || '');
  }

  private resolveCategoryId(aiCategoryId?: number | null, aiType?: string | null): number {
    const list = this.categories();
    const numericId = aiCategoryId !== null && aiCategoryId !== undefined ? Number(aiCategoryId) : NaN;
    if (!isNaN(numericId) && list.some(c => Number(c.categoryID) === numericId)) {
      return numericId;
    }

    const isIncome = aiType === 'รายรับ' || aiType?.toUpperCase() === 'INCOME';
    const targetType = isIncome ? 'INCOME' : 'EXPENSE';
    const fallback = list.find(c => c.transType.toUpperCase() === targetType) ?? list[0];
    return fallback ? Number(fallback.categoryID) : 2;
  }

  openAddSheet() {
    this.editingId.set(null);
    this.editingOriginalItem.set(null);
    this.isCategoryManuallySet = false;
    this.aiCategoryStatus.set('idle');
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
    this.sheetItem = this.createEmptyForm();
    this.showFormSheet.set(true);
  }

  openEditSheet(item: Transaction) {
    this.editingId.set(item.transID);
    this.editingOriginalItem.set(item);
    this.isCategoryManuallySet = true;
    this.aiCategoryStatus.set('idle');
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
    this.sheetItem = {
      transDate: item.transDate,
      categoryID: item.categoryID,
      description: item.description,
      amount: item.amount,
      paymentMethod: item.paymentMethod || 'เงินสด',
      imageUrl: item.imageUrl ?? null,
      slipUrl: item.slipUrl ?? null
    };
    this.showFormSheet.set(true);
  }

  closeFormSheet() {
    if (this.isSaving() || this.isUploadingImage()) return;
    this.showFormSheet.set(false);
    this.editingId.set(null);
    this.editingOriginalItem.set(null);
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
  }

  submitFormSheet() {
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    const hasDescription = !!this.sheetItem.description && this.sheetItem.description.trim().length > 0;
    const hasValidAmount = !!this.sheetItem.amount && this.sheetItem.amount > 0;

    if (!hasDescription && !hasValidAmount) {
      this.descError.set(true);
      this.amountError.set(true);
      this.modalError.set('กรุณากรอกรายละเอียดรายการ และระบุจำนวนเงินที่มากกว่า 0 บาท');
      return;
    }

    if (!hasDescription) {
      this.descError.set(true);
      this.modalError.set('กรุณากรอกรายละเอียดรายการ เพื่อให้ง่ายต่อการตรวจสอบย้อนหลัง');
      return;
    }

    if (!hasValidAmount) {
      this.amountError.set(true);
      this.modalError.set('กรุณาระบุจำนวนเงินที่มากกว่า 0 บาท');
      return;
    }

    this.isSaving.set(true);
    const currentId = this.editingId();
    const payload: TransactionRequest = {
      ...this.sheetItem,
      description: this.sheetItem.description.trim()
    };

    const request$ = currentId !== null
      ? this.transactionService.updateTransaction(currentId, payload)
      : this.transactionService.createTransaction(payload);

    const savedCategoryId = Number(payload.categoryID);
    const savedAmount = Number(payload.amount);
    const matchedCat = this.categories().find(c => Number(c.categoryID) === savedCategoryId);
    const animType: WalletFlowType = matchedCat?.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย';

    request$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.closeFormSheet();
        this.loadData();
        this.loadSummary();
        if (currentId === null) {
          this.lastWalletAnim = { type: animType, amount: savedAmount };
          this.walletAnim()?.trigger(animType, savedAmount);

          if (this.highlightTimer !== null) clearTimeout(this.highlightTimer);
          this.newestHighlightType.set(matchedCat?.transType === 'INCOME' ? 'INCOME' : 'EXPENSE');
          this.highlightTimer = setTimeout(() => {
            this.newestHighlightType.set(null);
            this.highlightTimer = null;
          }, 1600);
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        const detail = err.error?.message || (typeof err.error === 'string' ? err.error : '') || err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล';
        this.modalError.set(detail);
      }
    });
  }

  requestDeleteFromEdit() {
    const item = this.editingOriginalItem();
    if (!item) return;
    this.showFormSheet.set(false);
    this.openDeleteModal(item);
  }

  openDeleteModal(item: Transaction) {
    this.selectedItem.set(item);
    this.deleteError.set(null);
    this.showDeleteModal.set(true);
  }

  closeDeleteModal() {
    if (this.isDeleting()) return;
    this.showDeleteModal.set(false);
    this.selectedItem.set(null);
    this.deleteError.set(null);
  }

  confirmDelete() {
    const item = this.selectedItem();
    if (!item) return;

    this.isDeleting.set(true);
    this.deleteError.set(null);

    this.transactionService.deleteTransaction(item.transID).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.closeDeleteModal();
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.exitingItemId.set(item.transID);

        setTimeout(() => {
          this.transactions.update(list => list.filter(t => t.transID !== item.transID));
          this.exitingItemId.set(null);
          this.loadSummary();
        }, 320);
      },
      error: (err) => {
        this.isDeleting.set(false);
        const detail = err.error?.message || (typeof err.error === 'string' ? err.error : '') || err.message || err.statusText;
        this.deleteError.set(`ลบไม่สำเร็จ (Status: ${err.status}): ${detail}`);
      }
    });
  }
}
