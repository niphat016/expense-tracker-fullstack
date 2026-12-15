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

  /** Dev-only locked hour override (0..23); null = live real device time */
  readonly devHourOverride = signal<number | null>(null);
  /** Visual-only preview override (from the top HUD sun/moon button) — does NOT affect fish! */
  readonly visualPreviewTimeOfDay = signal<'day' | 'sunset' | 'night' | null>(null);

  private readonly tickMs = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly currentHour = computed<number>(() => {
    const ov = this.devHourOverride();
    if (ov !== null) return ((ov % 24) + 24) % 24;
    return new Date(this.tickMs()).getHours();
  });

  /** Continuous fractional hour (0.0 - 23.99) for smooth real-time East->West sun/moon arc */
  readonly fractionalHour = computed<number>(() => {
    const ov = this.devHourOverride();
    if (ov !== null) return ((ov % 24) + 24) % 24;
    const d = new Date(this.tickMs());
    return d.getHours() + d.getMinutes() / 60;
  });

  readonly formattedTime = computed<string>(() => {
    const ov = this.devHourOverride();
    if (ov !== null) return `${String(ov).padStart(2, '0')}:00 (Dev)`;
    const d = new Date(this.tickMs());
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  /** Real (or dev-locked) time band used for fish spawning */
  readonly timeBand = computed<WorldTimeBand>(() => getTimeBandForHour(this.currentHour()));
  readonly timeBandLabel = computed<string>(() => TIME_BAND_LABELS[this.timeBand()]);

  /** Visual lighting mode for the 3D island (auto matches real time unless user clicks visual preview button) */
  readonly visualTimeOfDay = computed<'day' | 'sunset' | 'night'>(() => {
    const preview = this.visualPreviewTimeOfDay();
    if (preview) return preview;
    const band = this.timeBand();
    if (band === 'dawn' || band === 'dusk') return 'sunset';
    if (band === 'night') return 'night';
    return 'day';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.timer = setInterval(() => this.tickMs.set(Date.now()), 30_000);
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
