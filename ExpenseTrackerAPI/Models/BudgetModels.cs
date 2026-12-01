namespace ExpenseTrackerAPI.Models
{
    public class BudgetDto
    {
        public int BudgetId { get; set; }
        public int CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public string TransType { get; set; } = "EXPENSE";
        public decimal MonthlyLimit { get; set; }
    }

    public class BudgetUpsertRequest
    {
        public int CategoryId { get; set; }
        public decimal MonthlyLimit { get; set; }
    }
}
