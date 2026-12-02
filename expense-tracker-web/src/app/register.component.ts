import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LucideAngularModule],
  template: `
    <div class="auth-wrapper">
      <div class="auth-card">
        <div class="segmented-tabs" style="margin-bottom: 18px;">
          <a routerLink="/login" class="seg-btn" style="text-decoration: none; text-align: center;">เข้าสู่ระบบ</a>
          <a routerLink="/register" class="seg-btn active" style="text-decoration: none; text-align: center;">สมัครสมาชิกใหม่</a>
        </div>

        <div class="auth-logo">
          <lucide-icon name="square-pen" [size]="36" [strokeWidth]="2" />
        </div>
        <h2 class="auth-title">สมัครสมาชิกใหม่</h2>
        <p class="auth-subtitle">สร้างบัญชีเพื่อเก็บข้อมูลรายรับ-รายจ่ายแยกส่วนตัว</p>

        @if (errorMessage()) {
          <div class="slip-status error inline-icon-row">
            <lucide-icon name="alert-triangle" [size]="16" [strokeWidth]="2" class="shrink-0" />
            <span>{{ errorMessage() }}</span>
          </div>
        }

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <div class="auth-field">
            <label for="reg-username">ชื่อผู้ใช้ (อย่างน้อย 3 ตัวอักษร)</label>
            <input
              id="reg-username"
              name="username"
              type="text"
              [(ngModel)]="username"
              placeholder="เช่น somchai99"
              autocomplete="username"
              required
              class="form-control"
            />
          </div>

          <div class="auth-field">
            <label for="reg-password">รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)</label>
            <input
              id="reg-password"
              name="password"
              type="password"
              [(ngModel)]="password"
              placeholder="ตั้งรหัสผ่านอย่างน้อย 6 ตัว"
              autocomplete="new-password"
              required
              class="form-control"
            />
          </div>

          <div class="auth-field">
            <label for="reg-confirm">ยืนยันรหัสผ่าน</label>
            <input
              id="reg-confirm"
              name="confirmPassword"
              type="password"
              [(ngModel)]="confirmPassword"
              placeholder="กรอกรหัสผ่านอีกครั้ง"
              autocomplete="new-password"
              required
              class="form-control"
            />
          </div>

          <button type="submit" [disabled]="isLoading()" class="btn btn-primary auth-submit inline-icon-row justify-center">
            <lucide-icon name="sparkles" [size]="16" [strokeWidth]="2" />
            <span>{{ isLoading() ? 'กำลังสร้างบัญชี...' : 'สมัครสมาชิก' }}</span>
          </button>
        </form>

        <div class="auth-footer">
          มีบัญชีอยู่แล้ว?
          <a routerLink="/login" class="auth-link">เข้าสู่ระบบ</a>
        </div>
      </div>
    </div>
  `
})
export class RegisterComponent {
  private authService = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  confirmPassword = '';
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

  onSubmit() {
    if (this.username.trim().length < 3) {
      this.errorMessage.set('ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร');
      return;
    }

    if (this.password.length < 6) {
      this.errorMessage.set('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage.set('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.register(this.username.trim(), this.password).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่');
      }
    });
  }
}
