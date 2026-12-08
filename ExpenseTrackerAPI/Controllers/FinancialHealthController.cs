using System;
using System.Collections.Generic;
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
    [Authorize]
    [ApiController]
    [Route("api/financial-health")]
    public class FinancialHealthController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IBudgetRepository _budgetRepo;
        private readonly IRecurringRepository _recurringRepo;
        private readonly ISubscriptionRepository _subRepo;
        private readonly string _connStr;

        public FinancialHealthController(
            ITransactionRepository txRepo,
            IBudgetRepository budgetRepo,
            IRecurringRepository recurringRepo,
            ISubscriptionRepository subRepo,
            IConfiguration configuration)
        {
            _txRepo = txRepo;
            _budgetRepo = budgetRepo;
            _recurringRepo = recurringRepo;
            _subRepo = subRepo;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetHealth()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();

            var today = DateTime.Today;
            var monthStart = new DateTime(today.Year, today.Month, 1);
            var prevMonthStart = monthStart.AddMonths(-1);
            var threeMonthsStart = monthStart.AddMonths(-2);

            var txs90 = await _txRepo.GetAllAsync(userId, null, null, null, threeMonthsStart, today);
            var budgets = await _budgetRepo.GetByUserIdAsync(userId);
            var recurring = await _recurringRepo.GetOverviewAsync(userId);
            var subs = await _subRepo.GetOverviewAsync(userId);

            var currentTx = txs90.Where(t => DateTime.TryParse(t.TransDate, out var d) && d >= monthStart).ToList();
            var prevTx = txs90.Where(t => DateTime.TryParse(t.TransDate, out var d) && d >= prevMonthStart && d < monthStart).ToList();

            decimal curInc = currentTx.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            decimal curExp = currentTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
            decimal prevExp = prevTx.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            var indicators = new List<object>();

            // 1. Income & Expense Relationship
            string ieStatus = curInc == 0 ? "ข้อมูลยังไม่พอ" : (curInc >= curExp * 1.15m ? "แข็งแรง" : curInc >= curExp ? "ปานกลาง" : "ควรระวัง");
            decimal savingsRate = curInc > 0 ? Math.Round(((curInc - curExp) / curInc) * 100m, 1) : 0m;
            indicators.Add(new
            {
                key = "income_expense",
                title = "สัดส่วนรายรับเทียบรายจ่าย",
                status = ieStatus,
                metricDisplay = curInc > 0 ? $"อัตราเงินเหลือ {savingsRate}%" : "ยังไม่มีรายรับเดือนนี้",
                formulaExplanation = "คำนวณจาก (รายรับเดือนนี้ - รายจ่ายเดือนนี้) ÷ รายรับเดือนนี้ × 100",
                detail = $"เดือนนี้มีรายรับ ฿{curInc:N0} และรายจ่าย ฿{curExp:N0}"
            });

            // 2. Savings Consistency (3 months positive net)
            int positiveMonths = 0;
            int activeMonths = 0;
            for (int i = 0; i < 3; i++)
            {
                var m = monthStart.AddMonths(-i).ToString("yyyy-MM");
                var mList = txs90.Where(t => t.TransDate.StartsWith(m)).ToList();
                if (mList.Count > 0)
                {
                    activeMonths++;
                    var mInc = mList.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
                    var mExp = mList.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);
                    if (mInc > mExp) positiveMonths++;
                }
            }
            indicators.Add(new
            {
                key = "savings_consistency",
                title = "ความสม่ำเสมอของการออม (3 เดือน)",
                status = activeMonths == 0 ? "ข้อมูลยังไม่พอ" : (positiveMonths >= 2 ? "แข็งแรง" : positiveMonths == 1 ? "ปานกลาง" : "ควรระวัง"),
                metricDisplay = $"{positiveMonths} / {Math.Max(1, activeMonths)} เดือนที่รายรับมากกว่ารายจ่าย",
                formulaExplanation = "นับจำนวนเดือนย้อนหลัง 3 เดือนที่มียอดสุทธิ (รายรับ - รายจ่าย) เป็นบวก",
                detail = $"เก็บข้อมูลจาก {activeMonths} เดือนที่มีธุรกรรม"
            });

            // 3. Budget Adherence
            int totalBudgets = budgets.Count(b => b.MonthlyLimit > 0);
            int withinBudgets = 0;
            foreach (var b in budgets.Where(b => b.MonthlyLimit > 0))
            {
                var spent = currentTx.Where(t => t.TransType != "INCOME" && t.CategoryID == b.CategoryId).Sum(t => t.Amount);
                if (spent <= b.MonthlyLimit) withinBudgets++;
            }
            indicators.Add(new
            {
                key = "budget_adherence",
                title = "การคุมงบประมาณตามแผน",
                status = totalBudgets == 0 ? "ข้อมูลยังไม่พอ" : (withinBudgets == totalBudgets ? "แข็งแรง" : withinBudgets >= totalBudgets / 2.0 ? "ปานกลาง" : "ควรระวัง"),
                metricDisplay = totalBudgets > 0 ? $"อยู่ในงบ {withinBudgets}/{totalBudgets} หมวด" : "ยังไม่ได้ตั้งงบประมาณ",
                formulaExplanation = "เทียบยอดใช้จ่ายจริงเดือนนี้ของแต่ละหมวดกับวงเงินที่ตั้งไว้ใน T_Budget",
                detail = totalBudgets > 0 ? $"มีงบประมาณที่ติดตามอยู่ {totalBudgets} หมวดหมู่" : "ตั้งงบประมาณในหน้า งบประมาณ เพื่อติดตามตัวชี้วัดนี้"
            });

            // 4. Recurring & Subscription Commitment
            decimal monthlyRec = recurring.Rules
                .Where(r => r.IsActive && r.TransType == "Expense")
                .Sum(r => r.Frequency == "Yearly" ? r.Amount / 12m : r.Frequency == "Weekly" ? r.Amount * 4.33m : r.Frequency == "Daily" ? r.Amount * 30m : r.Amount);
            decimal totalFixed = Math.Round(monthlyRec + subs.TotalMonthlyCost, 2);
            decimal fixedRatio = curInc > 0 ? Math.Round((totalFixed / curInc) * 100m, 1) : 0m;
            indicators.Add(new
            {
                key = "fixed_commitments",
                title = "ภาระรายจ่ายประจำ & ค่าสมาชิก",
                status = curInc == 0 ? "ข้อมูลยังไม่พอ" : (fixedRatio <= 50m ? "แข็งแรง" : fixedRatio <= 75m ? "ปานกลาง" : "ควรระวัง"),
                metricDisplay = curInc > 0 ? $"฿{totalFixed:N0}/ด. ({fixedRatio}% ของรายรับ)" : $"฿{totalFixed:N0}/ด.",
                formulaExplanation = "รวมรายจ่ายประจำเฉลี่ยต่อเดือน + ค่าสมาชิกเฉลี่ยต่อเดือน เทียบกับรายรับเดือนนี้",
                detail = $"รายการประจำ ~฿{monthlyRec:N0}/ด. + ค่าสมาชิก ฿{subs.TotalMonthlyCost:N0}/ด."
            });

            // 5. Month-to-Month Trend
            decimal momDiffPct = prevExp > 0 ? Math.Round(((curExp - prevExp) / prevExp) * 100m, 1) : 0m;
            indicators.Add(new
            {
                key = "mom_trend",
                title = "แนวโน้มรายจ่ายเทียบเดือนก่อน",
                status = prevExp == 0 ? "ข้อมูลยังไม่พอ" : (momDiffPct <= 5m ? "แข็งแรง" : momDiffPct <= 20m ? "ปานกลาง" : "ควรระวัง"),
                metricDisplay = prevExp > 0 ? $"{(momDiffPct >= 0 ? "+" : "")}{momDiffPct}%" : "ยังไม่มีข้อมูลเดือนก่อน",
                formulaExplanation = "คำนวณจาก (รายจ่ายเดือนนี้ - รายจ่ายเดือนก่อน) ÷ รายจ่ายเดือนก่อน × 100",
                detail = $"เดือนนี้ ฿{curExp:N0} เทียบกับเดือนก่อน ฿{prevExp:N0}"
            });

            // 6. Savings Goal Progress
            int goalCount = 0;
            decimal goalPct = 0m;
            if (!string.IsNullOrWhiteSpace(_connStr))
            {
                try
                {
                    using var conn = new SqlConnection(_connStr);
                    await conn.OpenAsync();
                    const string gSql = @"
                        IF OBJECT_ID('dbo.T_SavingsGoal', 'U') IS NOT NULL
                        SELECT COUNT(1), ISNULL(SUM(CurrentAmount), 0), ISNULL(SUM(TargetAmount), 0)
                        FROM dbo.T_SavingsGoal WHERE UserID = @UserId;
                        ELSE SELECT 0, CAST(0 AS DECIMAL(18,2)), CAST(0 AS DECIMAL(18,2));";
                    using var cmd = new SqlCommand(gSql, conn);
                    cmd.Parameters.AddWithValue("@UserId", userId);
                    using var r = await cmd.ExecuteReaderAsync();
                    if (await r.ReadAsync())
                    {
                        goalCount = r.GetInt32(0);
                        var curAmt = r.GetDecimal(1);
                        var tgtAmt = r.GetDecimal(2);
                        goalPct = tgtAmt > 0 ? Math.Round((curAmt / tgtAmt) * 100m, 1) : 0m;
                    }
                }
                catch { }
            }
            indicators.Add(new
            {
                key = "goal_progress",
                title = "ความคืบหน้าเป้าหมายออม",
                status = goalCount == 0 ? "ข้อมูลยังไม่พอ" : (goalPct >= 50m ? "แข็งแรง" : "ปานกลาง"),
                metricDisplay = goalCount > 0 ? $"{goalPct}% ({goalCount} เป้าหมาย)" : "ยังไม่มีเป้าหมายออม",
                formulaExplanation = "คำนวณจาก ยอดออมสะสมทุกเป้าหมาย ÷ ยอดเป้าหมายรวม × 100",
                detail = goalCount > 0 ? $"มีเป้าหมายที่ติดตามอยู่ {goalCount} รายการ" : "สร้างเป้าหมายในหน้า คู่รัก & ออม เพื่อติดตาม"
            });

            return Ok(new
            {
                dataPeriod = $"{threeMonthsStart:yyyy-MM-dd} ถึง {today:yyyy-MM-dd}",
                note = "ตัวชี้วัดทั้งหมดคำนวณจากข้อมูลจริงของคุณเอง ไม่มีการเปรียบเทียบกับผู้ใช้อื่น",
                indicators
            });
        }
    }
}
