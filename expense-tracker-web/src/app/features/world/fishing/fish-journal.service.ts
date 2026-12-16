import { Injectable, computed, signal } from '@angular/core';
import {
  ActiveFishingSpotId,
  BaitId,
  FISH_CATALOG,
  FishSpeciesConfig,
  FishingSpotId,
  KnowledgeLevel,
  ROD_TIERS,
  RodTier,
  SHOP_GUIDES,
  SHOP_TOOLS,
  ShopToolId,
  WorldTimeBand,
  WorldWeatherKind
} from './fishing.config';
import { FishVariantId } from './fishing-events.config';

export interface FishCatchLog {
  timestampUtc: string;
  hour: number;
  timeBand: WorldTimeBand;
  weather: WorldWeatherKind;
  spot: FishingSpotId;
  bait: BaitId;
  sizeCm: number;
  isTrophy: boolean;
}

export interface FishJournalEntry {
  speciesId: string;
  caughtCount: number;
  maxSizeCm: number;
  minSizeCm: number;
  trophyCount: number;
  firstCaughtAtUtc: string;
  logs: FishCatchLog[];
  variantsCaught?: FishVariantId[];
}

export interface FishBagItem {
  uid: string;
  speciesId: string;
  nameTh: string;
  sizeCm: number;
  price: number;
  isTrophy: boolean;
  rarity: FishSpeciesConfig['rarity'];
  caughtAtUtc: string;
}

export interface PersistedJournalState {
  entries: Record<string, FishJournalEntry>;
  ownedGuides: FishingSpotId[];
  ownedTools: ShopToolId[];
  rodTier: RodTier;
  dryStreak: number;
  bag: FishBagItem[];
}

function defaultJournalState(): PersistedJournalState {
  return {
    entries: {},
    ownedGuides: [],
    ownedTools: [],
    rodTier: 1,
    dryStreak: 0,
    bag: []
  };
}

@Injectable({ providedIn: 'root' })
export class FishJournalService {
  private storageKey = 'spendly_fish_journal_v1_guest';

  readonly state = signal<PersistedJournalState>(defaultJournalState());

  readonly hasRuler = computed(() => this.state().ownedTools.includes('ruler'));
  readonly hasWatch = computed(() => this.state().ownedTools.includes('watch'));
  readonly hasMagnifier = computed(() => this.state().ownedTools.includes('magnifier'));
  readonly hasMysteryTome = computed(() => this.state().ownedTools.includes('mystery_tome'));
  readonly rodTier = computed<RodTier>(() => this.state().rodTier);
  readonly dryStreak = computed(() => this.state().dryStreak);
  readonly bag = computed(() => this.state().bag);

  readonly bagTotalValue = computed(() =>
    this.state().bag.reduce((sum, item) => sum + item.price, 0)
  );

  readonly discoveredCount = computed(() => {
    const entries = this.state().entries;
    return FISH_CATALOG.filter((f) => (entries[f.id]?.caughtCount ?? 0) > 0).length;
  });

  readonly totalSpeciesCount = FISH_CATALOG.length;

  readonly totalCaughtCount = computed(() =>
    Object.values(this.state().entries).reduce((sum, e) => sum + e.caughtCount, 0)
  );

  readonly masteredCount = computed(() =>
    FISH_CATALOG.filter((f) => this.getKnowledgeLevel(f) >= 4).length
  );

  readonly trophyCount = computed(() =>
    Object.values(this.state().entries).reduce((sum, e) => sum + (e.trophyCount ?? 0), 0)
  );

  readonly totalVariantsDiscovered = computed(() =>
    Object.values(this.state().entries).reduce((sum, e) => sum + (e.variantsCaught?.length ?? 0), 0)
  );

  initForUser(userId: number, legacyDex?: Record<string, { caughtCount: number; maxSizeCm: number; firstCaughtAtUtc: string }>): void {
    this.storageKey = `spendly_fish_journal_v1_${userId || 'guest'}`;
    this.loadFromStorage();

    // Safely migrate any Phase 1 dex entries without overwriting newer Phase 2 records
    if (legacyDex && Object.keys(legacyDex).length > 0) {
      const cur = this.state();
      let changed = false;
      const entries = { ...cur.entries };
      for (const [id, old] of Object.entries(legacyDex)) {
        if (!entries[id] && old.caughtCount > 0) {
          entries[id] = {
            speciesId: id,
            caughtCount: old.caughtCount,
            maxSizeCm: old.maxSizeCm,
            minSizeCm: old.maxSizeCm,
            trophyCount: 0,
            firstCaughtAtUtc: old.firstCaughtAtUtc,
            logs: []
          };
          changed = true;
        }
      }
      if (changed) {
        this.state.set({ ...cur, entries });
        this.saveToStorage();
      }
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedJournalState>;
        const def = defaultJournalState();
        this.state.set({
          ...def,
          ...parsed,
          entries: parsed.entries ?? {},
          ownedGuides: Array.isArray(parsed.ownedGuides) ? parsed.ownedGuides : [],
          ownedTools: Array.isArray(parsed.ownedTools) ? parsed.ownedTools : [],
          rodTier: ([1, 2, 3, 4, 5].includes(parsed.rodTier as number) ? (parsed.rodTier as RodTier) : 1),
          dryStreak: typeof parsed.dryStreak === 'number' ? parsed.dryStreak : 0,
          bag: Array.isArray(parsed.bag) ? parsed.bag : []
        });
        return;
      }
    } catch {
      // ignore storage errors
    }
    this.state.set(defaultJournalState());
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state()));
    } catch {
      // ignore quota errors
    }
  }

  getEntry(speciesId: string): FishJournalEntry | null {
    return this.state().entries[speciesId] ?? null;
  }

  hasGuide(spotId: FishingSpotId): boolean {
    return this.state().ownedGuides.includes(spotId);
  }

  hasTool(toolId: ShopToolId): boolean {
    return this.state().ownedTools.includes(toolId);
  }

  /**
   * Compute knowledge level (0..4) for a species:
   * - 4 (เชี่ยวชาญ): caught >= 25
   * - 3 (รู้ครบ): caught >= 10 OR (non-legendary AND owns guide for any spot of this species)
   * - 2 (รู้บางส่วน): caught >= 3
   * - 1 (พบแล้ว): caught >= 1
   * - 0 (ไม่รู้จัก): caught === 0 (and no guide)
   * Note: Legendary fish are NEVER revealed by spot guides!
   */
  getKnowledgeLevel(species: FishSpeciesConfig): KnowledgeLevel {
    const entry = this.state().entries[species.id];
    const count = entry?.caughtCount ?? 0;

    if (count >= 25) return 4;
    if (count >= 10) return 3;

    if (species.rarity !== 'legendary') {
      const guides = this.state().ownedGuides;
      if (species.spots.some((s) => guides.includes(s))) {
        return 3;
      }
    }

    if (count >= 3) return 2;
    if (count >= 1) return 1;
    return 0;
  }

  recordCatch(params: {
    species: FishSpeciesConfig;
    sizeCm: number;
    price: number;
    isTrophy: boolean;
    hour: number;
    timeBand: WorldTimeBand;
    weather: WorldWeatherKind;
    spot: FishingSpotId;
    bait: BaitId;
    variant?: FishVariantId;
  }): {
    isNewSpecies: boolean;
    isNewRecord: boolean;
    prevLevel: KnowledgeLevel;
    newLevel: KnowledgeLevel;
  } {
    const prevLevel = this.getKnowledgeLevel(params.species);
    const cur = this.state();
    const prev = cur.entries[params.species.id];
    const nowUtc = new Date().toISOString();
    const isNewSpecies = !prev || prev.caughtCount === 0;
    const isNewRecord = !!prev && params.sizeCm > prev.maxSizeCm;

    const newLog: FishCatchLog = {
      timestampUtc: nowUtc,
      hour: params.hour,
      timeBand: params.timeBand,
      weather: params.weather,
      spot: params.spot,
      bait: params.bait,
      sizeCm: params.sizeCm,
      isTrophy: params.isTrophy
    };

    const prevVariants = prev?.variantsCaught ?? [];
    const nextVariants =
      params.variant && !prevVariants.includes(params.variant)
        ? [...prevVariants, params.variant]
        : prevVariants;

    const nextEntry: FishJournalEntry = prev
      ? {
          ...prev,
          caughtCount: prev.caughtCount + 1,
          maxSizeCm: Math.max(prev.maxSizeCm, params.sizeCm),
          minSizeCm: Math.min(prev.minSizeCm || params.sizeCm, params.sizeCm),
          trophyCount: (prev.trophyCount ?? 0) + (params.isTrophy ? 1 : 0),
          logs: [newLog, ...(prev.logs ?? [])].slice(0, 30),
          variantsCaught: nextVariants
        }
      : {
          speciesId: params.species.id,
          caughtCount: 1,
          maxSizeCm: params.sizeCm,
          minSizeCm: params.sizeCm,
          trophyCount: params.isTrophy ? 1 : 0,
          firstCaughtAtUtc: nowUtc,
          logs: [newLog],
          variantsCaught: nextVariants
        };

    const isRarePlus =
      params.species.rarity === 'rare' ||
      params.species.rarity === 'epic' ||
      params.species.rarity === 'legendary';
    const nextDryStreak = isRarePlus ? 0 : cur.dryStreak + 1;

    const bagItem: FishBagItem = {
      uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      speciesId: params.species.id,
      nameTh: params.species.nameTh,
      sizeCm: params.sizeCm,
      price: params.price,
      isTrophy: params.isTrophy,
      rarity: params.species.rarity,
      caughtAtUtc: nowUtc
    };

    this.state.set({
      ...cur,
      entries: { ...cur.entries, [params.species.id]: nextEntry },
      dryStreak: nextDryStreak,
      bag: [bagItem, ...cur.bag].slice(0, 200)
    });
    this.saveToStorage();

    const newLevel = this.getKnowledgeLevel(params.species);
    return { isNewSpecies, isNewRecord, prevLevel, newLevel };
  }

  buyGuide(spotId: FishingSpotId, trySpendCoins: (amount: number) => boolean): boolean {
    if (this.hasGuide(spotId)) return false;
    const item = SHOP_GUIDES.find((g) => g.spotId === spotId);
    if (!item) return false;
    if (!trySpendCoins(item.price)) return false;

    const cur = this.state();
    this.state.set({ ...cur, ownedGuides: [...cur.ownedGuides, spotId] });
    this.saveToStorage();
    return true;
  }

  buyTool(toolId: ShopToolId, trySpendCoins: (amount: number) => boolean): boolean {
    if (this.hasTool(toolId)) return false;
    const item = SHOP_TOOLS.find((t) => t.id === toolId);
    if (!item) return false;
    if (!trySpendCoins(item.price)) return false;

    const cur = this.state();
    this.state.set({ ...cur, ownedTools: [...cur.ownedTools, toolId] });
    this.saveToStorage();
    return true;
  }

  upgradeRod(targetTier: RodTier, currentRank: number, trySpendCoins: (amount: number) => boolean): boolean {
    const cur = this.state();
    if (cur.rodTier >= targetTier) return false;
    if (targetTier > cur.rodTier + 1) return false;
    const cfg = ROD_TIERS.find((r) => r.tier === targetTier);
    if (!cfg || currentRank < cfg.requiredRank) return false;
    if (!trySpendCoins(cfg.price)) return false;

    this.state.set({ ...cur, rodTier: targetTier });
    this.saveToStorage();
    return true;
  }

  sellBagItem(uid: string, addCoins: (amount: number) => void): number {
    const cur = this.state();
    const target = cur.bag.find((b) => b.uid === uid);
    if (!target) return 0;
    this.state.set({ ...cur, bag: cur.bag.filter((b) => b.uid !== uid) });
    this.saveToStorage();
    addCoins(target.price);
    return target.price;
  }

  sellAllBag(addCoins: (amount: number) => void): { count: number; totalCoins: number } {
    const cur = this.state();
    if (cur.bag.length === 0) return { count: 0, totalCoins: 0 };
    const totalCoins = cur.bag.reduce((sum, b) => sum + b.price, 0);
    const count = cur.bag.length;
    this.state.set({ ...cur, bag: [] });
    this.saveToStorage();
    addCoins(totalCoins);
    return { count, totalCoins };
  }

  /** Dev tool: reset journal, shop purchases, rod tier, and bag */
  resetJournal(): void {
    this.state.set(defaultJournalState());
    this.saveToStorage();
  }

  /** Dev tool: set dryStreak directly for pity testing */
  devSetDryStreak(streak: number): void {
    const cur = this.state();
    this.state.set({ ...cur, dryStreak: Math.max(0, Math.floor(streak)) });
    this.saveToStorage();
  }
}
