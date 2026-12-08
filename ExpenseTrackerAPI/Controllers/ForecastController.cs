using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class SaveScenarioRequest
    {
        public string Name { get; set; } = string.Empty;
        public decimal PlannedExpense { get; set; }
        public decimal SavingsDelta { get; set; }
        public decimal ExtraIncome { get; set; }
        public decimal RecurringDelta { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/forecast")]
    public class ForecastController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IRecurringRepository _recRepo;
        private readonly ISubscriptionRepository _subRepo;
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public ForecastController(
            ITransactionRepository txRepo,
            IRecurringRepository recRepo,
            ISubscriptionRepository subRepo,
            IUltimateSchemaInitializer schema,
            IConfiguration configuration)
        {
            _txRepo = txRepo;
            _recRepo = recRepo;
            _subRepo = subRepo;
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetForecast(
            [FromQuery] int horizonDays = 30,
            [FromQuery] decimal plannedExpense = 0m,
            [FromQuery] decimal savingsDelta = 0m,
            [FromQuery] decimal extraIncome = 0m,
            [FromQuery] decimal recurringDelta = 0m)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            horizonDays = Math.Clamp(horizonDays, 7, 90);
            var today = DateTime.Today;
            var historyStart = today.AddDays(-89);

            var allTx = await _txRepo.GetAllAsync(userId, null, null, null, null, null);
            var recentTx = allTx.Where(t => DateTime.TryParse(t.TransDate, out var dt) && dt >= historyStart && dt <= today).ToList();

            decimal actualBalance = allTx.Where(t => t.TransType == "INCOME").Sum(t => t.Amount)
                                  - allTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            var activeDays = recentTx.Select(t => t.TransDate).Distinct().Count();
            // Exclude recurring-tagged descriptions from discretionary daily baseline to avoid double-counting
            var discretionaryExp = recentTx
                .Where(t => t.TransType != "INCOME" && !(t.Description ?? "").StartsWith("[รายการประจำ]") && !(t.Description ?? "").StartsWith("[ค่าสมาชิก]"))
                .Sum(t => t.Amount);
            int denomDays = Math.Max(1, Math.Min(90, activeDays > 0 ? Math.Max(activeDays, 14) : 30));
            decimal dailyVariableAvg = Math.Round(discretionaryExp / denomDays, 2);

            var recOverview = await _recRepo.GetOverviewAsync(userId);
            var subOverview = await _subRepo.GetOverviewAsync(userId);

            // Load custom unlinked bills in horizon
            var pendingBills = new List<(string Title, DateTime DueDate, decimal Amount)>();
            if (!string.IsNullOrWhiteSpace(_connStr))
            {
                using var conn = new SqlConnection(_connStr);
                await conn.OpenAsync();
                const string bSql = @"
                    SELECT Title, DueDate, Amount FROM dbo.T_BillReminder
                    WHERE UserId = @UserId AND Status IN (N'Pending', N'Snoozed')
                      AND LinkedRecurringId IS NULL AND LinkedSubscriptionId IS NULL
                      AND DueDate >= @Start AND DueDate <= @End;";
                using var cmd = new SqlCommand(bSql, conn);
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@Start", today);
                cmd.Parameters.AddWithValue("@End", today.AddDays(horizonDays));
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    pendingBills.Add((r.GetString(0), r.GetDateTime(1).Date, r.GetDecimal(2)));
                }
            }

            var dailyPoints = new List<object>();
            decimal runningBalance = actualBalance + extraIncome - plannedExpense - savingsDelta;
            decimal expectedIncome = extraIncome;
            decimal expectedRecurring = 0m;
            decimal expectedSubscriptions = 0m;
            decimal expectedBills = plannedExpense + savingsDelta;

            for (int d = 0; d <= horizonDays; d++)
            {
                var dt = today.AddDays(d);
                var dtStr = dt.ToString("yyyy-MM-dd");

                decimal dayInc = 0m;
                decimal dayExp = d == 0 ? 0m : dailyVariableAvg;

                foreach (var r in recOverview.Rules.Where(x => x.IsActive))
                {
                    if (DateTime.TryParse(r.NextRunDate, out var nr) && nr.Date == dt)
                    {
                        if (r.TransType == "Income") { dayInc += r.Amount; expectedIncome += r.Amount; }
                        else { dayExp += r.Amount + recurringDelta; expectedRecurring += r.Amount + recurringDelta; }
                    }
                }

                foreach (var s in subOverview.Items.Where(x => x.Status == "Active"))
                {
                    if (DateTime.TryParse(s.NextBillingDate, out var nb) && nb.Date == dt)
                    {
                        dayExp += s.Amount;
                        expectedSubscriptions += s.Amount;
                    }
                }

                foreach (var b in pendingBills.Where(x => x.DueDate == dt))
                {
                    dayExp += b.Amount;
                    expectedBills += b.Amount;
                }

                if (d > 0)
                {
                    runningBalance += (dayInc - dayExp);
                }

                dailyPoints.Add(new
                {
                    date = dtStr,
                    projectedBalance = Math.Round(runningBalance, 2),
                    dayIncome = Math.Round(dayInc, 2),
                    dayExpense = Math.Round(dayExp, 2)
                });
            }

            string confidence = activeDays >= 30 ? "สูง" : activeDays >= 10 ? "ปานกลาง" : "ต่ำ (ข้อมูลย้อนหลังยังมีน้อย)";

            return Ok(new
            {
                horizonDays,
                actualBalance = Math.Round(actualBalance, 2),
                projectedEndBalance = Math.Round(runningBalance, 2),
                dailyVariableEstimate = dailyVariableAvg,
                expectedIncome = Math.Round(expectedIncome, 2),
                expectedRecurringExpense = Math.Round(expectedRecurring, 2),
                expectedSubscriptionExpense = Math.Round(expectedSubscriptions, 2),
                expectedBillsAndScenario = Math.Round(expectedBills, 2),
                confidenceLevel = confidence,
                assumptions = $"อ้างอิงจากประวัติย้อนหลัง {historyStart:yyyy-MM-dd} ถึง {today:yyyy-MM-dd} ({activeDays} วันที่มีรายการ) แยกค่าใช้จ่ายผันแปรเฉลี่ย ฿{dailyVariableAvg:N0}/วัน ออกจากรายการประจำ ค่าสมาชิก และบิลล่วงหน้าเพื่อไม่ให้นับซ้ำ",
                dailySeries = dailyPoints
            });
        }

        [HttpGet("scenarios")]
        public async Task<IActionResult> GetScenarios()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var list = new List<object>();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                SELECT TOP 15 ScenarioId, Name, PlannedExpense, SavingsDelta, ExtraIncome, RecurringDelta, CreatedAt
                FROM dbo.T_FinancialScenario
                WHERE UserId = @UserId ORDER BY CreatedAt DESC;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                list.Add(new
                {
                    scenarioId = r.GetInt32(0),
                    name = r.GetString(1),
                    plannedExpense = r.GetDecimal(2),
                    savingsDelta = r.GetDecimal(3),
                    extraIncome = r.GetDecimal(4),
                    recurringDelta = r.GetDecimal(5),
                    createdAt = r.GetDateTime(6).ToString("o")
                });
            }
            return Ok(list);
        }

        [HttpPost("scenarios")]
        public async Task<IActionResult> SaveScenario([FromBody] SaveScenarioRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.Name))
                return BadRequest(new { message = "กรุณาระบุชื่อสถานการณ์จำลอง" });

            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_FinancialScenario (UserId, Name, PlannedExpense, SavingsDelta, ExtraIncome, RecurringDelta)
                OUTPUT INSERTED.ScenarioId
                VALUES (@UserId, @Name, @PlannedExpense, @SavingsDelta, @ExtraIncome, @RecurringDelta);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Name", req.Name.Trim());
            cmd.Parameters.AddWithValue("@PlannedExpense", req.PlannedExpense);
            cmd.Parameters.AddWithValue("@SavingsDelta", req.SavingsDelta);
            cmd.Parameters.AddWithValue("@ExtraIncome", req.ExtraIncome);
            cmd.Parameters.AddWithValue("@RecurringDelta", req.RecurringDelta);
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { scenarioId = id, name = req.Name.Trim() });
        }
    }
}
