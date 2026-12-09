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
    public class DuplicateCheckRequest
    {
        public decimal Amount { get; set; }
        public DateTime TransDate { get; set; } = DateTime.Today;
        public string? Description { get; set; }
        public string? PaymentMethod { get; set; }
        public int CategoryId { get; set; }
    }

    public class DuplicateDecisionRequest
    {
        public string SignatureKey { get; set; } = string.Empty;
        public string Decision { get; set; } = "KeepBoth";
    }

    [Authorize]
    [ApiController]
    [Route("api/duplicates")]
    public class DuplicateCheckController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public DuplicateCheckController(
            ITransactionRepository txRepo,
            IUltimateSchemaInitializer schema,
            IConfiguration configuration)
        {
            _txRepo = txRepo;
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpPost("check")]
        public async Task<IActionResult> Check([FromBody] DuplicateCheckRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || req.Amount <= 0) return Ok(new { hasDuplicate = false, candidates = Array.Empty<object>() });
            await _schema.EnsureAllAsync();

            var start = req.TransDate.Date.AddDays(-2);
            var end = req.TransDate.Date.AddDays(2);
            var existing = await _txRepo.GetAllAsync(userId, null, null, null, start, end);

            var desc = (req.Description ?? string.Empty).Trim();
            var wallet = (req.PaymentMethod ?? "เงินสด").Trim();
            var sigKey = $"{req.Amount:0.00}|{req.TransDate:yyyy-MM-dd}|{desc.ToLowerInvariant()}|{wallet}";

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string decSql = "SELECT COUNT(1) FROM dbo.T_DuplicateDecision WHERE UserId = @Uid AND SignatureKey = @Key;";
            using (var dCmd = new SqlCommand(decSql, conn))
            {
                dCmd.Parameters.AddWithValue("@Uid", userId);
                dCmd.Parameters.AddWithValue("@Key", sigKey);
                var dismissed = Convert.ToInt32(await dCmd.ExecuteScalarAsync()) > 0;
                if (dismissed) return Ok(new { hasDuplicate = false, signatureKey = sigKey, candidates = Array.Empty<object>() });
            }

            var candidates = existing
                .Where(t => t.Amount == req.Amount)
                .Select(t =>
                {
                    var reasons = new List<string> { $"ยอดเงินเท่ากัน (฿{t.Amount:N2})" };
                    if (t.TransDate == req.TransDate.ToString("yyyy-MM-dd")) reasons.Add("วันที่ตรงกัน");
                    if (!string.IsNullOrWhiteSpace(desc) && (t.Description ?? "").Contains(desc, StringComparison.OrdinalIgnoreCase))
                        reasons.Add("คำอธิบาย/ร้านค้าคล้ายกัน");
                    if (string.Equals(t.PaymentMethod, wallet, StringComparison.OrdinalIgnoreCase))
                        reasons.Add($"กระเป๋าเงินเดียวกัน ({wallet})");

                    return new
                    {
                        transId = t.TransID,
                        transDate = t.TransDate,
                        description = t.Description,
                        amount = t.Amount,
                        paymentMethod = t.PaymentMethod,
                        categoryName = t.CategoryName,
                        reason = string.Join(" • ", reasons),
                        score = reasons.Count
                    };
                })
                .Where(c => c.score >= 2)
                .OrderByDescending(c => c.score)
                .Take(3)
                .ToList();

            return Ok(new
            {
                hasDuplicate = candidates.Count > 0,
                signatureKey = sigKey,
                candidates
            });
        }

        [HttpPost("decision")]
        public async Task<IActionResult> SaveDecision([FromBody] DuplicateDecisionRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.SignatureKey)) return BadRequest();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_DuplicateDecision (UserId, SignatureKey, Decision)
                VALUES (@Uid, @Key, @Dec);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            cmd.Parameters.AddWithValue("@Key", req.SignatureKey.Trim());
            cmd.Parameters.AddWithValue("@Dec", string.IsNullOrWhiteSpace(req.Decision) ? "KeepBoth" : req.Decision.Trim());
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { saved = true });
        }
    }
}
