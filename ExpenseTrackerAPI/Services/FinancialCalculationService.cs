using System;
using System.Collections.Generic;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public class FinancialAggregateResult
    {
        public decimal TotalIncome { get; set; }
        public decimal TotalExpense { get; set; }
        public decimal NetBalance { get; set; }
        public decimal TransferVolume { get; set; }
        public decimal SavingsFlow { get; set; }
        public decimal AdjustmentNet { get; set; }
        public Dictionary<string, decimal> WalletBalances { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    }

    public interface IFinancialCalculationService
    {
        FinancialAggregateResult Aggregate(IEnumerable<TransactionDto> transactions);
    }

    public class FinancialCalculationService : IFinancialCalculationService
    {
        public FinancialAggregateResult Aggregate(IEnumerable<TransactionDto> transactions)
        {
            var result = new FinancialAggregateResult();

            foreach (var t in transactions)
            {
                var acct = (t.AccountingType ?? "Normal").Trim();
                var wallet = string.IsNullOrWhiteSpace(t.PaymentMethod) ? "เงินสด" : t.PaymentMethod.Trim();
                var amount = t.Amount;
                var isIncome = string.Equals(t.TransType, "INCOME", StringComparison.OrdinalIgnoreCase);

                if (!result.WalletBalances.ContainsKey(wallet))
                    result.WalletBalances[wallet] = 0m;

                switch (acct)
                {
                    case "Transfer":
                    case "CreditCardRepayment":
                    case "SavingsContribution":
                    case "SavingsWithdrawal":
                        // Internal movements must NOT inflate Income or Expense
                        result.TransferVolume += amount;
                        if (acct is "SavingsContribution" or "SavingsWithdrawal")
                            result.SavingsFlow += (acct == "SavingsContribution" ? amount : -amount);

                        result.WalletBalances[wallet] -= amount;
                        if (!string.IsNullOrWhiteSpace(t.TargetPaymentMethod))
                        {
                            var tgt = t.TargetPaymentMethod.Trim();
                            if (!result.WalletBalances.ContainsKey(tgt))
                                result.WalletBalances[tgt] = 0m;
                            result.WalletBalances[tgt] += amount;
                        }
                        break;

                    case "Refund":
                        // Refunds reduce net Expense and credit the wallet
                        result.TotalExpense = Math.Max(0m, result.TotalExpense - amount);
                        result.WalletBalances[wallet] += amount;
                        break;

                    case "ReconciliationAdjustment":
                        // Tracked separately from normal spending, updates wallet balance
                        result.AdjustmentNet += (isIncome ? amount : -amount);
                        result.WalletBalances[wallet] += (isIncome ? amount : -amount);
                        break;

                    default:
                        // Normal or CreditCardPurchase
                        if (isIncome)
                        {
                            result.TotalIncome += amount;
                            result.WalletBalances[wallet] += amount;
                        }
                        else
                        {
                            result.TotalExpense += amount;
                            result.WalletBalances[wallet] -= amount;
                        }
                        break;
                }
            }

            result.NetBalance = result.TotalIncome - result.TotalExpense;
            return result;
        }
    }
}
