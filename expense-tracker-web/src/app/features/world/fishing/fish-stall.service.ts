import { Injectable, computed, inject, signal } from '@angular/core';
import {
  FISH_CATALOG,
  FISH_STALL_CONFIG,
  computeFishWeightKg,
  computeFreshnessMultiplier
} from './fishing.config';
import { FishInventoryService, InventoryFishItem } from './fish-inventory.service';
import { FishMarketService } from './fish-market.service';
import { FishingService } from './fishing.service';
import { AnglerRankService } from './angler-rank.service';
import { WorldClockService } from '../services/world-clock.service';
import { WeatherService } from '../services/weather.service';
import { WorldSfxService } from '../services/world-sfx.service';

export interface StallDisplayItem {
  fish: InventoryFishItem;
  pricePerKg: number;
  listedAtMs: number;
}

export interface StallCustomerOrder {
  id: string;
  customerNameTh: string;
  speciesId: string;
  speciesNameTh: string;
  minWeightKg: number;
  bonusMult: number; // 1.3 - 2.0
  deadlineHour: number;
  completed: boolean;
}

export interface StallDailyPnl {
  dateIso: string;
  revenue: number;
  rentPaid: number;
  icePaid: number;
  customersBought: number;
  customersLeft: number;
  soldBySpecies: Record<string, number>;
}

export interface PendingOfflineReport {
  hoursSimulated: number;
  soldCount: number;
  coinsEarned: number;
}

export interface StallCustomerEvent {
  id: number;
  customerName: string;
  bought: boolean;
  speechTh: string;
  fishName: string;
  coinsEarned: number;
}

export interface PersistedStallState {
  unlocked: boolean;
  maxSlots: number;
  isOpen: boolean;
  hasIceToday: boolean;
  lastRentDate: string;
  lastIceDate: string;
  displayItems: StallDisplayItem[];
  totalSoldCount: number;
  freshnessSumSold: number;
  dailyPnl: StallDailyPnl;
  lastSeenMs: number;
  pendingOffline: PendingOfflineReport | null;
  orders: StallCustomerOrder[];
  ordersDate: string;
}

function emptyPnl(dateIso: string): StallDailyPnl {
  return {
    dateIso,
    revenue: 0,
    rentPaid: 0,
    icePaid: 0,
    customersBought: 0,
    customersLeft: 0,
    soldBySpecies: {}
  };
}

function defaultStallState(): PersistedStallState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    unlocked: true,
    maxSlots: 8,
    isOpen: false,
    hasIceToday: false,
    lastRentDate: '',
    lastIceDate: '',
    displayItems: [],
    totalSoldCount: 0,
    freshnessSumSold: 0,
    dailyPnl: emptyPnl(today),
    lastSeenMs: Date.now(),
    pendingOffline: null,
    orders: [],
    ordersDate: ''
  };
}

const CUSTOMER_NAMES = ['ป้าศรี', 'ลุงหมาย', 'พี่บอย', 'น้องแป้ง', 'เชฟมิน', 'กัปตันต้น'];

@Injectable({ providedIn: 'root' })
export class FishStallService {
  private readonly inv = inject(FishInventoryService);
  private readonly market = inject(FishMarketService);
  private readonly fishing = inject(FishingService);
  private readonly anglerRank = inject(AnglerRankService);
  private readonly clock = inject(WorldClockService);
  private readonly weather = inject(WeatherService);
  private readonly sfx = inject(WorldSfxService);

  private storageKey = 'spendly_fish_stall_v1_guest';
  private customerTimer: ReturnType<typeof setTimeout> | null = null;
  private visitSeq = 0;

  readonly state = signal<PersistedStallState>(defaultStallState());
  readonly modalOpen = signal<boolean>(false);
  readonly lastCustomerVisit = signal<StallCustomerEvent | null>(null);
  readonly stallToast = signal<string | null>(null);
  readonly devStallHourOverride = signal<number | null>(null);

  /** Hook for WorldIslandComponent to animate 3D customer NPC walking to harbor stall */
  onCustomerVisit3D?: (ev: StallCustomerEvent) => void;

  readonly effectiveHour = computed<number>(() => {
    const ov = this.devStallHourOverride();
    return ov !== null ? ov : this.clock.currentHour();
  });

  readonly timeSlotInfo = computed<{ canOpen: boolean; labelTh: string; customerMult: number }>(() => {
    const h = this.effectiveHour();
    const cfg = FISH_STALL_CONFIG;
    if (h >= cfg.peakStartHour && h < cfg.peakEndHour) {
      return { canOpen: true, labelTh: 'ช่วงเย็นตลาดนัด (17:00–21:00 น. • ลูกค้า ×1.5)', customerMult: cfg.peakCustomerMult };
    }
    return {
      canOpen: false,
      labelTh: 'เปิดแผงได้เฉพาะช่วงเย็น 17:00–21:00 น. ตามเวลาในเกม (จัดปลาลงตู้โชว์รอไว้ได้เลย)',
      customerMult: 0
    };
  });

  readonly weatherCustomerMult = computed<number>(() =>
    this.weather.activeWeather() === 'rain' ? FISH_STALL_CONFIG.rainCustomerMult : 1.0
  );

  /** Store Reputation ★1-5 based on cumulative sales + average sold freshness */
  readonly reputationStars = computed<number>(() => {
    const st = this.state();
    if (st.totalSoldCount === 0) return 1;
    const avgFresh = st.freshnessSumSold / st.totalSoldCount;
    const salesScore = Math.min(3, Math.floor(st.totalSoldCount / 15)); // 0..3
    const freshScore = avgFresh >= 82 ? 1.5 : avgFresh >= 65 ? 0.8 : 0;
    return Math.max(1, Math.min(5, Math.round((1 + salesScore + freshScore) * 10) / 10));
  });

  readonly netProfitToday = computed<number>(() => {
    const p = this.state().dailyPnl;
    return p.revenue - p.rentPaid - p.icePaid;
  });

  readonly topSellerToday = computed<string>(() => {
    const map = this.state().dailyPnl.soldBySpecies;
    let bestId = '';
    let bestCnt = 0;
    for (const [id, cnt] of Object.entries(map)) {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestId = id;
      }
    }
    if (!bestId) return 'ยังไม่มียอดขายวันนี้';
    const sp = FISH_CATALOG.find((f) => f.id === bestId);
    return `${sp?.nameTh ?? bestId} (${bestCnt} ตัว)`;
  });

  initForUser(userId: number): void {
    this.storageKey = `spendly_fish_stall_v1_${userId || 'guest'}`;
    this.load();
    this.rolloverDayAndOfflineEarnings();
    this.ensureDailyOrders();
    this.scheduleNextCustomer();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const p = JSON.parse(raw) as Partial<PersistedStallState>;
        const def = defaultStallState();
        this.state.set({
          ...def,
          ...p,
          unlocked: true,
          displayItems: Array.isArray(p.displayItems) ? p.displayItems : [],
          orders: Array.isArray(p.orders) ? p.orders : [],
          dailyPnl: p.dailyPnl ?? def.dailyPnl
        });
        return;
      }
    } catch {}
    this.state.set(defaultStallState());
  }

  private save(): void {
    try {
      const cur = this.state();
      localStorage.setItem(this.storageKey, JSON.stringify({ ...cur, lastSeenMs: Date.now() }));
    } catch {}
  }

  private rolloverDayAndOfflineEarnings(): void {
    const cur = this.state();
    const today = new Date().toISOString().slice(0, 10);
    let next = { ...cur };

    // Simulate offline earnings (up to 8 hours) if stall was open with stock!
    const elapsedHrs = Math.min(FISH_STALL_CONFIG.maxOfflineHours, Math.max(0, (Date.now() - cur.lastSeenMs) / 3600000));
    if (cur.unlocked && cur.isOpen && cur.displayItems.length > 0 && elapsedHrs >= 0.25) {
      next = this.applyOfflineSimulation(next, elapsedHrs);
    }

    if (next.dailyPnl.dateIso !== today) {
      const prevNet = next.dailyPnl.revenue - next.dailyPnl.rentPaid - next.dailyPnl.icePaid;
      if (next.dailyPnl.revenue > 0 || next.dailyPnl.rentPaid > 0) {
        this.showToast(`📊 สรุปแผงเมื่อวาน: กำไรสุทธิ ${prevNet >= 0 ? '+' : ''}${prevNet} เหรียญ (ขาย ${next.dailyPnl.customersBought} ตัว)`);
      }
      next = { ...next, dailyPnl: emptyPnl(today), hasIceToday: false, isOpen: false };
    }

    this.state.set(next);
    this.save();
  }

  private applyOfflineSimulation(st: PersistedStallState, hours: number): PersistedStallState {
    const cappedHours = Math.min(FISH_STALL_CONFIG.maxOfflineHours, Math.max(0.25, hours));
    const expectedVisits = Math.max(1, Math.round(cappedHours * 6 * (1 + (this.reputationStars() - 1) * 0.12)));
    const remaining = [...st.displayItems];
    let soldCount = 0;
    let coinsEarned = 0;
    let freshSum = st.freshnessSumSold;
    const soldBySpecies = { ...st.dailyPnl.soldBySpecies };

    for (let i = 0; i < expectedVisits && remaining.length > 0; i++) {
      const idx = Math.floor(Math.random() * remaining.length);
      const slot = remaining[idx];
      const quote = this.market.getQuoteForSpecies(slot.fish.speciesId);
      const mktPerKg = quote?.todayPricePerKg ?? 30;
      const ratio = slot.pricePerKg / Math.max(1, mktPerKg);
      // Rough buy probability matching customer WTP curve
      const buyProb = ratio <= 1.0 ? 0.92 : ratio <= 1.35 ? 0.78 : ratio <= 1.6 ? 0.45 : ratio <= 1.9 ? 0.14 : 0.02;
      if (Math.random() < buyProb) {
        const freshPct = this.getDisplayFreshnessPct(slot.fish, st.hasIceToday);
        const totalCoins = Math.max(5, Math.round(slot.fish.weightKg * slot.pricePerKg * computeFreshnessMultiplier(freshPct)));
        coinsEarned += totalCoins;
        soldCount++;
        freshSum += freshPct;
        soldBySpecies[slot.fish.speciesId] = (soldBySpecies[slot.fish.speciesId] ?? 0) + 1;
        remaining.splice(idx, 1);
      }
    }

    if (soldCount === 0) return st;
    return {
      ...st,
      displayItems: remaining,
      totalSoldCount: st.totalSoldCount + soldCount,
      freshnessSumSold: freshSum,
      dailyPnl: {
        ...st.dailyPnl,
        revenue: st.dailyPnl.revenue + coinsEarned,
        customersBought: st.dailyPnl.customersBought + soldCount,
        soldBySpecies
      },
      pendingOffline: {
        hoursSimulated: Math.round(cappedHours * 10) / 10,
        soldCount: (st.pendingOffline?.soldCount ?? 0) + soldCount,
        coinsEarned: (st.pendingOffline?.coinsEarned ?? 0) + coinsEarned
      }
    };
  }

  collectOfflineEarnings(): void {
    const off = this.state().pendingOffline;
    if (!off) return;
    this.fishing.addCoins(off.coinsEarned);
    this.state.set({ ...this.state(), pendingOffline: null });
    this.save();
    this.sfx.playXpReward();
    this.showToast(`💰 เก็บรายได้ออฟไลน์ +${off.coinsEarned} เหรียญ (ขายได้ ${off.soldCount} ตัว)`);
  }

  getDisplayFreshnessPct(fish: InventoryFishItem, hasIce = this.state().hasIceToday): number {
    const decay = hasIce ? FISH_STALL_CONFIG.decayWithIcePerHour : FISH_STALL_CONFIG.decayWithoutIcePerHour;
    return this.inv.getFreshnessPct(fish, decay);
  }

  unlockStall(): boolean {
    if (this.state().unlocked) return false;
    if (this.anglerRank.rank() < FISH_STALL_CONFIG.requiredRank) return false;
    if (!this.fishing.spendCoins(FISH_STALL_CONFIG.unlockPrice)) return false;
    this.state.set({ ...this.state(), unlocked: true });
    this.save();
    this.sfx.playXpReward();
    this.showToast('🏪 ซื้อล็อกแผงขายปลาท่าเรือสำเร็จ! พร้อมจัดตู้โชว์ได้เลย');
    return true;
  }

  upgradeSlots(targetSlots: 12 | 16): boolean {
    const st = this.state();
    if (!st.unlocked || st.maxSlots >= targetSlots) return false;
    const tier = FISH_STALL_CONFIG.slotUpgrades.find((u) => u.slots === targetSlots);
    if (!tier || !this.fishing.spendCoins(tier.price)) return false;
    this.state.set({ ...st, maxSlots: targetSlots });
    this.save();
    this.showToast(`✨ อัปเกรดตู้โชว์เป็น ${targetSlots} ช่องสำเร็จ!`);
    return true;
  }

  openStall(withIce = true): boolean {
    const st = this.state();
    if (!st.unlocked) return false;
    if (!this.timeSlotInfo().canOpen) {
      this.showToast('⏰ นอกเวลาเปิดแผง (เปิดได้ 08:00–21:00 น.)');
      return false;
    }
    const today = new Date().toISOString().slice(0, 10);
    let rentPaid = st.dailyPnl.rentPaid;
    let icePaid = st.dailyPnl.icePaid;
    let hasIce = st.hasIceToday;
    let lastRentDate = st.lastRentDate;
    let lastIceDate = st.lastIceDate;

    if (lastRentDate !== today) {
      if (!this.fishing.spendCoins(FISH_STALL_CONFIG.dailyRentCoins)) {
        this.showToast(`🪙 เหรียญไม่พอค่าเช่าล็อก (${FISH_STALL_CONFIG.dailyRentCoins} เหรียญ) — แผงปิดวันนี้ (ไม่ติดลบ)`);
        return false;
      }
      rentPaid += FISH_STALL_CONFIG.dailyRentCoins;
      lastRentDate = today;
    }

    if (withIce && lastIceDate !== today) {
      if (this.fishing.spendCoins(FISH_STALL_CONFIG.dailyIceCoins)) {
        icePaid += FISH_STALL_CONFIG.dailyIceCoins;
        hasIce = true;
        lastIceDate = today;
      } else {
        hasIce = false;
      }
    }

    this.state.set({
      ...st,
      isOpen: true,
      hasIceToday: hasIce,
      lastRentDate,
      lastIceDate,
      dailyPnl: { ...st.dailyPnl, dateIso: today, rentPaid, icePaid }
    });
    this.save();
    this.scheduleNextCustomer();
    this.showToast(`🏪 เปิดแผงขายปลาแล้ว! (${this.timeSlotInfo().labelTh})`);
    return true;
  }

  closeStall(): void {
    this.clearTimer();
    this.state.set({ ...this.state(), isOpen: false });
    this.save();
  }

  moveFishToDisplay(uid: string): boolean {
    const st = this.state();
    if (!st.unlocked || st.displayItems.length >= st.maxSlots) return false;
    const fish = this.inv.removeItem(uid);
    if (!fish) return false;
    const quote = this.market.getQuoteForSpecies(fish.speciesId);
    const defaultPrice = Math.max(5, Math.round((quote?.todayPricePerKg ?? 30) * FISH_STALL_CONFIG.defaultPriceMult));
    this.state.set({
      ...st,
      displayItems: [...st.displayItems, { fish, pricePerKg: defaultPrice, listedAtMs: this.inv.nowMs() }]
    });
    this.save();
    return true;
  }

  returnFishToBag(uid: string): boolean {
    const st = this.state();
    const slot = st.displayItems.find((d) => d.fish.uid === uid);
    if (!slot) return false;
    const curInv = this.inv.state();
    this.inv.state.set({ ...curInv, items: [slot.fish, ...curInv.items] });
    this.state.set({ ...st, displayItems: st.displayItems.filter((d) => d.fish.uid !== uid) });
    this.save();
    return true;
  }

  setDisplayPricePerKg(uid: string, pricePerKg: number): void {
    const st = this.state();
    const next = st.displayItems.map((d) => {
      if (d.fish.uid !== uid) return d;
      const mkt = this.market.getQuoteForSpecies(d.fish.speciesId)?.todayPricePerKg ?? 30;
      const minP = Math.max(5, Math.round(mkt * FISH_STALL_CONFIG.minPriceMult));
      const maxP = Math.max(minP + 5, Math.round(mkt * FISH_STALL_CONFIG.maxPriceMult));
      return { ...d, pricePerKg: Math.max(minP, Math.min(maxP, Math.round(pricePerKg))) };
    });
    this.state.set({ ...st, displayItems: next });
    this.save();
  }

  private ensureDailyOrders(): void {
    const today = new Date().toISOString().slice(0, 10);
    const st = this.state();
    if (st.ordersDate === today && st.orders.length > 0) return;
    const pool = FISH_CATALOG.filter((f) => f.rarity !== 'legendary');
    const pick1 = pool[new Date().getDate() % pool.length];
    const pick2 = pool[(new Date().getDate() + 5) % pool.length];
    const makeOrder = (sp: typeof pick1, idx: number): StallCustomerOrder => ({
      id: `ord_${today}_${idx}`,
      customerNameTh: CUSTOMER_NAMES[(new Date().getDate() + idx) % CUSTOMER_NAMES.length],
      speciesId: sp.id,
      speciesNameTh: sp.nameTh,
      minWeightKg: computeFishWeightKg(sp.id, Math.round((sp.minSizeCm + sp.maxSizeCm) * 0.55)),
      bonusMult: idx === 0 ? 1.5 : 1.8,
      deadlineHour: 21,
      completed: false
    });
    this.state.set({ ...st, ordersDate: today, orders: [makeOrder(pick1, 0), makeOrder(pick2, 1)] });
    this.save();
  }

  deliverSpecialOrder(orderId: string): boolean {
    const st = this.state();
    const ord = st.orders.find((o) => o.id === orderId && !o.completed);
    if (!ord) return false;
    const matchInBag = this.inv.items().find((f) => f.speciesId === ord.speciesId && f.weightKg >= ord.minWeightKg);
    if (!matchInBag) {
      this.showToast(`⚠️ ยังไม่มี ${ord.speciesNameTh} (≥ ${ord.minWeightKg} กก.) ในกระเป๋า`);
      return false;
    }

    const baseVal = this.market.estimateWholesalePrice(matchInBag);
    const rewardCoins = Math.round(baseVal * ord.bonusMult);
    this.inv.removeItem(matchInBag.uid);
    this.fishing.addCoins(rewardCoins);
    this.anglerRank.awardOrderCompletedXp();

    this.state.set({
      ...st,
      orders: st.orders.map((o) => (o.id === orderId ? { ...o, completed: true } : o)),
      dailyPnl: { ...st.dailyPnl, revenue: st.dailyPnl.revenue + rewardCoins, customersBought: st.dailyPnl.customersBought + 1 }
    });
    this.save();
    this.sfx.playXpReward();
    this.showToast(`📜 ส่งออเดอร์ ${ord.customerNameTh} สำเร็จ! รับ +${rewardCoins} เหรียญ (×${ord.bonusMult}) +40 Angler XP`);
    return true;
  }

  private scheduleNextCustomer(): void {
    this.clearTimer();
    const st = this.state();
    if (!st.unlocked || !st.isOpen || !this.timeSlotInfo().canOpen) return;
    const rateMult =
      this.timeSlotInfo().customerMult *
      this.weatherCustomerMult() *
      (1 + (this.reputationStars() - 1) * 0.12);
    const baseSec =
      FISH_STALL_CONFIG.baseCustomerMinSec +
      Math.random() * (FISH_STALL_CONFIG.baseCustomerMaxSec - FISH_STALL_CONFIG.baseCustomerMinSec);
    const delayMs = Math.max(4000, Math.round((baseSec / Math.max(0.2, rateMult)) * 1000));
    this.customerTimer = setTimeout(() => {
      this.processCustomerVisit();
      this.scheduleNextCustomer();
    }, delayMs);
  }

  processCustomerVisit(): StallCustomerEvent | null {
    const st = this.state();
    if (!st.unlocked || !st.isOpen || st.displayItems.length === 0) return null;

    const idx = Math.floor(Math.random() * st.displayItems.length);
    const slot = st.displayItems[idx];
    const mktPerKg = this.market.getQuoteForSpecies(slot.fish.speciesId)?.todayPricePerKg ?? 30;
    const wtpMult =
      FISH_STALL_CONFIG.wtpMinMult +
      Math.random() * (FISH_STALL_CONFIG.wtpMaxMult - FISH_STALL_CONFIG.wtpMinMult) +
      (this.reputationStars() - 1) * 0.04;
    const maxWtpPerKg = mktPerKg * wtpMult;
    const customerName = CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)];

    let ev: StallCustomerEvent;
    if (slot.pricePerKg <= maxWtpPerKg) {
      const freshPct = this.getDisplayFreshnessPct(slot.fish, st.hasIceToday);
      const totalCoins = Math.max(5, Math.round(slot.fish.weightKg * slot.pricePerKg * computeFreshnessMultiplier(freshPct)));
      this.fishing.addCoins(totalCoins);
      const nextDisplay = st.displayItems.filter((_, i) => i !== idx);
      const soldBySpecies = { ...st.dailyPnl.soldBySpecies };
      soldBySpecies[slot.fish.speciesId] = (soldBySpecies[slot.fish.speciesId] ?? 0) + 1;
      this.state.set({
        ...st,
        displayItems: nextDisplay,
        totalSoldCount: st.totalSoldCount + 1,
        freshnessSumSold: st.freshnessSumSold + freshPct,
        dailyPnl: {
          ...st.dailyPnl,
          revenue: st.dailyPnl.revenue + totalCoins,
          customersBought: st.dailyPnl.customersBought + 1,
          soldBySpecies
        }
      });
      this.save();
      this.sfx.playXpReward();
      ev = {
        id: ++this.visitSeq,
        customerName,
        bought: true,
        speechTh: `${customerName}: ${slot.fish.nameTh} สดมาก! ซื้อเลย +${totalCoins} 🪙`,
        fishName: slot.fish.nameTh,
        coinsEarned: totalCoins
      };
    } else {
      this.state.set({
        ...st,
        dailyPnl: { ...st.dailyPnl, customersLeft: st.dailyPnl.customersLeft + 1 }
      });
      this.save();
      ev = {
        id: ++this.visitSeq,
        customerName,
        bought: false,
        speechTh: `${customerName}: ${slot.fish.nameTh} แพงไปนิดนะ ไว้มาใหม่!`,
        fishName: slot.fish.nameTh,
        coinsEarned: 0
      };
    }

    this.lastCustomerVisit.set(ev);
    this.onCustomerVisit3D?.(ev);
    return ev;
  }

  openModal(): void {
    this.sfx.playTap();
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  // =========================================================================
  // DEV TESTING TOOLS
  // =========================================================================

  devSetupStallDemo(): void {
    this.anglerRank.devSetRank(3, false);
    this.fishing.devAddCoins(1500);
    if (!this.state().unlocked) this.unlockStall();
    this.devStallHourOverride.set(18); // Peak 17-21
    const sampleIds = ['coral-snapper', 'harbor-mackerel', 'moon-squid', 'harbor-barracuda'];
    for (const id of sampleIds) {
      const sp = FISH_CATALOG.find((f) => f.id === id);
      if (sp) {
        const added = this.inv.addCaughtFish(sp, Math.round((sp.minSizeCm + sp.maxSizeCm) * 0.6), false);
        this.moveFishToDisplay(added.uid);
      }
    }
    this.openStall(true);
  }

  devSimulateOffline(hours = 6): void {
    const next = this.applyOfflineSimulation(this.state(), hours);
    this.state.set(next);
    this.save();
  }

  private showToast(msg: string): void {
    this.stallToast.set(msg);
    setTimeout(() => this.stallToast.set(null), 4000);
  }

  private clearTimer(): void {
    if (this.customerTimer) {
      clearTimeout(this.customerTimer);
      this.customerTimer = null;
    }
  }
}
