import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface AuthResponse {
  token: string;
  username: string;
  userId: number;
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

  currentUsername = signal<string | null>(localStorage.getItem(this.USERNAME_KEY));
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

  updateProfile(username: string): Observable<AuthResponse> {
    return this.http
      .put<AuthResponse>(`${this.authUrl}/profile`, { username, displayName: username })
      .pipe(tap(res => this.saveSession(res)));
  }

  logout(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USERNAME_KEY);
    this.currentUsername.set(null);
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
    this.isAuthenticated.set(true);
  }
}
