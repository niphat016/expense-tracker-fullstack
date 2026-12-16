import { Injectable, computed, inject, signal } from '@angular/core';
import { FISH_CATALOG, FishRarity, FishSpeciesConfig } from './fishing.config';
import { FishInventoryService, InventoryFishItem } from './fish-inventory.service';
import { FishJournalService } from './fish-journal.service';
import { AnglerRankService } from './angler-rank.service';
import { WorldSfxService } from '../services/world-sfx.service';

export type AquariumDecorId =
  | 'coral-rocks'
  | 'seaweed-grove'
  | 'sunken-chest'
  | 'sunken-barrel'
  | 'fountain-arch'
  | 'gallery-lanterns';

export interface AquariumDecorConfig {
  id: AquariumDecorId;
  nameTh: string;
  icon: string;
  descriptionTh: string;
  modelFiles: string[];
  defaultUnlocked?: boolean;
  unlockHintTh: string;
}

export interface AquariumMilestoneConfig {
  id: string;
  titleTh: string;
  descriptionTh: string;
  icon: string;
  target: number;
  kind: 'discovered_species' | 'displayed_count' | 'rare_displayed' | 'trophy_displayed';
  rewardTitleTh?: string;
  rewardDecorId?: AquariumDecorId;
  rewardAnglerXp: number;
}

export interface AquariumDisplayFish {
  fish: InventoryFishItem;
  placedAtMs: number;
  tankLane: number; // 0..2 depth lane inside tank
}

export interface PersistedAquariumState {
  displayed: AquariumDisplayFish[];
  unlockedDecors: AquariumDecorId[];
  activeDecors: AquariumDecorId[];
  claimedMilestones: string[];
  activeTitleTh: string;
  maxCapacity: number;
}

export const AQUARIUM_DECORS: AquariumDecorConfig[] = [
  {
    id: 'coral-rocks',
    nameTh: 'โขดหินปะการังน้ำลึก',
    icon: '🪨',
    descriptionTh: 'โขดหินสไตล์ Low Poly วางจัดมุมธรรมชาติบนพื้นทรายตู้ปลา',
    modelFiles: ['nature-quaternius/rock-a.glb', 'nature-quaternius/rock-b.glb', 'nature-quaternius/rock-c.glb'],
    defaultUnlocked: true,
    unlockHintTh: 'ปลดล็อกเริ่มต้น'
  },
  {
    id: 'seaweed-grove',
    nameTh: 'กอสาหร่ายมรกต',
    icon: '🌿',
    descriptionTh: 'พุ่มไม้น้ำและหญ้าทะเลเพิ่มความสดชื่นให้ตู้ปลา',
    modelFiles: ['nature-quaternius/bush.glb', 'nature-quaternius/grass-small.glb'],
    defaultUnlocked: true,
    unlockHintTh: 'ปลดล็อกเริ่มต้น'
  },
  {
    id: 'sunken-chest',
    nameTh: 'หีบสมบัติเรืออับปาง',
    icon: '🧰',
    descriptionTh: 'หีบสมบัติโจรสลัดจมใต้ทรายเพิ่มเสน่ห์แนวผจญภัย',
    modelFiles: ['kenney-pirate/chest.glb'],
    unlockHintTh: 'ปลดล็อกจากเป้าหมาย: จัดแสดงปลาครบ 3 ตัว'
  },
  {
    id: 'sunken-barrel',
    nameTh: 'ถังไม้เรือโบราณ',
    icon: '🛢️',
    descriptionTh: 'ถังไม้เก่าจากเรือเดินสมุทร วางตกแต่งมุมซ้ายตู้',
    modelFiles: ['kenney-pirate/barrel.glb'],
    unlockHintTh: 'ปลดล็อกจากเป้าหมาย: ค้นพบปลาครบ 5 ชนิด'
  },
  {
    id: 'fountain-arch',
    nameTh: 'แท่นน้ำพุโบราณกลางตู้',
    icon: '⛲',
    descriptionTh: 'ประติมากรรมหินกลางตู้ปลา สัญลักษณ์ของนักสะสมปลาหายาก',
    modelFiles: ['kenney-fantasy/fountain-round.glb'],
    unlockHintTh: 'ปลดล็อกจากเป้าหมาย: จัดแสดงปลาระดับหายากขึ้นไป 1 ตัว'
  },
  {
    id: 'gallery-lanterns',
    nameTh: 'โคมไฟและธงเกียรติยศ',
    icon: '🏮',
    descriptionTh: 'ประดับโคมไฟอุ่นและธงมรกตขนาบสองข้างตู้พิพิธภัณฑ์',
    modelFiles: ['kenney-fantasy/lantern.glb', 'kenney-fantasy/banner-green.glb'],
    unlockHintTh: 'ปลดล็อกจากเป้าหมาย: จัดแสดงปลาสถิติ Trophy หรือค้นพบ 12 ชนิด'
  }
];

export const AQUARIUM_MILESTONES: AquariumMilestoneConfig[] = [
  {
    id: 'aq_display_1',
    titleTh: 'เปิดม่านพิพิธภัณฑ์',
    descriptionTh: 'นำปลาจากกระเป๋ามาจัดแสดงในตู้ปลาอย่างน้อย 1 ตัว',
    icon: '🐟',
    target: 1,
    kind: 'displayed_count',
    rewardTitleTh: 'ผู้ดูแลตู้ปลามือใหม่',
    rewardAnglerXp: 15
  },
  {
    id: 'aq_display_3',
    titleTh: 'ฝูงปลาแห่งมรกต',
    descriptionTh: 'จัดแสดงปลาในตู้พร้อมกันครบ 3 ตัว',
    icon: '🧰',
    target: 3,
    kind: 'displayed_count',
    rewardDecorId: 'sunken-chest',
    rewardAnglerXp: 30
  },
  {
    id: 'aq_discover_5',
    titleTh: 'นักสำรวจสายน้ำ',
    descriptionTh: 'ค้นพบปลาในสมุดปลาครบ 5 ชนิด',
    icon: '📖',
    target: 5,
    kind: 'discovered_species',
    rewardDecorId: 'sunken-barrel',
    rewardTitleTh: 'นักสำรวจสายน้ำ',
    rewardAnglerXp: 40
  },
  {
    id: 'aq_rare_1',
    titleTh: 'อัญมณีแห่งผืนน้ำ',
    descriptionTh: 'จัดแสดงปลาระดับ หายาก / เอพิก / ตำนาน ในตู้อย่างน้อย 1 ตัว',
    icon: '💎',
    target: 1,
    kind: 'rare_displayed',
    rewardDecorId: 'fountain-arch',
    rewardTitleTh: 'ภัณฑารักษ์ปลาหายาก',
    rewardAnglerXp: 55
  },
  {
    id: 'aq_trophy_1',
    titleTh: 'สถิติระดับตำนาน',
    descriptionTh: 'จัดแสดงปลาขนาด Trophy (สถิติยักษ์) ในตู้อย่างน้อย 1 ตัว',
    icon: '🏆',
    target: 1,
    kind: 'trophy_displayed',
    rewardDecorId: 'gallery-lanterns',
    rewardTitleTh: 'ผู้พิชิตสถิติยักษ์',
    rewardAnglerXp: 65
  },
  {
    id: 'aq_discover_12',
    titleTh: 'หอจดหมายเหตุแห่งท้องทะเล',
    descriptionTh: 'ค้นพบปลาในสมุดปลาครบ 12 ชนิด',
    icon: '👑',
    target: 12,
    kind: 'discovered_species',
    rewardDecorId: 'gallery-lanterns',
    rewardTitleTh: 'ภัณฑารักษ์แห่งท้องทะเล',
    rewardAnglerXp: 100
  }
];

function defaultAquariumState(): PersistedAquariumState {
  return {
    displayed: [],
    unlockedDecors: ['coral-rocks', 'seaweed-grove'],
    activeDecors: ['coral-rocks', 'seaweed-grove'],
    claimedMilestones: [],
    activeTitleTh: 'ผู้เยี่ยมชมพิพิธภัณฑ์',
    maxCapacity: 10
  };
}

/**
 * Manages the Spendly World "Aquarium Hall" (พิพิธภัณฑ์ตู้ปลา).
 * - Persisted per user in localStorage (matching FishInventoryService / FishStallService).
 * - Atomic move between Fish Bag <-> Aquarium Tank so displayed fish cannot be sold or duplicated.
 * - Offline-safe with explicit online/offline signal & idempotent milestone claiming.
 */
@Injectable({ providedIn: 'root' })
export class AquariumService {
  private readonly inv = inject(FishInventoryService);
  private readonly journal = inject(FishJournalService);
  private readonly anglerRank = inject(AnglerRankService);
  private readonly sfx = inject(WorldSfxService);

  private storageKey = 'spendly_aquarium_v1_guest';
  private transferLock = false;

  readonly isOpen = signal<boolean>(false);
  readonly state = signal<PersistedAquariumState>(defaultAquariumState());
  readonly isOffline = signal<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  readonly feedbackMsg = signal<{ kind: 'ok' | 'err'; text: string } | null>(null);
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  readonly displayed = computed<AquariumDisplayFish[]>(() => this.state().displayed);
  readonly displayedCount = computed<number>(() => this.state().displayed.length);
  readonly maxCapacity = computed<number>(() => this.state().maxCapacity);
  readonly unlockedDecors = computed<AquariumDecorId[]>(() => this.state().unlockedDecors);
  readonly activeDecors = computed<AquariumDecorId[]>(() => this.state().activeDecors);
  readonly activeTitleTh = computed<string>(() => this.state().activeTitleTh);

  readonly discoveredSpeciesCount = computed<number>(() => this.journal.discoveredCount());
  readonly totalCatalogCount = FISH_CATALOG.length;

  readonly rareDisplayedCount = computed<number>(
    () =>
      this.state().displayed.filter(
        (d) => d.fish.rarity === 'rare' || d.fish.rarity === 'epic' || d.fish.rarity === 'legendary'
      ).length
  );

  readonly trophyDisplayedCount = computed<number>(
    () => this.state().displayed.filter((d) => d.fish.isTrophy).length
  );

  readonly biggestDisplayed = computed<AquariumDisplayFish | null>(() => {
    const list = this.state().displayed;
    if (!list.length) return null;
    return list.reduce((best, cur) => (cur.fish.sizeCm > best.fish.sizeCm ? cur : best), list[0]);
  });

  readonly claimableMilestoneCount = computed<number>(() => {
    const claimed = new Set(this.state().claimedMilestones);
    return AQUARIUM_MILESTONES.filter((m) => !claimed.has(m.id) && this.getMilestoneProgress(m) >= m.target).length;
  });

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.isOffline.set(false));
      window.addEventListener('offline', () => this.isOffline.set(true));
    }
  }

  initForUser(userId: number): void {
    this.storageKey = `spendly_aquarium_v1_${userId || 'guest'}`;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const p = JSON.parse(raw) as Partial<PersistedAquariumState>;
        const def = defaultAquariumState();
        this.state.set({
          displayed: Array.isArray(p.displayed) ? p.displayed : [],
          unlockedDecors: Array.isArray(p.unlockedDecors) && p.unlockedDecors.length ? p.unlockedDecors : def.unlockedDecors,
          activeDecors: Array.isArray(p.activeDecors) ? p.activeDecors : def.activeDecors,
          claimedMilestones: Array.isArray(p.claimedMilestones) ? p.claimedMilestones : [],
          activeTitleTh: typeof p.activeTitleTh === 'string' && p.activeTitleTh ? p.activeTitleTh : def.activeTitleTh,
          maxCapacity: typeof p.maxCapacity === 'number' && p.maxCapacity >= 6 ? p.maxCapacity : def.maxCapacity
        });
        return;
      }
    } catch {}
    this.state.set(defaultAquariumState());
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state()));
    } catch {}
  }

  private notify(kind: 'ok' | 'err', text: string): void {
    this.feedbackMsg.set({ kind, text });
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => this.feedbackMsg.set(null), 3200);
  }

  openModal(): void {
    this.sfx.playTap();
    this.isOpen.set(true);
  }

  closeModal(): void {
    this.isOpen.set(false);
  }

  getSpecies(speciesId: string): FishSpeciesConfig | undefined {
    return FISH_CATALOG.find((f) => f.id === speciesId);
  }

  /**
   * Maps every species to a verified CC0 GLB whose 3D silhouette matches its 2D icon
   * and faces cleanly along the aquarium swimming axis (no tiny/invisible skeleton issues!).
   */
  getModelUrlForSpecies(speciesId: string): { url: string; preferredClip?: string } {
    const sp = this.getSpecies(speciesId);
    const k = `${speciesId} ${sp?.nameTh ?? ''}`.toLowerCase();
    if (k.includes('crab') || k.includes('ปู') || k.includes('crayfish') || k.includes('กุ้ง')) {
      return { url: '/assets/world/models/animals/crab.glb', preferredClip: 'Walk' };
    }
    if (k.includes('whale') || k.includes('วาฬ')) {
      return { url: '/assets/world/models/sea/whale.glb', preferredClip: 'swim' };
    }
    if (k.includes('shark') || k.includes('ฉลาม') || k.includes('marlin') || k.includes('กระโทง')) {
      return { url: '/assets/world/models/sea/shark.glb' };
    }
    // Tall/round-bodied or ornate-fin species -> fish-b.glb (tall profile matches carp/betta 2D icon!)
    if (
      k.includes('carp') || k.includes('koi') || k.includes('คาร์ป') || k.includes('ตะเพียน') ||
      k.includes('ทับทิม') || k.includes('นิล') || k.includes('ไน') || k.includes('goldfish') ||
      k.includes('ปลาทอง') || k.includes('กระดี่') || k.includes('สลิด') || k.includes('นกแก้ว') ||
      k.includes('การ์ตูน') || k.includes('clown') || k.includes('กัด') || k.includes('betta') ||
      k.includes('จักรพรรดิ') || k.includes('สิงโต') || k.includes('แสงจันทร์') || k.includes('ม้าน้ำ')
    ) {
      return { url: '/assets/world/models/animals/fish-b.glb', preferredClip: 'Swim.001' };
    }
    // Streamlined / elongated species (minnow, danio, loach, catfish, pike, trout, etc.) -> fish-a.glb
    // Guaranteed visible, properly oriented sideways, and matches streamlined 2D silhouettes!
    return { url: '/assets/world/models/animals/fish-a.glb', preferredClip: 'Swim' };
  }

  /** Atomically moves a fish from the Fish Bag into the Aquarium Tank (prevents duplicate or accidental sale) */
  addFishFromBag(uid: string): boolean {
    if (this.transferLock) return false;
    this.transferLock = true;
    try {
      const cur = this.state();
      if (cur.displayed.some((d) => d.fish.uid === uid)) {
        this.notify('err', 'ปลาตัวนี้จัดแสดงอยู่ในตู้แล้ว');
        return false;
      }
      if (cur.displayed.length >= cur.maxCapacity) {
        this.notify('err', `ตู้ปลาเต็มแล้ว (สูงสุด ${cur.maxCapacity} ตัว) นำปลาออกก่อนนะ`);
        return false;
      }
      const removed = this.inv.removeItem(uid);
      if (!removed) {
        this.notify('err', 'ไม่พบปลาตัวนี้ในกระเป๋าแล้ว');
        return false;
      }
      const lane = cur.displayed.length % 3;
      const entry: AquariumDisplayFish = {
        fish: { ...removed, lockedForKeep: true },
        placedAtMs: Date.now(),
        tankLane: lane
      };
      this.state.set({
        ...cur,
        displayed: [entry, ...cur.displayed]
      });
      this.save();
      this.sfx.playTap();
      this.notify('ok', `นำ ${removed.nameTh} (${removed.sizeCm} ซม.) ลงตู้จัดแสดงแล้ว!`);
      return true;
    } finally {
      this.transferLock = false;
    }
  }

  /** Atomically returns a displayed fish back to the Fish Bag (checks bag capacity first) */
  returnFishToBag(uid: string): boolean {
    if (this.transferLock) return false;
    this.transferLock = true;
    try {
      const cur = this.state();
      const target = cur.displayed.find((d) => d.fish.uid === uid);
      if (!target) return false;
      if (!this.inv.canFit(target.fish.weightKg)) {
        this.notify('err', 'กระเป๋าปลาเต็มหรือน้ำหนักเกิน! เคลียร์พื้นที่กระเป๋าก่อนนำปลากลับ');
        return false;
      }
      const restored = this.inv.restoreItem({
        ...target.fish,
        caughtAtMs: this.inv.nowMs() // Kept alive & fresh inside aquarium!
      });
      if (!restored) {
        this.notify('err', 'ไม่สามารถนำปลากลับเข้ากระเป๋าได้');
        return false;
      }
      this.state.set({
        ...cur,
        displayed: cur.displayed.filter((d) => d.fish.uid !== uid)
      });
      this.save();
      this.sfx.playTap();
      this.notify('ok', `นำ ${target.fish.nameTh} กลับเข้ากระเป๋าปลาแล้ว`);
      return true;
    } finally {
      this.transferLock = false;
    }
  }

  toggleDecor(id: AquariumDecorId): void {
    const cur = this.state();
    if (!cur.unlockedDecors.includes(id)) {
      this.notify('err', 'ของตกแต่งนี้ยังไม่ปลดล็อก — ทำเป้าหมายสะสมเพื่อรับฟรี!');
      return;
    }
    const isActive = cur.activeDecors.includes(id);
    const nextActive = isActive
      ? cur.activeDecors.filter((d) => d !== id)
      : [...cur.activeDecors, id];
    this.state.set({ ...cur, activeDecors: nextActive });
    this.save();
    this.sfx.playTap();
  }

  getMilestoneProgress(m: AquariumMilestoneConfig): number {
    switch (m.kind) {
      case 'discovered_species':
        return this.discoveredSpeciesCount();
      case 'displayed_count':
        return this.displayedCount();
      case 'rare_displayed':
        return this.rareDisplayedCount();
      case 'trophy_displayed':
        return this.trophyDisplayedCount();
    }
  }

  isMilestoneClaimed(id: string): boolean {
    return this.state().claimedMilestones.includes(id);
  }

  /** Idempotent milestone claim: unlocks decor/title + awards Angler XP once only */
  claimMilestone(id: string): boolean {
    const m = AQUARIUM_MILESTONES.find((x) => x.id === id);
    if (!m) return false;
    const cur = this.state();
    if (cur.claimedMilestones.includes(id)) return false;
    if (this.getMilestoneProgress(m) < m.target) return false;

    const nextUnlocked = [...cur.unlockedDecors];
    const nextActive = [...cur.activeDecors];
    if (m.rewardDecorId && !nextUnlocked.includes(m.rewardDecorId)) {
      nextUnlocked.push(m.rewardDecorId);
      nextActive.push(m.rewardDecorId);
    }

    this.state.set({
      ...cur,
      claimedMilestones: [...cur.claimedMilestones, id],
      unlockedDecors: nextUnlocked,
      activeDecors: nextActive,
      activeTitleTh: m.rewardTitleTh ?? cur.activeTitleTh
    });
    this.save();

    if (m.rewardAnglerXp > 0) {
      this.anglerRank.awardBonusXp(m.rewardAnglerXp);
    }
    this.sfx.playTap();
    const extras = [
      m.rewardDecorId ? 'ของตกแต่งใหม่' : '',
      m.rewardTitleTh ? `ฉายา "${m.rewardTitleTh}"` : '',
      m.rewardAnglerXp > 0 ? `+${m.rewardAnglerXp} Angler XP` : ''
    ].filter(Boolean);
    this.notify('ok', `รับรางวัลสำเร็จ: ${extras.join(' • ')}`);
    return true;
  }

  getRarityLabel(rarity: FishRarity): string {
    switch (rarity) {
      case 'common': return 'สามัญ';
      case 'uncommon': return 'ไม่ธรรมดา';
      case 'rare': return 'หายาก';
      case 'epic': return 'เอพิก';
      case 'legendary': return 'ตำนาน';
    }
  }
}
