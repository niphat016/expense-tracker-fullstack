import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { WorldApiService } from './world-api.service';
import { WorldSfxService } from './world-sfx.service';
import {
  UpdateCompanionRequest,
  WorldRegion,
  WorldState,
  WorldTab
} from '../models/world.models';

@Injectable({ providedIn: 'root' })
export class WorldStateService {
  private readonly api = inject(WorldApiService);
  private readonly sfx = inject(WorldSfxService);

  readonly state = signal<WorldState | null>(null);
  readonly loading = signal<boolean>(false);
  readonly busyAction = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly toast = signal<string | null>(null);
  readonly isOffline = signal<boolean>(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  readonly activeTab = signal<WorldTab>('overview');
  readonly activeModal = signal<Exclude<WorldTab, 'overview' | 'island'> | null>(null);
  readonly showMiniMap = signal<boolean>(false);
  readonly timeOfDay = signal<'day' | 'sunset' | 'night'>('day');
  readonly weather = signal<'clear' | 'rain' | 'wind' | 'snow'>('clear');
  readonly quality = signal<'low' | 'medium' | 'high'>(
    (typeof localStorage !== 'undefined' && (localStorage.getItem('spendly_world_quality') as 'low' | 'medium' | 'high')) || 'medium'
  );
  readonly photoMode = signal<boolean>(false);
  readonly xpPopup = signal<{ id: number; amount: number; label: string } | null>(null);
  readonly selectedRegionCode = signal<string>('emerald-village');

  readonly selectedRegion = computed<WorldRegion | null>(() => {
    const s = this.state();
    if (!s) return null;
    return s.regions.find((r) => r.code === this.selectedRegionCode()) ?? s.regions[0] ?? null;
  });

  readonly claimableQuestsCount = computed(() =>
    this.state()?.quests.filter((q) => q.canClaim).length ?? 0
  );

  readonly discoverableCollectiblesCount = computed(() =>
    this.state()?.collectibles.filter((c) => c.canDiscover).length ?? 0
  );

  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private xpPopupTimer: ReturnType<typeof setTimeout> | null = null;
  private xpPopupSeq = 0;

  async load(force = false): Promise<void> {
    if (this.loading() && !force) return;
    this.loading.set(true);
    this.error.set(null);
    this.isOffline.set(typeof navigator !== 'undefined' ? !navigator.onLine : false);
    try {
      const data = await firstValueFrom(this.api.getWorldState());
      this.state.set(data);
    } catch (err: unknown) {
      const cached = this.api.loadCache();
      if (cached) {
        this.state.set(cached);
        this.isOffline.set(true);
        this.showToast('กำลังแสดงข้อมูลโลกล่าสุดแบบออฟไลน์ (การรับ XP ต้องเชื่อมต่ออินเทอร์เน็ต)');
      } else {
        const msg = err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูล Spendly World ได้';
        this.error.set(msg);
      }
    } finally {
      this.loading.set(false);
    }
  }

  selectTab(tab: WorldTab): void {
    this.activeTab.set(tab);
  }

  async selectRegion(regionCode: string): Promise<void> {
    this.selectedRegionCode.set(regionCode);
    const region = this.state()?.regions.find((r) => r.code === regionCode);
    if (region && region.isUnlocked && !region.isVisited && navigator.onLine) {
      try {
        await firstValueFrom(this.api.visitRegion(regionCode));
        await this.load(true);
      } catch {
        // Non-blocking visit update
      }
    }
  }

  async claimQuest(questCode: string): Promise<void> {
    if (!navigator.onLine) {
      this.showToast('ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อรับรางวัล XP อย่างปลอดภัย');
      return;
    }
    this.busyAction.set(`quest:${questCode}`);
    try {
      const res = await firstValueFrom(this.api.claimQuest(questCode));
      this.showToast(res.message);
      if (res.profile) {
        this.state.update((cur) => (cur ? { ...cur, profile: res.profile } : cur));
      }
      if (res.xpAwarded > 0) {
        this.triggerXpPopup(res.xpAwarded, 'ภารกิจสำเร็จ!');
      }
      await this.load(true);
    } catch {
      this.showToast('ไม่สามารถรับรางวัลภารกิจได้ในขณะนี้');
    } finally {
      this.busyAction.set(null);
    }
  }

  async discoverCollectible(collectibleCode: string): Promise<void> {
    if (!navigator.onLine) {
      this.showToast('ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อบันทึกการค้นพบของสะสม');
      return;
    }
    this.busyAction.set(`collect:${collectibleCode}`);
    try {
      const res = await firstValueFrom(this.api.discoverCollectible(collectibleCode));
      this.showToast(res.message);
      if (res.profile) {
        this.state.update((cur) => (cur ? { ...cur, profile: res.profile } : cur));
      }
      if (res.xpAwarded > 0) {
        this.triggerXpPopup(res.xpAwarded, 'ค้นพบของสะสม!');
      }
      await this.load(true);
    } catch {
      this.showToast('ไม่สามารถบันทึกการค้นพบได้ในขณะนี้');
    } finally {
      this.busyAction.set(null);
    }
  }

  async updateCompanion(payload: UpdateCompanionRequest): Promise<void> {
    if (!navigator.onLine) {
      this.showToast('ต้องเชื่อมต่ออินเทอร์เน็ตเพื่อบันทึกการปรับแต่งคู่หู');
      return;
    }
    this.busyAction.set('companion');
    try {
      await firstValueFrom(this.api.updateCompanion(payload));
      this.showToast('บันทึกการปรับแต่งคู่หูเรียบร้อยแล้ว');
      await this.load(true);
    } catch {
      this.showToast('ไม่สามารถบันทึกการปรับแต่งคู่หูได้');
    } finally {
      this.busyAction.set(null);
    }
  }

  showToast(message: string): void {
    this.toast.set(message);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.set(null);
    }, 3500);
  }

  triggerXpPopup(amount: number, label: string): void {
    this.sfx.playXpReward();
    this.xpPopup.set({ id: ++this.xpPopupSeq, amount, label });
    if (this.xpPopupTimer) clearTimeout(this.xpPopupTimer);
    this.xpPopupTimer = setTimeout(() => {
      this.xpPopup.set(null);
    }, 2200);
  }

  cycleTimeOfDay(): void {
    const cur = this.timeOfDay();
    this.timeOfDay.set(cur === 'day' ? 'sunset' : cur === 'sunset' ? 'night' : 'day');
  }

  cycleWeather(): void {
    const order: ('clear' | 'rain' | 'wind' | 'snow')[] = ['clear', 'rain', 'wind', 'snow'];
    const next = order[(order.indexOf(this.weather()) + 1) % order.length];
    this.weather.set(next);
  }

  cycleQuality(): void {
    const order: ('low' | 'medium' | 'high')[] = ['low', 'medium', 'high'];
    const next = order[(order.indexOf(this.quality()) + 1) % order.length];
    this.quality.set(next);
    try {
      localStorage.setItem('spendly_world_quality', next);
    } catch {}
    const label = next === 'low' ? 'ประหยัดแบต' : next === 'high' ? 'ความละเอียดสูง' : 'สมดุล';
    this.showToast(`ปรับคุณภาพกราฟิก: ${label}`);
  }
}
