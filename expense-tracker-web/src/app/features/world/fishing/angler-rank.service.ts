import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ANGLER_RANKS,
  ANGLER_XP_CONFIG,
  ActiveFishingSpotId,
  AnglerRank,
  AnglerRankConfig,
  FISHING_SPOTS,
  FISH_CATALOG,
  FishSpeciesConfig,
  FishingSpotConfig,
  FishingSpotId,
  ROD_TIERS,
  RankGateCondition,
  RodTierConfig,
  WorldTimeBand,
  WorldWeatherKind
} from './fishing.config';
import { FishJournalService } from './fish-journal.service';
import { WorldSfxService } from '../services/world-sfx.service';

export interface PersistedAnglerRankState {
  rank: AnglerRank;
  xp: number;
  lastDailyCatchDate: string;
  nightCatches: number;
  rainCatches: number;
  rarePlusCatches: number;
  legendaryCatches: number;
  trophyCatches: number;
  ordersCompleted: number;
  devBypassedRanks: number[];
  migratedFromLegacy: boolean;
}

export interface GateProgressItem {
  condition: RankGateCondition;
  current: number;
  target: number;
  met: boolean;
}

export interface RankUpCelebration {
  newRank: AnglerRank;
  titleTh: string;
  badgeIcon: string;
  rewardSummaryTh: string;
  unlockedSpot?: FishingSpotConfig;
  unlockedRod?: RodTierConfig;
}

function defaultRankState(): PersistedAnglerRankState {
  return {
    rank: 1,
    xp: 0,
    lastDailyCatchDate: '',
    nightCatches: 0,
    rainCatches: 0,
    rarePlusCatches: 0,
    legendaryCatches: 0,
    trophyCatches: 0,
    ordersCompleted: 0,
    devBypassedRanks: [],
    migratedFromLegacy: false
  };
}

@Injectable({ providedIn: 'root' })
export class AnglerRankService {
  private readonly journal = inject(FishJournalService);
  private readonly sfx = inject(WorldSfxService);

  private storageKey = 'spendly_angler_rank_v1_guest';

  readonly state = signal<PersistedAnglerRankState>(defaultRankState());
  readonly modalOpen = signal<boolean>(false);
  readonly celebration = signal<RankUpCelebration | null>(null);
  readonly lastXpGain = signal<{ total: number; breakdown: string } | null>(null);

  /** Hook invoked when a new active fishing spot is unlocked (triggers 3D fog fade + camera fly-over!) */
  onSpotUnlocked?: (spot: FishingSpotConfig) => void;

  readonly rank = computed<AnglerRank>(() => this.state().rank);
  readonly xp = computed<number>(() => this.state().xp);

  readonly currentRankConfig = computed<AnglerRankConfig>(
    () => ANGLER_RANKS.find((r) => r.rank === this.rank()) ?? ANGLER_RANKS[0]
  );

  readonly nextRankConfig = computed<AnglerRankConfig | null>(() => {
    const next = this.rank() + 1;
    return ANGLER_RANKS.find((r) => r.rank === next) ?? null;
  });

  readonly xpProgressPct = computed<number>(() => {
    const curCfg = this.currentRankConfig();
    const nextCfg = this.nextRankConfig();
    if (!nextCfg) return 100;
    const span = Math.max(1, nextCfg.requiredXp - curCfg.requiredXp);
    return Math.max(0, Math.min(100, Math.round(((this.xp() - curCfg.requiredXp) / span) * 100)));
  });

  readonly gateProgress = computed<GateProgressItem[]>(() => {
    const curCfg = this.currentRankConfig();
    const bypassed = this.state().devBypassedRanks.includes(curCfg.rank);
    return curCfg.gateToNext.map((cond) => {
      const cur = bypassed ? cond.target : this.measureGateCondition(cond);
      return {
        condition: cond,
        current: Math.min(cur, cond.target),
        target: cond.target,
        met: cur >= cond.target
      };
    });
  });

  readonly allGatesMet = computed<boolean>(() => this.gateProgress().every((g) => g.met));

  readonly canAdvanceRank = computed<boolean>(() => {
    const next = this.nextRankConfig();
    if (!next) return false;
    return this.xp() >= next.requiredXp && this.allGatesMet();
  });

  /** Active 3D spots currently locked behind a higher Angler Rank (used for 3D fog clouds!) */
  readonly lockedActiveSpots = computed<FishingSpotConfig[]>(() => {
    const r = this.rank();
    return FISHING_SPOTS.filter((s) => !s.comingSoon && s.requiredRank > r);
  });

  initForUser(userId: number): void {
    this.storageKey = `spendly_angler_rank_v1_${userId || 'guest'}`;
    this.loadFromStorage();
    this.migrateExistingJournalIfNeeded();
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedAnglerRankState>;
        const def = defaultRankState();
        const validRank = ([1, 2, 3, 4, 5, 6, 7, 8].includes(parsed.rank as number)
          ? (parsed.rank as AnglerRank)
          : 1);
        this.state.set({
          ...def,
          ...parsed,
          rank: validRank,
          devBypassedRanks: Array.isArray(parsed.devBypassedRanks) ? parsed.devBypassedRanks : []
        });
        return;
      }
    } catch {
      // ignore storage errors
    }
    this.state.set(defaultRankState());
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state()));
    } catch {
      // ignore quota errors
    }
  }

  /**
   * Safe migration for existing Phase 1/2 players:
   * Never resets existing fish/baits/coins/journal! Backfills counters & credit XP from existing journal entries.
   */
  private migrateExistingJournalIfNeeded(): void {
    const cur = this.state();
    if (cur.migratedFromLegacy) return;

    const entries = Object.values(this.journal.state().entries);
    if (entries.length === 0) {
      this.state.set({ ...cur, migratedFromLegacy: true });
      this.saveToStorage();
      return;
    }

    let nightCatches = cur.nightCatches;
    let rainCatches = cur.rainCatches;
    let rarePlusCatches = cur.rarePlusCatches;
    let legendaryCatches = cur.legendaryCatches;
    let trophyCatches = cur.trophyCatches;
    let migratedXp = cur.xp;

    for (const e of entries) {
      const sp = FISH_CATALOG.find((f) => f.id === e.speciesId);
      if (!sp) continue;
      if (e.caughtCount > 0) {
        migratedXp += ANGLER_XP_CONFIG.firstDiscoveryBonus + e.caughtCount * ANGLER_XP_CONFIG.byRarity[sp.rarity];
      }
      if (sp.rarity === 'rare' || sp.rarity === 'epic' || sp.rarity === 'legendary') {
        rarePlusCatches += e.caughtCount;
      }
      if (sp.rarity === 'legendary') {
        legendaryCatches += e.caughtCount;
      }
      trophyCatches += e.trophyCount ?? 0;
      for (const log of e.logs ?? []) {
        if (log.timeBand === 'night') nightCatches++;
        if (log.weather === 'rain') rainCatches++;
      }
    }

    this.state.set({
      ...cur,
      xp: migratedXp,
      nightCatches,
      rainCatches,
      rarePlusCatches,
      legendaryCatches,
      trophyCatches,
      migratedFromLegacy: true
    });
    this.saveToStorage();
  }

  isSpotUnlocked(spot: FishingSpotConfig): boolean {
    if (spot.comingSoon) return false;
    return this.rank() >= spot.requiredRank;
  }

  openModal(): void {
    this.sfx.playTap();
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  dismissCelebration(): void {
    this.celebration.set(null);
  }

  private measureGateCondition(cond: RankGateCondition): number {
    const jEntries = this.journal.state().entries;
    const st = this.state();
    switch (cond.type) {
      case 'spot_species':
        return FISH_CATALOG.filter(
          (f) => f.spots.includes(cond.spotId as ActiveFishingSpotId) && (jEntries[f.id]?.caughtCount ?? 0) > 0
        ).length;
      case 'night_catches':
        return st.nightCatches;
      case 'rain_catches':
        return st.rainCatches;
      case 'rare_plus_catches':
        return st.rarePlusCatches;
      case 'legendary_catches':
        return st.legendaryCatches;
      case 'trophy_catches':
        return st.trophyCatches;
      case 'total_species':
        return this.journal.discoveredCount();
      case 'mastered_species':
        return this.journal.masteredCount();
      default:
        return 0;
    }
  }

  /**
   * Award Angler XP for a caught fish + update mastery gate counters + auto-rank-up when both XP & Gate are satisfied.
   */
  recordCatchForRank(params: {
    species: FishSpeciesConfig;
    spot: FishingSpotConfig;
    timeBand: WorldTimeBand;
    weather: WorldWeatherKind;
    isNewSpecies: boolean;
    isTrophy: boolean;
  }): { xpEarned: number; rankedUp: boolean; newRank: AnglerRank } {
    const today = new Date().toISOString().slice(0, 10);
    const cur = this.state();

    const baseXp = Math.round(ANGLER_XP_CONFIG.byRarity[params.species.rarity] * params.spot.xpMultiplier);
    const parts: string[] = [`ปลา +${baseXp}`];
    let total = baseXp;

    if (params.isNewSpecies) {
      total += ANGLER_XP_CONFIG.firstDiscoveryBonus;
      parts.push(`ชนิดใหม่ +${ANGLER_XP_CONFIG.firstDiscoveryBonus}`);
    }
    if (params.isTrophy) {
      total += ANGLER_XP_CONFIG.trophyBonus;
      parts.push(`Trophy +${ANGLER_XP_CONFIG.trophyBonus}`);
    }
    let nextDailyDate = cur.lastDailyCatchDate;
    if (cur.lastDailyCatchDate !== today) {
      total += ANGLER_XP_CONFIG.firstCatchOfDayBonus;
      parts.push(`ตกแรกของวัน +${ANGLER_XP_CONFIG.firstCatchOfDayBonus}`);
      nextDailyDate = today;
    }

    const isRarePlus =
      params.species.rarity === 'rare' ||
      params.species.rarity === 'epic' ||
      params.species.rarity === 'legendary';

    this.state.set({
      ...cur,
      xp: cur.xp + total,
      lastDailyCatchDate: nextDailyDate,
      nightCatches: cur.nightCatches + (params.timeBand === 'night' ? 1 : 0),
      rainCatches: cur.rainCatches + (params.weather === 'rain' ? 1 : 0),
      rarePlusCatches: cur.rarePlusCatches + (isRarePlus ? 1 : 0),
      legendaryCatches: cur.legendaryCatches + (params.species.rarity === 'legendary' ? 1 : 0),
      trophyCatches: cur.trophyCatches + (params.isTrophy ? 1 : 0)
    });
    this.saveToStorage();

    this.lastXpGain.set({ total, breakdown: parts.join(' • ') });
    setTimeout(() => this.lastXpGain.set(null), 4500);

    const rankedUp = this.tryAdvanceRank();
    return { xpEarned: total, rankedUp, newRank: this.rank() };
  }

  awardOrderCompletedXp(): number {
    const bonus = ANGLER_XP_CONFIG.orderCompletedBonus;
    const cur = this.state();
    this.state.set({ ...cur, xp: cur.xp + bonus, ordersCompleted: cur.ordersCompleted + 1 });
    this.saveToStorage();
    this.tryAdvanceRank();
    return bonus;
  }

  /** Grants Angler XP from non-order milestones (e.g. Aquarium Hall collection goals) */
  awardBonusXp(amount: number): number {
    const safe = Math.max(0, Math.min(250, Math.round(amount)));
    if (safe <= 0) return 0;
    const cur = this.state();
    this.state.set({ ...cur, xp: cur.xp + safe });
    this.saveToStorage();
    this.tryAdvanceRank();
    return safe;
  }

  tryAdvanceRank(): boolean {
    if (!this.canAdvanceRank()) return false;
    const nextCfg = this.nextRankConfig();
    if (!nextCfg) return false;

    const cur = this.state();
    this.state.set({ ...cur, rank: nextCfg.rank });
    this.saveToStorage();

    const unlockedSpot = nextCfg.unlocksSpotId
      ? FISHING_SPOTS.find((s) => s.id === nextCfg.unlocksSpotId && !s.comingSoon)
      : undefined;
    const unlockedRod = nextCfg.unlocksRodTier
      ? ROD_TIERS.find((r) => r.tier === nextCfg.unlocksRodTier)
      : undefined;

    this.celebration.set({
      newRank: nextCfg.rank,
      titleTh: nextCfg.titleTh,
      badgeIcon: nextCfg.badgeIcon,
      rewardSummaryTh: nextCfg.rewardSummaryTh,
      unlockedSpot,
      unlockedRod
    });
    this.sfx.playXpReward();

    if (unlockedSpot) {
      this.onSpotUnlocked?.(unlockedSpot);
    }
    return true;
  }

  // =========================================================================
  // DEV TESTING TOOLS (Set Rank / Add XP / Pass Gate Immediately)
  // =========================================================================

  devSetRank(targetRank: AnglerRank, triggerUnlockAnim = true): void {
    const cfg = ANGLER_RANKS.find((r) => r.rank === targetRank);
    if (!cfg) return;
    const prevRank = this.rank();
    const cur = this.state();
    this.state.set({
      ...cur,
      rank: targetRank,
      xp: Math.max(cur.xp, cfg.requiredXp)
    });
    this.saveToStorage();

    if (triggerUnlockAnim && targetRank > prevRank) {
      const unlockedSpot = cfg.unlocksSpotId
        ? FISHING_SPOTS.find((s) => s.id === cfg.unlocksSpotId && !s.comingSoon)
        : undefined;
      const unlockedRod = cfg.unlocksRodTier
        ? ROD_TIERS.find((r) => r.tier === cfg.unlocksRodTier)
        : undefined;
      this.celebration.set({
        newRank: cfg.rank,
        titleTh: cfg.titleTh,
        badgeIcon: cfg.badgeIcon,
        rewardSummaryTh: cfg.rewardSummaryTh,
        unlockedSpot,
        unlockedRod
      });
      if (unlockedSpot) {
        this.onSpotUnlocked?.(unlockedSpot);
      }
    }
  }

  devAddXp(amount: number): void {
    const cur = this.state();
    this.state.set({ ...cur, xp: Math.max(0, cur.xp + amount) });
    this.saveToStorage();
    this.tryAdvanceRank();
  }

  devPassCurrentGate(): void {
    const curRank = this.rank();
    const cur = this.state();
    const bypassed = cur.devBypassedRanks.includes(curRank)
      ? cur.devBypassedRanks
      : [...cur.devBypassedRanks, curRank];
    this.state.set({ ...cur, devBypassedRanks: bypassed });
    this.saveToStorage();
    this.tryAdvanceRank();
  }

  devResetRank(): void {
    this.state.set({ ...defaultRankState(), migratedFromLegacy: true });
    this.saveToStorage();
    this.celebration.set(null);
  }
}
