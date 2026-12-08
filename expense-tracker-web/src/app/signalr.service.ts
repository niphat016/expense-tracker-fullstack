import { Injectable, inject, signal } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../environments/environment';

export interface CoupleSyncEvent {
  type: string;
  actorUserId?: number;
  actorUsername?: string;
  jarId?: number;
  title?: string;
  amount?: number;
  message?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SignalrService {
  private authService = inject(AuthService);
  private hubConnection: signalR.HubConnection | null = null;
  private readonly hubUrl = `${environment.apiUrl.replace(/\/api\/?$/, '')}/hubs/couple-sync`;

  connected = signal<boolean>(false);
  syncEvents$ = new Subject<CoupleSyncEvent>();

  start(): void {
    const token = this.authService.getToken();
    if (!token || this.hubConnection) return;

    this.hubConnection = new signalR.HubConnectionBuilder()
      .withUrl(this.hubUrl, {
        accessTokenFactory: () => this.authService.getToken() || ''
      })
      .withAutomaticReconnect()
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    this.hubConnection.on('ReceiveSyncEvent', (payload: CoupleSyncEvent) => {
      this.syncEvents$.next(payload);
    });

    this.hubConnection.onreconnected(() => this.connected.set(true));
    this.hubConnection.onclose(() => this.connected.set(false));

    this.hubConnection
      .start()
      .then(() => this.connected.set(true))
      .catch(() => this.connected.set(false));
  }

  stop(): void {
    if (!this.hubConnection) return;
    const conn = this.hubConnection;
    this.hubConnection = null;
    this.connected.set(false);
    conn.stop().catch(() => {});
  }
}
