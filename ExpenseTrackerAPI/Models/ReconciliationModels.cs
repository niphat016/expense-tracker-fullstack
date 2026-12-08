using System;
using System.Collections.Generic;

namespace ExpenseTrackerAPI.Models
{
    public class AccountRecordedSummaryDto
    {
        public string AccountName { get; set; } = string.Empty;
        public decimal RecordedBalance { get; set; }
        public int TransactionCount { get; set; }
        public string? LastReconciledDate { get; set; }
        public string? LastStatus { get; set; }
    }

    public class ReconciliationDto
    {
        public int ReconciliationId { get; set; }
        public int UserId { get; set; }
        public string AccountName { get; set; } = string.Empty;
        public string PeriodDate { get; set; } = string.Empty;
        public decimal RecordedBalance { get; set; }
        public decimal ActualBalance { get; set; }
        public decimal Difference { get; set; }
        public string Status { get; set; } = "Unresolved";
        public int? AdjustmentTransId { get; set; }
        public string? CheckedTransactionIdsJson { get; set; }
        public string? Notes { get; set; }
        public string CreatedAt { get; set; } = string.Empty;
    }

    public class CreateReconciliationRequest
    {
        public string AccountName { get; set; } = "กระเป๋าสตางค์";
        public DateTime PeriodDate { get; set; } = DateTime.Today;
        public decimal ActualBalance { get; set; }
        public List<int>? CheckedTransactionIds { get; set; }
        public bool CreateAdjustmentTransaction { get; set; }
        public string? Notes { get; set; }
    }

    public class ReconciliationOverviewDto
    {
        public List<AccountRecordedSummaryDto> Accounts { get; set; } = new();
        public List<ReconciliationDto> History { get; set; } = new();
    }
}
