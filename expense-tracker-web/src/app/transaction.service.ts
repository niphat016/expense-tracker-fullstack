import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';
import {
    Category,
    SlipParseResult,
    Transaction,
    TransactionRequest,
    TransactionSummary,
    Budget,
    BudgetUpsertRequest,
    TextParseResult,
    AiInsightsResponse,
    CoupleStatus,
    CoupleIouSummary,
    CreateIouRequest,
    SavingsGoal,
    CreateSavingsGoalRequest,
    TrashTransaction,
    WeeklyDigest,
    ReceiptItemizeResult,
    SpendingRoast,
    SavingJar,
    CreateSavingJarRequest,
    UpdateSavingJarRequest,
    SpendingCoachRequest,
    SpendingCoachResponse,
    TripLedger,
    CreateTripRequest,
    CreateTripExpenseRequest,
    GoalAnalyticsItem,
    CreateGoalItemRequest,
    DepositGoalItemRequest
} from './transaction.model';

@Injectable({
    providedIn: 'root'
})
export class TransactionService {
    private http = inject(HttpClient);
    private baseUrl = environment.apiUrl;
    private apiUrl = `${this.baseUrl}/Transaction`;

    getCategories(): Observable<Category[]> {
        return this.http.get<Category[]>(`${this.baseUrl}/Category`);
    }

    getTransactions(
        categoryId: number | null,
        search: string,
        paymentMethod: string,
        startDate: string,
        endDate: string
    ): Observable<Transaction[]> {
        let params = new HttpParams();
        if (categoryId !== null && categoryId !== undefined && categoryId !== 0) {
            params = params.set('categoryId', categoryId.toString());
        }
        if (search.trim()) {
            params = params.set('search', search.trim());
        }
        if (paymentMethod.trim()) {
            params = params.set('paymentMethod', paymentMethod.trim());
        }
        if (startDate) {
            params = params.set('startDate', startDate);
        }
        if (endDate) {
            params = params.set('endDate', endDate);
        }
        return this.http.get<Transaction[]>(this.apiUrl, { params });
    }

    getSummary(): Observable<TransactionSummary> {
        return this.http.get<TransactionSummary>(`${this.apiUrl}/summary`);
    }

    createTransaction(data: TransactionRequest): Observable<any> {
        return this.http.post(this.apiUrl, data);
    }

    updateTransaction(id: number, data: TransactionRequest): Observable<any> {
        return this.http.put(`${this.apiUrl}/${id}`, data);
    }

    deleteTransaction(id: number): Observable<any> {
        return this.http.delete(`${this.apiUrl}/${id}`);
    }

    getTrash(): Observable<TrashTransaction[]> {
        return this.http.get<TrashTransaction[]>(`${this.apiUrl}/trash`);
    }

    restoreTransaction(id: number): Observable<any> {
        return this.http.post(`${this.apiUrl}/${id}/restore`, {});
    }

    permanentDeleteTransaction(id: number): Observable<any> {
        return this.http.delete(`${this.apiUrl}/${id}/permanent`);
    }

    getWeeklyDigest(): Observable<WeeklyDigest> {
        return this.http.get<WeeklyDigest>(`${this.baseUrl}/reports/weekly-digest`);
    }

    itemizeReceipt(file: File): Observable<ReceiptItemizeResult> {
        const formData = new FormData();
        formData.append('file', file);
        return this.http.post<ReceiptItemizeResult>(`${this.apiUrl}/itemize-receipt`, formData);
    }

    getSpendingRoast(persona: 'bestie' | 'savage' | 'mom'): Observable<SpendingRoast> {
        return this.http.post<SpendingRoast>(`${this.baseUrl}/ai/spending-roast`, { persona });
    }

    getSavingJars(): Observable<SavingJar[]> {
        return this.http.get<SavingJar[]>(`${this.baseUrl}/saving-jars`);
    }

    createSavingJar(data: CreateSavingJarRequest): Observable<SavingJar> {
        return this.http.post<SavingJar>(`${this.baseUrl}/saving-jars`, data);
    }

    updateSavingJar(jarId: number, data: UpdateSavingJarRequest): Observable<SavingJar> {
        return this.http.put<SavingJar>(`${this.baseUrl}/saving-jars/${jarId}`, data);
    }

    depositSavingJar(jarId: number, amount: number, deductFromBalance = true): Observable<SavingJar> {
        return this.http.post<SavingJar>(`${this.baseUrl}/saving-jars/${jarId}/deposit`, { amount, deductFromBalance });
    }

    updateSavingJarLog(logId: number, amount: number): Observable<SavingJar> {
        return this.http.put<SavingJar>(`${this.baseUrl}/saving-jars/logs/${logId}`, { amount });
    }

    deleteSavingJarLog(logId: number): Observable<SavingJar> {
        return this.http.delete<SavingJar>(`${this.baseUrl}/saving-jars/logs/${logId}`);
    }

    deleteSavingJar(jarId: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/saving-jars/${jarId}`);
    }

    parseSlip(file: File): Observable<SlipParseResult> {
        const formData = new FormData();
        formData.append('file', file);
        return this.http.post<SlipParseResult>(`${this.apiUrl}/parse-slip`, formData);
    }

    parseText(text: string): Observable<TextParseResult> {
        return this.http.post<TextParseResult>(`${this.baseUrl}/transactions/parse-text`, { text });
    }

    getAiInsights(month: number, year: number): Observable<AiInsightsResponse> {
        return this.http.post<AiInsightsResponse>(`${this.baseUrl}/transactions/ai-insights`, { month, year });
    }

    uploadImage(file: File): Observable<{ imageUrl: string }> {
        const formData = new FormData();
        formData.append('file', file);
        return this.http.post<{ imageUrl: string }>(`${this.apiUrl}/upload-image`, formData);
    }

    getBudgets(): Observable<Budget[]> {
        return this.http.get<Budget[]>(`${this.baseUrl}/budgets`);
    }

    saveBudget(data: BudgetUpsertRequest | BudgetUpsertRequest[]): Observable<any> {
        return this.http.post(`${this.baseUrl}/budgets`, data);
    }

    getCoupleStatus(): Observable<CoupleStatus> {
        return this.http.get<CoupleStatus>(`${this.baseUrl}/couple/status`);
    }

    joinCouple(inviteCode: string): Observable<CoupleStatus> {
        return this.http.post<CoupleStatus>(`${this.baseUrl}/couple/join`, { inviteCode });
    }

    unlinkCouple(): Observable<CoupleStatus> {
        return this.http.post<CoupleStatus>(`${this.baseUrl}/couple/unlink`, {});
    }

    clearAllTransactions(): Observable<{ deleted: number }> {
        return this.http.delete<{ deleted: number }>(`${this.baseUrl}/transactions/all`);
    }

    pingHealth(): Observable<{ status: string; timestamp: string }> {
        return this.http.get<{ status: string; timestamp: string }>(`${this.baseUrl}/health`);
    }

    getCoupleIous(): Observable<CoupleIouSummary> {
        return this.http.get<CoupleIouSummary>(`${this.baseUrl}/couple/ious`);
    }

    createCoupleIou(data: CreateIouRequest): Observable<any> {
        return this.http.post(`${this.baseUrl}/couple/ious`, data);
    }

    settleCoupleIous(): Observable<any> {
        return this.http.post(`${this.baseUrl}/couple/ious/settle`, {});
    }

    getAuthProfile(): Observable<{ userId: number; username: string; promptPayId?: string | null }> {
        return this.http.get<{ userId: number; username: string; promptPayId?: string | null }>(`${this.baseUrl}/auth/profile`);
    }

    updatePromptPayId(promptPayId: string | null): Observable<{ promptPayId?: string | null }> {
        return this.http.put<{ promptPayId?: string | null }>(`${this.baseUrl}/auth/profile/promptpay`, { promptPayId });
    }

    getDbStats(): Observable<{ usedMB: number; maxMB: number; usagePercent: number; isNearFull: boolean }> {
        return this.http.get<{ usedMB: number; maxMB: number; usagePercent: number; isNearFull: boolean }>(`${this.baseUrl}/system/db-stats`);
    }

    autoMaintainDb(): Observable<{ beforeMB: number; afterMB: number; archivedCount: number }> {
        return this.http.post<{ beforeMB: number; afterMB: number; archivedCount: number }>(`${this.baseUrl}/system/auto-maintain`, {});
    }

    getSpendingCoach(payload: SpendingCoachRequest): Observable<SpendingCoachResponse> {
        return this.http.post<SpendingCoachResponse>(`${this.baseUrl}/ai/spending-coach`, payload);
    }

    getTrips(): Observable<TripLedger[]> {
        return this.http.get<TripLedger[]>(`${this.baseUrl}/trips`);
    }

    createTrip(payload: CreateTripRequest): Observable<{ id: number }> {
        return this.http.post<{ id: number }>(`${this.baseUrl}/trips`, payload);
    }

    updateTrip(tripId: number, payload: CreateTripRequest): Observable<{ updated: boolean }> {
        return this.http.put<{ updated: boolean }>(`${this.baseUrl}/trips/${tripId}`, payload);
    }

    deleteTrip(tripId: number): Observable<{ deleted: boolean }> {
        return this.http.delete<{ deleted: boolean }>(`${this.baseUrl}/trips/${tripId}`);
    }

    addTripExpense(tripId: number, payload: CreateTripExpenseRequest): Observable<{ id: number }> {
        return this.http.post<{ id: number }>(`${this.baseUrl}/trips/${tripId}/expenses`, payload);
    }

    updateTripExpense(tripId: number, expenseId: number, payload: CreateTripExpenseRequest): Observable<{ updated: boolean }> {
        return this.http.put<{ updated: boolean }>(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}`, payload);
    }

    deleteTripExpense(tripId: number, expenseId: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/trips/${tripId}/expenses/${expenseId}`);
    }

    completeTrip(tripId: number): Observable<{ status: string }> {
        return this.http.patch<{ status: string }>(`${this.baseUrl}/trips/${tripId}/complete`, {});
    }

    getGoalsAnalytics(): Observable<GoalAnalyticsItem[]> {
        return this.http.get<GoalAnalyticsItem[]>(`${this.baseUrl}/goals`);
    }

    createGoalItem(payload: CreateGoalItemRequest): Observable<{ id: number }> {
        return this.http.post<{ id: number }>(`${this.baseUrl}/goals`, payload);
    }

    depositGoalItem(goalId: number, payload: DepositGoalItemRequest): Observable<{ id: number; currentAmount: number }> {
        return this.http.post<{ id: number; currentAmount: number }>(`${this.baseUrl}/goals/${goalId}/deposit`, payload);
    }

    deleteGoalItem(goalId: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/goals/${goalId}`);
    }

    getSavingsGoals(): Observable<SavingsGoal[]> {
        return this.http.get<SavingsGoal[]>(`${this.baseUrl}/couple/goals`);
    }

    createSavingsGoal(data: CreateSavingsGoalRequest): Observable<any> {
        return this.http.post(`${this.baseUrl}/couple/goals`, data);
    }

    depositSavingsGoal(goalId: number, amount: number): Observable<SavingsGoal> {
        return this.http.post<SavingsGoal>(`${this.baseUrl}/couple/goals/${goalId}/deposit`, { amount });
    }

    deleteSavingsGoal(goalId: number): Observable<any> {
        return this.http.delete(`${this.baseUrl}/couple/goals/${goalId}`);
    }

    resolveImageUrl(imageUrl?: string | null): string | null {
        if (!imageUrl) return null;
        let normalized = imageUrl.trim();
        if (!normalized) return null;

        // แปลง URL ของ localhost หรือ Backend เดิมให้เป็น Relative Path (/uploads/...) เพื่อวิ่งผ่าน Vercel Proxy
        normalized = normalized.replace(
            /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|niphat-expense-api\.runasp\.net)/i,
            ''
        );

        if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
            return normalized;
        }
        const hostRoot = this.baseUrl.replace(/\/api\/?$/, '');
        return `${hostRoot}${normalized.startsWith('/') ? '' : '/'}${normalized}`;
    }
}
