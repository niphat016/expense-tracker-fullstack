import { FishRarity, FishingSpotId, WorldTimeBand, WorldWeatherKind } from './fishing.config';
import { AquariumDecorId } from './aquarium.service';

/**
 * Axis 2: Event-driven Fish Variant (orthogonal to FishRarity!).
 * Any fish species can appear with an event variant while keeping its original FishRarity.
 */
export type FishVariantId = 'moonlit' | 'starfall' | 'rainblessed' | 'sunset' | 'festival';

export interface FishVariantMeta {
  id: FishVariantId;
  nameTh: string;
  nameEn: string;
  icon: string;
  colorHex: string;
  emissiveHex: string;
  badgeBg: string;
  priceMult: number;
  xpBonus: number;
  auraDescTh: string;
}

export const FISH_VARIANTS: Record<FishVariantId, FishVariantMeta> = {
  moonlit: {
    id: 'moonlit',
    nameTh: 'จันทรา',
    nameEn: 'Moonlit',
    icon: '🌕',
    colorHex: '#93C5FD',
    emissiveHex: '#3B82F6',
    badgeBg: 'linear-gradient(135deg,#1e3a8a,#3b82f6)',
    priceMult: 1.45,
    xpBonus: 18,
    auraDescTh: 'เกล็ดสีเงินครามสะท้อนแสงจันทร์เต็มดวง'
  },
  starfall: {
    id: 'starfall',
    nameTh: 'ดาวตก',
    nameEn: 'Starfall',
    icon: '🌠',
    colorHex: '#E879F9',
    emissiveHex: '#A855F7',
    badgeBg: 'linear-gradient(135deg,#581c87,#d946ef)',
    priceMult: 1.6,
    xpBonus: 24,
    auraDescTh: 'ประกายสีม่วงทองระยิบระยับดุจฝนดาวตก'
  },
  rainblessed: {
    id: 'rainblessed',
    nameTh: 'สายฝน',
    nameEn: 'Rainblessed',
    icon: '🌧️',
    colorHex: '#5EEAD4',
    emissiveHex: '#0D9488',
    badgeBg: 'linear-gradient(135deg,#115e59,#14b8a6)',
    priceMult: 1.4,
    xpBonus: 16,
    auraDescTh: 'เคลือบละอองหยดน้ำสีเขียวมิ้นต์สดใส'
  },
  sunset: {
    id: 'sunset',
    nameTh: 'แสงอาทิตย์ตก',
    nameEn: 'Sunset',
    icon: '🌇',
    colorHex: '#FDBA74',
    emissiveHex: '#EA580C',
    badgeBg: 'linear-gradient(135deg,#9a3412,#f97316)',
    priceMult: 1.35,
    xpBonus: 15,
    auraDescTh: 'เปล่งประกายสีส้มทองอัสดงยามเย็น'
  },
  festival: {
    id: 'festival',
    nameTh: 'เทศกาล',
    nameEn: 'Festival',
    icon: '🏮',
    colorHex: '#F9A8D4',
    emissiveHex: '#EC4899',
    badgeBg: 'linear-gradient(135deg,#9d174d,#f59e0b)',
    priceMult: 1.55,
    xpBonus: 22,
    auraDescTh: 'ประดับประกายทองกุหลาบแห่งงานเทศกาลเกาะ'
  }
};

export type FishingEventId =
  | 'full-moon'
  | 'meteor-shower'
  | 'rainy-dawn'
  | 'golden-sunset'
  | 'lunar-eclipse'
  | 'island-festival';

export interface FishingEventRule {
  id: FishingEventId;
  nameTh: string;
  icon: string;
  variantId: FishVariantId;
  /** In-game clock window (0..24; supports wrap-around e.g. 20 -> 5) */
  startHour: number;
  endHour: number;
  /** Optional rotating cycle on in-game day index (keeps events recurring forever!) */
  dayCycleMod?: number;
  dayCycleValues?: number[];
  /** Optional island-calendar day-in-season range (1..20) */
  islandSeasonDays?: number[];
  /** Optional required in-game weather(s) */
  requiredWeathers?: WorldWeatherKind[];
  /** Optional required in-game time bands (informational / synced with startHour..endHour) */
  timeBands: WorldTimeBand[];
  /** Active fishing spots where this event spawns its variant */
  spots: FishingSpotId[];
  /** Base probability (0..1) of rolling this event's variant on a catch (internal, not shown as raw % to player) */
  baseVariantChance: number;
  /** Axis-1 rarity weight multiplier during this event (configurable without editing service code) */
  rarityBoosts: Partial<Record<FishRarity, number>>;
  /** Human-readable condition & advance hint (never exposes raw drop tables) */
  conditionTh: string;
  advanceHintTh: string;
  /** 3D scene atmosphere cue */
  atmosphere: {
    skyTintHex: string;
    particleColorHex: string;
    particleMode: 'rise' | 'meteor' | 'drift';
    priority: number;
  };
}

/**
 * Single source of truth for all rotating in-game fishing events.
 * Uses ONLY in-game clock (12 real hours = 1 game day), in-game weather, and Island Calendar.
 */
export const FISHING_EVENT_RULES: FishingEventRule[] = [
  {
    id: 'full-moon',
    nameTh: 'คืนพระจันทร์เต็มดวง',
    icon: '🌕',
    variantId: 'moonlit',
    startHour: 20,
    endHour: 5,
    dayCycleMod: 3,
    dayCycleValues: [0],
    timeBands: ['night'],
    spots: ['lake', 'river', 'harbor', 'waterfall', 'deepsea'],
    baseVariantChance: 0.24,
    rarityBoosts: { rare: 1.25, epic: 1.35 },
    conditionTh: 'ช่วงดึกในเกม (20:00–05:00) ทุกๆ 3 วันในเกม',
    advanceHintTh: 'แสงจันทร์สีเงินจะสาดส่องทั่วทุกแหล่งน้ำในคืนเต็มดวง ช่วยดึงดูดปลาจันทรา',
    atmosphere: { skyTintHex: '#1e3a5f', particleColorHex: '#bae6fd', particleMode: 'rise', priority: 3 }
  },
  {
    id: 'meteor-shower',
    nameTh: 'ฝนดาวตก',
    icon: '🌠',
    variantId: 'starfall',
    startHour: 21,
    endHour: 3,
    dayCycleMod: 2,
    dayCycleValues: [1],
    timeBands: ['night'],
    spots: ['harbor', 'deepsea', 'waterfall'],
    baseVariantChance: 0.26,
    rarityBoosts: { rare: 1.3, epic: 1.45, legendary: 1.15 },
    conditionTh: 'ช่วงดึกในเกม (21:00–03:00) วันเว้นวันในเกม',
    advanceHintTh: 'มองหาประกายดาวตกเหนือท่าเรือ น้ำตก และทะเลลึกเพื่อจับปลาดาวตก',
    atmosphere: { skyTintHex: '#2e1065', particleColorHex: '#f0abfc', particleMode: 'meteor', priority: 4 }
  },
  {
    id: 'rainy-dawn',
    nameTh: 'รุ่งอรุณสายฝน',
    icon: '🌧️',
    variantId: 'rainblessed',
    startHour: 5,
    endHour: 11,
    requiredWeathers: ['rain', 'cloudy'],
    timeBands: ['dawn', 'day'],
    spots: ['river', 'lake', 'waterfall'],
    baseVariantChance: 0.28,
    rarityBoosts: { uncommon: 1.2, rare: 1.35 },
    conditionTh: 'ช่วงเช้าถึงสายในเกม (05:00–11:00) ขณะเมฆครึ้มหรือฝนตก',
    advanceHintTh: 'เมื่อฟ้าครึ้มหรือฝนโปรยยามเช้า แม่น้ำและน้ำตกจะมีปลาสายฝนว่ายออกมา',
    atmosphere: { skyTintHex: '#134e4a', particleColorHex: '#5eead4', particleMode: 'drift', priority: 2 }
  },
  {
    id: 'golden-sunset',
    nameTh: 'แสงสุดท้ายของวัน',
    icon: '🌇',
    variantId: 'sunset',
    startHour: 17,
    endHour: 20,
    timeBands: ['dusk'],
    spots: ['harbor', 'deepsea', 'lake'],
    baseVariantChance: 0.22,
    rarityBoosts: { uncommon: 1.2, rare: 1.25 },
    conditionTh: 'ช่วงเย็นในเกมทุกวัน (17:00–20:00)',
    advanceHintTh: 'แสงสีทองยามเย็นที่ท่าเรือและชายฝั่งจะปลุกปลาแสงอาทิตย์ตกให้โผล่ขึ้นผิวน้ำ',
    atmosphere: { skyTintHex: '#7c2d12', particleColorHex: '#fdba74', particleMode: 'rise', priority: 2 }
  },
  {
    id: 'lunar-eclipse',
    nameTh: 'คืนจันทรคราส',
    icon: '🌑',
    variantId: 'moonlit',
    startHour: 0,
    endHour: 2,
    dayCycleMod: 14,
    dayCycleValues: [0],
    timeBands: ['night'],
    spots: ['abyssal-trench', 'celestial-sanctum'],
    baseVariantChance: 0.30,
    rarityBoosts: { epic: 1.5, legendary: 1.3 },
    conditionTh: 'ช่วงดึก 00:00–02:00 ทุก 14 คืนในเกม (โซนทะเลลึก/สระศักดิ์สิทธิ์)',
    advanceHintTh: 'เงาคราสและแสงแดงม่วงจะปลุกสิ่งมีชีวิตหายากในโซนหุบเหวสมุทรลึกและสระศักดิ์สิทธิ์',
    atmosphere: { skyTintHex: '#3b0764', particleColorHex: '#f43f5e', particleMode: 'rise', priority: 5 }
  },
  {
    id: 'island-festival',
    nameTh: 'เทศกาลเกาะมรกต',
    icon: '🏮',
    variantId: 'festival',
    startHour: 0,
    endHour: 24,
    islandSeasonDays: [1, 2, 10, 11, 15, 16, 19, 20],
    timeBands: ['dawn', 'day', 'dusk', 'night'],
    spots: ['lake', 'river', 'harbor', 'waterfall', 'deepsea'],
    baseVariantChance: 0.20,
    rarityBoosts: { uncommon: 1.15, rare: 1.25, epic: 1.2 },
    conditionTh: 'วันเทศกาลตามปฏิทินเกาะ (หมุนเวียนทุกฤดู)',
    advanceHintTh: 'ช่วงเทศกาลเกาะจะมีปลาเทศกาลปรากฏทั่วเกาะ พร้อมรับรางวัลตกแต่งพิเศษ!',
    atmosphere: { skyTintHex: '#4c1d95', particleColorHex: '#fbcfe8', particleMode: 'rise', priority: 5 }
  }
];

/**
 * Soft Pity / Hard Pity config for special event variants (NO paid items or real-money boosters!).
 */
export const VARIANT_PITY_CONFIG = {
  /** Number of catches during active events without a variant before soft pity begins */
  softPityStart: 5,
  /** Extra variant probability added per catch after softPityStart */
  softPityStepBonus: 0.08,
  /** Guaranteed event variant on the N-th catch during an eligible active event */
  hardPityAt: 12
};

export interface EventSpecialRewardConfig {
  id: string;
  eventId: FishingEventId;
  titleTh: string;
  descriptionTh: string;
  targetVariantCatches: number;
  requiredVariant?: FishVariantId;
  rewardTitleTh?: string;
  rewardDecorId?: AquariumDecorId;
  rewardAnglerXp: number;
}

export const EVENT_SPECIAL_REWARDS: EventSpecialRewardConfig[] = [
  {
    id: 'ev_rew_first_variant',
    eventId: 'island-festival',
    titleTh: 'ผู้สัมผัสปรากฏการณ์แรก',
    descriptionTh: 'จับปลาสถานะพิเศษจากอีเวนต์ใดก็ได้ครบ 1 ตัว',
    targetVariantCatches: 1,
    rewardTitleTh: 'นักล่าปรากฏการณ์',
    rewardAnglerXp: 25
  },
  {
    id: 'ev_rew_three_variants',
    eventId: 'island-festival',
    titleTh: 'ผู้สะสมแสงแห่งเกาะ',
    descriptionTh: 'จับปลาสถานะพิเศษจากอีเวนต์ใดก็ได้ครบ 3 ตัว',
    targetVariantCatches: 3,
    rewardDecorId: 'gallery-lanterns',
    rewardTitleTh: 'ผู้พิทักษ์เทศกาลเกาะ',
    rewardAnglerXp: 50
  },
  {
    id: 'ev_rew_moon_or_star',
    eventId: 'full-moon',
    titleTh: 'นักตกปลาใต้แสงดาว',
    descriptionTh: 'จับปลาสถานะ จันทรา หรือ ดาวตก ครบ 2 ตัว',
    targetVariantCatches: 2,
    requiredVariant: 'moonlit',
    rewardTitleTh: 'ผู้เฝ้าดูจันทรา',
    rewardAnglerXp: 45
  }
];
