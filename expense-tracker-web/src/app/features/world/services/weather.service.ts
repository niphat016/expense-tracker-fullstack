import { Injectable, computed, isDevMode, signal } from '@angular/core';
import { WEATHER_LABELS, WorldWeatherKind } from '../fishing/fishing.config';

export interface WeatherForecastSlot {
  startMs: number;
  hour: number;
  labelHour: string;
  weather: WorldWeatherKind;
  labelTh: string;
  icon: string;
}

@Injectable({ providedIn: 'root' })
export class WeatherService {
  readonly isDev =
    isDevMode() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('dev=1')));

  /** Dev-only forced weather override; null = deterministic clock-based weather */
  readonly devWeatherOverride = signal<WorldWeatherKind | null>(null);
  /** Optional user visual override via top HUD weather button */
  readonly visualWeatherOverride = signal<'clear' | 'rain' | 'wind' | 'snow' | null>(null);

  private readonly nowMs = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  /**
   * Deterministic weather changing in 2-hour blocks (1-3h cadence) based purely on timestamp (no external API).
   * Distribution: ~50% clear, ~30% cloudy, ~20% rain.
   */
  /** Pure deterministic weather lookup for any timestamp (2-hour blocks, no external API) */
  getWeatherForTimestamp(ms: number): WorldWeatherKind {
    const blockIdx = Math.floor(ms / (2 * 60 * 60 * 1000));
    const h = Math.abs(Math.sin(blockIdx * 12.9898 + 78.233) * 43758.5453) % 1;
    if (h < 0.50) return 'clear';
    if (h < 0.80) return 'cloudy';
    return 'rain';
  }

  /** 24-hour forecast in 2-hour blocks (12 slots) using the exact same weather function */
  getForecast24h(fromMs = this.nowMs()): WeatherForecastSlot[] {
    const twoHours = 2 * 60 * 60 * 1000;
    const baseBlockStart = Math.floor(fromMs / twoHours) * twoHours;
    const slots: WeatherForecastSlot[] = [];
    for (let i = 0; i < 12; i++) {
      const startMs = baseBlockStart + i * twoHours;
      const d = new Date(startMs);
      const hour = d.getHours();
      const w = i === 0 && this.devWeatherOverride() !== null
        ? this.devWeatherOverride()!
        : this.getWeatherForTimestamp(startMs);
      slots.push({
        startMs,
        hour,
        labelHour: `${String(hour).padStart(2, '0')}:00`,
        weather: w,
        labelTh: WEATHER_LABELS[w],
        icon: w === 'rain' ? '🌧️' : w === 'cloudy' ? '⛅' : '☀️'
      });
    }
    return slots;
  }

  readonly activeWeather = computed<WorldWeatherKind>(() => {
    const ov = this.devWeatherOverride();
    if (ov !== null) return ov;
    return this.getWeatherForTimestamp(this.nowMs());
  });

  readonly weatherLabel = computed<string>(() => WEATHER_LABELS[this.activeWeather()]);

  /** Scene weather prop fed into WorldIslandComponent */
  readonly sceneWeather = computed<'clear' | 'rain' | 'wind' | 'snow'>(() => {
    const vis = this.visualWeatherOverride();
    if (vis) return vis;
    const w = this.activeWeather();
    if (w === 'rain') return 'rain';
    if (w === 'cloudy') return 'wind';
    return 'clear';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.timer = setInterval(() => this.nowMs.set(Date.now()), 60_000);
    }
  }

  setDevWeather(w: WorldWeatherKind | null): void {
    if (!this.isDev) return;
    this.devWeatherOverride.set(w);
    this.visualWeatherOverride.set(null);
  }

  cycleVisualWeather(): 'clear' | 'rain' | 'wind' | 'snow' {
    const cur = this.sceneWeather();
    const order: ('clear' | 'rain' | 'wind' | 'snow')[] = ['clear', 'rain', 'wind', 'snow'];
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.visualWeatherOverride.set(next);
    return next;
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
