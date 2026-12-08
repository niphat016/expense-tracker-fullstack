using System;
using System.Collections.Generic;

namespace ExpenseTrackerAPI.Models
{
    public class SubscriptionDto
    {
        public int SubscriptionId { get; set; }
        public int UserId { get; set; }
        public string ServiceName { get; set; } = string.Empty;
        public int CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string BillingCycle { get; set; } = "Monthly";
        public string NextBillingDate { get; set; } = string.Empty;
        public int ReminderDaysBefore { get; set; } = 3;
        public string Status { get; set; } = "Active";
        public bool AutoLogExpense { get; set; }
        public string? LastLoggedDate { get; set; }
        public string? Notes { get; set; }
        public decimal MonthlyEquivalent { get; set; }
        public decimal AnnualEquivalent { get; set; }
    }

    public class SubscriptionRequest
    {
        public string ServiceName { get; set; } = string.Empty;
        public int CategoryId { get; set; }
        public decimal Amount { get; set; }
        public string BillingCycle { get; set; } = "Monthly";
        public DateTime NextBillingDate { get; set; } = DateTime.Today;
        public int ReminderDaysBefore { get; set; } = 3;
        public string Status { get; set; } = "Active";
        public bool AutoLogExpense { get; set; }
        public string? Notes { get; set; }
    }

    public class UpdateSubscriptionStatusRequest
    {
        public string Status { get; set; } = "Active";
    }

    public class SubscriptionOverviewDto
    {
        public List<SubscriptionDto> Items { get; set; } = new();
        public decimal TotalMonthlyCost { get; set; }
        public decimal TotalAnnualCost { get; set; }
        public List<SubscriptionDto> UpcomingRenewals { get; set; } = new();
    }
}
