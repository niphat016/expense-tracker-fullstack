using System;
using System.Collections.Generic;

namespace ExpenseTrackerAPI.Models
{
    public class RecurringTransactionDto
    {
        public int RecurringId { get; set; }
        public int UserId { get; set; }
        public string Title { get; set; } = string.Empty;
        public string TransType { get; set; } = "Expense";
        public decimal Amount { get; set; }
        public int CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public string PaymentMethod { get; set; } = "โอนเงิน";
        public string Frequency { get; set; } = "Monthly";
        public int IntervalValue { get; set; } = 1;
        public int? DayOfMonth { get; set; }
        public int? DayOfWeek { get; set; }
        public string StartDate { get; set; } = string.Empty;
        public string? EndDate { get; set; }
        public string NextRunDate { get; set; } = string.Empty;
        public string? LastRunDate { get; set; }
        public bool AutoCreateTransaction { get; set; } = true;
        public bool IsActive { get; set; } = true;
        public string? Notes { get; set; }
    }

    public class RecurringTransactionRequest
    {
        public string Title { get; set; } = string.Empty;
        public string TransType { get; set; } = "Expense";
        public decimal Amount { get; set; }
        public int CategoryId { get; set; }
        public string PaymentMethod { get; set; } = "โอนเงิน";
        public string Frequency { get; set; } = "Monthly";
        public int IntervalValue { get; set; } = 1;
        public int? DayOfMonth { get; set; }
        public int? DayOfWeek { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime? EndDate { get; set; }
        public bool AutoCreateTransaction { get; set; } = true;
        public bool IsActive { get; set; } = true;
        public string? Notes { get; set; }
    }

    public class RecurringOccurrenceDto
    {
        public int OccurrenceId { get; set; }
        public int RecurringId { get; set; }
        public string Title { get; set; } = string.Empty;
        public string ScheduledDate { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
        public int? CreatedTransId { get; set; }
        public decimal Amount { get; set; }
        public string TransType { get; set; } = "Expense";
        public string CategoryName { get; set; } = string.Empty;
        public string ProcessedAt { get; set; } = string.Empty;
    }

    public class ToggleRecurringRequest
    {
        public bool IsActive { get; set; }
    }

    public class ProcessDueResultDto
    {
        public int ProcessedCount { get; set; }
        public int CreatedCount { get; set; }
        public int SkippedCount { get; set; }
        public List<RecurringOccurrenceDto> Occurrences { get; set; } = new();
    }

    public class RecurringOverviewDto
    {
        public List<RecurringTransactionDto> Rules { get; set; } = new();
        public List<RecurringOccurrenceDto> RecentOccurrences { get; set; } = new();
        public List<RecurringTransactionDto> Upcoming { get; set; } = new();
    }
}
