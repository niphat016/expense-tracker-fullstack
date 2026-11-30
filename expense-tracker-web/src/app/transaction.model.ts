export interface Transaction {
    transID: number;
    transDate: string;
    transType: string;
    categoryName: string;
    description: string;
    amount: number;
    categoryID: number;
    paymentMethod: string;
}

export interface TransactionRequest {
    transDate: string;
    categoryID: number;
    description: string;
    amount: number;
    paymentMethod: string;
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