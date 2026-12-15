/**
 * Config-Driven Festival & Event Catalog for Spendly World.
 * Supports 5 date rule types: fixed, nthWeekday, table, moonPhase, islandCalendar.
 * Remote config JSON (if hosted at REMOTE_EVENTS_CONFIG_URL) can override this catalog cleanly without code edits.
 */

export type EventDateRule =
  | {
      type: 'fixed';
      /** Month 1..12 */
      month: number;
      /** Day 1..31 */
      day: number;
      /** Total inclusive duration in days (default 1; supports year-wrap e.g. Dec 31 + 3 days -> Dec 31, Jan 1, Jan 2) */
      durationDays?: number;
    }
  | {
      type: 'nthWeekday';
      /** Month 1..12 */
      month: number;
      /** 0=Sun, 1=Mon, ..., 6=Sat */
      weekday: number;
      /** 1st, 2nd, 3rd, 4th occurrence */
      nth: number;
      durationDays?: number;
    }
  | {
      type: 'table';
      /** Explicit year -> { start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' } | null (never auto-computed or guessed!) */
      datesByYear: Record<number, { start: string; end: string } | null>;
    }
  | {
      type: 'moonPhase';
      /** Approximate 29.53-day lunar cycle (±1 day tolerance) — ONLY for Full Moon Night event */
      phase: 'full';
    }
  | {
      type: 'islandCalendar';
      /** Island season: 'summer' (ร้อน) | 'rainy' (ฝน) | 'winter' (หนาว) | 'any' */
      season: 'summer' | 'rainy' | 'winter' | 'any';
      /** Island day 1..20 within the season */
      startIslandDay: number;
      endIslandDay: number;
    };

export type EventVisualTheme =
  | 'new-year'
  | 'christmas'
  | 'calm-buddhist'
  | 'water-festival'
  | 'romance'
  | 'spooky'
  | 'lunar-red'
  | 'family'
  | 'full-moon'
  | 'island-season';

export interface EventRewardItem {
  id: string;
  labelTh: string;
  icon: string;
  gems?: number;
  coins?: number;
  decorId?: string;
  /** Optional consecutive login day required (e.g. 1, 2, 3 for New Year 3-day streak) */
  loginDayRequired?: number;
}

export interface WorldEventConfig {
  id: string;
  nameTh: string;
  shortNameTh: string;
  icon: string;
  dateRule: EventDateRule;
  theme: EventVisualTheme;
  /** Calm religious holiday: serene theme, NO noisy minigames, NO loud audio */
  calmTheme?: boolean;
  /** Optional status badge e.g. 'รอยืนยัน' or 'รอตรวจสอบ' */
  statusTag?: 'รอยืนยัน' | 'รอตรวจสอบ';
  /** Whether full interactive festival decor & rewards are implemented in this phase */
  implementedInPhase: boolean;
  /** Announcement text shown in banner & popup */
  announcementTh: string;
  descriptionTh: string;
  /** Optional special festival fish id(s) */
  specialFishTh?: string[];
  /** Rewards claimable ONCE per festival occurrence per user */
  rewards: EventRewardItem[];
  /** Condition text shown in UI */
  claimConditionTh: string;
}

export const REMOTE_EVENTS_CONFIG_URL = '/assets/world/events-remote.json';

/**
 * Shared Island Calendar Epoch: 2026-01-01 00:00:00 +07:00 (Bangkok time)
 * 1 Island Day = 2 Real Days; 1 Island Year = 3 Seasons (ร้อน/ฝน/หนาว) × 20 Island Days = 60 Island Days.
 */
export const ISLAND_CALENDAR_EPOCH_ISO = '2026-01-01T00:00:00+07:00';
export const ISLAND_DAYS_PER_REAL_DAY = 0.5; // 1 island day = 2 real days
export const ISLAND_DAYS_PER_SEASON = 20;

export const EVENTS_CATALOG: WorldEventConfig[] = [
  // =========================================================================
  // PHASE 1 IMPLEMENTED FESTIVALS (2 Full Festivals: Christmas & New Year)
  // =========================================================================
  {
    id: 'christmas',
    nameTh: 'เทศกาลคริสต์มาสแห่งเกาะมรกต',
    shortNameTh: 'คริสต์มาส',
    icon: '🎄',
    dateRule: { type: 'fixed', month: 12, day: 25, durationDays: 1 },
    theme: 'christmas',
    implementedInPhase: true,
    announcementTh: '🎄 สุขสันต์วันคริสต์มาส! ไฟประดับต้นไม้สว่างไสว และซานต้าแวะเรือมาส่งของขวัญที่ท่าเรือแล้ว!',
    descriptionTh: 'เกาะมรกตประดับไฟคริสต์มาสอบอุ่นรอบต้นไม้ พร้อมซานต้าล่องเรือมาแจกของขวัญพิเศษที่ท่าเรือผจญภัย',
    specialFishTh: ['ปลาเทราต์คริสตัลหิมะ (พิเศษวันคริสต์มาส)'],
    claimConditionTh: 'ล็อกอินเข้าเกาะในวันคริสต์มาส (รับได้ 1 ครั้งต่อเทศกาล)',
    rewards: [
      { id: 'xmas_login', labelTh: 'ของขวัญซานต้า (+150 เพชร + หมวกซานต้าน้องมรกต)', icon: '🎁', gems: 150, coins: 120, decorId: 'santa-hat' }
    ]
  },
  {
    id: 'new-year',
    nameTh: 'ส่งท้ายปีเก่า - ต้อนรับปีใหม่',
    shortNameTh: 'ปีใหม่',
    icon: '🎆',
    dateRule: { type: 'fixed', month: 12, day: 31, durationDays: 3 }, // Dec 31, Jan 1, Jan 2
    theme: 'new-year',
    implementedInPhase: true,
    announcementTh: '🎆 ร่วมนับถอยหลังส่งท้ายปีเก่า ชมโคมไฟและพลุที่ท่าเรือคืน 31 ธ.ค. พร้อมรับรางวัลล็อกอิน 3 วันติด!',
    descriptionTh: 'ประดับโคมไฟและพลุเฉลิมฉลองที่ท่าเรือในคืนวันที่ 31 ธ.ค. พร้อมตัวนับถอยหลังสู่ปีใหม่และรางวัลล็อกอิน 3 วันต่อเนื่อง',
    specialFishTh: ['ปลาคาร์ปทองคำปีใหม่'],
    claimConditionTh: 'ล็อกอินต่อเนื่อง 3 วันในช่วง 31 ธ.ค. – 2 ม.ค. (รับได้ครั้งเดียวต่อขั้น)',
    rewards: [
      { id: 'ny_day1', labelTh: 'วันที่ 1 (31 ธ.ค.): โคมไฟปีใหม่ + 80 เพชร', icon: '🏮', gems: 80, decorId: 'ny-lantern', loginDayRequired: 1 },
      { id: 'ny_day2', labelTh: 'วันที่ 2 (1 ม.ค.): พลุฉลอง + 120 เพชร', icon: '🎇', gems: 120, coins: 100, loginDayRequired: 2 },
      { id: 'ny_day3', labelTh: 'วันที่ 3 (2 ม.ค.): ซุ้มประตูปีใหม่ + 200 เพชร', icon: '🎊', gems: 200, decorId: 'ny-arch', loginDayRequired: 3 }
    ]
  },

  // =========================================================================
  // CONFIG-DRIVEN ANNUAL & TABLE FESTIVALS (Verified 2026-2027 Dates)
  // =========================================================================
  {
    id: 'childrens-day',
    nameTh: 'วันเด็กแห่งชาติ',
    shortNameTh: 'วันเด็ก',
    icon: '🎈',
    dateRule: { type: 'nthWeekday', month: 1, weekday: 6, nth: 2, durationDays: 1 }, // 2nd Saturday of Jan (2027-01-09)
    theme: 'family',
    implementedInPhase: false,
    announcementTh: '🎈 สุขสันต์วันเด็กแห่งชาติ! แวะรับลูกโป่งและโบนัสออมเงินสำหรับนักสำรวจตัวน้อย',
    descriptionTh: 'ตรงกับวันเสาร์ที่ 2 ของเดือนมกราคมทุกปี (ปี 2027 ตรงกับ 9 ม.ค. 2027)',
    claimConditionTh: 'ล็อกอินในวันเด็กแห่งชาติ',
    rewards: [{ id: 'child_gift', labelTh: 'ของขวัญวันเด็ก (+60 เพชร)', icon: '🎈', gems: 60 }]
  },
  {
    id: 'chinese-new-year',
    nameTh: 'เทศกาลตรุษจีน',
    shortNameTh: 'ตรุษจีน',
    icon: '🧧',
    dateRule: {
      type: 'table',
      datesByYear: {
        2027: { start: '2027-02-06', end: '2027-02-06' }
      }
    },
    theme: 'lunar-red',
    statusTag: 'รอยืนยัน',
    implementedInPhase: false,
    announcementTh: '🧧 ซินเจียยู่อี่ ซินนี้ฮวดไช้! (วันที่ประมาณการ 6 ก.พ. 2027 — รอยืนยัน)',
    descriptionTh: 'เทศกาลขึ้นปีใหม่จีนพร้อมอั่งเปาเหรียญออมและโคมแดง (วันที่อยู่ระหว่างรอยืนยันอย่างเป็นทางการ)',
    claimConditionTh: 'ล็อกอินในวันตรุษจีน',
    rewards: [{ id: 'cny_angpao', labelTh: 'ซองอั่งเปา (+128 เพชร)', icon: '🧧', gems: 128 }]
  },
  {
    id: 'valentines',
    nameTh: 'วันวาเลนไทน์',
    shortNameTh: 'วาเลนไทน์',
    icon: '💝',
    dateRule: { type: 'fixed', month: 2, day: 14, durationDays: 1 },
    theme: 'romance',
    implementedInPhase: false,
    announcementTh: '💝 สุขสันต์วันแห่งความรัก! มอบดอกกุหลาบให้น้องมรกตและรับโบนัสออมคู่',
    descriptionTh: 'เทศกาลแห่งความรัก 14 กุมภาพันธ์ของทุกปี',
    claimConditionTh: 'ล็อกอินในวันวาเลนไทน์',
    rewards: [{ id: 'val_gift', labelTh: 'ช่อกุหลาบมรกต (+80 เพชร)', icon: '🌹', gems: 80 }]
  },
  {
    id: 'makha-bucha',
    nameTh: 'วันมาฆบูชา',
    shortNameTh: 'มาฆบูชา',
    icon: '🕯️',
    dateRule: {
      type: 'table',
      datesByYear: {
        2027: { start: '2027-02-21', end: '2027-02-21' }
      }
    },
    theme: 'calm-buddhist',
    calmTheme: true,
    implementedInPhase: false,
    announcementTh: '🕯️ วันมาฆบูชา — ขอเชิญชวนทำจิตใจให้สงบและร่วมเวียนเทียนอย่างสำรวมบนเกาะมรกต',
    descriptionTh: 'วันสำคัญทางพระพุทธศาสนา (ธีมสงบ ไม่มีมินิเกมเสียงดัง)',
    claimConditionTh: 'ร่วมจุดเทียนสงบใจในวันมาฆบูชา',
    rewards: [{ id: 'makha_calm', labelTh: 'ดอกบัวแห่งสติ (+50 เพชร)', icon: '🪷', gems: 50 }]
  },
  {
    id: 'songkran',
    nameTh: 'เทศกาลสงกรานต์',
    shortNameTh: 'สงกรานต์',
    icon: '💦',
    dateRule: { type: 'fixed', month: 4, day: 13, durationDays: 3 }, // Apr 13-15
    theme: 'water-festival',
    implementedInPhase: false,
    announcementTh: '💦 สุขสันต์วันสงกรานต์! สืบสานประเพณีรดน้ำดำหัวและรับรางวัลปีใหม่ไทย 13–15 เม.ย.',
    descriptionTh: 'เทศกาลปีใหม่ไทย 13–15 เมษายนของทุกปี',
    claimConditionTh: 'ล็อกอินในช่วงเทศกาลสงกรานต์',
    rewards: [{ id: 'songkran_gift', labelTh: 'พวงมาลัยวันสงกรานต์ (+120 เพชร)', icon: '🌼', gems: 120 }]
  },
  {
    id: 'visakha-bucha',
    nameTh: 'วันวิสาขบูชา',
    shortNameTh: 'วิสาขบูชา',
    icon: '🪷',
    dateRule: {
      type: 'table',
      datesByYear: {
        2027: { start: '2027-05-20', end: '2027-05-20' }
      }
    },
    theme: 'calm-buddhist',
    calmTheme: true,
    implementedInPhase: false,
    announcementTh: '🪷 วันวิสาขบูชา — บรรยากาศสงบเย็นใต้แสงโคมประทีปบนเกาะมรกต',
    descriptionTh: 'วันสำคัญทางพระพุทธศาสนา (ธีมสงบ ไม่มีมินิเกมเสียงดัง)',
    claimConditionTh: 'ร่วมจุดประทีปในวันวิสาขบูชา',
    rewards: [{ id: 'visakha_calm', labelTh: 'ประทีปวิสาขะ (+50 เพชร)', icon: '🕯️', gems: 50 }]
  },
  {
    id: 'asalha-bucha',
    nameTh: 'วันอาสาฬหบูชา',
    shortNameTh: 'อาสาฬหบูชา',
    icon: '🕯️',
    dateRule: {
      type: 'table',
      datesByYear: {
        2027: { start: '2027-07-18', end: '2027-07-18' }
      }
    },
    theme: 'calm-buddhist',
    calmTheme: true,
    implementedInPhase: false,
    announcementTh: '🕯️ วันอาสาฬหบูชา — เกาะมรกตอยู่ในบรรยากาศสงบและงดเสียงดัง',
    descriptionTh: 'วันสำคัญทางพระพุทธศาสนา (ธีมสงบ ไม่มีมินิเกมเสียงดัง)',
    claimConditionTh: 'ร่วมถวายเทียนอย่างสงบในวันอาสาฬหบูชา',
    rewards: [{ id: 'asalha_calm', labelTh: 'เทียนพรรษา (+50 เพชร)', icon: '🕯️', gems: 50 }]
  },
  {
    id: 'khao-phansa',
    nameTh: 'วันเข้าพรรษา',
    shortNameTh: 'เข้าพรรษา',
    icon: '🙏',
    dateRule: {
      type: 'table',
      datesByYear: {
        2027: { start: '2027-07-20', end: '2027-07-20' }
      }
    },
    theme: 'calm-buddhist',
    calmTheme: true,
    implementedInPhase: false,
    announcementTh: '🙏 วันเข้าพรรษา — เริ่มต้นช่วงเวลาแห่งความเพียรและการออมอย่างมีสติ',
    descriptionTh: 'วันสำคัญทางพระพุทธศาสนา (ธีมสงบ ไม่มีเสียงดัง)',
    claimConditionTh: 'ล็อกอินในวันเข้าพรรษา',
    rewards: [{ id: 'phansa_calm', labelTh: 'ดอกบัวเข้าพรรษา (+50 เพชร)', icon: '🪷', gems: 50 }]
  },
  {
    id: 'mothers-day',
    nameTh: 'วันแม่แห่งชาติ',
    shortNameTh: 'วันแม่',
    icon: '🩵',
    dateRule: { type: 'fixed', month: 8, day: 12, durationDays: 1 },
    theme: 'family',
    implementedInPhase: false,
    announcementTh: '🩵 สุขสันต์วันแม่แห่งชาติ 12 สิงหาคม — มอบดอกมะลิและรับของขวัญอบอุ่นใจ',
    descriptionTh: 'วันแม่แห่งชาติ 12 สิงหาคมของทุกปี',
    claimConditionTh: 'ล็อกอินในวันแม่แห่งชาติ',
    rewards: [{ id: 'mom_gift', labelTh: 'พวงมาลัยมะลิ (+80 เพชร)', icon: '🤍', gems: 80 }]
  },
  {
    id: 'halloween',
    nameTh: 'เทศกาลฮัลโลวีน',
    shortNameTh: 'ฮัลโลวีน',
    icon: '🎃',
    dateRule: { type: 'fixed', month: 10, day: 31, durationDays: 1 },
    theme: 'spooky',
    implementedInPhase: false,
    announcementTh: '🎃 คืนฮัลโลวีน 31 ตุลาคม — แสงฟักทองเรืองแสงและขนมหวานทั่วหมู่บ้านมรกต!',
    descriptionTh: 'เทศกาลฮัลโลวีน 31 ตุลาคมของทุกปี',
    claimConditionTh: 'ล็อกอินในคืนฮัลโลวีน',
    rewards: [{ id: 'hw_gift', labelTh: 'ตะกร้าขนมฟักทอง (+90 เพชร)', icon: '🎃', gems: 90 }]
  },
  {
    id: 'fathers-day',
    nameTh: 'วันพ่อแห่งชาติ',
    shortNameTh: 'วันพ่อ',
    icon: '💛',
    dateRule: { type: 'fixed', month: 12, day: 5, durationDays: 1 },
    theme: 'family',
    implementedInPhase: false,
    announcementTh: '💛 วันพ่อแห่งชาติ 5 ธันวาคม — ร่วมน้อมรำลึกและแบ่งปันความอบอุ่นในครอบครัว',
    descriptionTh: 'วันพ่อแห่งชาติ 5 ธันวาคมของทุกปี',
    claimConditionTh: 'ล็อกอินในวันพ่อแห่งชาติ',
    rewards: [{ id: 'dad_gift', labelTh: 'ดอกพุทธรักษา (+80 เพชร)', icon: '💛', gems: 80 }]
  },

  // =========================================================================
  // PENDING VERIFICATION (dates = null — NEVER guessed!)
  // =========================================================================
  {
    id: 'loy-krathong',
    nameTh: 'เทศกาลลอยกระทง',
    shortNameTh: 'ลอยกระทง',
    icon: '🪷',
    dateRule: {
      type: 'table',
      datesByYear: { 2026: null, 2027: null }
    },
    theme: 'water-festival',
    statusTag: 'รอตรวจสอบ',
    implementedInPhase: false,
    announcementTh: '🪷 เทศกาลลอยกระทง (รอตรวจสอบวันที่อย่างเป็นทางการ)',
    descriptionTh: 'รอใส่วันที่จริงในตารางปี 2026–2027 หลังจากตรวจสอบแล้ว',
    claimConditionTh: 'รอประกาศวันที่',
    rewards: [{ id: 'lk_gift', labelTh: 'กระทงใบตองมรกต (+100 เพชร)', icon: '🪷', gems: 100 }]
  },
  {
    id: 'vegetarian-festival',
    nameTh: 'เทศกาลกินเจ',
    shortNameTh: 'กินเจ',
    icon: '🥬',
    dateRule: {
      type: 'table',
      datesByYear: { 2026: null, 2027: null }
    },
    theme: 'calm-buddhist',
    calmTheme: true,
    statusTag: 'รอตรวจสอบ',
    implementedInPhase: false,
    announcementTh: '🥬 เทศกาลกินเจ (รอตรวจสอบวันที่อย่างเป็นทางการ)',
    descriptionTh: 'รอใส่วันที่จริงในตารางปี 2026–2027 หลังจากตรวจสอบแล้ว',
    claimConditionTh: 'รอประกาศวันที่',
    rewards: [{ id: 'veg_gift', labelTh: 'ธงเจแห่งความเมตตา (+80 เพชร)', icon: '🚩', gems: 80 }]
  },

  // =========================================================================
  // MOON PHASE & ISLAND CALENDAR EVENTS
  // =========================================================================
  {
    id: 'full-moon-night',
    nameTh: 'คืนพระจันทร์เต็มดวงแห่งเกาะมรกต',
    shortNameTh: 'พระจันทร์เต็มดวง',
    icon: '🌕',
    dateRule: { type: 'moonPhase', phase: 'full' },
    theme: 'full-moon',
    implementedInPhase: false,
    announcementTh: '🌕 คืนพระจันทร์เต็มดวง (รอบประมาณ 29.53 วัน ±1 วัน) น้ำทะเลสว่างไสวเหมาะกับการตกปลากลางคืน!',
    descriptionTh: 'กิจกรรมตามข้างขึ้นข้างแรมโดยประมาณ (รอบ 29.53 วัน, ผิดได้ ±1 วัน)',
    specialFishTh: ['ปลาหมึกแสงจันทร์', 'ปลาแสงจันทร์'],
    claimConditionTh: 'ล็อกอินในคืนพระจันทร์เต็มดวง',
    rewards: [{ id: 'moon_gift', labelTh: 'ตะเกียงแสงจันทร์ (+40 เพชร)', icon: '🌕', gems: 40 }]
  },
  {
    id: 'island-season-opening',
    nameTh: 'วันเปิดฤดูกาลเกาะมรกต',
    shortNameTh: 'เปิดฤดูกาลเกาะ',
    icon: '🏝️',
    dateRule: { type: 'islandCalendar', season: 'any', startIslandDay: 1, endIslandDay: 1 },
    theme: 'island-season',
    implementedInPhase: false,
    announcementTh: '🏝️ วันแรกของฤดูกาลใหม่บนปฏิทินเกาะมรกต (1 วันเกาะ = 2 วันจริง, ฤดูละ 20 วันเกาะ)!',
    descriptionTh: 'ฉลองการเปลี่ยนฤดูกาลของเกาะมรกต (ร้อน / ฝน / หนาว) ที่นับจาก epoch เดียวกันทุกผู้ใช้',
    claimConditionTh: 'ล็อกอินในวันเปิดฤดูกาลเกาะ',
    rewards: [{ id: 'season_gift', labelTh: 'ของขวัญเปลี่ยนฤดู (+50 เพชร)', icon: '🌿', gems: 50 }]
  }
];
