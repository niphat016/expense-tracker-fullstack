import { Component, computed, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';

export interface SplitPerson {
  id: number;
  name: string;
}

export interface SplitBillItem {
  id: number;
  name: string;
  price: number;
  participantIds: number[];
}

export interface SplitSavePayload {
  amount: number;
  description: string;
}

@Component({
  selector: 'app-split-bill-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="sheet-backdrop" (click)="close.emit()">
      <div class="sheet-dialog split-modal-card" (click)="$event.stopPropagation()">
        <div class="sheet-handle"></div>
        <div class="sheet-header">
          <h3 class="inline-icon-row">
            <lucide-icon name="receipt" [size]="18" [strokeWidth]="2" />
            <span>ตัวช่วยหารบิล (Split Bill)</span>
          </h3>
          <button type="button" (click)="close.emit()" class="sheet-close" aria-label="ปิด">
            <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
          </button>
        </div>

        <!-- โหมดหารบิล -->
        <div class="segmented-tabs" style="margin-bottom: 14px;">
          <button
            type="button"
            (click)="mode.set('equal')"
            class="seg-btn inline-icon-row justify-center"
            [class.active]="mode() === 'equal'">
            <lucide-icon name="scale" [size]="15" [strokeWidth]="2" />
            <span>หารเท่ากัน</span>
          </button>
          <button
            type="button"
            (click)="mode.set('itemized')"
            class="seg-btn inline-icon-row justify-center"
            [class.active]="mode() === 'itemized'">
            <lucide-icon name="file-text" [size]="15" [strokeWidth]="2" />
            <span>หารตามรายการ</span>
          </button>
        </div>

        <div class="split-scroll-body">
          <!-- ชื่อบิล (Optional) -->
          <div class="sheet-field" style="margin-bottom: 12px;">
            <label class="inline-icon-row">
              <lucide-icon name="tag" [size]="14" [strokeWidth]="2" />
              <span>ชื่อบิล / ร้านค้า (ไม่บังคับ)</span>
            </label>
            <input
              type="text"
              [ngModel]="billTitle()"
              (ngModelChange)="billTitle.set($event)"
              placeholder="เช่น หมูกระทะ, คาเฟ่, ค่าแท็กซี่"
              class="form-control"
            />
          </div>

          <!-- รายชื่อผู้ร่วมหาร -->
          <div class="split-section">
            <div class="split-section-head">
              <span class="inline-icon-row">
                <lucide-icon name="users" [size]="14" [strokeWidth]="2" />
                <span>ผู้ร่วมหาร ({{ people().length }} คน)</span>
              </span>
              <button type="button" (click)="addPerson()" class="split-add-btn">+ เพิ่มคน</button>
            </div>
            <div class="split-people-list">
              @for (p of people(); track p.id; let idx = $index) {
                <div class="split-person-chip">
                  <input
                    type="text"
                    [ngModel]="p.name"
                    (ngModelChange)="renamePerson(p.id, $event)"
                    class="split-person-input"
                    [attr.aria-label]="'ชื่อคนที่ ' + (idx + 1)"
                  />
                  @if (idx > 0 && people().length > 2) {
                    <button type="button" (click)="removePerson(p.id)" class="split-remove-x" aria-label="ลบคน">
                      <lucide-icon name="x" [size]="12" [strokeWidth]="2" />
                    </button>
                  }
                </div>
              }
            </div>
          </div>

          <!-- โหมด 1: หารเท่ากัน -->
          @if (mode() === 'equal') {
            <div class="split-section">
              <div class="sheet-field">
                <label class="inline-icon-row">
                  <lucide-icon name="coins" [size]="14" [strokeWidth]="2" />
                  <span>ยอดรวมบิลทั้งหมด (บาท)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  [ngModel]="equalTotal()"
                  (ngModelChange)="equalTotal.set(toNum($event))"
                  placeholder="0.00"
                  class="form-control"
                />
              </div>
            </div>
          }

          <!-- โหมด 2: หารตามรายการ -->
          @if (mode() === 'itemized') {
            <div class="split-section">
              <div class="split-section-head">
                <span class="inline-icon-row">
                  <lucide-icon name="utensils" [size]="14" [strokeWidth]="2" />
                  <span>รายการอาหาร/สินค้า</span>
                </span>
                <button type="button" (click)="addItem()" class="split-add-btn">+ เพิ่มรายการ</button>
              </div>

              <div class="split-items-stack">
                @for (item of items(); track item.id; let i = $index) {
                  <div class="split-item-card">
                    <div class="split-item-inputs">
                      <input
                        type="text"
                        [ngModel]="item.name"
                        (ngModelChange)="updateItemName(item.id, $event)"
                        [placeholder]="'รายการที่ ' + (i + 1)"
                        class="form-control split-item-name"
                      />
                      <input
                        type="number"
                        min="0"
                        [ngModel]="item.price || ''"
                        (ngModelChange)="updateItemPrice(item.id, toNum($event))"
                        placeholder="ราคา"
                        class="form-control split-item-price"
                      />
                      @if (items().length > 1) {
                        <button type="button" (click)="removeItem(item.id)" class="split-del-item" aria-label="ลบรายการ">
                          <lucide-icon name="trash-2" [size]="15" [strokeWidth]="2" />
                        </button>
                      }
                    </div>

                    <div class="split-participants-row">
                      <span class="split-part-label">หารโดย:</span>
                      @for (p of people(); track p.id) {
                        <button
                          type="button"
                          (click)="toggleParticipant(item.id, p.id)"
                          class="split-part-chip"
                          [class.selected]="item.participantIds.includes(p.id)">
                          {{ p.name }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- สรุปยอดที่แต่ละคนต้องจ่าย -->
          <div class="split-summary-box">
            <div class="split-summary-head">
              <span class="inline-icon-row">
                <lucide-icon name="chart-column" [size]="15" [strokeWidth]="2" />
                <span>สรุปยอดต่อคน</span>
              </span>
              <strong>รวม {{ grandTotal() | number:'1.2-2' }} ฿</strong>
            </div>

            <div class="split-summary-rows">
              @for (row of summaryRows(); track row.id) {
                <div class="split-summary-row" [class.is-me]="row.isMe">
                  <span>{{ row.name }}</span>
                  <strong>{{ row.amount | number:'1.2-2' }} ฿</strong>
                </div>
              }
            </div>
          </div>
        </div>

        @if (copiedNotice()) {
          <div class="slip-status success inline-icon-row" style="margin-top: 10px; margin-bottom: 0;">
            <lucide-icon name="circle-check" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>คัดลอกสรุปยอดส่งแชทเรียบร้อยแล้ว!</span>
          </div>
        }

        <div class="split-actions">
          <button
            type="button"
            (click)="copySummary()"
            [disabled]="grandTotal() <= 0"
            class="btn btn-secondary inline-icon-row justify-center">
            <lucide-icon name="copy" [size]="15" [strokeWidth]="2" />
            <span>คัดลอกสรุปส่งแชท</span>
          </button>
          <button
            type="button"
            (click)="saveMyShareClick()"
            [disabled]="myShare() <= 0"
            class="btn btn-primary inline-icon-row justify-center">
            <lucide-icon name="save" [size]="15" [strokeWidth]="2" />
            <span>บันทึกส่วนของฉันเป็นรายจ่าย</span>
          </button>
        </div>
      </div>
    </div>
  `
})
export class SplitBillModalComponent {
  close = output<void>();
  saveMyShare = output<SplitSavePayload>();

  mode = signal<'equal' | 'itemized'>('equal');
  billTitle = signal<string>('');
  equalTotal = signal<number>(0);
  copiedNotice = signal<boolean>(false);

  private nextPersonId = 3;
  private nextItemId = 2;

  people = signal<SplitPerson[]>([
    { id: 1, name: 'ฉัน (เรา)' },
    { id: 2, name: 'เพื่อน 1' }
  ]);

  items = signal<SplitBillItem[]>([
    { id: 1, name: '', price: 0, participantIds: [1, 2] }
  ]);

  summaryRows = computed(() => {
    const list = this.people();
    if (this.mode() === 'equal') {
      const total = Math.max(0, this.equalTotal());
      const perPerson = list.length > 0 ? total / list.length : 0;
      return list.map((p, idx) => ({
        id: p.id,
        name: p.name,
        amount: perPerson,
        isMe: idx === 0
      }));
    }

    const totals = new Map<number, number>(list.map(p => [p.id, 0]));
    for (const item of this.items()) {
      const price = Math.max(0, item.price);
      const validIds = item.participantIds.filter(id => totals.has(id));
      if (price <= 0 || validIds.length === 0) continue;
      const share = price / validIds.length;
      for (const pid of validIds) {
        totals.set(pid, (totals.get(pid) || 0) + share);
      }
    }

    return list.map((p, idx) => ({
      id: p.id,
      name: p.name,
      amount: totals.get(p.id) || 0,
      isMe: idx === 0
    }));
  });

  grandTotal = computed(() =>
    this.summaryRows().reduce((sum, r) => sum + r.amount, 0)
  );

  myShare = computed(() => this.summaryRows()[0]?.amount || 0);

  toNum(val: any): number {
    const n = Number(val);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  addPerson() {
    const id = this.nextPersonId++;
    const idx = this.people().length;
    this.people.update(list => [...list, { id, name: `เพื่อน ${idx}` }]);
    this.items.update(list =>
      list.map(item => ({ ...item, participantIds: [...item.participantIds, id] }))
    );
  }

  removePerson(id: number) {
    if (this.people().length <= 2) return;
    this.people.update(list => list.filter(p => p.id !== id));
    this.items.update(list =>
      list.map(item => ({
        ...item,
        participantIds: item.participantIds.filter(pid => pid !== id)
      }))
    );
  }

  renamePerson(id: number, name: string) {
    this.people.update(list =>
      list.map(p => (p.id === id ? { ...p, name: name || 'เพื่อน' } : p))
    );
  }

  addItem() {
    const id = this.nextItemId++;
    const allIds = this.people().map(p => p.id);
    this.items.update(list => [...list, { id, name: '', price: 0, participantIds: allIds }]);
  }

  removeItem(id: number) {
    if (this.items().length <= 1) return;
    this.items.update(list => list.filter(item => item.id !== id));
  }

  updateItemName(id: number, name: string) {
    this.items.update(list =>
      list.map(item => (item.id === id ? { ...item, name } : item))
    );
  }

  updateItemPrice(id: number, price: number) {
    this.items.update(list =>
      list.map(item => (item.id === id ? { ...item, price } : item))
    );
  }

  toggleParticipant(itemId: number, personId: number) {
    this.items.update(list =>
      list.map(item => {
        if (item.id !== itemId) return item;
        const exists = item.participantIds.includes(personId);
        const nextIds = exists
          ? item.participantIds.filter(id => id !== personId)
          : [...item.participantIds, personId];
        return { ...item, participantIds: nextIds };
      })
    );
  }

  async copySummary() {
    const total = this.grandTotal();
    if (total <= 0) return;

    const title = this.billTitle().trim() || 'หารค่าใช้จ่าย';
    const lines = [
      `🧾 สรุปบิล: ${title}`,
      `💰 ยอดรวมทั้งหมด: ${total.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`,
      '-------------------',
      ...this.summaryRows().map(
        r => `• ${r.name}: ${r.amount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`
      )
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.copiedNotice.set(true);
      setTimeout(() => this.copiedNotice.set(false), 2500);
    } catch {
      // Fallback สำหรับเบราว์เซอร์ที่จำกัด clipboard
    }
  }

  saveMyShareClick() {
    const amount = Number(this.myShare().toFixed(2));
    if (amount <= 0) return;

    const title = this.billTitle().trim();
    const description = title ? `หารบิล: ${title}` : 'หารบิลค่าใช้จ่าย';
    this.saveMyShare.emit({ amount, description });
  }
}
