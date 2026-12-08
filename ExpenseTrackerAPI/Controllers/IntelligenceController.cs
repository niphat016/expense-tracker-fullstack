using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class IntelligenceAskRequest
    {
        public string Question { get; set; } = string.Empty;
    }

    [Authorize]
    [ApiController]
    [Route("api/intelligence")]
    public class IntelligenceController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IRecurringRepository _recRepo;
        private readonly ISubscriptionRepository _subRepo;
        private readonly IConfiguration _configuration;
        private readonly IHttpClientFactory _httpClientFactory;

        public IntelligenceController(
            ITransactionRepository txRepo,
            IRecurringRepository recRepo,
            ISubscriptionRepository subRepo,
            IConfiguration configuration,
            IHttpClientFactory httpClientFactory)
        {
            _txRepo = txRepo;
            _recRepo = recRepo;
            _subRepo = subRepo;
            _configuration = configuration;
            _httpClientFactory = httpClientFactory;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet("overview")]
        public async Task<IActionResult> GetOverview()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();

            var today = DateTime.Today;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var prevStart = monthStart.AddMonths(-1);
            var prevEnd = monthStart.AddDays(-1);

            var curTx = await _txRepo.GetAllAsync(userId, null, null, null, monthStart, today);
            var prevTx = await _txRepo.GetAllAsync(userId, null, null, null, prevStart, prevEnd);
            var rec = await _recRepo.GetOverviewAsync(userId);
            var subs = await _subRepo.GetOverviewAsync(userId);

            decimal curIncome = curTx.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            decimal curExpense = curTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
            decimal prevExpense = prevTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            var topCategory = curTx
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryName)
                .Select(g => new { name = g.Key, amount = g.Sum(x => x.Amount) })
                .OrderByDescending(x => x.amount)
                .FirstOrDefault();

            var prevByCat = prevTx
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryName)
                .ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));

            var fastestGrowing = curTx
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryName)
                .Select(g =>
                {
                    var amt = g.Sum(x => x.Amount);
                    prevByCat.TryGetValue(g.Key, out var p);
                    return new { name = g.Key, delta = amt - p, current = amt, previous = p };
                })
                .OrderByDescending(x => x.delta)
                .FirstOrDefault();

            int daysElapsed = Math.Max(1, today.Day);
            int daysInMonth = DateTime.DaysInMonth(today.Year, today.Month);
            decimal dailyAvg = Math.Round(curExpense / daysElapsed, 2);
            decimal estMonthEndExpense = Math.Round(dailyAvg * daysInMonth, 2);
            decimal estMonthEndRemaining = Math.Round(curIncome - estMonthEndExpense, 2);

            return Ok(new
            {
                dataPeriod = $"{monthStart:yyyy-MM-dd} ถึง {today:yyyy-MM-dd}",
                actualIncome = curIncome,
                actualExpense = curExpense,
                actualNet = curIncome - curExpense,
                previousMonthExpense = prevExpense,
                topCategoryName = topCategory?.name ?? "ไม่มีรายจ่าย",
                topCategoryAmount = topCategory?.amount ?? 0m,
                fastestGrowingCategory = fastestGrowing?.name ?? "ไม่มีข้อมูล",
                fastestGrowingDelta = fastestGrowing?.delta ?? 0m,
                upcomingRecurringCount = rec.Upcoming.Count,
                upcomingRecurringTotal = rec.Upcoming.Where(r => r.TransType == "Expense").Sum(r => r.Amount),
                upcomingSubscriptionsCount = subs.UpcomingRenewals.Count,
                upcomingSubscriptionsTotal = subs.UpcomingRenewals.Sum(s => s.Amount),
                estimatedMonthEndExpense = estMonthEndExpense,
                estimatedMonthEndRemaining = estMonthEndRemaining,
                assumptionNote = $"ประมาณการสิ้นเดือนคำนวณจากค่าเฉลี่ยรายวันจริง {daysElapsed} วันแรก (฿{dailyAvg:N0}/วัน × {daysInMonth} วัน) ไม่ใช่ยอดจริงที่เกิดขึ้นแล้ว"
            });
        }

        [EnableRateLimiting("ai")]
        [HttpPost("ask")]
        public async Task<IActionResult> Ask([FromBody] IntelligenceAskRequest req, CancellationToken ct)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var question = req?.Question?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(question))
                return BadRequest(new { message = "กรุณาระบุคำถามทางการเงิน" });

            var today = DateTime.Today;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var prevStart = monthStart.AddMonths(-1);
            var prevEnd = monthStart.AddDays(-1);

            var curTx = await _txRepo.GetAllAsync(userId, null, null, null, monthStart, today);
            var prevTx = await _txRepo.GetAllAsync(userId, null, null, null, prevStart, prevEnd);
            var rec = await _recRepo.GetOverviewAsync(userId);
            var subs = await _subRepo.GetOverviewAsync(userId);

            decimal curIncome = curTx.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            decimal curExpense = curTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
            decimal prevExpense = prevTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            var prevByCat = prevTx.Where(t => t.TransType != "INCOME").GroupBy(t => t.CategoryName).ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));
            var catSummary = curTx
                .Where(t => t.TransType != "INCOME")
                .GroupBy(t => t.CategoryName)
                .Select(g =>
                {
                    var amt = g.Sum(x => x.Amount);
                    prevByCat.TryGetValue(g.Key, out var p);
                    return new { Name = g.Key, Amount = amt, Prev = p, Delta = amt - p };
                })
                .OrderByDescending(x => x.Amount)
                .ToList();

            var topGrow = catSummary.OrderByDescending(x => x.Delta).FirstOrDefault();
            int daysInMonth = DateTime.DaysInMonth(today.Year, today.Month);
            decimal dailyAvg = Math.Round(curExpense / Math.Max(1, today.Day), 2);
            decimal estRemaining = Math.Round(curIncome - (dailyAvg * daysInMonth), 2);

            // Also summarize active goals safely
            string goalContext = "ยังไม่มีเป้าหมายออม";
            var connStr = _configuration.GetConnectionString("DefaultConnection");
            if (!string.IsNullOrWhiteSpace(connStr))
            {
                try
                {
                    using var conn = new SqlConnection(connStr);
                    await conn.OpenAsync(ct);
                    const string gSql = @"
                        IF OBJECT_ID('dbo.T_SavingsGoal', 'U') IS NOT NULL
                        SELECT TOP 3 Title, TargetAmount, CurrentAmount, TargetDate
                        FROM dbo.T_SavingsGoal WHERE UserID = @UserId ORDER BY GoalID DESC;";
                    using var cmd = new SqlCommand(gSql, conn);
                    cmd.Parameters.AddWithValue("@UserId", userId);
                    using var r = await cmd.ExecuteReaderAsync(ct);
                    var gLines = new List<string>();
                    while (await r.ReadAsync(ct))
                    {
                        var title = r.GetString(0);
                        var tgt = r.GetDecimal(1);
                        var cur = r.GetDecimal(2);
                        var rem = Math.Max(0m, tgt - cur);
                        var tDate = r.IsDBNull(3) ? null : r.GetDateTime(3).ToString("yyyy-MM-dd");
                        gLines.Add($"{title}: เก็บแล้ว ฿{cur:N0}/฿{tgt:N0} (ขาดอีก ฿{rem:N0}{(tDate != null ? $", เป้าหมาย {tDate}" : "")})");
                    }
                    if (gLines.Count > 0) goalContext = string.Join("; ", gLines);
                }
                catch { }
            }

            string periodLabel = $"{monthStart:yyyy-MM-dd} ถึง {today:yyyy-MM-dd}";
            string deterministicAnswer = BuildDeterministicAnswer(
                question, periodLabel, curIncome, curExpense, prevExpense,
                topGrow?.Name, topGrow?.Delta ?? 0m,
                rec.Upcoming.Count, subs.UpcomingRenewals.Count,
                estRemaining, dailyAvg, goalContext);

            var apiKey = _configuration["Ocr:GeminiApiKey"]
                ?? _configuration["GeminiApiKey"]
                ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY");

            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return Ok(new
                {
                    answer = deterministicAnswer,
                    source = "DeterministicEngine",
                    dataPeriod = periodLabel,
                    aiUsed = false
                });
            }

            try
            {
                using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                timeoutCts.CancelAfter(TimeSpan.FromSeconds(12));

                var prompt = $@"คุณคือผู้ช่วยวิเคราะห์การเงินส่วนบุคคล Spendly Emerald ตอบเป็นภาษาไทยที่กระชับ ชัดเจน และห้ามแต่งตัวเลขขึ้นเองเด็ดขาด ใช้เฉพาะตัวเลขต่อไปนี้เท่านั้น:
- ช่วงข้อมูลจริง: {periodLabel}
- รายรับเดือนนี้ (จริง): ฿{curIncome:N2}
- รายจ่ายเดือนนี้ (จริง): ฿{curExpense:N2}
- รายจ่ายเดือนก่อน (จริง): ฿{prevExpense:N2}
- หมวดที่เพิ่มขึ้นมากสุด: {(topGrow != null ? $"{topGrow.Name} (+฿{topGrow.Delta:N0})" : "ไม่มี")}
- รายการประจำใกล้ถึงกำหนด 7 วัน: {rec.Upcoming.Count} รายการ
- ค่าสมาชิกใกล้ต่ออายุ: {subs.UpcomingRenewals.Count} รายการ
- ประมาณการเงินเหลือสิ้นเดือน (จากค่าเฉลี่ย ฿{dailyAvg:N0}/วัน): ฿{estRemaining:N0}
- เป้าหมายออม: {goalContext}

คำถามของผู้ใช้: ""{question}""
ตอบให้ตรงคำถาม ระบุช่วงข้อมูล และแยกชัดเจนว่าค่าไหนเป็นยอดจริง ค่าไหนเป็นประมาณการ";

                var client = _httpClientFactory.CreateClient();
                var payload = new
                {
                    contents = new[] { new { parts = new[] { new { text = prompt } } } }
                };
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={apiKey}";
                using var resp = await client.PostAsync(
                    endpoint,
                    new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json"),
                    timeoutCts.Token);

                if (resp.IsSuccessStatusCode)
                {
                    var json = await resp.Content.ReadAsStringAsync(timeoutCts.Token);
                    using var doc = JsonDocument.Parse(json);
                    var text = doc.RootElement
                        .GetProperty("candidates")[0]
                        .GetProperty("content")
                        .GetProperty("parts")[0]
                        .GetProperty("text")
                        .GetString();

                    if (!string.IsNullOrWhiteSpace(text))
                    {
                        return Ok(new
                        {
                            answer = text.Trim(),
                            source = "GeminiAI",
                            dataPeriod = periodLabel,
                            aiUsed = true
                        });
                    }
                }
            }
            catch
            {
                // Graceful fallback to deterministic engine when AI unavailable or timed out
            }

            return Ok(new
            {
                answer = deterministicAnswer,
                source = "DeterministicFallback",
                dataPeriod = periodLabel,
                aiUsed = false
            });
        }

        private static string BuildDeterministicAnswer(
            string q, string period, decimal inc, decimal exp, decimal prevExp,
            string? topGrowName, decimal topGrowDelta,
            int upRecCount, int upSubCount, decimal estRem, decimal dailyAvg, string goalCtx)
        {
            if (q.Contains("เพิ่ม") || q.Contains("หมวด"))
            {
                return topGrowName != null
                    ? $"[ข้อมูลจริง {period}] หมวดที่มีรายจ่ายเพิ่มขึ้นมากที่สุดเทียบเดือนก่อนคือ \"{topGrowName}\" (เปลี่ยนแปลง {(topGrowDelta >= 0 ? "+" : "")}฿{topGrowDelta:N0})"
                    : $"[ข้อมูลจริง {period}] ยังไม่มีข้อมูลหมวดหมู่รายจ่ายเพียงพอสำหรับการเปรียบเทียบ";
            }
            if (q.Contains("บิล") || q.Contains("ถึงกำหนด") || q.Contains("ค่าสมาชิก"))
            {
                return $"[ข้อมูลจริง] ขณะนี้มีรายการประจำใกล้ถึงกำหนดใน 7 วัน {upRecCount} รายการ และค่าสมาชิกใกล้ตัดรอบ {upSubCount} รายการ";
            }
            if (q.Contains("เหลือ") || q.Contains("สิ้นเดือน"))
            {
                return $"[ประมาณการจากข้อมูลจริง {period}] รายรับจริง ฿{inc:N0} รายจ่ายจริง ฿{exp:N0} (เฉลี่ย ฿{dailyAvg:N0}/วัน) คาดว่าสิ้นเดือนอาจคงเหลือประมาณ ฿{estRem:N0} (เป็นการประมาณการเชิงเส้น)";
            }
            if (q.Contains("ออม") || q.Contains("เป้าหมาย"))
            {
                return $"[ข้อมูลเป้าหมายออม] {goalCtx}";
            }
            return $"[ข้อมูลจริง {period}] เดือนนี้คุณมีรายรับ ฿{inc:N0}, รายจ่าย ฿{exp:N0} (เดือนก่อน ฿{prevExp:N0}), คงเหลือสุทธิ ฿{inc - exp:N0} และค่าใช้จ่ายเฉลี่ย ฿{dailyAvg:N0}/วัน";
        }
    }
}
