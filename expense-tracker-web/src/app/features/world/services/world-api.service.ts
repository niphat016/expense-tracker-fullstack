import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ClaimQuestResponse,
  DiscoverCollectibleResponse,
  UpdateCompanionRequest,
  WorldCompanion,
  WorldState
} from '../models/world.models';

const WORLD_CACHE_KEY = 'spendly_world_state_cache_v1';

@Injectable({ providedIn: 'root' })
export class WorldApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/world`;

  getWorldState(): Observable<WorldState> {
    return this.http.get<WorldState>(`${this.baseUrl}/state`).pipe(
      tap((state) => this.saveCache(state)),
      catchError((err) => {
        const cached = this.loadCache();
        if (cached && !navigator.onLine) {
          return of(cached);
        }
        throw err;
      })
    );
  }

  visitRegion(regionCode: string): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/regions/${encodeURIComponent(regionCode)}/visit`, {});
  }

  claimQuest(questCode: string): Observable<ClaimQuestResponse> {
    return this.http.post<ClaimQuestResponse>(`${this.baseUrl}/quests/${encodeURIComponent(questCode)}/claim`, {});
  }

  discoverCollectible(collectibleCode: string): Observable<DiscoverCollectibleResponse> {
    return this.http.post<DiscoverCollectibleResponse>(`${this.baseUrl}/collections/${encodeURIComponent(collectibleCode)}/discover`, {});
  }

  updateCompanion(payload: UpdateCompanionRequest): Observable<WorldCompanion> {
    return this.http.put<WorldCompanion>(`${this.baseUrl}/companion/customization`, payload);
  }

  loadCache(): WorldState | null {
    try {
      const raw = localStorage.getItem(WORLD_CACHE_KEY);
      return raw ? (JSON.parse(raw) as WorldState) : null;
    } catch {
      return null;
    }
  }

  private saveCache(state: WorldState): void {
    try {
      localStorage.setItem(WORLD_CACHE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }
}
