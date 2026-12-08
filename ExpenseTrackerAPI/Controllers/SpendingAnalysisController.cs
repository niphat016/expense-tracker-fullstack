using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/spending-analysis")]
    public class SpendingAnalysisController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;

        public SpendingAnalysisController(ITransactionRepository txRepo)
        {
            _txRepo = txRepo;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetAnalysis(
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] string? wallet,
            [FromQuery] int? categoryId,
            [FromQuery] string? merchant,
            [FromQuery] string? transType)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();

            var end = (endDate ?? DateTime.Today).Date;
            var start = (startDate ?? new DateTime(end.Year, end.Month, 1)).Date;
            if (start > end) (start, end) = (end, start);

            var spanDays = Math.Max(1, (end - start).Days + 1);
            var prevEnd = start.AddDays(-1);
            var prevStart = prevEnd.AddDays(-(spanDays - 1));

            var currentRaw = await _txRepo.GetAllAsync(userId, categoryId, null, wallet, start, end);
            var prevRaw = await _txRepo.GetAllAsync(userId, categoryId, null, wallet, prevStart, prevEnd);
            var sixMonthRaw = await _txRepo.GetAllAsync(userId, categoryId, null, wallet, DateTime.Today.AddMonths(-5).Date, DateTime.Today);

            IEnumerable<Models.TransactionDto> FilterExtra(IEnumerable<Models.TransactionDto> list)
            {
                var q = list;
                if (!string.IsNullOrWhiteSpace(merchant))
                {
                    var mTrim = merchant.Trim();
                    q = q.Where(t => (t.Description ?? string.Empty).Contains(mTrim, StringComparison.OrdinalIgnoreCase));
                }
                if (!string.IsNullOrWhiteSpace(transType) && transType != "ALL")
                {
                    var tt = transType.Trim().ToUpperInvariant();
                    q = q.Where(t => string.Equals(t.TransType, tt, StringComparison.OrdinalIgnoreCase));
                }
                return q;
            }

            var current = FilterExtra(currentRaw).ToList();
            var prev = FilterExtra(prevRaw).ToList();

            var totalIncome = current.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            var totalExpense = current.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
            var prevExpense = prev.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            var prevCatMap = prev
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryID)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));

            var topCategories = current
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => new { t.CategoryID, t.CategoryName })
                .Select(g =>
                {
                    var amt = g.Sum(x => x.Amount);
                    prevCatMap.TryGetValue(g.Key.CategoryID, out var pAmt);
                    var growth = pAmt > 0 ? Math.Round(((amt - pAmt) / pAmt) * 100m, 1) : (amt > 0 ? 100m : 0m);
                    return new
                    {
                        categoryId = g.Key.CategoryID,
                        categoryName = g.Key.CategoryName,
                        amount = amt,
                        count = g.Count(),
                        percentage = totalExpense > 0 ? Math.Round((amt / totalExpense) * 100m, 1) : 0m,
                        previousAmount = pAmt,
                        growthPercent = growth
                    };
                })
                .OrderByDescending(x => x.amount)
                .Take(8)
                .ToList();

            var topMerchants = current
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => string.IsNullOrWhiteSpace(t.Description) ? t.CategoryName : t.Description.Trim())
                .Select(g => new
                {
                    merchant = g.Key,
                    amount = g.Sum(x => x.Amount),
                    count = g.Count(),
                    averageAmount = Math.Round(g.Average(x => x.Amount), 2),
                    lastDate = g.Max(x => x.TransDate)
                })
                .OrderByDescending(x => x.amount)
                .Take(8)
                .ToList();

            var monthlyTrends = Enumerable.Range(0, 6)
                .Select(offset =>
                {
                    var mDt = new DateTime(DateTime.Today.Year, DateTime.Today.Month, 1).AddMonths(-(5 - offset));
                    var ym = mDt.ToString("yyyy-MM");
                    var mList = sixMonthRaw.Where(t => t.TransDate.StartsWith(ym)).ToList();
                    return new
                    {
                        month = ym,
                        income = mList.Where(t => t.TransType == "INCOME").Sum(t => t.Amount),
                        expense = mList.Where(t => t.TransType != "INCOME").Sum(t => t.Amount)
                    };
                })
                .ToList();

            // Weekly comparison (current 7d vs previous 7d)
            var weekEnd = DateTime.Today;
            var weekStart = weekEnd.AddDays(-6);
            var prevWeekStart = weekStart.AddDays(-7);
            var prevWeekEnd = weekStart.AddDays(-1);
            var thisWeekExp = sixMonthRaw
                .Where(t => t.TransType != "INCOME" && DateTime.TryParse(t.TransDate, out var d) && d >= weekStart && d <= weekEnd)
                .Sum(t => t.Amount);
            var lastWeekExp = sixMonthRaw
                .Where(t => t.TransType != "INCOME" && DateTime.TryParse(t.TransDate, out var d) && d >= prevWeekStart && d <= prevWeekEnd)
                .Sum(t => t.Amount);

            // Evidence-based Anomaly Detection (requires >= 3 baseline items in category and > 2.2x average & > 500 THB)
            var baselineByCat = sixMonthRaw
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryID)
                .Where(g => g.Count() >= 3)
                .ToDictionary(g => g.Key, g => new { Avg = g.Average(x => x.Amount), Count = g.Count() });

            var anomalies = new List<object>();
            foreach (var t in current.Where(x => x.TransType != "INCOME").OrderByDescending(x => x.Amount))
            {
                if (baselineByCat.TryGetValue(t.CategoryID, out var stats))
                {
                    if (t.Amount > Math.Max(500m, stats.Avg * 2.2m))
                    {
                        var ratio = Math.Round(t.Amount / Math.Max(1m, stats.Avg), 1);
                        anomalies.Add(new
                        {
                            transId = t.TransID,
                            transDate = t.TransDate,
                            description = string.IsNullOrWhiteSpace(t.Description) ? t.CategoryName : t.Description,
                            categoryName = t.CategoryName,
                            amount = t.Amount,
                            categoryAverage = Math.Round(stats.Avg, 2),
                            explanation = $"ยอด ฿{t.Amount:N0} สูงกว่าค่าเฉลี่ยหมวด \"{t.CategoryName}\" ({stats.Avg:N0} ฿ จาก {stats.Count} รายการย้อนหลัง) ประมาณ {ratio} เท่า"
                        });
                    }
                }
                if (anomalies.Count >= 5) break;
            }

            // Weekday vs Weekend distribution
            decimal weekdayExp = 0m, weekendExp = 0m;
            foreach (var t in current.Where(x => x.TransType != "INCOME"))
            {
                if (DateTime.TryParse(t.TransDate, out var dt))
                {
                    if (dt.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) weekendExp += t.Amount;
                    else weekdayExp += t.Amount;
                }
            }

            return Ok(new
            {
                periodStart = start.ToString("yyyy-MM-dd"),
                periodEnd = end.ToString("yyyy-MM-dd"),
                totalIncome,
                totalExpense,
                previousExpense = prevExpense,
                expenseChangePercent = prevExpense > 0 ? Math.Round(((totalExpense - prevExpense) / prevExpense) * 100m, 1) : 0m,
                thisWeekExpense = thisWeekExp,
                lastWeekExpense = lastWeekExp,
                weekdayExpense = weekdayExp,
                weekendExpense = weekendExp,
                topCategories,
                topMerchants,
                monthlyTrends,
                anomalies
            });
        }
    }
}
