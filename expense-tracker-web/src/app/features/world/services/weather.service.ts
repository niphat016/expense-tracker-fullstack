import { Injectable, computed, isDevMode, signal } from '@angular/core';
import { WEATHER_LABELS, WorldWeatherKind } from '../fishing/fishing.config';

export type SceneWeatherKind = 'clear' | 'rain' | 'wind' | 'snow';

export interface WeatherForecastSlot {
  startMs: number;
  hour: number;
  labelHour: string;
  weather: WorldWeatherKind;
  sceneWeather: SceneWeatherKind;
  labelTh: string;
  icon: string;
}

export interface SeasonProfile {
  id: 'summer' | 'rainy' | 'winter';
  labelTh: string;
  /** Cumulative thresholds [clear, cloudy/wind, rain, snow] summing to 1.0 */
  clearMax: number;
  cloudyMax: number;
  rainMax: number;
}

export function getSeasonForMonth(month1To12: number): SeasonProfile {
  if (month1To12 >= 3 && month1To12 <= 5) {
    // ฤดูร้อน (มี.ค.–พ.ค.): แดดออก 65%, เมฆครึ้ม 22%, พายุฝนฤดูร้อน 13%, หิมะ 0%
    return { id: 'summer', labelTh: 'ฤดูร้อน', clearMax: 0.65, cloudyMax: 0.87, rainMax: 1.0 };
  }
  if (month1To12 >= 6 && month1To12 <= 10) {
    // ฤดูฝน (มิ.ย.–ต.ค.): ฟ้าใส 18%, เมฆครึ้ม 30%, ฝนตก 52%, หิมะ 0%
    return { id: 'rainy', labelTh: 'ฤดูฝน', clearMax: 0.18, cloudyMax: 0.48, rainMax: 1.0 };
  }
  // ฤดูหนาว (พ.ย.–ก.พ.): ฟ้าใส 42%, เมฆครึ้ม 26%, ฝนปรอย 10%, หิมะตก 22%
  return { id: 'winter', labelTh: 'ฤดูหนาว', clearMax: 0.42, cloudyMax: 0.68, rainMax: 0.78 };
}

function mapSceneToFishWeather(scene: SceneWeatherKind): WorldWeatherKind {
  if (scene === 'rain' || scene === 'snow') return 'rain';
  if (scene === 'wind') return 'cloudy';
  return 'clear';
}

@Injectable({ providedIn: 'root' })
export class WeatherService {
  readonly isDev =
    isDevMode() ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.search.includes('dev=1')));

  /** Dev-only forced weather override; null = seasonal random weather */
  readonly devWeatherOverride = signal<WorldWeatherKind | null>(null);
  /** Optional user visual override via top HUD weather button */
  readonly visualWeatherOverride = signal<SceneWeatherKind | null>(null);

  private readonly nowMs = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly currentSeason = computed<SeasonProfile>(() => {
    const d = new Date(this.nowMs());
    return getSeasonForMonth(d.getMonth() + 1);
  });

  /**
   * Seasonal deterministic-random weather for any timestamp (2-hour blocks).
   * Rolls clear / cloudy / rain / snow weighted by the real calendar month's season!
   */
  getSceneWeatherForTimestamp(ms: number): SceneWeatherKind {
    const d = new Date(ms);
    const season = getSeasonForMonth(d.getMonth() + 1);
    const blockIdx = Math.floor(ms / (2 * 60 * 60 * 1000));
    const daySeed = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
    const h = Math.abs(Math.sin(blockIdx * 12.9898 + daySeed * 78.233) * 43758.5453) % 1;
    if (h < season.clearMax) return 'clear';
    if (h < season.cloudyMax) return 'wind';
    if (h < season.rainMax) return 'rain';
    return 'snow';
  }

  getWeatherForTimestamp(ms: number): WorldWeatherKind {
    return mapSceneToFishWeather(this.getSceneWeatherForTimestamp(ms));
  }

  /** 24-hour forecast in 2-hour blocks (12 slots) matching the seasonal random weather 100% */
  getForecast24h(fromMs = this.nowMs()): WeatherForecastSlot[] {
    const twoHours = 2 * 60 * 60 * 1000;
    const baseBlockStart = Math.floor(fromMs / twoHours) * twoHours;
    const slots: WeatherForecastSlot[] = [];
    for (let i = 0; i < 12; i++) {
      const startMs = baseBlockStart + i * twoHours;
      const d = new Date(startMs);
      const hour = d.getHours();
      let sceneW: SceneWeatherKind;
      let fishW: WorldWeatherKind;

      if (i === 0 && this.devWeatherOverride() !== null) {
        fishW = this.devWeatherOverride()!;
        sceneW = fishW === 'rain' ? 'rain' : fishW === 'cloudy' ? 'wind' : 'clear';
      } else {
        sceneW = this.getSceneWeatherForTimestamp(startMs);
        fishW = mapSceneToFishWeather(sceneW);
      }

      slots.push({
        startMs,
        hour,
        labelHour: `${String(hour).padStart(2, '0')}:00`,
        weather: fishW,
        sceneWeather: sceneW,
        labelTh: sceneW === 'snow' ? 'หิมะตก' : WEATHER_LABELS[fishW],
        icon: sceneW === 'snow' ? '❄️' : sceneW === 'rain' ? '🌧️' : sceneW === 'wind' ? '⛅' : '☀️'
      });
    }
    return slots;
  }

  readonly activeWeather = computed<WorldWeatherKind>(() => {
    const ov = this.devWeatherOverride();
    if (ov !== null) return ov;
    return this.getWeatherForTimestamp(this.nowMs());
  });

  readonly weatherLabel = computed<string>(() => {
    const sw = this.sceneWeather();
    const base = sw === 'snow' ? 'หิมะตก' : WEATHER_LABELS[this.activeWeather()];
    return `${this.currentSeason().labelTh} • ${base}`;
  });

  /** Scene weather prop fed into WorldIslandComponent (supports clear, wind/cloudy, rain, snow!) */
  readonly sceneWeather = computed<SceneWeatherKind>(() => {
    const vis = this.visualWeatherOverride();
    if (vis) return vis;
    const ov = this.devWeatherOverride();
    if (ov !== null) return ov === 'rain' ? 'rain' : ov === 'cloudy' ? 'wind' : 'clear';
    return this.getSceneWeatherForTimestamp(this.nowMs());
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

  cycleVisualWeather(): SceneWeatherKind {
    const cur = this.sceneWeather();
    const order: SceneWeatherKind[] = ['clear', 'rain', 'wind', 'snow'];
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
