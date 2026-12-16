import { Injectable, computed, inject, signal } from '@angular/core';
import {
  EVENT_SPECIAL_REWARDS,
  FISH_VARIANTS,
  FISHING_EVENT_RULES,
  FishVariantId,
  FishVariantMeta,
  FishingEventId,
  FishingEventRule,
  VARIANT_PITY_CONFIG
} from './fishing-events.config';
import { ActiveFishingSpotId, FishRarity, FISHING_SPOTS, WorldWeatherKind } from './fishing.config';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';
import { IslandCalendarService } from '../events/island-calendar.service';
import { AnglerRankService } from './angler-rank.service';
import { AquariumService } from './aquarium.service';
import { WorldSfxService } from '../services/world-sfx.service';

export interface ActiveFishingEventView {
  rule: FishingEventRule;
  variant: FishVariantMeta;
  remainingGameMins: number;
  remainingLabelTh: string;
  spotNamesTh: string[];
}

export interface UpcomingFishingEventView {
  rule: FishingEventRule;
  variant: FishVariantMeta;
  startsInLabelTh: string;
  spotNamesTh: string[];
}

export interface PersistedFishingEventState {
  /** Catches made during an eligible active event without getting a variant (soft/hard pity counter) */
  variantPityCounter: number;
  totalVariantCatches: number;
  variantCounts: Partial<Record<FishVariantId, number>>;
  claimedRewardIds: string[];
}

function defaultEventState(): PersistedFishingEventState {
  return {
    variantPityCounter: 0,
    totalVariantCatches: 0,
    variantCounts: {},
    claimedRewardIds: []
  };
}

function isHourInRange(hour: number, startHour: number, endHour: number): boolean {
  if (startHour === 0 && endHour === 24) return true;
  if (startHour < endHour) return hour >= startHour && hour < endHour;
  return hour >= startHour || hour < endHour;
}

function minutesRemainingInRange(gameMins: number, startHour: number, endHour: number): number {
  if (startHour === 0 && endHour === 24) return Math.max(1, 1440 - gameMins);
  const endMins = endHour * 60;
  if (startHour < endHour) return Math.max(1, endMins - gameMins);
  // Wrap-around (e.g. 20:00 -> 05:00)
  if (gameMins >= startHour * 60) return 1440 - gameMins + endMins;
  return Math.max(1, endMins - gameMins);
}

function formatGameAndRealDuration(gameMins: number): string {
  // 12 real hours = 24 game hours -> 1 real minute = 2 game minutes
  const realMins = Math.max(1, Math.round(gameMins / 2));
  const rh = Math.floor(realMins / 60);
  const rm = realMins % 60;
  if (rh > 0) return `เหลือ ${rh} ชม. ${rm} นาที`;
  return `เหลือ ${rm} นาที`;
}

/**
 * Manages rotating in-game fishing events, Axis-2 fish variants, soft/hard pity,
 * event board schedules, and lightweight 3D atmosphere cues.
 * Strictly driven by in-game clock (WorldClockService), in-game weather, and IslandCalendarService.
 */
@Injectable({ providedIn: 'root' })
export class FishingEventService {
  private readonly clock = inject(WorldClockService);
  private readonly weather = inject(WeatherService);
  private readonly islandCal = inject(IslandCalendarService);
  private readonly anglerRank = inject(AnglerRankService);
  private readonly aquarium = inject(AquariumService);
  private readonly sfx = inject(WorldSfxService);

  private storageKey = 'spendly_fish_events_v1_guest';
  private claimLock = false;

  readonly isBoardOpen = signal<boolean>(false);
  readonly state = signal<PersistedFishingEventState>(defaultEventState());
  readonly feedbackText = signal<string | null>(null);
  private fbTimer: ReturnType<typeof setTimeout> | null = null;

  /** Current in-game day index (2 game days per real day from shared epoch) */
  readonly gameDayIndex = computed<number>(() => {
    const d = this.islandCal.getIslandDate(new Date());
    const halfDay = new Date().getHours() >= 12 ? 1 : 0;
    return Math.abs(d.totalIslandDays * 2 + halfDay);
  });

  readonly activeEvents = computed<ActiveFishingEventView[]>(() => {
    const hour = this.clock.currentHour();
    const gameMins = Math.floor(this.clock.fractionalHour() * 60);
    const w: WorldWeatherKind = this.weather.activeWeather();
    const dayIdx = this.gameDayIndex();
    const islandDate = this.islandCal.getIslandDate(new Date());

    const active: ActiveFishingEventView[] = [];
    for (const rule of FISHING_EVENT_RULES) {
      if (!isHourInRange(hour, rule.startHour, rule.endHour)) continue;
      if (rule.dayCycleMod && rule.dayCycleValues) {
        if (!rule.dayCycleValues.includes(dayIdx % rule.dayCycleMod)) continue;
      }
      if (rule.islandSeasonDays && !rule.islandSeasonDays.includes(islandDate.dayInSeason)) continue;
      if (rule.requiredWeathers && !rule.requiredWeathers.includes(w)) continue;

      const remMins = minutesRemainingInRange(gameMins, rule.startHour, rule.endHour);
      active.push({
        rule,
        variant: FISH_VARIANTS[rule.variantId],
        remainingGameMins: remMins,
        remainingLabelTh: formatGameAndRealDuration(remMins),
        spotNamesTh: rule.spots.map((sid) => FISHING_SPOTS.find((s) => s.id === sid)?.nameTh ?? sid)
      });
    }
    return active.sort((a, b) => b.rule.atmosphere.priority - a.rule.atmosphere.priority);
  });

  readonly upcomingEvents = computed<UpcomingFishingEventView[]>(() => {
    const activeIds = new Set(this.activeEvents().map((e) => e.rule.id));
    const curHour = this.clock.fractionalHour();
    return FISHING_EVENT_RULES.filter((r) => !activeIds.has(r.id)).map((rule) => {
      let hoursUntil = rule.startHour - curHour;
      if (hoursUntil <= 0) hoursUntil += 24;
      const realMins = Math.max(1, Math.round((hoursUntil * 60) / 2));
      const rh = Math.floor(realMins / 60);
      const rm = realMins % 60;
      const startsInLabelTh =
        rule.requiredWeathers
          ? `รอสภาพอากาศตรงเงื่อนไข (${rule.conditionTh})`
          : rh > 0
            ? `รอบถัดไป ~${rh} ชม. ${rm} นาที`
            : `รอบถัดไป ~${rm} นาที`;
      return {
        rule,
        variant: FISH_VARIANTS[rule.variantId],
        startsInLabelTh,
        spotNamesTh: rule.spots.map((sid) => FISHING_SPOTS.find((s) => s.id === sid)?.nameTh ?? sid)
      };
    });
  });

  /** Highest-priority active event's 3D atmosphere cue (or null when calm) */
  readonly sceneAtmosphere = computed(() => {
    const list = this.activeEvents();
    return list.length > 0 ? list[0].rule.atmosphere : null;
  });

  /** Warm player-facing pity status without exposing raw probability formulas */
  readonly pityHintTh = computed<string>(() => {
    const p = this.state().variantPityCounter;
    if (p >= VARIANT_PITY_CONFIG.hardPityAt - 1) return '✨ กระแสน้ำพิเศษเข้มข้นสุดขีด! การจับครั้งถัดไปในโซนอีเวนต์พบปลาพิเศษแน่นอน';
    if (p >= VARIANT_PITY_CONFIG.softPityStart) return '🌊 สัมผัสได้ถึงกระแสน้ำพิเศษกำลังก่อตัว... โอกาสพบปลาสถานะพิเศษสูงขึ้น!';
    return '🎣 ตกปลาในโซนอีเวนต์อย่างต่อเนื่องเพื่อสะสมพลังดึงดูดปลาสถานะพิเศษ';
  });

  readonly claimableRewardCount = computed<number>(() => {
    const claimed = new Set(this.state().claimedRewardIds);
    return EVENT_SPECIAL_REWARDS.filter((r) => !claimed.has(r.id) && this.getRewardProgress(r.id) >= r.targetVariantCatches).length;
  });

  initForUser(userId: number): void {
    this.storageKey = `spendly_fish_events_v1_${userId || 'guest'}`;
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const p = JSON.parse(raw) as Partial<PersistedFishingEventState>;
        this.state.set({
          variantPityCounter: typeof p.variantPityCounter === 'number' ? p.variantPityCounter : 0,
          totalVariantCatches: typeof p.totalVariantCatches === 'number' ? p.totalVariantCatches : 0,
          variantCounts: p.variantCounts && typeof p.variantCounts === 'object' ? p.variantCounts : {},
          claimedRewardIds: Array.isArray(p.claimedRewardIds) ? p.claimedRewardIds : []
        });
        return;
      }
    } catch {}
    this.state.set(defaultEventState());
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state()));
    } catch {}
  }

  openBoard(): void {
    this.sfx.playTap();
    this.isBoardOpen.set(true);
  }

  closeBoard(): void {
    this.isBoardOpen.set(false);
  }

  /** Returns active events affecting a specific fishing spot */
  getActiveEventsForSpot(spotId: ActiveFishingSpotId): ActiveFishingEventView[] {
    return this.activeEvents().filter((e) => e.rule.spots.includes(spotId));
  }

  /** Axis-1 rarity weight multiplier contributed by active events at this spot */
  getRarityMultiplierForSpot(spotId: ActiveFishingSpotId, rarity: FishRarity): number {
    let mult = 1.0;
    for (const ev of this.getActiveEventsForSpot(spotId)) {
      const b = ev.rule.rarityBoosts[rarity];
      if (b && b > mult) mult = b;
    }
    return mult;
  }

  /**
   * Axis-2 Event Variant Roll with Soft Pity & Hard Pity (no real-money boosts!).
   * Persists pity counter & variant statistics safely.
   */
  rollAndRecordVariant(spotId: ActiveFishingSpotId): FishVariantId | undefined {
    const eligible = this.getActiveEventsForSpot(spotId);
    if (eligible.length === 0) return undefined;

    // Pick highest-priority eligible event (or random among tied)
    const chosen = eligible[0];
    const cur = this.state();
    const nextAttempt = cur.variantPityCounter + 1;

    let prob = chosen.rule.baseVariantChance;
    if (nextAttempt >= VARIANT_PITY_CONFIG.hardPityAt) {
      prob = 1.0;
    } else if (nextAttempt >= VARIANT_PITY_CONFIG.softPityStart) {
      prob = Math.min(
        0.95,
        prob + (nextAttempt - VARIANT_PITY_CONFIG.softPityStart + 1) * VARIANT_PITY_CONFIG.softPityStepBonus
      );
    }

    if (Math.random() < prob) {
      const vid = chosen.rule.variantId;
      const nextCounts = { ...cur.variantCounts, [vid]: (cur.variantCounts[vid] ?? 0) + 1 };
      this.state.set({
        ...cur,
        variantPityCounter: 0,
        totalVariantCatches: cur.totalVariantCatches + 1,
        variantCounts: nextCounts
      });
      this.save();
      return vid;
    }

    this.state.set({ ...cur, variantPityCounter: nextAttempt });
    this.save();
    return undefined;
  }

  getRewardProgress(rewardId: string): number {
    const cfg = EVENT_SPECIAL_REWARDS.find((r) => r.id === rewardId);
    if (!cfg) return 0;
    const st = this.state();
    if (cfg.id === 'ev_rew_moon_or_star') {
      return (st.variantCounts['moonlit'] ?? 0) + (st.variantCounts['starfall'] ?? 0);
    }
    if (cfg.requiredVariant) {
      return st.variantCounts[cfg.requiredVariant] ?? 0;
    }
    return st.totalVariantCatches;
  }

  isRewardClaimed(rewardId: string): boolean {
    return this.state().claimedRewardIds.includes(rewardId);
  }

  /** Idempotent reward claim (prevents double-claiming!) */
  claimEventReward(rewardId: string): boolean {
    if (this.claimLock) return false;
    this.claimLock = true;
    try {
      const cfg = EVENT_SPECIAL_REWARDS.find((r) => r.id === rewardId);
      if (!cfg) return false;
      const cur = this.state();
      if (cur.claimedRewardIds.includes(rewardId)) return false;
      if (this.getRewardProgress(rewardId) < cfg.targetVariantCatches) return false;

      this.state.set({
        ...cur,
        claimedRewardIds: [...cur.claimedRewardIds, rewardId]
      });
      this.save();

      if (cfg.rewardAnglerXp > 0) {
        this.anglerRank.awardBonusXp(cfg.rewardAnglerXp);
      }
      if (cfg.rewardDecorId || cfg.rewardTitleTh) {
        const aqCur = this.aquarium.state();
        const nextUnlocked = [...aqCur.unlockedDecors];
        const nextActive = [...aqCur.activeDecors];
        if (cfg.rewardDecorId && !nextUnlocked.includes(cfg.rewardDecorId)) {
          nextUnlocked.push(cfg.rewardDecorId);
          nextActive.push(cfg.rewardDecorId);
        }
        this.aquarium.state.set({
          ...aqCur,
          unlockedDecors: nextUnlocked,
          activeDecors: nextActive,
          activeTitleTh: cfg.rewardTitleTh ?? aqCur.activeTitleTh
        });
      }
      this.sfx.playTap();
      this.feedbackText.set(`รับรางวัล "${cfg.titleTh}" สำเร็จ! (+${cfg.rewardAnglerXp} Angler XP)`);
      if (this.fbTimer) clearTimeout(this.fbTimer);
      this.fbTimer = setTimeout(() => this.feedbackText.set(null), 3200);
      return true;
    } finally {
      this.claimLock = false;
    }
  }

  getVariantMeta(id?: FishVariantId): FishVariantMeta | null {
    return id ? FISH_VARIANTS[id] ?? null : null;
  }
}
