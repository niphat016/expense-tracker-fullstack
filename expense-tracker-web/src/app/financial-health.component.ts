import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { LucideAngularModule } from 'lucide-angular';
import { environment } from '../environments/environment';

interface HealthIndicator {
  key: string;
  title: string;
  status: string;
  metricDisplay: string;
  formulaExplanation: string;
  detail: string;
}

interface FinancialHealthResponse {
  dataPeriod: string;
  note: string;
  indicators: HealthIndicator[];
}

@Component({
  selector: 'app-financial-health',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  template: `
    <div class="fh-shell">
      @if (isLoading()) {
        <div class="fh-card">กำลังประเมินสุขภาพการเงินของคุณ...</div>
      } @else if (health(); as h) {
        <div class="fh-banner">
          <lucide-icon name="heart-pulse" [size]="18" [strokeWidth]="2.2" />
          <div>
            <strong>ภาพรวมสุขภาพการเงิน (ช่วงข้อมูล {{ h.dataPeriod }})</strong>
            <div class="fh-sub">{{ h.note }}</div>
          </div>
        </div>

        <div class="fh-list">
          @for (ind of h.indicators; track ind.key) {
            <div class="fh-card">
              <div class="fh-top">
                <strong>{{ ind.title }}</strong>
                <span class="fh-badge" [class.good]="ind.status === 'แข็งแรง'" [class.mid]="ind.status === 'ปานกลาง'" [class.warn]="ind.status === 'ควรระวัง'">
                  {{ ind.status }}
                </span>
              </div>
              <div class="fh-metric">{{ ind.metricDisplay }}</div>
              <div class="fh-detail">{{ ind.detail }}</div>
              <div class="fh-formula">วิธีคำนวณ: {{ ind.formulaExplanation }}</div>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .fh-shell { display: flex; flex-direction: column; gap: 10px; }
    .fh-banner { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3); font-size: 12.5px; }
    .fh-sub { font-size: 11px; color: #64748B; margin-top: 2px; }
    :host-context(html.dark-theme) .fh-sub { color: #94A3B8; }
    .fh-list { display: flex; flex-direction: column; gap: 9px; }
    .fh-card { background: var(--card-bg, #FFFFFF); border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
    :host-context(html.dark-theme) .fh-card { background: rgba(15,23,42,0.8); border-color: rgba(148,163,184,0.18); color: #F8FAFC; }
    .fh-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
    .fh-badge { font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: rgba(148,163,184,0.2); color: #64748B; white-space: nowrap; }
    .fh-badge.good { background: rgba(16,185,129,0.18); color: #10B981; }
    .fh-badge.mid { background: rgba(245,158,11,0.18); color: #D97706; }
    .fh-badge.warn { background: rgba(244,63,94,0.18); color: #E11D48; }
    .fh-metric { font-size: 14.5px; font-weight: 800; color: #10B981; }
    .fh-detail { font-size: 12px; color: #475569; }
    :host-context(html.dark-theme) .fh-detail { color: #CBD5E1; }
    .fh-formula { font-size: 11px; color: #64748B; background: rgba(148,163,184,0.1); padding: 5px 8px; border-radius: 8px; margin-top: 3px; }
    :host-context(html.dark-theme) .fh-formula { color: #94A3B8; }
  `]
})
export class FinancialHealthComponent implements OnInit {
  private http = inject(HttpClient);
  isLoading = signal<boolean>(false);
  health = signal<FinancialHealthResponse | null>(null);

  ngOnInit(): void {
    this.isLoading.set(true);
    this.http.get<FinancialHealthResponse>(`${environment.apiUrl}/financial-health`).subscribe({
      next: (res) => { this.health.set(res); this.isLoading.set(false); },
      error: () => this.isLoading.set(false)
    });
  }
}
