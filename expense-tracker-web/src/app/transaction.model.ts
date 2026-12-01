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
}

export interface TransactionRequest {
    transDate: string;
    categoryID: number;
    description: string;
    amount: number;
    paymentMethod: string;
    imageUrl?: string | null;
    slipUrl?: string | null;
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