namespace ExpenseTrackerAPI.Models
{
    public class SavingJarLogDto
    {
        public int LogId { get; set; }
        public int JarId { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public int? LinkedTransId { get; set; }
        public string CreatedAt { get; set; } = string.Empty;
    }

    public class SavingJarDto
    {
        public int JarId { get; set; }
        public int UserId { get; set; }
        public int? PartnerUserId { get; set; }
        public string Title { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public decimal CurrentAmount { get; set; }
        public string Icon { get; set; } = "piggy-bank";
        public List<SavingJarLogDto> Logs { get; set; } = [];
    }

    public class CreateSavingJarRequest
    {
        public string Title { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public string Icon { get; set; } = "piggy-bank";
        public int? PartnerUserID { get; set; }
    }

    public class UpdateSavingJarRequest
    {
        public string Title { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public decimal CurrentAmount { get; set; }
        public string Icon { get; set; } = "piggy-bank";
    }

    public class DepositSavingJarRequest
    {
        public decimal Amount { get; set; }
        public bool DeductFromBalance { get; set; } = true;
    }

    public class UpdateSavingJarLogRequest
    {
        public decimal Amount { get; set; }
    }
}
