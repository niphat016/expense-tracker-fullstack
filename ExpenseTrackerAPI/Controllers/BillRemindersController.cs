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
    public class BillReminderRequest
    {
        public string Title { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public int CategoryId { get; set; } = 1;
        public DateTime DueDate { get; set; } = DateTime.Today;
        public string? Notes { get; set; }
    }

    public class PayBillRequest
    {
        public decimal? PaidAmount { get; set; }
        public DateTime? PaidDate { get; set; }
        public bool CreateTransaction { get; set; } = true;
        public string? PaymentMethod { get; set; } = "โอนเงิน";
    }

    public class SnoozeBillRequest
    {
        public int Days { get; set; } = 3;
    }

    [Authorize]
    [ApiController]
    [Route("api/bill-reminders")]
    public class BillRemindersController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly IRecurringRepository _recRepo;
        private readonly ISubscriptionRepository _subRepo;
        private readonly string _connStr;

        public BillRemindersController(
            IUltimateSchemaInitializer schema,
            IRecurringRepository recRepo,
            ISubscriptionRepository subRepo,
            IConfiguration configuration)
        {
            _schema = schema;
            _recRepo = recRepo;
            _subRepo = subRepo;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var today = DateTime.Today;
            var bills = new List<object>();
            var payments = new List<object>();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();

            const string sql = @"
                SELECT b.BillId, b.Title, b.Amount, b.CategoryId, ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       b.DueDate, b.Status, b.SnoozedUntil, b.LinkedRecurringId, b.LinkedSubscriptionId, b.Notes
                FROM dbo.T_BillReminder b
                LEFT JOIN dbo.T_Category c ON b.CategoryId = c.CategoryID
                WHERE b.UserId = @UserId
                ORDER BY CASE b.Status WHEN N'Pending' THEN 0 WHEN N'Snoozed' THEN 1 ELSE 2 END, b.DueDate ASC;";

            using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    var due = r.GetDateTime(5).Date;
                    var status = r.GetString(6);
                    var snooze = r.IsDBNull(7) ? (DateTime?)null : r.GetDateTime(7).Date;
                    var effDue = status == "Snoozed" && snooze.HasValue ? snooze.Value : due;
                    string dueState = status is "Paid" or "Cancelled"
                        ? status
                        : (effDue < today ? "Overdue" : effDue == today ? "DueToday" : "Upcoming");

                    bills.Add(new
                    {
                        billId = r.GetInt32(0),
                        source = "Custom",
                        title = r.GetString(1),
                        amount = r.GetDecimal(2),
                        categoryId = r.GetInt32(3),
                        categoryName = r.GetString(4),
                        dueDate = due.ToString("yyyy-MM-dd"),
                        status,
                        dueState,
                        snoozedUntil = snooze?.ToString("yyyy-MM-dd"),
                        notes = r.IsDBNull(10) ? null : r.GetString(10)
                    });
                }
            }

            // Include active upcoming Recurring & Subscriptions as read-only connected reminders
            var rec = await _recRepo.GetOverviewAsync(userId);
            foreach (var r in rec.Upcoming.Where(x => x.TransType == "Expense"))
            {
                var due = DateTime.Parse(r.NextRunDate).Date;
                bills.Add(new
                {
                    billId = -r.RecurringId,
                    source = "Recurring",
                    title = $"[รายการประจำ] {r.Title}",
                    amount = r.Amount,
                    categoryId = r.CategoryId,
                    categoryName = r.CategoryName,
                    dueDate = r.NextRunDate,
                    status = "Pending",
                    dueState = due < today ? "Overdue" : due == today ? "DueToday" : "Upcoming",
                    snoozedUntil = (string?)null,
                    notes = r.Notes
                });
            }

            var subs = await _subRepo.GetOverviewAsync(userId);
            foreach (var s in subs.UpcomingRenewals)
            {
                var due = DateTime.Parse(s.NextBillingDate).Date;
                bills.Add(new
                {
                    billId = -100000 - s.SubscriptionId,
                    source = "Subscription",
                    title = $"[ค่าสมาชิก] {s.ServiceName}",
                    amount = s.Amount,
                    categoryId = s.CategoryId,
                    categoryName = s.CategoryName,
                    dueDate = s.NextBillingDate,
                    status = "Pending",
                    dueState = due < today ? "Overdue" : due == today ? "DueToday" : "Upcoming",
                    snoozedUntil = (string?)null,
                    notes = s.Notes
                });
            }

            const string paySql = @"
                SELECT TOP 20 p.PaymentId, p.BillId, b.Title, p.PaidAmount, p.PaidDate, p.LinkedTransId
                FROM dbo.T_BillPayment p
                INNER JOIN dbo.T_BillReminder b ON p.BillId = b.BillId
                WHERE p.UserId = @UserId
                ORDER BY p.PaidDate DESC, p.PaymentId DESC;";
            using (var pCmd = new SqlCommand(paySql, conn))
            {
                pCmd.Parameters.AddWithValue("@UserId", userId);
                using var r = await pCmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    payments.Add(new
                    {
                        paymentId = r.GetInt32(0),
                        billId = r.GetInt32(1),
                        title = r.GetString(2),
                        paidAmount = r.GetDecimal(3),
                        paidDate = r.GetDateTime(4).ToString("yyyy-MM-dd"),
                        linkedTransId = r.IsDBNull(5) ? (int?)null : r.GetInt32(5)
                    });
                }
            }

            return Ok(new { bills, payments });
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] BillReminderRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.Title) || req.Amount <= 0)
                return BadRequest(new { message = "กรุณาระบุชื่อบิลและจำนวนเงินที่มากกว่า 0" });

            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_BillReminder (UserId, Title, Amount, CategoryId, DueDate, Status, Notes)
                OUTPUT INSERTED.BillId
                VALUES (@UserId, @Title, @Amount, @CategoryId, @DueDate, N'Pending', @Notes);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@CategoryId", req.CategoryId > 0 ? req.CategoryId : 1);
            cmd.Parameters.AddWithValue("@DueDate", req.DueDate == default ? DateTime.Today : req.DueDate.Date);
            cmd.Parameters.AddWithValue("@Notes", string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim());
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { billId = id });
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] BillReminderRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.Title) || req.Amount <= 0)
                return BadRequest(new { message = "ข้อมูลบิลไม่ถูกต้อง" });

            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                UPDATE dbo.T_BillReminder
                SET Title = @Title, Amount = @Amount, CategoryId = @CategoryId, DueDate = @DueDate, Notes = @Notes, UpdatedAt = SYSUTCDATETIME()
                WHERE BillId = @BillId AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@BillId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@CategoryId", req.CategoryId > 0 ? req.CategoryId : 1);
            cmd.Parameters.AddWithValue("@DueDate", req.DueDate == default ? DateTime.Today : req.DueDate.Date);
            cmd.Parameters.AddWithValue("@Notes", string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim());
            var rows = await cmd.ExecuteNonQueryAsync();
            return rows > 0 ? Ok(new { message = "อัปเดตบิลแล้ว" }) : NotFound();
        }

        [HttpPost("{id:int}/pay")]
        public async Task<IActionResult> MarkPaid(int id, [FromBody] PayBillRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();
            try
            {
                const string getSql = "SELECT Title, Amount, CategoryId, Status FROM dbo.T_BillReminder WHERE BillId = @Id AND UserId = @UserId;";
                string title = string.Empty;
                decimal amount = 0m;
                int catId = 1;
                string status = string.Empty;
                using (var gCmd = new SqlCommand(getSql, conn, tx))
                {
                    gCmd.Parameters.AddWithValue("@Id", id);
                    gCmd.Parameters.AddWithValue("@UserId", userId);
                    using var r = await gCmd.ExecuteReaderAsync();
                    if (!await r.ReadAsync()) { await tx.RollbackAsync(); return NotFound(); }
                    title = r.GetString(0);
                    amount = r.GetDecimal(1);
                    catId = r.GetInt32(2);
                    status = r.GetString(3);
                }

                if (status == "Paid")
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { message = "บิลนี้ถูกบันทึกว่าชำระแล้ว" });
                }

                var paidAmt = req?.PaidAmount is > 0 ? req.PaidAmount.Value : amount;
                var paidDate = req?.PaidDate?.Date ?? DateTime.Today;
                int? linkedTransId = null;

                if (req?.CreateTransaction != false)
                {
                    const string txSql = @"
                        INSERT INTO dbo.T_Transaction (TransDate, Description, Amount, CategoryID, UserID, PaymentMethod)
                        OUTPUT INSERTED.TransID
                        VALUES (@TransDate, @Description, @Amount, @CategoryID, @UserID, @PaymentMethod);";
                    using var tCmd = new SqlCommand(txSql, conn, tx);
                    tCmd.Parameters.AddWithValue("@TransDate", paidDate);
                    tCmd.Parameters.AddWithValue("@Description", $"[ชำระบิล] {title}");
                    tCmd.Parameters.AddWithValue("@Amount", paidAmt);
                    tCmd.Parameters.AddWithValue("@CategoryID", catId);
                    tCmd.Parameters.AddWithValue("@UserID", userId);
                    tCmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(req?.PaymentMethod) ? "โอนเงิน" : req!.PaymentMethod!.Trim());
                    linkedTransId = Convert.ToInt32(await tCmd.ExecuteScalarAsync());
                }

                const string paySql = @"
                    INSERT INTO dbo.T_BillPayment (BillId, UserId, PaidAmount, PaidDate, LinkedTransId)
                    VALUES (@BillId, @UserId, @PaidAmount, @PaidDate, @LinkedTransId);";
                using (var pCmd = new SqlCommand(paySql, conn, tx))
                {
                    pCmd.Parameters.AddWithValue("@BillId", id);
                    pCmd.Parameters.AddWithValue("@UserId", userId);
                    pCmd.Parameters.AddWithValue("@PaidAmount", paidAmt);
                    pCmd.Parameters.AddWithValue("@PaidDate", paidDate);
                    pCmd.Parameters.AddWithValue("@LinkedTransId", (object?)linkedTransId ?? DBNull.Value);
                    await pCmd.ExecuteNonQueryAsync();
                }

                const string updSql = "UPDATE dbo.T_BillReminder SET Status = N'Paid', UpdatedAt = SYSUTCDATETIME() WHERE BillId = @Id AND UserId = @UserId;";
                using (var uCmd = new SqlCommand(updSql, conn, tx))
                {
                    uCmd.Parameters.AddWithValue("@Id", id);
                    uCmd.Parameters.AddWithValue("@UserId", userId);
                    await uCmd.ExecuteNonQueryAsync();
                }

                await tx.CommitAsync();
                return Ok(new { message = "บันทึกการชำระบิลแล้ว", linkedTransId });
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }

        [HttpPost("{id:int}/snooze")]
        public async Task<IActionResult> Snooze(int id, [FromBody] SnoozeBillRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            int days = Math.Clamp(req?.Days ?? 3, 1, 30);

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                UPDATE dbo.T_BillReminder
                SET Status = N'Snoozed', SnoozedUntil = DATEADD(DAY, @Days, CAST(GETDATE() AS DATE)), UpdatedAt = SYSUTCDATETIME()
                WHERE BillId = @Id AND UserId = @UserId AND Status <> N'Paid';";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Days", days);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { message = $"เลื่อนแจ้งเตือนออกไป {days} วันแล้ว" }) : NotFound();
        }

        [HttpPost("{id:int}/cancel")]
        public async Task<IActionResult> Cancel(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                UPDATE dbo.T_BillReminder
                SET Status = N'Cancelled', UpdatedAt = SYSUTCDATETIME()
                WHERE BillId = @Id AND UserId = @UserId AND Status <> N'Paid';";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { message = "ยกเลิกบิลแล้ว" }) : NotFound();
        }
    }
}
