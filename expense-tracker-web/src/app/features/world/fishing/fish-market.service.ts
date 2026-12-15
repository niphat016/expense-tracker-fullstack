import { Injectable, inject, signal } from '@angular/core';
import {
  FISH_CATALOG,
  FishSpeciesConfig,
  MARKET_PRICE_PER_KG,
  computeFreshnessMultiplier
} from './fishing.config';
import { IslandCalendarService } from '../events/island-calendar.service';
import { FishInventoryService, InventoryFishItem } from './fish-inventory.service';

export interface MarketPriceQuote {
  species: FishSpeciesConfig;
  basePerKg: number;
  demandIndex: number; // 0.70 - 1.30
  todayPricePerKg: number;
  trend: 'up' | 'down' | 'flat';
}

@Injectable({ providedIn: 'root' })
export class FishMarketService {
  private readonly islandCal = inject(IslandCalendarService);
  private readonly inv = inject(FishInventoryService);

  private storageKey = 'spendly_fish_market_v1_guest';
  private soldTodayBySpecies: Record<string, number> = {};
  private lastIslandDay = -1;

  readonly devDemandOverride = signal<Record<string, number>>({});

  initForUser(userId: number): void {
    this.storageKey = `spendly_fish_market_v1_${userId || 'guest'}`;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const p = JSON.parse(raw) as { lastIslandDay?: number; soldTodayBySpecies?: Record<string, number> };
        this.lastIslandDay = p.lastIslandDay ?? -1;
        this.soldTodayBySpecies = p.soldTodayBySpecies ?? {};
      }
    } catch {}
    this.syncIslandDay();
  }

  private save(): void {
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({ lastIslandDay: this.lastIslandDay, soldTodayBySpecies: this.soldTodayBySpecies })
      );
    } catch {}
  }

  private syncIslandDay(): number {
    const isl = this.islandCal.getIslandDate(new Date(this.inv.nowMs()));
    if (isl.totalIslandDays !== this.lastIslandDay) {
      this.lastIslandDay = isl.totalIslandDays;
      this.soldTodayBySpecies = {};
      this.save();
    }
    return isl.totalIslandDays;
  }

  /** Deterministic demand index (0.70 - 1.30) per species per Island Day */
  getDemandIndex(speciesId: string, islandDayOffset = 0): number {
    const ov = this.devDemandOverride()[speciesId];
    if (ov !== undefined && islandDayOffset === 0) return ov;
    const day = this.syncIslandDay() + islandDayOffset;
    let hash = 0;
    for (let i = 0; i < speciesId.length; i++) hash = (hash * 31 + speciesId.charCodeAt(i)) | 0;
    const s = Math.abs(Math.sin((day * 17.31 + hash * 0.13) * 12.9898) * 43758.5453) % 1;
    return Math.round((0.7 + s * 0.6) * 100) / 100;
  }

  getQuoteForSpecies(speciesId: string): MarketPriceQuote | null {
    const sp = FISH_CATALOG.find((f) => f.id === speciesId);
    if (!sp) return null;
    const basePerKg = MARKET_PRICE_PER_KG[sp.rarity];
    const dNow = this.getDemandIndex(speciesId, 0);
    const dPrev = this.getDemandIndex(speciesId, -1);
    const trend: 'up' | 'down' | 'flat' = dNow > dPrev + 0.04 ? 'up' : dNow < dPrev - 0.04 ? 'down' : 'flat';
    return {
      species: sp,
      basePerKg,
      demandIndex: dNow,
      todayPricePerKg: Math.max(5, Math.round(basePerKg * dNow)),
      trend
    };
  }

  getAllQuotes(): MarketPriceQuote[] {
    return FISH_CATALOG.map((sp) => this.getQuoteForSpecies(sp.id)!).filter(Boolean);
  }

  /** Wholesale sell price for an inventory fish (includes freshness, demand, trophy x2, repeat-sell -8% down to 50%) */
  estimateWholesalePrice(item: InventoryFishItem, repeatOffset = 0): number {
    this.syncIslandDay();
    const quote = this.getQuoteForSpecies(item.speciesId);
    if (!quote) return 10;
    const freshPct = this.inv.getFreshnessPct(item);
    const freshMult = computeFreshnessMultiplier(freshPct);
    const soldCount = (this.soldTodayBySpecies[item.speciesId] ?? 0) + repeatOffset;
    const repeatMult = Math.max(0.5, 1 - soldCount * 0.08);
    const trophyMult = item.isTrophy ? 2.0 : 1.0;
    return Math.max(4, Math.round(item.weightKg * quote.todayPricePerKg * freshMult * repeatMult * trophyMult));
  }

  sellItem(uid: string, addCoins: (amt: number) => void): number {
    const item = this.inv.items().find((i) => i.uid === uid);
    if (!item) return 0;
    const price = this.estimateWholesalePrice(item);
    this.inv.removeItem(uid);
    this.soldTodayBySpecies[item.speciesId] = (this.soldTodayBySpecies[item.speciesId] ?? 0) + 1;
    this.save();
    addCoins(price);
    return price;
  }

  sellAllUnlocked(addCoins: (amt: number) => void): { soldCount: number; skippedLocked: number; totalCoins: number } {
    this.syncIslandDay();
    const list = [...this.inv.items()];
    let soldCount = 0;
    let skippedLocked = 0;
    let totalCoins = 0;
    for (const item of list) {
      if (item.lockedForKeep || item.boundOrderId) {
        skippedLocked++;
        continue;
      }
      const price = this.estimateWholesalePrice(item);
      this.inv.removeItem(item.uid);
      this.soldTodayBySpecies[item.speciesId] = (this.soldTodayBySpecies[item.speciesId] ?? 0) + 1;
      totalCoins += price;
      soldCount++;
    }
    if (soldCount > 0) {
      this.save();
      addCoins(totalCoins);
    }
    return { soldCount, skippedLocked, totalCoins };
  }
}
