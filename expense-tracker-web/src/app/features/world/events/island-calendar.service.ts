import { Injectable } from '@angular/core';
import {
  ISLAND_CALENDAR_EPOCH_ISO,
  ISLAND_DAYS_PER_SEASON
} from './events.config';

export type IslandSeasonId = 'summer' | 'rainy' | 'winter';

export interface IslandDateInfo {
  islandYear: number;
  season: IslandSeasonId;
  seasonLabelTh: string;
  seasonIcon: string;
  dayInSeason: number; // 1..20
  totalIslandDays: number;
}

export interface MoonPhaseInfo {
  /** 0..1 where 0 = New Moon, ~0.5 = Full Moon */
  cycleFraction: number;
  /** Approximate lunar age in days (0..29.53) */
  ageDays: number;
  isFullMoon: boolean;
  labelTh: string;
}

const SEASON_ORDER: Array<{ id: IslandSeasonId; labelTh: string; icon: string }> = [
  { id: 'summer', labelTh: 'ฤดูร้อน', icon: '☀️' },
  { id: 'rainy', labelTh: 'ฤดูฝน', icon: '🌧️' },
  { id: 'winter', labelTh: 'ฤดูหนาว', icon: '❄️' }
];

// Reference New Moon: 2026-01-18 19:52 UTC (astronomical synodic month = 29.53058867 days)
const REF_NEW_MOON_MS = Date.UTC(2026, 0, 18, 19, 52, 0);
const SYNODIC_MONTH_MS = 29.53058867 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class IslandCalendarService {
  private readonly epochMs = Date.parse(ISLAND_CALENDAR_EPOCH_ISO);

  /**
   * Compute shared Island Calendar date from any real Date:
   * - Shared epoch: 2026-01-01 00:00:00 +07:00
   * - 1 Island Day = 2 Real Days
   * - 1 Island Year = 3 Seasons (ร้อน/ฝน/หนาว) × 20 Island Days = 60 Island Days
   */
  getIslandDate(date: Date): IslandDateInfo {
    const diffMs = date.getTime() - this.epochMs;
    const realDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    const totalIslandDays = Math.floor(realDays / 2);
    const daysPerYear = ISLAND_DAYS_PER_SEASON * 3; // 60

    const yearIdx = Math.floor(totalIslandDays / daysPerYear);
    const dayOfYear = ((totalIslandDays % daysPerYear) + daysPerYear) % daysPerYear; // 0..59
    const seasonIdx = Math.floor(dayOfYear / ISLAND_DAYS_PER_SEASON); // 0..2
    const dayInSeason = (dayOfYear % ISLAND_DAYS_PER_SEASON) + 1; // 1..20
    const meta = SEASON_ORDER[seasonIdx] ?? SEASON_ORDER[0];

    return {
      islandYear: yearIdx + 1,
      season: meta.id,
      seasonLabelTh: meta.labelTh,
      seasonIcon: meta.icon,
      dayInSeason,
      totalIslandDays
    };
  }

  /**
   * Approximate moon phase calculation (29.53-day synodic cycle, ±1 day tolerance).
   * Used ONLY for the Full Moon Night activity — NEVER for fixed/lunar religious holidays!
   */
  getMoonPhase(date: Date): MoonPhaseInfo {
    // Evaluate at local noon to avoid day-boundary jitter
    const noonMs = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
    const raw = ((noonMs - REF_NEW_MOON_MS) % SYNODIC_MONTH_MS + SYNODIC_MONTH_MS) % SYNODIC_MONTH_MS;
    const cycleFraction = raw / SYNODIC_MONTH_MS;
    const ageDays = cycleFraction * 29.53058867;
    // Full moon occurs around ageDays ~ 14.765 (±0.52 day -> ~1 day window per month)
    const isFullMoon = Math.abs(ageDays - 14.765) <= 0.52;

    let labelTh = 'ข้างขึ้น';
    if (isFullMoon) labelTh = 'พระจันทร์เต็มดวง 🌕';
    else if (ageDays < 1.2 || ageDays > 28.3) labelTh = 'เดือนดับ 🌑';
    else if (ageDays > 15.3) labelTh = 'ข้างแรม 🌗';
    else labelTh = 'ข้างขึ้น 🌓';

    return { cycleFraction, ageDays, isFullMoon, labelTh };
  }
}
