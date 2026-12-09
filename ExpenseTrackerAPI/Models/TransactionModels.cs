namespace ExpenseTrackerAPI.Models
{
    // กล่องข้อมูลสำหรับส่งกลับไปแสดงผลหน้าเว็บ
    public class TransactionDto
    {
        public int TransID { get; set; }
        public string TransDate { get; set; } = string.Empty;
        public string TransType { get; set; } = string.Empty;
        public string CategoryName { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public int CategoryID { get; set; }
        public string PaymentMethod { get; set; } = "เงินสด";
        public string? ImageUrl { get; set; }
        public string? SlipUrl { get; set; }
        public string AccountingType { get; set; } = "Normal";
        public string? TargetPaymentMethod { get; set; }
        public string CurrencyCode { get; set; } = "THB";
        public decimal? OriginalAmount { get; set; }
        public decimal ExchangeRate { get; set; } = 1.0m;
    }

    // กล่องข้อมูลสำหรับรับค่าจากหน้าเว็บตอนเพิ่ม/แก้ไข
    public class TransactionRequest
    {
        public DateTime TransDate { get; set; }
        public int CategoryID { get; set; }
        public string? Description { get; set; }
        public decimal Amount { get; set; }
        public string? PaymentMethod { get; set; }
        public string? ImageUrl { get; set; }
        public string? SlipUrl { get; set; }
        public string? AccountingType { get; set; }
        public string? TargetPaymentMethod { get; set; }
        public string? CurrencyCode { get; set; }
        public decimal? OriginalAmount { get; set; }
        public decimal? ExchangeRate { get; set; }
    }

    // กล่องข้อมูลสำหรับยอดสรุป 3 ช่องด้านบน
    public class TransactionSummaryDto
    {
        public decimal TotalIncome { get; set; }
        public decimal TotalExpense { get; set; }
        public decimal NetBalance { get; set; }
        public decimal TransferVolume { get; set; }
        public decimal SavingsFlow { get; set; }
        public decimal AdjustmentNet { get; set; }
    }

    // กล่องข้อมูลหมวดหมู่จากตาราง T_Category
    public class CategoryDto
    {
        public int CategoryID { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public string TransType { get; set; } = string.Empty;
    }

    // กล่องข้อมูลผลลัพธ์จากการอ่านสลิปโอนเงิน
    public class SlipParseResultDto
    {
        public string Type { get; set; } = "รายจ่าย";
        public decimal? Amount { get; set; }
        public string TransDate { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public int? CategoryId { get; set; }
        public string PaymentMethod { get; set; } = "โอนจ่าย";
        public string? SlipUrl { get; set; }
        public string RawText { get; set; } = string.Empty;
        public string Engine { get; set; } = string.Empty;
        public string DocumentType { get; set; } = "transfer_slip";
        public List<ReceiptItemDto> Items { get; set; } = [];
        public decimal VatAndService { get; set; }
    }

    public class ParseTextRequest
    {
        public string Text { get; set; } = string.Empty;
    }

    public class TextParseResultDto
    {
        public string Type { get; set; } = "รายจ่าย";
        public decimal? Amount { get; set; }
        public string Description { get; set; } = string.Empty;
        public int? CategoryId { get; set; }
        public string PaymentMethod { get; set; } = "เงินสด";
    }

    public class AiInsightsRequest
    {
        public int Month { get; set; }
        public int Year { get; set; }
    }

    public class AiInsightsResponse
    {
        public string Insights { get; set; } = string.Empty;
        public decimal TotalIncome { get; set; }
        public decimal TotalExpense { get; set; }
    }

    public class TrashTransactionDto : TransactionDto
    {
        public string DeletedAt { get; set; } = string.Empty;
        public int RemainingSeconds { get; set; }
        public int RemainingMinutes { get; set; }
    }

    public class WeeklyDigestDto
    {
        public string PeriodText { get; set; } = string.Empty;
        public decimal TotalIncome { get; set; }
        public decimal TotalExpense { get; set; }
        public decimal NetBalance { get; set; }
        public string TopCategory { get; set; } = string.Empty;
        public decimal TopCategoryAmount { get; set; }
        public int StreakDays { get; set; }
        public decimal? CoupleNetBalance { get; set; }
        public string? PartnerUsername { get; set; }
        public string SummaryText { get; set; } = string.Empty;
        public string HtmlBody { get; set; } = string.Empty;
    }

    public class ReceiptItemDto
    {
        public string Name { get; set; } = string.Empty;
        public decimal Qty { get; set; } = 1;
        public decimal Price { get; set; }
    }

    public class ReceiptItemizeResultDto
    {
        public bool IsTransferSlip { get; set; }
        public string? Message { get; set; }
        public string Merchant { get; set; } = string.Empty;
        public List<ReceiptItemDto> Items { get; set; } = [];
        public decimal VatAndService { get; set; }
        public decimal GrandTotal { get; set; }
    }

    public class SpendingRoastRequest
    {
        public string Persona { get; set; } = "bestie";
    }

    public class SpendingRoastResponse
    {
        public string Headline { get; set; } = string.Empty;
        public string RoastText { get; set; } = string.Empty;
        public string LeakSpot { get; set; } = string.Empty;
        public string SavingTip { get; set; } = string.Empty;
    }
}