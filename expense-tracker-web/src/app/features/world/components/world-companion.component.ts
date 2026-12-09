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
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-label="คู่หูประจำเกาะ Spendly World">
        <!-- Companion Stage -->
        <div class="lg:col-span-5 rounded-3xl border border-emerald-500/25 bg-gradient-to-b from-[#062825] to-[#0B1120] p-6 flex flex-col items-center justify-center text-center relative overflow-hidden">
          @if (selectedAura() === 'firefly-dance') {
            <div class="absolute inset-0 pointer-events-none opacity-60">
              <span class="firefly top-8 left-12"></span>
              <span class="firefly top-16 right-14"></span>
              <span class="firefly bottom-16 left-20"></span>
            </div>
          }

          <div class="relative w-40 h-40 flex items-center justify-center companion-float">
            <div class="absolute inset-4 rounded-full blur-2xl opacity-40"
              [style.backgroundColor]="skinColor()"></div>
            <svg viewBox="0 0 160 160" class="w-36 h-36 relative z-10" role="img" [attr.aria-label]="companion.name">
              <!-- Aura Ring -->
              <circle cx="80" cy="88" r="56" fill="none" [attr.stroke]="skinColor()" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="5 4" />
              <!-- Ears -->
              <polygon points="44,58 54,22 72,48" [attr.fill]="skinColor()" />
              <polygon points="116,58 106,22 88,48" [attr.fill]="skinColor()" />
              <polygon points="50,52 56,30 67,47" fill="#FFF9ED" opacity="0.7" />
              <polygon points="110,52 104,30 93,47" fill="#FFF9ED" opacity="0.7" />
              <!-- Accessory: Leaf Crown -->
              @if (selectedAccessory() === 'leaf-crown') {
                <path d="M56,42 Q80,26 104,42" fill="none" stroke="#34D399" stroke-width="4" stroke-linecap="round" />
                <ellipse cx="80" cy="30" rx="8" ry="4" fill="#10B981" />
              }
              <!-- Head & Body -->
              <ellipse cx="80" cy="112" rx="34" ry="26" [attr.fill]="skinColor()" />
              <circle cx="80" cy="72" r="34" [attr.fill]="skinColor()" />
              <ellipse cx="80" cy="80" rx="24" ry="18" fill="#FFF9ED" opacity="0.92" />
              <!-- Accessory: Explorer Scarf -->
              @if (selectedAccessory() === 'explorer-scarf') {
                <path d="M52,98 Q80,112 108,98 L102,110 Q80,122 58,110 Z" fill="#F4C76A" />
              }
              <!-- Eyes & Smile -->
              <circle cx="67" cy="68" r="4.5" fill="#062825" />
              <circle cx="93" cy="68" r="4.5" fill="#062825" />
              <circle cx="68.5" cy="66.5" r="1.5" fill="#FFFFFF" />
              <circle cx="94.5" cy="66.5" r="1.5" fill="#FFFFFF" />
              <path d="M74,80 Q80,86 86,80" fill="none" stroke="#062825" stroke-width="2.5" stroke-linecap="round" />
            </svg>
          </div>

          <h3 class="text-xl font-bold text-white mt-2">{{ companion.name }}</h3>
          <p class="text-xs text-emerald-300 mt-0.5">{{ companion.species }} • สถานะ: {{ moodLabel() }}</p>
          <div class="mt-4 rounded-2xl bg-slate-900/85 border border-emerald-500/25 px-4 py-3 text-sm text-slate-200 leading-relaxed">
            “{{ companion.greetingTh }}”
          </div>
        </div>

        <!-- Customization Panel -->
        <div class="lg:col-span-7 rounded-3xl border border-slate-700/70 bg-slate-900/85 p-5 space-y-5">
          <div>
            <h4 class="text-base font-bold text-white">ปรับแต่งคู่หูประจำเกาะ</h4>
            <p class="text-xs text-slate-400 mt-0.5">ปลดล็อกสกินและเครื่องประดับใหม่จากการเพิ่มเลเวลและวินัยการออม</p>
          </div>

          <div class="space-y-1.5">
            <label for="companionName" class="text-xs font-medium text-slate-300">ชื่อคู่หู</label>
            <input
              id="companionName"
              type="text"
              maxlength="30"
              [ngModel]="editName()"
              (ngModelChange)="editName.set($event)"
              class="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none" />
          </div>

          @for (slot of slots; track slot.key) {
            <div class="space-y-2">
              <p class="text-xs font-semibold text-slate-300">{{ slot.label }}</p>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                @for (item of cosmeticsBySlot(slot.key); track item.code) {
                  <button
                    type="button"
                    [disabled]="!item.isUnlocked"
                    (click)="selectCosmetic(slot.key, item.code)"
                    class="rounded-xl p-2.5 text-left border transition"
                    [ngClass]="isSelected(slot.key, item.code)
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : (item.isUnlocked
                          ? 'bg-slate-950/70 border-slate-700 text-slate-200 hover:border-emerald-500/40'
                          : 'bg-slate-950/40 border-slate-800 text-slate-500 opacity-75 cursor-not-allowed')">
                    <div class="flex items-center justify-between gap-1">
                      <span class="text-xs font-semibold truncate">{{ item.nameTh }}</span>
                      <span class="text-[11px]">{{ item.isUnlocked ? (isSelected(slot.key, item.code) ? '✓' : '') : '🔒' }}</span>
                    </div>
                    <p class="text-[10px] mt-1 opacity-75">{{ item.isUnlocked ? item.descriptionTh : item.unlockHintTh }}</p>
                  </button>
                }
              </div>
            </div>
          }

          <div class="pt-1 flex justify-end">
            <button
              type="button"
              [disabled]="busy"
              (click)="onSave()"
              class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-lg shadow-emerald-500/20 transition disabled:opacity-50">
              {{ busy ? 'กำลังบันทึก...' : 'บันทึกการปรับแต่ง' }}
            </button>
          </div>
        </div>
      </section>
    }
  `,
  styles: [`
    .firefly {
      position: absolute;
      width: 6px;
      height: 6px;
      border-radius: 9999px;
      background: #F4C76A;
      box-shadow: 0 0 10px #F4C76A;
    }
    @media (prefers-reduced-motion: no-preference) {
      .companion-float {
        animation: bob 3.4s ease-in-out infinite;
      }
      @keyframes bob {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-6px); }
      }
    }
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
    return switchSkin(this.selectedSkin());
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

function switchSkin(code: string): string {
  switch (code) {
    case 'golden-meadow': return '#F4C76A';
    case 'aurora-spirit': return '#2DD4BF';
    default: return '#10B981';
  }
}
