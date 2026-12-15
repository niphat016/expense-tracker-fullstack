import { Injectable, computed, inject, isDevMode, signal } from '@angular/core';
import {
  EVENTS_CATALOG,
  EventDateRule,
  EventRewardItem,
  REMOTE_EVENTS_CONFIG_URL,
  WorldEventConfig
} from './events.config';
import { IslandCalendarService } from './island-calendar.service';
import { WorldSfxService } from '../services/world-sfx.service';

export interface UpcomingEventItem {
  event: WorldEventConfig;
  isActiveNow: boolean;
  daysUntil: number;
  startDateIso: string;
  endDateIso: string;
  occurrenceYear: number;
}

export interface PersistedEventClaimState {
  claimedKeys: Record<string, string>;
  loginDaysByOccurrence: Record<string, string[]>;
  maxSeenTimestampMs: number;
  totalEventGems: number;
  unlockedDecorIds: string[];
}

function defaultClaimState(): PersistedEventClaimState {
  return {
    claimedKeys: {},
    loginDaysByOccurrence: {},
    maxSeenTimestampMs: 0,
    totalEventGems: 0,
    unlockedDecorIds: []
  };
}

export function formatIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getNthWeekdayDayOfMonth(year: number, month1To12: number, weekday0To6: number, nth: number): number {
  const firstDow = new Date(year, month1To12 - 1, 1).getDay();
  const offset = (weekday0To6 - firstDow + 7) % 7;
  return 1 + offset + (nth - 1) * 7;
}

@Injectable({ providedIn: 'root' })
export class EventCalendarService {
  private readonly islandCal = inject(IslandCalendarService);
  private readonly sfx = inject(WorldSfxService);

  readonly isDev =
    isDevMode() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('dev=1')));

  private storageKey = 'spendly_events_v1_guest';
  private ticker: ReturnType<typeof setInterval> | null = null;

  readonly catalog = signal<WorldEventConfig[]>(EVENTS_CATALOG);
  readonly claimState = signal<PersistedEventClaimState>(defaultClaimState());
  readonly clockRollbackWarning = signal<boolean>(false);
  readonly claimToast = signal<string | null>(null);

  /** UI modal state */
  readonly detailEvent = signal<WorldEventConfig | null>(null);
  readonly calendarOpen = signal<boolean>(false);

  /** Live clock tick (updates every 1s for New Year midnight countdown) */
  private readonly liveNowMs = signal<number>(Date.now());
  private fakeDateBaseRealMs = 0;

  /** Dev controls */
  readonly devFakeDateIso = signal<string | null>(null);
  readonly devForcedEventId = signal<string | null>(null);
  readonly devDisabledIds = signal<string[]>([]);

  readonly currentDate = computed<Date>(() => {
    const fake = this.devFakeDateIso();
    if (fake) {
      const base = Date.parse(fake);
      if (!Number.isNaN(base)) {
        const elapsed = Math.max(0, this.liveNowMs() - this.fakeDateBaseRealMs);
        return new Date(base + elapsed);
      }
    }
    return new Date(this.liveNowMs());
  });

  readonly currentIslandDate = computed(() => this.islandCal.getIslandDate(this.currentDate()));
  readonly currentMoonPhase = computed(() => this.islandCal.getMoonPhase(this.currentDate()));

  readonly activeEvents = computed<WorldEventConfig[]>(() => {
    const now = this.currentDate();
    const forcedId = this.devForcedEventId();
    const disabled = this.devDisabledIds();
    const list = this.catalog().filter((ev) => {
      if (disabled.includes(ev.id)) return false;
      if (forcedId === ev.id) return true;
      return this.isEventActiveOnDate(ev, now);
    });
    // Prioritize implemented festivals (New Year / Christmas) first
    return list.sort((a, b) => Number(b.implementedInPhase) - Number(a.implementedInPhase));
  });

  readonly isNewYearActive = computed(() => this.activeEvents().some((e) => e.id === 'new-year'));
  readonly isChristmasActive = computed(() => this.activeEvents().some((e) => e.id === 'christmas'));
  readonly isCalmFestivalActive = computed(() => this.activeEvents().some((e) => !!e.calmTheme));

  /** Countdown to midnight (00:00:00) on Dec 31 (or when New Year is active before Jan 1) */
  readonly newYearCountdown = computed<{ labelTh: string; timeText: string; isMidnightReached: boolean } | null>(() => {
    if (!this.isNewYearActive()) return null;
    const d = this.currentDate();
    if (d.getMonth() === 11 && d.getDate() === 31) {
      const nextYear = d.getFullYear() + 1;
      const target = new Date(nextYear, 0, 1, 0, 0, 0).getTime();
      const diffSec = Math.max(0, Math.floor((target - d.getTime()) / 1000));
      const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
      const ss = String(diffSec % 60).padStart(2, '0');
      return {
        labelTh: `นับถอยหลังสู่ปีใหม่ ${nextYear}`,
        timeText: `${hh}:${mm}:${ss}`,
        isMidnightReached: diffSec <= 0
      };
    }
    return {
      labelTh: `สวัสดีปีใหม่ ${d.getFullYear()}!`,
      timeText: '00:00:00',
      isMidnightReached: true
    };
  });

  /** Upcoming 60-day festival schedule */
  readonly upcoming60Days = computed<UpcomingEventItem[]>(() => {
    const base = this.currentDate();
    const startOfToday = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0);
    const disabled = this.devDisabledIds();
    const forcedId = this.devForcedEventId();
    const results: UpcomingEventItem[] = [];

    for (const ev of this.catalog()) {
      if (disabled.includes(ev.id)) continue;

      if (forcedId === ev.id) {
        const iso = formatIsoDateLocal(startOfToday);
        results.push({
          event: ev,
          isActiveNow: true,
          daysUntil: 0,
          startDateIso: iso,
          endDateIso: iso,
          occurrenceYear: startOfToday.getFullYear()
        });
        continue;
      }

      // Scan next 60 days to find earliest active day for this event
      let firstOffset = -1;
      let lastOffset = -1;
      for (let off = 0; off <= 60; off++) {
        const probe = new Date(startOfToday.getTime() + off * 86400000);
        if (this.isEventActiveOnDate(ev, probe)) {
          if (firstOffset === -1) firstOffset = off;
          lastOffset = off;
        } else if (firstOffset !== -1) {
          break;
        }
      }

      if (firstOffset !== -1) {
        const startD = new Date(startOfToday.getTime() + firstOffset * 86400000);
        const endD = new Date(startOfToday.getTime() + lastOffset * 86400000);
        results.push({
          event: ev,
          isActiveNow: firstOffset === 0,
          daysUntil: firstOffset,
          startDateIso: formatIsoDateLocal(startD),
          endDateIso: formatIsoDateLocal(endD),
          occurrenceYear: startD.getFullYear()
        });
      }
    }

    return results.sort((a, b) => a.daysUntil - b.daysUntil || Number(b.event.implementedInPhase) - Number(a.event.implementedInPhase));
  });

  /** Events whose table dates are null (pending official verification) */
  readonly pendingVerificationEvents = computed<WorldEventConfig[]>(() =>
    this.catalog().filter((ev) => ev.statusTag === 'รอตรวจสอบ')
  );

  /** Primary banner item shown on the island HUD */
  readonly bannerItem = computed<UpcomingEventItem | null>(() => {
    const list = this.upcoming60Days();
    if (list.length === 0) return null;
    // Prefer active implemented event, then any active event, then nearest upcoming major festival
    return (
      list.find((x) => x.isActiveNow && x.event.implementedInPhase) ??
      list.find((x) => x.isActiveNow) ??
      list.find((x) => x.event.dateRule.type !== 'moonPhase' && x.event.dateRule.type !== 'islandCalendar') ??
      list[0]
    );
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.ticker = setInterval(() => this.liveNowMs.set(Date.now()), 1000);
    }
  }

  initForUser(userId: number, serverNowMs?: number): void {
    this.storageKey = `spendly_events_v1_${userId || 'guest'}`;
    this.loadClaimState();
    this.recordSeenTimestamp(serverNowMs ?? Date.now());
    this.recordDailyLoginForActiveFestivals();
    void this.tryLoadRemoteConfig();
  }

  /** Optional remote config loader with safe fallback to built-in EVENTS_CATALOG */
  private async tryLoadRemoteConfig(): Promise<void> {
    if (typeof fetch !== 'function') return;
    try {
      const res = await fetch(REMOTE_EVENTS_CONFIG_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const serverDateHdr = res.headers.get('Date');
      if (serverDateHdr) {
        const parsedServerMs = Date.parse(serverDateHdr);
        if (!Number.isNaN(parsedServerMs)) this.recordSeenTimestamp(parsedServerMs);
      }
      const json = (await res.json()) as unknown;
      if (Array.isArray(json) && json.length > 0) {
        this.catalog.set(json as WorldEventConfig[]);
      }
    } catch {
      // Safe fallback: keep built-in EVENTS_CATALOG
    }
  }

  private loadClaimState(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedEventClaimState>;
        const def = defaultClaimState();
        this.claimState.set({
          ...def,
          ...parsed,
          claimedKeys: parsed.claimedKeys ?? {},
          loginDaysByOccurrence: parsed.loginDaysByOccurrence ?? {},
          unlockedDecorIds: Array.isArray(parsed.unlockedDecorIds) ? parsed.unlockedDecorIds : []
        });
        return;
      }
    } catch {}
    this.claimState.set(defaultClaimState());
  }

  private saveClaimState(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.claimState()));
    } catch {}
  }

  /**
   * Anti-clock-rollback guard:
   * Locks against device clock being rolled backward past maxSeenTimestampMs (5-min grace).
   * Ignored only when dev fake date is explicitly active.
   */
  private recordSeenTimestamp(nowMs: number): void {
    const cur = this.claimState();
    if (!this.devFakeDateIso() && cur.maxSeenTimestampMs > 0 && nowMs < cur.maxSeenTimestampMs - 5 * 60 * 1000) {
      this.clockRollbackWarning.set(true);
      return;
    }
    this.clockRollbackWarning.set(false);
    if (nowMs > cur.maxSeenTimestampMs) {
      this.claimState.set({ ...cur, maxSeenTimestampMs: nowMs });
      this.saveClaimState();
    }
  }

  private getOccurrenceKey(event: WorldEventConfig, date: Date): string {
    // For year-wrapping New Year (Dec 31 -> Jan 2), group under the incoming new year!
    if (event.id === 'new-year' && date.getMonth() === 11 && date.getDate() === 31) {
      return `${event.id}_${date.getFullYear() + 1}`;
    }
    if (event.dateRule.type === 'moonPhase') {
      return `${event.id}_${date.getFullYear()}_${date.getMonth() + 1}`;
    }
    if (event.dateRule.type === 'islandCalendar') {
      const isl = this.islandCal.getIslandDate(date);
      return `${event.id}_iy${isl.islandYear}_${isl.season}`;
    }
    return `${event.id}_${date.getFullYear()}`;
  }

  recordDailyLoginForActiveFestivals(): void {
    const d = this.currentDate();
    const todayIso = formatIsoDateLocal(d);
    const active = this.activeEvents();
    if (active.length === 0) return;

    const cur = this.claimState();
    let changed = false;
    const nextLogin = { ...cur.loginDaysByOccurrence };

    for (const ev of active) {
      const occKey = this.getOccurrenceKey(ev, d);
      const list = nextLogin[occKey] ?? [];
      if (!list.includes(todayIso)) {
        nextLogin[occKey] = [...list, todayIso];
        changed = true;
      }
    }
    if (changed) {
      this.claimState.set({ ...cur, loginDaysByOccurrence: nextLogin });
      this.saveClaimState();
    }
  }

  getLoginStreakForEvent(event: WorldEventConfig): number {
    const occKey = this.getOccurrenceKey(event, this.currentDate());
    return (this.claimState().loginDaysByOccurrence[occKey] ?? []).length;
  }

  isRewardClaimed(event: WorldEventConfig, reward: EventRewardItem): boolean {
    const key = `${this.getOccurrenceKey(event, this.currentDate())}_${reward.id}`;
    return !!this.claimState().claimedKeys[key];
  }

  canClaimReward(event: WorldEventConfig, reward: EventRewardItem): boolean {
    if (this.clockRollbackWarning() && !this.devFakeDateIso()) return false;
    if (!this.activeEvents().some((e) => e.id === event.id)) return false;
    if (this.isRewardClaimed(event, reward)) return false;
    if (reward.loginDayRequired && this.getLoginStreakForEvent(event) < reward.loginDayRequired) {
      return false;
    }
    return true;
  }

  claimReward(event: WorldEventConfig, reward: EventRewardItem): boolean {
    if (!this.canClaimReward(event, reward)) return false;
    const cur = this.claimState();
    const key = `${this.getOccurrenceKey(event, this.currentDate())}_${reward.id}`;
    const nextDecors =
      reward.decorId && !cur.unlockedDecorIds.includes(reward.decorId)
        ? [...cur.unlockedDecorIds, reward.decorId]
        : cur.unlockedDecorIds;

    this.claimState.set({
      ...cur,
      claimedKeys: { ...cur.claimedKeys, [key]: new Date().toISOString() },
      totalEventGems: cur.totalEventGems + (reward.gems ?? 0),
      unlockedDecorIds: nextDecors
    });
    this.saveClaimState();

    if (!event.calmTheme) {
      this.sfx.playXpReward();
    }
    this.claimToast.set(`🎁 รับรางวัลสำเร็จ: ${reward.labelTh}`);
    setTimeout(() => this.claimToast.set(null), 3500);
    return true;
  }

  /** Pure config-driven date matcher supporting all 5 date types */
  isEventActiveOnDate(event: WorldEventConfig, date: Date): boolean {
    return this.matchesRule(event.dateRule, date);
  }

  private matchesRule(rule: EventDateRule, date: Date): boolean {
    const y = date.getFullYear();
    const m = date.getMonth() + 1;
    const d = date.getDate();
    const iso = formatIsoDateLocal(date);

    switch (rule.type) {
      case 'fixed': {
        const dur = Math.max(1, rule.durationDays ?? 1);
        // Check both current year and previous year (handles Dec 31 -> Jan 2 year wrap!)
        for (const checkYear of [y, y - 1]) {
          const startMs = new Date(checkYear, rule.month - 1, rule.day, 0, 0, 0).getTime();
          const probeMs = new Date(y, m - 1, d, 0, 0, 0).getTime();
          const diffDays = Math.round((probeMs - startMs) / 86400000);
          if (diffDays >= 0 && diffDays < dur) return true;
        }
        return false;
      }
      case 'nthWeekday': {
        const dur = Math.max(1, rule.durationDays ?? 1);
        const startDay = getNthWeekdayDayOfMonth(y, rule.month, rule.weekday, rule.nth);
        const startMs = new Date(y, rule.month - 1, startDay, 0, 0, 0).getTime();
        const probeMs = new Date(y, m - 1, d, 0, 0, 0).getTime();
        const diffDays = Math.round((probeMs - startMs) / 86400000);
        return diffDays >= 0 && diffDays < dur;
      }
      case 'table': {
        const entry = rule.datesByYear[y];
        if (!entry) return false; // null or missing year -> NEVER guessed!
        return iso >= entry.start && iso <= entry.end;
      }
      case 'moonPhase': {
        const mp = this.islandCal.getMoonPhase(date);
        return rule.phase === 'full' && mp.isFullMoon;
      }
      case 'islandCalendar': {
        const isl = this.islandCal.getIslandDate(date);
        if (rule.season !== 'any' && isl.season !== rule.season) return false;
        return isl.dayInSeason >= rule.startIslandDay && isl.dayInSeason <= rule.endIslandDay;
      }
      default:
        return false;
    }
  }

  // =========================================================================
  // UI & DEV CONTROLS
  // =========================================================================

  openDetail(ev: WorldEventConfig): void {
    if (!ev.calmTheme) this.sfx.playTap();
    this.detailEvent.set(ev);
  }

  closeDetail(): void {
    this.detailEvent.set(null);
  }

  openCalendar(): void {
    this.sfx.playTap();
    this.calendarOpen.set(true);
  }

  closeCalendar(): void {
    this.calendarOpen.set(false);
  }

  devSetFakeDate(iso: string | null): void {
    if (!this.isDev) return;
    this.devFakeDateIso.set(iso);
    this.fakeDateBaseRealMs = Date.now();
    this.liveNowMs.set(Date.now());
    this.recordDailyLoginForActiveFestivals();
  }

  devForceEvent(id: string | null): void {
    if (!this.isDev) return;
    this.devForcedEventId.set(id);
    this.recordDailyLoginForActiveFestivals();
  }

  devToggleDisableEvent(id: string): void {
    if (!this.isDev) return;
    const cur = this.devDisabledIds();
    this.devDisabledIds.set(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
  }

  dispose(): void {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }
}
