import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  NgZone,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  signal
} from '@angular/core';
import * as THREE from 'three';
import {
  AQUARIUM_DECORS,
  AQUARIUM_MILESTONES,
  AquariumDecorId,
  AquariumDisplayFish,
  AquariumService
} from './aquarium.service';
import { FishInventoryService } from './fish-inventory.service';
import { FishThumbnailService } from './fish-thumbnail.service';
import { RARITY_META } from './fishing.config';
import { FISH_VARIANTS } from './fishing-events.config';
import { GlbLoaderService } from '../services/glb-loader.service';

interface SwimmingFishAgent {
  uid: string;
  speciesId: string;
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  hasClip: boolean;
  baseY: number;
  laneZ: number;
  dir: number; // +1 right, -1 left
  speed: number;
  phase: number;
  turnLimitX: number;
}

@Component({
  selector: 'app-aquarium-hall-ui',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (aq.isOpen()) {
      <div class="aq-backdrop" role="dialog" aria-modal="true" aria-label="พิพิธภัณฑ์ตู้ปลา" (click)="aq.closeModal()">
        <div class="aq-modal" (click)="$event.stopPropagation()">
          <!-- Header -->
          <div class="aq-head">
            <div class="aq-title-wrap">
              <h2 class="aq-title">🏛️ พิพิธภัณฑ์ตู้ปลา</h2>
              <span class="aq-sub">
                🏅 {{ aq.activeTitleTh() }} • ตู้ {{ aq.displayedCount() }}/{{ aq.maxCapacity() }} ตัว • ค้นพบ {{ aq.discoveredSpeciesCount() }}/{{ aq.totalCatalogCount }} ชนิด
              </span>
            </div>
            <button type="button" class="aq-close" (click)="aq.closeModal()" aria-label="ปิดพิพิธภัณฑ์ตู้ปลา">✕</button>
          </div>

          <!-- Offline & Feedback Banners -->
          @if (aq.isOffline()) {
            <div class="aq-banner offline">📡 โหมดออฟไลน์ — ข้อมูลตู้ปลาบันทึกไว้ในเครื่องของคุณ และจะพร้อมใช้งานต่อทันที</div>
          }
          @if (aq.feedbackMsg(); as fb) {
            <div class="aq-banner" [class.ok]="fb.kind === 'ok'" [class.err]="fb.kind === 'err'">{{ fb.text }}</div>
          }

          <!-- Main Body: 3D Tank Stage + Side/Bottom Management Panel -->
          <div class="aq-body">
            <!-- 3D Tank Viewport -->
            <div class="aq-stage-col">
              <div #tankHost class="aq-tank-host" (click)="onTankClick($event)">
                @if (sceneLoading()) {
                  <div class="aq-overlay-state">
                    <div class="aq-spinner"></div>
                    <span>กำลังจัดเตรียมตู้ปลา 3D...</span>
                  </div>
                }
                @if (sceneError(); as err) {
                  <div class="aq-overlay-state err">
                    <span>⚠️ {{ err }}</span>
                    <button type="button" class="aq-btn primary" (click)="retryScene()">ลองโหลดใหม่</button>
                  </div>
                }
                @if (!sceneLoading() && !sceneError() && aq.displayedCount() === 0) {
                  <div class="aq-empty-hint">
                    <span>🫧 ตู้ปลายังว่างอยู่ — เลือกปลาจากกระเป๋าด้านขวาเพื่อนำลงจัดแสดง!</span>
                  </div>
                }
                <div class="aq-tank-badge">🐟 กดที่ตัวปลาเพื่อดูข้อมูล</div>
              </div>

              <!-- Selected Fish Detail Card -->
              @if (selectedFish(); as sel) {
                @let sp = aq.getSpecies(sel.fish.speciesId);
                <div class="aq-detail-card" [style.borderColor]="rarityMeta[sel.fish.rarity].color">
                  <img
                    [src]="thumbs.getThumb(sel.fish.speciesId)"
                    [alt]="sel.fish.nameTh"
                    class="aq-detail-thumb" />
                  <div class="aq-detail-info">
                    <div class="aq-detail-top">
                      <strong>{{ sel.fish.nameTh }}</strong>
                      <span class="aq-pill" [style.background]="rarityMeta[sel.fish.rarity].color">
                        {{ rarityMeta[sel.fish.rarity].labelTh }}
                      </span>
                      @if (sel.fish.variant; as vid) {
                        <span class="aq-pill" [style.background]="variants[vid].colorHex">
                          {{ variants[vid].icon }} {{ variants[vid].nameTh }}
                        </span>
                      }
                      @if (sel.fish.isTrophy) {
                        <span class="aq-pill trophy">🏆 Trophy</span>
                      }
                    </div>
                    <div class="aq-detail-stats">
                      <span>📏 {{ sel.fish.sizeCm }} ซม.</span>
                      <span>⚖️ {{ sel.fish.weightKg }} กก.</span>
                      <span>🔒 ปลอดภัยในตู้ (ไม่ถูกขาย/ไม่เน่า)</span>
                    </div>
                    @if (sp) {
                      <p class="aq-detail-lore">{{ sp.loreTh }}</p>
                    }
                  </div>
                  <button
                    type="button"
                    class="aq-btn danger"
                    (click)="onReturnFish(sel.fish.uid)">
                    ↩ นำกลับกระเป๋า
                  </button>
                </div>
              } @else {
                <div class="aq-stats-strip">
                  <div>
                    <span>ชนิดที่ค้นพบ</span>
                    <strong>{{ aq.discoveredSpeciesCount() }} / {{ aq.totalCatalogCount }}</strong>
                  </div>
                  <div>
                    <span>ปลาหายากในตู้</span>
                    <strong>{{ aq.rareDisplayedCount() }} ตัว</strong>
                  </div>
                  <div>
                    <span>สถิติใหญ่สุดในตู้</span>
                    <strong>{{ aq.biggestDisplayed() ? aq.biggestDisplayed()!.fish.sizeCm + ' ซม.' : '—' }}</strong>
                  </div>
                </div>
              }
            </div>

            <!-- Right / Bottom Tabs Panel -->
            <div class="aq-panel-col">
              <div class="aq-tabs" role="tablist">
                <button type="button" role="tab" [class.active]="tab() === 'tank'" (click)="tab.set('tank')">
                  🐟 ปลาในตู้ ({{ aq.displayedCount() }})
                </button>
                <button type="button" role="tab" [class.active]="tab() === 'decor'" (click)="tab.set('decor')">
                  🪸 ตกแต่งตู้
                </button>
                <button type="button" role="tab" [class.active]="tab() === 'goals'" (click)="tab.set('goals')">
                  🏆 เป้าหมาย
                  @if (aq.claimableMilestoneCount() > 0) {
                    <span class="aq-dot">{{ aq.claimableMilestoneCount() }}</span>
                  }
                </button>
              </div>

              <div class="aq-panel-scroll">
                <!-- TAB 1: Tank Fish + Add From Bag -->
                @if (tab() === 'tank') {
                  <div class="aq-sec-title">ปลาที่กำลังว่ายจัดแสดง ({{ aq.displayedCount() }}/{{ aq.maxCapacity() }})</div>
                  @if (aq.displayedCount() === 0) {
                    <p class="aq-muted">ยังไม่มีปลาในตู้ เลือกจากกระเป๋าด้านล่างได้เลย</p>
                  } @else {
                    <div class="aq-list">
                      @for (item of aq.displayed(); track item.fish.uid) {
                        <div
                          class="aq-row"
                          [class.selected]="selectedUid() === item.fish.uid"
                          (click)="selectFish(item.fish.uid)">
                          <img [src]="thumbs.getThumb(item.fish.speciesId)" [alt]="item.fish.nameTh" class="aq-thumb" />
                          <div class="aq-row-main">
                            <div class="aq-row-name">
                              {{ item.fish.nameTh }}
                              @if (item.fish.variant; as vid) {
                                <span [style.color]="variants[vid].colorHex">({{ variants[vid].icon }}{{ variants[vid].nameTh }})</span>
                              }
                              @if (item.fish.isTrophy) { <span>🏆</span> }
                            </div>
                            <div class="aq-row-meta">
                              <span [style.color]="rarityMeta[item.fish.rarity].color">{{ rarityMeta[item.fish.rarity].labelTh }}</span>
                              • {{ item.fish.sizeCm }} ซม. • {{ item.fish.weightKg }} กก.
                            </div>
                          </div>
                          <button
                            type="button"
                            class="aq-btn ghost sm"
                            (click)="$event.stopPropagation(); onReturnFish(item.fish.uid)">
                            นำออก
                          </button>
                        </div>
                      }
                    </div>
                  }

                  <div class="aq-sec-title" style="margin-top:12px;">
                    🎒 เพิ่มปลาจากกระเป๋า ({{ inv.items().length }} ตัวพร้อมจัดแสดง)
                  </div>
                  @if (inv.items().length === 0) {
                    <p class="aq-muted">กระเป๋าปลายังว่างอยู่ ไปตกปลาในเกาะแล้วนำมาจัดแสดงได้เลย!</p>
                  } @else {
                    <div class="aq-list">
                      @for (bagFish of inv.items(); track bagFish.uid) {
                        <div class="aq-row">
                          <img [src]="thumbs.getThumb(bagFish.speciesId)" [alt]="bagFish.nameTh" class="aq-thumb" />
                          <div class="aq-row-main">
                            <div class="aq-row-name">
                              {{ bagFish.nameTh }}
                              @if (bagFish.isTrophy) { <span>🏆</span> }
                            </div>
                            <div class="aq-row-meta">
                              <span [style.color]="rarityMeta[bagFish.rarity].color">{{ rarityMeta[bagFish.rarity].labelTh }}</span>
                              • {{ bagFish.sizeCm }} ซม. • สด {{ inv.getFreshnessPct(bagFish) }}%
                            </div>
                          </div>
                          <button
                            type="button"
                            class="aq-btn primary sm"
                            [disabled]="aq.displayedCount() >= aq.maxCapacity()"
                            (click)="onAddFromBag(bagFish.uid)">
                            + ลงตู้
                          </button>
                        </div>
                      }
                    </div>
                  }
                }

                <!-- TAB 2: Aquarium Decorations -->
                @if (tab() === 'decor') {
                  <div class="aq-sec-title">ของตกแต่งตู้ปลา Low Poly (CC0)</div>
                  <div class="aq-list">
                    @for (dec of decors; track dec.id) {
                      @let unlocked = aq.unlockedDecors().includes(dec.id);
                      @let active = aq.activeDecors().includes(dec.id);
                      <div class="aq-row" [class.locked]="!unlocked">
                        <span class="aq-icon-box">{{ dec.icon }}</span>
                        <div class="aq-row-main">
                          <div class="aq-row-name">{{ dec.nameTh }}</div>
                          <div class="aq-row-meta">{{ unlocked ? dec.descriptionTh : '🔒 ' + dec.unlockHintTh }}</div>
                        </div>
                        <button
                          type="button"
                          class="aq-btn sm"
                          [class.primary]="unlocked && active"
                          [class.ghost]="!unlocked || !active"
                          [disabled]="!unlocked"
                          (click)="aq.toggleDecor(dec.id)">
                          {{ !unlocked ? 'ล็อก' : active ? '✓ วางอยู่' : 'วางในตู้' }}
                        </button>
                      </div>
                    }
                  </div>
                }

                <!-- TAB 3: Collection Milestones -->
                @if (tab() === 'goals') {
                  <div class="aq-sec-title">เป้าหมายสะสมปลา & รางวัลพิพิธภัณฑ์</div>
                  <div class="aq-list">
                    @for (m of milestones; track m.id) {
                      @let prog = aq.getMilestoneProgress(m);
                      @let claimed = aq.isMilestoneClaimed(m.id);
                      @let canClaim = !claimed && prog >= m.target;
                      <div class="aq-goal-card" [class.done]="claimed" [class.ready]="canClaim">
                        <div class="aq-goal-top">
                          <span>{{ m.icon }} <strong>{{ m.titleTh }}</strong></span>
                          <span class="aq-goal-prog">{{ Math.min(prog, m.target) }}/{{ m.target }}</span>
                        </div>
                        <p class="aq-goal-desc">{{ m.descriptionTh }}</p>
                        <div class="aq-goal-foot">
                          <span class="aq-reward-txt">
                            รางวัล: +{{ m.rewardAnglerXp }} Angler XP
                            @if (m.rewardDecorId) { • ของตกแต่ง }
                            @if (m.rewardTitleTh) { • ฉายา "{{ m.rewardTitleTh }}" }
                          </span>
                          @if (claimed) {
                            <span class="aq-claimed">✓ รับแล้ว</span>
                          } @else if (canClaim) {
                            <button type="button" class="aq-btn gold sm" (click)="aq.claimMilestone(m.id)">รับรางวัล</button>
                          } @else {
                            <span class="aq-pending">กำลังสะสม</span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .aq-backdrop{position:fixed;inset:0;z-index:10140;background:#020814c9;backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:12px}
    .aq-modal{width:min(980px,100%);max-height:min(92vh,760px);background:#071929;border:1.5px solid #38bdf866;border-radius:20px;color:#f1f5f9;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px #000a}
    .aq-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#0b243b;border-bottom:1px solid #38bdf833}
    .aq-title{margin:0;font:800 17px/1.2 inherit;color:#7dd3fc}.aq-sub{font-size:11px;color:#cbd5e1;display:block;margin-top:2px}
    .aq-close{width:34px;height:34px;border-radius:10px;border:1px solid #ffffff26;background:#ffffff14;color:#fff;font-size:15px;cursor:pointer}
    .aq-banner{padding:7px 14px;font-size:12px;font-weight:700;text-align:center}
    .aq-banner.offline{background:#78350f;color:#fef3c7}.aq-banner.ok{background:#065f46;color:#d1fae5}.aq-banner.err{background:#7f1d1d;color:#fecaca}
    .aq-body{display:grid;grid-template-columns:1.28fr 1fr;gap:12px;padding:12px;flex:1;min-height:0;overflow:hidden}
    .aq-stage-col,.aq-panel-col{display:flex;flex-direction:column;gap:10px;min-height:0}
    .aq-tank-host{position:relative;flex:1;min-height:260px;border-radius:14px;overflow:hidden;background:radial-gradient(circle at 50% 25%,#0e4c6d,#051a2e);border:1.5px solid #38bdf855;cursor:pointer}
    .aq-overlay-state{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#041220cc;font-size:13px;font-weight:700;z-index:3}
    .aq-overlay-state.err{color:#fca5a5}
    .aq-spinner{width:28px;height:28px;border:3px solid #38bdf844;border-top-color:#38bdf8;border-radius:50%;animation:aqSpin .8s linear infinite}
    @keyframes aqSpin{to{transform:rotate(360deg)}}
    .aq-empty-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;text-align:center;font-size:13px;color:#bae6fd;pointer-events:none}
    .aq-tank-badge{position:absolute;left:10px;bottom:8px;padding:3px 9px;border-radius:99px;background:#041220aa;border:1px solid #38bdf844;font-size:10px;color:#bae6fd;pointer-events:none}
    .aq-detail-card{display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:#0c2238;border:1.5px solid #38bdf8}
    .aq-detail-thumb{width:54px;height:54px;object-fit:contain;border-radius:10px;background:#051524;padding:4px;flex-shrink:0}
    .aq-detail-info{flex:1;min-width:0}.aq-detail-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px}
    .aq-pill{padding:2px 7px;border-radius:99px;font-size:10px;font-weight:800;color:#071320}.aq-pill.trophy{background:#fbbf24}
    .aq-detail-stats{display:flex;gap:8px;flex-wrap:wrap;font-size:11px;color:#94a3b8;margin-top:3px}
    .aq-detail-lore{margin:4px 0 0;font-size:11px;color:#cbd5e1;line-height:1.35}
    .aq-stats-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .aq-stats-strip div{padding:8px;border-radius:12px;background:#0b2236;border:1px solid #38bdf826;text-align:center;display:flex;flex-direction:column;gap:2px}
    .aq-stats-strip span{font-size:10px;color:#94a3b8}.aq-stats-strip strong{font-size:14px;color:#7dd3fc}
    .aq-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .aq-tabs button{position:relative;padding:8px 6px;border-radius:10px;border:1px solid #ffffff1f;background:#0b2236;color:#cbd5e1;font:700 11px/1.2 inherit;cursor:pointer}
    .aq-tabs button.active{background:#0ea5e9;color:#041524;border-color:#7dd3fc}
    .aq-dot{position:absolute;top:-4px;right:-4px;min-width:16px;height:16px;border-radius:99px;background:#f59e0b;color:#1c1002;font-size:10px;display:inline-flex;align-items:center;justify-content:center;padding:0 4px}
    .aq-panel-scroll{flex:1;overflow-y:auto;padding-right:3px;display:flex;flex-direction:column;gap:8px}
    .aq-sec-title{font-size:12px;font-weight:800;color:#7dd3fc}.aq-muted{margin:0;font-size:12px;color:#94a3b8}
    .aq-list{display:flex;flex-direction:column;gap:6px}
    .aq-row{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:11px;background:#0c2238;border:1px solid #ffffff17;cursor:pointer}
    .aq-row.selected{border-color:#38bdf8;background:#103252}.aq-row.locked{opacity:.62;cursor:default}
    .aq-thumb{width:38px;height:38px;object-fit:contain;border-radius:8px;background:#051524;padding:2px;flex-shrink:0}
    .aq-icon-box{width:34px;height:34px;border-radius:8px;background:#051524;display:inline-flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0}
    .aq-row-main{flex:1;min-width:0}.aq-row-name{font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .aq-row-meta{font-size:10px;color:#94a3b8}
    .aq-btn{border:none;border-radius:9px;padding:7px 11px;font:700 11px/1.2 inherit;cursor:pointer;flex-shrink:0}
    .aq-btn.sm{padding:5px 9px;font-size:11px}.aq-btn.primary{background:#10b981;color:#042019}.aq-btn.gold{background:#f59e0b;color:#1c1002}
    .aq-btn.danger{background:#ef4444;color:#fff}.aq-btn.ghost{background:#ffffff1a;color:#e2e8f0}.aq-btn:disabled{opacity:.45;cursor:not-allowed}
    .aq-goal-card{padding:9px 10px;border-radius:11px;background:#0c2238;border:1px solid #ffffff1a;display:flex;flex-direction:column;gap:4px}
    .aq-goal-card.ready{border-color:#fbbf24;background:#1c2b36}.aq-goal-card.done{border-color:#10b98155;opacity:.82}
    .aq-goal-top,.aq-goal-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px}
    .aq-goal-prog{font-weight:800;color:#7dd3fc}.aq-goal-desc{margin:0;font-size:11px;color:#cbd5e1}
    .aq-reward-txt{font-size:10px;color:#fde047}.aq-claimed{font-size:11px;font-weight:800;color:#34d399}.aq-pending{font-size:10px;color:#94a3b8}
    @media (max-width:740px){
      .aq-backdrop{padding:6px}.aq-modal{max-height:95vh;border-radius:16px}
      .aq-body{grid-template-columns:1fr;overflow-y:auto}.aq-tank-host{min-height:220px;max-height:240px;flex:none}
      .aq-panel-col{min-height:280px}.aq-detail-card{flex-wrap:wrap}
    }
  `]
})
export class AquariumHallUiComponent implements OnDestroy {
  readonly aq = inject(AquariumService);
  readonly inv = inject(FishInventoryService);
  readonly thumbs = inject(FishThumbnailService);
  private readonly glbLoader = inject(GlbLoaderService);
  private readonly ngZone = inject(NgZone);

  readonly rarityMeta = RARITY_META;
  readonly variants = FISH_VARIANTS;
  readonly decors = AQUARIUM_DECORS;
  readonly milestones = AQUARIUM_MILESTONES;
  readonly Math = Math;

  readonly tab = signal<'tank' | 'decor' | 'goals'>('tank');
  readonly selectedUid = signal<string | null>(null);
  readonly sceneLoading = signal<boolean>(false);
  readonly sceneError = signal<string | null>(null);

  @ViewChild('tankHost') tankHostRef?: ElementRef<HTMLDivElement>;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private fishGroup: THREE.Group | null = null;
  private decorGroup: THREE.Group | null = null;
  private bubblePoints: THREE.Points | null = null;
  private fishAgents: SwimmingFishAgent[] = [];
  private rafId: number | null = null;
  private resizeObs: ResizeObserver | null = null;
  private lastSec = 0;
  private sceneToken = 0;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  selectedFish(): AquariumDisplayFish | null {
    const uid = this.selectedUid();
    if (!uid) return null;
    return this.aq.displayed().find((d) => d.fish.uid === uid) ?? null;
  }

  constructor() {
    // Lifecycle sync: mount 3D tank when modal opens, dispose ALL Three.js resources immediately when closed!
    effect(() => {
      const open = this.aq.isOpen();
      if (open) {
        setTimeout(() => this.initScene(), 20);
      } else {
        this.disposeScene();
      }
    });

    // Sync fish models whenever displayed list changes while modal is open
    effect(() => {
      const list = this.aq.displayed();
      if (this.aq.isOpen() && this.scene) {
        void this.syncFishModels(list);
      }
    });

    // Sync decoration models whenever activeDecors changes while modal is open
    effect(() => {
      const active = this.aq.activeDecors();
      if (this.aq.isOpen() && this.scene) {
        void this.syncDecorModels(active);
      }
    });
  }

  @HostListener('window:keydown.escape')
  onEsc(): void {
    if (this.aq.isOpen()) this.aq.closeModal();
  }

  selectFish(uid: string): void {
    this.selectedUid.set(this.selectedUid() === uid ? null : uid);
  }

  onAddFromBag(uid: string): void {
    if (this.aq.addFishFromBag(uid)) {
      this.selectedUid.set(uid);
    }
  }

  onReturnFish(uid: string): void {
    if (this.aq.returnFishToBag(uid)) {
      if (this.selectedUid() === uid) this.selectedUid.set(null);
    }
  }

  retryScene(): void {
    this.disposeScene();
    this.initScene();
  }

  private initScene(): void {
    const host = this.tankHostRef?.nativeElement;
    if (!host || !this.aq.isOpen()) return;
    if (this.renderer) return; // Already mounted

    const token = ++this.sceneToken;
    this.sceneLoading.set(true);
    this.sceneError.set(null);

    try {
      const w = Math.max(260, host.clientWidth || 520);
      const h = Math.max(200, host.clientHeight || 320);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(w, h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      host.querySelector('canvas')?.remove();
      host.prepend(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07273d);
      scene.fog = new THREE.FogExp2(0x07273d, 0.065);

      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 45);
      camera.position.set(0, 2.05, 6.9);
      camera.lookAt(0, 1.45, 0);

      // Underwater gallery lighting
      scene.add(new THREE.HemisphereLight(0x9ee8ff, 0x0a2e45, 1.25));
      const keyLight = new THREE.DirectionalLight(0xd8f8ff, 1.45);
      keyLight.position.set(2.5, 6.5, 4.0);
      scene.add(keyLight);
      const rimLight = new THREE.PointLight(0x34d399, 1.1, 14);
      rimLight.position.set(-3.2, 3.2, -1.5);
      scene.add(rimLight);

      // Tank sandy floor & back gallery wall
      const floorGeo = new THREE.PlaneGeometry(9.2, 4.2);
      floorGeo.rotateX(-Math.PI / 2);
      const floorMesh = new THREE.Mesh(
        floorGeo,
        new THREE.MeshStandardMaterial({ color: 0xd6be8a, roughness: 0.92, metalness: 0.0 })
      );
      floorMesh.position.set(0, 0, 0);
      scene.add(floorMesh);

      const backGeo = new THREE.PlaneGeometry(9.6, 4.8);
      const backMesh = new THREE.Mesh(
        backGeo,
        new THREE.MeshStandardMaterial({ color: 0x0a3b5c, roughness: 0.85, metalness: 0.05 })
      );
      backMesh.position.set(0, 2.2, -2.05);
      scene.add(backMesh);

      // Subtle wooden/brass aquarium frame bars (top & bottom trim)
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.65, metalness: 0.15 });
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.22, 0.25), trimMat);
      topTrim.position.set(0, 3.35, 1.9);
      scene.add(topTrim);
      const botTrim = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.22, 0.25), trimMat);
      botTrim.position.set(0, 0.05, 1.9);
      scene.add(botTrim);

      // Rising underwater bubbles (lightweight Points)
      const bCount = 34;
      const bPos = new Float32Array(bCount * 3);
      for (let i = 0; i < bCount; i++) {
        bPos[i * 3] = (Math.random() - 0.5) * 7.2;
        bPos[i * 3 + 1] = Math.random() * 3.1;
        bPos[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
      }
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
      const bMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.09, transparent: true, opacity: 0.55 });
      const bubbles = new THREE.Points(bGeo, bMat);
      scene.add(bubbles);

      const fishGroup = new THREE.Group();
      fishGroup.name = 'aquariumFishGroup';
      scene.add(fishGroup);

      const decorGroup = new THREE.Group();
      decorGroup.name = 'aquariumDecorGroup';
      scene.add(decorGroup);

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.fishGroup = fishGroup;
      this.decorGroup = decorGroup;
      this.bubblePoints = bubbles;

      this.resizeObs = new ResizeObserver(() => {
        if (!this.renderer || !this.camera || !this.tankHostRef?.nativeElement) return;
        const el = this.tankHostRef.nativeElement;
        const rw = Math.max(220, el.clientWidth);
        const rh = Math.max(180, el.clientHeight);
        this.camera.aspect = rw / rh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(rw, rh);
      });
      this.resizeObs.observe(host);

      void Promise.all([
        this.syncDecorModels(this.aq.activeDecors()),
        this.syncFishModels(this.aq.displayed())
      ]).finally(() => {
        if (this.sceneToken === token) this.sceneLoading.set(false);
      });

      this.ngZone.runOutsideAngular(() => {
        this.lastSec = performance.now() / 1000;
        const loop = (nowMs: number) => {
          if (!this.renderer || !this.scene || !this.camera) return;
          const sec = nowMs / 1000;
          const dt = Math.min(0.05, Math.max(0.001, sec - this.lastSec));
          this.lastSec = sec;
          this.animateTank(dt, sec);
          this.renderer.render(this.scene, this.camera);
          this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
      });
    } catch (e: unknown) {
      this.sceneLoading.set(false);
      this.sceneError.set(e instanceof Error ? e.message : 'ไม่สามารถเปิดฉากตู้ปลา 3D ได้');
    }
  }

  private async syncFishModels(list: AquariumDisplayFish[]): Promise<void> {
    if (!this.fishGroup) return;
    const token = this.sceneToken;

    // Clear previous fish group cleanly
    this.clearSubGroup(this.fishGroup);
    for (const ag of this.fishAgents) ag.mixer?.stopAllAction();
    this.fishAgents = [];

    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      const sp = this.aq.getSpecies(entry.fish.speciesId);
      const { url, preferredClip } = this.aq.getModelUrlForSpecies(entry.fish.speciesId);
      const targetHeight = Math.max(0.32, Math.min(0.95, 0.36 + (sp?.modelScale ?? 1.0) * 0.22));
      const maxSpan = targetHeight * 1.9;

      try {
        const loaded = await this.glbLoader.loadAnimatedGlbModel(url, targetHeight, maxSpan);
        if (this.sceneToken !== token || !this.fishGroup) {
          this.disposeObject3D(loaded.scene);
          return;
        }
        const model = loaded.scene;
        const vMeta = entry.fish.variant ? FISH_VARIANTS[entry.fish.variant] : null;
        const spName = sp?.nameTh ?? entry.fish.nameTh;
        const isPearl = spName.includes('ไข่มุก');
        const isCrystal = spName.includes('แก้ว') || spName.includes('คริสตัล');
        const isGold = spName.includes('ทอง') || spName.includes('อำพัน');
        const isJade = spName.includes('มรกต') || spName.includes('หยก');

        // CRITICAL: Apply species-matched CanvasTexture (exact same colors, stripes, pearls, spots as 2D icon!)
        // and clone every material so species/variants NEVER overwrite each other!
        const skinTex = sp ? new THREE.CanvasTexture(this.thumbs.createSpeciesSkinCanvas(sp)) : null;
        if (skinTex) {
          skinTex.colorSpace = THREE.SRGBColorSpace;
          skinTex.wrapS = THREE.RepeatWrapping;
          skinTex.wrapT = THREE.ClampToEdgeWrapping;
          skinTex.needsUpdate = true;
        }
        const emissiveCol = vMeta
          ? new THREE.Color(vMeta.emissiveHex)
          : isPearl
            ? new THREE.Color(0xf5d0fe)
            : isCrystal
              ? new THREE.Color(0x38bdf8)
              : isGold
                ? new THREE.Color(0xf59e0b)
                : null;
        // Compute overall model bounding box so planar side-UV maps head-to-tail (U) and belly-to-back (V)
        // cleanly across every mesh! (Original low-poly GLBs use tiny palette UVs that collapse textures to 1 color!)
        const modelBox = new THREE.Box3().setFromObject(model);
        const boxSize = new THREE.Vector3();
        modelBox.getSize(boxSize);
        const longAxis: 'x' | 'z' = boxSize.z >= boxSize.x ? 'z' : 'x';
        const minLong = longAxis === 'z' ? modelBox.min.z : modelBox.min.x;
        const spanLong = Math.max(0.001, longAxis === 'z' ? boxSize.z : boxSize.x);
        const minY = modelBox.min.y;
        const spanY = Math.max(0.001, boxSize.y);

        model.traverse((o) => {
          if (o instanceof THREE.Mesh && o.material) {
            // Clone geometry & assign crisp side-projected UVs so stripes, pearls, spots & scales appear on 3D fish!
            if (o.geometry) {
              const g = o.geometry.clone();
              const posAttr = g.attributes['position'];
              if (posAttr) {
                const uvs = new Float32Array(posAttr.count * 2);
                const vTmp = new THREE.Vector3();
                o.updateWorldMatrix(true, false);
                for (let vi = 0; vi < posAttr.count; vi++) {
                  vTmp.fromBufferAttribute(posAttr, vi).applyMatrix4(o.matrixWorld);
                  const lCoord = longAxis === 'z' ? vTmp.z : vTmp.x;
                  uvs[vi * 2] = Math.max(0, Math.min(1, (lCoord - minLong) / spanLong));
                  uvs[vi * 2 + 1] = Math.max(0, Math.min(1, (vTmp.y - minY) / spanY));
                }
                g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
              }
              o.geometry = g;
            }
            const cloneMat = (orig: THREE.Material): THREE.Material => {
              const cloned = orig.clone();
              if (cloned instanceof THREE.MeshStandardMaterial) {
                if (skinTex) {
                  cloned.map = skinTex;
                  cloned.color.setHex(0xffffff); // Pure white multiplier so true skin colors & stripes shine accurately!
                  cloned.vertexColors = false;
                } else if (sp?.tintHex) {
                  cloned.color.set(sp.tintHex);
                }
                cloned.roughness = isPearl ? 0.18 : isCrystal ? 0.14 : isGold ? 0.22 : isJade ? 0.26 : 0.38;
                cloned.metalness = isGold ? 0.25 : isPearl ? 0.2 : isJade ? 0.15 : 0.04;
                if (isCrystal) {
                  cloned.transparent = true;
                  cloned.opacity = 0.84;
                }
                if (emissiveCol) {
                  cloned.emissive.copy(emissiveCol);
                  cloned.emissiveIntensity = vMeta ? 0.12 : isPearl ? 0.16 : 0.1;
                }
                cloned.needsUpdate = true;
              }
              return cloned;
            };
            o.material = Array.isArray(o.material) ? o.material.map(cloneMat) : cloneMat(o.material);
          }
        });

        const root = new THREE.Group();
        root.userData['fishUid'] = entry.fish.uid;
        model.traverse((o) => {
          o.userData['fishUid'] = entry.fish.uid;
        });
        root.add(model);

        const laneZ = -0.95 + (entry.tankLane % 3) * 0.9;
        const isCrab = entry.fish.speciesId.includes('crab');
        const baseY = isCrab ? 0.12 : 0.72 + ((i * 0.43) % 1.85);
        const startX = -2.4 + ((i * 1.35) % 4.8);
        const dir = i % 2 === 0 ? 1 : -1;
        root.position.set(startX, baseY, laneZ);
        root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        this.fishGroup.add(root);

        let mixer: THREE.AnimationMixer | null = null;
        let hasClip = false;
        if (loaded.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          const clip =
            (preferredClip && loaded.animations.find((c) => c.name === preferredClip)) ||
            loaded.animations.find((c) => /swim/i.test(c.name)) ||
            loaded.animations[0];
          const action = mixer.clipAction(clip);
          action.timeScale = 0.85 + (i % 3) * 0.15;
          action.play();
          hasClip = true;
        }

        this.fishAgents.push({
          uid: entry.fish.uid,
          speciesId: entry.fish.speciesId,
          root,
          mixer,
          hasClip,
          baseY,
          laneZ,
          dir,
          speed: isCrab ? 0.35 : 0.65 + (i % 4) * 0.16,
          phase: i * 1.7,
          turnLimitX: 3.1 - (entry.tankLane % 3) * 0.25
        });
      } catch {
        // Non-fatal: continue loading remaining fish
      }
    }
  }

  private async syncDecorModels(active: AquariumDecorId[]): Promise<void> {
    if (!this.decorGroup) return;
    const token = this.sceneToken;
    this.clearSubGroup(this.decorGroup);

    const placements: Array<{ url: string; h: number; pos: [number, number, number]; rotY: number; tint?: number }> = [];
    if (active.includes('coral-rocks')) {
      placements.push(
        { url: '/assets/world/models/nature-quaternius/rock-a.glb', h: 0.75, pos: [-2.7, 0, -0.9], rotY: 0.4 },
        { url: '/assets/world/models/nature-quaternius/rock-b.glb', h: 0.9, pos: [2.5, 0, -1.0], rotY: 1.5 },
        { url: '/assets/world/models/nature-quaternius/rock-c.glb', h: 0.6, pos: [0.8, 0, -1.3], rotY: 2.2 }
      );
    }
    if (active.includes('seaweed-grove')) {
      placements.push(
        { url: '/assets/world/models/nature-quaternius/bush.glb', h: 0.95, pos: [-3.2, 0, -0.4], rotY: 0.2, tint: 0x10b981 },
        { url: '/assets/world/models/nature-quaternius/grass-small.glb', h: 0.7, pos: [-1.4, 0, -1.2], rotY: 1.1, tint: 0x34d399 },
        { url: '/assets/world/models/nature-quaternius/bush.glb', h: 0.85, pos: [3.1, 0, -0.5], rotY: 2.0, tint: 0x059669 }
      );
    }
    if (active.includes('sunken-chest')) {
      placements.push({ url: '/assets/world/models/kenney-pirate/chest.glb', h: 0.72, pos: [1.55, 0, -0.25], rotY: -0.55 });
    }
    if (active.includes('sunken-barrel')) {
      placements.push({ url: '/assets/world/models/kenney-pirate/barrel.glb', h: 0.68, pos: [-1.85, 0, -0.35], rotY: 0.7 });
    }
    if (active.includes('fountain-arch')) {
      placements.push({ url: '/assets/world/models/kenney-fantasy/fountain-round.glb', h: 1.15, pos: [0, 0, -1.15], rotY: 0 });
    }
    if (active.includes('gallery-lanterns')) {
      placements.push(
        { url: '/assets/world/models/kenney-fantasy/lantern.glb', h: 1.1, pos: [-3.7, 0, 0.8], rotY: 0.2 },
        { url: '/assets/world/models/kenney-fantasy/lantern.glb', h: 1.1, pos: [3.7, 0, 0.8], rotY: -0.2 }
      );
    }

    for (const p of placements) {
      try {
        const model = await this.glbLoader.loadGlbModel(p.url, p.h, p.h * 1.6);
        if (this.sceneToken !== token || !this.decorGroup) {
          this.disposeObject3D(model);
          return;
        }
        if (p.tint) {
          const c = new THREE.Color(p.tint);
          model.traverse((o) => {
            if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
              o.material.color.lerp(c, 0.35);
            }
          });
        }
        model.position.set(p.pos[0], p.pos[1], p.pos[2]);
        model.rotation.y = p.rotY;
        this.decorGroup.add(model);
      } catch {
        // Skip failed optional decor gracefully
      }
    }
  }

  private animateTank(dt: number, sec: number): void {
    // Animate swimming fish smoothly inside tank bounds
    for (const ag of this.fishAgents) {
      ag.mixer?.update(dt);
      ag.root.position.x += ag.dir * ag.speed * dt;
      if (ag.root.position.x > ag.turnLimitX) {
        ag.root.position.x = ag.turnLimitX;
        ag.dir = -1;
      } else if (ag.root.position.x < -ag.turnLimitX) {
        ag.root.position.x = -ag.turnLimitX;
        ag.dir = 1;
      }
      const targetYaw = ag.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const sway = ag.hasClip ? 0.04 : 0.14;
      const desired = targetYaw + Math.sin(sec * 3.4 + ag.phase) * sway;
      ag.root.rotation.y += (desired - ag.root.rotation.y) * Math.min(1, dt * 6);
      if (!ag.speciesId.includes('crab')) {
        ag.root.position.y = ag.baseY + Math.sin(sec * 1.8 + ag.phase) * 0.14;
      }
    }

    // Float bubbles gently upward
    if (this.bubblePoints) {
      const attr = this.bubblePoints.geometry.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * 0.42;
        if (y > 3.2) y = 0.08;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  }

  onTankClick(ev: MouseEvent): void {
    if (!this.camera || !this.fishGroup || !this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.fishGroup.children, true);
    if (hits.length > 0) {
      const uid = hits[0].object.userData['fishUid'] as string | undefined;
      if (uid) this.selectedUid.set(uid);
    }
  }

  private clearSubGroup(grp: THREE.Group): void {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      this.disposeObject3D(child);
    }
  }

  private disposeObject3D(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.emissiveMap?.dispose();
          m.dispose();
        }
      }
    });
  }

  /** Complete Three.js teardown on modal close / destroy to guarantee zero GPU/memory leaks */
  private disposeScene(): void {
    this.sceneToken++;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    for (const ag of this.fishAgents) {
      ag.mixer?.stopAllAction();
    }
    this.fishAgents = [];
    if (this.scene) {
      this.disposeObject3D(this.scene);
      this.scene.clear();
      this.scene = null;
    }
    this.fishGroup = null;
    this.decorGroup = null;
    this.bubblePoints = null;
    this.camera = null;
    if (this.renderer) {
      const canvas = this.renderer.domElement;
      this.renderer.dispose();
      canvas.parentElement?.removeChild(canvas);
      this.renderer = null;
    }
  }

  ngOnDestroy(): void {
    this.disposeScene();
  }
}
