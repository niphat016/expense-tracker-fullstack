import { Injectable, signal } from '@angular/core';

export type DynamicToastType = 'success' | 'info' | 'couple';

export interface DynamicToastState {
  id: number;
  message: string;
  type: DynamicToastType;
  leaving: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ToastService {
  toast = signal<DynamicToastState | null>(null);

  private counter = 0;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private clearTimer: ReturnType<typeof setTimeout> | null = null;

  show(message: string, type: DynamicToastType = 'success') {
    if (this.leaveTimer !== null) clearTimeout(this.leaveTimer);
    if (this.clearTimer !== null) clearTimeout(this.clearTimer);

    const id = ++this.counter;
    this.toast.set({ id, message, type, leaving: false });

    this.leaveTimer = setTimeout(() => {
      const current = this.toast();
      if (current && current.id === id) {
        this.toast.set({ ...current, leaving: true });
      }
      this.leaveTimer = null;
    }, 2200);

    this.clearTimer = setTimeout(() => {
      const current = this.toast();
      if (current && current.id === id) {
        this.toast.set(null);
      }
      this.clearTimer = null;
    }, 2500);
  }
}
