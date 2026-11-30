import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="auth-logo">💰</div>
        <h2 class="auth-title">เข้าสู่ระบบ</h2>
        <p class="auth-subtitle">บันทึกรายรับ-รายจ่ายส่วนตัวของคุณอย่างปลอดภัย</p>

        @if (errorMessage()) {
          <div class="slip-status error">⚠️ {{ errorMessage() }}</div>
        }

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <div class="auth-field">
            <label for="username">ชื่อผู้ใช้ (Username)</label>
            <input
              id="username"
              name="username"
              type="text"
              [(ngModel)]="username"
              placeholder="กรอกชื่อผู้ใช้"
              autocomplete="username"
              required
              class="form-control"
            />
          </div>

          <div class="auth-field">
            <label for="password">รหัสผ่าน (Password)</label>
            <input
              id="password"
              name="password"
              type="password"
              [(ngModel)]="password"
              placeholder="กรอกรหัสผ่าน"
              autocomplete="current-password"
              required
              class="form-control"
            />
          </div>

          <button type="submit" [disabled]="isLoading()" class="btn btn-primary auth-submit">
            {{ isLoading() ? 'กำลังเข้าสู่ระบบ...' : '🔐 เข้าสู่ระบบ' }}
          </button>
        </form>

        <div class="auth-footer">
          ยังไม่มีบัญชีใช่ไหม?
          <a routerLink="/register" class="auth-link">สมัครสมาชิกใหม่</a>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

  onSubmit() {
    if (!this.username.trim() || !this.password) {
      this.errorMessage.set('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.login(this.username.trim(), this.password).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      }
    });
  }
}
