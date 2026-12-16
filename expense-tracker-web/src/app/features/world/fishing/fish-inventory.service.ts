import { Injectable, computed, signal } from '@angular/core';
import {
  BAG_TIERS,
  BagTierConfig,
  BagTierId,
  FishRarity,
  FishSpeciesConfig,
  computeFishWeightKg
} from './fishing.config';
import { FishVariantId } from './fishing-events.config';

export interface InventoryFishItem {
  uid: string;
  speciesId: string;
  nameTh: string;
  rarity: FishRarity;
  variant?: FishVariantId;
  sizeCm: number;
  weightKg: number;
  isTrophy: boolean;
  caughtAtMs: number;
  lockedForKeep?: boolean;
  boundOrderId?: string;
}

export interface PersistedInventoryState {
  bagTier: BagTierId;
  items: InventoryFishItem[];
  iceBoostUntilMs: number;
}

function defaultInventory(): PersistedInventoryState {
  return {
    bagTier: 'cloth',
    items: [],
    iceBoostUntilMs: 0
  };
}

@Injectable({ providedIn: 'root' })
export class FishInventoryService {
  private storageKey = 'spendly_fish_inv_v1_guest';

  readonly state = signal<PersistedInventoryState>(defaultInventory());
  readonly devTimeShiftHours = signal<number>(0);

  readonly bagConfig = computed<BagTierConfig>(
    () => BAG_TIERS.find((b) => b.id === this.state().bagTier) ?? BAG_TIERS[0]
  );

  readonly items = computed<InventoryFishItem[]>(() => this.state().items);

  readonly currentWeightKg = computed<number>(() =>
    Math.round(this.state().items.reduce((sum, i) => sum + i.weightKg, 0) * 100) / 100
  );

  readonly isOverweight = computed<boolean>(
    () => this.currentWeightKg() > this.bagConfig().maxWeightKg * 0.85
  );

  readonly walkSpeedMultiplier = computed<number>(() => (this.isOverweight() ? 0.9 : 1.0));

  readonly hasLowFreshnessWarning = computed<boolean>(() =>
    this.state().items.some((item) => this.getFreshnessPct(item) < 40)
  );

  initForUser(userId: number): void {
    this.storageKey = `spendly_fish_inv_v1_${userId || 'guest'}`;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const p = JSON.parse(raw) as Partial<PersistedInventoryState>;
        this.state.set({
          bagTier: p.bagTier ?? 'cloth',
          items: Array.isArray(p.items) ? p.items : [],
          iceBoostUntilMs: typeof p.iceBoostUntilMs === 'number' ? p.iceBoostUntilMs : 0
        });
        return;
      }
    } catch {}
    this.state.set(defaultInventory());
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state()));
    } catch {}
  }

  nowMs(): number {
    return Date.now() + this.devTimeShiftHours() * 3600 * 1000;
  }

  getFreshnessPct(item: InventoryFishItem, customDecayPerHour?: number, atMs = this.nowMs()): number {
    const elapsedHrs = Math.max(0, (atMs - item.caughtAtMs) / (3600 * 1000));
    const baseDecay = customDecayPerHour ?? this.bagConfig().freshnessDecayPerHour;
    const iceFactor =
      customDecayPerHour === undefined && this.state().bagTier === 'cooler' && atMs < this.state().iceBoostUntilMs
        ? 0.5
        : 1.0;
    const pct = 100 - elapsedHrs * baseDecay * iceFactor;
    return Math.max(0, Math.min(100, Math.round(pct)));
  }

  canFit(weightKg: number): boolean {
    const cfg = this.bagConfig();
    if (this.state().items.length >= cfg.maxSlots) return false;
    if (this.currentWeightKg() + weightKg > cfg.maxWeightKg + 0.001) return false;
    return true;
  }

  addCaughtFish(
    species: FishSpeciesConfig,
    sizeCm: number,
    isTrophy: boolean,
    caughtAtMs = this.nowMs(),
    variant?: FishVariantId
  ): InventoryFishItem {
    const weightKg = computeFishWeightKg(species.id, sizeCm);
    const item: InventoryFishItem = {
      uid: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      speciesId: species.id,
      nameTh: species.nameTh,
      rarity: species.rarity,
      variant,
      sizeCm,
      weightKg,
      isTrophy,
      caughtAtMs
    };
    const cur = this.state();
    this.state.set({ ...cur, items: [item, ...cur.items] });
    this.save();
    return item;
  }

  removeItem(uid: string): InventoryFishItem | null {
    const cur = this.state();
    const found = cur.items.find((i) => i.uid === uid) ?? null;
    if (!found) return null;
    this.state.set({ ...cur, items: cur.items.filter((i) => i.uid !== uid) });
    this.save();
    return found;
  }

  /** Safely restores a fish back into the bag (e.g. returned from Aquarium Hall), avoiding duplicate UIDs */
  restoreItem(item: InventoryFishItem): boolean {
    const cur = this.state();
    if (cur.items.some((i) => i.uid === item.uid)) return false;
    if (!this.canFit(item.weightKg)) return false;
    this.state.set({ ...cur, items: [item, ...cur.items] });
    this.save();
    return true;
  }

  toggleLock(uid: string): void {
    const cur = this.state();
    this.state.set({
      ...cur,
      items: cur.items.map((i) => (i.uid === uid ? { ...i, lockedForKeep: !i.lockedForKeep } : i))
    });
    this.save();
  }

  upgradeBag(tier: BagTierId, currentRank: number, trySpend: (amt: number) => boolean): boolean {
    const cfg = BAG_TIERS.find((b) => b.id === tier);
    if (!cfg || currentRank < cfg.requiredRank) return false;
    if (!trySpend(cfg.price)) return false;
    this.state.set({ ...this.state(), bagTier: tier });
    this.save();
    return true;
  }

  buyIceCube(trySpend: (amt: number) => boolean): boolean {
    if (!trySpend(15)) return false;
    this.state.set({ ...this.state(), iceBoostUntilMs: this.nowMs() + 8 * 3600 * 1000 });
    this.save();
    return true;
  }
}
