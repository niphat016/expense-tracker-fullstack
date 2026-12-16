import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ActiveFishingSpotId,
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
import { FishingEventService } from './fishing-event.service';
import { FISH_VARIANTS, FishVariantId } from './fishing-events.config';
import { FishingSceneService } from './fishing-scene.service';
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
  variant?: FishVariantId;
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
  readonly fishEvents = inject(FishingEventService);
  private completingCatch = false;
  readonly sceneSvc = inject(FishingSceneService);
  readonly bagOpen = signal<boolean>(false);
  readonly spotSelectorOpen = signal<boolean>(false);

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

  /** Stardew-style Struggle ("ดึงสู้") state for all fish scaled by rarity & rod tier */
  readonly struggleTension = signal<number>(35); // 0..100 (feeds 3D rod bend & splash FX)
  readonly struggleProgress = signal<number>(28); // 0..100 (catch at 100, escape at 0!)
  readonly struggleThrashing = signal<boolean>(false); // true during sudden fish dart
  readonly struggleBarPos = signal<number>(33); // 0..(100 - barSize), left edge of player green catch bar
  readonly struggleBarSize = signal<number>(34); // % width of player green catch bar
  readonly struggleFishPos = signal<number>(50); // 4..96, center position of fish icon
  readonly struggleInZone = signal<boolean>(true); // true while fish is inside player green bar
  readonly struggleDistanceM = signal<number>(8.0); // live distance to shore in meters (increases when fish escapes!)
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
    const activeEvIds = this.fishEvents.activeEvents().map((e) => e.rule.id);
    return getAvailableFish(
      spotId,
      this.clock.timeBand(),
      this.weather.activeWeather(),
      bait,
      this.clock.currentHour(),
      activeEvIds
    ).length;
  }

  openSpotSelector(): void {
    if (this.sceneSvc.isTransitioning()) return;
    this.sfx.playTap();
    this.spotSelectorOpen.set(true);
    if (this.phase() === 'closed') {
      this.phase.set('spot-list');
    }
  }

  closeSpotSelector(): void {
    this.spotSelectorOpen.set(false);
    if (this.phase() === 'spot-list') {
      this.phase.set('closed');
    }
  }

  selectSpotAndTravel(spotId: FishingSpotId, _playerLevel = 1): void {
    if (this.sceneSvc.isTransitioning()) return;
    const spot = FISHING_SPOTS.find((s) => s.id === spotId);
    if (!spot) return;
    if (!this.anglerRank.isSpotUnlocked(spot)) {
      this.baitToast.set(
        spot.comingSoon
          ? `🔒 ${spot.nameTh} จะเปิดให้บริการเร็วๆ นี้ (Rank ${spot.requiredRank})`
          : `🔒 ต้องถึง Angler Rank ${spot.requiredRank} ก่อนจึงจะไป ${spot.nameTh} ได้`
      );
      setTimeout(() => this.baitToast.set(null), 3000);
      return;
    }

    // 2a) Same spot while already in FISHING -> just close selector, do nothing!
    if (this.sceneSvc.sceneState() === 'FISHING' && this.activeSpotId() === spotId) {
      this.spotSelectorOpen.set(false);
      return;
    }

    const curPhase = this.phase();
    // 2b) Active bite or struggle -> ask confirmation before losing fish & bait
    if (curPhase === 'bite' || curPhase === 'struggling') {
      this.spotSelectorOpen.set(false);
      this.sceneSvc.confirmSwitchSpot.set(spot);
      return;
    }

    // 2b) Casting or waiting -> auto reel-in & refund 1 bait!
    if (curPhase === 'casting' || curPhase === 'waiting') {
      this.clearTimers();
      this.pendingCatch.set(null);
      const bait = this.selectedBait();
      const cur = this.data();
      this.data.set({
        ...cur,
        baits: { ...cur.baits, [bait]: (cur.baits[bait] ?? 0) + 1 }
      });
      this.saveToStorage();
      this.baitToast.set('🎣 เก็บเบ็ดและคืนเหยื่อ 1 ชิ้นแล้ว');
      setTimeout(() => this.baitToast.set(null), 2200);
    }

    this.executeSwitchToSpot(spot);
  }

  confirmSwitchDuringFight(): void {
    const targetSpot = this.sceneSvc.confirmSwitchSpot();
    this.sceneSvc.confirmSwitchSpot.set(null);
    if (!targetSpot) return;
    // Fish escapes & bait is lost
    this.clearTimers();
    this.pendingCatch.set(null);
    this.isHoldingReel.set(false);
    this.baitToast.set('💨 ปลาหลุดไปแล้ว (เสียเหยื่อ 1 ชิ้น) กำลังเดินทางไปจุดใหม่...');
    setTimeout(() => this.baitToast.set(null), 2600);
    this.executeSwitchToSpot(targetSpot);
  }

  cancelSwitchDuringFight(): void {
    this.sceneSvc.confirmSwitchSpot.set(null);
  }

  private executeSwitchToSpot(spot: FishingSpotConfig): void {
    this.spotSelectorOpen.set(false);
    this.clearTimers();
    this.pendingCatch.set(null);
    this.lastCatch.set(null);
    this.isHoldingReel.set(false);
    this.activeSpotId.set(spot.id);
    this.sfx.playTap();
    this.phase.set('traveling');
    this.onTravelRequest?.(spot);
  }

  skipTravel(): void {
    if (!this.canSkipTravel() || this.sceneSvc.sceneState() !== 'TRAVELING') return;
    this.sfx.playTap();
    this.sceneSvc.triggerSkipTravel();
  }

  cancelTravel(): void {
    this.closeFishing();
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
    if (this.sceneSvc.isTransitioning() || this.sceneSvc.sceneState() !== 'FISHING') return;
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
    const activeEvIds = this.fishEvents.activeEvents().map((e) => e.rule.id);
    const spotId = this.activeSpotId() as ActiveFishingSpotId;
    const rolled = rollCatchFish(
      this.activeSpotId(),
      this.clock.timeBand(),
      this.weather.activeWeather(),
      useBait,
      this.rareBonusMultiplier(),
      this.clock.currentHour(),
      this.journal.dryStreak(),
      forcedId,
      activeEvIds,
      (rarity) => this.fishEvents.getRarityMultiplierForSpot(spotId, rarity)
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
    this.isHoldingReel.set(false);

    const rodTier = this.journal.rodTier();
    const rodCfg = ROD_TIERS.find((r) => r.tier === rodTier) ?? ROD_TIERS[0];
    const reqTier = rolled.species.minRodTier ?? (rolled.species.rarity === 'legendary' ? 2 : 1);
    const rodTooWeak = rodTier < reqTier;
    const spotCfg = this.activeSpot();
    const stormMult =
      this.weather.activeWeather() === 'rain' && spotCfg.stormSnapMult ? spotCfg.stormSnapMult : 1.0;
    const tune = STRUGGLE_BY_RARITY[rolled.species.rarity];

    // Rod tier expands catch bar slightly (+2.2% per tier above 1); weak rod shrinks bar & makes fish wilder
    const rodBarBonus = (rodTier - 1) * 2.2;
    const barSize = Math.max(
      11,
      Math.min(44, (tune.barSize + rodBarBonus) * (rodTooWeak ? 0.68 : 1.0))
    );
    const maxBarPos = 100 - barSize;

    // Physics state (Stardew-style spring bar + autonomous darting fish AI)
    let barPos = maxBarPos * 0.45;
    let barVel = 0;
    let fishPos = 50;
    let fishVel = 0;
    let fishTarget = 50 + (Math.random() > 0.5 ? 18 : -18);
    let retargetTimer = tune.retargetMinSec * 0.8;
    let dartBoostTimer = 0;
    let progress = 28; // Starts at 28% so player has a brief window before fish can escape to 0%

    const speedMult = (rodTooWeak ? 1.38 : 1.0) * (stormMult > 1 ? 1.12 : 1.0);
    const lossMult = (rodTooWeak ? 1.85 : 1.0) * stormMult;
    const gainMult = (rodTooWeak ? 0.55 : rodCfg.reelPower);
    const dt = 0.025; // 40Hz smooth physics tick

    this.struggleBarSize.set(Number(barSize.toFixed(1)));
    this.struggleBarPos.set(Number(barPos.toFixed(1)));
    this.struggleFishPos.set(Number(fishPos.toFixed(1)));
    this.struggleProgress.set(Math.round(progress));
    this.struggleDistanceM.set(Number((tune.baseDistanceM * (1 - progress / 100)).toFixed(1)));
    this.struggleInZone.set(true);
    this.struggleThrashing.set(false);
    this.struggleTension.set(35);

    this.struggleInterval = setInterval(() => {
      if (this.phase() !== 'struggling') {
        this.clearTimers();
        return;
      }

      // 1. Player Catch Bar Physics (Hold = accelerate right, Release = gravity pulls left, soft edge bounce)
      const holding = this.isHoldingReel();
      barVel += (holding ? 168 : -148) * dt;
      barVel *= 0.955; // Smooth water damping
      barPos += barVel * dt;
      if (barPos < 0) {
        barPos = 0;
        barVel = Math.abs(barVel) * 0.32;
      } else if (barPos > maxBarPos) {
        barPos = maxBarPos;
        barVel = -Math.abs(barVel) * 0.32;
      }

      // 2. Fish AI Movement (scaled by rarity: calm swim -> erratic high-speed darts)
      retargetTimer -= dt;
      if (dartBoostTimer > 0) dartBoostTimer -= dt;
      if (retargetTimer <= 0) {
        const isDart = Math.random() < tune.dartChance;
        if (isDart) {
          // Sudden lunge away from current position!
          const dir = fishPos < 30 ? 1 : fishPos > 70 ? -1 : Math.random() < 0.5 ? -1 : 1;
          const jump = 24 + Math.random() * 34;
          fishTarget = Math.max(6, Math.min(94, fishPos + dir * jump));
          dartBoostTimer = 0.38;
        } else {
          fishTarget = 8 + Math.random() * 84;
        }
        retargetTimer =
          tune.retargetMinSec + Math.random() * (tune.retargetMaxSec - tune.retargetMinSec);
      }

      const dartMult = dartBoostTimer > 0 ? 1.55 : 1.0;
      const diff = fishTarget - fishPos;
      const desiredVel = Math.max(
        -tune.fishMaxSpeed * speedMult * dartMult,
        Math.min(tune.fishMaxSpeed * speedMult * dartMult, diff * 3.8)
      );
      const maxDv = tune.fishAccel * speedMult * dartMult * dt;
      const dv = Math.max(-maxDv, Math.min(maxDv, desiredVel - fishVel));
      fishVel += dv;
      fishPos += fishVel * dt;
      if (fishPos < 5) {
        fishPos = 5;
        fishVel = Math.abs(fishVel) * 0.4;
      } else if (fishPos > 95) {
        fishPos = 95;
        fishVel = -Math.abs(fishVel) * 0.4;
      }

      // 3. Catch Zone Check & Real Tug-of-War Progress (rises in zone, DROPS when fish escapes!)
      const inZone = fishPos >= barPos - 2.2 && fishPos <= barPos + barSize + 2.2;
      if (inZone) {
        progress += tune.progressGainPerSec * gainMult * dt;
      } else {
        progress -= tune.progressLossPerSec * lossMult * dt;
      }

      progress = Math.max(0, Math.min(100, progress));
      const distM = Math.max(0, tune.baseDistanceM * (1 - progress / 100));
      const barCenter = barPos + barSize * 0.5;
      const offsetNorm = Math.min(1, Math.abs(fishPos - barCenter) / 50);
      const tensionVis = Math.round(
        Math.max(15, Math.min(96, (inZone ? 42 : 76) + offsetNorm * 22 + (dartBoostTimer > 0 ? 14 : 0)))
      );

      this.struggleBarPos.set(Number(barPos.toFixed(1)));
      this.struggleFishPos.set(Number(fishPos.toFixed(1)));
      this.struggleInZone.set(inZone);
      this.struggleThrashing.set(dartBoostTimer > 0 || !inZone);
      this.struggleProgress.set(Math.round(progress));
      this.struggleDistanceM.set(Number(distM.toFixed(1)));
      this.struggleTension.set(tensionVis);

      // 4. Win or Escape outcome
      if (progress >= 100) {
        this.clearTimers();
        this.completeCatch(rolled);
      } else if (progress <= 0) {
        this.clearTimers();
        this.snapReason.set(
          rodTooWeak
            ? `${rolled.species.nameTh} สู้แรงเกินไป! เบ็ดระดับ ${rodTier} เอาไม่อยู่ (แนะนำเบ็ดระดับ ${reqTier} ขึ้นไป)`
            : `${rolled.species.nameTh} ว่ายหนีหลุดเบ็ดไปแล้ว! เลี้ยงแถบสีเขียวให้เกาะตัวปลาไว้ตลอดนะ`
        );
        this.phase.set('snapped');
        this.pendingCatch.set(null);
        this.onFishingAction?.('reset', this.activeSpot());
      }
    }, 25);
  }

  setHoldingReel(holding: boolean): void {
    if (this.phase() !== 'struggling') {
      this.isHoldingReel.set(false);
      return;
    }
    this.isHoldingReel.set(holding);
  }

  private completeCatch(rolled: RolledCatch): void {
    if (this.completingCatch) return;
    this.completingCatch = true;
    try {
      const spotId = this.activeSpotId() as ActiveFishingSpotId;
      const variant =
        (rolled.species.forcedVariant as FishVariantId | undefined) ??
        this.fishEvents.rollAndRecordVariant(spotId);
      const variantMeta = variant ? FISH_VARIANTS[variant] : null;
      const effectivePrice = variantMeta ? Math.round(rolled.price * variantMeta.priceMult) : rolled.price;

      const journalResult = this.journal.recordCatch({
        species: rolled.species,
        sizeCm: rolled.sizeCm,
        price: effectivePrice,
        isTrophy: rolled.isTrophy,
        hour: this.clock.currentHour(),
        timeBand: this.clock.timeBand(),
        weather: this.weather.activeWeather(),
        spot: this.activeSpotId(),
        bait: this.selectedBait(),
        variant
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
      let displayPrice = effectivePrice;
      let coinsGain = 0;

      if (this.inventory.canFit(weightKg)) {
        const added = this.inventory.addCaughtFish(
          rolled.species,
          rolled.sizeCm,
          rolled.isTrophy,
          this.inventory.nowMs(),
          variant
        );
        displayPrice = Math.round(this.market.estimateWholesalePrice(added) * (variantMeta?.priceMult ?? 1));
        storedInBag = true;
      } else {
        // Bag full fallback: auto-sell at 75% quick-sell so player never loses a catch
        coinsGain = Math.max(4, Math.round(effectivePrice * 0.75));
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

      // Award Angler Rank XP & check Mastery Gates (+ variant bonus XP if applicable)
      this.anglerRank.recordCatchForRank({
        species: rolled.species,
        spot: this.activeSpot(),
        timeBand: this.clock.timeBand(),
        weather: this.weather.activeWeather(),
        isNewSpecies: journalResult.isNewSpecies,
        isTrophy: rolled.isTrophy
      });
      if (variantMeta && variantMeta.xpBonus > 0) {
        this.anglerRank.awardBonusXp(variantMeta.xpBonus);
      }

      this.lastCatch.set({
        species: rolled.species,
        variant,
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
    } finally {
      this.completingCatch = false;
    }
  }

  // =========================================================================
  // DEV TESTING TOOLS (Coins / Reset Journal / Force Legendary / Seed Levels)
  // =========================================================================

  devAddCoins(amount = 5000): void {
    this.addCoins(amount);
    this.baitToast.set(`🛠️ [DEV] เพิ่ม +${amount.toLocaleString()} เหรียญแล้ว`);
    setTimeout(() => this.baitToast.set(null), 2500);
  }

  devAddBaits(amount = 50): void {
    const cur = this.data();
    const nextBaits: Record<BaitId, number> = {
      mixed: (cur.baits.mixed ?? 0) + amount,
      earthworm: (cur.baits.earthworm ?? 0) + amount,
      shrimp: (cur.baits.shrimp ?? 0) + amount,
      lure: (cur.baits.lure ?? 0) + amount,
      lantern: (cur.baits.lantern ?? 0) + amount,
      golden: (cur.baits.golden ?? 0) + amount
    };
    this.data.set({ ...cur, baits: nextBaits });
    this.saveToStorage();
    this.baitToast.set(`🛠️ [DEV] เพิ่มเหยื่อทุกชนิดอย่างละ +${amount} อันแล้ว!`);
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
    this.spotSelectorOpen.set(false);
    this.sceneSvc.confirmSwitchSpot.set(null);
    this.phase.set('closed');
    this.pendingCatch.set(null);
    this.lastCatch.set(null);
    this.isHoldingReel.set(false);
    this.onFishingAction?.('reset', this.activeSpot());
    this.onExitFishing?.();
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
