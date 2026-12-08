import { Component, OnDestroy, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

interface FlightParticle {
  id: number;
  x: number;
  y: number;
  opacity: number;
  scale: number;
  rotation: number;
  kind: 'coin' | 'sparkle' | 'note';
  mode: 'INCOME' | 'EXPENSE';
}

@Component({
  selector: 'app-cash-flight-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (particles().length > 0) {
      <div class="cash-flight-layer" aria-hidden="true">
        @for (p of particles(); track p.id) {
          <div
            class="cash-flight-particle"
            [class.income]="p.mode === 'INCOME'"
            [class.expense]="p.mode === 'EXPENSE'"
            [class.coin]="p.kind === 'coin'"
            [class.note]="p.kind === 'note'"
            [class.sparkle]="p.kind === 'sparkle'"
            [style.transform]="'translate3d(' + p.x + 'px, ' + p.y + 'px, 0) scale(' + p.scale + ') rotate(' + p.rotation + 'deg)'"
            [style.opacity]="p.opacity">
            @if (p.kind === 'coin') {
              <span>฿</span>
            } @else if (p.kind === 'note') {
              <span>-฿</span>
            } @else {
              <span>✦</span>
            }
          </div>
        }
      </div>
    }
  `
})
export class CashFlightOverlayComponent implements OnDestroy {
  impact = output<'INCOME' | 'EXPENSE'>();
  particles = signal<FlightParticle[]>([]);

  private rafId: number | null = null;
  private seq = 0;

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  trigger(mode: 'INCOME' | 'EXPENSE', targetEl?: HTMLElement | null): void {
    if (typeof window === 'undefined') return;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const rect = targetEl?.getBoundingClientRect();
    const cardX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const cardY = rect ? rect.top + rect.height / 2 : 165;

    const startTime = performance.now();
    const count = 7;

    if (mode === 'INCOME') {
      const originX = window.innerWidth / 2;
      const originY = window.innerHeight * 0.72;
      const duration = 560;

      const specs = Array.from({ length: count }, (_, idx) => {
        const delay = idx * 32;
        const spread = (idx - (count - 1) / 2) * 34;
        const ctrlX = originX + spread * 1.45;
        const ctrlY = Math.min(originY, cardY) - 60 - (idx % 3) * 24;
        const kind: FlightParticle['kind'] = idx % 3 === 2 ? 'sparkle' : 'coin';
        return {
          id: ++this.seq,
          delay,
          startX: originX + (Math.random() - 0.5) * 24,
          startY: originY + (Math.random() - 0.5) * 16,
          ctrlX,
          ctrlY,
          endX: cardX + (Math.random() - 0.5) * 32,
          endY: cardY + (Math.random() - 0.5) * 18,
          kind,
          rotDir: idx % 2 === 0 ? 1 : -1
        };
      });

      let impacted = false;
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const next: FlightParticle[] = [];

        for (const s of specs) {
          const local = elapsed - s.delay;
          if (local < 0) continue;
          const t = Math.min(1, local / duration);
          const eased = 1 - Math.pow(1 - t, 2.2);
          const inv = 1 - eased;

          const x = inv * inv * s.startX + 2 * inv * eased * s.ctrlX + eased * eased * s.endX;
          const y = inv * inv * s.startY + 2 * inv * eased * s.ctrlY + eased * eased * s.endY;
          const opacity = t > 0.85 ? (1 - t) / 0.15 : Math.min(1, t * 4);
          const scale = 0.75 + Math.sin(t * Math.PI) * 0.45;
          const rotation = eased * 240 * s.rotDir;

          next.push({
            id: s.id,
            x: Number(x.toFixed(1)),
            y: Number(y.toFixed(1)),
            opacity: Number(Math.max(0, opacity).toFixed(2)),
            scale: Number(scale.toFixed(2)),
            rotation: Math.round(rotation),
            kind: s.kind,
            mode: 'INCOME'
          });
        }

        if (!impacted && elapsed >= duration * 0.82) {
          impacted = true;
          this.impact.emit('INCOME');
        }

        this.particles.set(next);
        if (elapsed < duration + count * 32 + 40) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.particles.set([]);
          this.rafId = null;
        }
      };

      this.rafId = requestAnimationFrame(tick);
    } else {
      this.impact.emit('EXPENSE');
      const duration = 640;

      const specs = Array.from({ length: count }, (_, idx) => {
        const delay = idx * 28;
        const dx = (idx - (count - 1) / 2) * 32 + (Math.random() - 0.5) * 14;
        const dy = -95 - (idx % 3) * 24;
        const kind: FlightParticle['kind'] = idx % 3 === 1 ? 'sparkle' : 'note';
        return {
          id: ++this.seq,
          delay,
          startX: cardX + (Math.random() - 0.5) * 36,
          startY: cardY + (Math.random() - 0.5) * 14,
          dx,
          dy,
          kind,
          rotDir: idx % 2 === 0 ? 1 : -1
        };
      });

      const tick = (now: number) => {
        const elapsed = now - startTime;
        const next: FlightParticle[] = [];

        for (const s of specs) {
          const local = elapsed - s.delay;
          if (local < 0) continue;
          const t = Math.min(1, local / duration);
          const eased = 1 - Math.pow(1 - t, 3);

          const x = s.startX + s.dx * eased;
          const y = s.startY + s.dy * eased;
          const opacity = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
          const scale = 0.85 + eased * 0.3;
          const rotation = eased * 32 * s.rotDir;

          next.push({
            id: s.id,
            x: Number(x.toFixed(1)),
            y: Number(y.toFixed(1)),
            opacity: Number(opacity.toFixed(2)),
            scale: Number(scale.toFixed(2)),
            rotation: Math.round(rotation),
            kind: s.kind,
            mode: 'EXPENSE'
          });
        }

        this.particles.set(next);
        if (elapsed < duration + count * 28 + 40) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.particles.set([]);
          this.rafId = null;
        }
      };

      this.rafId = requestAnimationFrame(tick);
    }
  }
}
