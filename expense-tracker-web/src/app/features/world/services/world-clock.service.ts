import { Injectable, computed, isDevMode, signal } from '@angular/core';
import { TIME_BAND_LABELS, WorldTimeBand, getTimeBandForHour } from '../fishing/fishing.config';

@Injectable({ providedIn: 'root' })
export class WorldClockService {
  readonly isDev =
    isDevMode() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('dev=1')));

  /** Dev-only locked hour override (0..23); null = live 12h=1-day game time derived from real clock */
  readonly devHourOverride = signal<number | null>(null);
  /** Visual preview kept null (HUD time is read-only & follows real 12h=1-day clock) */
  readonly visualPreviewTimeOfDay = signal<'day' | 'sunset' | 'night' | null>(null);

  private readonly tickMs = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Total in-game minutes (0..1439): 12 real hours = 1 full 24h in-game day (2x real clock) */
  private readonly gameTotalMinutes = computed<number>(() => {
    const ov = this.devHourOverride();
    if (ov !== null) return (((ov % 24) + 24) % 24) * 60;
    const d = new Date(this.tickMs());
    const realMins = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    return (realMins * 2) % 1440;
  });

  readonly currentHour = computed<number>(() => Math.floor(this.gameTotalMinutes() / 60) % 24);

  /** Continuous fractional in-game hour (0.0 - 23.99) for smooth East->West sun/moon arc */
  readonly fractionalHour = computed<number>(() => this.gameTotalMinutes() / 60);

  readonly formattedTime = computed<string>(() => {
    const ov = this.devHourOverride();
    if (ov !== null) return `${String(((ov % 24) + 24) % 24).padStart(2, '0')}:00 (Dev)`;
    const total = Math.floor(this.gameTotalMinutes());
    const hh = Math.floor(total / 60) % 24;
    const mm = total % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  });

  /** In-game time band (12 real hours = 1 game day: เช้า / กลางวัน / เย็น / ดึก) */
  readonly timeBand = computed<WorldTimeBand>(() => getTimeBandForHour(this.currentHour()));
  readonly timeBandLabel = computed<string>(() => TIME_BAND_LABELS[this.timeBand()]);

  /** Visual lighting mode for the 3D island (strictly follows in-game clock, read-only for players) */
  readonly visualTimeOfDay = computed<'day' | 'sunset' | 'night'>(() => {
    const band = this.timeBand();
    if (band === 'dawn' || band === 'dusk') return 'sunset';
    if (band === 'night') return 'night';
    return 'day';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      // 1 in-game minute = 30 real seconds -> poll every 15s for smooth updates
      this.timer = setInterval(() => this.tickMs.set(Date.now()), 15_000);
    }
  }

  cycleVisualPreview(): 'day' | 'sunset' | 'night' {
    const cur = this.visualTimeOfDay();
    const next: 'day' | 'sunset' | 'night' = cur === 'day' ? 'sunset' : cur === 'sunset' ? 'night' : 'day';
    this.visualPreviewTimeOfDay.set(next);
    return next;
  }

  resetVisualPreview(): void {
    this.visualPreviewTimeOfDay.set(null);
  }

  setDevHour(hour: number | null): void {
    if (!this.isDev) return;
    this.devHourOverride.set(hour === null ? null : ((Math.floor(hour) % 24) + 24) % 24);
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
