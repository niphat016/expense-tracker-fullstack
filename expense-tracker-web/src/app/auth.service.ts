import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface AuthResponse {
  token: string;
  username: string;
  displayName?: string | null;
  userId: number;
  avatarUrl?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private authUrl = `${environment.apiUrl}/Auth`;

  private readonly TOKEN_KEY = 'et_jwt_token';
  private readonly USERNAME_KEY = 'et_username';
  private readonly DISPLAY_NAME_KEY = 'et_display_name';
  private readonly AVATAR_KEY = 'et_avatar_url';

  currentUsername = signal<string | null>(localStorage.getItem(this.USERNAME_KEY));
  currentDisplayName = signal<string | null>(localStorage.getItem(this.DISPLAY_NAME_KEY));
  displayLabel = computed(() => this.currentDisplayName() || this.currentUsername() || '');
  currentAvatarUrl = signal<string | null>(localStorage.getItem(this.AVATAR_KEY));
  isAuthenticated = signal<boolean>(!!localStorage.getItem(this.TOKEN_KEY));

  login(username: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.authUrl}/login`, { username, password })
      .pipe(tap(res => this.saveSession(res)));
  }

  register(username: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.authUrl}/register`, { username, password })
      .pipe(tap(res => this.saveSession(res)));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.authUrl}/change-password`, {
      currentPassword,
      newPassword
    });
  }

  updateProfile(displayName: string, avatarUrl?: string | null, clearAvatar = false): Observable<AuthResponse> {
    return this.http
      .put<AuthResponse>(`${this.authUrl}/profile`, {
        displayName,
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
        clearAvatar
      })
      .pipe(tap(res => this.saveSession(res)));
  }

  refreshProfile(): Observable<{ userId: number; username: string; displayName?: string | null; avatarUrl?: string | null }> {
    return this.http
      .get<{ userId: number; username: string; displayName?: string | null; avatarUrl?: string | null }>(`${this.authUrl}/profile`)
      .pipe(
        tap(res => {
          if (res.username) {
            localStorage.setItem(this.USERNAME_KEY, res.username);
            this.currentUsername.set(res.username);
          }
          if (res.displayName) {
            localStorage.setItem(this.DISPLAY_NAME_KEY, res.displayName);
            this.currentDisplayName.set(res.displayName);
          } else {
            localStorage.removeItem(this.DISPLAY_NAME_KEY);
            this.currentDisplayName.set(null);
          }
          if (res.avatarUrl) {
            localStorage.setItem(this.AVATAR_KEY, res.avatarUrl);
            this.currentAvatarUrl.set(res.avatarUrl);
          } else {
            localStorage.removeItem(this.AVATAR_KEY);
            this.currentAvatarUrl.set(null);
          }
        })
      );
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USERNAME_KEY);
    localStorage.removeItem(this.DISPLAY_NAME_KEY);
    localStorage.removeItem(this.AVATAR_KEY);
    this.currentUsername.set(null);
    this.currentDisplayName.set(null);
    this.currentAvatarUrl.set(null);
    this.isAuthenticated.set(false);
    this.router.navigate(['/login']);
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  private saveSession(res: AuthResponse): void {
    localStorage.setItem(this.TOKEN_KEY, res.token);
    localStorage.setItem(this.USERNAME_KEY, res.username);
    this.currentUsername.set(res.username);
    if (res.displayName) {
      localStorage.setItem(this.DISPLAY_NAME_KEY, res.displayName);
      this.currentDisplayName.set(res.displayName);
    } else if (res.displayName === null) {
      localStorage.removeItem(this.DISPLAY_NAME_KEY);
      this.currentDisplayName.set(null);
    }
    if (res.avatarUrl) {
      localStorage.setItem(this.AVATAR_KEY, res.avatarUrl);
      this.currentAvatarUrl.set(res.avatarUrl);
    } else if (res.avatarUrl === null) {
      localStorage.removeItem(this.AVATAR_KEY);
      this.currentAvatarUrl.set(null);
    }
    this.isAuthenticated.set(true);
  }
}
