import { Component, DestroyRef, ElementRef, OnInit, inject, signal, computed, viewChild, effect, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, filter, map, switchMap, tap } from 'rxjs';
import { TransactionService } from './transaction.service';
import { AuthService } from './auth.service';
import { Budget, Category, CoupleStatus, ReceiptItem, SavingJar, Transaction, TransactionRequest, TransactionSummary, TrashTransaction, TripLedger } from './transaction.model';
import { SignalrService } from './signalr.service';
import { ToastService } from './toast.service';
import { AutoBackupService } from './auto-backup.service';
import { StatsChartsComponent } from './stats-charts.component';
import { BudgetTrackerComponent } from './budget-tracker.component';
import { LucideAngularModule } from 'lucide-angular';
import { WalletAnimationComponent, WalletFlowType } from './wallet-animation.component';
import { CashFlightOverlayComponent } from './cash-flight-overlay.component';
import { SplitBillModalComponent, SplitSavePayload } from './split-bill-modal.component';
import { CategoryIconPipe } from './category-icon.pipe';
import { CoupleComponent } from './couple.component';
import { ThaiCalendarPickerComponent, formatThaiShortDate } from './thai-calendar-picker.component';
import { RecurringTransactionsComponent, RecurringRule } from './recurring-transactions.component';
import { ReconciliationComponent } from './reconciliation.component';
import { SubscriptionTrackerComponent, SubscriptionItem } from './subscription-tracker.component';
import { SyncMonitorComponent } from './sync-monitor.component';
import { IntelligenceCenterComponent } from './intelligence-center.component';
import { BillRemindersComponent } from './bill-reminders.component';
import { DashboardCustomizerComponent, DashboardWidgetConfig } from './dashboard-customizer.component';
import { AutomationRulesComponent } from './automation-rules.component';
import { ReceiptVaultComponent } from './receipt-vault.component';
import { PrivacyCenterComponent } from './privacy-center.component';
import { ActivityLogComponent } from './activity-log.component';
import { SystemHealthComponent } from './system-health.component';
import { MultiCurrencyComponent } from './multi-currency.component';
import { MilestonesComponent } from './milestones.component';
import { WorldShellComponent } from './features/world/world-shell.component';
import { HttpClient } from '@angular/common/http';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-tracker',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, StatsChartsComponent, BudgetTrackerComponent, WalletAnimationComponent, CashFlightOverlayComponent, SplitBillModalComponent, CategoryIconPipe, CoupleComponent, ThaiCalendarPickerComponent, RecurringTransactionsComponent, ReconciliationComponent, SubscriptionTrackerComponent, SyncMonitorComponent, IntelligenceCenterComponent, BillRemindersComponent, DashboardCustomizerComponent, AutomationRulesComponent, ReceiptVaultComponent, PrivacyCenterComponent, ActivityLogComponent, SystemHealthComponent, MultiCurrencyComponent, MilestonesComponent, WorldShellComponent],
  template: `
    <app-wallet-animation #walletAnim />
    <app-cash-flight-overlay #cashFlight (impact)="onBalanceCardImpact($event)" />

    <!-- App Lock 4-Digit PIN Overlay -->
    @if (isPinLocked()) {
      <div class="fullscreen-search-modal fixed inset-0 z-[1200] flex flex-col" style="align-items:center;justify-content:center;padding:24px;">
        <div style="width:100%;max-width:320px;text-align:center;">
          <div class="more-hub-icon" style="width:56px;height:56px;margin:0 auto 14px;border-radius:18px;">
            <lucide-icon name="lock" [size]="26" [strokeWidth]="2.2" />
          </div>
          <h2 style="margin:0 0 6px;font-size:20px;font-weight:800;">ปลดล็อกด้วยรหัส PIN</h2>
          <p style="margin:0 0 18px;font-size:12.5px;color:#64748B;">กรอกรหัส PIN 4 หลักเพื่อเข้าใช้งาน Spendly</p>

          <div style="display:flex;justify-content:center;gap:14px;margin-bottom:14px;">
            @for (i of [0, 1, 2, 3]; track i) {
              <span
                style="width:16px;height:16px;border-radius:999px;border:2px solid #10B981;transition:all 0.15s;"
                [style.background]="pinEntry().length > i ? '#10B981' : 'transparent'"></span>
            }
          </div>

          @if (pinError()) {
            <div style="color:#EF4444;font-size:12.5px;font-weight:600;margin-bottom:10px;">{{ pinError() }}</div>
          }

          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;max-width:260px;margin:0 auto;">
            @for (d of ['1','2','3','4','5','6','7','8','9']; track d) {
              <button type="button" (click)="tapPinDigit(d)" class="emerald-card" style="margin:0;padding:14px 0;font-size:20px;font-weight:700;cursor:pointer;text-align:center;">{{ d }}</button>
            }
            <div></div>
            <button type="button" (click)="tapPinDigit('0')" class="emerald-card" style="margin:0;padding:14px 0;font-size:20px;font-weight:700;cursor:pointer;text-align:center;">0</button>
            <button type="button" (click)="backspacePinDigit()" class="emerald-card" style="margin:0;padding:14px 0;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;">
              <lucide-icon name="arrow-left" [size]="18" [strokeWidth]="2.2" />
            </button>
          </div>
        </div>
      </div>
    }

    <div
      class="bank-shell"
      (touchstart)="onPullStart($event)"
      (touchmove)="onPullMove($event)"
      (touchend)="onPullEnd()">

      <!-- Dynamic Island Style Toast -->
      @if (toastService.toast(); as t) {
        <div class="dynamic-toast-wrap" aria-live="polite">
          <div
            class="dynamic-toast-pill"
            [class.leaving]="t.leaving"
            [class.couple]="t.type === 'couple'"
            [class.info]="t.type === 'info'"
            role="status">
            <span class="dynamic-toast-dot" aria-hidden="true"></span>
            <lucide-icon
              [name]="t.type === 'couple' ? 'heart' : (t.type === 'info' ? 'sparkles' : 'check')"
              [size]="15"
              [strokeWidth]="2.4" />
            <span class="dynamic-toast-text">{{ t.message }}</span>
          </div>
        </div>
      }

      <!-- Pull-to-Refresh Indicator -->
      @if (pullDistance() > 0 || isRefreshing()) {
        <div class="pull-refresh-bar" [class.ready]="pullDistance() >= 70" [style.height.px]="isRefreshing() ? 54 : pullDistance()">
          <div
            class="pull-coin-badge"
            [class.spinning]="isRefreshing()"
            [style.transform]="isRefreshing()
              ? ''
              : 'translateY(' + (pullDistance() * 0.1) + 'px) rotate(' + (pullDistance() * 4.2) + 'deg) scale(' + (0.82 + (pullDistance() / 220)) + ')'">
            <lucide-icon name="piggy-bank" [size]="17" [strokeWidth]="2.2" class="pull-refresh-icon" />
          </div>
          <span class="pull-refresh-text">
            {{ isRefreshing() ? 'กำลังอัปเดตข้อมูลล่าสุด...' : (pullDistance() >= 70 ? 'ปล่อยเพื่อรีเฟรช' : 'ดึงลงเพื่อรีเฟรช') }}
          </span>
        </div>
      }
      <!-- 1. Modern Emerald Fintech Top Bar -->
      <header class="spendly-topbar">
          <div class="spendly-profile-group">
            <button
              type="button"
              (click)="openAvatarEditor()"
              class="spendly-level-avatar"
              style="padding: 0; overflow: hidden; cursor: pointer;"
              [title]="'จัดการโปรไฟล์ • Level ' + userLevel().level"
              aria-label="จัดการรูปโปรไฟล์">
              @if (authService.currentAvatarUrl(); as av) {
                <img [src]="av" alt="โปรไฟล์" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;" />
              } @else {
                <span>L{{ userLevel().level }}</span>
              }
            </button>
            <div class="spendly-profile-meta">
              <div class="emerald-brand-row" style="margin-bottom: 2px;">
                <span class="emerald-brand-logo" style="width:18px;height:18px;font-size:10px;border-radius:5px;">฿</span>
                <span class="emerald-brand-name" style="font-size:11px;">Spendly Emerald</span>
              </div>
              <div class="spendly-greeting">สวัสดี, {{ authService.displayLabel() }}</div>
              <div class="spendly-level-row" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                <span class="spendly-level-title" style="white-space: nowrap;">Level {{ userLevel().level }} • {{ userLevel().xpInLevel }}/{{ userLevel().xpNext }} XP</span>
              </div>
              <div class="spendly-xp-track" aria-hidden="true">
                <div class="spendly-xp-fill" [style.width.%]="userLevel().pct"></div>
              </div>
            </div>
          </div>

          <div class="bank-user-group">
            <button
              type="button"
              (click)="openNotificationsOverlay()"
              class="theme-toggle-btn"
              title="ศูนย์รวมการแจ้งเตือน"
              aria-label="ศูนย์รวมการแจ้งเตือน">
              <lucide-icon name="bell" [size]="16" [strokeWidth]="2" />
              @if (unreadAlertCount() > 0) {
                <span class="notif-dot-badge">{{ unreadAlertCount() > 9 ? '9+' : unreadAlertCount() }}</span>
              }
            </button>

            <button
              type="button"
              (click)="toggleTopSearch()"
              class="theme-toggle-btn"
              title="ค้นหารายการด่วน & #แท็ก"
              aria-label="ค้นหารายการด่วน">
              <lucide-icon name="search" [size]="16" [strokeWidth]="2" />
            </button>

            <button
              type="button"
              (click)="onStreakBadgeClick()"
              class="streak-badge"
              [class.active]="streakInfo().hasLoggedToday"
              [class.dimmed]="!streakInfo().hasLoggedToday"
              [class.igniting]="streakIgniting()"
              [title]="streakInfo().hasLoggedToday ? 'จดบัญชีต่อเนื่อง ' + streakInfo().count + ' วันติด!' : 'จดรายการแรกของวันนี้เพื่อต่อ Streak!'">
              <lucide-icon name="flame" [size]="15" [strokeWidth]="2" class="streak-flame" />
              <span>{{ streakInfo().count }}</span>
              @if (streakIgniting()) {
                <span class="streak-spark s1" aria-hidden="true"></span>
                <span class="streak-spark s2" aria-hidden="true"></span>
                <span class="streak-spark s3" aria-hidden="true"></span>
              }
            </button>
          </div>
      </header>

      <!-- Standalone Notification Center Overlay (does NOT mutate activeTab) -->
      @if (isNotificationOpen()) {
        <div class="fullscreen-search-modal fixed inset-0 z-[998] flex flex-col" role="dialog" aria-modal="true" aria-label="ศูนย์รวมการแจ้งเตือน">
          <div class="search-modal-topbar">
            <div class="subpage-back-bar" style="margin-bottom: 10px;">
              <button type="button" (click)="isNotificationOpen.set(false)" class="subpage-back-btn">
                <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
                <span>กลับ</span>
              </button>
              <span class="emerald-card-title">ศูนย์รวมการแจ้งเตือน</span>
              <button type="button" (click)="markAllNotificationsRead()" class="emerald-see-all-btn">อ่านแล้วทั้งหมด</button>
            </div>

            <div class="notif-filter-row" style="margin-bottom: 2px;" role="tablist" aria-label="ตัวกรองการแจ้งเตือน">
              <button type="button" (click)="notifFilter.set('all')" class="notif-filter-pill" [class.active]="notifFilter() === 'all'">ทั้งหมด</button>
              <button type="button" (click)="notifFilter.set('budget')" class="notif-filter-pill" [class.active]="notifFilter() === 'budget'">การเตือนงบ</button>
              <button type="button" (click)="notifFilter.set('goal')" class="notif-filter-pill" [class.active]="notifFilter() === 'goal'">เป้าหมาย</button>
              <button type="button" (click)="notifFilter.set('other')" class="notif-filter-pill" [class.active]="notifFilter() === 'other'">อื่นๆ</button>
            </div>
          </div>

          <div class="search-modal-results flex-1 overflow-y-auto" style="padding-top: 12px;">
            @if (filteredNotifications().length === 0) {
              <div class="emerald-card" style="text-align: center; padding: 32px 16px;">
                <lucide-icon name="bell" [size]="28" [strokeWidth]="1.8" style="color: #10B981; margin-bottom: 8px;" />
                <div class="emerald-card-title">ไม่มีการแจ้งเตือนในหมวดนี้</div>
                <p style="margin: 6px 0 0; font-size: 12.5px; color: #64748B;">ระบบกำลังติดตามงบประมาณ เป้าหมายออมเงิน และรายการซ้ำให้อัตโนมัติ</p>
              </div>
            } @else {
              @for (n of filteredNotifications(); track n.id) {
                <div
                  class="notif-item-card"
                  [style.opacity]="isNotificationRead(n.id) ? '0.72' : '1'"
                  (click)="markNotificationRead(n.id)"
                  style="cursor: pointer;">
                  <div class="notif-icon-circle" [ngClass]="n.color">
                    <lucide-icon [name]="n.icon" [size]="18" [strokeWidth]="2.2" />
                  </div>
                  <div style="flex: 1; min-width: 0;">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 3px;">
                      <strong style="font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px;">
                        @if (!isNotificationRead(n.id)) {
                          <span style="width:7px;height:7px;border-radius:999px;background:#EF4444;display:inline-block;flex-shrink:0;"></span>
                        }
                        <span>{{ n.title }}</span>
                      </strong>
                      <span style="font-size: 11px; color: #64748B; white-space: nowrap;">{{ n.time }}</span>
                    </div>
                    <p style="margin: 0; font-size: 12.5px; color: #64748B; line-height: 1.4;">{{ n.message }}</p>
                    @if (n.actionTab) {
                      <button type="button" (click)="$event.stopPropagation(); markNotificationRead(n.id); onNotificationAction(n)" class="emerald-see-all-btn" style="padding: 6px 0 0;">
                        <span>{{ n.actionLabel || 'ตรวจสอบ' }}</span>
                        <lucide-icon name="chevron-right" [size]="14" [strokeWidth]="2.2" />
                      </button>
                    }
                  </div>
                </div>
              }
            }
          </div>
        </div>
      }

      <!-- Full-Screen Search Modal (fixed inset-0 z-[999]) -->
      @if (isSearchOpen()) {
        <div class="fullscreen-search-modal fixed inset-0 z-[999] flex flex-col" role="dialog" aria-modal="true" aria-label="ค้นหารายการธุรกรรม">
          <!-- Fixed Top Bar inside Modal -->
          <div class="search-modal-topbar">
            <div class="search-modal-input-row">
              <button
                type="button"
                (click)="closeTopSearch()"
                class="search-modal-back-btn"
                aria-label="ปิดหน้าต่างค้นหา">
                <lucide-icon name="chevron-left" [size]="20" [strokeWidth]="2.2" />
              </button>

              <div class="search-modal-input-wrap">
                <lucide-icon name="search" [size]="17" [strokeWidth]="2" class="search-box-icon" />
                <input
                  #homeSearchInput
                  type="text"
                  [ngModel]="searchKeyword()"
                  (ngModelChange)="searchKeyword.set($event)"
                  (keydown.enter)="focusModalSearch()"
                  placeholder="ค้นหาชื่อรายการ, หมวดหมู่, ยอดเงิน หรือ #แท็ก..."
                  class="search-input-bare"
                />
                @if (searchKeyword()) {
                  <button
                    type="button"
                    (click)="clearSearch()"
                    class="search-clear-btn"
                    aria-label="ล้างคำค้นหา">
                    <lucide-icon name="x" [size]="15" [strokeWidth]="2.2" />
                  </button>
                }
              </div>

              <button
                type="button"
                (click)="focusModalSearch()"
                class="search-modal-submit-btn">
                ค้นหา
              </button>
            </div>

            <div class="search-modal-scope-row">
              <div class="search-scope-pills" role="group" aria-label="ขอบเขตการค้นหา">
                <button
                  type="button"
                  (click)="searchScope.set('month')"
                  [class.active]="searchScope() === 'month'">
                  เดือนนี้
                </button>
                <button
                  type="button"
                  (click)="searchScope.set('all')"
                  [class.active]="searchScope() === 'all'">
                  ทั้งหมดทุกเดือน
                </button>
              </div>

              @if (searchKeyword().trim().length > 0) {
                <button
                  type="button"
                  (click)="runAiDeepSearch()"
                  [disabled]="isAiSearching()"
                  class="quick-tag-chip"
                  style="background: rgba(16,185,129,0.14); color: #059669; border-color: rgba(16,185,129,0.35); font-weight: 700;">
                  <lucide-icon name="sparkles" [size]="13" [strokeWidth]="2.2" />
                  <span>{{ isAiSearching() ? 'AI กำลังค้นหา...' : 'ค้นหาด้วย AI' }}</span>
                </button>
              }
            </div>

            @if (popularHashtags().length > 0) {
              <div class="quick-tag-chips-bar" style="padding-bottom: 2px;">
                @for (tag of popularHashtags(); track tag) {
                  <button
                    type="button"
                    (click)="selectQuickTag(tag)"
                    class="quick-tag-chip"
                    [class.active]="searchKeyword().trim().toLowerCase() === tag.toLowerCase()">
                    {{ tag }}
                  </button>
                }
              </div>
            }
          </div>

          <!-- Summary Card & Auto-Fallback Notice -->
          <div class="search-modal-summary-wrap">
            @if (modalUsedFallback()) {
              <div style="margin-bottom: 8px; padding: 6px 12px; border-radius: 10px; background: rgba(245,158,11,0.14); color: #B45309; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px;">
                <lucide-icon name="info" [size]="14" [strokeWidth]="2.2" />
                <span>แสดงผลลัพธ์จากทุกเดือน (เดือนนี้ไม่มีรายการ)</span>
              </div>
            }
            @if (searchKeyword().trim() === '' || modalSearchResults().length > 0 || matchedAppFeatures().length === 0) {
              <div class="live-search-summary-banner" style="margin-bottom: 0;">
                <div class="live-search-count">พบ <strong>{{ modalSearchSummary().count }}</strong> รายการ</div>
                <div class="live-search-totals">
                  <span class="inc">+{{ modalSearchSummary().totalIncome | number:'1.2-2' }} ฿</span>
                  <span class="exp">-{{ modalSearchSummary().totalExpense | number:'1.2-2' }} ฿</span>
                  <span
                    class="net"
                    [class.positive]="modalSearchSummary().totalIncome - modalSearchSummary().totalExpense >= 0"
                    [class.negative]="modalSearchSummary().totalIncome - modalSearchSummary().totalExpense < 0">
                    สุทธิ {{ (modalSearchSummary().totalIncome - modalSearchSummary().totalExpense) | number:'1.2-2' }} ฿
                  </span>
                </div>
              </div>
            }
          </div>

          <!-- Scrollable Results List (Universal Spotlight Layout) -->
          <div class="search-modal-results flex-1 overflow-y-auto">
            @if (aiSearchAnswer(); as aiRes) {
              <div class="emerald-card" style="margin-bottom: 12px; border-color: rgba(16,185,129,0.35); background: rgba(16,185,129,0.08);">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                  <strong style="font-size:13px;color:#059669;display:inline-flex;align-items:center;gap:5px;">
                    <lucide-icon name="sparkles" [size]="14" [strokeWidth]="2.2" />
                    <span>AI Smart Search</span>
                  </strong>
                  <button type="button" (click)="aiSearchAnswer.set(null)" style="border:none;background:transparent;color:#64748B;cursor:pointer;font-size:12px;">ปิด</button>
                </div>
                <p style="margin:0;font-size:12.5px;line-height:1.45;">{{ aiRes.summary }}</p>
              </div>
            }

            <!-- ส่วนที่ 1: ทางลัดฟีเจอร์ / เมนู & ฟีเจอร์ที่ตรงกัน -->
            @if (matchedAppFeatures().length > 0) {
              <div style="margin-bottom: 14px;">
                <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">
                  {{ searchKeyword().trim() ? 'เมนู &amp; ฟีเจอร์ที่ตรงกัน (' + matchedAppFeatures().length + ' รายการ)' : 'ทางลัดฟีเจอร์ทั้งหมดในแอป (Quick Navigation)' }}
                </div>
                <div style="display: grid; grid-template-columns: 1fr; gap: 8px;">
                  @for (feat of matchedAppFeatures(); track feat.id) {
                    <button
                      type="button"
                      (click)="runFeatureShortcut(feat)"
                      class="emerald-card"
                      style="margin-bottom: 0; padding: 11px 13px; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; text-align: left; width: 100%;">
                      <span style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                        <span class="more-hub-icon" style="width: 36px; height: 36px; flex-shrink: 0;">
                          <lucide-icon [name]="feat.icon" [size]="18" [strokeWidth]="2" />
                        </span>
                        <span style="min-width: 0;">
                          <div style="font-size: 13.5px; font-weight: 700;">{{ feat.title }}</div>
                          <div style="font-size: 11.5px; color: #64748B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">{{ feat.location }}</div>
                        </span>
                      </span>
                      <span style="font-size: 11.5px; font-weight: 700; color: #10B981; white-space: nowrap;">ไปที่หน้านี้ →</span>
                    </button>
                  }
                </div>
              </div>
            }

            <!-- ส่วนที่ 2: รายการธุรกรรมที่พบ -->
            @if (searchKeyword().trim()) {
              <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">
                รายการธุรกรรมที่พบ ({{ modalSearchResults().length }} รายการ)
              </div>
            }

            @if (modalSearchResults().length > 0) {
              <div class="statement-card">
                @for (item of modalSearchResults(); track item.transID) {
                  <div
                    class="statement-item"
                    [class.income]="item.transType === 'INCOME'"
                    [class.expense]="item.transType !== 'INCOME'"
                    (click)="closeTopSearch(); openEditSheet(item)">
                    <div class="cat-avatar" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                      <lucide-icon [name]="item.categoryName | categoryIcon:item.transType" [size]="20" [strokeWidth]="2" />
                    </div>

                    <div class="statement-body">
                      <div class="statement-title">
                        <span class="statement-title-text">
                          @for (tok of splitDescriptionTokens(item.description || item.categoryName); track $index) {
                            @if (tok.isTag) {
                              <button
                                type="button"
                                (click)="$event.stopPropagation(); selectQuickTag(tok.text)"
                                class="tx-hashtag-pill">{{ tok.text }}</button>
                            } @else {
                              <span>{{ tok.text }}</span>
                            }
                          }
                        </span>
                      </div>
                      <div class="statement-meta">
                        {{ item.categoryName }} • {{ item.paymentMethod || 'เงินสด' }} • {{ formatShortDate(item.transDate) }}
                      </div>
                    </div>

                    <div class="statement-amount" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                      {{ item.transType === 'INCOME' ? '+' : '-' }}{{ item.amount | number:'1.2-2' }} ฿
                    </div>
                  </div>
                }
              </div>
            } @else if (matchedAppFeatures().length === 0) {
              <div class="budget-empty" style="margin-top: 24px;">
                ไม่พบรายการที่ตรงกับคำค้นหา "{{ searchKeyword() }}"
              </div>
            }
          </div>
        </div>
      }

      @if (streakTip()) {
        <div class="streak-tip-banner inline-icon-row justify-center">
          <lucide-icon name="flame" [size]="15" [strokeWidth]="2" />
          <span>{{ streakTip() }}</span>
        </div>
      }

      <!-- Tab 1: หน้าหลัก (ยอดเงิน + จดด่วน AI + รายการล่าสุด) -->
      @if (activeTab() === 'home') {
        @if (isInitialLoading()) {
          <!-- Shimmer Skeleton Loading -->
          <div class="skeleton-balance-card">
            <div class="skeleton-line w-40"></div>
            <div class="skeleton-line lg w-65"></div>
            <div class="skeleton-split">
              <div class="skeleton-line w-45"></div>
              <div class="skeleton-line w-45"></div>
            </div>
          </div>

          <div class="skeleton-list">
            @for (s of [1, 2, 3, 4]; track s) {
              <div class="skeleton-statement-item">
                <div class="skeleton-circle"></div>
                <div class="skeleton-body">
                  <div class="skeleton-line w-60"></div>
                  <div class="skeleton-line sm w-40"></div>
                </div>
                <div class="skeleton-line w-20"></div>
              </div>
            }
          </div>
        } @else {
          <!-- 1.5 Data-Driven Smart Highlights (เตือนงบ, ทริค AI, สำเร็จ, คู่รัก) -->
          <div class="story-pills-row">
            <button
              type="button"
              (click)="toggleStoryAlert('alert')"
              class="story-pill-item"
              [class.active]="activeStoryKey() === 'alert'">
              <span class="story-circle orange" style="position: relative;">
                <lucide-icon name="alert-triangle" [size]="17" [strokeWidth]="2.2" />
                @if (budgetAlertItems().length > 0) {
                  <span class="notif-dot-badge" style="top:-3px;right:-4px;background:#F97316;border-color:#fff;">{{ budgetAlertItems().length }}</span>
                }
              </span>
              <span>เตือนงบ</span>
            </button>

            <button
              type="button"
              (click)="toggleStoryAlert('tip')"
              class="story-pill-item"
              [class.active]="activeStoryKey() === 'tip'">
              <span class="story-circle blue" style="position: relative;">
                <lucide-icon name="sparkles" [size]="17" [strokeWidth]="2.2" />
                @if (aiHighlightData().topCategory) {
                  <span style="position:absolute;top:-2px;right:-2px;width:9px;height:9px;border-radius:999px;background:#3B82F6;border:2px solid #fff;box-shadow:0 0 8px #3B82F6;"></span>
                }
              </span>
              <span>ทริค AI</span>
            </button>

            <button
              type="button"
              (click)="toggleStoryAlert('success')"
              class="story-pill-item"
              [class.active]="activeStoryKey() === 'success'">
              <span class="story-circle green" style="position: relative;">
                <lucide-icon name="circle-check" [size]="17" [strokeWidth]="2.2" />
                <span class="notif-dot-badge" style="top:-3px;right:-6px;background:#10B981;border-color:#fff;font-size:8.5px;padding:0 4px;">{{ streakInfo().count }} วัน</span>
              </span>
              <span>สำเร็จ</span>
            </button>

            <button
              type="button"
              (click)="toggleStoryAlert('couple')"
              class="story-pill-item"
              [class.active]="activeStoryKey() === 'couple'">
              <span class="story-circle pink" style="position: relative;">
                <lucide-icon name="heart" [size]="17" [strokeWidth]="2.2" />
                @if (coupleStatus()?.isLinked) {
                  <span class="notif-dot-badge" style="top:-3px;right:-6px;background:#EC4899;border-color:#fff;font-size:8.5px;padding:0 4px;">
                    {{ coupleHighlightSummary().netBalance === 0 ? 'ครบ' : '฿' + (coupleHighlightSummary().absNet | number:'1.0-0') }}
                  </span>
                }
              </span>
              <span>คู่รัก</span>
            </button>
          </div>

          <!-- Interactive Smart Highlight Sheet -->
          @if (activeStoryKey(); as sk) {
            <div class="sheet-backdrop" style="z-index: 1040;" (click)="activeStoryKey.set(null)">
              <div class="sheet-dialog" (click)="$event.stopPropagation()">
                <div class="sheet-handle"></div>

                @if (sk === 'alert') {
                  <div class="sheet-header">
                    <h3 class="inline-icon-row" style="color: #EA580C;">
                      <lucide-icon name="alert-triangle" [size]="18" [strokeWidth]="2.2" />
                      <span>เตือนงบประมาณเดือนนี้ ({{ budgetAlertItems().length }})</span>
                    </h3>
                    <button type="button" (click)="activeStoryKey.set(null)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
                  </div>
                  @if (budgetAlertItems().length === 0) {
                    <div class="budget-empty" style="margin-bottom: 12px;">งบประมาณทุกหมวดอยู่ในเกณฑ์ปลอดภัย (ใช้ไม่ถึง 80%)</div>
                  } @else {
                    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                      @for (b of budgetAlertItems(); track b.categoryId) {
                        <div style="padding:10px 12px;border-radius:12px;background:rgba(249,115,22,0.1);border:1px solid rgba(249,115,22,0.25);">
                          <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px;">
                            <span>{{ b.categoryName }}</span>
                            <span [style.color]="b.pct >= 100 ? '#DC2626' : '#EA580C'">{{ b.pct | number:'1.0-0' }}%</span>
                          </div>
                          <div style="font-size:12px;color:#64748B;">ใช้ไป ฿{{ b.spent | number:'1.0-0' }} / ฿{{ b.limit | number:'1.0-0' }}</div>
                        </div>
                      }
                    </div>
                  }
                  <button type="button" (click)="activeStoryKey.set(null); switchTab('budget')" class="emerald-primary-pill-btn">
                    <span>ไปปรับงบประมาณ →</span>
                  </button>
                }

                @if (sk === 'tip') {
                  <div class="sheet-header">
                    <h3 class="inline-icon-row" style="color: #2563EB;">
                      <lucide-icon name="sparkles" [size]="18" [strokeWidth]="2.2" />
                      <span>ทริค AI วิเคราะห์การเงินเดือนนี้</span>
                    </h3>
                    <button type="button" (click)="activeStoryKey.set(null)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
                    <div style="padding:10px 12px;border-radius:12px;background:rgba(59,130,246,0.08);font-size:13px;">
                      <div style="color:#64748B;font-size:11.5px;">เทียบรายจ่ายสัปดาห์นี้กับสัปดาห์ก่อน</div>
                      <strong>{{ aiHighlightData().weekComparisonText }}</strong>
                    </div>
                    <div style="padding:10px 12px;border-radius:12px;background:rgba(59,130,246,0.08);font-size:13px;">
                      <div style="color:#64748B;font-size:11.5px;">หมวดที่ใช้จ่ายสูงสุดเดือนนี้</div>
                      <strong>{{ aiHighlightData().topCategory || 'ยังไม่มีข้อมูล' }} ({{ aiHighlightData().topAmount | number:'1.0-0' }} ฿)</strong>
                    </div>
                    <div style="padding:10px 12px;border-radius:12px;background:rgba(16,185,129,0.1);font-size:13px;">
                      <div style="color:#64748B;font-size:11.5px;">งบแนะนำต่อวันจนถึงสิ้นเดือน</div>
                      <strong style="color:#059669;">฿{{ aiHighlightData().dailyRecommended | number:'1.0-0' }} / วัน</strong>
                    </div>
                  </div>
                  <button type="button" (click)="activeStoryKey.set(null); switchTab('stats')" class="emerald-primary-pill-btn">
                    <span>ดูกราฟวิเคราะห์เชิงลึก →</span>
                  </button>
                }

                @if (sk === 'success') {
                  <div class="sheet-header">
                    <h3 class="inline-icon-row" style="color: #059669;">
                      <lucide-icon name="circle-check" [size]="18" [strokeWidth]="2.2" />
                      <span>สรุปความสำเร็จของคุณ</span>
                    </h3>
                    <button type="button" (click)="activeStoryKey.set(null)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
                    <div style="padding:12px;border-radius:12px;background:rgba(16,185,129,0.1);">
                      <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:800;margin-bottom:6px;">
                        <span>Level {{ userLevel().level }} • {{ userLevel().title }}</span>
                        <span>{{ userLevel().xpInLevel }}/{{ userLevel().xpNext }} XP</span>
                      </div>
                      <div class="budget-bar-track"><div class="budget-bar-fill safe" [style.width.%]="userLevel().pct"></div></div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                      <div style="padding:10px;border-radius:12px;background:rgba(16,185,129,0.08);text-align:center;">
                        <div style="font-size:11.5px;color:#64748B;">Streak ต่อเนื่อง</div>
                        <strong style="font-size:16px;color:#059669;">{{ streakInfo().count }} วัน</strong>
                      </div>
                      <div style="padding:10px;border-radius:12px;background:rgba(16,185,129,0.08);text-align:center;">
                        <div style="font-size:11.5px;color:#64748B;">เป้าหมายที่สำเร็จ</div>
                        <strong style="font-size:16px;color:#059669;">{{ completedJarsList().length }} เป้าหมาย</strong>
                      </div>
                    </div>
                  </div>
                  <button type="button" (click)="activeStoryKey.set(null); switchTab('couple')" class="emerald-primary-pill-btn">
                    <span>ไปที่เป้าหมายออม →</span>
                  </button>
                }

                @if (sk === 'couple') {
                  <div class="sheet-header">
                    <h3 class="inline-icon-row" style="color: #DB2777;">
                      <lucide-icon name="heart" [size]="18" [strokeWidth]="2.2" />
                      <span>สถานะคู่รัก {{ coupleStatus()?.partnerUsername ? '(' + coupleStatus()!.partnerUsername + ')' : '' }}</span>
                    </h3>
                    <button type="button" (click)="activeStoryKey.set(null)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
                  </div>
                  <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
                    <div style="padding:12px;border-radius:12px;background:rgba(236,72,153,0.1);display:flex;justify-content:space-between;align-items:center;">
                      <span style="font-size:13px;">ยอดค้างเคลียร์ล่าสุด</span>
                      <strong style="font-size:16px;color:#DB2777;">
                        {{ coupleHighlightSummary().netBalance === 0 ? 'เคลียร์ครบแล้ว (฿0)' : '฿' + (coupleHighlightSummary().absNet | number:'1.2-2') }}
                      </strong>
                    </div>
                    @if (coupleHighlightIouItems().length > 0) {
                      <div style="display:flex;flex-direction:column;gap:6px;">
                        @for (it of coupleHighlightIouItems().slice(0, 3); track it.iouId) {
                          <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:8px 10px;border-radius:10px;background:rgba(15,23,42,0.04);">
                            <span>{{ it.description }}</span>
                            <strong>฿{{ it.splitAmount | number:'1.0-0' }}</strong>
                          </div>
                        }
                      </div>
                    }
                    <div style="font-size:12.5px;color:#64748B;">
                      กระปุกออมสินร่วมกัน: <strong>{{ savingJarsList().length }} กระปุก</strong> (รวม ฿{{ totalJarSavings() | number:'1.0-0' }})
                    </div>
                  </div>
                  <button type="button" (click)="activeStoryKey.set(null); switchTab('couple')" class="emerald-primary-pill-btn">
                    <span>เปิดหน้าคู่รัก &amp; เคลียร์ยอด →</span>
                  </button>
                }
              </div>
            </div>
          }

          @if (slipStatus() && !showFormSheet()) {
            <div class="slip-status inline-icon-row" [class.success]="!slipStatus()!.isError" [class.error]="slipStatus()!.isError">
              <lucide-icon [name]="slipStatus()!.isError ? 'alert-triangle' : 'circle-check'" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ slipStatus()!.message }}</span>
            </div>
          }

          <!-- Dynamic Customizable Home Dashboard Widgets -->
          @for (w of orderedDashboardWidgets(); track w.id) {
            @switch (w.id) {
              @case ('balance_summary') {
          <!-- 2. Modern Emerald Hero Balance Card -->
          <section
            #balanceCard
            class="balance-card balance-card-3d emerald-hero-card staggered-item"
            [class.impact-income]="balanceCardImpact() === 'INCOME'"
            [class.impact-expense]="balanceCardImpact() === 'EXPENSE'"
            [style.--index]="0"
            [style.transform]="'perspective(1000px) rotateX(' + cardTiltX() + 'deg) rotateY(' + cardTiltY() + 'deg)'"
            (mousemove)="onBalanceCardMouseMove($event)"
            (mouseleave)="resetBalanceCardTilt()">
            <div
              class="balance-holo-glare"
              [style.--glare-x]="cardGlareX() + '%'"
              [style.--glare-y]="cardGlareY() + '%'"
              aria-hidden="true"></div>
            <div class="balance-header-row">
              <div class="balance-caption">ยอดเงินคงเหลือสุทธิ (Net Balance)</div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button
                  type="button"
                  (click)="toggleStealthMode()"
                  class="balance-wallet-btn"
                  [title]="privacyHideAmounts() ? 'แสดงยอดเงิน' : 'ซ่อนยอดเงิน (Stealth Mode)'"
                  aria-label="ซ่อนหรือแสดงยอดเงิน">
                  <lucide-icon [name]="privacyHideAmounts() ? 'eye-off' : 'eye'" [size]="16" [strokeWidth]="2" />
                </button>
                <button
                  type="button"
                  (click)="replayLastWalletAnimation()"
                  class="balance-wallet-btn"
                  title="แตะเพื่อดูอนิเมชั่นกระเป๋าตังค์">
                  <lucide-icon name="wallet" [size]="17" [strokeWidth]="2" />
                </button>
              </div>
            </div>
            <div class="balance-main spendly-total-num">
              @if (privacyHideAmounts()) {
                ฿ ••••••
              } @else {
                ฿{{ displayedSummary().netBalance | number:'1.2-2' }}
              }
            </div>

            <div class="emerald-delta-pill" [class.negative]="monthOverMonthDelta() < 0">
              <lucide-icon [name]="monthOverMonthDelta() >= 0 ? 'arrow-up-right' : 'arrow-down-right'" [size]="13" [strokeWidth]="2.4" />
              <span>{{ monthOverMonthDelta() >= 0 ? '+' : '-' }}฿{{ (monthOverMonthDelta() >= 0 ? monthOverMonthDelta() : -monthOverMonthDelta()) | number:'1.0-0' }} จากเดือนที่แล้ว</span>
            </div>

            <div class="emerald-hero-subgrid">
              <div class="emerald-hero-subcard">
                <div class="emerald-hero-sublabel">
                  <lucide-icon name="arrow-down-left" [size]="13" [strokeWidth]="2.4" />
                  <span>รายรับรวม</span>
                </div>
                <div class="emerald-hero-subval income">{{ privacyHideAmounts() ? '+฿ •••••' : '+฿' + (displayedSummary().totalIncome | number:'1.2-2') }}</div>
              </div>
              <div class="emerald-hero-subcard">
                <div class="emerald-hero-sublabel">
                  <lucide-icon name="arrow-up-right" [size]="13" [strokeWidth]="2.4" />
                  <span>รายจ่ายรวม</span>
                </div>
                <div class="emerald-hero-subval expense">{{ privacyHideAmounts() ? '-฿ •••••' : '-฿' + (displayedSummary().totalExpense | number:'1.2-2') }}</div>
              </div>
            </div>
          </section>
              }
              @case ('weekly_chart') {

          <!-- 2.1 Weekly / Monthly Financial Summary Bar Chart Card -->
          <section class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">สรุปการเงินสัปดาห์นี้ (7 วัน)</span>
              <span class="emerald-total-pill">รวม ฿{{ weeklyBarTotal() | number:'1.0-0' }}</span>
            </div>

            <div class="emerald-bar-chart" aria-label="กราฟรายจ่าย 7 วัน">
              @for (day of weeklyBarData(); track day.label) {
                <div class="emerald-bar-col" [title]="day.label + ': ฿' + (day.amount | number:'1.0-0')">
                  <div class="emerald-bar-track">
                    <div class="emerald-bar-fill" [class.today]="day.isToday" [style.height.%]="day.pct"></div>
                  </div>
                  <span class="emerald-bar-label" [class.today]="day.isToday">{{ day.label }}</span>
                </div>
              }
            </div>

            <button type="button" (click)="openAddSheet()" class="emerald-primary-pill-btn">
              <lucide-icon name="plus" [size]="18" [strokeWidth]="2.4" />
              <span>เพิ่มรายการ</span>
            </button>
          </section>

          <!-- 2.2 Segmented Period Switch: This Week / This Month -->
          <div class="period-segmented-pill" role="group" aria-label="ช่วงเวลา">
            <button
              type="button"
              (click)="homePeriod.set('week')"
              [class.active]="homePeriod() === 'week'">
              สัปดาห์นี้ (This Week)
            </button>
            <button
              type="button"
              (click)="homePeriod.set('month')"
              [class.active]="homePeriod() === 'month'">
              เดือนนี้ (This Month)
            </button>
          </div>

          <!-- 2.3 Spending Limit Semi-Circle Gauge -->
          <section class="spending-gauge-card">
            <div class="spending-gauge-head">
              <span class="spending-gauge-title">Spending Limit ({{ homePeriod() === 'week' ? 'สัปดาห์นี้' : 'เดือนนี้' }})</span>
              <span class="spending-gauge-badge" [ngClass]="spendingGauge().tone">
                {{ spendingGauge().hasBudget ? 'อ้างอิงงบที่ตั้ง' : 'เทียบรายรับ' }}
              </span>
            </div>

            <div class="spending-gauge-wrap">
              <svg viewBox="0 0 220 124" class="spending-gauge-svg" aria-hidden="true">
                <path
                  d="M 24 108 A 86 86 0 0 1 196 108"
                  fill="none"
                  class="gauge-track-arc"
                  stroke-width="16"
                  stroke-linecap="round" />
                <path
                  d="M 24 108 A 86 86 0 0 1 196 108"
                  fill="none"
                  [attr.stroke]="spendingGauge().color"
                  stroke-width="16"
                  stroke-linecap="round"
                  [attr.stroke-dasharray]="spendingGauge().arcLen"
                  [attr.stroke-dashoffset]="spendingGauge().dashOffset"
                  class="gauge-fill-arc" />
              </svg>
              <div class="spending-gauge-center">
                <strong [style.color]="spendingGauge().color">{{ spendingGauge().pct | number:'1.0-0' }}%</strong>
                <span>ใช้ไปแล้ว</span>
              </div>
            </div>

            <div class="spending-gauge-footer">
              ใช้ไป <strong>{{ spendingGauge().spent | number:'1.0-0' }} ฿</strong> /
              {{ spendingGauge().limit | number:'1.0-0' }} ฿
            </div>
          </section>

          @if (activeTrips().length > 0) {
            <button type="button" (click)="openActiveTripLedger()" class="home-trip-shortcut">
              <div class="home-trip-left">
                <lucide-icon name="plane" [size]="16" [strokeWidth]="2.2" />
                <span>ทริปที่กำลังเปิด: <strong>{{ activeTrips()[0].name }}</strong></span>
              </div>
              <span class="home-trip-cta">เปิดสมุดทริป</span>
            </button>
          }

          <!-- 3. แถบแคปซูลจดด่วนด้วย AI + สแกนสลิป -->
          <section class="ai-quick-card ai-capsule-card" [class.ai-thinking]="isParsingText()">
            <div class="ai-capsule-head">
              <div class="ai-quick-label inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="sparkles" [size]="14" [strokeWidth]="2" />
                <span>พิมพ์จดด่วนด้วย AI</span>
              </div>
              <label class="ai-slip-capsule-btn inline-icon-row" [class.disabled]="isParsingSlip()">
                <lucide-icon [name]="isParsingSlip() ? 'refresh-cw' : 'scan-line'" [size]="13" [strokeWidth]="2.2" [class.spinning]="isParsingSlip()" />
                <span>{{ isParsingSlip() ? 'กำลังอ่าน...' : 'สแกนสลิป' }}</span>
                <input
                  type="file"
                  accept="image/*"
                  (change)="onSlipSelected($event)"
                  [disabled]="isParsingSlip()"
                  style="display: none;"
                />
              </label>
            </div>
            <div class="ai-quick-row">
              <div class="ai-quick-input-wrap">
                <input
                  type="text"
                  [ngModel]="quickAiText()"
                  (ngModelChange)="quickAiText.set($event)"
                  (keydown.enter)="submitQuickAiText()"
                  [disabled]="isParsingText()"
                  placeholder="เช่น ข้าวมันไก่ 50 เงินสด..."
                  class="ai-quick-input"
                />
                @if (isParsingText()) {
                  <span class="ai-shimmer-overlay" aria-hidden="true"></span>
                }
              </div>
              <button
                type="button"
                (click)="toggleVoiceInput()"
                [disabled]="isParsingText()"
                class="ai-voice-btn"
                [class.listening]="isListeningVoice()"
                [title]="isListeningVoice() ? 'แตะเพื่อหยุดพูดและวิเคราะห์' : 'พูดใส่ไมค์เพื่อจดด้วย AI'"
                aria-label="พูดใส่ไมโครโฟน">
                <lucide-icon name="mic" [size]="17" [strokeWidth]="2.2" />
              </button>
              <button
                type="button"
                (click)="submitQuickAiText()"
                [disabled]="isParsingText() || !quickAiText().trim()"
                class="ai-quick-btn inline-icon-row">
                <lucide-icon [name]="isParsingText() ? 'refresh-cw' : 'sparkles'" [size]="15" [strokeWidth]="2" [class.spinning]="isParsingText()" />
                <span>{{ isParsingText() ? 'กำลังวิเคราะห์...' : 'วิเคราะห์' }}</span>
              </button>
            </div>
            @if (isListeningVoice()) {
              <div class="voice-waveform-panel">
                <div class="voice-bars" aria-hidden="true">
                  @for (lvl of voiceLevels(); track $index) {
                    <span class="voice-bar" [style.height.%]="lvl"></span>
                  }
                </div>
                <div class="voice-live-text">
                  {{ voiceTranscript() || 'กำลังฟัง... ลองพูด เช่น "กินชาบู 690 บาท หาร 2"' }}
                </div>
              </div>
            }
            @if (isParsingText()) {
              <div class="ai-thinking-status inline-icon-row">
                <lucide-icon name="sparkles" [size]="13" [strokeWidth]="2" />
                <span>AI กำลังแยกหมวดหมู่และยอดเงิน...</span>
              </div>
            }
          </section>
              }
              @case ('quick_intel') {
                <section class="emerald-card" (click)="switchTab('more'); moreView.set('intelligence')" style="cursor:pointer;">
                  <div class="emerald-card-header" style="margin-bottom:0;">
                    <span class="emerald-card-title inline-icon-row">
                      <lucide-icon name="sparkles" [size]="16" [strokeWidth]="2.2" />
                      <span>Spendly AI &amp; พยากรณ์เงินสด</span>
                    </span>
                    <span class="emerald-see-all-btn">เปิดศูนย์ AI →</span>
                  </div>
                </section>
                <section class="emerald-card" (click)="openSpendlyWorld()" style="cursor:pointer;background:linear-gradient(135deg,rgba(6,40,37,0.92),rgba(13,74,66,0.9));border-color:rgba(16,185,129,0.45);">
                  <div class="emerald-card-header" style="margin-bottom:0;">
                    <span class="emerald-card-title inline-icon-row" style="color:#ECFDF5;">
                      <span>🏝️</span>
                      <span>Spendly World — เกาะมรกต &amp; ภารกิจ</span>
                    </span>
                    <span class="emerald-see-all-btn" style="color:#6EE7B7;">เปิดโลก →</span>
                  </div>
                </section>
              }
              @case ('upcoming_bills') {
                <section class="emerald-card" (click)="switchTab('more'); moreView.set('bills')" style="cursor:pointer;">
                  <div class="emerald-card-header" style="margin-bottom:0;">
                    <span class="emerald-card-title inline-icon-row">
                      <lucide-icon name="bell" [size]="16" [strokeWidth]="2.2" />
                      <span>บิล &amp; ค่าสมาชิกใกล้ถึงกำหนด</span>
                    </span>
                    <span class="emerald-total-pill">{{ upcomingRecurring().length + upcomingSubscriptions().length }} รายการ</span>
                  </div>
                </section>
              }
              @case ('recent_transactions') {

          <!-- ช่องค้นหา + ปุ่มตัวกรองแบบพับได้ -->
          @if (transactions().length === 0) {
            <section class="welcome-empty-card">
              <div class="welcome-icon-badge">
                <lucide-icon name="sparkles" [size]="28" [strokeWidth]="2" />
              </div>
              <h3 class="welcome-title">ยินดีต้อนรับสู่ Expense Tracker!</h3>
              <p class="welcome-subtitle">
                เริ่มต้นบันทึกรายรับ-รายจ่ายรายการแรกของคุณได้ง่ายๆ เพียงสแกนสลิปหรือตั้งงบประมาณเดือนนี้
              </p>
              <div class="welcome-actions">
                <label class="btn btn-primary inline-icon-row justify-center" [class.disabled]="isParsingSlip()">
                  <lucide-icon name="scan-line" [size]="17" [strokeWidth]="2" />
                  <span>{{ isParsingSlip() ? 'กำลังอ่านสลิป...' : 'สแกนสลิปใบแรก' }}</span>
                  <input
                    type="file"
                    accept="image/*"
                    (change)="onSlipSelected($event)"
                    [disabled]="isParsingSlip()"
                    style="display: none;"
                  />
                </label>
                <button type="button" (click)="switchTab('budget')" class="btn btn-secondary inline-icon-row justify-center">
                  <lucide-icon name="target" [size]="17" [strokeWidth]="2" />
                  <span>ตั้งงบประมาณเดือนนี้</span>
                </button>
              </div>
            </section>
          } @else {
        <!-- ส่วนหัวรายการล่าสุด + ปุ่มดูทั้งหมด -->
        <div class="emerald-card-header" style="margin-top: 8px; margin-bottom: 10px;">
          <span class="emerald-card-title">รายการล่าสุด</span>
          <button type="button" (click)="openAllTransactionsModal()" class="emerald-see-all-btn">
            <span>ดูทั้งหมด</span>
            <lucide-icon name="chevron-right" [size]="15" [strokeWidth]="2.2" />
          </button>
        </div>

        <!-- แถบเลือกประเภท (ทั้งหมด / รายรับ / รายจ่าย) + ปุ่มตัวกรอง -->
        <div class="feed-toolbar-row">
          <div class="type-pill-group">
            <span class="type-pill-slider" [style.transform]="typeSliderTransform()"></span>
            <button
              type="button"
              (click)="setFilterTransType('ALL')"
              class="type-pill"
              [class.active]="filterTransType() === 'ALL'">
              ทั้งหมด
            </button>
            <button
              type="button"
              (click)="setFilterTransType('INCOME')"
              class="type-pill income"
              [class.active]="filterTransType() === 'INCOME'">
              รายรับ
            </button>
            <button
              type="button"
              (click)="setFilterTransType('EXPENSE')"
              class="type-pill expense"
              [class.active]="filterTransType() === 'EXPENSE'">
              รายจ่าย
            </button>
          </div>

          <div class="feed-action-btns">
            <button
              type="button"
              (click)="showFilters.set(!showFilters())"
              class="filter-toggle-btn inline-icon-row"
              [class.active]="showFilters() || hasActiveFilters()">
              <lucide-icon name="sliders-horizontal" [size]="15" [strokeWidth]="2" />
              <span>ตัวกรอง</span>
              @if (hasActiveFilters()) {
                <span class="filter-dot" title="กำลังใช้ตัวกรอง"></span>
              }
            </button>
            <button
              type="button"
              (click)="showSplitBillModal.set(true)"
              class="btn-export-csv btn-split-bill inline-icon-row"
              title="ตัวช่วยหารบิลค่าใช้จ่าย">
              <lucide-icon name="receipt" [size]="15" [strokeWidth]="2" style="color: #10B981;" />
              <span>หารบิล</span>
            </button>

            <button
              type="button"
              (click)="exportToCsv()"
              [disabled]="filteredTransactions().length === 0"
              class="btn-export-csv inline-icon-row"
              title="ส่งออกรายการที่แสดงอยู่เป็นไฟล์ CSV">
              <lucide-icon name="download" [size]="15" [strokeWidth]="2" />
              <span>ส่งออก CSV</span>
            </button>
          </div>
        </div>

        @if (showFilters()) {
          <div class="filter-drawer">
            <select [ngModel]="filterCategoryId()" (ngModelChange)="filterCategoryId.set($event); bumpListAnim()" class="form-control">
              <option [ngValue]="null">-- ทุกหมวดหมู่ --</option>
              @for (cat of categories(); track cat.categoryID) {
                <option [ngValue]="cat.categoryID">
                  {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
                </option>
              }
            </select>

            <select [ngModel]="filterPaymentMethod()" (ngModelChange)="filterPaymentMethod.set($event); bumpListAnim()" class="form-control">
              <option value="">-- ทุกช่องทางจ่าย --</option>
              <option value="เงินสด">เงินสด</option>
              <option value="โอนจ่าย">โอนจ่าย</option>
              <option value="บัตรเครดิต">บัตรเครดิต</option>
            </select>

            <div>
              <app-thai-calendar-picker
                mode="range"
                [startDate]="filterStartDate()"
                [endDate]="filterEndDate()"
                [allowClear]="true"
                placeholder="เลือกช่วงวันที่ (ตั้งแต่ - ถึง)"
                (startDateChange)="filterStartDate.set($event); bumpListAnim()"
                (endDateChange)="filterEndDate.set($event); bumpListAnim()" />
            </div>

            @if (hasActiveFilters()) {
              <button (click)="clearFilter()" class="btn btn-secondary">
                ล้างตัวกรองทั้งหมด
              </button>
            }
          </div>
        }

        <!-- การ์ดสรุปยอดเฉพาะรายการที่กำลังกรองอยู่ -->
        <div class="filtered-summary-card">
          <div class="filtered-summary-count">
            พบ <strong>{{ filteredSummary().count }}</strong> รายการ
            @if (hasActiveFilters()) {
              <span class="filtered-badge">กำลังกรอง</span>
            }
          </div>
          <div class="filtered-summary-amounts">
            <span class="fs-income">รับ +{{ filteredSummary().totalIncome | number:'1.2-2' }} ฿</span>
            <span class="fs-sep">|</span>
            <span class="fs-expense">จ่าย -{{ filteredSummary().totalExpense | number:'1.2-2' }} ฿</span>
          </div>
        </div>

        <!-- Clean Transaction Feed (ปัดซ้ายเพื่อแก้ไข/ลบ หรือแตะเพื่อดู/แก้ไข) -->
        <div class="statement-card">
          @for (item of visibleTransactions(); track item.transID + '-' + listAnimGen()) {
            <div
              class="swipe-row-wrap transaction-item-wrapper"
              [style.--index]="$index"
              [class.exiting]="exitingItemId() === item.transID">
              @if (canSwipeRight(item)) {
                <div class="swipe-left-action" [class.visible]="isSwipeRightVisible(item.transID)">
                  <button
                    type="button"
                    (click)="closeSwipe(); quickSplitFromSwipe(item)"
                    class="swipe-action-btn split">
                    <lucide-icon name="users" [size]="16" [strokeWidth]="2" />
                    <span>หาร 2 กับแฟน</span>
                  </button>
                </div>
              }

              <div class="swipe-actions-behind" [class.visible]="isSwipeActionsVisible(item.transID)">
                <button
                  type="button"
                  (click)="closeSwipe(); openEditSheet(item)"
                  class="swipe-action-btn edit">
                  <lucide-icon name="pencil" [size]="16" [strokeWidth]="2" />
                  <span>แก้ไข</span>
                </button>
                <button
                  type="button"
                  (click)="closeSwipe(); openDeleteModal(item)"
                  class="swipe-action-btn delete">
                  <lucide-icon name="trash-2" [size]="16" [strokeWidth]="2" />
                  <span>ลบ</span>
                </button>
              </div>

              <div
                class="statement-item"
                [style.transform]="getSwipeTransform(item.transID)"
                [class.swiping]="swipingItemId() === item.transID"
                [class.income]="item.transType === 'INCOME'"
                [class.expense]="item.transType !== 'INCOME'"
                [class.new-highlight]="$first && newestHighlightType() !== null"
                (touchstart)="onRowTouchStart($event, item)"
                (touchmove)="onRowTouchMove($event, item)"
                (touchend)="onRowTouchEnd(item)"
                (click)="onRowClick(item)">
                <div class="cat-avatar" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                  <lucide-icon [name]="item.categoryName | categoryIcon:item.transType" [size]="20" [strokeWidth]="2" />
                </div>

                <div class="statement-body">
                  <div class="statement-title">
                    <span class="statement-title-text">
                      @for (tok of splitDescriptionTokens(item.description || item.categoryName); track $index) {
                        @if (tok.isTag) {
                          <button
                            type="button"
                            (click)="$event.stopPropagation(); selectQuickTag(tok.text)"
                            class="tx-hashtag-pill">{{ tok.text }}</button>
                        } @else {
                          <span>{{ tok.text }}</span>
                        }
                      }
                    </span>
                    @if (item.imageUrl) {
                      <lucide-icon name="image" [size]="14" [strokeWidth]="2" class="attach-icon" title="มีรูปแนบ" />
                    }
                  </div>
                  <div class="statement-meta">
                    {{ item.categoryName }} • {{ item.paymentMethod || 'เงินสด' }} • {{ formatShortDate(item.transDate) }}
                  </div>
                </div>

                <div class="statement-amount" [class.income]="item.transType === 'INCOME'" [class.expense]="item.transType !== 'INCOME'">
                  {{ item.transType === 'INCOME' ? '+' : '-' }}{{ item.amount | number:'1.2-2' }} ฿
                </div>
              </div>
            </div>
          } @empty {
            <div class="statement-empty">
              ไม่พบรายการที่ตรงกับเงื่อนไข — กดปุ่ม <strong>+</strong> ด้านล่างเพื่อเริ่มต้นจดรายการ
            </div>
          }
        </div>

        @if (remainingCount() > 0 || canCollapse()) {
          <div class="list-expand-actions">
            @if (remainingCount() > 0) {
              <button type="button" (click)="showMore()" class="btn-list-toggle inline-icon-row justify-center">
                <lucide-icon name="chevron-down" [size]="16" [strokeWidth]="2" />
                <span>ดูเพิ่มเติม (อีก {{ remainingCount() }} รายการ)</span>
              </button>
            }
            @if (canCollapse()) {
              <button type="button" (click)="collapseList()" class="btn-list-toggle subtle inline-icon-row justify-center">
                <lucide-icon name="chevron-up" [size]="16" [strokeWidth]="2" />
                <span>ย่อรายการ</span>
              </button>
            }
          </div>
        }
          }
        }
              }
            }
          }
      }

      <!-- Tab 2: สถิติ & กราฟ -->
      @if (activeTab() === 'stats') {
        <app-stats-charts #statsComp
          [transactions]="transactions()"
          [categories]="categories()"
          [streakCount]="streakInfo().count"
          (requestAddForDate)="openAddSheetForDate($event)"
          (requestEditTx)="openEditSheet($event)"
          (requestDeleteTx)="openDeleteModal($event)" />
      }

      <!-- Tab 3: งบประมาณรายเดือน (Direct route fallback) -->
      @if (activeTab() === 'budget') {
        <app-budget-tracker #budgetTracker [transactions]="transactions()" [categories]="categories()" />
      }

      <!-- Tab 4: คู่รัก & ออมเงิน -->
      @if (activeTab() === 'couple') {
        <app-couple
          #coupleComp
          [initialMode]="coupleInitialMode()"
          (statusChanged)="coupleStatus.set($event)"
          (balanceChanged)="loadData(); loadSummary()"
          (activeTripsChanged)="activeTrips.set($event)" />
      }

      <!-- Tab 5: อื่นๆ (รวมศูนย์ตั้งค่าบัญชี, งบประมาณ, ทริป, คู่รัก, สำรองข้อมูล & ถังขยะ) -->
      @if (activeTab() === 'more') {
        @if (moreView() === 'menu') {
          <!-- ส่วนบนสุด: การ์ดโปรไฟล์ & ปุ่มสลับ Light/Dark Mode -->
          <div class="settings-profile-hero" style="justify-content: space-between;">
            <div style="display:flex;align-items:center;gap:14px;min-width:0;flex:1;">
              <button
                type="button"
                (click)="openSecurityView()"
                class="settings-avatar-lg"
                style="padding: 0; overflow: hidden; cursor: pointer; flex-shrink: 0;"
                aria-label="เปลี่ยนรูปโปรไฟล์">
                @if (authService.currentAvatarUrl(); as av) {
                  <img [src]="av" alt="โปรไฟล์" style="width:100%;height:100%;object-fit:cover;border-radius:14px;" />
                } @else {
                  <span>{{ (authService.currentUsername() || 'U').slice(0, 2).toUpperCase() }}</span>
                }
              </button>
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 17px; font-weight: 800;">{{ authService.displayLabel() }}</div>
                <div style="font-size: 12px; color: #A7F3D0; margin-top: 2px;">Level {{ userLevel().level }} • {{ userLevel().xpInLevel }}/{{ userLevel().xpNext }} XP</div>
                <div class="spendly-xp-track" style="margin-top: 6px; max-width: 150px;" aria-hidden="true">
                  <div class="spendly-xp-fill" [style.width.%]="userLevel().pct"></div>
                </div>
              </div>
            </div>

            <button
              type="button"
              (click)="toggleDarkMode($event)"
              class="theme-toggle-btn"
              style="width:auto;padding:7px 11px;border-radius:999px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.2);color:#ECFDF5;display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;cursor:pointer;flex-shrink:0;">
              <lucide-icon [name]="isDarkMode() ? 'sun' : 'moon'" [size]="15" [strokeWidth]="2.2" />
              <span>{{ isDarkMode() ? 'Light' : 'Dark' }}</span>
            </button>
          </div>

          <!-- SPENDLY WORLD In-App Entry Card -->
          <button
            type="button"
            (click)="openSpendlyWorld()"
            style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0 14px;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#062825 0%,#0D4A42 60%,#10B981 140%);border:1px solid rgba(16,185,129,0.45);color:#ECFDF5;text-align:left;cursor:pointer;box-shadow:0 10px 24px -10px rgba(16,185,129,0.45);">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <div style="width:42px;height:42px;border-radius:14px;background:rgba(16,185,129,0.22);border:1px solid rgba(167,243,208,0.35);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;">🏝️</div>
              <div style="min-width:0;">
                <div style="font-size:14.5px;font-weight:800;letter-spacing:-0.01em;">SPENDLY WORLD</div>
                <div style="font-size:11.5px;color:#A7F3D0;margin-top:2px;">เกาะมรกต • ภารกิจ • คู่หู • สมุดสะสม</div>
              </div>
            </div>
            <span style="padding:6px 11px;border-radius:999px;background:#10B981;color:#062825;font-size:11px;font-weight:800;flex-shrink:0;">เปิดโลก →</span>
          </button>

          <!-- หมวดที่ 1: เครื่องมือหลัก (ฟีเจอร์แยกหน้า) -->
          <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">เครื่องมือหลัก</div>
          <div class="more-hub-grid">
            <button type="button" (click)="moreView.set('budget')" class="more-hub-card">
              <div class="more-hub-icon">
                <lucide-icon name="target" [size]="20" [strokeWidth]="2" />
              </div>
              <div class="more-hub-title">งบประมาณ (Budgets)</div>
              <div class="more-hub-sub">เกจครึ่งวงกลม & รายการย่อย</div>
            </button>

            <button type="button" (click)="moreView.set('trip')" class="more-hub-card">
              <div class="more-hub-icon">
                <lucide-icon name="plane" [size]="20" [strokeWidth]="2" />
              </div>
              <div class="more-hub-title">ทริป & อีเวนต์</div>
              <div class="more-hub-sub">{{ activeTrips().length > 0 ? activeTrips().length + ' ทริปกำลังเปิด' : 'สมุดบัญชีทริป' }}</div>
            </button>
          </div>

          <!-- หมวดที่ 2: การตั้งค่าบัญชี คู่รัก และการเงิน -->
          <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">การตั้งค่าบัญชี คู่รัก และการเงิน</div>
          <div class="settings-menu-list">
            <button type="button" (click)="moreView.set('pairing')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="heart" [size]="17" [strokeWidth]="2" /></span>
                <span>ผูกบัญชีคู่รัก / รหัสเชื่อมต่อแฟน</span>
              </span>
              <span style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:#10B981;font-weight:700;">
                <span>{{ coupleStatus()?.isLinked ? coupleStatus()!.partnerUsername : 'ยังไม่ผูก' }}</span>
                <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
              </span>
            </button>
            <button type="button" (click)="openPromptPayModal()" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="qr-code" [size]="17" [strokeWidth]="2" /></span>
                <span>พร้อมเพย์ / PromptPay</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('wallets')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="wallet" [size]="17" [strokeWidth]="2" /></span>
                <span>จัดการหมวดหมู่ & บัญชีกระเป๋าเงิน</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('recurring')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="repeat" [size]="17" [strokeWidth]="2" /></span>
                <span>รายการประจำอัตโนมัติ (Recurring)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('subscriptions')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="credit-card" [size]="17" [strokeWidth]="2" /></span>
                <span>ติดตามค่าสมาชิก (Subscriptions)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('reconciliation')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="check-circle-2" [size]="17" [strokeWidth]="2" /></span>
                <span>กระทบยอดบัญชี (Reconciliation)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('intelligence')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="sparkles" [size]="17" [strokeWidth]="2" /></span>
                <span>ศูนย์ AI &amp; พยากรณ์กระแสเงินสด</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('bills')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="bell" [size]="17" [strokeWidth]="2" /></span>
                <span>ศูนย์แจ้งเตือนบิล (Bill Reminders)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('rules')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="zap" [size]="17" [strokeWidth]="2" /></span>
                <span>กฎคำแนะนำอัตโนมัติ (Automation Rules)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('vault')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="shield-check" [size]="17" [strokeWidth]="2" /></span>
                <span>คลังใบเสร็จ &amp; ประกันสินค้า (Private Vault)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('dashboard-layout')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="layers" [size]="17" [strokeWidth]="2" /></span>
                <span>ปรับแต่งหน้าหลัก (Customize Dashboard)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('currency')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="coins" [size]="17" [strokeWidth]="2" /></span>
                <span>กระเป๋าหลายสกุลเงิน (Multi-Currency)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('milestones')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="award" [size]="17" [strokeWidth]="2" /></span>
                <span>เส้นทางความสำเร็จ (Milestones Timeline)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('audit')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="file-text" [size]="17" [strokeWidth]="2" /></span>
                <span>ประวัติกิจกรรม (Activity &amp; Audit Log)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('health')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="heart-pulse" [size]="17" [strokeWidth]="2" /></span>
                <span>สุขภาพระบบ (System Health Center)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
          </div>

          <!-- หมวดที่ 3: สำรองข้อมูล ส่งออกไฟล์ และถังขยะ -->
          <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">สำรองข้อมูล ส่งออกไฟล์ และถังขยะ</div>
          <div class="settings-menu-list">
            <button type="button" (click)="openIndexedDbBackupView()" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="database" [size]="17" [strokeWidth]="2" /></span>
                <span>สำรองข้อมูลลงเครื่อง & กู้คืน (IndexedDB)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('sync')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="refresh-cw" [size]="17" [strokeWidth]="2" /></span>
                <span>ตรวจสอบการซิงก์ & กู้คืน JSON (Sync Monitor)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="showBackupModal.set(true)" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="download" [size]="17" [strokeWidth]="2" /></span>
                <span>ส่งออกไฟล์ข้อมูล (Export CSV / JSON)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="openTrashModal()" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="trash-2" [size]="17" [strokeWidth]="2" /></span>
                <span>ถังขยะ (กู้คืนรายการที่ลบใน 1 ชม.)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="showNotifSettingsModal.set(true)" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="bell" [size]="17" [strokeWidth]="2" /></span>
                <span>ตั้งค่าการแจ้งเตือน (Notification Preferences)</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
          </div>

          <!-- ส่วนล่างสุด: ข้อมูลแอป & ออกจากระบบ -->
          <div style="font-size: 12px; font-weight: 700; color: #64748B; margin: 4px 2px 8px;">ข้อมูลบัญชีและระบบ</div>
          <div class="settings-menu-list">
            <button type="button" (click)="openSecurityView()" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="shield-check" [size]="17" [strokeWidth]="2" /></span>
                <span>บัญชีและความปลอดภัย</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="moreView.set('privacy')" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="lock" [size]="17" [strokeWidth]="2" /></span>
                <span>ความเป็นส่วนตัว</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
            <button type="button" (click)="openAboutDiagnostics()" class="settings-menu-row">
              <span class="settings-menu-left">
                <span class="settings-menu-icon"><lucide-icon name="info" [size]="17" [strokeWidth]="2" /></span>
                <span>เกี่ยวกับแอป (v2.0 • {{ signalrService.connected() ? 'เชื่อมต่อเซิร์ฟเวอร์ปกติ' : 'โหมดมาตรฐาน' }})</span>
              </span>
              <lucide-icon name="chevron-right" [size]="16" [strokeWidth]="2" />
            </button>
          </div>

          <button type="button" (click)="logout()" class="settings-logout-btn">
            <lucide-icon name="log-out" [size]="17" [strokeWidth]="2.2" />
            <span>ออกจากระบบ (Logout)</span>
          </button>
        }

        @if (moreView() === 'recurring') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">รายการประจำ (Recurring)</span>
          </div>
          @defer (when moreView() === 'recurring') {
            <app-recurring-transactions
              [categories]="categories()"
              (transactionsChanged)="loadData(); loadSummary()"
              (upcomingChanged)="upcomingRecurring.set($event)" />
          }
        }

        @if (moreView() === 'subscriptions') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">ติดตามค่าสมาชิก (Subscriptions)</span>
          </div>
          @defer (when moreView() === 'subscriptions') {
            <app-subscription-tracker
              [categories]="categories()"
              (upcomingChanged)="upcomingSubscriptions.set($event)" />
          }
        }

        @if (moreView() === 'reconciliation') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">กระทบยอดบัญชี (Reconciliation)</span>
          </div>
          @defer (when moreView() === 'reconciliation') {
            <app-reconciliation
              [transactions]="transactions()"
              (transactionsChanged)="loadData(); loadSummary()" />
          }
        }

        @if (moreView() === 'sync') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">Sync &amp; Backup Monitor</span>
          </div>
          @defer (when moreView() === 'sync') {
            <app-sync-monitor
              [transactions]="transactions()"
              (transactionsChanged)="loadData(); loadSummary()" />
          }
        }

        @if (moreView() === 'world') {
          <div class="subpage-back-bar" style="padding-top: 6px; margin-bottom: 10px;">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">Spendly World</span>
          </div>
          @defer (when moreView() === 'world') {
            <app-world-shell [embedded]="true" (exitWorld)="moreView.set('menu')" />
          }
        }

        @if (moreView() === 'intelligence') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">Spendly Intelligence Center</span>
          </div>
          @defer (when moreView() === 'intelligence') {
            <app-intelligence-center [categories]="categories()" />
          }
        }

        @if (moreView() === 'bills') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">ศูนย์แจ้งเตือนบิล</span>
          </div>
          @defer (when moreView() === 'bills') {
            <app-bill-reminders [categories]="categories()" (transactionsChanged)="loadData(); loadSummary()" />
          }
        }

        @if (moreView() === 'rules') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">กฎคำแนะนำอัตโนมัติ</span>
          </div>
          @defer (when moreView() === 'rules') {
            <app-automation-rules [categories]="categories()" />
          }
        }

        @if (moreView() === 'vault') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">คลังใบเสร็จ &amp; ประกันสินค้า</span>
          </div>
          @defer (when moreView() === 'vault') {
            <app-receipt-vault />
          }
        }

        @if (moreView() === 'dashboard-layout') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">ปรับแต่งหน้าหลัก</span>
          </div>
          @defer (when moreView() === 'dashboard-layout') {
            <app-dashboard-customizer
              [widgets]="dashboardWidgets()"
              (layoutUpdated)="dashboardWidgets.set($event)" />
          }
        }

        @if (moreView() === 'currency') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">กระเป๋าหลายสกุลเงิน</span>
          </div>
          @defer (when moreView() === 'currency') {
            <app-multi-currency />
          }
        }

        @if (moreView() === 'milestones') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">เส้นทางความสำเร็จ (Milestones)</span>
          </div>
          @defer (when moreView() === 'milestones') {
            <app-milestones />
          }
        }

        @if (moreView() === 'audit') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">ประวัติกิจกรรม (Audit Log)</span>
          </div>
          @defer (when moreView() === 'audit') {
            <app-activity-log />
          }
        }

        @if (moreView() === 'health') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">สุขภาพระบบ (System Health)</span>
          </div>
          @defer (when moreView() === 'health') {
            <app-system-health [transactions]="transactions()" />
          }
        }

        @if (moreView() === 'budget') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">งบประมาณรายเดือน</span>
          </div>
          <app-budget-tracker #budgetTracker [transactions]="transactions()" [categories]="categories()" />
        }

        @if (moreView() === 'trip') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-total-pill">โหมดทริป & อีเวนต์</span>
          </div>
          <app-couple
            [initialMode]="'trip'"
            (statusChanged)="coupleStatus.set($event)"
            (balanceChanged)="loadData(); loadSummary()"
            (activeTripsChanged)="activeTrips.set($event)" />
        }

        @if (moreView() === 'pairing') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">ผูกบัญชีคู่รัก (Couple Pairing)</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            @if (coupleStatus()?.isLinked) {
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
                <div class="notif-icon-circle green"><lucide-icon name="heart" [size]="18" [strokeWidth]="2.2" /></div>
                <div>
                  <div style="font-size:15px;font-weight:800;">เชื่อมต่อกับ {{ coupleStatus()!.partnerUsername }} แล้ว</div>
                  <div style="font-size:12px;color:#64748B;">พร้อมใช้งานหาร 2, ตู้เซฟร่วมกัน และ QR เคลียร์ยอด</div>
                </div>
              </div>
              <button type="button" (click)="switchTab('couple')" class="emerald-primary-pill-btn">
                <span>ไปที่หน้าคู่รัก &amp; ออม</span>
              </button>
              <button type="button" (click)="showUnlinkConfirmModal.set(true)" class="settings-logout-btn" style="margin-top: 10px;">
                <span>ยกเลิกการเชื่อมต่อคู่รัก</span>
              </button>
            } @else {
              <div style="margin-bottom:14px;">
                <div style="font-size:12.5px;color:#64748B;margin-bottom:6px;">รหัสเชิญของคุณ (ส่งให้แฟนกรอก)</div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(16,185,129,0.1);border:1px dashed #10B981;">
                  <strong style="font-size:20px;letter-spacing:0.12em;color:#059669;">{{ coupleStatus()?.inviteCode || '------' }}</strong>
                  <button type="button" (click)="copyInviteCode()" class="subpage-back-btn" style="padding:6px 12px;">
                    <lucide-icon name="copy" [size]="14" [strokeWidth]="2" />
                    <span>คัดลอก</span>
                  </button>
                </div>
              </div>

              <div class="sheet-field">
                <label class="inline-icon-row">
                  <lucide-icon name="link-2" [size]="14" [strokeWidth]="2" />
                  <span>หรือกรอกรหัสเชิญของแฟนเพื่อเชื่อมต่อ</span>
                </label>
                <div style="display:flex;gap:8px;">
                  <input type="text" [(ngModel)]="partnerInviteInput" placeholder="เช่น AB12CD" class="form-control" style="text-transform:uppercase;" />
                  <button type="button" (click)="joinCoupleFromMore()" [disabled]="isJoiningCouple()" class="emerald-primary-pill-btn" style="width:auto;padding:0 18px;">
                    {{ isJoiningCouple() ? 'กำลังผูก...' : 'เชื่อมต่อ' }}
                  </button>
                </div>
              </div>
            }
          </div>
        }

        @if (moreView() === 'wallets') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">หมวดหมู่ &amp; กระเป๋าเงิน</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">บัญชีกระเป๋าเงิน</span>
              <span class="emerald-total-pill">{{ walletSummaryList().length }} บัญชี</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              @for (w of walletSummaryList(); track w.name) {
                <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:rgba(16,185,129,0.07);">
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="more-hub-icon" style="width:32px;height:32px;"><lucide-icon [name]="w.icon" [size]="16" [strokeWidth]="2" /></span>
                    <div>
                      <div style="font-size:13.5px;font-weight:700;">{{ w.name }}</div>
                      <div style="font-size:11.5px;color:#64748B;">{{ w.count }} รายการ</div>
                    </div>
                  </div>
                  <strong style="font-size:13.5px;">฿{{ w.total | number:'1.0-0' }}</strong>
                </div>
              }
            </div>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">หมวดหมู่ในระบบ ({{ categories().length }})</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              @for (c of categories(); track c.categoryID) {
                <span class="form-hashtag-chip" style="display:inline-flex;align-items:center;gap:5px;">
                  <lucide-icon [name]="c.categoryName | categoryIcon:c.transType" [size]="13" [strokeWidth]="2" />
                  <span>{{ c.categoryName }} ({{ c.transType === 'INCOME' ? 'รับ' : 'จ่าย' }})</span>
                </span>
              }
            </div>
          </div>
        }

        @if (moreView() === 'backup') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">IndexedDB Backup</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">Snapshot สำรองในเครื่อง</span>
              <button type="button" (click)="saveSnapshotNow()" class="emerald-see-all-btn">+ สร้าง Snapshot ตอนนี้</button>
            </div>
            @if (isLoadingSnapshots()) {
              <div class="budget-empty">กำลังโหลดข้อมูลสำรองจาก IndexedDB...</div>
            } @else if (localSnapshots().length === 0) {
              <div class="budget-empty">ยังไม่มี Snapshot ในเครื่อง — กด "+ สร้าง Snapshot ตอนนี้" เพื่อบันทึกทันที</div>
            } @else {
              <div style="display:flex;flex-direction:column;gap:8px;">
                @for (snap of localSnapshots(); track snap.createdAt) {
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(16,185,129,0.08);">
                    <div>
                      <div style="font-size:13px;font-weight:700;">{{ snap.count }} รายการ</div>
                      <div style="font-size:11.5px;color:#64748B;">{{ snap.createdAt.slice(0, 16).replace('T', ' ') }}</div>
                    </div>
                    <button type="button" (click)="downloadSnapshotJson(snap)" class="subpage-back-btn" style="padding:6px 10px;font-size:12px;">
                      <lucide-icon name="download" [size]="14" [strokeWidth]="2" />
                      <span>กู้คืน (.JSON)</span>
                    </button>
                  </div>
                }
              </div>
            }
          </div>
        }

        <!-- Subpage: บัญชีและความปลอดภัย -->
        @if (moreView() === 'security') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">บัญชีและความปลอดภัย</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header"><span class="emerald-card-title">รูปโปรไฟล์ &amp; ข้อมูลผู้ใช้</span></div>

            <!-- Avatar Uploader (256x256 auto square crop & resize) -->
            <div style="display:flex;flex-direction:column;align-items:center;gap:10px;padding:8px 0 14px;">
              <div style="position:relative;width:88px;height:88px;">
                <div
                  style="width:88px;height:88px;border-radius:9999px;overflow:hidden;border:3px solid #10B981;background:linear-gradient(135deg,#062825,#0D4A42);color:#ECFDF5;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;">
                  @if (avatarPreviewUrl() || authService.currentAvatarUrl(); as av) {
                    <img [src]="av" alt="รูปโปรไฟล์" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;" />
                  } @else {
                    <span>{{ (authService.currentUsername() || 'U').slice(0, 2).toUpperCase() }}</span>
                  }
                </div>
                <label
                  style="position:absolute;bottom:0;right:0;width:30px;height:30px;border-radius:9999px;background:#10B981;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.2);"
                  title="เลือกรูปโปรไฟล์">
                  <lucide-icon name="camera" [size]="15" [strokeWidth]="2.2" />
                  <input type="file" accept="image/*" (change)="onAvatarFileSelected($event)" style="display:none;" />
                </label>
              </div>

              <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
                <label class="subpage-back-btn" style="cursor:pointer;">
                  <lucide-icon name="camera" [size]="14" [strokeWidth]="2.2" />
                  <span>{{ isSavingProfile() ? 'กำลังอัปโหลด...' : 'เปลี่ยนรูปโปรไฟล์' }}</span>
                  <input type="file" accept="image/*" (change)="onAvatarFileSelected($event)" [disabled]="isSavingProfile()" style="display:none;" />
                </label>
                @if (avatarPreviewUrl() || authService.currentAvatarUrl()) {
                  <button type="button" (click)="removeAvatar()" [disabled]="isSavingProfile()" class="subpage-back-btn" style="color:#DC2626;">
                    <lucide-icon name="trash-2" [size]="14" [strokeWidth]="2" />
                    <span>ลบรูป (กลับไปใช้ตัวอักษรย่อ)</span>
                  </button>
                }
              </div>
            </div>

            <div class="sheet-field" style="margin-bottom: 10px;">
              <label>ชื่อบัญชีสำหรับเข้าสู่ระบบ (Username)</label>
              <input type="text" [value]="authService.currentUsername() || ''" readonly class="form-control" style="opacity: 0.72; cursor: not-allowed;" />
            </div>

            <div class="sheet-field" style="margin-bottom: 10px;">
              <label>ชื่อที่แสดง (Display Name)</label>
              <div style="display:flex;gap:8px;">
                <input type="text" [(ngModel)]="profileNameInput" placeholder="ชื่อที่แสดง" class="form-control" />
                <button type="button" (click)="saveProfileName()" [disabled]="isSavingProfile()" class="emerald-primary-pill-btn" style="width:auto;padding:0 16px;">
                  {{ isSavingProfile() ? 'กำลังบันทึก...' : 'บันทึก' }}
                </button>
              </div>
            </div>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">เปลี่ยนรหัสผ่าน</span>
              <button type="button" (click)="showPwdFields.set(!showPwdFields())" class="emerald-see-all-btn">
                <lucide-icon [name]="showPwdFields() ? 'eye-off' : 'eye'" [size]="15" [strokeWidth]="2" />
                <span>{{ showPwdFields() ? 'ซ่อน' : 'แสดง' }}</span>
              </button>
            </div>
            <div class="sheet-form" style="gap: 10px;">
              <div class="sheet-field">
                <label>รหัสผ่านปัจจุบัน</label>
                <input [type]="showPwdFields() ? 'text' : 'password'" [(ngModel)]="currentPwdInput" placeholder="••••••••" class="form-control" />
              </div>
              <div class="sheet-field">
                <label>รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</label>
                <input [type]="showPwdFields() ? 'text' : 'password'" [(ngModel)]="newPwdInput" placeholder="••••••••" class="form-control" />
              </div>
              <div class="sheet-field">
                <label>ยืนยันรหัสผ่านใหม่</label>
                <input [type]="showPwdFields() ? 'text' : 'password'" [(ngModel)]="confirmPwdInput" placeholder="••••••••" class="form-control" />
              </div>
              @if (pwdFeedback(); as fb) {
                <div class="slip-status" [class.error]="fb.isError" [class.success]="!fb.isError" style="margin:0;">{{ fb.message }}</div>
              }
              <button type="button" (click)="submitChangePassword()" [disabled]="isChangingPwd()" class="emerald-primary-pill-btn">
                {{ isChangingPwd() ? 'กำลังเปลี่ยนรหัสผ่าน...' : 'บันทึกรหัสผ่านใหม่' }}
              </button>
            </div>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header">
              <span class="emerald-card-title">ล็อกแอปด้วยรหัส PIN 4 หลัก</span>
              <span class="emerald-total-pill">{{ appPinCode() ? 'เปิดใช้งานอยู่' : 'ปิดอยู่' }}</span>
            </div>
            <div class="sheet-form" style="gap: 10px;">
              <div class="sheet-field">
                <label>ตั้งรหัส PIN 4 หลัก (เก็บในเครื่อง)</label>
                <div style="display:flex;gap:8px;">
                  <input type="tel" maxlength="4" [(ngModel)]="pinSetupInput" placeholder="เช่น 1234" class="form-control" />
                  <button type="button" (click)="saveAppPin()" class="emerald-primary-pill-btn" style="width:auto;padding:0 16px;">เปิดใช้ PIN</button>
                </div>
              </div>
              @if (appPinCode()) {
                <button type="button" (click)="disableAppPin()" class="btn btn-secondary">ปิดการใช้งาน App Lock PIN</button>
              }
            </div>
          </div>
        }

        <!-- Subpage: ความเป็นส่วนตัว & ข้อมูล -->
        @if (moreView() === 'privacy') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">ความเป็นส่วนตัว &amp; ข้อมูล</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            <div class="emerald-card-header"><span class="emerald-card-title">โหมดความเป็นส่วนตัว (Stealth Mode)</span></div>
            <label class="couple-split-checkbox" style="justify-content:space-between;">
              <span>ซ่อนตัวเลขยอดเงินบนหน้าหลัก (฿ ••••••)</span>
              <input type="checkbox" [ngModel]="privacyHideAmounts()" (ngModelChange)="setStealthMode($event)" />
            </label>
          </div>

          <app-privacy-center />

          <div class="emerald-card">
            <div class="emerald-card-header"><span class="emerald-card-title">จัดการการเชื่อมต่อคู่รัก</span></div>
            @if (coupleStatus()?.isLinked) {
              <p style="margin:0 0 12px;font-size:13px;color:#64748B;">
                กำลังเชื่อมต่อกับบัญชี: <strong>{{ coupleStatus()!.partnerUsername }}</strong>
              </p>
              <button type="button" (click)="showUnlinkConfirmModal.set(true)" class="settings-logout-btn">
                ยกเลิกการเชื่อมต่อบัญชีคู่รัก
              </button>
            } @else {
              <p style="margin:0;font-size:13px;color:#64748B;">ยังไม่ได้เชื่อมต่อกับบัญชีคู่รัก</p>
            }
          </div>

          <div class="emerald-card" style="border-color: rgba(239,68,68,0.3);">
            <div class="emerald-card-header">
              <span class="emerald-card-title" style="color:#DC2626;">โซนอันตราย (Danger Zone)</span>
            </div>
            <p style="margin:0 0 12px;font-size:12.5px;color:#64748B;">
              การล้างข้อมูลธุรกรรมจะลบรายการรายรับ-รายจ่ายทั้งหมดในบัญชีนี้อย่างถาวร
            </p>
            <button type="button" (click)="clearConfirmInput = ''; showClearDataModal.set(true)" class="settings-logout-btn">
              <lucide-icon name="trash-2" [size]="16" [strokeWidth]="2.2" />
              <span>ล้างข้อมูลธุรกรรมทั้งหมดในบัญชี</span>
            </button>
          </div>
        }

        <!-- Subpage: เกี่ยวกับแอป & สถานะระบบ -->
        @if (moreView() === 'about') {
          <div class="subpage-back-bar">
            <button type="button" (click)="moreView.set('menu')" class="subpage-back-btn">
              <lucide-icon name="arrow-left" [size]="15" [strokeWidth]="2.2" />
              <span>กลับ</span>
            </button>
            <span class="emerald-card-title">เกี่ยวกับแอป &amp; สถานะระบบ</span>
            <span style="width: 56px;"></span>
          </div>

          <div class="emerald-card">
            <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#64748B;">เวอร์ชันแอป</span>
                <strong>Spendly Emerald v2.0</strong>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#64748B;">สถานะ Backend API</span>
                <strong [style.color]="apiHealthStatus().ok ? '#10B981' : '#EF4444'">{{ apiHealthStatus().text }}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#64748B;">จำนวนรายการธุรกรรม</span>
                <strong>{{ transactions().length | number:'1.0-0' }} รายการ</strong>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span style="color:#64748B;">SignalR Live Sync</span>
                <strong>{{ signalrService.connected() ? 'เชื่อมต่อปกติ' : 'ไม่ได้เชื่อมต่อ' }}</strong>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
              <button type="button" (click)="pingBackendHealth()" class="btn btn-secondary inline-icon-row justify-center">
                <lucide-icon name="refresh-cw" [size]="15" [strokeWidth]="2" />
                <span>ทดสอบความเร็วเซิร์ฟเวอร์อีกครั้ง</span>
              </button>
              <button type="button" (click)="clearAppCacheAndReload()" class="emerald-primary-pill-btn">
                <lucide-icon name="zap" [size]="16" [strokeWidth]="2.2" />
                <span>ล้างแคชแอปและโหลดเวอร์ชันล่าสุด</span>
              </button>
            </div>
          </div>
        }
      }
    </div>

    <!-- Modal ยืนยันยกเลิกเชื่อมต่อคู่รัก -->
    @if (showUnlinkConfirmModal()) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="showUnlinkConfirmModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 style="color:#DC2626;">ยืนยันยกเลิกการเชื่อมต่อคู่รัก</h3>
            <button type="button" (click)="showUnlinkConfirmModal.set(false)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
          </div>
          <p style="margin:0 0 14px;font-size:13px;">ต้องการยกเลิกการเชื่อมต่อกับ <strong>{{ coupleStatus()?.partnerUsername }}</strong> ใช่หรือไม่?</p>
          <div class="sheet-actions">
            <button type="button" (click)="showUnlinkConfirmModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="confirmUnlinkCouple()" class="settings-logout-btn" style="flex:1;">ยืนยันยกเลิกเชื่อมต่อ</button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ยืนยันล้างข้อมูลธุรกรรมทั้งหมด -->
    @if (showClearDataModal()) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="showClearDataModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 style="color:#DC2626;">ล้างข้อมูลธุรกรรมทั้งหมด</h3>
            <button type="button" (click)="showClearDataModal.set(false)" class="sheet-close"><lucide-icon name="x" [size]="17" [strokeWidth]="2" /></button>
          </div>
          <p style="margin:0 0 10px;font-size:13px;">พิมพ์คำว่า <strong>ยืนยัน</strong> เพื่อยืนยันการลบธุรกรรมทั้งหมดในบัญชี</p>
          <input type="text" [(ngModel)]="clearConfirmInput" placeholder="พิมพ์คำว่า ยืนยัน" class="form-control" style="margin-bottom:12px;" />
          <div class="sheet-actions">
            <button type="button" (click)="showClearDataModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="confirmClearAllTransactions()" [disabled]="clearConfirmInput.trim() !== 'ยืนยัน'" class="settings-logout-btn" style="flex:1;">ลบข้อมูลทั้งหมด</button>
          </div>
        </div>
      </div>
    }

    <!-- Modal สำรองข้อมูลและกู้คืน -->
    @if (showBackupModal()) {
      <div class="sheet-backdrop" (click)="showBackupModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="database" [size]="18" [strokeWidth]="2" />
              <span>สำรองข้อมูลและกู้คืน</span>
            </h3>
            <button type="button" (click)="showBackupModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;padding-bottom:8px;">
            <button type="button" (click)="showBackupModal.set(false); downloadOfflineBackup()" class="emerald-primary-pill-btn">
              <lucide-icon name="download" [size]="16" [strokeWidth]="2.2" />
              <span>ดาวน์โหลดไฟล์สำรอง (.JSON)</span>
            </button>
            <button type="button" (click)="showBackupModal.set(false); exportToCsv()" class="btn btn-secondary inline-icon-row justify-center">
              <lucide-icon name="file-text" [size]="16" [strokeWidth]="2" />
              <span>ส่งออกรายการทั้งหมด (.CSV)</span>
            </button>
            <button type="button" (click)="showBackupModal.set(false); testAutoBackupAndMaintain()" class="btn btn-secondary inline-icon-row justify-center">
              <lucide-icon name="refresh-cw" [size]="16" [strokeWidth]="2" />
              <span>อัปเดตสำรองข้อมูลอัตโนมัติ (IndexedDB)</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ตั้งค่าการแจ้งเตือน -->
    @if (showNotifSettingsModal()) {
      <div class="sheet-backdrop" (click)="showNotifSettingsModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="bell" [size]="18" [strokeWidth]="2" />
              <span>ตั้งค่าการแจ้งเตือน</span>
            </h3>
            <button type="button" (click)="showNotifSettingsModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;padding-bottom:8px;">
            <label class="couple-split-checkbox" style="justify-content:space-between;">
              <span>เตือนเมื่อใช้จ่ายใกล้เต็มงบ (80% ขึ้นไป)</span>
              <input type="checkbox" [ngModel]="alertBudget80Enabled()" (ngModelChange)="toggleBudgetAlertSetting($event)" />
            </label>
            <label class="couple-split-checkbox" style="justify-content:space-between;">
              <span>เตือนเมื่อพบรายการที่อาจบันทึกซ้ำในวันเดียวกัน</span>
              <input type="checkbox" [ngModel]="alertDuplicateEnabled()" (ngModelChange)="toggleDuplicateAlertSetting($event)" />
            </label>
            <button type="button" (click)="showNotifSettingsModal.set(false); openNotificationsOverlay()" class="emerald-primary-pill-btn" style="margin-top:4px;">
              <lucide-icon name="bell" [size]="16" [strokeWidth]="2.2" />
              <span>เปิดดูศูนย์รวมการแจ้งเตือน →</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ข้อมูลบัญชี / ความเป็นส่วนตัว / เกี่ยวกับแอป -->
    @if (settingsInfoModal(); as info) {
      <div class="sheet-backdrop" (click)="settingsInfoModal.set(null)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="info" [size]="18" [strokeWidth]="2" />
              <span>{{ info.title }}</span>
            </h3>
            <button type="button" (click)="settingsInfoModal.set(null)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;padding-bottom:10px;">
            @for (line of info.items; track line) {
              <div style="padding:10px 12px;border-radius:12px;background:rgba(16,185,129,0.08);font-size:13px;line-height:1.45;">
                {{ line }}
              </div>
            }
          </div>
        </div>
      </div>
    }

    <!-- Single Clean Floating Bottom Navigation Bar (5 Symmetric Columns) -->
    <nav class="bottom-nav" aria-label="เมนูหลัก">
      <button
        type="button"
        (click)="switchTab('home')"
        class="bottom-nav-item"
        [class.active]="activeTab() === 'home'">
        <lucide-icon name="home" [size]="20" [strokeWidth]="2" class="nav-icon" />
        <span class="nav-label">หน้าหลัก</span>
      </button>

      <button
        type="button"
        (click)="switchTab('stats')"
        class="bottom-nav-item"
        [class.active]="activeTab() === 'stats'">
        <lucide-icon name="chart-column" [size]="20" [strokeWidth]="2" class="nav-icon" />
        <span class="nav-label">สถิติ</span>
      </button>

      <div class="bottom-nav-fab-slot">
        <button
          type="button"
          (click)="onFabClick()"
          class="bottom-fab-btn bottom-nav-fab"
          [class.rippling]="fabRippling()"
          [disabled]="isParsingSlip()"
          aria-label="เพิ่มรายการใหม่หรือสแกนสลิป">
          <lucide-icon [name]="isParsingSlip() ? 'refresh-cw' : 'plus'" [size]="26" [strokeWidth]="2.4" [class.spinning]="isParsingSlip()" />
        </button>
      </div>

      <button
        type="button"
        (click)="switchTab('couple')"
        class="bottom-nav-item"
        [class.active]="activeTab() === 'couple'">
        <lucide-icon name="heart" [size]="20" [strokeWidth]="2" class="nav-icon" />
        <span class="nav-label">คู่รัก & ออม</span>
      </button>

      <button
        type="button"
        (click)="openMoreMenu()"
        class="bottom-nav-item"
        [class.active]="activeTab() === 'more' || activeTab() === 'budget'">
        <lucide-icon name="ellipsis" [size]="20" [strokeWidth]="2" class="nav-icon" />
        <span class="nav-label">อื่นๆ</span>
      </button>
    </nav>

    <!-- FAB Action Bottom Sheet (สแกนสลิป / จดรายการเอง) -->
    @if (showFabSheet()) {
      <div class="sheet-backdrop" (click)="showFabSheet.set(false)">
        <div class="sheet-dialog fab-action-sheet" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="plus" [size]="18" [strokeWidth]="2" />
              <span>เพิ่มรายการใหม่</span>
            </h3>
            <button type="button" (click)="showFabSheet.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <div class="fab-sheet-options">
            <label class="fab-option-card primary" [class.disabled]="isParsingSlip()">
              <span class="fab-option-icon">
                <lucide-icon name="scan-line" [size]="22" [strokeWidth]="2" />
              </span>
              <div class="fab-option-text">
                <strong>{{ isParsingSlip() ? 'กำลังอ่านสลิป...' : 'สแกน / อัปโหลดสลิป' }}</strong>
                <span>ให้ AI ดึงยอดเงิน วันที่ และหมวดหมู่อัตโนมัติ</span>
              </div>
              <input
                type="file"
                accept="image/*"
                (change)="onSlipSelected($event); showFabSheet.set(false)"
                [disabled]="isParsingSlip()"
                style="display: none;"
              />
            </label>

            <button type="button" (click)="showFabSheet.set(false); openAddSheet()" class="fab-option-card">
              <span class="fab-option-icon">
                <lucide-icon name="square-pen" [size]="22" [strokeWidth]="2" />
              </span>
              <div class="fab-option-text">
                <strong>จดรายการเอง</strong>
                <span>กรอกรายรับ-รายจ่ายด้วยตัวเอง พร้อม AI ช่วยเลือกหมวดหมู่</span>
              </div>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Bottom Sheet / Modal สำหรับเพิ่มรายการ ตรวจสลิป หรือแก้ไข/ลบรายการ -->
    @if (showFormSheet()) {
      <div class="sheet-backdrop" (click)="closeFormSheet()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>

          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon [name]="editingId() ? 'pencil' : 'plus'" [size]="18" [strokeWidth]="2" />
              <span>{{ editingId() ? 'จัดการรายการ (#' + editingId() + ')' : 'บันทึกรายการใหม่' }}</span>
            </h3>
            <button (click)="closeFormSheet()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          @if (slipStatus()) {
            <div class="slip-status inline-icon-row" [class.success]="!slipStatus()!.isError" [class.error]="slipStatus()!.isError">
              <lucide-icon [name]="slipStatus()!.isError ? 'alert-triangle' : 'circle-check'" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ slipStatus()!.message }}</span>
            </div>
          }

          <div class="sheet-form">
            <!-- แถบสลับประเภท รายจ่าย / รายรับ -->
            <div class="emerald-type-switch" role="group" aria-label="ประเภทรายการ">
              <button
                type="button"
                (click)="setSheetTransType('EXPENSE')"
                class="emerald-type-btn"
                [class.active-expense]="sheetTransType() === 'EXPENSE'">
                รายจ่าย
              </button>
              <button
                type="button"
                (click)="setSheetTransType('INCOME')"
                class="emerald-type-btn"
                [class.active-income]="sheetTransType() === 'INCOME'">
                รายรับ
              </button>
            </div>

            <!-- ช่องกรอกจำนวนเงินขนาดใหญ่ตรงกลาง -->
            <div class="emerald-amount-hero" [class.input-error]="amountError()">
              <span class="emerald-amount-currency" [class.expense]="sheetTransType() === 'EXPENSE'">฿</span>
              <input
                type="number"
                [(ngModel)]="sheetItem.amount"
                (ngModelChange)="amountError.set(false); modalError.set(null); duplicateConfirmed.set(false)"
                placeholder="0.00"
                class="emerald-amount-input"
              />
            </div>

            <!-- ตารางเลือกหมวดหมู่ 4 คอลัมน์ (2 แถว) -->
            <div class="sheet-field">
              <label class="label-with-badge">
                <span class="inline-icon-row">
                  <lucide-icon name="tag" [size]="14" [strokeWidth]="2" />
                  <span>เลือกหมวดหมู่</span>
                </span>
                @if (aiCategoryStatus() === 'analyzing') {
                  <span class="ai-cat-badge analyzing inline-icon-row">
                    <lucide-icon name="sparkles" [size]="12" [strokeWidth]="2" />
                    <span>AI กำลังวิเคราะห์...</span>
                  </span>
                } @else if (aiCategoryStatus() === 'done') {
                  <span class="ai-cat-badge done inline-icon-row">
                    <lucide-icon name="sparkles" [size]="12" [strokeWidth]="2" />
                    <span>AI เลือกให้</span>
                  </span>
                }
              </label>
              <div class="emerald-cat-grid">
                @for (tile of sheetCategoryTiles(); track tile.label) {
                  <button
                    type="button"
                    (click)="selectQuickCategoryTile(tile.categoryId)"
                    class="emerald-cat-tile"
                    [class.selected]="+sheetItem.categoryID === tile.categoryId">
                    <span class="emerald-cat-icon-box" [style.background]="tile.bg" [style.color]="tile.fg">
                      <lucide-icon [name]="tile.icon" [size]="18" [strokeWidth]="2" />
                    </span>
                    <span class="emerald-cat-tile-label">{{ tile.label }}</span>
                  </button>
                }
              </div>
              <select [(ngModel)]="sheetItem.categoryID" (ngModelChange)="onCategoryManualChange()" class="form-control" style="margin-top: 8px;">
                @for (cat of filteredSheetCategories(); track cat.categoryID) {
                  <option [ngValue]="cat.categoryID">
                    {{ cat.categoryName }} ({{ cat.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย' }})
                  </option>
                }
              </select>
            </div>

            <!-- แท็กยอดนิยม & โน้ต -->
            <div class="sheet-field">
              <label class="inline-icon-row">
                <lucide-icon name="file-text" [size]="14" [strokeWidth]="2" />
                <span>รายละเอียด & โน้ต <span style="color: #DC2626;">*</span></span>
              </label>
              <input
                type="text"
                #sheetDescInput
                [(ngModel)]="sheetItem.description"
                (ngModelChange)="onDescriptionInput($event); duplicateConfirmed.set(false)"
                placeholder="เช่น กาแฟเย็น, มื้อเที่ยง, ค่ารถไฟฟ้า"
                class="form-control"
                [class.input-error]="descError()"
              />
              <div class="form-hashtag-bar">
                <span class="form-hashtag-label">แท็กด่วน:</span>
                @for (tag of sheetQuickTags(); track tag) {
                  <button type="button" (click)="appendHashtagToDescription(tag)" class="form-hashtag-chip">
                    {{ tag }}
                  </button>
                }
                <button type="button" (click)="addCustomTagToInput(sheetDescInput)" class="form-hashtag-chip" style="border-style: dashed;">
                  + เพิ่มเอง
                </button>
              </div>
            </div>

            <div class="date-pair">
              <div class="sheet-field">
                <label class="inline-icon-row">
                  <lucide-icon name="calendar" [size]="14" [strokeWidth]="2" />
                  <span>วันที่</span>
                </label>
                <app-thai-calendar-picker
                  mode="single"
                  [startDate]="sheetItem.transDate"
                  (startDateChange)="sheetItem.transDate = $event; duplicateConfirmed.set(false)" />
              </div>

              <div class="sheet-field">
                <label class="inline-icon-row">
                  <lucide-icon name="wallet" [size]="14" [strokeWidth]="2" />
                  <span>เลือกบัญชี</span>
                </label>
                <select [(ngModel)]="sheetItem.paymentMethod" class="form-control">
                  <option value="กระเป๋าสตางค์">กระเป๋าสตางค์</option>
                  <option value="บัญชีธนาคาร">บัญชีธนาคาร</option>
                  <option value="บัตรเครดิต">บัตรเครดิต</option>
                  <option value="เงินสด">เงินสด</option>
                  <option value="โอนจ่าย">โอนจ่าย</option>
                </select>
              </div>
            </div>

            <!-- ส่วนแนบรูปสิ่งของ/สินค้า (Optional) -->
            <div class="sheet-field">
              <label class="inline-icon-row">
                <lucide-icon name="image" [size]="14" [strokeWidth]="2" />
                <span>รูปภาพประกอบ (ไม่บังคับ)</span>
              </label>

              @if (sheetItem.imageUrl || sheetItem.slipUrl) {
                <div class="photo-preview-wrap">
                  <a [href]="getFullImageUrl(sheetItem.imageUrl || sheetItem.slipUrl)" target="_blank" rel="noopener">
                    <img [src]="getFullImageUrl(sheetItem.imageUrl || sheetItem.slipUrl)" alt="รูปภาพประกอบรายการ" class="photo-preview-img" />
                  </a>
                  @if (slipAiScanned()) {
                    <span class="ai-scanned-stamp">AI SCANNED</span>
                  }
                  @if (sheetItem.imageUrl) {
                    <button type="button" (click)="removeAttachment()" class="btn-remove-photo inline-icon-row">
                      <lucide-icon name="x" [size]="13" [strokeWidth]="2" />
                      <span>ลบรูป</span>
                    </button>
                  }
                </div>
              } @else {
                <label class="photo-attach-btn inline-icon-row justify-center" [class.disabled]="isUploadingImage()">
                  <lucide-icon [name]="isUploadingImage() ? 'refresh-cw' : 'camera'" [size]="16" [strokeWidth]="2" [class.spinning]="isUploadingImage()" />
                  <span>{{ isUploadingImage() ? 'กำลังอัปโหลดรูป...' : 'ถ่ายรูป / แนบรูปสิ่งของ (ไม่บังคับ)' }}</span>
                  <input
                    type="file"
                    accept="image/*"
                    (change)="onAttachmentSelected($event)"
                    [disabled]="isUploadingImage()"
                    style="display: none;"
                  />
                </label>
              }

              @if (!editingId() && isSelectedExpenseCategory()) {
                @if (lastDocumentType() === 'transfer_slip') {
                  <div class="transfer-slip-hint-row">
                    <span class="transfer-slip-pill inline-icon-row">
                      <lucide-icon name="file-text" [size]="13" [strokeWidth]="2" />
                      <span>ตรวจพบสลิปโอนเงิน</span>
                    </span>
                  </div>
                }
                <button
                  type="button"
                  (click)="triggerItemizeReceipt(itemizeInput)"
                  [disabled]="isItemizing()"
                  class="btn-itemize-receipt inline-icon-row justify-center">
                  <lucide-icon [name]="isItemizing() ? 'refresh-cw' : 'receipt'" [size]="15" [strokeWidth]="2" [class.spinning]="isItemizing()" />
                  <span>{{ isItemizing() ? 'AI กำลังแกะรายการ...' : 'แยกทีละรายการเพื่อหารบิล (AI)' }}</span>
                </button>
              }

              <input
                #itemizeInput
                type="file"
                accept="image/*"
                (change)="onItemizeReceiptSelected($event)"
                [disabled]="isItemizing()"
                style="display: none;"
              />

              @if (isItemizing() && itemizePreviewUrl()) {
                <div class="receipt-scan-card">
                  <img [src]="itemizePreviewUrl()" alt="กำลังสแกนใบเสร็จ" class="receipt-scan-img" />
                  <div class="receipt-scan-beam"></div>
                  <div class="receipt-scan-badge inline-icon-row">
                    <lucide-icon name="sparkles" [size]="14" [strokeWidth]="2" />
                    <span>AI กำลังอ่านรายการในบิล...</span>
                  </div>
                </div>
              }
            </div>

            @if (itemizedReceipt()) {
              <div class="receipt-itemizer-box">
                <div class="receipt-itemizer-head">
                  <div>
                    <strong>{{ itemizedReceipt()!.merchant }}</strong>
                    <div class="receipt-itemizer-sub">
                      VAT/Service: {{ itemizedReceipt()!.vatAndService | number:'1.2-2' }} ฿ • รวม {{ itemizedReceipt()!.grandTotal | number:'1.2-2' }} ฿
                    </div>
                  </div>
                  <div class="inline-icon-row" style="gap: 8px;">
                    <button type="button" (click)="itemizeInput.click()" class="roast-skip-btn" style="padding: 0;">สแกนบิลใหม่</button>
                    <button type="button" (click)="clearItemizedReceipt()" class="sheet-close" aria-label="ปิดรายการย่อย">
                      <lucide-icon name="x" [size]="15" [strokeWidth]="2" />
                    </button>
                  </div>
                </div>

                <div class="receipt-items-list">
                  @for (ri of itemizedReceipt()!.items; track $index) {
                    <div class="receipt-item-row">
                      <div class="receipt-item-main" style="gap: 6px;">
                        <input
                          type="text"
                          [ngModel]="ri.name"
                          (ngModelChange)="updateItemName($index, $event)"
                          placeholder="ชื่อรายการ..."
                          class="form-control"
                          style="height: 30px; padding: 4px 8px; font-size: 12px; flex: 1; min-width: 0;"
                        />
                        <input
                          type="number"
                          [ngModel]="ri.price"
                          (ngModelChange)="updateItemPrice($index, $event)"
                          placeholder="0"
                          class="form-control"
                          style="height: 30px; padding: 4px 8px; font-size: 12px; width: 78px; text-align: right;"
                        />
                      </div>
                      <div class="receipt-split-pills">
                        <button type="button" (click)="setItemSplitMode($index, 'ME')" [class.active]="ri.splitMode === 'ME'">ของฉัน</button>
                        <button type="button" (click)="setItemSplitMode($index, 'PARTNER')" [class.active]="ri.splitMode === 'PARTNER'">ของแฟน</button>
                        <button type="button" (click)="setItemSplitMode($index, 'SPLIT')" [class.active]="ri.splitMode === 'SPLIT'">หารครึ่ง</button>
                      </div>
                    </div>
                  } @empty {
                    <div class="budget-empty" style="padding: 12px;">
                      ยังไม่มีรายการย่อย — กด <strong>"+ เพิ่มรายการเอง"</strong> หรือ <strong>"สแกนบิลใหม่"</strong>
                    </div>
                  }
                </div>

                <button type="button" (click)="addManualReceiptItem()" class="btn-export-csv inline-icon-row" style="width: 100%; margin-top: 8px; height: 34px; font-size: 12px;">
                  <lucide-icon name="plus" [size]="14" [strokeWidth]="2" />
                  <span>เพิ่มรายการเอง</span>
                </button>

                <div class="receipt-itemizer-summary">
                  <div><span>ยอดจ่ายรวม</span><strong>{{ displayedItemizerSummary().grandTotal | number:'1.2-2' }} ฿</strong></div>
                  <div><span>ส่วนของฉัน</span><strong>{{ displayedItemizerSummary().myTotal | number:'1.2-2' }} ฿</strong></div>
                  <div><span>แฟนต้องจ่ายคืน (IOU)</span><strong class="fs-income">+{{ displayedItemizerSummary().partnerOwed | number:'1.2-2' }} ฿</strong></div>
                </div>
              </div>
            }

            @if (sheetItem.slipUrl) {
              <div class="sheet-field">
                <button type="button" (click)="openSlipViewer(sheetItem.slipUrl)" class="btn-view-slip inline-icon-row justify-center">
                  <lucide-icon name="file-text" [size]="16" [strokeWidth]="2" />
                  <span>ดูรูปสลิปโอนเงิน</span>
                </button>
              </div>
            }

            @if (!editingId() && coupleStatus()?.isLinked && coupleStatus()?.partnerUsername && isSelectedExpenseCategory()) {
              <label class="couple-split-checkbox" style="justify-content: space-between;">
                <span style="display: inline-flex; align-items: center; gap: 8px;">
                  <span style="display: inline-flex; align-items: center;">
                    <span style="width:22px;height:22px;border-radius:999px;background:#10B981;color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid #fff;">{{ (authService.currentUsername() || 'ฉัน').slice(0,1).toUpperCase() }}</span>
                    <span style="width:22px;height:22px;border-radius:999px;background:#EC4899;color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid #fff;margin-left:-6px;">{{ (coupleStatus()!.partnerUsername || 'P').slice(0,1).toUpperCase() }}</span>
                  </span>
                  <span>หาร 2 กับ {{ coupleStatus()!.partnerUsername }}</span>
                </span>
                <input
                  type="checkbox"
                  [ngModel]="splitWithPartner()"
                  (ngModelChange)="splitWithPartner.set($event)"
                />
              </label>
            }

            @if (!editingId() && duplicateCandidate(); as dup) {
              <div class="emerald-duplicate-alert">
                <div style="display:flex;align-items:center;gap:6px;font-weight:700;">
                  <lucide-icon name="alert-triangle" [size]="15" [strokeWidth]="2.2" />
                  <span>ตรวจพบรายการที่อาจบันทึกซ้ำในวันนี้</span>
                </div>
                <div>
                  มีรายการ <strong>"{{ dup.description }}"</strong> ยอด <strong>฿{{ dup.amount | number:'1.2-2' }}</strong> อยู่แล้วในวันที่ {{ dup.transDate }}
                </div>
                @if (!duplicateConfirmed()) {
                  <div style="display:flex;gap:8px;margin-top:2px;">
                    <button type="button" (click)="duplicateConfirmed.set(true)" class="btn btn-secondary" style="padding:6px 10px;font-size:12px;">
                      ยืนยันว่าไม่ได้ซ้ำ (บันทึกต่อได้)
                    </button>
                  </div>
                }
              </div>
            }

            @if (modalError()) {
              <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
                <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
                <span>{{ modalError() }}</span>
              </div>
            }

            <div class="sheet-actions">
              <button (click)="closeFormSheet()" class="btn btn-secondary">ยกเลิก</button>
              <button
                (click)="submitFormSheet()"
                [disabled]="isSaving() || isUploadingImage() || saveSuccess()"
                class="btn btn-primary inline-icon-row justify-center btn-save-morph"
                style="background: linear-gradient(135deg, #10B981, #059669); border-color: transparent;"
                [class.success]="saveSuccess()">
                @if (saveSuccess()) {
                  <svg class="save-check-svg" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                } @else {
                  <lucide-icon name="check" [size]="16" [strokeWidth]="2.4" />
                  <span>{{ isSaving() ? 'กำลังบันทึก...' : (editingId() ? 'บันทึกการแก้ไข' : 'บันทึกรายการ') }}</span>
                }
              </button>
            </div>

            @if (editingId()) {
              <button (click)="requestDeleteFromEdit()" class="btn btn-danger-outline inline-icon-row justify-center" style="width: 100%; margin-top: 4px;">
                <lucide-icon name="trash-2" [size]="16" [strokeWidth]="2" />
                <span>ลบรายการนี้</span>
              </button>
            }
          </div>
        </div>
      </div>
    }

    <!-- Modal ยืนยันการลบ -->
    @if (showDeleteModal()) {
      <div class="sheet-backdrop" style="z-index: 1050;" (click)="closeDeleteModal()">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="alert-triangle" [size]="18" [strokeWidth]="2" class="text-danger" />
              <span>ยืนยันการลบรายการ</span>
            </h3>
            <button (click)="closeDeleteModal()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          <p style="color: #64748B; font-size: 14px; margin: 0 0 14px 0;">
            คุณแน่ใจหรือไม่ว่าต้องการลบรายการนี้ออกจากระบบ? การกระทำนี้ไม่สามารถย้อนกลับได้
          </p>

          @if (selectedItem(); as item) {
            <div class="delete-preview-box">
              <div class="inline-icon-row"><lucide-icon name="calendar" [size]="14" [strokeWidth]="2" /><strong>วันที่:</strong> {{ item.transDate }}</div>
              <div class="inline-icon-row"><lucide-icon name="tag" [size]="14" [strokeWidth]="2" /><strong>หมวดหมู่:</strong> {{ item.categoryName }}</div>
              <div class="inline-icon-row"><lucide-icon name="file-text" [size]="14" [strokeWidth]="2" /><strong>รายละเอียด:</strong> {{ item.description || '-' }}</div>
              <div class="inline-icon-row"><lucide-icon name="coins" [size]="14" [strokeWidth]="2" /><strong>จำนวนเงิน:</strong> <strong>{{ item.amount | number:'1.2-2' }} บาท</strong></div>
            </div>
          }

          @if (deleteError()) {
            <div class="slip-status error inline-icon-row">
              <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ deleteError() }}</span>
            </div>
          }

          <div class="sheet-actions">
            <button (click)="closeDeleteModal()" class="btn btn-secondary">ยกเลิก</button>
            <button (click)="confirmDelete()" [disabled]="isDeleting()" class="btn btn-danger inline-icon-row justify-center">
              <lucide-icon name="trash-2" [size]="16" [strokeWidth]="2" />
              <span>{{ isDeleting() ? 'กำลังลบ...' : 'ยืนยันลบ' }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ดูรูปสลิปโอนเงินเต็มจอ -->
    @if (viewingSlipUrl()) {
      <div class="slip-viewer-backdrop" (click)="closeSlipViewer()">
        <div class="slip-viewer-card" (click)="$event.stopPropagation()">
          <div class="slip-viewer-header">
            <span class="inline-icon-row">
              <lucide-icon name="file-text" [size]="16" [strokeWidth]="2" />
              <span>รูปสลิปโอนเงิน</span>
            </span>
            <button type="button" (click)="closeSlipViewer()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <div class="slip-viewer-body">
            <img [src]="getFullImageUrl(viewingSlipUrl())" alt="รูปสลิปโอนเงิน" class="slip-viewer-img" />
          </div>
        </div>
      </div>
    }
    <!-- Modal ตัวช่วยหารบิล -->
    @if (showSplitBillModal()) {
      <app-split-bill-modal
        (close)="showSplitBillModal.set(false)"
        (saveMyShare)="openExpenseFromSplitBill($event)" />
    }

    <!-- Undo Toast Bar (5 วินาทีหลังลบรายการ) -->
    @if (undoToast()) {
      <div class="undo-toast-bar" role="status">
        <div class="undo-toast-text inline-icon-row">
          <lucide-icon name="trash-2" [size]="15" [strokeWidth]="2" class="shrink-0" />
          <span>ย้ายไปถังขยะแล้ว —</span>
        </div>
        <button
          type="button"
          (click)="undoDelete()"
          [disabled]="isRestoring()"
          class="undo-toast-btn inline-icon-row">
          <lucide-icon name="rotate-ccw" [size]="14" [strokeWidth]="2" />
          <span>{{ isRestoring() ? 'กำลังกู้คืน...' : 'กู้คืนทันที' }}</span>
        </button>
      </div>
    }

    <!-- Modal ตั้งค่าพร้อมเพย์ -->
    @if (showPromptPayModal()) {
      <div class="sheet-backdrop" (click)="showPromptPayModal.set(false)">
        <div class="sheet-dialog" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="qr-code" [size]="18" [strokeWidth]="2" />
              <span>ตั้งค่าเลขพร้อมเพย์ของฉัน</span>
            </h3>
            <button type="button" (click)="showPromptPayModal.set(false)" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>
          <div class="form-group">
            <label class="form-label">เบอร์โทรศัพท์ (10 หลัก) หรือ เลขบัตรประชาชน (13 หลัก)</label>
            <input
              type="tel"
              [(ngModel)]="settingsPromptPayInput"
              placeholder="เช่น 0812345678"
              class="form-control"
            />
          </div>
          <div class="sheet-actions">
            <button type="button" (click)="showPromptPayModal.set(false)" class="btn btn-secondary">ยกเลิก</button>
            <button type="button" (click)="saveSettingsPromptPay()" [disabled]="isSavingPromptPay()" class="btn btn-primary inline-icon-row justify-center">
              <lucide-icon name="save" [size]="16" [strokeWidth]="2" />
              <span>{{ isSavingPromptPay() ? 'กำลังบันทึก...' : 'บันทึก' }}</span>
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal ถังขยะ (กู้คืนรายการภายใน 1 ชั่วโมง) -->
    @if (showTrashModal()) {
      <div class="sheet-backdrop" (click)="closeTrashModal()">
        <div class="sheet-dialog trash-modal-card" (click)="$event.stopPropagation()">
          <div class="sheet-handle"></div>
          <div class="sheet-header">
            <h3 class="inline-icon-row">
              <lucide-icon name="trash-2" [size]="18" [strokeWidth]="2" />
              <span>ถังขยะ (กู้คืนภายใน 1 ชม.)</span>
            </h3>
            <button type="button" (click)="closeTrashModal()" class="sheet-close" aria-label="ปิด">
              <lucide-icon name="x" [size]="17" [strokeWidth]="2" />
            </button>
          </div>

          @if (isLoadingTrash()) {
            <div class="budget-empty">กำลังโหลดรายการในถังขยะ...</div>
          } @else if (trashError()) {
            <div class="slip-status error inline-icon-row" style="margin-bottom: 0;">
              <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
              <span>{{ trashError() }}</span>
            </div>
          } @else if (trashItems().length === 0) {
            <div class="budget-empty">
              ไม่มีรายการในถังขยะ — รายการที่ถูกลบจะถูกเก็บไว้ชั่วคราว 1 ชั่วโมงก่อนลบทิ้งถาวร
            </div>
          } @else {
            <div class="trash-list">
              @for (item of trashItems(); track item.transID) {
                <div class="trash-item-card">
                  <div class="trash-item-top">
                    <div class="trash-item-info">
                      <div class="trash-item-title">{{ item.description || item.categoryName }}</div>
                      <div class="trash-item-meta">
                        {{ item.categoryName }} • {{ item.transType === 'INCOME' ? '+' : '-' }}{{ item.amount | number:'1.2-2' }} ฿
                      </div>
                    </div>
                    <span class="trash-remaining-badge">{{ getTrashCountdown(item) }}</span>
                  </div>
                  <div class="trash-item-actions">
                    <button
                      type="button"
                      (click)="restoreFromTrash(item.transID)"
                      [disabled]="trashActionId() === item.transID"
                      class="btn-trash-restore inline-icon-row justify-center">
                      <lucide-icon name="rotate-ccw" [size]="14" [strokeWidth]="2" />
                      <span>กู้คืน</span>
                    </button>
                    <button
                      type="button"
                      (click)="permanentDeleteFromTrash(item.transID)"
                      [disabled]="trashActionId() === item.transID"
                      class="btn-trash-perm inline-icon-row justify-center">
                      <lucide-icon name="trash-2" [size]="14" [strokeWidth]="2" />
                      <span>ลบถาวร</span>
                    </button>
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </div>
    }
  `
})
export class TrackerComponent implements OnInit {
  private transactionService = inject(TransactionService);
  private signalrService = inject(SignalrService);
  private http = inject(HttpClient);
  toastService = inject(ToastService);
  autoBackupService = inject(AutoBackupService);
  authService = inject(AuthService);

  transactions = signal<Transaction[]>([]);
  categories = signal<Category[]>([]);
  summary = signal<TransactionSummary>({
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0
  });

  activeTab = signal<'home' | 'stats' | 'budget' | 'couple' | 'more'>('home');
  isNotificationOpen = signal<boolean>(false);
  moreView = signal<'menu' | 'budget' | 'trip' | 'pairing' | 'wallets' | 'backup' | 'security' | 'privacy' | 'about' | 'recurring' | 'reconciliation' | 'subscriptions' | 'sync' | 'intelligence' | 'bills' | 'rules' | 'vault' | 'dashboard-layout' | 'currency' | 'milestones' | 'audit' | 'health' | 'world'>('menu');
  upcomingRecurring = signal<RecurringRule[]>([]);
  upcomingSubscriptions = signal<SubscriptionItem[]>([]);
  dashboardWidgets = signal<DashboardWidgetConfig[]>([]);
  orderedDashboardWidgets = computed<DashboardWidgetConfig[]>(() => {
    const raw = this.dashboardWidgets();
    const list = raw && raw.length > 0 ? raw : [
      { id: 'balance_summary', title: 'ยอดเงินคงเหลือ & สรุปเดือนนี้', visible: true, size: 'full' as const, order: 1 },
      { id: 'weekly_chart', title: 'สรุปการเงินสัปดาห์นี้ (7 วัน)', visible: true, size: 'full' as const, order: 2 },
      { id: 'quick_intel', title: 'Spendly AI & พยากรณ์เงินสด', visible: true, size: 'compact' as const, order: 3 },
      { id: 'upcoming_bills', title: 'บิล & ค่าสมาชิกใกล้ถึงกำหนด', visible: true, size: 'compact' as const, order: 4 },
      { id: 'recent_transactions', title: 'รายการธุรกรรมล่าสุด', visible: true, size: 'full' as const, order: 5 }
    ];
    return [...list].filter(w => w.visible).sort((a, b) => a.order - b.order);
  });
  appPinCode = signal<string | null>(
    typeof localStorage !== 'undefined'
      ? (localStorage.getItem('spendly_app_pin_hash') || localStorage.getItem('spendly_app_pin'))
      : null
  );
  isPinLocked = signal<boolean>(
    typeof localStorage !== 'undefined' &&
      (!!localStorage.getItem('spendly_app_pin_hash') || !!(localStorage.getItem('spendly_app_pin') || '').match(/^\d{4}$/))
  );
  pinEntry = signal<string>('');
  pinError = signal<string | null>(null);
  pinSetupInput = '';

  privacyHideAmounts = signal<boolean>(typeof localStorage !== 'undefined' && localStorage.getItem('spendly_stealth_mode') === '1');
  showUnlinkConfirmModal = signal<boolean>(false);
  showClearDataModal = signal<boolean>(false);
  clearConfirmInput = '';

  profileNameInput = '';
  avatarPreviewUrl = signal<string | null>(null);
  isSavingProfile = signal<boolean>(false);
  showPwdFields = signal<boolean>(false);
  currentPwdInput = '';
  newPwdInput = '';
  confirmPwdInput = '';
  isChangingPwd = signal<boolean>(false);
  pwdFeedback = signal<{ message: string; isError: boolean } | null>(null);

  apiHealthStatus = signal<{ ok: boolean; text: string }>({ ok: true, text: 'พร้อมตรวจสอบ' });
  partnerInviteInput = '';
  isJoiningCouple = signal<boolean>(false);
  localSnapshots = signal<Array<{ createdAt: string; count: number; transactions: Transaction[] }>>([]);
  isLoadingSnapshots = signal<boolean>(false);

  walletSummaryList = computed(() => {
    const accounts = [
      { name: 'กระเป๋าสตางค์', aliases: ['กระเป๋าสตางค์', 'เงินสด'], icon: 'wallet' },
      { name: 'บัญชีธนาคาร', aliases: ['บัญชีธนาคาร', 'โอนจ่าย'], icon: 'building-2' },
      { name: 'บัตรเครดิต', aliases: ['บัตรเครดิต'], icon: 'credit-card' }
    ];
    return accounts.map(acc => {
      const matched = this.transactions().filter(t => acc.aliases.includes(t.paymentMethod || 'เงินสด'));
      const total = matched.reduce((s, t) => s + (t.transType === 'INCOME' ? t.amount : -t.amount), 0);
      return { name: acc.name, icon: acc.icon, count: matched.length, total };
    });
  });
  notifFilter = signal<'all' | 'budget' | 'goal' | 'other'>('all');
  notificationsCleared = signal<boolean>(false);
  showBackupModal = signal<boolean>(false);
  showNotifSettingsModal = signal<boolean>(false);
  settingsInfoModal = signal<{ title: string; items: string[] } | null>(null);
  alertBudget80Enabled = signal<boolean>(typeof localStorage !== 'undefined' ? localStorage.getItem('alert_budget_80') !== '0' : true);
  alertDuplicateEnabled = signal<boolean>(typeof localStorage !== 'undefined' ? localStorage.getItem('alert_duplicate') !== '0' : true);
  sheetTransType = signal<'EXPENSE' | 'INCOME'>('EXPENSE');
  duplicateConfirmed = signal<boolean>(false);
  coupleInitialMode = signal<'couple' | 'trip'>('couple');
  activeTrips = signal<TripLedger[]>([]);
  coupleStatus = signal<CoupleStatus | null>(null);
  splitWithPartner = signal<boolean>(false);
  showFilters = signal<boolean>(false);
  isInitialLoading = signal<boolean>(true);
  showFabSheet = signal<boolean>(false);

  // Pull-to-refresh state
  pullDistance = signal<number>(0);
  isRefreshing = signal<boolean>(false);
  private pullStartY = 0;
  private isPulling = false;

  // Swipe-to-action state
  swipedItemId = signal<number | null>(null);
  swipedDirection = signal<'left' | 'right' | null>(null);
  swipingItemId = signal<number | null>(null);
  swipeDragOffset = signal<number>(0);
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeBaseOffset = 0;
  private swipeMode: 'none' | 'horizontal' | 'vertical' = 'none';
  private budgetTracker = viewChild<BudgetTrackerComponent>('budgetTracker');

  filterTransType = signal<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  filterCategoryId = signal<number | null>(null);
  filterPaymentMethod = signal<string>('');
  filterStartDate = signal<string>('');
  filterEndDate = signal<string>('');
  searchKeyword = signal<string>('');
  searchScope = signal<'month' | 'all'>('month');

  popularHashtags = computed<string[]>(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const t of this.transactions()) {
      const tags = this.extractHashtags(t.description || '');
      for (const tag of tags) {
        const key = tag.toLowerCase();
        const prev = counts.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          counts.set(key, { label: tag, count: 1 });
        }
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
      .map(x => x.label);
  });

  hasActiveFilters = computed(() =>
    this.filterTransType() !== 'ALL' ||
    this.filterCategoryId() !== null ||
    this.filterPaymentMethod() !== '' ||
    this.filterStartDate() !== '' ||
    this.filterEndDate() !== '' ||
    this.searchKeyword().trim() !== ''
  );

  filteredTransactions = computed(() => {
    const type = this.filterTransType();
    const catId = this.filterCategoryId();
    const method = this.filterPaymentMethod().trim();
    const startDate = this.filterStartDate();
    const endDate = this.filterEndDate();
    const kw = this.searchKeyword().trim().toLowerCase();
    const scope = this.searchScope();
    const curMonthPrefix = new Date().toISOString().slice(0, 7);

    return this.transactions().filter(t => {
      if (type !== 'ALL' && t.transType !== type) return false;
      if (catId !== null && t.categoryID !== catId) return false;
      if (method && (t.paymentMethod || '') !== method) return false;
      if (startDate && (t.transDate || '') < startDate) return false;
      if (endDate && (t.transDate || '') > endDate) return false;
      if (kw) {
        if (scope === 'month' && !startDate && !endDate && !(t.transDate || '').startsWith(curMonthPrefix)) {
          return false;
        }
        const desc = (t.description || '').toLowerCase();
        const cat = (t.categoryName || '').toLowerCase();
        const pay = (t.paymentMethod || '').toLowerCase();
        const amtStr = String(t.amount);
        const amtFixed = t.amount.toFixed(2);
        if (
          !desc.includes(kw) &&
          !cat.includes(kw) &&
          !pay.includes(kw) &&
          !amtStr.includes(kw) &&
          !amtFixed.includes(kw)
        ) {
          return false;
        }
      }
      return true;
    });
  });

  private readonly SEMANTIC_KEYWORD_MAP: Array<{ triggers: string[]; expands: string[] }> = [
    {
      triggers: ['ข้าว', 'อาหาร', 'ของกิน', 'หิว', 'กิน', 'มื้อ', 'food'],
      expands: ['ข้าว', 'อาหาร', 'ก๋วยเตี๋ยว', 'ชาบู', 'หมูกระทะ', 'กาแฟ', 'น้ำ', 'ขนม', 'grab', 'line man', '7-eleven', 'food', 'มื้อเที่ยง', 'ชานม']
    },
    {
      triggers: ['เดินทาง', 'รถ', 'ค่ารถ', 'ขนส่ง', 'travel'],
      expands: ['เดินทาง', 'bts', 'mrt', 'วิน', 'แท็กซี่', 'grab', 'bolt', 'น้ำมัน', 'ทางด่วน', 'ยานพาหนะ', 'รถไฟฟ้า']
    },
    {
      triggers: ['ช้อป', 'ซื้อของ', 'ช้อปปิ้ง', 'shop'],
      expands: ['ช้อปปิ้ง', 'ช้อป', 'shopee', 'lazada', 'tiktok', '7-eleven', 'lotus', 'big c', 'ซื้อของ']
    },
    {
      triggers: ['เกม', 'เติมเกม', 'ไอที', 'it', 'game'],
      expands: ['เกม', 'เติมเกม', 'steam', 'roblox', 'app store', 'apple', 'ไอที', 'เน็ต']
    },
    {
      triggers: ['หอ', 'บ้าน', 'บิล', 'ที่พัก', 'ค่าเช่า'],
      expands: ['ค่าหอ', 'ค่าเช่า', 'ค่าไฟ', 'ค่าน้ำ', 'ค่าเน็ต', 'ที่พัก', 'บ้าน']
    }
  ];

  readonly APP_FEATURES_INDEX = [
    {
      id: 'vault',
      title: 'ตู้เซฟออมเงินร่วมกัน (Physics Bank Vault)',
      location: 'แท็บ คู่รัก & ออม • หยอดเหรียญฟิสิกส์ 3 มิติ',
      icon: 'piggy-bank',
      keywords: ['กระปุก', 'ออมเงิน', 'ตู้เซฟ', 'เก็บเงิน', 'vault', 'savings'],
      action: () => {
        this.switchTab('couple');
        setTimeout(() => this.coupleComp()?.activeCoupleModal.set('jars'), 120);
      }
    },
    {
      id: 'goals',
      title: 'เป้าหมายการออม & กราฟวิเคราะห์',
      location: 'แท็บ คู่รัก & ออม • Goals Analytics',
      icon: 'target',
      keywords: ['เป้าหมาย', 'กระปุกเป้าหมาย', 'เก็บเงินซื้อ', 'goal', 'goals', 'กราฟออม'],
      action: () => {
        this.switchTab('couple');
        setTimeout(() => document.querySelector('app-savings-goals')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
      }
    },
    {
      id: 'qr',
      title: 'การ์ด QR พร้อมเพย์เคลียร์ยอด 3 มิติ',
      location: 'แท็บ คู่รัก & ออม • Couple 3D QR Settlement',
      icon: 'qr-code',
      keywords: ['พร้อมเพย์', 'qr', 'เคลียร์ยอด', 'หารเงิน', 'โอนคืน', 'แฟน', 'คู่รัก', 'promptpay'],
      action: () => {
        this.switchTab('couple');
        setTimeout(() => this.coupleComp()?.openSettlementCard(), 150);
      }
    },
    {
      id: 'trip',
      title: 'โหมดสมุดบัญชีทริป & อีเวนต์',
      location: 'แท็บ คู่รัก & ออม / อื่นๆ • Trip & Event Ledger',
      icon: 'plane',
      keywords: ['ทริป', 'เที่ยว', 'เดินทางไกล', 'อีเวนต์', 'trip', 'event'],
      action: () => this.openActiveTripLedger()
    },
    {
      id: 'stats',
      title: 'กราฟสถิติ & สรุปรายรับ-รายจ่าย',
      location: 'แท็บ สถิติ • รายรับ vs รายจ่าย & สัดส่วน',
      icon: 'chart-column',
      keywords: ['กราฟ', 'สถิติ', 'สรุป', 'สัดส่วน', 'โดนัท', 'chart', 'stat', 'analytics'],
      action: () => this.switchTab('stats')
    },
    {
      id: 'ai-coach',
      title: 'พยากรณ์สิ้นเดือน & AI วิเคราะห์การเงิน',
      location: 'แท็บ สถิติ • AI Spending Coach',
      icon: 'sparkles',
      keywords: ['พยากรณ์', 'สิ้นเดือน', 'ai', 'วิเคราะห์', 'เช็กสภาพกระเป๋า', 'roast', 'ประหยัด'],
      action: () => {
        this.switchTab('stats');
        setTimeout(() => this.statsComp()?.statsMode.set('ai'), 120);
      }
    },
    {
      id: 'budget',
      title: 'ตั้งงบประมาณ & คุมเพดานรายหมวด',
      location: 'แท็บ อื่นๆ > งบประมาณ • Budgets',
      icon: 'sliders-horizontal',
      keywords: ['งบ', 'งบประมาณ', 'เพดาน', 'เกินงบ', 'budget'],
      action: () => this.switchTab('budget')
    },
    {
      id: 'scan',
      title: 'สแกนสลิปโอนเงิน & ใบเสร็จด้วย AI',
      location: 'ปุ่ม + ตรงกลาง • AI Slip Scanner',
      icon: 'scan-line',
      keywords: ['สแกน', 'สลิป', 'ใบเสร็จ', 'รูปภาพ', 'scan', 'slip'],
      action: () => this.showFabSheet.set(true)
    },
    {
      id: 'add',
      title: 'จดรายการใหม่ (รายรับ / รายจ่าย)',
      location: 'ปุ่ม + เพิ่มรายการ • Add Transaction',
      icon: 'plus',
      keywords: ['จด', 'เพิ่มรายการ', 'รายรับ', 'รายจ่าย', 'add'],
      action: () => this.openAddSheet()
    },
    {
      id: 'settings',
      title: 'ตั้งค่าพร้อมเพย์, สำรองข้อมูล & ถังขยะ',
      location: 'แท็บ อื่นๆ > ตั้งค่าบัญชี',
      icon: 'settings',
      keywords: ['ตั้งค่า', 'สำรองข้อมูล', 'backup', 'json', 'csv', 'ถังขยะ', 'กู้คืน', 'ธีม', 'dark', 'light'],
      action: () => this.openAccountSettings()
    }
  ];

  aiSearchAnswer = signal<{ summary: string; items: Transaction[] } | null>(null);
  isAiSearching = signal<boolean>(false);

  private expandSearchTerms(rawKeyword: string): string[] {
    const kw = rawKeyword.trim().toLowerCase();
    if (!kw) return [];
    const terms = new Set<string>([kw]);
    for (const group of this.SEMANTIC_KEYWORD_MAP) {
      if (group.triggers.some(tr => kw.includes(tr) || tr.includes(kw))) {
        for (const exp of group.expands) terms.add(exp.toLowerCase());
      }
    }
    return Array.from(terms);
  }

  private matchesTransactionTerms(t: Transaction, terms: string[]): boolean {
    if (terms.length === 0) return true;
    const haystack = [
      t.description || '',
      t.categoryName || '',
      t.paymentMethod || '',
      String(t.amount),
      t.amount.toFixed(2),
      t.transDate || '',
      t.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย'
    ].join(' ').toLowerCase();
    return terms.some(term => haystack.includes(term));
  }

  matchedAppFeatures = computed(() => {
    const kw = this.searchKeyword().trim().toLowerCase();
    if (!kw) return this.APP_FEATURES_INDEX;
    return this.APP_FEATURES_INDEX.filter(f =>
      f.title.toLowerCase().includes(kw) ||
      f.location.toLowerCase().includes(kw) ||
      f.keywords.some(k => k.includes(kw) || kw.includes(k))
    );
  });

  runFeatureShortcut(feat: { action: () => void }) {
    this.closeTopSearch();
    feat.action();
  }

  runAiDeepSearch() {
    const q = this.searchKeyword().trim().toLowerCase();
    if (!q) return;
    this.isAiSearching.set(true);

    const curMonth = new Date().toISOString().slice(0, 7);
    const wantsMonth = q.includes('เดือนนี้');
    const wantsIncome = q.includes('รายรับ') || q.includes('เงินเข้า');
    const wantsExpense = q.includes('รายจ่าย') || q.includes('จ่าย') || q.includes('ซื้อ');
    const wantsCouple = q.includes('แฟน') || q.includes('หาร') || q.includes('คู่รัก');

    const overMatch = q.match(/(?:เกิน|มากกว่า|>)\s*(\d+(?:\.\d+)?)/);
    const underMatch = q.match(/(?:ไม่เกิน|ต่ำกว่า|น้อยกว่า|<)\s*(\d+(?:\.\d+)?)/);
    const minAmt = overMatch ? Number(overMatch[1]) : null;
    const maxAmt = underMatch ? Number(underMatch[1]) : null;

    const cleanWords = q
      .replace(/เดือนนี้|มีอะไรบ้าง|ล่าสุด|ทั้งหมด|เกิน\s*\d+|มากกว่า\s*\d+|ไม่เกิน\s*\d+|ต่ำกว่า\s*\d+|น้อยกว่า\s*\d+/g, '')
      .trim();
    const semanticTerms = cleanWords ? this.expandSearchTerms(cleanWords) : [];

    const matched = this.transactions().filter(t => {
      if (wantsMonth && !(t.transDate || '').startsWith(curMonth)) return false;
      if (wantsIncome && !wantsExpense && t.transType !== 'INCOME') return false;
      if (wantsExpense && !wantsIncome && t.transType !== 'EXPENSE') return false;
      if (minAmt !== null && t.amount <= minAmt) return false;
      if (maxAmt !== null && t.amount >= maxAmt) return false;
      if (wantsCouple && !(t.description || '').includes('หาร')) return false;
      if (semanticTerms.length > 0 && !this.matchesTransactionTerms(t, semanticTerms)) return false;
      return true;
    });

    const total = matched.reduce((s, x) => s + x.amount, 0);
    const summary = matched.length > 0
      ? `AI คัดกรองพบ ${matched.length} รายการ รวมยอด ฿${total.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (ล่าสุด: ${matched[0].description || matched[0].categoryName} ฿${matched[0].amount.toLocaleString()})`
      : `AI ตรวจสอบรายการทั้งหมดแล้ว ไม่พบรายการที่ตรงเงื่อนไข "${this.searchKeyword().trim()}"`;

    this.aiSearchAnswer.set({ summary, items: matched });
    this.isAiSearching.set(false);
  }

  modalSearchState = computed(() => {
    const kw = this.searchKeyword().trim().toLowerCase();
    const scope = this.searchScope();
    const curMonthPrefix = new Date().toISOString().slice(0, 7);
    const terms = this.expandSearchTerms(kw);

    const allMatches = this.transactions().filter(t => this.matchesTransactionTerms(t, terms));
    if (scope === 'month') {
      const monthMatches = allMatches.filter(t => (t.transDate || '').startsWith(curMonthPrefix));
      if (kw && monthMatches.length === 0 && allMatches.length > 0) {
        return { items: allMatches, usedFallback: true };
      }
      return { items: monthMatches, usedFallback: false };
    }
    return { items: allMatches, usedFallback: false };
  });

  modalSearchResults = computed(() => this.modalSearchState().items);
  modalUsedFallback = computed(() => this.modalSearchState().usedFallback);

  modalSearchSummary = computed(() => {
    const list = this.modalSearchResults();
    let totalIncome = 0;
    let totalExpense = 0;
    for (const item of list) {
      if (item.transType === 'INCOME') totalIncome += item.amount;
      else totalExpense += item.amount;
    }
    return { count: list.length, totalIncome, totalExpense };
  });

  filteredSummary = computed(() => {
    const list = this.filteredTransactions();
    let totalIncome = 0;
    let totalExpense = 0;
    for (const item of list) {
      if (item.transType === 'INCOME') {
        totalIncome += item.amount;
      } else {
        totalExpense += item.amount;
      }
    }
    return {
      count: list.length,
      totalIncome,
      totalExpense
    };
  });

  visibleLimit = signal<number>(5);

  visibleTransactions = computed(() =>
    this.filteredTransactions().slice(0, this.visibleLimit())
  );

  remainingCount = computed(() =>
    Math.max(0, this.filteredTransactions().length - this.visibleLimit())
  );

  canCollapse = computed(() =>
    this.visibleLimit() > 5 && this.filteredTransactions().length > 5
  );

  categoryBreakdown = computed(() => {
    const expenses = this.transactions().filter(t => t.transType === 'EXPENSE');
    const totalExpense = expenses.reduce((sum, t) => sum + t.amount, 0);
    if (totalExpense === 0) return [];

    const grouped = new Map<string, number>();
    for (const item of expenses) {
      const current = grouped.get(item.categoryName) || 0;
      grouped.set(item.categoryName, current + item.amount);
    }

    return Array.from(grouped.entries())
      .map(([categoryName, amount]) => ({
        categoryName,
        amount,
        percentage: Math.round((amount / totalExpense) * 100)
      }))
      .sort((a, b) => b.amount - a.amount);
  });

  // Bottom Sheet / Modal state
  showFormSheet = signal<boolean>(false);
  editingId = signal<number | null>(null);
  editingOriginalItem = signal<Transaction | null>(null);
  sheetItem: TransactionRequest = this.createEmptyForm();
  isSaving = signal<boolean>(false);
  saveSuccess = signal<boolean>(false);
  isUploadingImage = signal<boolean>(false);
  isItemizing = signal<boolean>(false);
  itemizePreviewUrl = signal<string | null>(null);
  lastUploadedReceiptFile = signal<File | null>(null);
  lastDocumentType = signal<'transfer_slip' | 'receipt' | null>(null);
  parsedReceiptItems = signal<{ merchant: string; items: ReceiptItem[]; vatAndService: number; grandTotal: number } | null>(null);
  displayedSummary = signal<TransactionSummary>({ totalIncome: 0, totalExpense: 0, netBalance: 0 });
  private summaryRafId: number | null = null;
  itemizedReceipt = signal<{ merchant: string; items: ReceiptItem[]; vatAndService: number; grandTotal: number } | null>(null);
  itemizerSummary = computed(() => {
    const rec = this.itemizedReceipt();
    if (!rec) return { grandTotal: 0, myTotal: 0, partnerOwed: 0 };
    let mySub = 0;
    let partnerSub = 0;
    for (const item of rec.items) {
      if (item.splitMode === 'PARTNER') {
        partnerSub += item.price;
      } else if (item.splitMode === 'SPLIT') {
        mySub += item.price / 2;
        partnerSub += item.price / 2;
      } else {
        mySub += item.price;
      }
    }
    const itemsTotal = mySub + partnerSub;
    const vat = rec.vatAndService || 0;
    const myVat = itemsTotal > 0 ? (mySub / itemsTotal) * vat : vat / 2;
    const partnerVat = itemsTotal > 0 ? (partnerSub / itemsTotal) * vat : vat / 2;
    const myTotal = Number((mySub + myVat).toFixed(2));
    const partnerOwed = Number((partnerSub + partnerVat).toFixed(2));
    return {
      grandTotal: Number((rec.grandTotal || myTotal + partnerOwed).toFixed(2)),
      myTotal,
      partnerOwed
    };
  });
  displayedItemizerSummary = signal<{ grandTotal: number; myTotal: number; partnerOwed: number }>({
    grandTotal: 0,
    myTotal: 0,
    partnerOwed: 0
  });
  private itemizerRafId: number | null = null;
  private itemizerSummaryEffect = effect(() => {
    const target = this.itemizerSummary();
    untracked(() => this.animateItemizerSummary(target));
  });
  modalError = signal<string | null>(null);
  descError = signal<boolean>(false);
  amountError = signal<boolean>(false);

  isParsingSlip = signal<boolean>(false);
  isParsingText = signal<boolean>(false);
  quickAiText = signal<string>('');
  isListeningVoice = signal<boolean>(false);
  voiceTranscript = signal<string>('');
  voiceLevels = signal<number[]>([22, 34, 26, 44, 30, 38, 24, 32, 20, 28]);
  private pendingVoiceSplit = false;
  private speechRecognition: unknown = null;
  private voiceStream: MediaStream | null = null;
  private voiceAudioCtx: AudioContext | null = null;
  private voiceRafId: number | null = null;

  cardTiltX = signal<number>(0);
  cardTiltY = signal<number>(0);
  cardGlareX = signal<number>(50);
  cardGlareY = signal<number>(50);
  balanceCardTheme = computed<'platinum' | 'midnight' | 'crimson'>(() => {
    const s = this.summary();
    const inc = Number(s.totalIncome || 0);
    const exp = Number(s.totalExpense || 0);
    const net = Number(s.netBalance || 0);
    if (net < 0 || (inc > 0 && exp / inc > 0.95) || (inc === 0 && exp > 0)) {
      return 'crimson';
    }
    if (inc > 0 && exp / inc > 0.6) {
      return 'midnight';
    }
    return 'platinum';
  });
  slipStatus = signal<{ isError: boolean; message: string } | null>(null);
  viewingSlipUrl = signal<string | null>(null);
  aiCategoryStatus = signal<'idle' | 'analyzing' | 'done'>('idle');
  undoToast = signal<{ transID: number; label: string } | null>(null);
  isRestoring = signal<boolean>(false);
  showTrashModal = signal<boolean>(false);
  showPromptPayModal = signal<boolean>(false);
  settingsPromptPayInput = '';
  isSavingPromptPay = signal<boolean>(false);
  isLoadingTrash = signal<boolean>(false);
  trashItems = signal<TrashTransaction[]>([]);
  trashError = signal<string | null>(null);
  trashActionId = signal<number | null>(null);
  trashNowMs = signal<number>(Date.now());
  private undoTimer: ReturnType<typeof setTimeout> | null = null;
  private trashCountdownTimer: ReturnType<typeof setInterval> | null = null;
  private destroyRef = inject(DestroyRef);
  private descriptionInput$ = new Subject<string>();
  private isCategoryManuallySet = false;
  private walletAnim = viewChild<WalletAnimationComponent>('walletAnim');
  private cashFlight = viewChild<CashFlightOverlayComponent>('cashFlight');
  private balanceCardRef = viewChild<ElementRef<HTMLElement>>('balanceCard');
  private homeSearchInputRef = viewChild<ElementRef<HTMLInputElement>>('homeSearchInput');
  private coupleComp = viewChild<CoupleComponent>('coupleComp');
  private statsComp = viewChild<StatsChartsComponent>('statsComp');
  isSearchOpen = signal<boolean>(false);
  homePeriod = signal<'week' | 'month'>('month');
  activeStoryKey = signal<'alert' | 'tip' | 'success' | 'couple' | null>(null);
  budgetsList = signal<Budget[]>([]);
  savingJarsList = signal<SavingJar[]>([]);
  balanceCardImpact = signal<'INCOME' | 'EXPENSE' | null>(null);
  slipAiScanned = signal<boolean>(false);
  fabRippling = signal<boolean>(false);
  navPillCol = computed(() => {
    switch (this.activeTab()) {
      case 'stats': return 1;
      case 'couple': return 3;
      case 'more':
      case 'budget': return 4;
      default: return 0;
    }
  });

  monthOverMonthDelta = computed(() => {
    const now = new Date();
    const curPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    let curNet = 0;
    let prevNet = 0;
    for (const t of this.transactions()) {
      const d = (t.transDate || '').slice(0, 7);
      const signed = t.transType === 'INCOME' ? t.amount : -t.amount;
      if (d === curPrefix) curNet += signed;
      else if (d === prevPrefix) prevNet += signed;
    }
    return curNet - prevNet;
  });

  weeklyBarData = computed(() => {
    const labels = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
    const now = new Date();
    const todayIdx = now.getDay();
    const sunday = new Date(now);
    sunday.setDate(now.getDate() - todayIdx);

    const totals = new Array<number>(7).fill(0);
    const dayKeys = labels.map((_, i) => {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });

    for (const t of this.transactions()) {
      if (t.transType !== 'EXPENSE') continue;
      const idx = dayKeys.indexOf((t.transDate || '').slice(0, 10));
      if (idx >= 0) totals[idx] += t.amount;
    }

    const maxVal = Math.max(1, ...totals);
    return labels.map((label, i) => ({
      label,
      amount: totals[i],
      pct: totals[i] > 0 ? Math.max(14, Math.round((totals[i] / maxVal) * 100)) : 8,
      isToday: i === todayIdx
    }));
  });

  weeklyBarTotal = computed(() =>
    this.weeklyBarData().reduce((sum, d) => sum + d.amount, 0)
  );

  filteredSheetCategories = computed(() => {
    const targetType = this.sheetTransType();
    const filtered = this.categories().filter(c => c.transType === targetType);
    return filtered.length > 0 ? filtered : this.categories();
  });

  sheetCategoryTiles = computed(() => {
    const cats = this.filteredSheetCategories();
    const fallbackId = cats[0] ? Number(cats[0].categoryID) : 1;
    const findId = (keywords: string[]) => {
      const hit = cats.find(c => keywords.some(k => c.categoryName.toLowerCase().includes(k)));
      return hit ? Number(hit.categoryID) : fallbackId;
    };

    if (this.sheetTransType() === 'INCOME') {
      const incomePalette = [
        { bg: '#DCFCE7', fg: '#15803D', icon: 'banknote' },
        { bg: '#DBEAFE', fg: '#1D4ED8', icon: 'briefcase' },
        { bg: '#FEF3C7', fg: '#B45309', icon: 'gift' },
        { bg: '#E0E7FF', fg: '#4338CA', icon: 'trending-up' }
      ];
      return cats.slice(0, 8).map((c, idx) => ({
        label: c.categoryName,
        categoryId: Number(c.categoryID),
        ...incomePalette[idx % incomePalette.length]
      }));
    }

    return [
      { label: 'อาหาร', categoryId: findId(['อาหาร', 'กิน', 'เครื่องดื่ม', 'food']), icon: 'utensils', bg: '#FFEDD5', fg: '#EA580C' },
      { label: 'ช้อปปิ้ง', categoryId: findId(['ช้อป', 'ซื้อ', 'เสื้อผ้า', 'shop']), icon: 'shopping-bag', bg: '#FCE7F3', fg: '#DB2777' },
      { label: 'เดินทาง', categoryId: findId(['เดินทาง', 'รถไฟ', 'ขนส่ง', 'travel', 'bts']), icon: 'train-front', bg: '#DBEAFE', fg: '#2563EB' },
      { label: 'ที่พัก', categoryId: findId(['บ้าน', 'ที่พัก', 'เช่า', 'น้ำ', 'ไฟ', 'home']), icon: 'home', bg: '#E0E7FF', fg: '#4F46E5' },
      { label: 'ยานพาหนะ', categoryId: findId(['รถ', 'น้ำมัน', 'ยานพาหนะ', 'car']), icon: 'car', bg: '#DCFCE7', fg: '#16A34A' },
      { label: 'ไอที', categoryId: findId(['ไอที', 'เทค', 'เน็ต', 'มือถือ', 'it', 'เกม']), icon: 'laptop', bg: '#F3E8FF', fg: '#7C3AED' },
      { label: 'ของขวัญ', categoryId: findId(['ของขวัญ', 'แฟน', 'ให้', 'gift']), icon: 'gift', bg: '#FEE2E2', fg: '#DC2626' },
      { label: 'อื่นๆ', categoryId: findId(['อื่น', 'ทั่วไป', 'other']), icon: 'layers', bg: '#F1F5F9', fg: '#475569' }
    ];
  });

  sheetQuickTags = computed(() => {
    const base = ['#มื้อเที่ยง', '#กาแฟ', '#เดินทาง'];
    const merged = [...base];
    for (const tag of this.popularHashtags()) {
      if (!merged.includes(tag) && merged.length < 7) {
        merged.push(tag);
      }
    }
    return merged;
  });

  duplicateCandidate = computed<Transaction | null>(() => {
    if (this.editingId() !== null) return null;
    const desc = (this.sheetItem.description || '').trim().toLowerCase();
    const amt = Number(this.sheetItem.amount || 0);
    const date = (this.sheetItem.transDate || '').slice(0, 10);
    if (!desc || amt <= 0 || !date) return null;

    return this.transactions().find(t =>
      (t.transDate || '').slice(0, 10) === date &&
      Math.abs(Number(t.amount) - amt) < 0.01 &&
      (t.description || '').trim().toLowerCase() === desc
    ) ?? null;
  });

  readNotificationIds = signal<string[]>(this.loadReadNotificationIds());

  private loadReadNotificationIds(): string[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem('spendly_read_notifications');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  private persistReadNotificationIds(ids: string[]) {
    this.readNotificationIds.set(ids);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('spendly_read_notifications', JSON.stringify(ids));
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  isNotificationRead(id: string): boolean {
    return this.readNotificationIds().includes(id);
  }

  markNotificationRead(id: string) {
    if (this.isNotificationRead(id)) return;
    this.persistReadNotificationIds([...this.readNotificationIds(), id]);
  }

  notificationsList = computed(() => {
    const items: Array<{
      id: string;
      category: 'budget' | 'goal' | 'other';
      color: 'red' | 'green' | 'yellow' | 'blue';
      icon: string;
      title: string;
      message: string;
      time: string;
      actionTab?: 'budget' | 'couple' | 'stats' | 'more';
      actionLabel?: string;
    }> = [];

    const curMonth = new Date().toISOString().slice(0, 7);
    const monthTxs = this.transactions().filter(t => (t.transDate || '').startsWith(curMonth));

    // 1. Duplicate Transaction Detection across same day + amount + description
    const seen = new Map<string, Transaction>();
    for (const t of this.transactions()) {
      const key = `${(t.transDate || '').slice(0, 10)}|${Number(t.amount).toFixed(2)}|${(t.description || '').trim().toLowerCase()}`;
      const first = seen.get(key);
      if (first) {
        items.push({
          id: `tx-dup-${t.transID}`,
          category: 'other',
          color: 'red',
          icon: 'alert-circle',
          title: 'ตรวจพบรายการที่อาจบันทึกซ้ำ',
          message: `รายการ "${t.description}" ยอด ฿${t.amount.toLocaleString()} ซ้ำกันในวันที่ ${this.formatShortDate(t.transDate)}`,
          time: this.formatShortDate(t.transDate)
        });
      } else {
        seen.set(key, t);
      }
    }

    // 2. Budget alerts
    for (const b of this.budgetsList()) {
      const spent = monthTxs
        .filter(t => t.transType === 'EXPENSE' && Number(t.categoryID) === Number(b.categoryId))
        .reduce((s, t) => s + t.amount, 0);
      if (b.monthlyLimit > 0 && spent >= b.monthlyLimit * 0.8) {
        const pct = Math.round((spent / b.monthlyLimit) * 100);
        const type = pct >= 100 ? 'over' : 'warn';
        items.push({
          id: `budget-${type}-${b.categoryId}-${curMonth}`,
          category: 'budget',
          color: 'red',
          icon: 'alert-triangle',
          title: pct >= 100 ? `ใช้จ่ายเกินงบหมวด${b.categoryName}!` : `งบหมวด${b.categoryName}ใกล้เต็มแล้ว (${pct}%)`,
          message: `ใช้ไปแล้ว ฿${spent.toLocaleString()} จากงบ ฿${b.monthlyLimit.toLocaleString()}`,
          time: 'เดือนนี้',
          actionTab: 'budget',
          actionLabel: 'ดูงบประมาณ'
        });
      }
    }

    // 3. Recent income notifications
    for (const inc of monthTxs.filter(t => t.transType === 'INCOME').slice(0, 2)) {
      items.push({
        id: `tx-inc-${inc.transID}`,
        category: 'other',
        color: 'green',
        icon: 'arrow-down-left',
        title: `รายรับเข้า: ${inc.description || inc.categoryName}`,
        message: `บันทึกยอด +฿${inc.amount.toLocaleString()} เรียบร้อยแล้ว`,
        time: this.formatShortDate(inc.transDate)
      });
    }

    // 4. Savings jar goal milestone
    for (const jar of this.savingJarsList()) {
      if (jar.targetAmount > 0 && jar.currentAmount >= jar.targetAmount * 0.8) {
        const pct = Math.min(100, Math.round((jar.currentAmount / jar.targetAmount) * 100));
        const type = pct >= 100 ? 'done' : 'near';
        items.push({
          id: `goal-${type}-${jar.jarId}-${curMonth}`,
          category: 'goal',
          color: 'yellow',
          icon: 'target',
          title: pct >= 100 ? `เก็บเงินถึงเป้าหมาย "${jar.title}" แล้ว!` : `เป้าหมาย "${jar.title}" ใกล้สำเร็จ (${pct}%)`,
          message: `สะสมได้ ฿${jar.currentAmount.toLocaleString()} / ฿${jar.targetAmount.toLocaleString()}`,
          time: 'ตู้เซฟออมเงิน',
          actionTab: 'couple',
          actionLabel: 'เปิดดูเป้าหมาย'
        });
      }
    }

    // 5. AI Insight Tip
    const expenseByCat = new Map<string, number>();
    for (const t of monthTxs.filter(x => x.transType === 'EXPENSE')) {
      expenseByCat.set(t.categoryName, (expenseByCat.get(t.categoryName) ?? 0) + t.amount);
    }
    const topCat = Array.from(expenseByCat.entries()).sort((a, b) => b[1] - a[1])[0];
    if (topCat) {
      items.push({
        id: `ai-insight-${curMonth}`,
        category: 'other',
        color: 'blue',
        icon: 'sparkles',
        title: 'คำแนะนำจาก AI Insight',
        message: `เดือนนี้คุณใช้จ่ายหมวด "${topCat[0]}" สูงที่สุด (฿${topCat[1].toLocaleString()}) ลองตั้งเป้าลดลง 15% ในเดือนถัดไป`,
        time: 'AI วิเคราะห์',
        actionTab: 'stats',
        actionLabel: 'ดูสถิติ'
      });
    }

    for (const r of this.upcomingRecurring().slice(0, 3)) {
      items.push({
        id: `rec-up-${r.recurringId}-${r.nextRunDate}`,
        category: 'other',
        color: 'yellow',
        icon: 'repeat',
        title: `รายการประจำใกล้ถึงกำหนด: ${r.title}`,
        message: `฿${r.amount.toLocaleString()} กำหนดวันที่ ${formatThaiShortDate(r.nextRunDate)}`,
        time: 'รายการประจำ',
        actionTab: 'more',
        actionLabel: 'จัดการรายการประจำ'
      });
    }

    for (const s of this.upcomingSubscriptions().slice(0, 3)) {
      items.push({
        id: `sub-up-${s.subscriptionId}-${s.nextBillingDate}`,
        category: 'other',
        color: 'yellow',
        icon: 'credit-card',
        title: `ค่าสมาชิกใกล้ต่ออายุ: ${s.serviceName}`,
        message: `฿${s.amount.toLocaleString()} กำหนดตัดรอบ ${formatThaiShortDate(s.nextBillingDate)}`,
        time: 'ค่าสมาชิก',
        actionTab: 'more',
        actionLabel: 'ดูค่าสมาชิก'
      });
    }

    return items;
  });

  filteredNotifications = computed(() => {
    const f = this.notifFilter();
    const list = this.notificationsList();
    return f === 'all' ? list : list.filter(n => n.category === f);
  });

  unreadAlertCount = computed(() => {
    const readSet = new Set(this.readNotificationIds());
    return this.notificationsList().filter(n => !readSet.has(n.id)).length;
  });
  private lastWalletAnim: { type: WalletFlowType; amount: number } = { type: 'รายรับ', amount: 500 };

  listAnimGen = signal<number>(0);
  newestHighlightType = signal<'INCOME' | 'EXPENSE' | null>(null);
  exitingItemId = signal<number | null>(null);
  private highlightTimer: ReturnType<typeof setTimeout> | null = null;

  isDarkMode = signal<boolean>(false);
  showSettingsMenu = signal<boolean>(false);
  showSplitBillModal = signal<boolean>(false);
  streakIgniting = signal<boolean>(false);
  streakTip = signal<string | null>(null);
  private streakTimer: ReturnType<typeof setTimeout> | null = null;
  private streakTipTimer: ReturnType<typeof setTimeout> | null = null;

  streakInfo = computed(() => {
    const dateSet = new Set<string>();
    for (const t of this.transactions()) {
      const d = (t.transDate || '').slice(0, 10);
      if (d) dateSet.add(d);
    }

    const today = new Date();
    const todayKey = this.formatDateKey(today);
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterdayKey = this.formatDateKey(yesterday);

    const hasLoggedToday = dateSet.has(todayKey);
    let count = 0;
    let cursor: Date | null = null;

    if (hasLoggedToday) {
      cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    } else if (dateSet.has(yesterdayKey)) {
      cursor = yesterday;
    }

    while (cursor && dateSet.has(this.formatDateKey(cursor))) {
      count++;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
    }

    return { count, hasLoggedToday };
  });

  typeSliderTransform = computed(() => {
    switch (this.filterTransType()) {
      case 'INCOME': return 'translateX(100%)';
      case 'EXPENSE': return 'translateX(200%)';
      default: return 'translateX(0%)';
    }
  });

  // Delete Modal state
  showDeleteModal = signal<boolean>(false);
  selectedItem = signal<Transaction | null>(null);
  deleteError = signal<string | null>(null);
  isDeleting = signal<boolean>(false);

  private syncRecurringOnBoot() {
    this.http.post<{ createdCount?: number }>(`${environment.apiUrl}/Recurring/process-due`, {}).subscribe({
      next: (res) => {
        if (res?.createdCount && res.createdCount > 0) {
          this.loadData();
          this.loadSummary();
          this.toastService.show(`บันทึกรายการประจำอัตโนมัติ ${res.createdCount} รายการ`, 'success');
        }
        this.http.get<{ upcoming?: RecurringRule[] }>(`${environment.apiUrl}/Recurring`).subscribe({
          next: (ov) => this.upcomingRecurring.set(ov?.upcoming || []),
          error: () => {}
        });
        this.http.post<{ createdCount?: number }>(`${environment.apiUrl}/Subscriptions/process-due`, {}).subscribe({
          next: (subRes) => {
            if (subRes?.createdCount && subRes.createdCount > 0) {
              this.loadData();
              this.loadSummary();
            }
          },
          error: () => {}
        });
        this.http.get<{ upcomingRenewals?: SubscriptionItem[] }>(`${environment.apiUrl}/Subscriptions`).subscribe({
          next: (ov) => this.upcomingSubscriptions.set(ov?.upcomingRenewals || []),
          error: () => {}
        });
        this.http.get<{ widgets?: DashboardWidgetConfig[] }>(`${environment.apiUrl}/dashboard-layout`).subscribe({
          next: (dl) => this.dashboardWidgets.set(dl?.widgets || []),
          error: () => {}
        });
      },
      error: () => {}
    });
  }

  ngOnInit() {
    this.initTheme();
    this.authService.refreshProfile().subscribe({ error: () => { } });
    this.loadCategories();
    this.loadData();
    this.loadSummary();
    this.loadCoupleStatus();
    this.loadActiveTrips();
    this.loadHomeBudgetsAndJars();
    this.syncRecurringOnBoot();
    this.signalrService.start();
    this.initCardOrientationListener();
    this.destroyRef.onDestroy(() => this.stopVoiceCapture(false));
    this.signalrService.syncEvents$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(ev => {
        this.toastService.show(ev.message || 'แฟนอัปเดตข้อมูลคู่รักแล้ว', 'couple');
        this.loadData();
        this.loadSummary();
        this.loadCoupleStatus();
        this.loadActiveTrips();
        this.loadHomeBudgetsAndJars();
    this.syncRecurringOnBoot();
      });

    this.descriptionInput$
      .pipe(
        map(v => v.trim()),
        debounceTime(700),
        distinctUntilChanged(),
        filter(text => text.length >= 2 && !this.isCategoryManuallySet && this.showFormSheet()),
        tap(() => this.aiCategoryStatus.set('analyzing')),
        switchMap(text =>
          this.transactionService.parseText(text).pipe(
            catchError(() => {
              this.aiCategoryStatus.set('idle');
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(res => {
        if (this.isCategoryManuallySet || !this.showFormSheet()) {
          this.aiCategoryStatus.set('idle');
          return;
        }
        this.sheetItem.categoryID = this.resolveCategoryId(res.categoryId, res.type);
        this.aiCategoryStatus.set('done');
      });
  }

  private createEmptyForm(): TransactionRequest {
    return {
      transDate: new Date().toISOString().split('T')[0],
      categoryID: 2,
      description: '',
      amount: 0,
      paymentMethod: 'เงินสด',
      imageUrl: null,
      slipUrl: null
    };
  }

  getFullImageUrl(imageUrl?: string | null): string | null {
    return this.transactionService.resolveImageUrl(imageUrl);
  }

  openSlipViewer(slipUrl?: string | null) {
    if (!slipUrl) return;
    this.viewingSlipUrl.set(slipUrl);
  }

  closeSlipViewer() {
    this.viewingSlipUrl.set(null);
  }

  getCategoryIcon(categoryName: string, transType: string): string {
    const name = (categoryName || '').toLowerCase();
    if (name.includes('อาหาร') || name.includes('เครื่องดื่ม')) return '🍽️';
    if (name.includes('เดินทาง') || name.includes('bts')) return '🚆';
    if (name.includes('เกม') || name.includes('ไอที')) return '🎮';
    if (name.includes('ช้อปปิ้ง') || name.includes('ของใช้')) return '🛍️';
    if (name.includes('ฟรีแลนซ์') || name.includes('พิเศษ')) return '💼';
    if (name.includes('เงินเดือน') || transType === 'INCOME') return '💰';
    return '🧾';
  }

  replayLastWalletAnimation() {
    this.walletAnim()?.trigger(this.lastWalletAnim.type, this.lastWalletAnim.amount);
  }

  private initTheme() {
    const saved = localStorage.getItem('et_theme');
    const useDark = saved === 'dark';
    this.applyTheme(useDark);
  }

  userLevel = computed(() => {
    const xp = this.transactions().length * 15 + this.streakInfo().count * 25;
    const level = Math.floor(xp / 150) + 1;
    const xpInLevel = xp % 150;
    const xpNext = 150;
    const pct = Math.min(100, Math.round((xpInLevel / xpNext) * 100));
    const title = level >= 6 ? 'เซียนบริหารเงิน' : level >= 3 ? 'นักออมมือโปร' : 'นักจดมือใหม่';
    return { level, xp, xpInLevel, xpNext, pct, title };
  });

  totalJarSavings = computed(() =>
    this.savingJarsList().reduce((sum, j) => sum + Number(j.currentAmount || 0), 0)
  );

  periodSpending = computed(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const weekStartKey = this.formatDateKey(weekAgo);
    const period = this.homePeriod();

    let spent = 0;
    let income = 0;
    for (const t of this.transactions()) {
      const d = (t.transDate || '').slice(0, 10);
      const inRange = period === 'week' ? d >= weekStartKey : d.startsWith(monthPrefix);
      if (!inRange) continue;
      if (t.transType === 'EXPENSE') spent += t.amount;
      else income += t.amount;
    }
    return { spent, income };
  });

  spendingGauge = computed(() => {
    const monthTotalBudget = this.budgetsList().reduce((s, b) => s + Number(b.monthlyLimit || 0), 0);
    const hasBudget = monthTotalBudget > 0;
    const period = this.homePeriod();
    const rawLimit = hasBudget
      ? (period === 'week' ? monthTotalBudget / 4 : monthTotalBudget)
      : Math.max(1, this.periodSpending().income);

    const spent = this.periodSpending().spent;
    const pct = rawLimit > 0 ? Math.min(100, (spent / rawLimit) * 100) : 0;
    const arcLen = 270.18;
    const dashOffset = Number((arcLen - (arcLen * pct) / 100).toFixed(1));
    const color = pct >= 100 ? '#EF4444' : pct >= 75 ? '#F59E0B' : '#10B981';
    const tone = pct >= 100 ? 'danger' : pct >= 75 ? 'warning' : 'safe';

    return { hasBudget, spent, limit: rawLimit, pct, arcLen, dashOffset, color, tone };
  });

  coupleHighlightIous = signal<{ netBalance: number; items: Array<{ iouId: number; description: string; splitAmount: number }> }>({ netBalance: 0, items: [] });

  budgetAlertItems = computed(() => {
    const curMonth = new Date().toISOString().slice(0, 7);
    const monthTxs = this.transactions().filter(t => t.transType === 'EXPENSE' && (t.transDate || '').startsWith(curMonth));
    const list: Array<{ categoryId: number; categoryName: string; spent: number; limit: number; pct: number }> = [];
    for (const b of this.budgetsList()) {
      if (b.monthlyLimit <= 0) continue;
      const spent = monthTxs
        .filter(t => Number(t.categoryID) === Number(b.categoryId))
        .reduce((s, t) => s + t.amount, 0);
      const pct = (spent / b.monthlyLimit) * 100;
      if (pct >= 80) {
        list.push({ categoryId: b.categoryId, categoryName: b.categoryName, spent, limit: b.monthlyLimit, pct });
      }
    }
    return list.sort((a, b) => b.pct - a.pct);
  });

  aiHighlightData = computed(() => {
    const now = new Date();
    const curMonth = now.toISOString().slice(0, 7);
    const monthExpenses = this.transactions().filter(t => t.transType === 'EXPENSE' && (t.transDate || '').startsWith(curMonth));
    const monthIncome = this.transactions()
      .filter(t => t.transType === 'INCOME' && (t.transDate || '').startsWith(curMonth))
      .reduce((s, t) => s + t.amount, 0);
    const monthSpent = monthExpenses.reduce((s, t) => s + t.amount, 0);

    const catMap = new Map<string, number>();
    for (const t of monthExpenses) {
      catMap.set(t.categoryName, (catMap.get(t.categoryName) ?? 0) + t.amount);
    }
    const top = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0];

    const msDay = 86400000;
    const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let thisWeekSpent = 0;
    let lastWeekSpent = 0;
    for (const t of this.transactions()) {
      if (t.transType !== 'EXPENSE') continue;
      const dMs = new Date((t.transDate || '').slice(0, 10)).getTime();
      const diff = (todayMs - dMs) / msDay;
      if (diff >= 0 && diff < 7) thisWeekSpent += t.amount;
      else if (diff >= 7 && diff < 14) lastWeekSpent += t.amount;
    }

    let weekComparisonText = `สัปดาห์นี้ใช้ไป ฿${thisWeekSpent.toLocaleString('th-TH', { maximumFractionDigits: 0 })}`;
    if (lastWeekSpent > 0) {
      const pctDiff = Math.round(((thisWeekSpent - lastWeekSpent) / lastWeekSpent) * 100);
      weekComparisonText = pctDiff >= 0
        ? `เพิ่มขึ้น +${pctDiff}% จากสัปดาห์ก่อน (฿${thisWeekSpent.toLocaleString('th-TH', { maximumFractionDigits: 0 })})`
        : `ลดลง ${Math.abs(pctDiff)}% จากสัปดาห์ก่อน (฿${thisWeekSpent.toLocaleString('th-TH', { maximumFractionDigits: 0 })})`;
    }

    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const remainingDays = Math.max(1, daysInMonth - now.getDate() + 1);
    const totalBudget = this.budgetsList().reduce((s, b) => s + (b.monthlyLimit || 0), 0);
    const cap = totalBudget > 0 ? totalBudget : monthIncome;
    const dailyRecommended = cap > monthSpent ? (cap - monthSpent) / remainingDays : 0;

    return {
      topCategory: top?.[0] || null,
      topAmount: top?.[1] || 0,
      weekComparisonText,
      dailyRecommended
    };
  });

  completedJarsList = computed(() =>
    this.savingJarsList().filter(j => j.targetAmount > 0 && j.currentAmount >= j.targetAmount)
  );

  coupleHighlightSummary = computed(() => {
    const net = this.coupleHighlightIous().netBalance;
    return { netBalance: net, absNet: Math.abs(net) };
  });

  coupleHighlightIouItems = computed(() => this.coupleHighlightIous().items);

  toggleStoryAlert(key: 'alert' | 'tip' | 'success' | 'couple') {
    const next = this.activeStoryKey() === key ? null : key;
    this.activeStoryKey.set(next);
    if (next === 'couple' && this.coupleStatus()?.isLinked) {
      this.transactionService.getCoupleIous().subscribe({
        next: (res) => this.coupleHighlightIous.set({ netBalance: res.netBalance, items: res.items || [] }),
        error: () => { }
      });
    }
  }

  focusModalSearch() {
    const el = this.homeSearchInputRef()?.nativeElement;
    if (el) el.focus();
  }

  toggleTopSearch() {
    if (this.isSearchOpen()) {
      this.closeTopSearch();
      return;
    }
    this.isNotificationOpen.set(false);
    this.activeStoryKey.set(null);
    this.showFabSheet.set(false);
    this.isSearchOpen.set(true);
    setTimeout(() => {
      const el = this.homeSearchInputRef()?.nativeElement;
      if (el) {
        el.focus();
      }
    }, 60);
  }

  closeTopSearch() {
    this.isSearchOpen.set(false);
    if (this.searchKeyword()) {
      this.searchKeyword.set('');
      this.bumpListAnim();
    }
  }

  loadHomeBudgetsAndJars() {
    this.transactionService.getBudgets().subscribe({
      next: (list) => this.budgetsList.set(list),
      error: () => { }
    });
    this.transactionService.getSavingJars().subscribe({
      next: (jars) => this.savingJarsList.set(jars),
      error: () => { }
    });
  }

  toggleDarkMode(event?: MouseEvent) {
    const next = !this.isDarkMode();
    localStorage.setItem('et_theme', next ? 'dark' : 'light');

    if (typeof document === 'undefined') {
      this.applyTheme(next);
      return;
    }

    let x = typeof window !== 'undefined' ? window.innerWidth - 52 : 320;
    let y = 28;
    if (event) {
      const targetEl = event.currentTarget as HTMLElement | null;
      if (targetEl) {
        const rect = targetEl.getBoundingClientRect();
        x = Math.round(rect.left + rect.width / 2);
        y = Math.round(rect.top + rect.height / 2);
      } else if (event.clientX || event.clientY) {
        x = event.clientX;
        y = event.clientY;
      }
    }
    document.documentElement.style.setProperty('--theme-x', `${x}px`);
    document.documentElement.style.setProperty('--theme-y', `${y}px`);

    const docWithTransition = document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> };
    };
    const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (typeof docWithTransition.startViewTransition === 'function' && !reduceMotion) {
      docWithTransition.startViewTransition(() => {
        this.applyTheme(next);
      });
    } else {
      this.applyTheme(next);
    }
  }

  private applyTheme(dark: boolean) {
    this.isDarkMode.set(dark);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark-theme', dark);
    }
  }

  onStreakBadgeClick() {
    if (this.streakInfo().hasLoggedToday) {
      this.triggerStreakIgnite();
      this.showStreakToast(`จดบัญชีต่อเนื่อง ${this.streakInfo().count} วันติด!`);
      return;
    }
    this.showStreakToast('จดรายการแรกของวันนี้เพื่อต่อ Streak!');
  }

  private showStreakToast(message: string) {
    this.streakTip.set(message);
    if (this.streakTipTimer !== null) clearTimeout(this.streakTipTimer);
    this.streakTipTimer = setTimeout(() => {
      this.streakTip.set(null);
      this.streakTipTimer = null;
    }, 3000);
  }

  private triggerStreakIgnite() {
    if (this.streakTimer !== null) clearTimeout(this.streakTimer);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(50);
    }
    this.streakIgniting.set(false);
    requestAnimationFrame(() => {
      this.streakIgniting.set(true);
      this.streakTimer = setTimeout(() => {
        this.streakIgniting.set(false);
        this.streakTimer = null;
      }, 1550);
    });
  }

  openExpenseFromSplitBill(payload: SplitSavePayload) {
    this.showSplitBillModal.set(false);
    this.editingId.set(null);
    this.editingOriginalItem.set(null);
    this.isCategoryManuallySet = false;
    this.splitWithPartner.set(false);
    this.aiCategoryStatus.set('idle');
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    const base = this.createEmptyForm();
    const foodCat = this.categories().find(c =>
      c.transType === 'EXPENSE' && c.categoryName.includes('อาหาร')
    ) ?? this.categories().find(c => c.transType === 'EXPENSE');

    this.sheetItem = {
      ...base,
      categoryID: foodCat ? Number(foodCat.categoryID) : base.categoryID,
      amount: payload.amount,
      description: payload.description,
      paymentMethod: 'โอนจ่าย'
    };

    this.slipStatus.set({
      isError: false,
      message: `นำยอดส่วนของคุณ (${payload.amount.toFixed(2)} บาท) จากตัวช่วยหารบิลมาใส่ในฟอร์มแล้ว`
    });
    this.showFormSheet.set(true);
  }

  private formatDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  logout() {
    this.authService.logout();
  }

  loadCategories() {
    this.transactionService.getCategories().subscribe(res => {
      this.categories.set(res);
    });
  }

  loadData() {
    this.transactionService
      .getTransactions(null, '', '', '', '')
      .subscribe({
        next: (res) => {
          this.transactions.set(res);
          this.isInitialLoading.set(false);
          this.bumpListAnim();
          this.autoBackupService.scheduleStartupCheck(res);
        },
        error: () => {
          this.isInitialLoading.set(false);
        }
      });
  }

  loadCoupleStatus() {
    this.transactionService.getCoupleStatus().subscribe({
      next: (st) => this.coupleStatus.set(st)
    });
  }

  isSelectedExpenseCategory(): boolean {
    const cat = this.categories().find(c => Number(c.categoryID) === Number(this.sheetItem.categoryID));
    return !cat || cat.transType !== 'INCOME';
  }

  openSpendlyWorld() {
    this.switchTab('more');
    this.moreView.set('world');
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }

  switchTab(tab: 'home' | 'stats' | 'budget' | 'couple' | 'more') {
    this.closeSwipe();
    this.isSearchOpen.set(false);
    this.isNotificationOpen.set(false);
    this.activeStoryKey.set(null);
    this.showFabSheet.set(false);
    if (tab === 'couple') {
      this.coupleInitialMode.set('couple');
    }
    if (tab === 'budget') {
      this.activeTab.set('more');
      this.moreView.set('budget');
    } else {
      if (tab === 'more') {
        this.moreView.set('menu');
      }
      this.activeTab.set(tab);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  openMoreMenu() {
    this.closeSwipe();
    this.isSearchOpen.set(false);
    this.isNotificationOpen.set(false);
    this.activeStoryKey.set(null);
    this.showFabSheet.set(false);
    this.moreView.set('menu');
    this.activeTab.set('more');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  openNotificationsOverlay() {
    this.closeSwipe();
    this.isSearchOpen.set(false);
    this.activeStoryKey.set(null);
    this.showFabSheet.set(false);
    const allIds = this.notificationsList().map(n => n.id);
    const merged = Array.from(new Set([...this.readNotificationIds(), ...allIds]));
    this.persistReadNotificationIds(merged);
    this.isNotificationOpen.set(true);
  }

  private async hashPin(digits: string, salt: string): Promise<string> {
    const enc = new TextEncoder();
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const keyMaterial = await crypto.subtle.importKey(
          'raw',
          enc.encode(`${digits}:spendly_pin_v2`),
          'PBKDF2',
          false,
          ['deriveBits']
        );
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
          keyMaterial,
          256
        );
        const hex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
        return `pbkdf2_v1:${hex}`;
      } catch {
        // Fallback below
      }
    }
    const payload = `${salt}:${digits}:spendly_pin_v1`;
    let h = 2166136261;
    for (let i = 0; i < payload.length; i++) {
      h ^= payload.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv_${(h >>> 0).toString(16)}`;
  }

  private async hashPinLegacySha256(digits: string, salt: string): Promise<string> {
    const payload = `${salt}:${digits}:spendly_pin_v1`;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return '';
  }

  async tapPinDigit(d: string) {
    if (typeof localStorage !== 'undefined') {
      const lockUntil = Number(localStorage.getItem('spendly_pin_lock_until') || '0');
      if (lockUntil > Date.now()) {
        const sec = Math.ceil((lockUntil - Date.now()) / 1000);
        this.pinError.set(`กรอกผิดเกิน 5 ครั้ง กรุณารอ ${sec} วินาที`);
        return;
      }
    }
    if (this.pinEntry().length >= 4) return;
    const next = this.pinEntry() + d;
    this.pinEntry.set(next);
    this.pinError.set(null);
    if (next.length === 4) {
      const legacyPlain = typeof localStorage !== 'undefined' ? localStorage.getItem('spendly_app_pin') : null;
      const storedHash = typeof localStorage !== 'undefined' ? localStorage.getItem('spendly_app_pin_hash') : null;
      const storedSalt = typeof localStorage !== 'undefined' ? (localStorage.getItem('spendly_app_pin_salt') || '') : '';
      let matched = false;
      if (storedHash) {
        if (storedHash.startsWith('pbkdf2_v1:')) {
          const candidate = await this.hashPin(next, storedSalt);
          matched = candidate === storedHash;
        } else {
          const legacySha = await this.hashPinLegacySha256(next, storedSalt);
          matched = legacySha === storedHash;
          if (matched && typeof localStorage !== 'undefined') {
            const newSalt = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
            const upgraded = await this.hashPin(next, newSalt);
            localStorage.setItem('spendly_app_pin_salt', newSalt);
            localStorage.setItem('spendly_app_pin_hash', upgraded);
            this.appPinCode.set(upgraded);
          }
        }
      } else if (legacyPlain && /^\d{4}$/.test(legacyPlain)) {
        matched = next === legacyPlain;
        if (matched && typeof localStorage !== 'undefined') {
          const salt = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          const hash = await this.hashPin(next, salt);
          localStorage.setItem('spendly_app_pin_salt', salt);
          localStorage.setItem('spendly_app_pin_hash', hash);
          localStorage.removeItem('spendly_app_pin');
          this.appPinCode.set(hash);
        }
      }
      if (matched) {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('spendly_pin_fail_count');
          localStorage.removeItem('spendly_pin_lock_until');
        }
        this.isPinLocked.set(false);
        this.pinEntry.set('');
      } else {
        if (typeof localStorage !== 'undefined') {
          const fails = Number(localStorage.getItem('spendly_pin_fail_count') || '0') + 1;
          localStorage.setItem('spendly_pin_fail_count', String(fails));
          if (fails >= 5) {
            localStorage.setItem('spendly_pin_lock_until', String(Date.now() + 60000));
            localStorage.setItem('spendly_pin_fail_count', '0');
            this.pinError.set('กรอก PIN ผิด 5 ครั้ง ระบบล็อกชั่วคราว 60 วินาที');
          } else {
            this.pinError.set(`รหัส PIN ไม่ถูกต้อง (เหลืออีก ${5 - fails} ครั้ง)`);
          }
        } else {
          this.pinError.set('รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่');
        }
        this.pinEntry.set('');
      }
    }
  }

  backspacePinDigit() {
    this.pinEntry.set(this.pinEntry().slice(0, -1));
    this.pinError.set(null);
  }

  async saveAppPin() {
    const digits = (this.pinSetupInput || '').trim();
    if (!/^\d{4}$/.test(digits)) {
      this.toastService.show('กรุณากรอกรหัส PIN ตัวเลข 4 หลัก', 'info');
      return;
    }
    const salt = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const hash = await this.hashPin(digits, salt);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('spendly_app_pin_salt', salt);
      localStorage.setItem('spendly_app_pin_hash', hash);
      localStorage.removeItem('spendly_app_pin');
    }
    this.appPinCode.set(hash);
    this.pinSetupInput = '';
    this.toastService.show('เปิดใช้งาน App Lock PIN 4 หลักแล้ว', 'success');
  }

  disableAppPin() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('spendly_app_pin');
      localStorage.removeItem('spendly_app_pin_hash');
      localStorage.removeItem('spendly_app_pin_salt');
    }
    this.appPinCode.set(null);
    this.isPinLocked.set(false);
    this.toastService.show('ปิดการใช้งาน App Lock PIN แล้ว', 'info');
  }

  toggleStealthMode() {
    this.setStealthMode(!this.privacyHideAmounts());
  }

  setStealthMode(enabled: boolean) {
    this.privacyHideAmounts.set(enabled);
    if (typeof localStorage !== 'undefined') localStorage.setItem('spendly_stealth_mode', enabled ? '1' : '0');
  }

  openAvatarEditor() {
    this.switchTab('more');
    this.openSecurityView();
  }

  openSecurityView() {
    this.profileNameInput = this.authService.currentDisplayName() || this.authService.currentUsername() || '';
    this.avatarPreviewUrl.set(this.authService.currentAvatarUrl());
    this.pwdFeedback.set(null);
    this.currentPwdInput = '';
    this.newPwdInput = '';
    this.confirmPwdInput = '';
    this.moreView.set('security');
  }

  async onAvatarFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.isSavingProfile()) return;

    try {
      const dataUrl = await this.resizeAndCropAvatar(file);
      this.avatarPreviewUrl.set(dataUrl);
      this.isSavingProfile.set(true);
      const name = (this.profileNameInput || this.authService.currentUsername() || '').trim();
      this.authService.updateProfile(name, dataUrl, false).subscribe({
        next: () => {
          this.isSavingProfile.set(false);
          this.toastService.show('อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว', 'success');
        },
        error: () => {
          this.isSavingProfile.set(false);
          this.toastService.show('ไม่สามารถบันทึกรูปโปรไฟล์ได้', 'info');
        }
      });
    } catch {
      this.toastService.show('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้', 'info');
    }
  }

  removeAvatar() {
    if (this.isSavingProfile()) return;
    this.isSavingProfile.set(true);
    const name = (this.profileNameInput || this.authService.currentUsername() || '').trim();
    this.authService.updateProfile(name, null, true).subscribe({
      next: () => {
        this.avatarPreviewUrl.set(null);
        this.isSavingProfile.set(false);
        this.toastService.show('ลบรูปโปรไฟล์แล้ว', 'info');
      },
      error: () => {
        this.isSavingProfile.set(false);
        this.toastService.show('ไม่สามารถลบรูปโปรไฟล์ได้', 'info');
      }
    });
  }

  private resizeAndCropAvatar(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Read error'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Image error'));
        img.onload = () => {
          const size = Math.min(img.width, img.height);
          const sx = (img.width - size) / 2;
          const sy = (img.height - size) / 2;
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context unavailable'));
            return;
          }
          ctx.drawImage(img, sx, sy, size, size, 0, 0, 256, 256);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  saveProfileName() {
    const name = this.profileNameInput.trim();
    if (name.length < 3 || this.isSavingProfile()) {
      this.toastService.show('ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร', 'info');
      return;
    }
    this.isSavingProfile.set(true);
    this.authService.updateProfile(name).subscribe({
      next: () => {
        this.isSavingProfile.set(false);
        this.toastService.show('อัปเดตชื่อผู้ใช้เรียบร้อยแล้ว', 'success');
      },
      error: (err) => {
        this.isSavingProfile.set(false);
        this.toastService.show(err?.error?.message || 'ไม่สามารถอัปเดตชื่อผู้ใช้ได้', 'info');
      }
    });
  }

  submitChangePassword() {
    this.pwdFeedback.set(null);
    if (!this.currentPwdInput || this.newPwdInput.length < 6) {
      this.pwdFeedback.set({ message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', isError: true });
      return;
    }
    if (this.newPwdInput !== this.confirmPwdInput) {
      this.pwdFeedback.set({ message: 'รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน', isError: true });
      return;
    }
    this.isChangingPwd.set(true);
    this.authService.changePassword(this.currentPwdInput, this.newPwdInput).subscribe({
      next: (res) => {
        this.isChangingPwd.set(false);
        this.currentPwdInput = '';
        this.newPwdInput = '';
        this.confirmPwdInput = '';
        this.pwdFeedback.set({ message: res?.message || 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว', isError: false });
      },
      error: (err) => {
        this.isChangingPwd.set(false);
        this.pwdFeedback.set({ message: err?.error?.message || 'รหัสผ่านปัจจุบันไม่ถูกต้อง', isError: true });
      }
    });
  }

  confirmUnlinkCouple() {
    this.transactionService.unlinkCouple().subscribe({
      next: (status) => {
        this.coupleStatus.set(status);
        this.showUnlinkConfirmModal.set(false);
        this.toastService.show('ยกเลิกการเชื่อมต่อบัญชีคู่รักแล้ว', 'info');
      },
      error: () => this.toastService.show('ไม่สามารถยกเลิกการเชื่อมต่อได้', 'info')
    });
  }

  confirmClearAllTransactions() {
    if (this.clearConfirmInput.trim() !== 'ยืนยัน') return;
    this.transactionService.clearAllTransactions().subscribe({
      next: () => {
        this.showClearDataModal.set(false);
        this.clearConfirmInput = '';
        this.loadData();
        this.loadSummary();
        this.toastService.show('ล้างข้อมูลธุรกรรมทั้งหมดในบัญชีแล้ว', 'info');
      },
      error: () => this.toastService.show('ไม่สามารถล้างข้อมูลได้', 'info')
    });
  }

  openAboutDiagnostics() {
    this.moreView.set('about');
    this.pingBackendHealth();
  }

  pingBackendHealth() {
    const start = performance.now();
    this.apiHealthStatus.set({ ok: true, text: 'กำลังทดสอบ...' });
    this.transactionService.pingHealth().subscribe({
      next: () => {
        const ms = Math.max(1, Math.round(performance.now() - start));
        this.apiHealthStatus.set({ ok: true, text: `เชื่อมต่อปกติ • ${ms} ms` });
      },
      error: () => {
        this.apiHealthStatus.set({ ok: false, text: 'ไม่สามารถติดต่อเซิร์ฟเวอร์' });
      }
    });
  }

  async clearAppCacheAndReload() {
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch {
      // Ignore cache API errors
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  copyInviteCode() {
    const code = this.coupleStatus()?.inviteCode;
    if (!code || typeof navigator === 'undefined') return;
    navigator.clipboard?.writeText(code);
    this.toastService.show(`คัดลอกรหัสเชิญ ${code} แล้ว`, 'success');
  }

  joinCoupleFromMore() {
    const code = this.partnerInviteInput.trim().toUpperCase();
    if (!code || this.isJoiningCouple()) return;
    this.isJoiningCouple.set(true);
    this.transactionService.joinCouple(code).subscribe({
      next: (status) => {
        this.coupleStatus.set(status);
        this.partnerInviteInput = '';
        this.isJoiningCouple.set(false);
        this.toastService.show('เชื่อมต่อบัญชีคู่รักสำเร็จ!', 'couple');
      },
      error: () => {
        this.isJoiningCouple.set(false);
        this.toastService.show('รหัสเชิญไม่ถูกต้องหรือเชื่อมต่อไม่สำเร็จ', 'info');
      }
    });
  }

  async openIndexedDbBackupView() {
    this.moreView.set('backup');
    this.isLoadingSnapshots.set(true);
    try {
      const list = await this.autoBackupService.getAllSnapshots();
      this.localSnapshots.set(list);
    } catch {
      this.localSnapshots.set([]);
    } finally {
      this.isLoadingSnapshots.set(false);
    }
  }

  async saveSnapshotNow() {
    try {
      await this.autoBackupService.saveSnapshotToIndexedDb(this.transactions());
      const list = await this.autoBackupService.getAllSnapshots();
      this.localSnapshots.set(list);
      this.toastService.show('บันทึก Snapshot ลง IndexedDB เรียบร้อยแล้ว', 'success');
    } catch {
      this.toastService.show('ไม่สามารถบันทึก Snapshot ได้', 'info');
    }
  }

  downloadSnapshotJson(snap: { createdAt: string; transactions: Transaction[] }) {
    this.autoBackupService.downloadBackupJson(snap.transactions, snap.createdAt.slice(0, 10));
    this.toastService.show('ดาวน์โหลดไฟล์กู้คืนจาก Snapshot แล้ว', 'success');
  }

  openAccountSettings() {
    this.openMoreMenu();
  }

  onNotificationAction(n: { id?: string; actionTab?: 'budget' | 'couple' | 'stats' | 'more' }) {
    this.isNotificationOpen.set(false);
    if (n.actionTab) {
      this.switchTab(n.actionTab);
      if (n.actionTab === 'more') {
        if (n.id?.startsWith('rec-up-')) this.moreView.set('recurring');
        else if (n.id?.startsWith('sub-up-')) this.moreView.set('subscriptions');
      }
    }
  }

  toggleBudgetAlertSetting(val: boolean) {
    this.alertBudget80Enabled.set(val);
    if (typeof localStorage !== 'undefined') localStorage.setItem('alert_budget_80', val ? '1' : '0');
  }

  toggleDuplicateAlertSetting(val: boolean) {
    this.alertDuplicateEnabled.set(val);
    if (typeof localStorage !== 'undefined') localStorage.setItem('alert_duplicate', val ? '1' : '0');
  }

  openSettingsInfo(kind: 'security' | 'privacy' | 'about') {
    if (kind === 'security') {
      this.settingsInfoModal.set({
        title: 'บัญชีและความปลอดภัย',
        items: [
          `ชื่อผู้ใช้: ${this.authService.currentUsername() || '-'}`,
          `ระดับบัญชี: Level ${this.userLevel().level} (${this.userLevel().title})`,
          'สถานะการเชื่อมต่อ: ยืนยันตัวตนด้วย JWT Token เข้ารหัส',
          'การป้องกันข้อมูล: แยกฐานข้อมูลและสิทธิ์การเข้าถึงตาม UserId'
        ]
      });
    } else if (kind === 'privacy') {
      this.settingsInfoModal.set({
        title: 'ความเป็นส่วนตัว',
        items: [
          'ข้อมูลรายการรายรับ-รายจ่ายและรูปสลิปถูกจัดเก็บเฉพาะบัญชีของคุณ',
          'ข้อมูลคู่รักจะซิงค์เฉพาะกับคู่รักที่เชื่อมต่อรหัสเชิญสำเร็จแล้วเท่านั้น',
          'คุณสามารถส่งออกหรือสำรองข้อมูลเป็น JSON/CSV ได้ตลอดเวลา'
        ]
      });
    } else {
      this.settingsInfoModal.set({
        title: 'เกี่ยวกับแอป Spendly Emerald',
        items: [
          'เวอร์ชัน: Spendly Emerald Edition v2.0',
          'เทคโนโลยี: Angular 22 + .NET 8 Web API + SignalR + Gemini AI',
          'ฟีเจอร์หลัก: สแกนสลิป AI, งบประมาณ, คู่รัก & ตู้เซฟ 3 มิติ, ทริป & Spotlight Search'
        ]
      });
    }
  }

  openAllTransactionsModal() {
    this.searchScope.set('all');
    this.searchKeyword.set('');
    this.isSearchOpen.set(true);
    setTimeout(() => this.homeSearchInputRef()?.nativeElement.focus(), 60);
  }

  markAllNotificationsRead() {
    const allIds = this.notificationsList().map(n => n.id);
    const merged = Array.from(new Set([...this.readNotificationIds(), ...allIds]));
    this.persistReadNotificationIds(merged);
    this.toastService.show('ทำเครื่องหมายว่าอ่านแจ้งเตือนทั้งหมดแล้ว', 'info');
  }

  setSheetTransType(type: 'EXPENSE' | 'INCOME') {
    this.sheetTransType.set(type);
    const match = this.categories().find(c => Number(c.categoryID) === Number(this.sheetItem.categoryID));
    if (!match || match.transType !== type) {
      const firstOfType = this.categories().find(c => c.transType === type);
      if (firstOfType) {
        this.sheetItem.categoryID = Number(firstOfType.categoryID);
      }
    }
  }

  selectQuickCategoryTile(categoryId: number) {
    this.sheetItem.categoryID = categoryId;
    this.onCategoryManualChange();
  }

  addCustomTagToInput(inputEl: HTMLInputElement) {
    const current = (this.sheetItem.description || '').trim();
    this.sheetItem.description = current ? `${current} #` : '#';
    setTimeout(() => inputEl.focus(), 20);
  }

  openActiveTripLedger() {
    this.closeSwipe();
    this.coupleInitialMode.set('trip');
    this.activeTab.set('couple');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  loadActiveTrips() {
    this.transactionService.getTrips().subscribe({
      next: (list) => this.activeTrips.set(list.filter(t => t.status === 'ACTIVE')),
      error: () => { }
    });
  }

  // Pull-to-Refresh handlers
  onPullStart(event: TouchEvent) {
    if (this.activeTab() !== 'home' || this.isRefreshing() || this.showFormSheet() || this.showDeleteModal() || this.showFabSheet() || this.showSplitBillModal()) {
      return;
    }
    if (typeof window !== 'undefined' && window.scrollY <= 0 && event.touches.length === 1) {
      this.pullStartY = event.touches[0].clientY;
      this.isPulling = true;
    }
  }

  onPullMove(event: TouchEvent) {
    if (!this.isPulling || this.isRefreshing()) return;
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      this.isPulling = false;
      this.pullDistance.set(0);
      return;
    }
    const dy = event.touches[0].clientY - this.pullStartY;
    if (dy > 0) {
      const damped = Math.min(92, Math.round(dy * 0.5));
      this.pullDistance.set(damped);
    } else {
      this.pullDistance.set(0);
    }
  }

  onPullEnd() {
    if (!this.isPulling) return;
    this.isPulling = false;

    if (this.pullDistance() >= 70 && !this.isRefreshing()) {
      this.isRefreshing.set(true);
      this.pullDistance.set(0);
      this.loadData();
      this.loadSummary();
      this.loadCoupleStatus();
      this.loadActiveTrips();
      this.loadHomeBudgetsAndJars();
    this.syncRecurringOnBoot();
      this.budgetTracker()?.loadBudgets();
      setTimeout(() => this.isRefreshing.set(false), 750);
    } else {
      this.pullDistance.set(0);
    }
  }

  // Touch Swipe-to-Action handlers
  canSwipeRight(item: Transaction): boolean {
    return Boolean(this.coupleStatus()?.isLinked && item.transType !== 'INCOME');
  }

  onRowTouchStart(event: TouchEvent, item: Transaction) {
    if (event.touches.length !== 1) return;
    this.swipeStartX = event.touches[0].clientX;
    this.swipeStartY = event.touches[0].clientY;
    this.swipeMode = 'none';
    if (this.swipedItemId() === item.transID) {
      this.swipeBaseOffset = this.swipedDirection() === 'right' ? 124 : -140;
    } else {
      this.swipeBaseOffset = 0;
    }
    this.swipingItemId.set(item.transID);
    this.swipeDragOffset.set(this.swipeBaseOffset);
  }

  onRowTouchMove(event: TouchEvent, item: Transaction) {
    if (this.swipingItemId() !== item.transID) return;
    const dx = event.touches[0].clientX - this.swipeStartX;
    const dy = event.touches[0].clientY - this.swipeStartY;

    if (this.swipeMode === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      this.swipeMode = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
    }

    if (this.swipeMode === 'horizontal') {
      const maxRight = this.canSwipeRight(item) ? 128 : 0;
      const next = Math.max(-144, Math.min(maxRight, this.swipeBaseOffset + dx));
      this.swipeDragOffset.set(next);
    }
  }

  onRowTouchEnd(item: Transaction) {
    if (this.swipingItemId() !== item.transID) return;
    const finalOffset = this.swipeDragOffset();
    this.swipingItemId.set(null);

    if (this.swipeMode === 'horizontal') {
      if (finalOffset < -52) {
        this.swipedItemId.set(item.transID);
        this.swipedDirection.set('left');
      } else if (finalOffset > 52 && this.canSwipeRight(item)) {
        this.swipedItemId.set(item.transID);
        this.swipedDirection.set('right');
      } else {
        this.swipedItemId.set(null);
        this.swipedDirection.set(null);
      }
    }
    this.swipeMode = 'none';
  }

  isSwipeActionsVisible(itemId: number): boolean {
    if (this.swipedItemId() === itemId && this.swipedDirection() === 'left') return true;
    return this.swipingItemId() === itemId && this.swipeDragOffset() < 0;
  }

  isSwipeRightVisible(itemId: number): boolean {
    if (this.swipedItemId() === itemId && this.swipedDirection() === 'right') return true;
    return this.swipingItemId() === itemId && this.swipeDragOffset() > 0;
  }

  getSwipeTransform(itemId: number): string {
    if (this.swipingItemId() === itemId) {
      return `translateX(${this.swipeDragOffset()}px)`;
    }
    if (this.swipedItemId() === itemId) {
      return this.swipedDirection() === 'right' ? 'translateX(124px)' : 'translateX(-140px)';
    }
    return 'translateX(0px)';
  }

  closeSwipe() {
    this.swipedItemId.set(null);
    this.swipedDirection.set(null);
    this.swipingItemId.set(null);
  }

  quickSplitFromSwipe(item: Transaction) {
    if (!this.canSwipeRight(item)) return;
    this.transactionService.createCoupleIou({
      description: item.description || item.categoryName || 'รายการหาร 2',
      totalAmount: Number(item.amount),
      splitAmount: Number((Number(item.amount) / 2).toFixed(2)),
      iouDate: item.transDate
    }).subscribe({
      next: () => {
        this.loadCoupleStatus();
        this.loadActiveTrips();
        this.loadHomeBudgetsAndJars();
    this.syncRecurringOnBoot();
        this.toastService.show('ส่งเข้ายอดหาร 2 กับแฟนแล้ว', 'couple');
      }
    });
  }

  private animateItemizerSummary(target: { grandTotal: number; myTotal: number; partnerOwed: number }) {
    if (this.itemizerRafId !== null) {
      cancelAnimationFrame(this.itemizerRafId);
    }
    const start = this.displayedItemizerSummary();
    if (
      start.grandTotal === target.grandTotal &&
      start.myTotal === target.myTotal &&
      start.partnerOwed === target.partnerOwed
    ) {
      this.itemizerRafId = null;
      return;
    }
    const startTime = performance.now();
    const duration = 250;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.displayedItemizerSummary.set({
        grandTotal: Number((start.grandTotal + (target.grandTotal - start.grandTotal) * eased).toFixed(2)),
        myTotal: Number((start.myTotal + (target.myTotal - start.myTotal) * eased).toFixed(2)),
        partnerOwed: Number((start.partnerOwed + (target.partnerOwed - start.partnerOwed) * eased).toFixed(2))
      });
      if (t < 1) {
        this.itemizerRafId = requestAnimationFrame(tick);
      } else {
        this.displayedItemizerSummary.set(target);
        this.itemizerRafId = null;
      }
    };
    this.itemizerRafId = requestAnimationFrame(tick);
  }

  onRowClick(item: Transaction) {
    if (this.swipedItemId() === item.transID) {
      this.closeSwipe();
      return;
    }
    this.closeSwipe();
    this.openEditSheet(item);
  }

  bumpListAnim() {
    this.listAnimGen.update(n => n + 1);
  }

  setFilterTransType(type: 'ALL' | 'INCOME' | 'EXPENSE') {
    if (this.filterTransType() === type) return;
    this.filterTransType.set(type);
    this.visibleLimit.set(5);
    this.bumpListAnim();
  }

  clearSearch() {
    this.searchKeyword.set('');
    this.visibleLimit.set(5);
    this.bumpListAnim();
  }

  formatShortDate(dateStr: string): string {
    return formatThaiShortDate(dateStr) || dateStr;
  }

  showMore() {
    this.visibleLimit.update(n => n + 10);
  }

  collapseList() {
    this.visibleLimit.set(5);
  }

  clearFilter() {
    this.filterTransType.set('ALL');
    this.filterCategoryId.set(null);
    this.filterPaymentMethod.set('');
    this.searchKeyword.set('');
    this.filterStartDate.set('');
    this.filterEndDate.set('');
    this.visibleLimit.set(5);
    this.bumpListAnim();
  }

  exportToCsv() {
    const rows = this.filteredTransactions();
    if (rows.length === 0) return;

    const escapeCsv = (value: string | number | null | undefined): string => {
      const str = String(value ?? '');
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'รหัสรายการ',
      'วันที่',
      'ประเภท',
      'หมวดหมู่',
      'รายละเอียด',
      'ช่องทางจ่าย',
      'จำนวนเงิน (บาท)'
    ];

    const lines = [
      headers.map(escapeCsv).join(','),
      ...rows.map(item =>
        [
          item.transID,
          item.transDate,
          item.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย',
          item.categoryName,
          item.description || '',
          item.paymentMethod || 'เงินสด',
          item.amount.toFixed(2)
        ]
          .map(escapeCsv)
          .join(',')
      )
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().split('T')[0];

    const link = document.createElement('a');
    link.href = url;
    link.download = `expense-tracker-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  loadSummary() {
    this.transactionService.getSummary().subscribe(res => {
      this.summary.set(res);
      this.animateSummaryCounter(res);
    });
  }

  private animateSummaryCounter(target: TransactionSummary) {
    if (this.summaryRafId !== null) {
      cancelAnimationFrame(this.summaryRafId);
    }
    const start = this.displayedSummary();
    const startTime = performance.now();
    const duration = 600;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.displayedSummary.set({
        totalIncome: start.totalIncome + (target.totalIncome - start.totalIncome) * eased,
        totalExpense: start.totalExpense + (target.totalExpense - start.totalExpense) * eased,
        netBalance: start.netBalance + (target.netBalance - start.netBalance) * eased
      });
      if (t < 1) {
        this.summaryRafId = requestAnimationFrame(tick);
      } else {
        this.displayedSummary.set(target);
        this.summaryRafId = null;
      }
    };
    this.summaryRafId = requestAnimationFrame(tick);
  }

  onBalanceCardMouseMove(event: MouseEvent) {
    const el = event.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    this.cardTiltY.set(Number(((px - 0.5) * 12).toFixed(2)));
    this.cardTiltX.set(Number(((0.5 - py) * 10).toFixed(2)));
    this.cardGlareX.set(Math.round(px * 100));
    this.cardGlareY.set(Math.round(py * 100));
  }

  resetBalanceCardTilt() {
    this.cardTiltX.set(0);
    this.cardTiltY.set(0);
    this.cardGlareX.set(50);
    this.cardGlareY.set(50);
  }

  private initCardOrientationListener() {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    const handler = (e: DeviceOrientationEvent) => {
      if (this.activeTab() !== 'home') return;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
      const beta = typeof e.beta === 'number' ? e.beta : 45;
      const tiltY = Math.max(-9, Math.min(9, gamma * 0.25));
      const tiltX = Math.max(-7, Math.min(7, (beta - 45) * 0.2));
      this.cardTiltY.set(Number(tiltY.toFixed(2)));
      this.cardTiltX.set(Number(tiltX.toFixed(2)));
      this.cardGlareX.set(Math.round(50 + tiltY * 4));
      this.cardGlareY.set(Math.round(50 + tiltX * 4));
    };
    window.addEventListener('deviceorientation', handler);
    this.destroyRef.onDestroy(() => window.removeEventListener('deviceorientation', handler));
  }

  async toggleVoiceInput() {
    if (this.isListeningVoice()) {
      this.stopVoiceCapture(true);
      return;
    }

    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      this.toastService.show('เบราว์เซอร์นี้ไม่รองรับการสั่งงานด้วยเสียง', 'info');
      return;
    }

    this.voiceTranscript.set('');
    this.isListeningVoice.set(true);

    // Start Web Audio AnalyserNode for live waveform bars
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.voiceStream = stream;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          this.voiceAudioCtx = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const updateBars = () => {
            if (!this.isListeningVoice()) return;
            analyser.getByteFrequencyData(data);
            const bars: number[] = [];
            for (let i = 0; i < 10; i++) {
              const v = data[i % data.length] || 0;
              bars.push(Math.max(18, Math.min(100, Math.round((v / 255) * 100))));
            }
            this.voiceLevels.set(bars);
            this.voiceRafId = requestAnimationFrame(updateBars);
          };
          this.voiceRafId = requestAnimationFrame(updateBars);
        }
      }
    } catch {
      // Mic visualizer optional if blocked; SpeechRecognition still runs
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'th-TH';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let combined = '';
        for (let i = 0; i < e.results.length; i++) {
          combined += e.results[i][0]?.transcript || '';
        }
        this.voiceTranscript.set(combined.trim());
      };
      rec.onerror = () => {
        this.stopVoiceCapture(false);
      };
      rec.onend = () => {
        if (this.isListeningVoice()) {
          this.stopVoiceCapture(true);
        }
      };
      this.speechRecognition = rec;
      rec.start();
    } catch {
      this.stopVoiceCapture(false);
    }
  }

  private stopVoiceCapture(submitResult: boolean) {
    this.isListeningVoice.set(false);
    if (this.voiceRafId !== null) {
      cancelAnimationFrame(this.voiceRafId);
      this.voiceRafId = null;
    }
    if (this.speechRecognition) {
      try {
        (this.speechRecognition as { stop: () => void }).stop();
      } catch {
        // Ignore
      }
      this.speechRecognition = null;
    }
    if (this.voiceStream) {
      this.voiceStream.getTracks().forEach(t => t.stop());
      this.voiceStream = null;
    }
    if (this.voiceAudioCtx) {
      this.voiceAudioCtx.close().catch(() => { });
      this.voiceAudioCtx = null;
    }

    const spoken = this.voiceTranscript().trim();
    if (submitResult && spoken) {
      this.pendingVoiceSplit = /หาร\s*2|หารครึ่ง|หารกับ/.test(spoken);
      this.quickAiText.set(spoken);
      this.submitQuickAiText();
    }
  }

  openPromptPayModal() {
    const fallback = typeof localStorage !== 'undefined' ? (localStorage.getItem('et_my_promptpay') || '') : '';
    this.settingsPromptPayInput = this.coupleStatus()?.promptPayId || fallback;
    this.showPromptPayModal.set(true);
    this.transactionService.getAuthProfile().subscribe({
      next: (prof) => {
        if (prof.promptPayId) {
          this.settingsPromptPayInput = prof.promptPayId;
        }
      },
      error: () => { }
    });
  }

  saveSettingsPromptPay() {
    const digits = (this.settingsPromptPayInput || '').replace(/\D/g, '');
    if (digits && digits.length !== 10 && digits.length !== 13) {
      this.toastService.show('กรุณากรอกเบอร์โทร 10 หลัก หรือเลขบัตรฯ 13 หลัก', 'info');
      return;
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('et_my_promptpay', digits);
    }
    this.isSavingPromptPay.set(true);
    this.transactionService.updatePromptPayId(digits || null).subscribe({
      next: () => {
        this.isSavingPromptPay.set(false);
        this.showPromptPayModal.set(false);
        this.loadCoupleStatus();
        this.loadActiveTrips();
        this.loadHomeBudgetsAndJars();
    this.syncRecurringOnBoot();
        this.toastService.show('บันทึกเลขพร้อมเพย์เรียบร้อย', 'success');
      },
      error: () => {
        this.isSavingPromptPay.set(false);
        this.showPromptPayModal.set(false);
        this.toastService.show('บันทึกพร้อมเพย์ลงเครื่องแล้ว', 'info');
      }
    });
  }

  onFabClick() {
    this.fabRippling.set(false);
    requestAnimationFrame(() => {
      this.fabRippling.set(true);
      setTimeout(() => this.fabRippling.set(false), 450);
    });
    this.showFabSheet.set(true);
  }

  onBalanceCardImpact(type: 'INCOME' | 'EXPENSE') {
    this.balanceCardImpact.set(type);
    setTimeout(() => this.balanceCardImpact.set(null), 520);
  }

  downloadOfflineBackup() {
    void this.autoBackupService.downloadLatestOfflineBackup(this.transactions());
  }

  testAutoBackupAndMaintain() {
    void this.autoBackupService.runManualTest(this.transactions()).then(() => {
      this.loadData();
      this.loadSummary();
    });
  }

  extractHashtags(text: string): string[] {
    const matches = (text || '').match(/#[\p{L}\p{N}_]+/gu);
    return matches ? Array.from(new Set(matches)) : [];
  }

  splitDescriptionTokens(text: string): { text: string; isTag: boolean }[] {
    if (!text) return [];
    const regex = /(#[\p{L}\p{N}_]+)/gu;
    const parts = text.split(regex);
    return parts
      .filter(p => p.length > 0)
      .map(p => ({ text: p, isTag: /^#[\p{L}\p{N}_]+$/u.test(p) }));
  }

  selectQuickTag(tag: string) {
    this.isSearchOpen.set(true);
    const current = this.searchKeyword().trim().toLowerCase();
    if (current === tag.toLowerCase()) {
      this.searchKeyword.set('');
    } else {
      this.searchKeyword.set(tag);
    }
    this.bumpListAnim();
  }

  appendHashtagToDescription(tag: string) {
    const current = (this.sheetItem.description || '').trim();
    if (current.toLowerCase().includes(tag.toLowerCase())) return;
    this.sheetItem.description = current ? `${current} ${tag}` : tag;
    this.descError.set(false);
  }

  submitQuickAiText() {
    const text = this.quickAiText().trim();
    if (!text || this.isParsingText()) return;

    this.isParsingText.set(true);
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    this.transactionService.parseText(text).subscribe({
      next: (res) => {
        this.isParsingText.set(false);
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.isCategoryManuallySet = false;
        this.aiCategoryStatus.set('done');
        this.lastUploadedReceiptFile.set(null);

        const base = this.createEmptyForm();
        const resolvedCategoryId = this.resolveCategoryId(res.categoryId, res.type);
        this.sheetItem = {
          transDate: base.transDate,
          categoryID: resolvedCategoryId,
          amount: res.amount ?? 0,
          description: res.description || text,
          paymentMethod: res.paymentMethod || 'เงินสด',
          imageUrl: null,
          slipUrl: null
        };

        const matchedCat = this.categories().find(c => Number(c.categoryID) === resolvedCategoryId);
        const catText = matchedCat ? ` | หมวดหมู่: ${matchedCat.categoryName}` : '';
        const amountText = res.amount !== null && res.amount > 0 ? `${res.amount.toFixed(2)} บาท` : 'ไม่พบยอดเงิน (กรุณากรอกเพิ่ม)';
        this.slipStatus.set({
          isError: false,
          message: `AI วิเคราะห์สำเร็จ (${res.type}): ยอด ${amountText}${catText} — ตรวจสอบแล้วกด "บันทึกรายการ" ได้เลย`
        });
        this.quickAiText.set('');
        if (this.pendingVoiceSplit && this.coupleStatus()?.isLinked && res.type !== 'INCOME') {
          this.splitWithPartner.set(true);
        }
        this.pendingVoiceSplit = false;
        this.showFormSheet.set(true);
      },
      error: (err) => {
        this.pendingVoiceSplit = false;
        this.isParsingText.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถวิเคราะห์ข้อความได้';
        this.slipStatus.set({
          isError: true,
          message: `AI วิเคราะห์ไม่สำเร็จ: ${detail}`
        });
      }
    });
  }

  onSlipSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isParsingSlip.set(true);
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    this.transactionService.parseSlip(file).subscribe({
      next: (res) => {
        this.isParsingSlip.set(false);
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.isCategoryManuallySet = false;
        this.aiCategoryStatus.set('done');
        this.slipAiScanned.set(true);
        this.lastUploadedReceiptFile.set(file);

        const docType = res.documentType === 'receipt' ? 'receipt' : 'transfer_slip';
        this.lastDocumentType.set(docType);
        if (docType === 'receipt' && res.items && res.items.length > 0) {
          this.parsedReceiptItems.set({
            merchant: res.description || 'บิล/ใบเสร็จ',
            items: res.items.map(i => ({ ...i, qty: i.qty || 1, splitMode: 'SPLIT' })),
            vatAndService: res.vatAndService || 0,
            grandTotal: res.amount || 0
          });
        } else {
          this.parsedReceiptItems.set(null);
        }

        const base = this.createEmptyForm();
        const resolvedCategoryId = this.resolveCategoryId(res.categoryId, res.type);
        this.sheetItem = {
          transDate: res.transDate || base.transDate,
          categoryID: resolvedCategoryId,
          amount: res.amount ?? 0,
          description: res.description || '',
          paymentMethod: res.paymentMethod || 'โอนจ่าย',
          imageUrl: null,
          slipUrl: res.slipUrl ?? null
        };

        const matchedCat = this.categories().find(c => Number(c.categoryID) === Number(this.sheetItem.categoryID));
        const catText = matchedCat ? ` | หมวดหมู่: ${matchedCat.categoryName}` : '';
        const amountText = res.amount !== null ? `${res.amount.toFixed(2)} บาท` : 'ไม่พบยอดเงินอัตโนมัติ (กรุณากรอกเพิ่ม)';
        this.slipStatus.set({
          isError: false,
          message: `อ่านสลิปสำเร็จ (${res.engine}): ยอด ${amountText}${catText} — ตรวจสอบแล้วกด "บันทึกรายการ" ได้เลย`
        });
        this.showFormSheet.set(true);
        input.value = '';
      },
      error: (err) => {
        this.isParsingSlip.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถอ่านไฟล์สลิปได้';
        this.slipStatus.set({
          isError: true,
          message: `อ่านสลิปไม่สำเร็จ: ${detail}`
        });
        input.value = '';
      }
    });
  }

  onAttachmentSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.isUploadingImage.set(true);
    this.modalError.set(null);

    this.transactionService.uploadImage(file).subscribe({
      next: (res) => {
        this.isUploadingImage.set(false);
        this.lastUploadedReceiptFile.set(file);
        this.sheetItem = {
          ...this.sheetItem,
          imageUrl: res.imageUrl
        };
        input.value = '';
      },
      error: (err) => {
        this.isUploadingImage.set(false);
        const detail = err.error?.message || err.message || 'ไม่สามารถอัปโหลดรูปภาพได้';
        this.modalError.set(detail);
        input.value = '';
      }
    });
  }

  removeAttachment() {
    this.sheetItem = {
      ...this.sheetItem,
      imageUrl: null
    };
  }

  onCategoryManualChange() {
    this.isCategoryManuallySet = true;
    this.aiCategoryStatus.set('idle');
    this.sheetItem.categoryID = Number(this.sheetItem.categoryID);
  }

  onDescriptionInput(value: string) {
    this.descError.set(false);
    this.modalError.set(null);
    if (this.isCategoryManuallySet) return;

    if ((value || '').trim().length < 2) {
      this.aiCategoryStatus.set('idle');
    }
    this.descriptionInput$.next(value || '');
  }

  private resolveCategoryId(aiCategoryId?: number | null, aiType?: string | null): number {
    const list = this.categories();
    const numericId = aiCategoryId !== null && aiCategoryId !== undefined ? Number(aiCategoryId) : NaN;
    if (!isNaN(numericId) && list.some(c => Number(c.categoryID) === numericId)) {
      return numericId;
    }

    const isIncome = aiType === 'รายรับ' || aiType?.toUpperCase() === 'INCOME';
    const targetType = isIncome ? 'INCOME' : 'EXPENSE';
    const fallback = list.find(c => c.transType.toUpperCase() === targetType) ?? list[0];
    return fallback ? Number(fallback.categoryID) : 2;
  }

  openAddSheetForDate(dateIso: string) {
    this.openAddSheet();
    this.sheetItem.transDate = dateIso;
  }

  openAddSheet() {
    this.editingId.set(null);
    this.editingOriginalItem.set(null);
    this.isCategoryManuallySet = false;
    this.splitWithPartner.set(false);
    this.duplicateConfirmed.set(false);
    this.aiCategoryStatus.set('idle');
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
    this.sheetItem = this.createEmptyForm();
    this.sheetItem.paymentMethod = 'กระเป๋าสตางค์';
    this.sheetTransType.set('EXPENSE');
    this.showFormSheet.set(true);
  }

  openEditSheet(item: Transaction) {
    this.editingId.set(item.transID);
    this.editingOriginalItem.set(item);
    this.isCategoryManuallySet = true;
    this.duplicateConfirmed.set(false);
    this.aiCategoryStatus.set('idle');
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
    this.sheetTransType.set(item.transType === 'INCOME' ? 'INCOME' : 'EXPENSE');
    this.sheetItem = {
      transDate: item.transDate,
      categoryID: item.categoryID,
      description: item.description,
      amount: item.amount,
      paymentMethod: item.paymentMethod || 'กระเป๋าสตางค์',
      imageUrl: item.imageUrl ?? null,
      slipUrl: item.slipUrl ?? null
    };
    this.showFormSheet.set(true);
  }

  closeFormSheet() {
    if (this.isSaving() || this.isUploadingImage() || this.isItemizing() || this.saveSuccess()) return;
    this.showFormSheet.set(false);
    this.saveSuccess.set(false);
    this.slipAiScanned.set(false);
    this.editingId.set(null);
    this.editingOriginalItem.set(null);
    this.itemizedReceipt.set(null);
    this.lastUploadedReceiptFile.set(null);
    this.lastDocumentType.set(null);
    this.parsedReceiptItems.set(null);
    this.clearItemizePreview();
    this.slipStatus.set(null);
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);
  }

  triggerItemizeReceipt(fileInput: HTMLInputElement) {
    if (this.isItemizing()) return;
    const preParsed = this.parsedReceiptItems();
    if (preParsed && preParsed.items.length > 0) {
      this.itemizedReceipt.set({
        ...preParsed,
        items: preParsed.items.map(i => ({ ...i }))
      });
      return;
    }
    this.itemizedReceipt.set({
      merchant: this.sheetItem.description?.trim() || 'หารบิลรายชิ้น',
      items: [{ name: '', qty: 1, price: Number(this.sheetItem.amount) || 0, splitMode: 'SPLIT' }],
      vatAndService: 0,
      grandTotal: Number(this.sheetItem.amount) || 0
    });
  }

  addManualReceiptItem() {
    const current = this.itemizedReceipt();
    if (!current) return;
    this.itemizedReceipt.set({
      ...current,
      items: [...current.items, { name: '', qty: 1, price: 0, splitMode: 'SPLIT' }]
    });
  }

  updateItemName(index: number, name: string) {
    const current = this.itemizedReceipt();
    if (!current) return;
    const updated = current.items.map((item, idx) => (idx === index ? { ...item, name } : item));
    this.itemizedReceipt.set({ ...current, items: updated });
  }

  updateItemPrice(index: number, price: number) {
    const current = this.itemizedReceipt();
    if (!current) return;
    const num = Math.max(0, Number(price) || 0);
    const updated = current.items.map((item, idx) => (idx === index ? { ...item, price: num } : item));
    const newTotal = updated.reduce((sum, i) => sum + i.price, 0) + (current.vatAndService || 0);
    this.itemizedReceipt.set({ ...current, items: updated, grandTotal: newTotal });
  }

  onItemizeReceiptSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.isItemizing()) return;
    this.lastUploadedReceiptFile.set(file);
    this.itemizeReceiptFile(file);
  }

  private itemizeReceiptFile(file: File) {
    this.clearItemizePreview();
    this.itemizePreviewUrl.set(URL.createObjectURL(file));
    this.isItemizing.set(true);
    this.modalError.set(null);

    this.transactionService.parseSlip(file).subscribe({
      next: (res) => {
        this.isItemizing.set(false);
        this.clearItemizePreview();

        const itemsWithMode: ReceiptItem[] = (res.items || []).map(i => ({
          ...i,
          qty: i.qty || 1,
          splitMode: 'SPLIT'
        }));
        const parsedPayload = {
          merchant: res.description || 'บิล/ใบเสร็จ',
          items: itemsWithMode,
          vatAndService: res.vatAndService || 0,
          grandTotal: res.amount || 0
        };
        this.lastDocumentType.set(itemsWithMode.length > 0 || res.documentType === 'receipt' ? 'receipt' : 'transfer_slip');
        this.parsedReceiptItems.set(parsedPayload);
        this.itemizedReceipt.set(parsedPayload);

        if (!this.sheetItem.description?.trim()) {
          this.sheetItem.description = parsedPayload.merchant;
        }
        if (res.amount && res.amount > 0) {
          this.sheetItem.amount = Number(res.amount.toFixed(2));
        }
      },
      error: (err) => {
        this.isItemizing.set(false);
        this.clearItemizePreview();
        const detail =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || err?.error?.title || err?.message;
        const statusLabel = err?.status ? `HTTP ${err.status}` : 'Error';
        this.modalError.set(
          detail
            ? `แกะรายการย่อยไม่สำเร็จ (${statusLabel}): ${detail}`
            : `ไม่สามารถแกะรายการย่อยจากใบเสร็จได้ (${statusLabel})`
        );
      }
    });
  }

  setItemSplitMode(index: number, mode: 'ME' | 'PARTNER' | 'SPLIT') {
    const current = this.itemizedReceipt();
    if (!current) return;
    const updated = current.items.map((item, idx) => (idx === index ? { ...item, splitMode: mode } : item));
    this.itemizedReceipt.set({ ...current, items: updated });
  }

  clearItemizedReceipt() {
    this.itemizedReceipt.set(null);
  }

  private clearItemizePreview() {
    const prev = this.itemizePreviewUrl();
    if (prev) {
      URL.revokeObjectURL(prev);
      this.itemizePreviewUrl.set(null);
    }
  }

  submitFormSheet() {
    this.modalError.set(null);
    this.descError.set(false);
    this.amountError.set(false);

    const hasDescription = !!this.sheetItem.description && this.sheetItem.description.trim().length > 0;
    const hasValidAmount = !!this.sheetItem.amount && this.sheetItem.amount > 0;

    if (!hasDescription && !hasValidAmount) {
      this.descError.set(true);
      this.amountError.set(true);
      this.modalError.set('กรุณากรอกรายละเอียดรายการ และระบุจำนวนเงินที่มากกว่า 0 บาท');
      return;
    }

    if (!hasDescription) {
      this.descError.set(true);
      this.modalError.set('กรุณากรอกรายละเอียดรายการ เพื่อให้ง่ายต่อการตรวจสอบย้อนหลัง');
      return;
    }

    if (!hasValidAmount) {
      this.amountError.set(true);
      this.modalError.set('กรุณาระบุจำนวนเงินที่มากกว่า 0 บาท');
      return;
    }

    if (this.editingId() === null && this.duplicateCandidate() && !this.duplicateConfirmed()) {
      this.modalError.set('ตรวจพบรายการซ้ำในวันนี้ กรุณากด "ยืนยันว่าไม่ได้ซ้ำ" ด้านบนก่อนบันทึก');
      return;
    }

    this.isSaving.set(true);
    const currentId = this.editingId();
    const payload: TransactionRequest = {
      ...this.sheetItem,
      description: this.sheetItem.description.trim()
    };

    const request$ = currentId !== null
      ? this.transactionService.updateTransaction(currentId, payload)
      : this.transactionService.createTransaction(payload);

    const savedCategoryId = Number(payload.categoryID);
    const savedAmount = Number(payload.amount);
    const matchedCat = this.categories().find(c => Number(c.categoryID) === savedCategoryId);
    const animType: WalletFlowType = matchedCat?.transType === 'INCOME' ? 'รายรับ' : 'รายจ่าย';
    const wasLoggedTodayBeforeSave = this.streakInfo().hasLoggedToday;
    const todayKey = this.formatDateKey(new Date());

    const itemized = this.itemizedReceipt();
    const itemizedPartnerOwed = itemized ? this.itemizerSummary().partnerOwed : 0;
    const shouldCreateItemizedIou = currentId === null && itemized !== null && itemizedPartnerOwed > 0 && this.coupleStatus()?.isLinked && animType === 'รายจ่าย';
    const shouldSplitWithPartner = !shouldCreateItemizedIou && currentId === null && this.splitWithPartner() && this.coupleStatus()?.isLinked && animType === 'รายจ่าย';

    request$.subscribe({
      next: () => {
        if (shouldCreateItemizedIou) {
          this.transactionService.createCoupleIou({
            description: payload.description,
            totalAmount: savedAmount,
            splitAmount: itemizedPartnerOwed,
            iouDate: payload.transDate
          }).subscribe();
        } else if (shouldSplitWithPartner) {
          this.transactionService.createCoupleIou({
            description: payload.description,
            totalAmount: savedAmount,
            splitAmount: Number((savedAmount / 2).toFixed(2)),
            iouDate: payload.transDate
          }).subscribe();
        }
        this.isSaving.set(false);
        this.saveSuccess.set(true);
        this.http.post(`${environment.apiUrl}/audit-logs/record`, {
          actionType: currentId === null ? 'TX_CREATE' : 'TX_UPDATE',
          entityType: 'Transaction',
          entityId: currentId ? String(currentId) : null,
          safeSummary: `${currentId === null ? 'เพิ่มรายการ' : 'แก้ไขรายการ'}: ${payload.description}`
        }).subscribe({ error: () => {} });
        this.splitWithPartner.set(false);
        this.loadData();
        this.loadSummary();
        setTimeout(() => {
          this.saveSuccess.set(false);
          this.closeFormSheet();
          if (currentId === null) {
            this.toastService.show(
              shouldCreateItemizedIou || shouldSplitWithPartner
                ? 'บันทึกและส่งเข้ายอดหารกับแฟนแล้ว'
                : 'บันทึกรายการเรียบร้อย',
              shouldCreateItemizedIou || shouldSplitWithPartner ? 'couple' : 'success'
            );
            this.lastWalletAnim = { type: animType, amount: savedAmount };
            this.walletAnim()?.trigger(animType, savedAmount);
            this.cashFlight()?.trigger(
              animType === 'รายรับ' ? 'INCOME' : 'EXPENSE',
              this.balanceCardRef()?.nativeElement
            );

            if (!wasLoggedTodayBeforeSave && (payload.transDate || '').startsWith(todayKey)) {
              this.triggerStreakIgnite();
              this.streakTip.set(null);
            }

            if (this.highlightTimer !== null) clearTimeout(this.highlightTimer);
            this.newestHighlightType.set(matchedCat?.transType === 'INCOME' ? 'INCOME' : 'EXPENSE');
            this.highlightTimer = setTimeout(() => {
              this.newestHighlightType.set(null);
              this.highlightTimer = null;
            }, 1600);
          }
        }, 550);
      },
      error: (err) => {
        this.isSaving.set(false);
        const isOfflineError = (typeof navigator !== 'undefined' && !navigator.onLine) || err?.status === 0;
        if (currentId === null && isOfflineError) {
          this.autoBackupService.enqueueOfflineChange({
            actionType: 'CREATE',
            description: payload.description,
            amount: payload.amount,
            transType: this.sheetTransType(),
            transDate: payload.transDate,
            categoryID: payload.categoryID,
            paymentMethod: payload.paymentMethod || 'เงินสด'
          });
          this.closeFormSheet();
          this.toastService.show('ออฟไลน์: บันทึกลงคิวรอซิงก์แล้ว (ตรวจสอบได้ที่ Sync Monitor)', 'info');
          return;
        }
        const detail = err.error?.message || (typeof err.error === 'string' ? err.error : '') || err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล';
        this.modalError.set(detail);
      }
    });
  }

  requestDeleteFromEdit() {
    const item = this.editingOriginalItem();
    if (!item) return;
    this.showFormSheet.set(false);
    this.openDeleteModal(item);
  }

  openDeleteModal(item: Transaction) {
    this.selectedItem.set(item);
    this.deleteError.set(null);
    this.showDeleteModal.set(true);
  }

  closeDeleteModal() {
    if (this.isDeleting()) return;
    this.showDeleteModal.set(false);
    this.selectedItem.set(null);
    this.deleteError.set(null);
  }

  confirmDelete() {
    const item = this.selectedItem();
    if (!item) return;

    this.isDeleting.set(true);
    this.deleteError.set(null);

    this.transactionService.deleteTransaction(item.transID).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.closeDeleteModal();
        this.editingId.set(null);
        this.editingOriginalItem.set(null);
        this.exitingItemId.set(item.transID);

        setTimeout(() => {
          this.transactions.update(list => list.filter(t => t.transID !== item.transID));
          this.exitingItemId.set(null);
          this.loadSummary();
          this.showUndoToast(item.transID, item.description || item.categoryName);
        }, 320);
      },
      error: (err) => {
        this.isDeleting.set(false);
        const detail = err.error?.message || (typeof err.error === 'string' ? err.error : '') || err.message || err.statusText;
        this.deleteError.set(`ลบไม่สำเร็จ (Status: ${err.status}): ${detail}`);
      }
    });
  }

  private showUndoToast(transID: number, label: string) {
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
    }
    this.undoToast.set({ transID, label });
    this.undoTimer = setTimeout(() => {
      this.undoToast.set(null);
      this.undoTimer = null;
    }, 5000);
  }

  undoDelete() {
    const toast = this.undoToast();
    if (!toast || this.isRestoring()) return;

    this.isRestoring.set(true);
    this.transactionService.restoreTransaction(toast.transID).subscribe({
      next: () => {
        this.isRestoring.set(false);
        if (this.undoTimer) {
          clearTimeout(this.undoTimer);
          this.undoTimer = null;
        }
        this.undoToast.set(null);
        this.loadData();
        this.loadSummary();
      },
      error: () => {
        this.isRestoring.set(false);
        this.undoToast.set(null);
      }
    });
  }

  openTrashModal() {
    this.showTrashModal.set(true);
    this.trashNowMs.set(Date.now());

    if (this.trashCountdownTimer) {
      clearInterval(this.trashCountdownTimer);
    }
    this.trashCountdownTimer = setInterval(() => {
      this.trashNowMs.set(Date.now());
    }, 1000);

    this.loadTrash();
  }

  loadTrash() {
    this.isLoadingTrash.set(true);
    this.trashError.set(null);

    this.transactionService.getTrash().subscribe({
      next: (items) => {
        this.trashItems.set(items);
        this.isLoadingTrash.set(false);
      },
      error: (err) => {
        this.isLoadingTrash.set(false);
        const detail =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || err?.error?.title || err?.message || '';
        const statusLabel = err?.status ? `${err.status}` : 'Network Error';
        this.trashError.set(
          detail ? `โหลดถังขยะไม่สำเร็จ (${statusLabel}): ${detail}` : `โหลดถังขยะไม่สำเร็จ: ${statusLabel}`
        );
      }
    });
  }

  closeTrashModal() {
    this.showTrashModal.set(false);
    if (this.trashCountdownTimer) {
      clearInterval(this.trashCountdownTimer);
      this.trashCountdownTimer = null;
    }
  }

  getTrashCountdown(item: TrashTransaction): string {
    if (!item.deletedAt) {
      return `เหลือเวลาอีก ${item.remainingMinutes} นาที`;
    }
    const isoUtc = /(?:Z|[+-]\d{2}:\d{2})$/i.test(item.deletedAt)
      ? item.deletedAt
      : `${item.deletedAt}Z`;
    const deletedMs = Date.parse(isoUtc);
    if (isNaN(deletedMs)) {
      return `เหลือเวลาอีก ${item.remainingMinutes} นาที`;
    }
    const expiresAtMs = deletedMs + 3600 * 1000;
    const remainingSec = Math.max(0, Math.floor((expiresAtMs - this.trashNowMs()) / 1000));
    if (remainingSec <= 0) {
      return 'หมดเวลาแล้ว (กำลังลบ...)';
    }
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    return `เหลือเวลา ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} นาที`;
  }

  restoreFromTrash(id: number) {
    this.trashActionId.set(id);
    this.transactionService.restoreTransaction(id).subscribe({
      next: () => {
        this.trashActionId.set(null);
        this.trashItems.update(list => list.filter(t => t.transID !== id));
        this.loadData();
        this.loadSummary();
      },
      error: () => this.trashActionId.set(null)
    });
  }

  permanentDeleteFromTrash(id: number) {
    this.trashActionId.set(id);
    this.transactionService.permanentDeleteTransaction(id).subscribe({
      next: () => {
        this.trashActionId.set(null);
        this.trashItems.update(list => list.filter(t => t.transID !== id));
      },
      error: () => this.trashActionId.set(null)
    });
  }
}
