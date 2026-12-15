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

interface CachedRealWeather {
  fetchedAtMs: number;
  currentCode: number;
  tempC: number | null;
  hourlyCodes: number[];
}

const CACHE_KEY = 'spendly_world_real_weather_v1';
const CACHE_TTL_MS = 30 * 60 * 1000;

function mapWmoToScene(code: number): SceneWeatherKind {
  // WMO Weather interpretation codes (Open-Meteo)
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) return 'rain';
  if (code >= 2 && code <= 48) return 'wind'; // cloudy / overcast / fog
  return 'clear';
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

  /** Dev-only forced weather override; null = live real-world weather (with deterministic fallback) */
  readonly devWeatherOverride = signal<WorldWeatherKind | null>(null);
  /** Optional user visual override via top HUD weather button */
  readonly visualWeatherOverride = signal<SceneWeatherKind | null>(null);

  /** Live real-world weather from Open-Meteo (null until fetched or when offline) */
  readonly liveRealSceneWeather = signal<SceneWeatherKind | null>(null);
  readonly liveTempC = signal<number | null>(null);
  readonly liveHourlyCodes = signal<number[]>([]);

  private readonly nowMs = signal<number>(Date.now());
  private timer: ReturnType<typeof setInterval> | null = null;

  /** Deterministic fallback weather (2-hour blocks) when offline */
  getWeatherForTimestamp(ms: number): WorldWeatherKind {
    const blockIdx = Math.floor(ms / (2 * 60 * 60 * 1000));
    const h = Math.abs(Math.sin(blockIdx * 12.9898 + 78.233) * 43758.5453) % 1;
    if (h < 0.50) return 'clear';
    if (h < 0.80) return 'cloudy';
    return 'rain';
  }

  /** 24-hour forecast in 2-hour blocks (12 slots), preferring real hourly Open-Meteo data when available */
  getForecast24h(fromMs = this.nowMs()): WeatherForecastSlot[] {
    const twoHours = 2 * 60 * 60 * 1000;
    const baseBlockStart = Math.floor(fromMs / twoHours) * twoHours;
    const hourly = this.liveHourlyCodes();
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
      } else if (hourly.length > hour) {
        sceneW = mapWmoToScene(hourly[hour]);
        fishW = mapSceneToFishWeather(sceneW);
      } else {
        fishW = this.getWeatherForTimestamp(startMs);
        sceneW = fishW === 'rain' ? 'rain' : fishW === 'cloudy' ? 'wind' : 'clear';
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
    const live = this.liveRealSceneWeather();
    if (live !== null) return mapSceneToFishWeather(live);
    return this.getWeatherForTimestamp(this.nowMs());
  });

  readonly weatherLabel = computed<string>(() => {
    const sw = this.sceneWeather();
    const temp = this.liveTempC();
    const base = sw === 'snow' ? 'หิมะตก' : WEATHER_LABELS[this.activeWeather()];
    return temp !== null ? `${base} ${Math.round(temp)}°C` : base;
  });

  /** Scene weather prop fed into WorldIslandComponent (supports clear, wind/cloudy, rain, snow!) */
  readonly sceneWeather = computed<SceneWeatherKind>(() => {
    const vis = this.visualWeatherOverride();
    if (vis) return vis;
    const ov = this.devWeatherOverride();
    if (ov !== null) return ov === 'rain' ? 'rain' : ov === 'cloudy' ? 'wind' : 'clear';
    const live = this.liveRealSceneWeather();
    if (live !== null) return live;
    const w = this.activeWeather();
    if (w === 'rain') return 'rain';
    if (w === 'cloudy') return 'wind';
    return 'clear';
  });

  constructor() {
    if (typeof window !== 'undefined') {
      this.loadCachedAndFetchRealWeather();
      this.timer = setInterval(() => {
        this.nowMs.set(Date.now());
        this.loadCachedAndFetchRealWeather();
      }, 60_000);
    }
  }

  private loadCachedAndFetchRealWeather(): void {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as CachedRealWeather;
        if (Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
          this.liveRealSceneWeather.set(mapWmoToScene(cached.currentCode));
          this.liveTempC.set(cached.tempC);
          this.liveHourlyCodes.set(Array.isArray(cached.hourlyCodes) ? cached.hourlyCodes : []);
          return;
        }
      }
    } catch {}

    // Fetch live real-world weather from Open-Meteo (free, no API key); defaults to Bangkok if geolocation unavailable
    const fetchForCoords = (lat: number, lon: number) => {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=weather_code,temperature_2m&hourly=weather_code&forecast_days=1&timezone=auto`;
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.current) return;
          const code = Number(data.current.weather_code ?? 0);
          const tempC = typeof data.current.temperature_2m === 'number' ? data.current.temperature_2m : null;
          const hourlyCodes: number[] = Array.isArray(data.hourly?.weather_code) ? data.hourly.weather_code : [];
          this.liveRealSceneWeather.set(mapWmoToScene(code));
          this.liveTempC.set(tempC);
          this.liveHourlyCodes.set(hourlyCodes);
          try {
            localStorage.setItem(
              CACHE_KEY,
              JSON.stringify({ fetchedAtMs: Date.now(), currentCode: code, tempC, hourlyCodes } as CachedRealWeather)
            );
          } catch {}
        })
        .catch(() => {
          // Offline or blocked: seamlessly use deterministic fallback
        });
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => fetchForCoords(pos.coords.latitude, pos.coords.longitude),
        () => fetchForCoords(13.7563, 100.5018),
        { timeout: 3500, maximumAge: 1800_000 }
      );
    } else {
      fetchForCoords(13.7563, 100.5018);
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
