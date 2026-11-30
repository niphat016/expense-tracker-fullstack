import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TransactionService } from './transaction.service';
import { AuthService } from './auth.service';
import { Category, Transaction, TransactionRequest, TransactionSummary } from './transaction.model';

@Component({
  selector: 'app-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="app-container">
      <div class="top-bar">
        <h2 class="app-title" style="margin: 0;">💰 บันทึกรายรับ-รายจ่าย</h2>
        <div class="user-bar">
          <span class="user-pill">👤 {{ authService.currentUsername() }}</span>
          <button (click)="logout()" class="btn-logout">🚪 ออกจากระบบ</button>
        </div>
      </div>

      <!-- กล่องการ์ดสรุปยอดเงิน 3 ใบ -->
      <div class="summary-grid">
        <div class="summary-card income">
          <div class="summary-label">รายรับรวม (Total Income)</div>
          <div class="summary-value">+{{ summary().totalIncome | number:'1.2-2' }} ฿</div>
        </div>

        <div class="summary-card expense">
          <div class="summary-label">รายจ่ายรวม (Total Expense)</div>
          <div class="summary-value">-{{ summary().totalExpense | number:'1.2-2' }} ฿</div>
        </div>

        <div class="summary-card balance">
          <div class="summary-label">ยอดเงินคงเหลือ (Net Balance)</div>
          <div class="summary-value">{{ summary().netBalance | number:'1.2-2' }} ฿</div>
        </div>
      </div>

      <!-- กล่องสรุปสัดส่วนรายจ่ายแยกตามหมวดหมู่ -->
      @if (categoryBreakdown().length > 0) {
        <div class="card-panel">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #333;">📊 สัดส่วนรายจ่ายตามหมวดหมู่</h3>

          @for (item of categoryBreakdown(); track item.categoryName) {
            <div style="margin-bottom: 12px;">
              <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 4px; gap: 8px;">
                <span style="font-weight: 500; color: #444;">{{ item.categoryName }}</span>
                <span style="color: #666; white-space: nowrap;">
                  {{ item.amount | number:'1.2-2' }} ฿ (<strong>{{ item.percentage }}%</strong>)
                </span>
              </div>

              <div style="background: #e9ecef; height: 10px; border-radius: 5px; overflow: hidden;">
                <div
                  [style.width.%]="item.percentage"
                  style="background: #e74c3c; height: 100%; border-radius: 5px; transition: width 0.3s ease;">
                </div>
              </div>
            </div>
          }
        </div>
      }

      <!-- ฟอร์มกรอกข้อมูล + ปุ่มอัปโหลดสลิป OCR -->
      <div class="form-panel" [class.editing]="editingId() !== null">
        <div class="form-header">
          <h4>
            {{ editingId() ? '✏️ กำลังแก้ไขรายการ (รหัส #' + editingId() + ')' : '➕ เพิ่มรายการใหม่' }}
          </h4>

          <label class="slip-upload-btn" [class.disabled]="isParsingSlip()">
            <span>{{ isParsingSlip() ? '⏳ กำลังอ่านสลิป...' : '📷 อัปโหลดสลิป / ถ่ายรูปสลิป' }}</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              (change)="onSlipSelected($event)"
              [disabled]="isParsingSlip()"
              style="display: none;"
            />
          </label>
        </div>

        @if (slipStatus()) {
          <div class="slip-status" [class.success]="!slipStatus()!.isError" [class.error]="slipStatus()!.isError">
            {{ slipStatus()!.message }}
          </div>
        }

        <div class="form-grid">
          <input type="date" [(ngModel)]="formItem.transDate" class="form-control">

          <select [(ngModel)]="formItem.categoryID" class="form-control">
            @for (cat of categories(); track cat.categoryID) {
              <option [ngValue]="cat.categoryID">
                {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
              </option>
            }
          </select>

          <input type="text" [(ngModel)]="formItem.description" placeholder="รายละเอียด (เช่น กาแฟ)" class="form-control">

          <select [(ngModel)]="formItem.paymentMethod" class="form-control">
            <option value="เงินสด">เงินสด</option>
            <option value="โอนจ่าย">โอนจ่าย</option>
            <option value="บัตรเครดิต">บัตรเครดิต</option>
          </select>

          <input type="number" [(ngModel)]="formItem.amount" placeholder="จำนวนเงิน" class="form-control">

          <div class="form-actions">
            <button (click)="saveTransaction()" class="btn" [class.btn-warning]="editingId() !== null" [class.btn-primary]="editingId() === null">
              {{ editingId() ? 'บันทึกการแก้ไข' : 'บันทึก' }}
            </button>

            @if (editingId()) {
              <button (click)="cancelEdit()" class="btn btn-secondary">
                ยกเลิก
              </button>
            }
          </div>
        </div>
      </div>

      <!-- แถบ Search & Filter -->
      <div class="filter-panel">
        <div class="filter-title">🔍 ค้นหาและกรองข้อมูล</div>
        <div class="filter-grid">
          <select [ngModel]="filterCategoryId()" (ngModelChange)="filterCategoryId.set($event); loadData()" class="form-control">
            <option [ngValue]="null">-- ทุกหมวดหมู่ --</option>
            @for (cat of categories(); track cat.categoryID) {
              <option [ngValue]="cat.categoryID">
                {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
              </option>
            }
          </select>

          <select [ngModel]="filterPaymentMethod()" (ngModelChange)="filterPaymentMethod.set($event); loadData()" class="form-control">
            <option value="">-- ทุกช่องทางจ่าย --</option>
            <option value="เงินสด">เงินสด</option>
            <option value="โอนจ่าย">โอนจ่าย</option>
            <option value="บัตรเครดิต">บัตรเครดิต</option>
          </select>

          <div class="date-pair">
            <input type="date" [ngModel]="filterStartDate()" (ngModelChange)="filterStartDate.set($event); loadData()" title="วันที่เริ่มต้น" class="form-control">
            <input type="date" [ngModel]="filterEndDate()" (ngModelChange)="filterEndDate.set($event); loadData()" title="วันที่สิ้นสุด" class="form-control">
          </div>

          <input type="text"
                 [ngModel]="searchKeyword()"
                 (ngModelChange)="searchKeyword.set($event); loadData()"
                 placeholder="ค้นหารายละเอียด..."
                 class="form-control">

          @if (filterCategoryId() !== null || filterPaymentMethod() !== '' || searchKeyword().trim() !== '' || filterStartDate() !== '' || filterEndDate() !== '') {
            <button (click)="clearFilter()" class="btn btn-secondary">
              ล้างตัวกรอง
            </button>
          }
        </div>
      </div>

      <!-- ตารางแสดงข้อมูลสำหรับหน้าจอ Desktop (>= 768px) -->
      <div class="desktop-table-wrap">
        <table class="desktop-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>ประเภท</th>
              <th>หมวดหมู่</th>
              <th>รายละเอียด</th>
              <th>ช่องทางจ่าย</th>
              <th style="text-align: right;">จำนวนเงิน (บาท)</th>
              <th style="text-align: center;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            @for (item of transactions(); track item.transID) {
              <tr [style.background]="editingId() === item.transID ? '#fffbeb' : 'white'">
                <td>{{ item.transDate }}</td>
                <td [style.color]="item.transType === 'INCOME' ? '#16a34a' : '#dc2626'" style="font-weight: bold;">
                  {{ item.transType }}
                </td>
                <td>{{ item.categoryName }}</td>
                <td>{{ item.description }}</td>
                <td>{{ item.paymentMethod }}</td>
                <td style="text-align: right; font-weight: 600;">{{ item.amount | number:'1.2-2' }}</td>
                <td style="text-align: center; white-space: nowrap;">
                  <button (click)="startEdit(item)" style="padding: 5px 10px; background: #fbbf24; color: #111827; border: none; border-radius: 6px; cursor: pointer; margin-right: 6px; font-weight: 600;">
                    แก้ไข
                  </button>
                  <button (click)="openDeleteModal(item)" style="padding: 5px 10px; background: #dc2626; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600;">
                    ลบ
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" style="text-align: center; color: #6b7280; padding: 28px;">
                  ไม่พบข้อมูลรายการที่ตรงกับเงื่อนไขการค้นหา
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <!-- การ์ดรายการสำหรับหน้าจอมือถือ (< 768px) -->
      <div class="mobile-cards">
        @for (item of transactions(); track item.transID) {
          <div class="tx-card" [class.editing-row]="editingId() === item.transID">
            <div class="tx-card-top">
              <div>
                <div class="tx-card-cat">{{ item.categoryName }}</div>
              </div>
              <div class="tx-card-amount" [style.color]="item.transType === 'INCOME' ? '#16a34a' : '#dc2626'">
                {{ item.transType === 'INCOME' ? '+' : '-' }}{{ item.amount | number:'1.2-2' }} ฿
              </div>
            </div>

            <div class="tx-card-desc">{{ item.description || '-' }}</div>

            <div class="tx-card-meta">
              <span class="badge" [class.badge-income]="item.transType === 'INCOME'" [class.badge-expense]="item.transType !== 'INCOME'">
                {{ item.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }}
              </span>
              <span class="badge badge-payment">💳 {{ item.paymentMethod || 'เงินสด' }}</span>
              <span>📅 {{ item.transDate }}</span>
            </div>

            <div class="tx-card-actions">
              <button (click)="startEdit(item)" class="btn-edit">✏️ แก้ไข</button>
              <button (click)="openDeleteModal(item)" class="btn-delete">🗑️ ลบ</button>
            </div>
          </div>
        } @empty {
          <div class="empty-card">
            ไม่พบข้อมูลรายการที่ตรงกับเงื่อนไขการค้นหา
          </div>
        }
      </div>
    </div>

    <!-- Modal ยืนยันการลบแบบสวยงาม กลางหน้าจอ -->
    @if (showModal()) {
      <div style="position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(0, 0, 0, 0.5); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 16px;">
        <div style="background: white; border-radius: 12px; width: 100%; max-width: 420px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.25);">

          <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 12px;">
            <div style="background: #fee2e2; color: #dc2626; width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 20px;">
              ⚠️
            </div>
            <h3 style="margin: 0; color: #1f2937; font-size: 18px;">ยืนยันการลบรายการ</h3>
          </div>

          <p style="color: #6b7280; font-size: 14px; margin: 0 0 16px 0;">
            คุณแน่ใจหรือไม่ว่าต้องการลบรายการนี้ออกจากระบบ? การกระทำนี้ไม่สามารถย้อนกลับได้
          </p>

          @if (selectedItem(); as item) {
            <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin-bottom: 16px; font-size: 13px; line-height: 1.6;">
              <div><strong>📅 วันที่:</strong> {{ item.transDate }}</div>
              <div><strong>🏷️ หมวดหมู่:</strong> {{ item.categoryName }} ({{ item.transType }})</div>
              <div><strong>📝 รายละเอียด:</strong> {{ item.description || '-' }}</div>
              <div><strong>💳 ช่องทางจ่าย:</strong> {{ item.paymentMethod || 'เงินสด' }}</div>
              <div><strong>💰 จำนวนเงิน:</strong> <span [style.color]="item.transType === 'INCOME' ? '#16a34a' : '#dc2626'" style="font-weight: bold;">{{ item.amount | number:'1.2-2' }} บาท</span></div>
            </div>
          }

          @if (deleteError()) {
            <div style="background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 6px; padding: 10px; margin-bottom: 16px; font-size: 13px;">
              ⚠️ {{ deleteError() }}
            </div>
          }

          <div style="display: flex; justify-content: flex-end; gap: 10px;">
            <button (click)="closeDeleteModal()" style="min-height: 42px; padding: 8px 18px; background: #f3f4f6; color: #374151; border: 1px solid #d1d5db; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 500;">
              ยกเลิก
            </button>
            <button (click)="confirmDelete()" [disabled]="isDeleting()" style="min-height: 42px; padding: 8px 18px; background: #dc2626; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 500;">
              {{ isDeleting() ? 'กำลังลบ...' : 'ยืนยันลบ' }}
            </button>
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

  categories = signal<Category[]>([]);
  summary = signal<TransactionSummary>({
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0
  });

  filterCategoryId = signal<number | null>(null);
  filterPaymentMethod = signal<string>('');
  filterStartDate = signal<string>('');
  filterEndDate = signal<string>('');
  searchKeyword = signal<string>('');
  editingId = signal<number | null>(null);

  formItem: TransactionRequest = {
    transDate: new Date().toISOString().split('T')[0],
    categoryID: 2,
    description: '',
    amount: 0,
    paymentMethod: 'เงินสด'
  };

  isParsingSlip = signal<boolean>(false);
  slipStatus = signal<{ isError: boolean; message: string } | null>(null);

  showModal = signal<boolean>(false);
  selectedItem = signal<Transaction | null>(null);
  deleteError = signal<string | null>(null);
  isDeleting = signal<boolean>(false);

  ngOnInit() {
    this.loadCategories();
    this.loadData();
    this.loadSummary();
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
      .getTransactions(
        this.filterCategoryId(),
        this.searchKeyword(),
        this.filterPaymentMethod(),
        this.filterStartDate(),
        this.filterEndDate()
      )
      .subscribe(res => {
        this.transactions.set(res);
      });
  }

  clearFilter() {
    this.filterCategoryId.set(null);
    this.filterPaymentMethod.set('');
    this.searchKeyword.set('');
    this.filterStartDate.set('');
    this.filterEndDate.set('');
    this.loadData();
  }

  loadSummary() {
    this.transactionService.getSummary().subscribe(res => {
      this.summary.set(res);
    });
  }

  onSlipSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isParsingSlip.set(true);
    this.slipStatus.set(null);

    this.transactionService.parseSlip(file).subscribe({
      next: (res) => {
        this.isParsingSlip.set(false);
        const resolvedCategoryId = res.categoryId ?? this.formItem.categoryID;
        this.formItem = {
          ...this.formItem,
          transDate: res.transDate || this.formItem.transDate,
          categoryID: resolvedCategoryId,
          amount: res.amount ?? this.formItem.amount,
          description: res.description || this.formItem.description,
          paymentMethod: res.paymentMethod || 'โอนจ่าย'
        };

        const matchedCat = this.categories().find(c => c.categoryID === resolvedCategoryId);
        const catText = matchedCat ? ` | หมวดหมู่: ${matchedCat.categoryName}` : '';
        const amountText = res.amount !== null ? `${res.amount.toFixed(2)} บาท` : 'ไม่พบยอดเงินอัตโนมัติ (กรุณากรอกเพิ่ม)';
        this.slipStatus.set({
          isError: false,
          message: `✅ อ่านสลิปสำเร็จ (${res.engine}): ยอด ${amountText}${catText} — สามารถแก้ไขหมวดหมู่หรือรายละเอียดแล้วกด "บันทึก" ได้เลย`
        });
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

  startEdit(item: Transaction) {
    this.editingId.set(item.transID);
    this.slipStatus.set(null);
    this.formItem = {
      transDate: item.transDate,
      categoryID: item.categoryID,
      description: item.description,
      amount: item.amount,
      paymentMethod: item.paymentMethod || 'เงินสด'
    };
  }

  cancelEdit() {
    this.editingId.set(null);
    this.slipStatus.set(null);
    this.formItem = {
      transDate: new Date().toISOString().split('T')[0],
      categoryID: 2,
      description: '',
      amount: 0,
      paymentMethod: 'เงินสด'
    };
  }

  saveTransaction() {
    if (!this.formItem.description || this.formItem.amount <= 0) return;

    const currentId = this.editingId();
    if (currentId !== null) {
      this.transactionService.updateTransaction(currentId, this.formItem).subscribe(() => {
        this.cancelEdit();
        this.loadData();
        this.loadSummary();
      });
    } else {
      this.transactionService.createTransaction(this.formItem).subscribe(() => {
        this.cancelEdit();
        this.loadData();
        this.loadSummary();
      });
    }
  }

  openDeleteModal(item: Transaction) {
    this.selectedItem.set(item);
    this.deleteError.set(null);
    this.showModal.set(true);
  }

  closeDeleteModal() {
    if (this.isDeleting()) return;
    this.showModal.set(false);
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
        if (this.editingId() === item.transID) {
          this.cancelEdit();
        }
        this.loadData();
        this.loadSummary();
      },
      error: (err) => {
        this.isDeleting.set(false);
        const detail = err.error?.message || (typeof err.error === 'string' ? err.error : '') || err.message || err.statusText;
        this.deleteError.set(`ลบไม่สำเร็จ (Status: ${err.status}): ${detail}`);
      }
    });
  }
}
