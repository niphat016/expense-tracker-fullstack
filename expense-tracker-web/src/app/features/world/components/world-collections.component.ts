import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, computed, inject, signal } from '@angular/core';
import { WorldCollectible } from '../models/world.models';
import { FishingService } from '../fishing/fishing.service';
import { FishJournalService } from '../fishing/fish-journal.service';
import {
  BAIT_CATALOG,
  FISH_CATALOG,
  FISHING_SPOTS,
  FishSpeciesConfig,
  FishingSpotId,
  KNOWLEDGE_LEVEL_META,
  PITY_THRESHOLD,
  RARITY_META,
  TIME_BAND_LABELS,
  WEATHER_LABELS,
  formatHourWindow,
  formatSizeDisplay
} from '../fishing/fishing.config';
import { FISH_VARIANTS, FishVariantId } from '../fishing/fishing-events.config';

type FishFilterTab = 'all' | FishingSpotId | 'legendary';

@Component({
  selector: 'app-world-collections',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="c-wrap" aria-label="สมุดสะสมแห่งเกาะมรกต">
      <div class="c-tabs">
        <button type="button" class="c-tab" [class.active]="subTab() === 'flora'" (click)="subTab.set('flora')">
          🌿 พฤกษชาติ & วัตถุ ({{ discoveredCount() }}/{{ collectibles.length }})
        </button>
        <button type="button" class="c-tab" [class.active]="subTab() === 'fish'" (click)="subTab.set('fish')">
          🐟 สมุดปลา ({{ journal.discoveredCount() }}/{{ journal.totalSpeciesCount }})
        </button>
      </div>

      @if (subTab() === 'flora') {
        <div class="c-head">
          <div>
            <h3 class="c-title">สมุดสะสมพฤกษชาติและวัตถุล้ำค่า</h3>
            <p class="c-sub">ค้นพบของสะสมตามโซนต่างๆ (+45 XP ต่อชิ้น)</p>
          </div>
          <div class="c-count">ค้นพบแล้ว {{ discoveredCount() }} / {{ collectibles.length }} ชิ้น</div>
        </div>

        <div class="c-grid">
          @for (item of collectibles; track item.code) {
            <article class="c-card" [class.discovered]="item.isDiscovered" [class.ready]="item.canDiscover">
              <div class="c-card-body">
                <div class="c-top">
                  <span class="c-emoji">{{ item.isDiscovered ? rarityIcon(item.category) : (item.canDiscover ? '✨' : '❓') }}</span>
                  <span class="c-rarity">{{ item.rarity }}</span>
                </div>
                <h4 class="c-name">{{ item.isDiscovered || item.canDiscover ? item.nameTh : '??? (ยังไม่ค้นพบ)' }}</h4>
                <p class="c-desc">{{ item.isDiscovered ? item.loreTh : item.descriptionTh }}</p>
              </div>

              @if (item.isDiscovered) {
                <span class="c-done">✓ บันทึกในสมุดสะสมแล้ว</span>
              } @else if (item.canDiscover) {
                <button type="button" [disabled]="busyCode === 'collect:' + item.code" (click)="discover.emit(item.code)" class="c-btn">
                  {{ busyCode === 'collect:' + item.code ? 'กำลังเก็บ...' : 'เก็บเข้าสมุด (+45 XP)' }}
                </button>
              } @else {
                <p class="c-hint">เงื่อนไข: {{ item.discoverHintTh }}</p>
              }
            </article>
          }
        </div>
      } @else {
        <!-- FISH JOURNAL & KNOWLEDGE SYSTEM -->
        <div class="c-head">
          <div>
            <h3 class="c-title">สมุดปลาและความรู้แห่งเกาะ Spendly</h3>
            <p class="c-sub">ระดับความรู้: 0 ไม่รู้จัก → 1 พบแล้ว (1×) → 2 รู้บางส่วน (3×) → 3 รู้ครบ (10×/คู่มือ) → 4 เชี่ยวชาญ (25×)</p>
          </div>
          <button type="button" class="shop-open-btn" (click)="fishing.openShop()">
            🏪 ร้านขาย (🪙 {{ fishing.data().coins | number }})
          </button>
        </div>

        <!-- Summary Stats Bar -->
        <div class="j-stats">
          <span>📚 สะสม {{ journal.discoveredCount() }}/{{ journal.totalSpeciesCount }} ชนิด</span>
          <span>🎣 ตกแล้ว {{ journal.totalCaughtCount() }} ตัว</span>
          <span>🏅 เชี่ยวชาญ {{ journal.masteredCount() }}</span>
          <span>🏆 Trophy {{ journal.trophyCount() }}</span>
          <span>🌠 สถานะพิเศษ {{ journal.totalVariantsDiscovered() }}</span>
          <span>🍀 กันซวย {{ journal.dryStreak() }}/{{ pityThreshold }}</span>
        </div>

        <!-- Spot Filter Tabs -->
        <div class="j-spot-tabs">
          @for (t of spotTabs; track t.id) {
            <button
              type="button"
              class="j-stab"
              [class.active]="spotFilter() === t.id"
              (click)="spotFilter.set(t.id)">
              {{ t.label }}
            </button>
          }
        </div>

        <div class="c-grid">
          @for (fish of filteredFish(); track fish.id) {
            @let lv = journal.getKnowledgeLevel(fish);
            @let entry = journal.getEntry(fish.id);
            @let rMeta = rarityMeta[fish.rarity];
            @let kMeta = knowledgeMeta[lv];
            <article
              class="c-card"
              [class.discovered]="lv >= 1"
              [class.mastered]="lv >= 4"
              [class.legend-card]="fish.rarity === 'legendary'">
              <div class="c-card-body">
                <div class="c-top">
                  <span
                    class="c-emoji"
                    [class.silhouette]="lv === 0"
                    [style.filter]="lv >= 1 ? 'drop-shadow(0 0 6px ' + fish.tintHex + ')' : null">
                    {{ fish.rarity === 'legendary' && lv >= 1 ? '👑' : '🐟' }}
                  </span>
                  <div class="c-badges">
                    <span class="k-pill" [style.borderColor]="kMeta.color" [style.color]="kMeta.color">
                      Lv.{{ lv }} {{ kMeta.labelTh }}
                    </span>
                    <span class="c-rarity" [style.color]="lv >= 1 ? rMeta.color : '#64748B'">{{ rMeta.labelTh }}</span>
                  </div>
                </div>

                <!-- Level 0: Unknown -->
                @if (lv === 0) {
                  <h4 class="c-name">??? (ยังไม่รู้จัก)</h4>
                  <p class="c-hint">📍 ใบ้จุด: พบแถว {{ spotNames(fish.spots) }}</p>
                  @if (fish.rarity === 'legendary') {
                    @if (journal.hasMysteryTome() && fish.legendaryHintTh) {
                      <p class="c-hint mystery">📜 คำใบ้สมุดปริศนา: {{ fish.legendaryHintTh }}</p>
                    } @else {
                      <p class="c-desc muted">ปลาตำนานไม่เปิดเผยในคู่มือ — ต้องตกให้พบเอง หรือซื้อ "สมุดปริศนา" ที่ร้านขาย</p>
                    }
                  } @else {
                    <p class="c-desc muted">ตกได้ครั้งแรกเพื่อปลดล็อกข้อมูลระดับ 1 หรือซื้อคู่มือจุดนี้ที่ร้านขาย</p>
                  }
                }

                <!-- Level 1+: Discovered -->
                @if (lv >= 1) {
                  <h4 class="c-name">
                    {{ fish.nameTh }}
                    @if (lv >= 4) {
                      <span class="master-badge">🏅 เชี่ยวชาญ</span>
                    }
                  </h4>
                  <p class="c-desc">{{ fish.loreTh }}</p>

                  <!-- Event Variant Collection Badges (5 variants orthogonal to rarity) -->
                  <div class="v-row">
                    @for (vid of variantOrder; track vid) {
                      @let gotV = entry?.variantsCaught?.includes(vid);
                      <span
                        class="v-chip"
                        [class.got]="gotV"
                        [style.borderColor]="gotV ? variants[vid].colorHex : null"
                        [title]="variants[vid].nameTh + (gotV ? ' (สะสมแล้ว)' : ' (ยังไม่เคยจับ)')">
                        {{ variants[vid].icon }}
                      </span>
                    }
                  </div>

                  <!-- Level 1 info: Caught size -->
                  @if (entry && entry.caughtCount > 0) {
                    <p class="c-hint">
                      📏 ขนาดที่ตกได้ล่าสุด:
                      <strong>{{ formatSize(fish, entry.logs[0]?.sizeCm ?? entry.maxSizeCm) }}</strong>
                      @if (!journal.hasRuler()) {
                        <span class="muted"> (ซื้อไม้วัดปลาเพื่อดู ซม.)</span>
                      }
                    </p>
                  } @else {
                    <p class="c-hint">📘 ปลดล็อกข้อมูลจากคู่มือจุดตกปลา (ยังไม่เคยตกด้วยตนเอง)</p>
                  }

                  <!-- Level 2 ONLY: Vague time/weather hint -->
                  @if (lv === 2) {
                    <p class="c-hint">🌥️ ข้อมูลเบื้องต้น: {{ fish.vagueHintTh }}</p>
                  }

                  <!-- Level 3+: Complete info (time, weather, bait, size range) -->
                  @if (lv >= 3) {
                    <p class="c-hint full">
                      📍 จุด: {{ spotNames(fish.spots) }}<br />
                      🕒 เวลา: {{ fish.hourWindow ? formatWindow(fish.hourWindow) : timeNames(fish.timeBands) }}<br />
                      🌤️ อากาศ: {{ weatherInfo(fish) }}<br />
                      🪱 เหยื่อ: {{ baitNames(fish.allowedBaits) }}<br />
                      📐 ช่วงขนาดปกติ: {{ fish.minSizeCm }}–{{ fish.maxSizeCm }} ซม.
                      @if (fish.minRodTier && fish.minRodTier > 1) {
                        <br />🎣 เบ็ดขั้นต่ำ: ระดับ {{ fish.minRodTier }}
                      }
                    </p>
                  }
                }
              </div>

              <!-- Footer stats -->
              @if (lv >= 4 && entry) {
                <span class="c-done gold">
                  🏅 ใหญ่สุด {{ formatSize(fish, entry.maxSizeCm) }} • ตกแล้ว {{ entry.caughtCount }} ตัว • 🏆 {{ entry.trophyCount }}
                </span>
              } @else if (entry && entry.caughtCount > 0) {
                <span class="c-done">
                  ตกแล้ว {{ entry.caughtCount }} ตัว • ใหญ่สุด {{ formatSize(fish, entry.maxSizeCm) }}
                </span>
              } @else {
                <p class="c-hint muted">ยังไม่เคยบันทึกสถิติการตก</p>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .c-wrap { display: flex; flex-direction: column; gap: 10px; }
    .c-tabs { display: flex; gap: 6px; }
    .c-tab { flex: 1; padding: 8px 10px; border-radius: 12px; border: 1px solid #334155; background: #0B1120; color: #94A3B8; font-size: 12px; font-weight: 800; cursor: pointer; }
    .c-tab.active { border-color: #34D399; background: rgba(16, 185, 129, 0.2); color: #ECFDF5; }
    .c-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
    .c-title { margin: 0; font-size: 15px; font-weight: 800; color: #FFFFFF; }
    .c-sub { margin: 2px 0 0; font-size: 11px; color: #94A3B8; }
    .c-count { font-size: 11.5px; font-weight: 700; padding: 5px 12px; border-radius: 999px; background: #0F172A; border: 1px solid #334155; color: #6EE7B7; }
    .shop-open-btn { padding: 6px 11px; border-radius: 10px; border: 1px solid rgba(251, 191, 36, 0.55); background: rgba(251, 191, 36, 0.16); color: #fde68a; font-size: 11px; font-weight: 800; cursor: pointer; }
    .j-stats { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 10px; border-radius: 12px; background: rgba(15, 23, 42, 0.85); border: 1px solid #1E293B; font-size: 11px; color: #cbd5e1; font-weight: 700; }
    .j-stats span { padding: 2px 7px; border-radius: 999px; background: rgba(255, 255, 255, 0.05); }
    .j-spot-tabs { display: flex; flex-wrap: wrap; gap: 5px; }
    .j-stab { padding: 5px 9px; border-radius: 999px; border: 1px solid #334155; background: #0B1120; color: #94A3B8; font-size: 11px; font-weight: 700; cursor: pointer; }
    .j-stab.active { border-color: #38BDF8; background: rgba(56, 189, 248, 0.2); color: #F0F9FF; }
    .c-grid { display: grid; grid-template-columns: 1fr; gap: 10px; }
    @media (min-width: 600px) { .c-grid { grid-template-columns: 1fr 1fr; } }
    .c-card { background: rgba(15, 23, 42, 0.88); border: 1px solid #1E293B; border-radius: 16px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
    .c-card.discovered { border-color: rgba(16, 185, 129, 0.45); }
    .c-card.mastered { border-color: rgba(251, 191, 36, 0.75); box-shadow: 0 0 18px rgba(251, 191, 36, 0.14); }
    .c-card.legend-card { border-color: rgba(251, 191, 36, 0.45); background: linear-gradient(180deg, rgba(30, 27, 46, 0.92), rgba(15, 23, 42, 0.92)); }
    .c-card.ready { background: rgba(6, 40, 37, 0.65); border-color: rgba(244, 199, 106, 0.6); }
    .c-card-body { display: flex; flex-direction: column; gap: 6px; }
    .c-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .c-badges { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
    .k-pill { font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 999px; border: 1px solid; background: rgba(15, 23, 42, 0.85); }
    .c-emoji { font-size: 24px; }
    .c-emoji.silhouette { filter: brightness(0) opacity(0.55); }
    .c-rarity { font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: #1E293B; color: #CBD5E1; }
    .c-name { margin: 0; font-size: 13.5px; font-weight: 800; color: #FFFFFF; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .master-badge { font-size: 10px; padding: 1px 6px; border-radius: 999px; background: rgba(251, 191, 36, 0.2); color: #FDE047; }
    .c-desc { margin: 0; font-size: 11px; color: #CBD5E1; line-height: 1.45; }
    .muted { color: #64748B; }
    .c-done { text-align: center; font-size: 11px; font-weight: 700; color: #6EE7B7; padding: 6px; border-radius: 10px; background: rgba(16, 185, 129, 0.12); }
    .c-done.gold { color: #FDE047; background: rgba(251, 191, 36, 0.16); border: 1px solid rgba(251, 191, 36, 0.35); }
    .c-btn { width: 100%; padding: 8px; border-radius: 10px; border: none; background: #F4C76A; color: #062825; font-size: 11.5px; font-weight: 800; cursor: pointer; }
    .c-hint { margin: 0; font-size: 10.5px; color: #94A3B8; background: #0B1120; border: 1px solid #1E293B; border-radius: 10px; padding: 6px 9px; line-height: 1.45; }
    .c-hint.full { color: #CBD5E1; border-color: rgba(56, 189, 248, 0.28); }
    .c-hint.mystery { color: #FDE68A; border-color: rgba(251, 191, 36, 0.45); background: rgba(251, 191, 36, 0.08); }
    .v-row { display: flex; gap: 4px; margin: 4px 0 6px; }
    .v-chip { width: 22px; height: 22px; border-radius: 99px; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; border: 1px solid #ffffff1a; background: #0f172a80; opacity: 0.3; filter: grayscale(1); }
    .v-chip.got { opacity: 1; filter: none; background: #1e293b; }
  `]
})
export class WorldCollectionsComponent {
  readonly fishing = inject(FishingService);
  readonly journal = inject(FishJournalService);
  readonly subTab = signal<'flora' | 'fish'>('flora');
  readonly spotFilter = signal<FishFilterTab>('all');

  readonly rarityMeta = RARITY_META;
  readonly variants = FISH_VARIANTS;
  readonly variantOrder: FishVariantId[] = ['moonlit', 'starfall', 'rainblessed', 'sunset', 'festival'];
  readonly knowledgeMeta = KNOWLEDGE_LEVEL_META;
  readonly pityThreshold = PITY_THRESHOLD;

  readonly spotTabs: Array<{ id: FishFilterTab; label: string }> = [
    { id: 'all', label: `ทั้งหมด (${FISH_CATALOG.length})` },
    { id: 'harbor', label: 'ท่าเรือ' },
    { id: 'lake', label: 'ทะเลสาบ' },
    { id: 'river', label: 'แม่น้ำ' },
    { id: 'waterfall', label: 'น้ำตก' },
    { id: 'deepsea', label: 'ทะเลลึก' },
    { id: 'legendary', label: `👑 ตำนาน (${FISH_CATALOG.filter((f) => f.rarity === 'legendary').length})` }
  ];

  readonly filteredFish = computed<FishSpeciesConfig[]>(() => {
    const f = this.spotFilter();
    if (f === 'all') return FISH_CATALOG;
    if (f === 'legendary') return FISH_CATALOG.filter((sp) => sp.rarity === 'legendary');
    return FISH_CATALOG.filter((sp) => (sp.spots as string[]).includes(f));
  });

  @Input({ required: true }) collectibles: WorldCollectible[] = [];
  @Input() busyCode: string | null = null;
  @Output() discover = new EventEmitter<string>();

  discoveredCount(): number {
    return this.collectibles.filter((c) => c.isDiscovered).length;
  }

  spotNames(ids: string[]): string {
    return ids.map((id) => FISHING_SPOTS.find((s) => s.id === id)?.nameTh ?? id).join(', ');
  }

  timeNames(bands: string[]): string {
    if (bands.length >= 4) return 'ตลอด 24 ชม.';
    return bands.map((b) => TIME_BAND_LABELS[b as keyof typeof TIME_BAND_LABELS] ?? b).join(', ');
  }

  formatWindow(w: [number, number]): string {
    return formatHourWindow(w);
  }

  weatherInfo(fish: FishSpeciesConfig): string {
    if (fish.requiredWeather) return `เฉพาะ ${WEATHER_LABELS[fish.requiredWeather]}`;
    const best = (Object.entries(fish.weatherMult) as Array<[keyof typeof WEATHER_LABELS, number]>)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => WEATHER_LABELS[k]);
    return best.length < 3 ? `เฉพาะ ${best.join(', ')}` : best.join(', ');
  }

  baitNames(ids: string[]): string {
    return ids.map((id) => BAIT_CATALOG.find((b) => b.id === id)?.nameTh ?? id).join(', ');
  }

  formatSize(fish: FishSpeciesConfig, sizeCm: number): string {
    return formatSizeDisplay(fish, sizeCm, this.journal.hasRuler());
  }

  rarityIcon(cat: string): string {
    switch (cat) {
      case 'flora': return '🌿';
      case 'mineral': return '💎';
      case 'treasure': return '🌰';
      case 'legendary': return '🔮';
      default: return '🧭';
    }
  }
}
