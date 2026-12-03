using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/reports")]
    [ApiController]
    public class ReportsController : ControllerBase
    {
        private static readonly string[] ThaiShortMonths =
        [
            "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
            "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
        ];

        private readonly ITransactionRepository _transactionRepository;
        private readonly ICoupleRepository _coupleRepository;
        private readonly IConfiguration _configuration;

        public ReportsController(
            ITransactionRepository transactionRepository,
            ICoupleRepository coupleRepository,
            IConfiguration configuration)
        {
            _transactionRepository = transactionRepository;
            _coupleRepository = coupleRepository;
            _configuration = configuration;
        }

        [AllowAnonymous]
        [HttpGet("weekly-digest")]
        public async Task<IActionResult> GetWeeklyDigest([FromQuery] int? userId)
        {
            int targetUserId;
            var claimVal = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (User.Identity?.IsAuthenticated == true && int.TryParse(claimVal, out var jwtUserId) && jwtUserId > 0)
            {
                targetUserId = jwtUserId;
            }
            else if (IsValidApiKey())
            {
                targetUserId = userId is > 0 ? userId.Value : 1;
            }
            else
            {
                return Unauthorized(new { message = "กรุณาเข้าสู่ระบบหรือระบุ X-Api-Key ที่ถูกต้อง" });
            }

            var endDate = DateTime.Today;
            var startDate = endDate.AddDays(-6);

            var weeklyTx = await _transactionRepository.GetAllAsync(targetUserId, null, null, null, startDate, endDate);
            var allTx = await _transactionRepository.GetAllAsync(targetUserId, null, null, null, null, null);

            var totalIncome = weeklyTx.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            var totalExpense = weeklyTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
            var netBalance = totalIncome - totalExpense;

            var topCategoryGroup = weeklyTx
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryName)
                .Select(g => new { Name = g.Key, Total = g.Sum(x => x.Amount) })
                .OrderByDescending(g => g.Total)
                .FirstOrDefault();

            var topCategory = topCategoryGroup?.Name ?? "ไม่มีรายจ่าย";
            var topCategoryAmount = topCategoryGroup?.Total ?? 0m;

            var streakDays = CalculateStreakDays(allTx);

            decimal? coupleNetBalance = null;
            string? partnerUsername = null;
            var coupleStatus = await _coupleRepository.GetOrCreateStatusAsync(targetUserId);
            if (coupleStatus.IsLinked)
            {
                var iouSummary = await _coupleRepository.GetIousAsync(targetUserId);
                coupleNetBalance = iouSummary.NetBalance;
                partnerUsername = coupleStatus.PartnerUsername;
            }

            var periodText = $"{FormatThaiShortDate(startDate)} - {FormatThaiShortDate(endDate)}";
            var thCulture = CultureInfo.GetCultureInfo("th-TH");
            string Fmt(decimal val) => val.ToString("#,##0.00", thCulture);

            var sb = new StringBuilder();
            sb.AppendLine($"สรุปการเงินรอบสัปดาห์ ({periodText})");
            sb.AppendLine($"- รายรับรวม: +{Fmt(totalIncome)} บาท");
            sb.AppendLine($"- รายจ่ายรวม: -{Fmt(totalExpense)} บาท");
            sb.AppendLine($"- คงเหลือสุทธิ: {(netBalance >= 0 ? "+" : "")}{Fmt(netBalance)} บาท");
            sb.AppendLine($"- หมวดที่ใช้เยอะสุด: {topCategory}" + (topCategoryAmount > 0 ? $" ({Fmt(topCategoryAmount)} บาท)" : ""));
            sb.AppendLine($"- วินัยการจดต่อเนื่อง (Streak): {streakDays} วัน");
            if (coupleNetBalance.HasValue && !string.IsNullOrWhiteSpace(partnerUsername))
            {
                var coupleText = coupleNetBalance.Value > 0
                    ? $"คุณสำรองจ่ายให้ {partnerUsername} +{Fmt(coupleNetBalance.Value)} บาท"
                    : coupleNetBalance.Value < 0
                        ? $"คุณค้างจ่าย {partnerUsername} {Fmt(Math.Abs(coupleNetBalance.Value))} บาท"
                        : $"เคลียร์กับ {partnerUsername} ครบแล้ว (0.00 บาท)";
                sb.AppendLine($"- ยอดคู่รัก: {coupleText}");
            }

            var coupleHtmlRow = coupleNetBalance.HasValue && !string.IsNullOrWhiteSpace(partnerUsername)
                ? $"<tr><td style=\"padding:6px 0;color:#64748b;\">ยอดคู่รัก ({System.Net.WebUtility.HtmlEncode(partnerUsername)})</td><td style=\"padding:6px 0;text-align:right;font-weight:700;\">{(coupleNetBalance.Value >= 0 ? "+" : "")}{Fmt(coupleNetBalance.Value)} บาท</td></tr>"
                : string.Empty;

            var htmlBody = $@"
<div style=""font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;padding:20px;background:#f8fafc;border-radius:16px;border:1px solid #e2e8f0;color:#0f172a;"">
  <h2 style=""margin:0 0 4px;font-size:18px;"">สรุปการเงินรอบสัปดาห์</h2>
  <p style=""margin:0 0 16px;font-size:13px;color:#64748b;"">{periodText}</p>
  <table style=""width:100%;border-collapse:collapse;font-size:14px;"">
    <tr><td style=""padding:6px 0;color:#64748b;"">รายรับรวม</td><td style=""padding:6px 0;text-align:right;color:#059669;font-weight:700;"">+{Fmt(totalIncome)} บาท</td></tr>
    <tr><td style=""padding:6px 0;color:#64748b;"">รายจ่ายรวม</td><td style=""padding:6px 0;text-align:right;color:#dc2626;font-weight:700;"">-{Fmt(totalExpense)} บาท</td></tr>
    <tr><td style=""padding:6px 0;color:#64748b;"">คงเหลือสุทธิ</td><td style=""padding:6px 0;text-align:right;font-weight:700;"">{(netBalance >= 0 ? "+" : "")}{Fmt(netBalance)} บาท</td></tr>
    <tr><td style=""padding:6px 0;color:#64748b;"">หมวดที่ใช้เยอะสุด</td><td style=""padding:6px 0;text-align:right;font-weight:700;"">{System.Net.WebUtility.HtmlEncode(topCategory)}</td></tr>
    <tr><td style=""padding:6px 0;color:#64748b;"">Streak การจดต่อเนื่อง</td><td style=""padding:6px 0;text-align:right;font-weight:700;"">{streakDays} วัน</td></tr>
    {coupleHtmlRow}
  </table>
</div>".Trim();

            return Ok(new WeeklyDigestDto
            {
                PeriodText = periodText,
                TotalIncome = totalIncome,
                TotalExpense = totalExpense,
                NetBalance = netBalance,
                TopCategory = topCategory,
                TopCategoryAmount = topCategoryAmount,
                StreakDays = streakDays,
                CoupleNetBalance = coupleNetBalance,
                PartnerUsername = partnerUsername,
                SummaryText = sb.ToString().Trim(),
                HtmlBody = htmlBody
            });
        }

        private bool IsValidApiKey()
        {
            var configuredKey = _configuration["Reports:ApiKey"];
            if (string.IsNullOrWhiteSpace(configuredKey))
            {
                configuredKey = Environment.GetEnvironmentVariable("REPORTS_API_KEY");
            }
            if (string.IsNullOrWhiteSpace(configuredKey)) return false;

            if (!Request.Headers.TryGetValue("X-Api-Key", out var providedKey)) return false;
            var provided = providedKey.ToString().Trim();
            if (string.IsNullOrEmpty(provided)) return false;

            return CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(configuredKey.Trim()),
                Encoding.UTF8.GetBytes(provided));
        }

        private static string FormatThaiShortDate(DateTime dt)
        {
            var beYearShort = ((dt.Year + 543) % 100).ToString("00");
            return $"{dt.Day} {ThaiShortMonths[dt.Month - 1]} {beYearShort}";
        }

        private static int CalculateStreakDays(List<TransactionDto> transactions)
        {
            var dates = transactions
                .Select(t => t.TransDate)
                .Where(d => !string.IsNullOrWhiteSpace(d))
                .ToHashSet(StringComparer.Ordinal);

            var today = DateTime.Today;
            var cursor = dates.Contains(today.ToString("yyyy-MM-dd"))
                ? today
                : today.AddDays(-1);

            if (!dates.Contains(cursor.ToString("yyyy-MM-dd")))
            {
                return 0;
            }

            var streak = 0;
            while (dates.Contains(cursor.ToString("yyyy-MM-dd")))
            {
                streak++;
                cursor = cursor.AddDays(-1);
            }
            return streak;
        }
    }
}
