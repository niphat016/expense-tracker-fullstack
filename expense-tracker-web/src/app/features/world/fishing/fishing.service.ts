import { Injectable, computed, inject, signal } from '@angular/core';
import {
  BAIT_ANTI_FARM_CONFIG,
  BAIT_CATALOG,
  BaitId,
  FISHING_SPOTS,
  FISH_CATALOG,
  FishSpeciesConfig,
  FishingSpotConfig,
  FishingSpotId,
  KnowledgeLevel,
  RARITY_META,
  ROD_TIERS,
  RolledCatch,
  STRUGGLE_BY_RARITY,
  WEATHER_LABELS,
  computeFishWeightKg,
  computeReactionMs,
  getAvailableFish,
  getTimeBandForHour,
  isHourInWindow,
  rollCatchFish,
  shouldTriggerStruggle
} from './fishing.config';
import { FishJournalService } from './fish-journal.service';
import { AnglerRankService } from './angler-rank.service';
import { FishInventoryService } from './fish-inventory.service';
import { FishMarketService } from './fish-market.service';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';
import { WorldSfxService } from '../services/world-sfx.service';
import { WorldFinancialSignals } from '../models/world.models';

export interface FishDexEntry {
  speciesId: string;
  caughtCount: number;
  maxSizeCm: number;
  firstCaughtAtUtc: string;
}

export interface CaughtFishResult {
  species: FishSpeciesConfig;
  sizeCm: number;
  weightKg: number;
  price: number;
  storedInBag: boolean;
  isTrophy: boolean;
  isNewSpecies: boolean;
  isNewRecord: boolean;
  prevLevel: KnowledgeLevel;
  newLevel: KnowledgeLevel;
}

export interface PersistedFishingState {
  baits: Record<BaitId, number>;
  coins: number;
  dex: Record<string, FishDexEntry>;
  visitedSpots: FishingSpotId[];
  /** Sync trackers to prevent double-awarding bait from real financial actions */
  lastSyncedDate: string;
  claimedTransToday: number;
  claimedCategoryBonusDate: string;
  claimedBudgetBonusDate: string;
  claimedStreakMilestone: number;
  /** Anti-farming & forgiving streak trackers */
  activeDatesLast7: string[];
  distinctCategoriesToday: string[];
  seenExpenseFingerprints: string[];
  claimedRollingGoldenWeek: string;
  streakFreezeUsedWeek: string;
  /** Opt-in legendary condition alerts (max 2/day) */
  alertsEnabled: boolean;
  alertsSentDate: string;
  alertsSentCount: number;
}

export type FishingPhase =
  | 'closed'
  | 'spot-list'
  | 'traveling'
  | 'ready'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'struggling'
  | 'caught'
  | 'escaped'
  | 'snapped';

function defaultState(): PersistedFishingState {
  return {
    baits: {
      mixed: 8,
      earthworm: 3,
      shrimp: 3,
      lure: 2,
      lantern: 1,
      golden: 1
    },
    coins: 0,
    dex: {},
    visitedSpots: [],
    lastSyncedDate: '',
    claimedTransToday: 0,
    claimedCategoryBonusDate: '',
    claimedBudgetBonusDate: '',
    claimedStreakMilestone: 0,
    activeDatesLast7: [],
    distinctCategoriesToday: [],
    seenExpenseFingerprints: [],
    claimedRollingGoldenWeek: '',
    streakFreezeUsedWeek: '',
    alertsEnabled: false,
    alertsSentDate: '',
    alertsSentCount: 0
  };
}

@Injectable({ providedIn: 'root' })
export class FishingService {
  private readonly clock = inject(WorldClockService);
  private readonly weather = inject(WeatherService);
  private readonly sfx = inject(WorldSfxService);
  readonly journal = inject(FishJournalService);
  readonly anglerRank = inject(AnglerRankService);
  readonly inventory = inject(FishInventoryService);
  readonly market = inject(FishMarketService);
  readonly bagOpen = signal<boolean>(false);

  private storageKey = 'spendly_fishing_v1_guest';
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private biteTimer: ReturnType<typeof setTimeout> | null = null;
  private shadowInterval: ReturnType<typeof setInterval> | null = null;
  private struggleInterval: ReturnType<typeof setInterval> | null = null;

  readonly data = signal<PersistedFishingState>(defaultState());
  readonly phase = signal<FishingPhase>('closed');
  readonly shopOpen = signal<boolean>(false);
  readonly activeSpotId = signal<FishingSpotId>('lake');
  readonly selectedBait = signal<BaitId>('mixed');
  readonly rareBonusMultiplier = signal<number>(1.0);
  readonly baitToast = signal<string | null>(null);
  readonly bobberDriftPx = signal<number>(0);
  readonly waveFakeShake = signal<boolean>(false);

  /** Rolled fish waiting under water during the minigame (scales fish shadow realistically) */
  readonly pendingCatch = signal<RolledCatch | null>(null);
  readonly shadowProgress = signal<number>(0); // 0..100 approaching bobber
  readonly biteWindowMs = signal<number>(800);
  readonly lastCatch = signal<CaughtFishResult | null>(null);

  /** Struggle ("ดึงสู้") state for Legendary fish */
  readonly struggleTension = signal<number>(35); // 0..100 (snap at 100)
  readonly struggleProgress = signal<number>(10); // 0..100 (catch at 100)
  readonly struggleThrashing = signal<boolean>(false);
  readonly isHoldingReel = signal<boolean>(false);
  readonly snapReason = signal<string>('');

  /** Dev-only forced legendary fish id for fast deterministic verification */
  readonly devForcedLegendaryId = signal<string | null>(null);

  readonly activeSpot = computed<FishingSpotConfig>(() => {
    const id = this.activeSpotId();
    return FISHING_SPOTS.find((s) => s.id === id) ?? FISHING_SPOTS[0];
  });

  readonly totalBaits = computed<number>(() => {
    const b = this.data().baits;
    return Object.values(b).reduce((acc, v) => acc + v, 0);
  });

  readonly discoveredSpeciesCount = computed<number>(() => this.journal.discoveredCount());
  readonly totalSpeciesCount = FISH_CATALOG.length;

  readonly canSkipTravel = computed<boolean>(() =>
    this.data().visitedSpots.includes(this.activeSpotId())
  );

  /** Upcoming known legendary windows in the next 24 hours (only for discovered/hinted legendaries!) */
  readonly upcomingKnownLegendaryForecast = computed<
    Array<{ species: FishSpeciesConfig; spotName: string; hourLabel: string; weatherLabel: string; isAlt: boolean }>
  >(() => {
    const forecast = this.weather.getForecast24h();
    const hasTome = this.journal.hasMysteryTome();
    const results: Array<{ species: FishSpeciesConfig; spotName: string; hourLabel: string; weatherLabel: string; isAlt: boolean }> = [];
    const seen = new Set<string>();

    const legendaries = FISH_CATALOG.filter((f) => f.rarity === 'legendary');
    for (const slot of forecast) {
      for (const leg of legendaries) {
        if (seen.has(leg.id)) continue;
        const known = this.journal.getKnowledgeLevel(leg) >= 1 || hasTome;
        if (!known) continue;
        if (leg.requiredWeather && leg.requiredWeather !== slot.weather) continue;
        const inMain = leg.hourWindow ? isHourInWindow(slot.hour, leg.hourWindow) : false;
        const inAlt = !inMain && leg.altHourWindow ? isHourInWindow(slot.hour, leg.altHourWindow) : false;
        if (!inMain && !inAlt) continue;
        seen.add(leg.id);
        const spot = FISHING_SPOTS.find((s) => s.id === leg.spots[0]);
        results.push({
          species: leg,
          spotName: spot?.nameTh ?? leg.spots[0],
          hourLabel: slot.labelHour,
          weatherLabel: WEATHER_LABELS[slot.weather],
          isAlt: inAlt
        });
      }
    }
    return results;
  });

  readonly activeSpotSpecies = computed<FishSpeciesConfig[]>(() => {
    const spotId = this.activeSpotId();
    return FISH_CATALOG.filter((f) => (f.spots as string[]).includes(spotId) && f.rarity !== 'legendary');
  });

  /** Emitted callback hooks for WorldIslandComponent (set by WorldShellComponent) */
  onTravelRequest?: (spot: FishingSpotConfig) => void;
  onSkipTravelRequest?: (spot: FishingSpotConfig) => void;
  onFishingAction?: (action: 'cast' | 'bite' | 'reel' | 'reset', spot: FishingSpotConfig) => void;
  onExitFishing?: () => void;

  initForUser(userId: number, signals?: WorldFinancialSignals, streak = 0): void {
    this.storageKey = `spendly_fishing_v1_${userId || 'guest'}`;
    this.loadFromStorage();
    this.journal.initForUser(userId, this.data().dex);
    this.anglerRank.initForUser(userId);
    if (signals) {
      this.syncBaitsFromFinancialSignals(signals, streak);
    }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedFishingState>;
        const def = defaultState();
        this.data.set({
          ...def,
          ...parsed,
          baits: { ...def.baits, ...(parsed.baits ?? {}) },
          dex: parsed.dex ?? {},
          visitedSpots: Array.isArray(parsed.visitedSpots) ? parsed.visitedSpots : []
        });
        return;
      }
    } catch {
      // ignore storage errors
    }
    this.data.set(defaultState());
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data()));
    } catch {
      // ignore quota errors
    }
  }

  addCoins(amount: number): void {
    if (amount <= 0) return;
    const cur = this.data();
    this.data.set({ ...cur, coins: cur.coins + Math.round(amount) });
    this.saveToStorage();
  }

  spendCoins(amount: number): boolean {
    const cost = Math.round(amount);
    const cur = this.data();
    if (cost < 0 || cur.coins < cost) return false;
    this.data.set({ ...cur, coins: cur.coins - cost });
    this.saveToStorage();
    return true;
  }

  openShop(): void {
    this.sfx.playTap();
    this.shopOpen.set(true);
  }

  closeShop(): void {
    this.shopOpen.set(false);
  }

  openBag(): void {
    this.sfx.playTap();
    this.bagOpen.set(true);
  }

  closeBag(): void {
    this.bagOpen.set(false);
  }

  /**
   * Award baits strictly from real Spendly financial behavior (NO real-money purchases!):
   */
  syncBaitsFromFinancialSignals(signals: WorldFinancialSignals, currentStreak: number): void {
    const today = new Date().toISOString().slice(0, 10);
    const cur = this.data();
    const next: PersistedFishingState = {
      ...cur,
      baits: { ...cur.baits },
      dex: { ...cur.dex },
      visitedSpots: [...cur.visitedSpots]
    };

    const weekKey = this.getIsoWeekKey(new Date());
    if (next.lastSyncedDate !== today) {
      next.lastSyncedDate = today;
      next.claimedTransToday = 0;
      next.distinctCategoriesToday = [];
      next.seenExpenseFingerprints = [];
    }

    // Track rolling 7-day active dates (for 5-of-7 forgiving golden bait + 1/week streak freeze!)
    const activeSet = new Set(
      (next.activeDatesLast7 ?? []).filter((d) => {
        const diff = (Date.parse(today) - Date.parse(d)) / 86400000;
        return diff >= 0 && diff < BAIT_ANTI_FARM_CONFIG.goldenRollingWindowDays;
      })
    );
    if (signals.transactionsToday >= 1) {
      activeSet.add(today);
    }
    next.activeDatesLast7 = Array.from(activeSet).sort();

    const awards: string[] = [];

    const eligibleClaims = Math.min(BAIT_ANTI_FARM_CONFIG.maxMixedClaimsPerDay, signals.transactionsToday);
    if (eligibleClaims > next.claimedTransToday) {
      const delta = eligibleClaims - next.claimedTransToday;
      next.baits.mixed += delta * BAIT_ANTI_FARM_CONFIG.mixedBaitsPerValidExpense;
      next.claimedTransToday = eligibleClaims;
      awards.push(`เหยื่อรวม +${delta * BAIT_ANTI_FARM_CONFIG.mixedBaitsPerValidExpense}`);
    }

    // Specialty bait (Earthworm / Shrimp): requires >= 2 distinct expense categories logged today!
    const distinctCatsCount = next.distinctCategoriesToday?.length ?? 0;
    if (
      distinctCatsCount >= BAIT_ANTI_FARM_CONFIG.minDistinctCategoriesForSpecialty &&
      next.claimedCategoryBonusDate !== today
    ) {
      const pickShrimp = new Date().getDate() % 2 === 0;
      if (pickShrimp) {
        next.baits.shrimp += 2;
        awards.push('กุ้งสด +2 (ครบ 2 หมวดวันนี้)');
      } else {
        next.baits.earthworm += 2;
        awards.push('ไส้เดือน +2 (ครบ 2 หมวดวันนี้)');
      }
      next.claimedCategoryBonusDate = today;
    }

    if (signals.activeBudgets >= 1 && signals.transactionsToday >= 1) {
      this.rareBonusMultiplier.set(1.3);
      if (next.claimedBudgetBonusDate !== today) {
        next.baits.lure += 1;
        next.claimedBudgetBonusDate = today;
        awards.push('เหยื่อปลอม +1 (โอกาสหายาก ×1.3)');
      }
    } else {
      this.rareBonusMultiplier.set(1.0);
    }

    // Golden Bait: 7-day streak OR 5-of-7 active days (with 1 free weekly streak freeze!)
    const streakTier = Math.floor(currentStreak / BAIT_ANTI_FARM_CONFIG.goldenStreakDays);
    if (streakTier > next.claimedStreakMilestone) {
      const delta = streakTier - next.claimedStreakMilestone;
      next.baits.golden += delta;
      next.claimedStreakMilestone = streakTier;
      awards.push(`เหยื่อทองคำ +${delta} (สตรีคครบ 7 วัน)`);
    } else if (
      next.activeDatesLast7.length >= BAIT_ANTI_FARM_CONFIG.goldenRollingMinActiveDays &&
      next.claimedRollingGoldenWeek !== weekKey
    ) {
      next.baits.golden += 1;
      next.claimedRollingGoldenWeek = weekKey;
      awards.push('เหยื่อทองคำ +1 (ครบ 5 จาก 7 วัน)');
    }

    this.data.set(next);
    this.saveToStorage();
    this.maybeTriggerLegendaryAlert();

    if (awards.length > 0) {
      this.baitToast.set(`🎁 ได้รับเหยื่อจากการออม/บันทึกจริง: ${awards.join(', ')}`);
      setTimeout(() => this.baitToast.set(null), 4500);
    }
  }

  /**
   * Anti-farming expense ingestion hook:
   * - Rejects empty/trivial amounts (< BAIT_ANTI_FARM_CONFIG.minExpenseAmountThb)
   * - Deduplicates by (category + amount + minute)
   * - Tracks distinct categories today for Earthworm/Shrimp award
   */
  recordRealExpenseForBaits(tx: { amount: number; category: string; timestampIso: string }): boolean {
    if (!tx || tx.amount < BAIT_ANTI_FARM_CONFIG.minExpenseAmountThb) return false;
    const cat = (tx.category || '').trim().toLowerCase();
    if (!cat) return false;

    const today = new Date().toISOString().slice(0, 10);
    const minuteKey = (tx.timestampIso || new Date().toISOString()).slice(0, 16);
    const fp = `${cat}|${Math.round(tx.amount)}|${minuteKey}`;

    const cur = this.data();
    const next: PersistedFishingState = {
      ...cur,
      baits: { ...cur.baits },
      distinctCategoriesToday: cur.lastSyncedDate === today ? [...(cur.distinctCategoriesToday ?? [])] : [],
      seenExpenseFingerprints: cur.lastSyncedDate === today ? [...(cur.seenExpenseFingerprints ?? [])] : []
    };
    if (next.lastSyncedDate !== today) {
      next.lastSyncedDate = today;
      next.claimedTransToday = 0;
    }

    if (next.seenExpenseFingerprints.includes(fp)) return false;
    next.seenExpenseFingerprints.push(fp);
    if (!next.distinctCategoriesToday.includes(cat)) {
      next.distinctCategoriesToday.push(cat);
    }

    if (next.claimedTransToday < BAIT_ANTI_FARM_CONFIG.maxMixedClaimsPerDay) {
      next.baits.mixed += BAIT_ANTI_FARM_CONFIG.mixedBaitsPerValidExpense;
      next.claimedTransToday += 1;
    }

    if (
      next.distinctCategoriesToday.length >= BAIT_ANTI_FARM_CONFIG.minDistinctCategoriesForSpecialty &&
      next.claimedCategoryBonusDate !== today
    ) {
      const pickShrimp = new Date().getDate() % 2 === 0;
      next.baits[pickShrimp ? 'shrimp' : 'earthworm'] += 2;
      next.claimedCategoryBonusDate = today;
    }

    this.data.set(next);
    this.saveToStorage();
    return true;
  }

  /** Weekly Streak Freeze (1 free freeze per ISO week) */
  useWeeklyStreakFreeze(): boolean {
    const weekKey = this.getIsoWeekKey(new Date());
    const cur = this.data();
    if (cur.streakFreezeUsedWeek === weekKey) return false;
    this.data.set({ ...cur, streakFreezeUsedWeek: weekKey });
    this.saveToStorage();
    this.baitToast.set('🧊 ใช้สิทธิ์ Streak Freeze ประจำสัปดาห์แล้ว (1 ครั้ง/สัปดาห์)');
    setTimeout(() => this.baitToast.set(null), 3500);
    return true;
  }

  hasWeeklyStreakFreezeAvailable(): boolean {
    return this.data().streakFreezeUsedWeek !== this.getIsoWeekKey(new Date());
  }

  toggleLegendaryAlerts(): void {
    const cur = this.data();
    const enabled = !cur.alertsEnabled;
    this.data.set({ ...cur, alertsEnabled: enabled });
    this.saveToStorage();
    if (enabled) this.maybeTriggerLegendaryAlert();
  }

  private maybeTriggerLegendaryAlert(): void {
    const cur = this.data();
    if (!cur.alertsEnabled) return;
    const today = new Date().toISOString().slice(0, 10);
    const sentToday = cur.alertsSentDate === today ? cur.alertsSentCount : 0;
    if (sentToday >= BAIT_ANTI_FARM_CONFIG.maxLegendaryAlertsPerDay) return;

    const upcoming = this.upcomingKnownLegendaryForecast();
    if (upcoming.length === 0) return;
    const first = upcoming[0];
    this.data.set({
      ...cur,
      alertsSentDate: today,
      alertsSentCount: sentToday + 1
    });
    this.saveToStorage();
    this.baitToast.set(
      `🔔 เงื่อนไข ${first.species.nameTh} ใกล้มาถึง! (${first.spotName} เวลา ${first.hourLabel} • ${first.weatherLabel})`
    );
    setTimeout(() => this.baitToast.set(null), 5000);
  }

  getNextSlotAvailableCountForSpot(spotId: FishingSpotId): number {
    const slots = this.weather.getForecast24h();
    const nextSlot = slots[1] ?? slots[0];
    if (!nextSlot) return 0;
    return getAvailableFish(
      spotId,
      getTimeBandForHour(nextSlot.hour),
      nextSlot.weather,
      undefined,
      nextSlot.hour
    ).length;
  }

  private getIsoWeekKey(d: Date): string {
    const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    tmp.setUTCDate(tmp.getUTCDate() + 4 - (tmp.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  getAvailableCountForSpot(spotId: FishingSpotId, bait?: BaitId): number {
    return getAvailableFish(
      spotId,
      this.clock.timeBand(),
      this.weather.activeWeather(),
      bait,
      this.clock.currentHour()
    ).length;
  }

  openSpotSelector(): void {
    this.clearTimers();
    this.sfx.playTap();
    this.phase.set('spot-list');
  }

  selectSpotAndTravel(spotId: FishingSpotId, _playerLevel = 1): void {
    const spot = FISHING_SPOTS.find((s) => s.id === spotId);
    if (!spot || !this.anglerRank.isSpotUnlocked(spot)) return;
    this.activeSpotId.set(spotId);
    this.sfx.playTap();
    this.phase.set('traveling');
    this.onTravelRequest?.(spot);
  }

  skipTravel(): void {
    if (!this.canSkipTravel()) return;
    const spot = this.activeSpot();
    this.sfx.playTap();
    this.onSkipTravelRequest?.(spot);
    this.onArrivedAtSpot(spot.id);
  }

  onArrivedAtSpot(spotId: FishingSpotId): void {
    if (this.phase() !== 'traveling') return;
    const cur = this.data();
    if (!cur.visitedSpots.includes(spotId)) {
      this.data.set({ ...cur, visitedSpots: [...cur.visitedSpots, spotId] });
      this.saveToStorage();
    }
    this.phase.set('ready');
  }

  chooseBait(bait: BaitId): void {
    if ((this.data().baits[bait] ?? 0) <= 0) return;
    this.selectedBait.set(bait);
    this.sfx.playTap();
  }

  castLine(): void {
    const p = this.phase();
    if (p !== 'ready' && p !== 'caught' && p !== 'escaped' && p !== 'snapped') return;
    const bait = this.selectedBait();
    const cur = this.data();
    if ((cur.baits[bait] ?? 0) <= 0) {
      const fallback = BAIT_CATALOG.find((b) => (cur.baits[b.id] ?? 0) > 0);
      if (!fallback) {
        this.baitToast.set('เหยื่อหมดแล้ว! บันทึกรายจ่ายใน Spendly เพื่อรับเหยื่อฟรีนะ 🪱');
        setTimeout(() => this.baitToast.set(null), 3500);
        return;
      }
      this.selectedBait.set(fallback.id);
    }

    const useBait = this.selectedBait();
    const forcedId = this.devForcedLegendaryId();
    const rolled = rollCatchFish(
      this.activeSpotId(),
      this.clock.timeBand(),
      this.weather.activeWeather(),
      useBait,
      this.rareBonusMultiplier(),
      this.clock.currentHour(),
      this.journal.dryStreak(),
      forcedId
    );
    if (!rolled) return;

    // Deduct 1 bait
    this.data.set({
      ...cur,
      baits: { ...cur.baits, [useBait]: Math.max(0, (cur.baits[useBait] ?? 1) - 1) }
    });
    this.saveToStorage();

    this.pendingCatch.set(rolled);
    this.lastCatch.set(null);
    this.snapReason.set('');
    this.shadowProgress.set(0);
    this.phase.set('casting');
    this.sfx.playTap();
    this.onFishingAction?.('cast', this.activeSpot());

    // After short cast animation (550ms), begin waiting (2-6s) with approaching fish shadow & spot hazards
    this.clearTimers();
    this.bobberDriftPx.set(0);
    this.waveFakeShake.set(false);
    const spotCfg = this.activeSpot();
    const waitMs = 2200 + Math.floor(Math.random() * 3400);
    this.waitTimer = setTimeout(() => {
      this.phase.set('waiting');
      const startAt = Date.now();
      this.shadowInterval = setInterval(() => {
        const elapsed = Date.now() - startAt;
        const pct = Math.min(100, Math.round((elapsed / waitMs) * 100));
        this.shadowProgress.set(pct);
        if (spotCfg.hasCurrentDrift) {
          this.bobberDriftPx.set(Math.round(Math.sin(elapsed * 0.0045) * 26));
        }
        if (spotCfg.hasWaveFakeShake) {
          const fakePulse = (elapsed % 1350) > 950 && (elapsed % 1350) < 1200 && pct < 88;
          this.waveFakeShake.set(fakePulse);
        }
      }, 60);

      this.waitTimer = setTimeout(() => {
        this.waveFakeShake.set(false);
        this.triggerBite(rolled);
      }, waitMs);
    }, 550);
  }

  private triggerBite(rolled: RolledCatch): void {
    if (this.shadowInterval) {
      clearInterval(this.shadowInterval);
      this.shadowInterval = null;
    }
    this.shadowProgress.set(100);
    this.waveFakeShake.set(false);
    const reactionMs = computeReactionMs(this.activeSpot(), rolled.species.rarity);
    this.biteWindowMs.set(reactionMs);
    this.phase.set('bite');
    this.sfx.playXpReward();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(rolled.species.rarity === 'legendary' ? [70, 30, 90, 30, 120] : [45, 30, 60]);
      } catch {}
    }
    this.onFishingAction?.('bite', this.activeSpot());

    this.biteTimer = setTimeout(() => {
      if (this.phase() === 'bite') {
        this.phase.set('escaped');
        this.pendingCatch.set(null);
        this.onFishingAction?.('reset', this.activeSpot());
      }
    }, reactionMs);
  }

  reelIn(): void {
    const p = this.phase();
    if (p === 'waiting') {
      this.clearTimers();
      this.phase.set('escaped');
      this.pendingCatch.set(null);
      this.onFishingAction?.('reset', this.activeSpot());
      return;
    }
    if (p !== 'bite') return;

    this.clearTimers();
    const rolled = this.pendingCatch();
    if (!rolled) return;

    // Trigger Struggle Phase ("ดึงสู้") based on spot difficulty & fish rarity/size!
    if (shouldTriggerStruggle(this.activeSpot(), rolled.species, rolled.sizeCm)) {
      this.startStrugglePhase(rolled);
      return;
    }

    this.completeCatch(rolled);
  }

  private startStrugglePhase(rolled: RolledCatch): void {
    this.phase.set('struggling');
    this.struggleTension.set(38);
    this.struggleProgress.set(12);
    this.struggleThrashing.set(false);
    this.isHoldingReel.set(false);

    const rodCfg = ROD_TIERS.find((r) => r.tier === this.journal.rodTier()) ?? ROD_TIERS[0];
    const reqTier = rolled.species.minRodTier ?? (rolled.species.rarity === 'legendary' ? 2 : 1);
    const rodTooWeak = this.journal.rodTier() < reqTier;
    const spotCfg = this.activeSpot();
    const stormMult =
      this.weather.activeWeather() === 'rain' && spotCfg.stormSnapMult ? spotCfg.stormSnapMult : 1.0;
    const tune = STRUGGLE_BY_RARITY[rolled.species.rarity];
    let tickCount = 0;

    this.struggleInterval = setInterval(() => {
      if (this.phase() !== 'struggling') {
        this.clearTimers();
        return;
      }
      tickCount++;
      const thrashing = (tickCount % tune.cycleTicks) >= tune.thrashStartTick;
      this.struggleThrashing.set(thrashing);

      let tension = this.struggleTension();
      let progress = this.struggleProgress();
      const holding = this.isHoldingReel();

      if (rodTooWeak) {
        // Rod not strong enough -> tension spikes quickly and snaps line
        tension += holding ? 9.5 : 4.2;
        if (holding) progress += 0.6;
        if (tension >= 96) {
          this.clearTimers();
          this.snapReason.set(
            `สายขาด! เบ็ดระดับ ${this.journal.rodTier()} ไม่แข็งพอสำหรับ ${rolled.species.nameTh} (ต้องใช้เบ็ดระดับ ${reqTier} ขึ้นไป)`
          );
          this.phase.set('snapped');
          this.pendingCatch.set(null);
          this.onFishingAction?.('reset', this.activeSpot());
          return;
        }
      } else {
        if (holding) {
          tension += (thrashing ? tune.tensionHoldThrash : tune.tensionHoldCalm) * rodCfg.tensionDampening * stormMult;
          progress += (thrashing ? tune.progressHoldThrash : tune.progressHoldCalm) * rodCfg.reelPower;
        } else {
          tension -= thrashing ? tune.tensionReleaseThrash : tune.tensionReleaseCalm;
          progress -= tune.progressDecay;
        }

        if (tension >= 100) {
          this.clearTimers();
          this.snapReason.set('แรงตึงเกินขีดจำกัด! สายเบ็ดขาด (ปล่อยปุ่มเมื่อปลาดิ้น/แถบแรงตึงเป็นสีแดง)');
          this.phase.set('snapped');
          this.pendingCatch.set(null);
          this.onFishingAction?.('reset', this.activeSpot());
          return;
        }
      }

      tension = Math.max(5, Math.min(100, tension));
      progress = Math.max(0, Math.min(100, progress));
      this.struggleTension.set(Math.round(tension));
      this.struggleProgress.set(Math.round(progress));

      if (progress >= 100) {
        this.clearTimers();
        this.completeCatch(rolled);
      }
    }, 55);
  }

  setHoldingReel(holding: boolean): void {
    if (this.phase() !== 'struggling') {
      this.isHoldingReel.set(false);
      return;
    }
    this.isHoldingReel.set(holding);
  }

  private completeCatch(rolled: RolledCatch): void {
    const journalResult = this.journal.recordCatch({
      species: rolled.species,
      sizeCm: rolled.sizeCm,
      price: rolled.price,
      isTrophy: rolled.isTrophy,
      hour: this.clock.currentHour(),
      timeBand: this.clock.timeBand(),
      weather: this.weather.activeWeather(),
      spot: this.activeSpotId(),
      bait: this.selectedBait()
    });

    const cur = this.data();
    const prevDex = cur.dex[rolled.species.id];
    const updatedDex: Record<string, FishDexEntry> = {
      ...cur.dex,
      [rolled.species.id]: {
        speciesId: rolled.species.id,
        caughtCount: (prevDex?.caughtCount ?? 0) + 1,
        maxSizeCm: Math.max(prevDex?.maxSizeCm ?? 0, rolled.sizeCm),
        firstCaughtAtUtc: prevDex?.firstCaughtAtUtc ?? new Date().toISOString()
      }
    };

    const weightKg = computeFishWeightKg(rolled.species.id, rolled.sizeCm);
    let storedInBag = false;
    let displayPrice = rolled.price;
    let coinsGain = 0;

    if (this.inventory.canFit(weightKg)) {
      const added = this.inventory.addCaughtFish(rolled.species, rolled.sizeCm, rolled.isTrophy);
      displayPrice = this.market.estimateWholesalePrice(added);
      storedInBag = true;
    } else {
      // Bag full fallback: auto-sell at 75% quick-sell so player never loses a catch
      coinsGain = Math.max(4, Math.round(rolled.price * 0.75));
      displayPrice = coinsGain;
      this.baitToast.set(`🎒 กระเป๋าเต็ม! ขายด่วน ${rolled.species.nameTh} ได้ +${coinsGain} เหรียญ`);
      setTimeout(() => this.baitToast.set(null), 3200);
    }

    this.data.set({
      ...cur,
      coins: cur.coins + coinsGain,
      dex: updatedDex
    });
    this.saveToStorage();

    // Award Angler Rank XP & check Mastery Gates
    this.anglerRank.recordCatchForRank({
      species: rolled.species,
      spot: this.activeSpot(),
      timeBand: this.clock.timeBand(),
      weather: this.weather.activeWeather(),
      isNewSpecies: journalResult.isNewSpecies,
      isTrophy: rolled.isTrophy
    });

    this.lastCatch.set({
      species: rolled.species,
      sizeCm: rolled.sizeCm,
      weightKg,
      price: displayPrice,
      storedInBag,
      isTrophy: rolled.isTrophy,
      isNewSpecies: journalResult.isNewSpecies,
      isNewRecord: journalResult.isNewRecord,
      prevLevel: journalResult.prevLevel,
      newLevel: journalResult.newLevel
    });
    this.pendingCatch.set(null);
    this.isHoldingReel.set(false);
    this.phase.set('caught');
    this.sfx.playXpReward();
    this.onFishingAction?.('reel', this.activeSpot());
  }

  // =========================================================================
  // DEV TESTING TOOLS (Coins / Reset Journal / Force Legendary / Seed Levels)
  // =========================================================================

  devAddCoins(amount = 5000): void {
    this.addCoins(amount);
    this.baitToast.set(`🛠️ [DEV] เพิ่ม +${amount.toLocaleString()} เหรียญแล้ว`);
    setTimeout(() => this.baitToast.set(null), 2500);
  }

  devResetJournal(): void {
    this.journal.resetJournal();
    const cur = this.data();
    this.data.set({ ...cur, dex: {}, coins: 0 });
    this.saveToStorage();
    this.devForcedLegendaryId.set(null);
    this.baitToast.set('🛠️ [DEV] ล้างสมุดปลา ร้านค้า และเหรียญแล้ว');
    setTimeout(() => this.baitToast.set(null), 2500);
  }

  devForceLegendaryCondition(speciesId = 'tiger-shark'): void {
    const leg = FISH_CATALOG.find((f) => f.id === speciesId && f.rarity === 'legendary')
      ?? FISH_CATALOG.find((f) => f.rarity === 'legendary');
    if (!leg) return;

    const spotId = leg.spots[0];
    const hour = leg.hourWindow ? leg.hourWindow[0] : 18;
    const weather = leg.requiredWeather ?? 'cloudy';
    const bait = leg.allowedBaits[0] ?? 'golden';

    // Apply dev overrides for time & weather so conditions match 100%
    this.clock.setDevHour(hour);
    this.weather.setDevWeather(weather);

    // Ensure player has bait & move to spot
    const cur = this.data();
    this.data.set({
      ...cur,
      baits: { ...cur.baits, [bait]: Math.max(5, (cur.baits[bait] ?? 0) + 3) },
      visitedSpots: cur.visitedSpots.includes(spotId) ? cur.visitedSpots : [...cur.visitedSpots, spotId]
    });
    this.saveToStorage();

    this.activeSpotId.set(spotId);
    this.selectedBait.set(bait);
    this.devForcedLegendaryId.set(leg.id);

    const spot = FISHING_SPOTS.find((s) => s.id === spotId)!;
    this.onSkipTravelRequest?.(spot);
    this.phase.set('ready');
    this.baitToast.set(`🛠️ [DEV] บังคับเงื่อนไข ${leg.nameTh} ครบแล้ว กดเหวี่ยงเบ็ดได้เลย!`);
    setTimeout(() => this.baitToast.set(null), 3500);
  }

  devClearForcedLegendary(): void {
    this.devForcedLegendaryId.set(null);
    this.clock.setDevHour(null);
    this.weather.setDevWeather(null);
  }

  closeFishing(): void {
    this.clearTimers();
    const wasActive = this.phase() !== 'closed' && this.phase() !== 'spot-list';
    this.phase.set('closed');
    this.pendingCatch.set(null);
    this.lastCatch.set(null);
    this.isHoldingReel.set(false);
    if (wasActive) {
      this.onFishingAction?.('reset', this.activeSpot());
      this.onExitFishing?.();
    }
  }

  private clearTimers(): void {
    if (this.waitTimer) {
      clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    if (this.biteTimer) {
      clearTimeout(this.biteTimer);
      this.biteTimer = null;
    }
    if (this.shadowInterval) {
      clearInterval(this.shadowInterval);
      this.shadowInterval = null;
    }
    if (this.struggleInterval) {
      clearInterval(this.struggleInterval);
      this.struggleInterval = null;
    }
  }
}
