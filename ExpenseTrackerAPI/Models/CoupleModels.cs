namespace ExpenseTrackerAPI.Models
{
    public class CoupleStatusDto
    {
        public int? CoupleId { get; set; }
        public string InviteCode { get; set; } = string.Empty;
        public bool IsLinked { get; set; }
        public int CurrentUserId { get; set; }
        public int? PartnerUserId { get; set; }
        public string? PartnerUsername { get; set; }
        public string? PromptPayId { get; set; }
        public string? PartnerPromptPayId { get; set; }
    }

    public class UpdatePromptPayRequest
    {
        public string? PromptPayId { get; set; }
    }

    public class JoinCoupleRequest
    {
        public string InviteCode { get; set; } = string.Empty;
    }

    public class CoupleIouItemDto
    {
        public int IouId { get; set; }
        public int PaidByUserId { get; set; }
        public string PaidByUsername { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public decimal TotalAmount { get; set; }
        public decimal SplitAmount { get; set; }
        public string IouDate { get; set; } = string.Empty;
        public bool IsSettled { get; set; }
    }

    public class CoupleIouSummaryDto
    {
        public decimal NetBalance { get; set; }
        public string? PartnerUsername { get; set; }
        public List<CoupleIouItemDto> Items { get; set; } = [];
    }

    public class CreateIouRequest
    {
        public int? PaidByUserId { get; set; }
        public string Description { get; set; } = string.Empty;
        public decimal TotalAmount { get; set; }
        public decimal SplitAmount { get; set; }
        public string? IouDate { get; set; }
    }

    public class SavingsGoalDto
    {
        public int GoalId { get; set; }
        public string GoalName { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public decimal CurrentAmount { get; set; }
        public string IconName { get; set; } = "piggy-bank";
        public bool IsShared { get; set; }
    }

    public class CreateSavingsGoalRequest
    {
        public string GoalName { get; set; } = string.Empty;
        public decimal TargetAmount { get; set; }
        public string IconName { get; set; } = "piggy-bank";
    }

    public class DepositGoalRequest
    {
        public decimal Amount { get; set; }
    }

    public class CoupleParseTextResultDto
    {
        public string ActionType { get; set; } = "IOU";
        public string PaidBy { get; set; } = "ME";
        public string? Description { get; set; }
        public decimal? TotalAmount { get; set; }
        public decimal? SplitAmount { get; set; }
        public int? GoalId { get; set; }
        public string? GoalName { get; set; }
        public decimal? Amount { get; set; }
    }
}
