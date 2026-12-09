import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, OnChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UpdateCompanionRequest, WorldCompanion } from '../models/world.models';

@Component({
  selector: 'app-world-companion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (companion) {
      <section class="cp-grid" aria-label="คู่หูประจำเกาะ Spendly World">
        <div class="cp-stage">
          <svg viewBox="0 0 160 160" class="cp-svg" role="img" [attr.aria-label]="companion.name">
            <circle cx="80" cy="88" r="56" fill="none" [attr.stroke]="skinColor()" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="5 4" />
            <polygon points="44,58 54,22 72,48" [attr.fill]="skinColor()" />
            <polygon points="116,58 106,22 88,48" [attr.fill]="skinColor()" />
            <ellipse cx="80" cy="112" rx="34" ry="26" [attr.fill]="skinColor()" />
            <circle cx="80" cy="72" r="34" [attr.fill]="skinColor()" />
            <ellipse cx="80" cy="80" rx="24" ry="18" fill="#FFF9ED" opacity="0.92" />
            @if (selectedAccessory() === 'explorer-scarf') {
              <path d="M52,98 Q80,112 108,98 L102,110 Q80,122 58,110 Z" fill="#F4C76A" />
            }
            <circle cx="67" cy="68" r="4.5" fill="#062825" />
            <circle cx="93" cy="68" r="4.5" fill="#062825" />
            <path d="M74,80 Q80,86 86,80" fill="none" stroke="#062825" stroke-width="2.5" stroke-linecap="round" />
          </svg>
          <h3 class="cp-name">{{ companion.name }}</h3>
          <p class="cp-mood">{{ companion.species }} • {{ moodLabel() }}</p>
          <div class="cp-quote">“{{ companion.greetingTh }}”</div>
        </div>

        <div class="cp-panel">
          <div>
            <h4 class="cp-panel-title">ปรับแต่งคู่หูประจำเกาะ</h4>
            <p class="cp-panel-sub">ปลดล็อกสกินและเครื่องประดับใหม่จากการเพิ่มเลเวลและวินัยการออม</p>
          </div>

          <div class="cp-field">
            <label for="companionName">ชื่อคู่หู</label>
            <input id="companionName" type="text" maxlength="30" [ngModel]="editName()" (ngModelChange)="editName.set($event)" class="cp-input" />
          </div>

          @for (slot of slots; track slot.key) {
            <div class="cp-slot">
              <div class="cp-slot-label">{{ slot.label }}</div>
              <div class="cp-cosmetic-grid">
                @for (item of cosmeticsBySlot(slot.key); track item.code) {
                  <button
                    type="button"
                    [disabled]="!item.isUnlocked"
                    (click)="selectCosmetic(slot.key, item.code)"
                    class="cp-cosmetic-btn"
                    [class.selected]="isSelected(slot.key, item.code)"
                    [class.locked]="!item.isUnlocked">
                    <div class="cp-cos-top">
                      <span>{{ item.nameTh }}</span>
                      <span>{{ item.isUnlocked ? (isSelected(slot.key, item.code) ? '✓' : '') : '🔒' }}</span>
                    </div>
                    <p class="cp-cos-sub">{{ item.isUnlocked ? item.descriptionTh : item.unlockHintTh }}</p>
                  </button>
                }
              </div>
            </div>
          }

          <div class="cp-save-row">
            <button type="button" [disabled]="busy" (click)="onSave()" class="cp-save-btn">
              {{ busy ? 'กำลังบันทึก...' : 'บันทึกการปรับแต่ง' }}
            </button>
          </div>
        </div>
      </section>
    }
  `,
  styles: [`
    .cp-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
    @media (min-width: 768px) { .cp-grid { grid-template-columns: 5fr 7fr; } }
    .cp-stage { border-radius: 20px; border: 1px solid rgba(16, 185, 129, 0.3); background: linear-gradient(180deg, #062825, #0B1120); padding: 20px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; }
    .cp-svg { width: 130px; height: 130px; }
    .cp-name { margin: 0; font-size: 18px; font-weight: 800; color: #FFFFFF; }
    .cp-mood { margin: 0; font-size: 11.5px; color: #6EE7B7; }
    .cp-quote { margin-top: 6px; padding: 10px 14px; border-radius: 14px; background: rgba(15, 23, 42, 0.9); border: 1px solid rgba(16, 185, 129, 0.25); font-size: 12px; color: #E2E8F0; line-height: 1.5; }
    .cp-panel { border-radius: 20px; border: 1px solid #1E293B; background: rgba(15, 23, 42, 0.9); padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .cp-panel-title { margin: 0; font-size: 15px; font-weight: 800; color: #FFFFFF; }
    .cp-panel-sub { margin: 2px 0 0; font-size: 11.5px; color: #94A3B8; }
    .cp-field { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; font-weight: 700; color: #CBD5E1; }
    .cp-input { width: 100%; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; border: 1px solid #334155; background: #0B1120; color: #FFFFFF; font-size: 13px; }
    .cp-slot { display: flex; flex-direction: column; gap: 6px; }
    .cp-slot-label { font-size: 11.5px; font-weight: 700; color: #CBD5E1; }
    .cp-cosmetic-grid { display: grid; grid-template-columns: 1fr; gap: 6px; }
    @media (min-width: 520px) { .cp-cosmetic-grid { grid-template-columns: repeat(3, 1fr); } }
    .cp-cosmetic-btn { text-align: left; padding: 9px 10px; border-radius: 12px; border: 1px solid #334155; background: #0B1120; color: #E2E8F0; cursor: pointer; }
    .cp-cosmetic-btn.selected { background: rgba(16, 185, 129, 0.18); border-color: #10B981; color: #FFFFFF; }
    .cp-cosmetic-btn.locked { opacity: 0.55; cursor: not-allowed; }
    .cp-cos-top { display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; }
    .cp-cos-sub { margin: 3px 0 0; font-size: 10px; color: #94A3B8; }
    .cp-save-row { display: flex; justify-content: flex-end; }
    .cp-save-btn { padding: 9px 18px; border-radius: 12px; border: none; background: #10B981; color: #062825; font-size: 12.5px; font-weight: 800; cursor: pointer; }
  `]
})
export class WorldCompanionComponent implements OnChanges {
  @Input() companion: WorldCompanion | null = null;
  @Input() busy = false;
  @Output() saveCustomization = new EventEmitter<UpdateCompanionRequest>();

  readonly editName = signal('น้องมรกต');
  readonly selectedSkin = signal('emerald-classic');
  readonly selectedAccessory = signal('none');
  readonly selectedAura = signal('soft-glow');

  readonly slots = [
    { key: 'skin', label: 'โทนสีคู่หู' },
    { key: 'accessory', label: 'เครื่องประดับ' },
    { key: 'aura', label: 'ออร่าเรืองแสง' }
  ] as const;

  ngOnChanges(): void {
    if (this.companion) {
      this.editName.set(this.companion.name);
      this.selectedSkin.set(this.companion.skinCode);
      this.selectedAccessory.set(this.companion.accessoryCode);
      this.selectedAura.set(this.companion.auraCode);
    }
  }

  skinColor(): string {
    switch (this.selectedSkin()) {
      case 'golden-meadow': return '#F4C76A';
      case 'aurora-spirit': return '#2DD4BF';
      default: return '#10B981';
    }
  }

  moodLabel(): string {
    switch (this.companion?.mood) {
      case 'celebrating': return 'ดีใจสุดๆ';
      case 'greeting': return 'พร้อมลุย';
      case 'thinking': return 'กำลังวางแผน';
      default: return 'ผ่อนคลาย';
    }
  }

  cosmeticsBySlot(slot: string) {
    return (this.companion?.cosmetics ?? []).filter((c) => c.slot === slot);
  }

  isSelected(slot: string, code: string): boolean {
    if (slot === 'skin') return this.selectedSkin() === code;
    if (slot === 'accessory') return this.selectedAccessory() === code;
    return this.selectedAura() === code;
  }

  selectCosmetic(slot: string, code: string): void {
    if (slot === 'skin') this.selectedSkin.set(code);
    else if (slot === 'accessory') this.selectedAccessory.set(code);
    else this.selectedAura.set(code);
  }

  onSave(): void {
    this.saveCustomization.emit({
      name: this.editName().trim() || 'น้องมรกต',
      skinCode: this.selectedSkin(),
      accessoryCode: this.selectedAccessory(),
      auraCode: this.selectedAura()
    });
  }
}
