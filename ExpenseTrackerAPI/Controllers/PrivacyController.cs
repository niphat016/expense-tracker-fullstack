using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class DeleteAccountRequest
    {
        public string Password { get; set; } = string.Empty;
        public string ConfirmText { get; set; } = string.Empty;
    }

    [Authorize]
    [ApiController]
    [Route("api/privacy")]
    public class PrivacyController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IBudgetRepository _budgetRepo;
        private readonly IRecurringRepository _recRepo;
        private readonly ISubscriptionRepository _subRepo;
        private readonly IReconciliationRepository _reconRepo;
        private readonly IUserRepository _userRepo;
        private readonly ICoupleRepository _coupleRepo;
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public PrivacyController(
            ITransactionRepository txRepo,
            IBudgetRepository budgetRepo,
            IRecurringRepository recRepo,
            ISubscriptionRepository subRepo,
            IReconciliationRepository reconRepo,
            IUserRepository userRepo,
            ICoupleRepository coupleRepo,
            IUltimateSchemaInitializer schema,
            IConfiguration configuration)
        {
            _txRepo = txRepo;
            _budgetRepo = budgetRepo;
            _recRepo = recRepo;
            _subRepo = subRepo;
            _reconRepo = reconRepo;
            _userRepo = userRepo;
            _coupleRepo = coupleRepo;
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet("export")]
        public async Task<IActionResult> ExportPersonalData()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var user = await _userRepo.GetByIdAsync(userId);
            var txs = await _txRepo.GetAllAsync(userId, null, null, null, null, null);
            var budgets = await _budgetRepo.GetByUserIdAsync(userId);
            var recurring = await _recRepo.GetOverviewAsync(userId);
            var subs = await _subRepo.GetOverviewAsync(userId);
            var recon = await _reconRepo.GetOverviewAsync(userId);

            return Ok(new
            {
                exportedAtUtc = DateTime.UtcNow.ToString("o"),
                schemaVersion = "2.2.0",
                account = new
                {
                    userId,
                    username = user?.Username,
                    displayName = user?.DisplayName
                },
                transactions = txs,
                budgets,
                recurringTransactions = recurring.Rules,
                subscriptions = subs.Items,
                reconciliations = recon.History
            });
        }

        [HttpPost("revoke-sessions")]
        public async Task<IActionResult> RevokeAllSessions()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "UPDATE dbo.T_User SET TokenVersion = ISNULL(TokenVersion, 1) + 1 WHERE UserID = @Uid;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            await cmd.ExecuteNonQueryAsync();

            const string logSql = "INSERT INTO dbo.T_AuditLog (UserId, ActionType, EntityType, SafeSummary) VALUES (@Uid, N'SECURITY_REVOKE', N'Session', N'เพิกถอน Session อื่นทั้งหมดแล้ว');";
            using var lCmd = new SqlCommand(logSql, conn);
            lCmd.Parameters.AddWithValue("@Uid", userId);
            await lCmd.ExecuteNonQueryAsync();

            return Ok(new { revoked = true, message = "เพิกถอน Session อื่นทั้งหมดเรียบร้อยแล้ว กรุณาเข้าสู่ระบบใหม่เมื่อ Session ปัจจุบันหมดอายุ" });
        }

        [HttpPost("delete-account")]
        public async Task<IActionResult> DeleteAccount([FromBody] DeleteAccountRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || !string.Equals(req.ConfirmText?.Trim(), "DELETE", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "กรุณาพิมพ์คำว่า DELETE เพื่อยืนยันการลบบัญชี" });

            var user = await _userRepo.GetByIdAsync(userId);
            if (user == null) return NotFound();

            var hasher = new PasswordHasher<object>();
            var verify = hasher.VerifyHashedPassword(new object(), user.PasswordHash, req.Password ?? string.Empty);
            if (verify == PasswordVerificationResult.Failed)
                return Unauthorized(new { message = "รหัสผ่านไม่ถูกต้อง ไม่สามารถลบบัญชีได้" });

            try
            {
                await _coupleRepo.UnlinkAsync(userId);
            }
            catch { }

            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();
            try
            {
                var tables = new[]
                {
                    "DELETE FROM dbo.T_Transaction WHERE UserID = @Uid;",
                    "DELETE FROM dbo.T_Budget WHERE UserID = @Uid;",
                    "DELETE FROM dbo.T_RecurringOccurrence WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_RecurringTransaction WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_Subscription WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_Reconciliation WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_BillPayment WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_BillReminder WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_DashboardLayout WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_AutomationExecution WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_AutomationRule WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_WarrantyRecord WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_ReceiptDocument WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_NotificationPreference WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_FinancialScenario WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_WalletCurrency WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_Milestone WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_AuditLog WHERE UserId = @Uid;",
                    "DELETE FROM dbo.T_User WHERE UserID = @Uid;"
                };
                foreach (var sql in tables)
                {
                    using var cmd = new SqlCommand(sql, conn, tx);
                    cmd.Parameters.AddWithValue("@Uid", userId);
                    await cmd.ExecuteNonQueryAsync();
                }
                await tx.CommitAsync();
                return Ok(new { deleted = true });
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }
    }
}
