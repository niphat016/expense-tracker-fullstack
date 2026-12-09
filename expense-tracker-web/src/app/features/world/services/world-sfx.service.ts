import { Injectable, signal } from '@angular/core';

const MUTE_KEY = 'spendly_world_sfx_muted';

@Injectable({ providedIn: 'root' })
export class WorldSfxService {
  readonly muted = signal<boolean>(this.readMuted());
  private ctx: AudioContext | null = null;

  toggleMute(): void {
    const next = !this.muted();
    this.muted.set(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {}
    if (!next) this.playTap();
  }

  playTap(): void {
    this.tone(520, 0.06, 'sine', 0.06);
  }

  playStep(): void {
    this.tone(330, 0.05, 'triangle', 0.045);
  }

  playCardOpen(): void {
    this.tone(440, 0.07, 'sine', 0.05);
    setTimeout(() => this.tone(587.33, 0.09, 'sine', 0.05), 55);
  }

  playXpReward(): void {
    this.tone(523.25, 0.09, 'triangle', 0.06);
    setTimeout(() => this.tone(659.25, 0.09, 'triangle', 0.06), 75);
    setTimeout(() => this.tone(783.99, 0.14, 'triangle', 0.07), 150);
  }

  private readMuted(): boolean {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private tone(freq: number, durationSec: number, type: OscillatorType, volume: number): void {
    if (this.muted() || typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.01);
    } catch {
      // Ignore audio errors on restricted browsers
    }
  }
}
