export interface Transaction {
    transID: number;
    transDate: string;
    transType: string;
    categoryName: string;
    description: string;
    amount: number;
    categoryID: number;
    paymentMethod: string;
    imageUrl?: string | null;
    slipUrl?: string | null;
    accountingType?: string;
    targetPaymentMethod?: string | null;
    currencyCode?: string;
    originalAmount?: number | null;
    exchangeRate?: number;
}

export interface TransactionRequest {
    transDate: string;
    categoryID: number;
    description: string;
    amount: number;
    paymentMethod: string;
    imageUrl?: string | null;
    slipUrl?: string | null;
    accountingType?: string;
    targetPaymentMethod?: string | null;
    currencyCode?: string;
    originalAmount?: number | null;
    exchangeRate?: number;
}

export interface Category {
    categoryID: number;
    categoryName: string;
    transType: string;
}

export interface TransactionSummary {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
}

export interface SlipParseResult {
    type?: string;
    amount: number | null;
    transDate: string;
    description: string;
    categoryId: number | null;
    paymentMethod: string;
    slipUrl?: string | null;
    rawText: string;
    engine: string;
    documentType?: 'transfer_slip' | 'receipt' | string;
    items?: ReceiptItem[];
    vatAndService?: number;
}

export interface Budget {
    budgetId: number;
    categoryId: number;
    categoryName: string;
    transType: string;
    monthlyLimit: number;
}

export interface BudgetUpsertRequest {
    categoryId: number;
    monthlyLimit: number;
}

export interface TextParseResult {
    type: string;
    amount: number | null;
    description: string;
    categoryId: number | null;
    paymentMethod: string;
}

export interface AiInsightsResponse {
    insights: string;
    totalIncome: number;
    totalExpense: number;
}

export interface CoupleStatus {
    coupleId: number | null;
    inviteCode: string;
    isLinked: boolean;
    currentUserId: number;
    partnerUserId: number | null;
    partnerUsername: string | null;
    promptPayId?: string | null;
    partnerPromptPayId?: string | null;
}

export interface CoupleIouItem {
    iouId: number;
    paidByUserId: number;
    paidByUsername: string;
    description: string;
    totalAmount: number;
    splitAmount: number;
    iouDate: string;
    isSettled: boolean;
}

export interface CoupleIouSummary {
    netBalance: number;
    partnerUsername: string | null;
    items: CoupleIouItem[];
}

export interface CreateIouRequest {
    paidByUserId?: number;
    description: string;
    totalAmount: number;
    splitAmount: number;
    iouDate: string;
}

export interface SavingsGoal {
    goalId: number;
    goalName: string;
    targetAmount: number;
    currentAmount: number;
    iconName: string;
    isShared: boolean;
}

export interface CreateSavingsGoalRequest {
    goalName: string;
    targetAmount: number;
    iconName: string;
}

export interface TrashTransaction extends Transaction {
    deletedAt: string;
    remainingSeconds: number;
    remainingMinutes: number;
}

export interface WeeklyDigest {
    periodText: string;
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    topCategory: string;
    topCategoryAmount: number;
    streakDays: number;
    coupleNetBalance: number | null;
    partnerUsername: string | null;
    summaryText: string;
    htmlBody: string;
}

export interface ReceiptItem {
    name: string;
    qty: number;
    price: number;
    splitMode?: 'ME' | 'PARTNER' | 'SPLIT';
}

export interface ReceiptItemizeResult {
    isTransferSlip?: boolean;
    message?: string | null;
    error?: string | null;
    detail?: string | null;
    merchant: string;
    items: ReceiptItem[];
    vatAndService: number;
    grandTotal: number;
}

export interface SpendingRoast {
    headline: string;
    roastText: string;
    leakSpot: string;
    savingTip: string;
}

export interface SavingJarLog {
    logId: number;
    jarId: number;
    userId: number;
    username: string;
    amount: number;
    linkedTransId?: number | null;
    createdAt: string;
}

export interface SavingJar {
    jarId: number;
    userId: number;
    partnerUserId: number | null;
    title: string;
    targetAmount: number;
    currentAmount: number;
    icon: string;
    logs: SavingJarLog[];
}

export interface CreateSavingJarRequest {
    title: string;
    targetAmount: number;
    icon: string;
    partnerUserID?: number | null;
}

export interface UpdateSavingJarRequest {
    title: string;
    targetAmount: number;
    currentAmount: number;
    icon: string;
}


export interface CoachCategoryComparison {
    categoryName: string;
    currentAmount: number;
    previousAmount: number;
}

export interface SpendingCoachRequest {
    totalIncome: number;
    totalExpense: number;
    dayOfMonth: number;
    daysInMonth: number;
    categories: CoachCategoryComparison[];
}

export interface SpendingCoachResponse {
    summary: string;
    insights: string[];
    recommendedDailyLimit: number;
}

export interface TripExpense {
    id: number;
    tripId: number;
    paidByUserId: number;
    paidByUsername: string;
    title: string;
    category: string;
    amount: number;
    splitType: 'EQUAL' | 'OWNER_ONLY' | 'PARTNER_ONLY';
    expenseDate: string;
}

export interface TripLedger {
    id: number;
    userId: number;
    partnerUserId: number | null;
    ownerUsername: string;
    partnerUsername: string | null;
    name: string;
    budget: number;
    startDate: string;
    endDate: string;
    status: 'ACTIVE' | 'COMPLETED';
    createdAt: string;
    expenses: TripExpense[];
}

export interface CreateTripRequest {
    name: string;
    budget: number;
    startDate: string;
    endDate: string;
}

export interface CreateTripExpenseRequest {
    paidByUserId?: number;
    title: string;
    category: string;
    amount: number;
    splitType: 'EQUAL' | 'OWNER_ONLY' | 'PARTNER_ONLY';
    expenseDate: string;
}


export interface GoalDepositItem {
    id: number;
    goalId: number;
    userId: number;
    username: string;
    amount: number;
    note?: string | null;
    depositDate: string;
}

export interface GoalAnalyticsItem {
    id: number;
    userId: number;
    partnerUserId: number | null;
    title: string;
    category: string;
    icon: string;
    targetAmount: number;
    currentAmount: number;
    targetDate?: string | null;
    createdAt: string;
    status?: 'Active' | 'Paused' | 'Completed' | 'Archived';
    monthlyTarget?: number | null;
    deposits: GoalDepositItem[];
}

export interface CreateGoalItemRequest {
    title: string;
    category: string;
    icon: string;
    targetAmount: number;
    targetDate?: string | null;
}

export interface DepositGoalItemRequest {
    amount: number;
    note?: string | null;
    depositDate?: string;
}
