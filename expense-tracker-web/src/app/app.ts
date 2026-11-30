import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TransactionService } from './transaction.service';
import { Category, Transaction, TransactionRequest, TransactionSummary } from './transaction.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div style="max-width: 900px; margin: 30px auto; font-family: sans-serif; padding: 0 15px;">
      <h2>บันทึกรายรับ-รายจ่าย (Expense Tracker)</h2>

      <!-- กล่องการ์ดสรุปยอดเงิน 3 ใบ -->
      <div style="display: flex; gap: 15px; margin-bottom: 20px; flex-wrap: wrap;">
        <div style="flex: 1; min-width: 180px; background: #d1e7dd; border-left: 5px solid #198754; padding: 15px; border-radius: 6px;">
          <div style="font-size: 14px; color: #0f5132;">รายรับรวม (Total Income)</div>
          <div style="font-size: 24px; font-weight: bold; color: #198754; margin-top: 5px;">
            +{{ summary().totalIncome | number:'1.2-2' }} ฿
          </div>
        </div>

        <div style="flex: 1; min-width: 180px; background: #f8d7da; border-left: 5px solid #dc3545; padding: 15px; border-radius: 6px;">
          <div style="font-size: 14px; color: #842029;">รายจ่ายรวม (Total Expense)</div>
          <div style="font-size: 24px; font-weight: bold; color: #dc3545; margin-top: 5px;">
            -{{ summary().totalExpense | number:'1.2-2' }} ฿
          </div>
        </div>

        <div style="flex: 1; min-width: 180px; background: #cfe2ff; border-left: 5px solid #0d6efd; padding: 15px; border-radius: 6px;">
          <div style="font-size: 14px; color: #084298;">ยอดเงินคงเหลือ (Net Balance)</div>
          <div style="font-size: 24px; font-weight: bold; color: #0d6efd; margin-top: 5px;">
            {{ summary().netBalance | number:'1.2-2' }} ฿
          </div>
        </div>
      </div>

      <!-- กล่องสรุปสัดส่วนรายจ่ายแยกตามหมวดหมู่ -->
      @if (categoryBreakdown().length > 0) {
        <div style="background: #ffffff; padding: 16px 20px; border-radius: 10px; box-shadow: 0 2px 6px rgba(0,0,0,0.06); margin-bottom: 20px;">
          <h3 style="margin: 0 0 12px 0; font-size: 16px; color: #333;">📊 สัดส่วนรายจ่ายตามหมวดหมู่</h3>

          @for (item of categoryBreakdown(); track item.categoryName) {
            <div style="margin-bottom: 12px;">
              <!-- บรรทัดบน: ชื่อหมวดหมู่ กับ ยอดเงิน + เปอร์เซ็นต์ -->
              <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 4px;">
                <span style="font-weight: 500; color: #444;">{{ item.categoryName }}</span>
                <span style="color: #666;">
                  {{ item.amount | number:'1.2-2' }} บาท (<strong>{{ item.percentage }}%</strong>)
                </span>
              </div>

              <!-- บรรทัดล่าง: แถบกราฟความยาวตามเปอร์เซ็นต์ -->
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

      <!-- ฟอร์มกรอกข้อมูล -->
      <div [style.background]="editingId() ? '#fff3cd' : '#f4f6f8'" 
           [style.border]="editingId() ? '1px solid #ffc107' : 'none'"
           style="padding: 15px; border-radius: 8px; margin-bottom: 20px; transition: all 0.2s;">
        <h4 style="margin-top: 0;">
          {{ editingId() ? 'กำลังแก้ไขรายการ (รหัส #' + editingId() + ')' : 'เพิ่มรายการใหม่' }}
        </h4>
        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <input type="date" [(ngModel)]="formItem.transDate" style="padding: 6px;">
          
          <!-- Dropdown ดึงตัวเลือกอัตโนมัติจากฐานข้อมูล (Dynamic) -->
          <select [(ngModel)]="formItem.categoryID" style="padding: 6px;">
            @for (cat of categories(); track cat.categoryID) {
              <option [ngValue]="cat.categoryID">
                {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
              </option>
            }
          </select>

          <input type="text" [(ngModel)]="formItem.description" placeholder="รายละเอียด (เช่น กาแฟ)" style="padding: 6px; flex: 1;">
          
          <!-- Dropdown เลือกช่องทางการจ่ายเงิน -->
          <select [(ngModel)]="formItem.paymentMethod" style="padding: 6px;">
            <option value="เงินสด">เงินสด</option>
            <option value="โอนจ่าย">โอนจ่าย</option>
            <option value="บัตรเครดิต">บัตรเครดิต</option>
          </select>

          <input type="number" [(ngModel)]="formItem.amount" placeholder="จำนวนเงิน" style="padding: 6px; width: 110px;">
          
          <button (click)="saveTransaction()" 
                  [style.background]="editingId() ? '#fd7e14' : '#0d6efd'"
                  style="padding: 6px 16px; color: white; border: none; border-radius: 4px; cursor: pointer; font-weight: bold;">
            {{ editingId() ? 'บันทึกการแก้ไข' : 'บันทึก' }}
          </button>

          @if (editingId()) {
            <button (click)="cancelEdit()" style="padding: 6px 12px; background: #6c757d; color: white; border: none; border-radius: 4px; cursor: pointer;">
              ยกเลิก
            </button>
          }
        </div>
      </div>

      <!-- แถบ Search & Filter (ค้นหาและกรองข้อมูล) -->
      <div style="background: white; border: 1px solid #dee2e6; border-radius: 8px; padding: 12px 15px; margin-bottom: 15px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <span style="font-weight: bold; color: #495057; display: flex; align-items: center; gap: 6px;">
          🔍 ค้นหาและกรอง:
        </span>

        <!-- ตัวกรองหมวดหมู่ -->
        <select [ngModel]="filterCategoryId()" (ngModelChange)="filterCategoryId.set($event); loadData()" style="padding: 7px 12px; border-radius: 6px; border: 1px solid #ced4da; background: white; font-size: 14px;">
          <option [ngValue]="null">-- ทุกหมวดหมู่ --</option>
          @for (cat of categories(); track cat.categoryID) {
            <option [ngValue]="cat.categoryID">
              {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
            </option>
          }
        </select>

        <!-- ตัวกรองช่องทางจ่ายเงิน -->
        <select [ngModel]="filterPaymentMethod()" (ngModelChange)="filterPaymentMethod.set($event); loadData()" style="padding: 7px 12px; border-radius: 6px; border: 1px solid #ced4da; background: white; font-size: 14px;">
          <option value="">-- ทุกช่องทางจ่าย --</option>
          <option value="เงินสด">เงินสด</option>
          <option value="โอนจ่าย">โอนจ่าย</option>
          <option value="บัตรเครดิต">บัตรเครดิต</option>
        </select>

        <!-- ตัวกรองช่วงวันที่ -->
        <input type="date" [ngModel]="filterStartDate()" (ngModelChange)="filterStartDate.set($event); loadData()" title="วันที่เริ่มต้น" style="padding: 6px 10px; border-radius: 6px; border: 1px solid #ced4da; font-size: 14px;">
        <input type="date" [ngModel]="filterEndDate()" (ngModelChange)="filterEndDate.set($event); loadData()" title="วันที่สิ้นสุด" style="padding: 6px 10px; border-radius: 6px; border: 1px solid #ced4da; font-size: 14px;">

        <!-- ช่องค้นหารายละเอียด -->
        <input type="text" 
               [ngModel]="searchKeyword()" 
               (ngModelChange)="searchKeyword.set($event); loadData()" 
               placeholder="ค้นหาจากรายละเอียด (เช่น กาแฟ)..." 
               style="padding: 7px 12px; border-radius: 6px; border: 1px solid #ced4da; flex: 1; min-width: 180px; font-size: 14px;">

        @if (filterCategoryId() !== null || filterPaymentMethod() !== '' || searchKeyword().trim() !== '' || filterStartDate() !== '' || filterEndDate() !== '') {
          <button (click)="clearFilter()" style="padding: 7px 14px; background: #6c757d; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 13px;">
            ล้างตัวกรอง
          </button>
        }
      </div>

      <!-- ตารางแสดงข้อมูล -->
      <table border="1" cellpadding="8" cellspacing="0" style="width: 100%; border-collapse: collapse; text-align: left;">
        <thead style="background: #212529; color: white;">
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
            <tr [style.background]="editingId() === item.transID ? '#fff3cd' : 'white'">
              <td>{{ item.transDate }}</td>
              <td [style.color]="item.transType === 'INCOME' ? 'green' : 'red'" style="font-weight: bold;">
                {{ item.transType }}
              </td>
              <td>{{ item.categoryName }}</td>
              <td>{{ item.description }}</td>
              <td>{{ item.paymentMethod }}</td>
              <td style="text-align: right;">{{ item.amount | number:'1.2-2' }}</td>
              <td style="text-align: center; white-space: nowrap;">
                <button (click)="startEdit(item)" style="padding: 4px 10px; background: #ffc107; color: black; border: none; border-radius: 4px; cursor: pointer; margin-right: 5px; font-weight: 500;">
                  แก้ไข
                </button>
                <button (click)="openDeleteModal(item)" style="padding: 4px 10px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer;">
                  ลบ
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7" style="text-align: center; color: #6c757d; padding: 25px;">
                ไม่พบข้อมูลรายการที่ตรงกับเงื่อนไขการค้นหา
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    <!-- Modal ยืนยันการลบแบบสวยงาม กลางหน้าจอ -->
    @if (showModal()) {
      <div style="position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(0, 0, 0, 0.5); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; z-index: 1000;">
        <div style="background: white; border-radius: 12px; width: 90%; max-width: 420px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.25); font-family: sans-serif;">
          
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
            <button (click)="closeDeleteModal()" style="padding: 8px 18px; background: #f3f4f6; color: #374151; border: 1px solid #d1d5db; border-radius: 6px; cursor: pointer; font-size: 14px; font-weight: 500;">
              ยกเลิก
            </button>
            <button (click)="confirmDelete()" [disabled]="isDeleting()" style="padding: 8px 18px; background: #dc2626; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px; font-weight: 500;">
              {{ isDeleting() ? 'กำลังลบ...' : 'ยืนยันลบ' }}
            </button>
          </div>

        </div>
      </div>
    }
  `
})
export class App implements OnInit {
  private transactionService = inject(TransactionService);

  transactions = signal<Transaction[]>([]);

  categoryBreakdown = computed(() => {
    // 1. คัดเอาเฉพาะรายการที่เป็น "รายจ่าย" (EXPENSE)
    const expenses = this.transactions().filter(t => t.transType === 'EXPENSE');

    // 2. หาผลรวมรายจ่ายทั้งหมด (เพื่อเอาไปเป็นตัวหารหาเปอร์เซ็นต์)
    const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);
    if (totalExpense === 0) return [];

    // 3. จัดกลุ่มรวมยอดเงินตามชื่อหมวดหมู่ (เช่น ค่าอาหาร 500, ค่าเดินทาง 200)
    const grouped = new Map<string, number>();
    for (const item of expenses) {
      const current = grouped.get(item.categoryName) || 0;
      grouped.set(item.categoryName, current + item.amount);
    }

    // 4. แปลงเป็น Array พร้อมคำนวณเปอร์เซ็นต์ และเรียงจากจ่ายมากไปน้อย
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

  showModal = signal<boolean>(false);
  selectedItem = signal<Transaction | null>(null);
  deleteError = signal<string | null>(null);
  isDeleting = signal<boolean>(false);

  ngOnInit() {
    this.loadCategories();
    this.loadData();
    this.loadSummary();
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

  startEdit(item: Transaction) {
    this.editingId.set(item.transID);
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
