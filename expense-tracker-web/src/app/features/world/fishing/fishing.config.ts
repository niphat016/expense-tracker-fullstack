export type WorldTimeBand = 'dawn' | 'day' | 'dusk' | 'night';

export type WorldWeatherKind = 'clear' | 'cloudy' | 'rain';

export type FishingSpotId =
  | 'lake'
  | 'river'
  | 'harbor'
  | 'waterfall'
  | 'deepsea'
  | 'coral-reef'
  | 'abyssal-trench'
  | 'celestial-sanctum';

export type ActiveFishingSpotId = 'lake' | 'river' | 'harbor' | 'waterfall' | 'deepsea';

export type BaitId = 'mixed' | 'earthworm' | 'shrimp' | 'lure' | 'lantern' | 'golden';

export type FishRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type KnowledgeLevel = 0 | 1 | 2 | 3 | 4;

export type ShopToolId = 'ruler' | 'watch' | 'magnifier' | 'mystery_tome';

export type RodTier = 1 | 2 | 3 | 4 | 5;

export type AnglerRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface BaitConfig {
  id: BaitId;
  nameTh: string;
  icon: string;
  descriptionTh: string;
  rareMultiplier: number;
  earnRuleTh: string;
}

export interface FishingSpotConfig {
  id: FishingSpotId;
  nameTh: string;
  regionCode: string;
  descriptionTh: string;
  standPos: [number, number, number];
  facingYaw: number;
  waterPos: [number, number, number];
  camPos: [number, number, number];
  camTarget: [number, number, number];
  pathWaypoints: Array<[number, number]>;
  /** Angler Rank required to unlock this spot (replaces app LV!) */
  requiredRank: AnglerRank;
  /** XP multiplier for catches at this spot */
  xpMultiplier: number;
  /** Base tap reaction window in seconds */
  baseTapSec: number;
  /** Visual difficulty stars 1..5 */
  difficultyStars: 1 | 2 | 3 | 4 | 5;
  /** Short Thai label of spot-specific hazard */
  hazardLabelTh: string;
  /** River current drifts bobber horizontally */
  hasCurrentDrift?: boolean;
  /** Harbor waves create occasional fake bobber shakes */
  hasWaveFakeShake?: boolean;
  /** When Struggle ("ดึงสู้") triggers at this spot */
  struggleMode: 'legendary' | 'rare+' | 'large+';
  /** Tension multiplier during rain/storm (deepsea = 1.35) */
  stormSnapMult?: number;
  /** Rank 6-8 spots are defined in data but locked as "เร็วๆ นี้" */
  comingSoon?: boolean;
}

export interface FishSpeciesConfig {
  id: string;
  nameTh: string;
  spots: ActiveFishingSpotId[];
  timeBands: WorldTimeBand[];
  hourWindow?: [number, number];
  /** Optional evening alternative window for late-night legendaries (with reduced chance e.g. 0.5x) */
  altHourWindow?: [number, number];
  altWindowMult?: number;
  /** Optional per-species base probability override for balanced legendary pacing */
  legendaryBaseProb?: number;
  requiredWeather?: WorldWeatherKind;
  weatherMult: Record<WorldWeatherKind, number>;
  rarity: FishRarity;
  minSizeCm: number;
  maxSizeCm: number;
  basePrice: number;
  allowedBaits: BaitId[];
  minRodTier?: RodTier;
  modelFile: 'fish-a.glb' | 'fish-b.glb';
  tintHex: string;
  modelScale: number;
  loreTh: string;
  vagueHintTh: string;
  legendaryHintTh?: string;
}

export interface ShopGuideItem {
  id: `guide_${ActiveFishingSpotId}`;
  spotId: ActiveFishingSpotId;
  nameTh: string;
  descriptionTh: string;
  price: number;
  icon: string;
}

export interface ShopToolItem {
  id: ShopToolId;
  nameTh: string;
  descriptionTh: string;
  price: number;
  icon: string;
}

export interface RodTierConfig {
  tier: RodTier;
  nameTh: string;
  descriptionTh: string;
  price: number;
  requiredRank: AnglerRank;
  icon: string;
  tensionDampening: number;
  reelPower: number;
}

export interface RankGateCondition {
  id: string;
  labelTh: string;
  type:
    | 'spot_species'
    | 'night_catches'
    | 'rain_catches'
    | 'rare_plus_catches'
    | 'legendary_catches'
    | 'trophy_catches'
    | 'total_species'
    | 'mastered_species';
  spotId?: ActiveFishingSpotId;
  target: number;
}

export interface AnglerRankConfig {
  rank: AnglerRank;
  titleTh: string;
  badgeIcon: string;
  /** Cumulative Angler XP required to reach this rank (editable for balancing) */
  requiredXp: number;
  unlocksSpotId?: FishingSpotId;
  unlocksRodTier?: RodTier;
  rewardSummaryTh: string;
  /** Mastery Gate conditions required to advance FROM this rank to rank + 1 */
  gateToNext: RankGateCondition[];
}

export const ANGLER_XP_CONFIG = {
  byRarity: {
    common: 5,
    uncommon: 12,
    rare: 30,
    epic: 80,
    legendary: 300
  } as Record<FishRarity, number>,
  firstDiscoveryBonus: 50,
  trophyBonus: 25,
  firstCatchOfDayBonus: 20,
  orderCompletedBonus: 40
};

/**
 * Angler Rank 1-8 progression table (XP thresholds + Mastery Gates).
 * Active fishing spots implemented through Rank 5; R6-R8 spots defined as "เร็วๆ นี้".
 */
export const ANGLER_RANKS: AnglerRankConfig[] = [
  {
    rank: 1,
    titleTh: 'มือใหม่ริมทะเลสาบ',
    badgeIcon: '🎣',
    requiredXp: 0,
    unlocksSpotId: 'lake',
    unlocksRodTier: 1,
    rewardSummaryTh: 'ปลดล็อก ทะเลสาบคริสตัล + เบ็ด T1',
    gateToNext: [
      { id: 'r1_lake3', labelTh: 'ค้นพบปลาที่ทะเลสาบคริสตัล 3 ชนิด', type: 'spot_species', spotId: 'lake', target: 3 }
    ]
  },
  {
    rank: 2,
    titleTh: 'นักตกปลาสายน้ำเชี่ยว',
    badgeIcon: '🌊',
    requiredXp: 90,
    unlocksSpotId: 'river',
    unlocksRodTier: 2,
    rewardSummaryTh: 'ปลดล็อก คุ้งน้ำสะพานมรกต + สิทธิ์ซื้อเบ็ด T2',
    gateToNext: [
      { id: 'r2_river3', labelTh: 'ค้นพบปลาที่แม่น้ำ 3 ชนิด', type: 'spot_species', spotId: 'river', target: 3 },
      { id: 'r2_night1', labelTh: 'ตกปลากลางคืน 1 ครั้ง', type: 'night_catches', target: 1 }
    ]
  },
  {
    rank: 3,
    titleTh: 'ลูกเรือแห่งท่าเรือ',
    badgeIcon: '⚓',
    requiredXp: 400,
    unlocksSpotId: 'harbor',
    rewardSummaryTh: 'ปลดล็อก ท่าเรือผจญภัย (คลื่นแรง & ปลาทะเล)',
    gateToNext: [
      { id: 'r3_harbor5', labelTh: 'ค้นพบปลาที่ท่าเรือ 5 ชนิด', type: 'spot_species', spotId: 'harbor', target: 5 },
      { id: 'r3_rain1', labelTh: 'ตกปลาช่วงฝนตก 1 ครั้ง', type: 'rain_catches', target: 1 }
    ]
  },
  {
    rank: 4,
    titleTh: 'ผู้พิชิตสายน้ำตก',
    badgeIcon: '🏔️',
    requiredXp: 1250,
    unlocksSpotId: 'waterfall',
    unlocksRodTier: 3,
    rewardSummaryTh: 'ปลดล็อก น้ำตกยอดเขา + สิทธิ์ซื้อเบ็ด T3',
    gateToNext: [
      { id: 'r4_wf4', labelTh: 'ค้นพบปลาที่น้ำตก 4 ชนิด', type: 'spot_species', spotId: 'waterfall', target: 4 },
      { id: 'r4_rare1', labelTh: 'ตกปลาหายากขึ้นไป 1 ตัว', type: 'rare_plus_catches', target: 1 }
    ]
  },
  {
    rank: 5,
    titleTh: 'กัปตันทะเลลึก',
    badgeIcon: '🦈',
    requiredXp: 3200,
    unlocksSpotId: 'deepsea',
    rewardSummaryTh: 'ปลดล็อก ทะเลลึกปลายแหลม (ดึงสู้ปลาใหญ่ & ตำนาน)',
    // Proposed Gate R5 -> R6
    gateToNext: [
      { id: 'r5_ds5', labelTh: 'ค้นพบปลาที่ทะเลลึก 5 ชนิด', type: 'spot_species', spotId: 'deepsea', target: 5 },
      { id: 'r5_leg1', labelTh: 'ตกปลาตำนานสำเร็จ 1 ตัว', type: 'legendary_catches', target: 1 },
      { id: 'r5_tr2', labelTh: 'ตกปลา Trophy 2 ตัว', type: 'trophy_catches', target: 2 }
    ]
  },
  {
    rank: 6,
    titleTh: 'ปรมาจารย์แนวปะการัง',
    badgeIcon: '🪸',
    requiredXp: 4500,
    unlocksSpotId: 'coral-reef',
    unlocksRodTier: 4,
    rewardSummaryTh: 'สิทธิ์ซื้อเบ็ด T4 + จุดแนวปะการัง (เร็วๆ นี้)',
    // Proposed Gate R6 -> R7
    gateToNext: [
      { id: 'r6_sp18', labelTh: 'ค้นพบปลาสะสมรวม 18 ชนิด', type: 'total_species', target: 18 },
      { id: 'r6_leg3', labelTh: 'ตกปลาตำนานสะสม 3 ตัว', type: 'legendary_catches', target: 3 },
      { id: 'r6_m2', labelTh: 'เชี่ยวชาญปลา (Lv.4) อย่างน้อย 2 ชนิด', type: 'mastered_species', target: 2 }
    ]
  },
  {
    rank: 7,
    titleTh: 'ผู้หยั่งรู้หุบเหวสมุทร',
    badgeIcon: '🌌',
    requiredXp: 8500,
    unlocksSpotId: 'abyssal-trench',
    unlocksRodTier: 5,
    rewardSummaryTh: 'สิทธิ์ซื้อเบ็ด T5 + หุบเหวสมุทร (เร็วๆ นี้)',
    // Proposed Gate R7 -> R8
    gateToNext: [
      { id: 'r7_sp22', labelTh: 'ค้นพบปลาสะสมรวม 22 ชนิด', type: 'total_species', target: 22 },
      { id: 'r7_leg6', labelTh: 'ตกปลาตำนานสะสม 6 ตัว', type: 'legendary_catches', target: 6 },
      { id: 'r7_tr5', labelTh: 'ตกปลา Trophy สะสม 5 ตัว', type: 'trophy_catches', target: 5 }
    ]
  },
  {
    rank: 8,
    titleTh: 'ราชันย์นักตกปลาแห่ง Spendly',
    badgeIcon: '👑',
    requiredXp: 15000,
    unlocksSpotId: 'celestial-sanctum',
    rewardSummaryTh: 'เกียรติยศสูงสุด + สระศักดิ์สิทธิ์แห่งดวงดาว (เร็วๆ นี้)',
    gateToNext: []
  }
];

export const RARITY_WEIGHTS: Record<FishRarity, number> = {
  common: 60,
  uncommon: 25,
  rare: 10,
  epic: 4,
  legendary: 1
};

/** Rarity tap window multiplier applied on top of spot.baseTapSec */
export const RARITY_TAP_MULT: Record<FishRarity, number> = {
  common: 1.0,
  uncommon: 1.0,
  rare: 0.85,
  epic: 0.7,
  legendary: 0.55
};

export const RARITY_META: Record<FishRarity, { labelTh: string; color: string; reactionMs: number }> = {
  common: { labelTh: 'สามัญ', color: '#94A3B8', reactionMs: 1000 },
  uncommon: { labelTh: 'ไม่ธรรมดา', color: '#34D399', reactionMs: 1000 },
  rare: { labelTh: 'หายาก', color: '#38BDF8', reactionMs: 850 },
  epic: { labelTh: 'เอพิก', color: '#C084FC', reactionMs: 700 },
  legendary: { labelTh: 'ตำนาน', color: '#FBBF24', reactionMs: 550 }
};

export const KNOWLEDGE_LEVEL_META: Record<KnowledgeLevel, { labelTh: string; color: string; minCatches: number }> = {
  0: { labelTh: 'ไม่รู้จัก', color: '#64748B', minCatches: 0 },
  1: { labelTh: 'พบแล้ว', color: '#94A3B8', minCatches: 1 },
  2: { labelTh: 'รู้บางส่วน', color: '#34D399', minCatches: 3 },
  3: { labelTh: 'รู้ครบ', color: '#38BDF8', minCatches: 10 },
  4: { labelTh: 'เชี่ยวชาญ', color: '#FBBF24', minCatches: 25 }
};

export const PITY_THRESHOLD = 40;
export const PITY_STEP_PROBABILITY = 0.005;
export const LEGENDARY_BASE_PROBABILITY = 0.01;
/** Golden bait boosts legendary catch chance (3.0x); mandatory ONLY for crystal-goldfish */
export const GOLDEN_BAIT_LEGENDARY_MULT = 3.0;
export const TROPHY_CHANCE_NORMAL = 0.02;
export const TROPHY_CHANCE_LEGENDARY = 0.05;
export const TROPHY_SIZE_MULTIPLIER = 1.5;
export const TROPHY_PRICE_MULTIPLIER = 2.0;

/** Anti-farming rules for real financial bait rewards */
export const BAIT_ANTI_FARM_CONFIG = {
  minExpenseAmountThb: 20,
  maxMixedClaimsPerDay: 3,
  mixedBaitsPerValidExpense: 3,
  minDistinctCategoriesForSpecialty: 2,
  goldenStreakDays: 7,
  goldenRollingWindowDays: 7,
  goldenRollingMinActiveDays: 5,
  streakFreezesPerWeek: 1,
  maxLegendaryAlertsPerDay: 2
};

export const TIME_BAND_LABELS: Record<WorldTimeBand, string> = {
  dawn: 'รุ่งเช้า (05–08)',
  day: 'กลางวัน (08–17)',
  dusk: 'พลบค่ำ (17–20)',
  night: 'กลางคืน (20–05)'
};

export const WEATHER_LABELS: Record<WorldWeatherKind, string> = {
  clear: 'ฟ้าใส',
  cloudy: 'เมฆครึ้ม',
  rain: 'ฝนตก'
};

export const SHOP_GUIDES: ShopGuideItem[] = [
  { id: 'guide_harbor', spotId: 'harbor', nameTh: 'คู่มือท่าเรือผจญภัย', descriptionTh: 'อัปเกรดความรู้ปลาทั่วไปในท่าเรือเป็นระดับ 3 ทันที (ยกเว้นปลาตำนาน)', price: 150, icon: '📘' },
  { id: 'guide_lake', spotId: 'lake', nameTh: 'คู่มือทะเลสาบคริสตัล', descriptionTh: 'อัปเกรดความรู้ปลาทั่วไปในทะเลสาบเป็นระดับ 3 ทันที (ยกเว้นปลาตำนาน)', price: 250, icon: '📗' },
  { id: 'guide_river', spotId: 'river', nameTh: 'คู่มือคุ้งน้ำสะพานมรกต', descriptionTh: 'อัปเกรดความรู้ปลาทั่วไปในแม่น้ำเป็นระดับ 3 ทันที (ยกเว้นปลาตำนาน)', price: 350, icon: '📙' },
  { id: 'guide_waterfall', spotId: 'waterfall', nameTh: 'คู่มือน้ำตกยอดเขา', descriptionTh: 'อัปเกรดความรู้ปลาทั่วไปในน้ำตกเป็นระดับ 3 ทันที (ยกเว้นปลาตำนาน)', price: 600, icon: '📕' },
  { id: 'guide_deepsea', spotId: 'deepsea', nameTh: 'คู่มือทะเลลึกปลายแหลม', descriptionTh: 'อัปเกรดความรู้ปลาทั่วไปในทะเลลึกเป็นระดับ 3 ทันที (ยกเว้นปลาตำนาน)', price: 1200, icon: '📓' }
];

export const SHOP_TOOLS: ShopToolItem[] = [
  { id: 'ruler', nameTh: 'ไม้วัดปลา', descriptionTh: 'แสดงขนาดปลาที่ตกได้เป็น ซม. อย่างแม่นยำ (ก่อนซื้อจะแสดงเฉพาะ เล็ก / กลาง / ใหญ่)', price: 200, icon: '📏' },
  { id: 'watch', nameTh: 'นาฬิกาพก', descriptionTh: 'แสดงช่วงเวลาที่ปลาแต่ละชนิดออก ณ จุดที่ยืนอยู่ตลอดเวลาขณะตกปลา', price: 400, icon: '⏱️' },
  { id: 'magnifier', nameTh: 'แว่นขยายเงาปลา', descriptionTh: 'แสดงระดับความหายากของเงาปลาที่กำลังว่ายเข้ามาหาทุ่นแบบเรียลไทม์', price: 500, icon: '🔍' },
  { id: 'mystery_tome', nameTh: 'สมุดปริศนาตำนาน', descriptionTh: 'เปิดเผยคำใบ้ของปลาตำนานทั้ง 6 ชนิดในสมุดปลา (ชนิดละ 1 ข้อ)', price: 3000, icon: '📜' }
];

/** Rod & Line Tiers T1–T5 unlocked by Angler Rank */
export const ROD_TIERS: RodTierConfig[] = [
  {
    tier: 1,
    nameTh: 'เบ็ดไม้ไผ่เริ่มต้น (T1)',
    descriptionTh: 'เบ็ดพื้นฐาน เหมาะกับปลาทั่วไปในทะเลสาบและแม่น้ำ',
    price: 0,
    requiredRank: 1,
    icon: '🎋',
    tensionDampening: 1.0,
    reelPower: 1.0
  },
  {
    tier: 2,
    nameTh: 'เบ็ดคาร์บอน + สายถัก (T2)',
    descriptionTh: 'ปลดล็อกที่ Rank 2 • ตกปลาทองคริสตัล ปลาไหลมังกร และปลาแสงจันทร์ได้',
    price: 450,
    requiredRank: 2,
    icon: '🎣',
    tensionDampening: 0.78,
    reelPower: 1.25
  },
  {
    tier: 3,
    nameTh: 'เบ็ดไฟเบอร์กลาส + สายฟลูออโร (T3)',
    descriptionTh: 'ปลดล็อกที่ Rank 4 • รับแรงดึงปลาตำนานทะเลลึก (ฉลามเสือ หมึกยักษ์ ซีลาแคนท์)',
    price: 1500,
    requiredRank: 4,
    icon: '⚡',
    tensionDampening: 0.64,
    reelPower: 1.48
  },
  {
    tier: 4,
    nameTh: 'เบ็ดมรกตตำนาน + สายไทเทเนียม (T4)',
    descriptionTh: 'ปลดล็อกที่ Rank 6 • ดึงสู้เสถียรมาก ลดแรงตึงพายุทะเลลึกอย่างมหาศาล',
    price: 3200,
    requiredRank: 6,
    icon: '💎',
    tensionDampening: 0.52,
    reelPower: 1.75
  },
  {
    tier: 5,
    nameTh: 'เบ็ดเทพเจ้าสมุทร + สายคริสตัล (T5)',
    descriptionTh: 'ปลดล็อกที่ Rank 7 • เบ็ดระดับสูงสุดสำหรับตำนานหุบเหวสมุทร',
    price: 6500,
    requiredRank: 7,
    icon: '👑',
    tensionDampening: 0.42,
    reelPower: 2.05
  }
];

export const BAIT_CATALOG: BaitConfig[] = [
  { id: 'mixed', nameTh: 'เหยื่อรวม', icon: '🪱', descriptionTh: 'ใช้ได้กับปลาสามัญและไม่ธรรมดาทั่วไปทุกจุด', rareMultiplier: 1.0, earnRuleTh: 'บันทึกรายจ่าย = +3 ชิ้น' },
  { id: 'earthworm', nameTh: 'ไส้เดือน', icon: '🐛', descriptionTh: 'ถูกใจปลาน้ำจืดในทะเลสาบ แม่น้ำ และน้ำตก เพิ่มโอกาสปลาหายาก', rareMultiplier: 1.25, earnRuleTh: 'บันทึกครบหมวด/งบ = +2 ชิ้น' },
  { id: 'shrimp', nameTh: 'กุ้งสด', icon: '🦐', descriptionTh: 'เหยื่อโปรดปลาทะเล ท่าเรือ และทะเลลึก', rareMultiplier: 1.25, earnRuleTh: 'บันทึกครบหมวด/งบ = +2 ชิ้น' },
  { id: 'lure', nameTh: 'เหยื่อปลอม', icon: '🪝', descriptionTh: 'ดึงดูดปลานักล่าขนาดใหญ่และปลาหายาก (+30% โอกาสหายาก)', rareMultiplier: 1.3, earnRuleTh: 'คุมงบไม่เกินวันนี้ = +1 ชิ้น' },
  { id: 'lantern', nameTh: 'ตะเกียงล่อ', icon: '🏮', descriptionTh: 'ส่องแสงล่อปลากลางคืนและปลาเรืองแสงระดับเอพิก/ตำนาน', rareMultiplier: 1.45, earnRuleTh: 'ทำภารกิจ/บันทึกต่อเนื่อง' },
  { id: 'golden', nameTh: 'เหยื่อทองคำ', icon: '✨', descriptionTh: 'เหยื่อระดับตำนาน ใช้ตกปลาได้ทุกชนิด โอกาสปลาหายาก ×2', rareMultiplier: 2.0, earnRuleTh: 'สตรีค 7 วัน = +1 ชิ้น' }
];

/** Ordered strictly by Angler Rank progression (R1 -> R8) */
export const FISHING_SPOTS: FishingSpotConfig[] = [
  {
    id: 'lake',
    nameTh: 'ทะเลสาบคริสตัล',
    regionCode: 'crystal-lake',
    descriptionTh: 'จุดเริ่มต้นน้ำนิ่งใส เหมาะสำหรับมือใหม่ (มีเงาทองปลาทองคริสตัลตอนเช้าตรู่)',
    standPos: [7.6, 0.35, 8.8],
    facingYaw: 0.85,
    waterPos: [10.6, 0.26, 6.2],
    camPos: [3.2, 5.6, 14.2],
    camTarget: [10.2, 0.3, 6.2],
    pathWaypoints: [[-4.0, 4.5], [2.5, 6.5], [7.6, 8.8]],
    requiredRank: 1,
    xpMultiplier: 1.0,
    baseTapSec: 1.0,
    difficultyStars: 1,
    hazardLabelTh: 'น้ำนิ่ง (แตะ 1.0 วิ)',
    struggleMode: 'legendary'
  },
  {
    id: 'river',
    nameTh: 'คุ้งน้ำสะพานมรกต',
    regionCode: 'emerald-village',
    descriptionTh: 'สายน้ำไหลใกล้สะพานหิน กระแสน้ำพาทุ่นเลื่อน แหล่งปลาเสือพ่นน้ำและปลาไหลมังกร',
    standPos: [10.2, 0.35, 22.8],
    facingYaw: 1.45,
    waterPos: [13.2, 0.24, 23.0],
    camPos: [5.5, 5.8, 28.5],
    camTarget: [12.5, 0.3, 22.8],
    pathWaypoints: [[-2.0, 11.5], [6.5, 19.5], [10.2, 22.8]],
    requiredRank: 2,
    xpMultiplier: 1.3,
    baseTapSec: 0.9,
    difficultyStars: 2,
    hazardLabelTh: 'กระแสพาทุ่นเลื่อน (แตะ 0.9 วิ)',
    hasCurrentDrift: true,
    struggleMode: 'legendary'
  },
  {
    id: 'harbor',
    nameTh: 'ท่าเรือผจญภัย',
    regionCode: 'adventure-harbor',
    descriptionTh: 'ปลายท่าไม้ยื่นลงทะเล คลื่นซัดทำทุ่นสั่นหลอก แหล่งปลาทะเลและฉลามเสือ',
    standPos: [-2.5, 0.55, 50.8],
    facingYaw: 0,
    waterPos: [-2.5, -0.52, 54.4],
    camPos: [-8.5, 5.4, 57.0],
    camTarget: [-2.0, 0.4, 51.8],
    pathWaypoints: [[-8.0, 14.0], [-5.0, 26.0], [-2.5, 37.0], [-2.5, 46.2], [-2.5, 50.8]],
    requiredRank: 3,
    xpMultiplier: 1.7,
    baseTapSec: 0.9,
    difficultyStars: 3,
    hazardLabelTh: 'คลื่นทำทุ่นสั่นหลอก (แตะ 0.9 วิ)',
    hasWaveFakeShake: true,
    struggleMode: 'legendary'
  },
  {
    id: 'waterfall',
    nameTh: 'น้ำตกยอดเขา',
    regionCode: 'crystal-lake',
    descriptionTh: 'แอ่งน้ำเย็นเชิงเขา ปลาหายากขึ้นไปต้องดึงสู้ แหล่งปลาแซลมอนและปลาแสงจันทร์',
    standPos: [15.5, 0.55, -2.5],
    facingYaw: 2.35,
    waterPos: [13.0, 0.28, 0.5],
    camPos: [20.5, 6.4, -7.2],
    camTarget: [13.8, 0.5, -0.5],
    pathWaypoints: [[-2.0, 4.0], [6.5, 4.5], [15.5, -2.5]],
    requiredRank: 4,
    xpMultiplier: 2.2,
    baseTapSec: 0.8,
    difficultyStars: 4,
    hazardLabelTh: 'ดึงสู้ปลาหายากขึ้นไป (แตะ 0.8 วิ)',
    struggleMode: 'rare+'
  },
  {
    id: 'deepsea',
    nameTh: 'ทะเลลึกปลายแหลม',
    regionCode: 'adventure-harbor',
    descriptionTh: 'น่านน้ำลึกคลื่นยักษ์ ปลาใหญ่ทุกตัวต้องดึงสู้ พายุฝนทำสายขาดง่าย',
    standPos: [-2.5, 0.55, 51.8],
    facingYaw: 0.15,
    waterPos: [-1.8, -0.55, 56.5],
    camPos: [-9.2, 6.2, 58.5],
    camTarget: [-2.0, 0.2, 54.0],
    pathWaypoints: [[-8.0, 14.0], [-5.0, 26.0], [-2.5, 37.0], [-2.5, 46.2], [-2.5, 51.8]],
    requiredRank: 5,
    xpMultiplier: 3.0,
    baseTapSec: 0.7,
    difficultyStars: 5,
    hazardLabelTh: 'ดึงสู้ปลาใหญ่ + พายุสายขาดง่าย (แตะ 0.7 วิ)',
    hasWaveFakeShake: true,
    struggleMode: 'large+',
    stormSnapMult: 1.35
  },
  // Rank 6-8 Future Spots (defined in config, locked with "เร็วๆ นี้")
  {
    id: 'coral-reef',
    nameTh: 'แนวปะการังมรกต',
    regionCode: 'adventure-harbor',
    descriptionTh: 'แนวปะการังหลากสีกลางมหาสมุทร (เร็วๆ นี้)',
    standPos: [-18, 0.5, 55],
    facingYaw: 0,
    waterPos: [-18, -0.5, 60],
    camPos: [-22, 6, 62],
    camTarget: [-18, 0, 58],
    pathWaypoints: [[-8, 14], [-18, 55]],
    requiredRank: 6,
    xpMultiplier: 3.8,
    baseTapSec: 0.65,
    difficultyStars: 5,
    hazardLabelTh: 'เร็วๆ นี้',
    struggleMode: 'large+',
    comingSoon: true
  },
  {
    id: 'abyssal-trench',
    nameTh: 'หุบเหวสมุทรลึก',
    regionCode: 'adventure-harbor',
    descriptionTh: 'ร่องน้ำลึกใต้ท้องทะเลอันมืดมิด (เร็วๆ นี้)',
    standPos: [18, 0.5, 58],
    facingYaw: 0,
    waterPos: [18, -0.5, 64],
    camPos: [22, 6, 66],
    camTarget: [18, 0, 62],
    pathWaypoints: [[-8, 14], [18, 58]],
    requiredRank: 7,
    xpMultiplier: 4.5,
    baseTapSec: 0.6,
    difficultyStars: 5,
    hazardLabelTh: 'เร็วๆ นี้',
    struggleMode: 'large+',
    comingSoon: true
  },
  {
    id: 'celestial-sanctum',
    nameTh: 'สระศักดิ์สิทธิ์แห่งดวงดาว',
    regionCode: 'crystal-lake',
    descriptionTh: 'แอ่งน้ำลอยฟ้าเหนือยอดเขาสูง (เร็วๆ นี้)',
    standPos: [0, 8, -22],
    facingYaw: 0,
    waterPos: [0, 7.5, -18],
    camPos: [4, 12, -14],
    camTarget: [0, 8, -20],
    pathWaypoints: [[0, 0], [0, -22]],
    requiredRank: 8,
    xpMultiplier: 5.5,
    baseTapSec: 0.55,
    difficultyStars: 5,
    hazardLabelTh: 'เร็วๆ นี้',
    struggleMode: 'large+',
    comingSoon: true
  }
];

const ALL_TIMES: WorldTimeBand[] = ['dawn', 'day', 'dusk', 'night'];
const ALL_BAITS: BaitId[] = ['mixed', 'earthworm', 'shrimp', 'lure', 'lantern', 'golden'];

/**
 * 24 Fish Species (18 regular/epic + 6 legendary) scaled by spot difficulty:
 * Farther spots feature larger size ranges & higher coin values.
 * Guaranteed >= 2 catchable species at EVERY active spot × EVERY hour (0..23) × EVERY weather.
 */
export const FISH_CATALOG: FishSpeciesConfig[] = [
  // --- R1 Lake & R2 River Staples ---
  {
    id: 'silver-minnow',
    nameTh: 'ปลาซิวเงิน',
    spots: ['lake', 'river', 'waterfall'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.0, cloudy: 1.1, rain: 1.15 },
    rarity: 'common',
    minSizeCm: 8,
    maxSizeCm: 16,
    basePrice: 8,
    allowedBaits: ALL_BAITS,
    modelFile: 'fish-a.glb',
    tintHex: '#E2E8F0',
    modelScale: 0.62,
    loreTh: 'ปลาน้ำจืดตัวเล็กว่ายเป็นฝูง พบได้ทั่วไปในทะเลสาบ แม่น้ำ และน้ำตก',
    vagueHintTh: 'พบได้ตลอดทั้งวันตามแหล่งน้ำจืด'
  },
  {
    id: 'emerald-barb',
    nameTh: 'ปลาตะเพียนมรกต',
    spots: ['lake', 'river', 'waterfall'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.05, cloudy: 1.15, rain: 1.1 },
    rarity: 'common',
    minSizeCm: 20,
    maxSizeCm: 38,
    basePrice: 14,
    allowedBaits: ['mixed', 'earthworm', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#34D399',
    modelScale: 0.9,
    loreTh: 'เกล็ดสีเขียวมรกตสะท้อนแสงแดด พบชุกชุมตามแหล่งน้ำจืดบนเกาะ',
    vagueHintTh: 'พบได้ตลอดวัน ชอบน้ำใสและเหยื่อน้ำจืด'
  },
  {
    id: 'sunset-koi',
    nameTh: 'ปลาคาร์ปอัสดง',
    spots: ['lake', 'river', 'waterfall'],
    timeBands: ['dawn', 'dusk'],
    weatherMult: { clear: 1.25, cloudy: 1.1, rain: 0.9 },
    rarity: 'uncommon',
    minSizeCm: 32,
    maxSizeCm: 62,
    basePrice: 28,
    allowedBaits: ['mixed', 'earthworm', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#FB923C',
    modelScale: 1.15,
    loreTh: 'ปลาคาร์ปสีส้มทองที่จะว่ายขึ้นมาอวดโฉมช่วงแสงเช้าและยามเย็น',
    vagueHintTh: 'มักออกช่วงรุ่งเช้าและพลบค่ำตอนฟ้าเปิด'
  },
  {
    id: 'rain-catfish',
    nameTh: 'ปลาดุกสายฝน',
    spots: ['river', 'lake', 'waterfall'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 0, cloudy: 1.2, rain: 2.2 },
    rarity: 'uncommon',
    minSizeCm: 30,
    maxSizeCm: 58,
    basePrice: 26,
    allowedBaits: ['mixed', 'earthworm', 'lantern', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#64748B',
    modelScale: 1.12,
    loreTh: 'ออกหากินเฉพาะช่วงเมฆครึ้มหรือฝนตกเท่านั้น คึกคักเป็นพิเศษเมื่อฝนตกลงผิวน้ำ',
    vagueHintTh: 'ออกเฉพาะช่วงเมฆครึ้มหรือฝนตก (ชุกชุมมากเมื่อฝนตก)'
  },
  {
    id: 'crystal-trout',
    nameTh: 'ปลาเทราต์คริสตัล',
    spots: ['lake', 'waterfall'],
    timeBands: ['dawn', 'day'],
    weatherMult: { clear: 1.4, cloudy: 1.1, rain: 0.8 },
    rarity: 'rare',
    minSizeCm: 34,
    maxSizeCm: 64,
    basePrice: 58,
    allowedBaits: ['earthworm', 'lure', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#22D3EE',
    modelScale: 1.18,
    loreTh: 'อาศัยในน้ำใสสะอาดของทะเลสาบคริสตัลและน้ำตก เกล็ดใสราวแก้ว',
    vagueHintTh: 'มักออกช่วงเช้าถึงกลางวันตอนอากาศแจ่มใส'
  },
  {
    id: 'river-archerfish',
    nameTh: 'ปลาเสือพ่นน้ำ',
    spots: ['river'],
    timeBands: ['day', 'dusk'],
    weatherMult: { clear: 1.25, cloudy: 1.2, rain: 0.9 },
    rarity: 'rare',
    minSizeCm: 24,
    maxSizeCm: 48,
    basePrice: 60,
    allowedBaits: ['earthworm', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#FACC15',
    modelScale: 0.98,
    loreTh: 'นักล่าแม่นยำแห่งคุ้งน้ำ ชอบพ่นน้ำใส่แมลงริมตลิ่ง',
    vagueHintTh: 'มักออกช่วงกลางวันถึงเย็นในคุ้งแม่น้ำ'
  },
  {
    id: 'starlight-arowana',
    nameTh: 'ปลามังกรแสงดาว',
    spots: ['lake', 'river'],
    timeBands: ['night'],
    weatherMult: { clear: 1.5, cloudy: 1.1, rain: 0 },
    rarity: 'epic',
    minSizeCm: 55,
    maxSizeCm: 105,
    basePrice: 145,
    allowedBaits: ['lantern', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#C084FC',
    modelScale: 1.42,
    loreTh: 'เกล็ดสีม่วงเงินเปล่งประกายใต้แสงดาว ออกเฉพาะกลางคืนที่ฝนไม่ตกเท่านั้น',
    vagueHintTh: 'ออกเฉพาะกลางคืนที่ฟ้าโปร่งหรือเมฆครึ้ม (ไม่ออกตอนฝนตก)'
  },

  // --- R3 Harbor & R5 Deepsea Species (Larger & Higher Value) ---
  {
    id: 'blue-swimming-crab',
    nameTh: 'ปูม้าท่าเรือ',
    spots: ['harbor', 'deepsea'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.0, cloudy: 1.15, rain: 1.2 },
    rarity: 'common',
    minSizeCm: 14,
    maxSizeCm: 28,
    basePrice: 14,
    allowedBaits: ALL_BAITS,
    modelFile: 'fish-a.glb',
    tintHex: '#38BDF8',
    modelScale: 0.72,
    loreTh: 'ปูม้าก้ามฟ้าที่มักคลานหากินตามเสาไม้ท่าเรือได้ตลอดทั้งวัน',
    vagueHintTh: 'พบได้เกือบตลอดวัน แถวท่าเรือและทะเล'
  },
  {
    id: 'harbor-mackerel',
    nameTh: 'ปลาทูอ่าวใส',
    spots: ['harbor', 'deepsea'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.1, cloudy: 1.15, rain: 1.0 },
    rarity: 'common',
    minSizeCm: 20,
    maxSizeCm: 38,
    basePrice: 16,
    allowedBaits: ['mixed', 'shrimp', 'lure', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#60A5FA',
    modelScale: 0.85,
    loreTh: 'ปลาเศรษฐกิจประจำอ่าว ว่ายใกล้ผิวน้ำรอบท่าเรือตลอดทั้งวัน',
    vagueHintTh: 'ออกหากินตลอดวัน ชอบอากาศฟ้าใสและเมฆครึ้ม'
  },
  {
    id: 'coral-snapper',
    nameTh: 'ปลากะพงแดง',
    spots: ['harbor', 'deepsea'],
    timeBands: ['dawn', 'day', 'dusk'],
    weatherMult: { clear: 1.2, cloudy: 1.0, rain: 0.85 },
    rarity: 'uncommon',
    minSizeCm: 32,
    maxSizeCm: 64,
    basePrice: 32,
    allowedBaits: ['mixed', 'shrimp', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#FB7185',
    modelScale: 1.08,
    loreTh: 'ปลากะพงสีแดงสด เนื้อแน่น ชอบเหยื่อกุ้งสดและเหยื่อปลอม',
    vagueHintTh: 'มักออกช่วงมีแสงแดด ตั้งแต่เช้าถึงเย็น'
  },
  {
    id: 'harbor-barracuda',
    nameTh: 'ปลาสากเงินท่าเรือ',
    spots: ['harbor', 'deepsea'],
    timeBands: ['day', 'dusk', 'night'],
    weatherMult: { clear: 1.15, cloudy: 1.25, rain: 1.1 },
    rarity: 'uncommon',
    minSizeCm: 45,
    maxSizeCm: 92,
    basePrice: 38,
    allowedBaits: ['mixed', 'shrimp', 'lure', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#93C5FD',
    modelScale: 1.18,
    loreTh: 'ปลานักล่าลำตัวเพรียวยาว ชอบซุ่มรอเหยื่อใกล้แนวเสาท่าเรือ',
    vagueHintTh: 'ออกช่วงกลางวันถึงค่ำ ชอบอากาศเมฆครึ้ม'
  },
  {
    id: 'harbor-flounder',
    nameTh: 'ปลาตาเดียวชายฝั่ง',
    spots: ['harbor', 'deepsea'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.0, cloudy: 1.2, rain: 1.3 },
    rarity: 'uncommon',
    minSizeCm: 26,
    maxSizeCm: 50,
    basePrice: 30,
    allowedBaits: ['mixed', 'shrimp', 'lure', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#D97706',
    modelScale: 0.94,
    loreTh: 'ปลาตัวแบนพรางตัวตามพื้นทรายใกล้เสาท่าเรือ ออกหากินทั้งวันและตอนฝนตก',
    vagueHintTh: 'พบตามพื้นทรายใกล้ท่าเรือ ชอบวันเมฆครึ้มและฝนตก'
  },
  {
    id: 'moon-squid',
    nameTh: 'ปลาหมึกแสงจันทร์',
    spots: ['harbor', 'deepsea'],
    timeBands: ['dusk', 'night'],
    weatherMult: { clear: 1.35, cloudy: 1.1, rain: 0 },
    rarity: 'rare',
    minSizeCm: 28,
    maxSizeCm: 58,
    basePrice: 68,
    allowedBaits: ['shrimp', 'lantern', 'lure', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#A78BFA',
    modelScale: 1.05,
    loreTh: 'เรืองแสงสีม่วงอ่อนใต้แสงจันทร์ ออกเฉพาะช่วงเย็นและกลางคืนที่ฝนไม่ตก',
    vagueHintTh: 'ออกเฉพาะช่วงเย็นและกลางคืนที่ฟ้าใสหรือเมฆครึ้ม (ไม่ออกตอนฝนตก)'
  },
  {
    id: 'storm-tuna',
    nameTh: 'ปลาทูน่าวายุ',
    spots: ['harbor', 'deepsea'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 0, cloudy: 1.3, rain: 2.5 },
    rarity: 'epic',
    minSizeCm: 80,
    maxSizeCm: 165,
    basePrice: 155,
    allowedBaits: ['shrimp', 'lure', 'golden'],
    minRodTier: 2,
    modelFile: 'fish-a.glb',
    tintHex: '#2563EB',
    modelScale: 1.48,
    loreTh: 'ปลานักล่าขนาดยักษ์ที่ว่ายเข้ามาเฉพาะวันที่ฟ้าครึ้ม คลื่นลมแรง หรือฝนตกเท่านั้น',
    vagueHintTh: 'ออกเฉพาะวันเมฆครึ้มหรือฝนตกเท่านั้น (ชุกชุมมากช่วงฝนตก)'
  },

  // --- R4 Waterfall & R5 Deepsea Specialists ---
  {
    id: 'waterfall-loach',
    nameTh: 'ปลาค้อน้ำตก',
    spots: ['waterfall'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.15, cloudy: 1.1, rain: 1.3 },
    rarity: 'uncommon',
    minSizeCm: 18,
    maxSizeCm: 36,
    basePrice: 36,
    allowedBaits: ['mixed', 'earthworm', 'lure', 'golden'],
    modelFile: 'fish-a.glb',
    tintHex: '#2DD4BF',
    modelScale: 0.88,
    loreTh: 'อาศัยตามโขดหินใต้น้ำตกที่กระแสน้ำเย็นและออกซิเจนสูง',
    vagueHintTh: 'พบได้เฉพาะแอ่งน้ำตก ตลอดทั้งวัน'
  },
  {
    id: 'waterfall-salmon',
    nameTh: 'ปลาแซลมอนทวนน้ำ',
    spots: ['waterfall'],
    timeBands: ['dawn', 'day', 'dusk'],
    weatherMult: { clear: 1.0, cloudy: 1.4, rain: 1.8 },
    rarity: 'epic',
    minSizeCm: 62,
    maxSizeCm: 118,
    basePrice: 160,
    allowedBaits: ['earthworm', 'lure', 'golden'],
    minRodTier: 2,
    modelFile: 'fish-a.glb',
    tintHex: '#F472B6',
    modelScale: 1.36,
    loreTh: 'ว่ายทวนกระแสน้ำตกขึ้นมาอย่างสง่างาม พบมากตอนฝนโปรย',
    vagueHintTh: 'ออกช่วงเช้าถึงเย็น ชอบวันเมฆครึ้มและฝนตก'
  },
  {
    id: 'deep-grouper',
    nameTh: 'ปลาเก๋ายักษ์ทะเลลึก',
    spots: ['deepsea'],
    timeBands: ALL_TIMES,
    weatherMult: { clear: 1.1, cloudy: 1.25, rain: 1.35 },
    rarity: 'rare',
    minSizeCm: 65,
    maxSizeCm: 145,
    basePrice: 95,
    allowedBaits: ['mixed', 'shrimp', 'lure', 'golden'],
    minRodTier: 2,
    modelFile: 'fish-b.glb',
    tintHex: '#0EA5E9',
    modelScale: 1.35,
    loreTh: 'ปลาเก๋าขนาดมหึมาแห่งทะเลลึก ลำตัวกว้างและแรงดึงมหาศาล',
    vagueHintTh: 'พบในทะเลลึกตลอดทั้งวัน โดยเฉพาะวันคลื่นลมแรง'
  },
  {
    id: 'deep-lanternfish',
    nameTh: 'ปลาโคมน้ำลึก',
    spots: ['deepsea'],
    timeBands: ['dusk', 'night'],
    weatherMult: { clear: 1.1, cloudy: 1.25, rain: 1.4 },
    rarity: 'rare',
    minSizeCm: 24,
    maxSizeCm: 48,
    basePrice: 82,
    allowedBaits: ['shrimp', 'lantern', 'golden'],
    modelFile: 'fish-b.glb',
    tintHex: '#818CF8',
    modelScale: 0.96,
    loreTh: 'มีจุดเรืองแสงเรียงข้างลำตัว จะลอยขึ้นใกล้ผิวน้ำลึกในยามค่ำคืน',
    vagueHintTh: 'ออกเฉพาะช่วงค่ำถึงดึกในทะเลลึก'
  },
  {
    id: 'abyssal-oarfish',
    nameTh: 'ปลาพญานาคทะเลลึก',
    spots: ['deepsea'],
    timeBands: ['dawn', 'night'],
    weatherMult: { clear: 0.9, cloudy: 1.3, rain: 1.9 },
    rarity: 'epic',
    minSizeCm: 140,
    maxSizeCm: 310,
    basePrice: 220,
    allowedBaits: ['shrimp', 'lantern', 'golden'],
    minRodTier: 3,
    modelFile: 'fish-b.glb',
    tintHex: '#F43F5E',
    modelScale: 1.52,
    loreTh: 'ปลาริบบิ้นลำตัวยาวสีเงินครีบแดงจากก้นสมุทรลึก',
    vagueHintTh: 'มักลอยขึ้นช่วงเช้ามืดหรือกลางดึกในทะเลลึก'
  },

  // =========================================================================
  // 6 LEGENDARY FISH (All windows >= 3h; 5 of 6 playable during 06:00-23:00!)
  // =========================================================================
  {
    id: 'crystal-goldfish',
    nameTh: 'ปลาทองคริสตัล',
    spots: ['lake'],
    timeBands: ['dawn', 'day'],
    hourWindow: [6, 9],
    legendaryBaseProb: 0.085,
    requiredWeather: 'clear',
    weatherMult: { clear: 1.0, cloudy: 0, rain: 0 },
    rarity: 'legendary',
    minSizeCm: 42,
    maxSizeCm: 76,
    basePrice: 420,
    allowedBaits: ['golden'],
    minRodTier: 2,
    modelFile: 'fish-b.glb',
    tintHex: '#FBBF24',
    modelScale: 1.62,
    loreTh: 'เห็นเงาทองในทะเลสาบตั้งแต่ R1 แต่ต้องใช้เบ็ด T2+ และเหยื่อทองคำจึงจะดึงขึ้นได้',
    vagueHintTh: 'ออกช่วงเช้า 06:00–09:00 น. ในวันที่ฟ้าโปร่งใส',
    legendaryHintTh: 'ช่วง 06:00–09:00 น. ที่ทะเลสาบคริสตัล ฟ้าใส ใช้เหยื่อทองคำ + เบ็ด T2 ขึ้นไป'
  },
  {
    id: 'dragon-eel',
    nameTh: 'ปลาไหลมังกร',
    spots: ['river'],
    timeBands: ['dusk', 'night'],
    hourWindow: [20, 23],
    altHourWindow: [17, 20],
    altWindowMult: 0.5,
    legendaryBaseProb: 0.012,
    requiredWeather: 'rain',
    weatherMult: { clear: 0, cloudy: 0, rain: 1.0 },
    rarity: 'legendary',
    minSizeCm: 110,
    maxSizeCm: 195,
    basePrice: 480,
    allowedBaits: ['lantern', 'golden'],
    minRodTier: 2,
    modelFile: 'fish-a.glb',
    tintHex: '#F59E0B',
    modelScale: 1.7,
    loreTh: 'ปลาไหลยักษ์เกล็ดทองคำที่เลื้อยออกมาล่าเหยื่อในคุ้งน้ำยามค่ำฝนตก (พบได้บ้างช่วงเย็นแต่หายากกว่า)',
    vagueHintTh: 'ออกช่วงค่ำ 20:00–23:00 น. (หรือช่วงเย็นโอกาสลดครึ่งหนึ่ง) ขณะฝนตก',
    legendaryHintTh: 'ช่วง 20:00–23:00 น. (ทางเลือก 17:00–20:00 โอกาส ×0.5) ที่แม่น้ำ ขณะฝนตก ใช้ตะเกียงล่อหรือเหยื่อทองคำ (เบ็ด T2+)'
  },
  {
    id: 'moonlight-fish',
    nameTh: 'ปลาแสงจันทร์',
    spots: ['waterfall'],
    timeBands: ['dusk', 'night'],
    hourWindow: [22, 1],
    altHourWindow: [18, 21],
    altWindowMult: 0.5,
    legendaryBaseProb: 0.012,
    requiredWeather: 'clear',
    weatherMult: { clear: 1.0, cloudy: 0, rain: 0 },
    rarity: 'legendary',
    minSizeCm: 65,
    maxSizeCm: 120,
    basePrice: 560,
    allowedBaits: ['lantern', 'golden'],
    minRodTier: 2,
    modelFile: 'fish-b.glb',
    tintHex: '#E0E7FF',
    modelScale: 1.65,
    loreTh: 'ปลาครีบเงินเรืองแสงใต้เงาจันทร์ ณ แอ่งน้ำตกยอดเขา (มีโอกาสโผล่ช่วงหัวค่ำในอัตราครึ่งหนึ่ง)',
    vagueHintTh: 'ออกช่วงดึก 22:00–01:00 น. (หรือหัวค่ำโอกาสลดครึ่งหนึ่ง) ในคืนฟ้าใส',
    legendaryHintTh: 'ช่วง 22:00–01:00 น. (ทางเลือก 18:00–21:00 โอกาส ×0.5) ที่น้ำตก คืนฟ้าใส ใช้ตะเกียงล่อหรือเหยื่อทองคำ (เบ็ด T2+)'
  },
  {
    id: 'tiger-shark',
    nameTh: 'ปลาฉลามเสือ',
    spots: ['harbor'],
    timeBands: ['day', 'dusk'],
    hourWindow: [16, 19],
    legendaryBaseProb: 0.012,
    requiredWeather: 'cloudy',
    weatherMult: { clear: 0, cloudy: 1.0, rain: 0 },
    rarity: 'legendary',
    minSizeCm: 195,
    maxSizeCm: 360,
    basePrice: 640,
    allowedBaits: ['shrimp', 'lure', 'golden'],
    minRodTier: 3,
    modelFile: 'fish-a.glb',
    tintHex: '#F97316',
    modelScale: 1.82,
    loreTh: 'นักล่าลายพาดกลอนแห่งท้องทะเลที่ว่ายเข้ามาล่าเหยื่อใกล้ท่าเรือยามฟ้าครึ้มช่วงบ่ายแก่ถึงเย็น',
    vagueHintTh: 'มักโผล่แถวท่าเรือช่วงเย็น 16:00–19:00 น. ในวันเมฆครึ้ม',
    legendaryHintTh: 'ช่วง 16:00–19:00 น. ที่ท่าเรือผจญภัย วันเมฆครึ้ม ใช้กุ้งสด เหยื่อปลอม หรือเหยื่อทองคำ (เบ็ด T3+)'
  },
  {
    id: 'giant-squid',
    nameTh: 'หมึกยักษ์',
    spots: ['deepsea'],
    timeBands: ['night'],
    hourWindow: [20, 23],
    legendaryBaseProb: 0.01,
    requiredWeather: 'rain',
    weatherMult: { clear: 0, cloudy: 0, rain: 1.0 },
    rarity: 'legendary',
    minSizeCm: 240,
    maxSizeCm: 450,
    basePrice: 700,
    allowedBaits: ['lantern', 'golden'],
    minRodTier: 3,
    modelFile: 'fish-b.glb',
    tintHex: '#FB7185',
    modelScale: 1.85,
    loreTh: 'อสูรแห่งท้องทะเลลึกที่โผล่ขึ้นสู่ผิวน้ำเฉพาะพายุฝนช่วงค่ำ',
    vagueHintTh: 'ปรากฏตัวในทะเลลึกช่วงค่ำ 20:00–23:00 น. ที่มีฝนตก',
    legendaryHintTh: 'ช่วง 20:00–23:00 น. ที่ทะเลลึกปลายแหลม ขณะฝนตก ใช้ตะเกียงล่อหรือเหยื่อทองคำ (เบ็ด T3+)'
  },
  {
    id: 'coelacanth',
    nameTh: 'ปลาซีลาแคนท์',
    spots: ['deepsea'],
    timeBands: ['night', 'dawn'],
    hourWindow: [3, 6],
    legendaryBaseProb: 0.015,
    requiredWeather: 'rain',
    weatherMult: { clear: 0, cloudy: 0, rain: 1.0 },
    rarity: 'legendary',
    minSizeCm: 145,
    maxSizeCm: 230,
    basePrice: 820,
    allowedBaits: ['lantern', 'golden'],
    minRodTier: 3,
    modelFile: 'fish-b.glb',
    tintHex: '#38BDF8',
    modelScale: 1.78,
    loreTh: 'ฟอสซิลมีชีวิตจากยุคล้านปี ปรากฏตัวเฉพาะก่อนรุ่งสางท่ามกลางสายฝนแห่งทะเลลึก',
    vagueHintTh: 'ซ่อนตัวในทะเลลึก จะโผล่ช่วง 03:00–06:00 น. ตอนฝนตกเท่านั้น',
    legendaryHintTh: 'ช่วง 03:00–06:00 น. ที่ทะเลลึกปลายแหลม ขณะฝนตก ใช้ตะเกียงล่อหรือเหยื่อทองคำ (เหยื่อทองเพิ่มโอกาส ×3, เบ็ด T3+)'
  }
];

export function getTimeBandForHour(hour: number): WorldTimeBand {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

export function isHourInWindow(hour: number, window: [number, number]): boolean {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const [start, end] = window;
  if (start < end) return h >= start && h < end;
  return h >= start || h < end;
}

export function formatHourWindow(window: [number, number]): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(window[0])}:00–${pad(window[1])}:00 น.`;
}

export function formatSizeDisplay(species: FishSpeciesConfig, sizeCm: number, hasRuler: boolean): string {
  if (hasRuler) return `${sizeCm} ซม.`;
  const span = Math.max(1, species.maxSizeCm - species.minSizeCm);
  const ratio = (sizeCm - species.minSizeCm) / span;
  if (ratio >= 0.72) return 'ใหญ่';
  if (ratio >= 0.35) return 'กลาง';
  return 'เล็ก';
}

export function computeReactionMs(spot: FishingSpotConfig, rarity: FishRarity): number {
  return Math.round(spot.baseTapSec * 1000 * RARITY_TAP_MULT[rarity]);
}

export interface StruggleTuning {
  tensionHoldCalm: number;
  tensionHoldThrash: number;
  tensionReleaseCalm: number;
  tensionReleaseThrash: number;
  progressHoldCalm: number;
  progressHoldThrash: number;
  progressDecay: number;
  cycleTicks: number;
  thrashStartTick: number;
}

/** Per-rarity pull-vs-release struggle tuning (55ms tick): common ~2.5-3s, rare ~5-6s, legendary ~9-12s */
export const STRUGGLE_BY_RARITY: Record<FishRarity, StruggleTuning> = {
  common:    { tensionHoldCalm: 1.4, tensionHoldThrash: 3.4, tensionReleaseCalm: 4.5, tensionReleaseThrash: 2.8, progressHoldCalm: 3.6, progressHoldThrash: 1.6, progressDecay: 0.15, cycleTicks: 46, thrashStartTick: 32 },
  uncommon:  { tensionHoldCalm: 1.9, tensionHoldThrash: 4.2, tensionReleaseCalm: 4.1, tensionReleaseThrash: 2.4, progressHoldCalm: 2.8, progressHoldThrash: 1.2, progressDecay: 0.22, cycleTicks: 44, thrashStartTick: 28 },
  rare:      { tensionHoldCalm: 2.3, tensionHoldThrash: 4.9, tensionReleaseCalm: 3.8, tensionReleaseThrash: 2.1, progressHoldCalm: 2.3, progressHoldThrash: 1.0, progressDecay: 0.30, cycleTicks: 42, thrashStartTick: 25 },
  epic:      { tensionHoldCalm: 2.7, tensionHoldThrash: 5.5, tensionReleaseCalm: 3.5, tensionReleaseThrash: 1.9, progressHoldCalm: 1.9, progressHoldThrash: 0.85, progressDecay: 0.36, cycleTicks: 40, thrashStartTick: 22 },
  legendary: { tensionHoldCalm: 3.1, tensionHoldThrash: 6.2, tensionReleaseCalm: 3.2, tensionReleaseThrash: 1.7, progressHoldCalm: 1.55, progressHoldThrash: 0.7, progressDecay: 0.42, cycleTicks: 38, thrashStartTick: 20 }
};

export function shouldTriggerStruggle(_spot: FishingSpotConfig, _species: FishSpeciesConfig, _sizeCm: number): boolean {
  // Every catch now enters interactive pull-vs-release struggle scaled by rarity!
  return true;
}

export function getAvailableFish(
  spot: FishingSpotId,
  time: WorldTimeBand,
  weather: WorldWeatherKind,
  bait?: BaitId,
  hour?: number
): FishSpeciesConfig[] {
  return FISH_CATALOG.filter((f) => {
    if (!f.spots.includes(spot as ActiveFishingSpotId)) return false;
    if (f.hourWindow !== undefined) {
      if (hour === undefined) return false;
      const inMain = isHourInWindow(hour, f.hourWindow);
      const inAlt = f.altHourWindow ? isHourInWindow(hour, f.altHourWindow) : false;
      if (!inMain && !inAlt) return false;
    } else if (!f.timeBands.includes(time)) {
      return false;
    }
    if (f.requiredWeather && f.requiredWeather !== weather) return false;
    if ((f.weatherMult[weather] ?? 0) <= 0) return false;
    if (bait && !f.allowedBaits.includes(bait)) return false;
    return true;
  });
}

export interface RolledCatch {
  species: FishSpeciesConfig;
  sizeCm: number;
  price: number;
  isTrophy: boolean;
}

export function rollCatchFish(
  spot: FishingSpotId,
  time: WorldTimeBand,
  weather: WorldWeatherKind,
  bait: BaitId,
  extraRareMult = 1.0,
  hour?: number,
  dryStreak = 0,
  forceLegendaryId?: string | null
): RolledCatch | null {
  if (forceLegendaryId) {
    const forced = FISH_CATALOG.find((f) => f.id === forceLegendaryId);
    if (forced) return finalizeRoll(forced);
  }

  let pool = getAvailableFish(spot, time, weather, bait, hour);
  if (pool.length === 0) {
    pool = getAvailableFish(spot, time, weather, undefined, hour).filter((f) => f.rarity !== 'legendary');
  }
  if (pool.length === 0) return null;

  const pityBonusProb = dryStreak >= PITY_THRESHOLD ? (dryStreak - PITY_THRESHOLD + 1) * PITY_STEP_PROBABILITY : 0;

  const legendaryPool = pool.filter((f) => f.rarity === 'legendary');
  if (legendaryPool.length > 0) {
    const picked = legendaryPool[Math.floor(Math.random() * legendaryPool.length)];
    const inMain = picked.hourWindow && hour !== undefined ? isHourInWindow(hour, picked.hourWindow) : true;
    const altMult = !inMain && picked.altHourWindow ? (picked.altWindowMult ?? 0.5) : 1.0;
    const goldMult = bait === 'golden' ? GOLDEN_BAIT_LEGENDARY_MULT : 1.0;
    const baseP = picked.legendaryBaseProb ?? LEGENDARY_BASE_PROBABILITY;
    const legChance = Math.min(0.45, (baseP * goldMult * altMult) + pityBonusProb);
    if (Math.random() < legChance) {
      return finalizeRoll(picked);
    }
  }

  const regularPool = pool.filter((f) => f.rarity !== 'legendary');
  const activePool = regularPool.length > 0 ? regularPool : pool;

  const baitCfg = BAIT_CATALOG.find((b) => b.id === bait);
  const rareBoost = (baitCfg?.rareMultiplier ?? 1.0) * extraRareMult;
  const pityRareMult = 1 + pityBonusProb * 8;

  const weighted = activePool.map((f) => {
    const baseW = RARITY_WEIGHTS[f.rarity];
    const wMult = f.weatherMult[weather] ?? 1.0;
    const isRarePlus = f.rarity === 'rare' || f.rarity === 'epic' || f.rarity === 'legendary';
    return { fish: f, weight: baseW * wMult * (isRarePlus ? rareBoost * pityRareMult : 1.0) };
  });

  const total = weighted.reduce((acc, item) => acc + item.weight, 0);
  let r = Math.random() * total;
  let picked = weighted[0].fish;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) {
      picked = item.fish;
      break;
    }
  }

  return finalizeRoll(picked);
}

function finalizeRoll(picked: FishSpeciesConfig): RolledCatch {
  const u = (Math.random() + Math.random()) / 2;
  let sizeCm = Math.round(picked.minSizeCm + u * (picked.maxSizeCm - picked.minSizeCm));
  const sizeRatio = (sizeCm - picked.minSizeCm) / Math.max(1, picked.maxSizeCm - picked.minSizeCm);
  let price = Math.round(picked.basePrice * (0.85 + sizeRatio * 0.45));

  const trophyChance = picked.rarity === 'legendary' ? TROPHY_CHANCE_LEGENDARY : TROPHY_CHANCE_NORMAL;
  const isTrophy = Math.random() < trophyChance;
  if (isTrophy) {
    sizeCm = Math.round(sizeCm * TROPHY_SIZE_MULTIPLIER);
    price = Math.round(price * TROPHY_PRICE_MULTIPLIER);
  }

  return { species: picked, sizeCm, price, isTrophy };
}

// =========================================================================
// FISH WEIGHT (c * L^3), BAG TIERS, FRESHNESS, MARKET & HARBOR FISH STALL
// =========================================================================

export type BagTierId = 'cloth' | 'basket' | 'cooler' | 'boat_hold';

export interface BagTierConfig {
  id: BagTierId;
  nameTh: string;
  maxWeightKg: number;
  maxSlots: number;
  requiredRank: AnglerRank;
  price: number;
  freshnessDecayPerHour: number; // % per real hour
  icon: string;
}

export const BAG_TIERS: BagTierConfig[] = [
  { id: 'cloth', nameTh: 'กระเป๋าผ้า', maxWeightKg: 6, maxSlots: 6, requiredRank: 1, price: 0, freshnessDecayPerHour: 8.0, icon: '🎒' },
  { id: 'basket', nameTh: 'ตะกร้าสาน', maxWeightKg: 12, maxSlots: 10, requiredRank: 2, price: 300, freshnessDecayPerHour: 7.0, icon: '🧺' },
  { id: 'cooler', nameTh: 'ลังน้ำแข็ง', maxWeightKg: 25, maxSlots: 16, requiredRank: 4, price: 1200, freshnessDecayPerHour: 2.7, icon: '🧊' },
  { id: 'boat_hold', nameTh: 'ระวางเรือ', maxWeightKg: 80, maxSlots: 40, requiredRank: 5, price: 3500, freshnessDecayPerHour: 2.2, icon: '⛵' }
];

/** Wholesale base price per kg by rarity (tuned with demand 0.7-1.3x) */
export const MARKET_PRICE_PER_KG: Record<FishRarity, number> = {
  common: 20,
  uncommon: 45,
  rare: 110,
  epic: 280,
  legendary: 900
};

/** Shape coefficient c (0.000012 - 0.000020) for Weight(kg) = c * L(cm)^3 */
export function getSpeciesWeightCoeff(speciesId: string): number {
  if (/eel|oarfish|barracuda/.test(speciesId)) return 0.000012; // slender
  if (/crab|flounder|goldfish|koi|barb/.test(speciesId)) return 0.000019; // stout/deep-bodied
  if (/shark|tuna|grouper|squid/.test(speciesId)) return 0.000016; // muscular
  return 0.000015; // standard fusiform (40cm carp ~ 1.2kg at 0.0000188)
}

export function computeFishWeightKg(speciesId: string, sizeCm: number): number {
  const c = getSpeciesWeightCoeff(speciesId);
  const kg = c * Math.pow(Math.max(1, sizeCm), 3);
  return Math.max(0.05, Math.round(kg * 100) / 100);
}

/** Freshness multiplier: 0.4 + 0.6 * (freshnessPct / 100), floor 40% */
export function computeFreshnessMultiplier(freshnessPct: number): number {
  const f = Math.max(0, Math.min(100, freshnessPct)) / 100;
  return 0.4 + 0.6 * f;
}

export const FISH_STALL_CONFIG = {
  requiredRank: 1 as AnglerRank,
  unlockPrice: 0,
  slotUpgrades: [
    { slots: 8, price: 0, labelTh: 'ตู้โชว์ 8 ช่อง (เริ่มต้น)' },
    { slots: 12, price: 650, labelTh: 'ตู้โชว์ 12 ช่อง' },
    { slots: 16, price: 1400, labelTh: 'ตู้โชว์ 16 ช่อง' }
  ],
  minPriceMult: 0.5,
  maxPriceMult: 3.0,
  defaultPriceMult: 1.35,
  /** Operating hours & customer rate multipliers */
  peakStartHour: 17,
  peakEndHour: 21,
  peakCustomerMult: 1.5,
  dayStartHour: 8,
  dayEndHour: 17,
  dayCustomerMult: 0.85,
  rainCustomerMult: 0.6,
  /** Base customer arrival interval (20-40s) */
  baseCustomerMinSec: 18,
  baseCustomerMaxSec: 34,
  /** Daily operating costs (coins/day) */
  dailyRentCoins: 0,
  dailyIceCoins: 15,
  /** Display case freshness decay (%/hr) */
  decayWithIcePerHour: 2.7,
  decayWithoutIcePerHour: 8.0,
  /** Offline simulation cap */
  maxOfflineHours: 8,
  /** Customer willingness-to-pay ratio range relative to today's market price */
  wtpMinMult: 0.85,
  wtpMaxMult: 1.75,
  /** Emerald Village Town Plaza placement (front-right of village along main road to lake) */
  worldPos: [-4.8, 0.35, 7.8] as [number, number, number],
  worldRotY: -0.55
};

