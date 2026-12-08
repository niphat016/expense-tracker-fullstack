using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class AutomationRuleRequest
    {
        public string Name { get; set; } = string.Empty;
        public int Priority { get; set; } = 10;
        public bool IsEnabled { get; set; } = true;
        public string MatchField { get; set; } = "Description";
        public string MatchOperator { get; set; } = "Contains";
        public string MatchValue { get; set; } = string.Empty;
        public int TargetCategoryId { get; set; } = 1;
        public string? TagsCsv { get; set; }
        public string? LabelText { get; set; }
    }

    public class EvaluateRuleRequest
    {
        public string? Description { get; set; }
        public decimal Amount { get; set; }
        public string? Wallet { get; set; }
        public string? TransType { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/automation-rules")]
    public class AutomationRulesController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public AutomationRulesController(IUltimateSchemaInitializer schema, IConfiguration configuration)
        {
            _schema = schema;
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

            var rules = new List<dynamic>();
            var executions = new List<object>();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();

            const string sql = @"
                SELECT r.RuleId, r.Name, r.Priority, r.IsEnabled, r.MatchField, r.MatchOperator, r.MatchValue,
                       r.TargetCategoryId, ISNULL(c.CategoryName, N'อื่นๆ') AS TargetCategoryName, r.TagsCsv, r.LabelText
                FROM dbo.T_AutomationRule r
                LEFT JOIN dbo.T_Category c ON r.TargetCategoryId = c.CategoryID
                WHERE r.UserId = @UserId
                ORDER BY r.Priority ASC, r.RuleId DESC;";

            using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    rules.Add(new
                    {
                        ruleId = r.GetInt32(0),
                        name = r.GetString(1),
                        priority = r.GetInt32(2),
                        isEnabled = r.GetBoolean(3),
                        matchField = r.GetString(4),
                        matchOperator = r.GetString(5),
                        matchValue = r.GetString(6),
                        targetCategoryId = r.GetInt32(7),
                        targetCategoryName = r.GetString(8),
                        tagsCsv = r.IsDBNull(9) ? null : r.GetString(9),
                        labelText = r.IsDBNull(10) ? null : r.GetString(10)
                    });
                }
            }

            // Detect conflicting enabled rules (same field/operator/value targeting different categories)
            var conflicts = new List<string>();
            var enabledRules = rules.Where(x => (bool)x.isEnabled).ToList();
            for (int i = 0; i < enabledRules.Count; i++)
            {
                for (int j = i + 1; j < enabledRules.Count; j++)
                {
                    var a = enabledRules[i];
                    var b = enabledRules[j];
                    if (string.Equals((string)a.matchField, (string)b.matchField, StringComparison.OrdinalIgnoreCase) &&
                        string.Equals((string)a.matchValue, (string)b.matchValue, StringComparison.OrdinalIgnoreCase) &&
                        (int)a.targetCategoryId != (int)b.targetCategoryId)
                    {
                        conflicts.Add($"กฎ \"{a.name}\" และ \"{b.name}\" มีเงื่อนไขซ้ำซ้อนกัน (ระบบจะใช้กฎที่มี Priority ต่ำกว่า)");
                    }
                }
            }

            const string execSql = @"
                SELECT TOP 20 e.ExecutionId, e.RuleId, r.Name, e.MatchedSummary, e.WasConfirmed, e.ExecutedAt
                FROM dbo.T_AutomationExecution e
                LEFT JOIN dbo.T_AutomationRule r ON e.RuleId = r.RuleId
                WHERE e.UserId = @UserId
                ORDER BY e.ExecutedAt DESC;";
            using (var eCmd = new SqlCommand(execSql, conn))
            {
                eCmd.Parameters.AddWithValue("@UserId", userId);
                using var r = await eCmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    executions.Add(new
                    {
                        executionId = r.GetInt32(0),
                        ruleId = r.GetInt32(1),
                        ruleName = r.IsDBNull(2) ? "กฎที่ถูกลบ" : r.GetString(2),
                        matchedSummary = r.GetString(3),
                        wasConfirmed = r.GetBoolean(4),
                        executedAt = r.GetDateTime(5).ToString("o")
                    });
                }
            }

            return Ok(new { rules, conflicts, executions });
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] AutomationRuleRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.Name) || string.IsNullOrWhiteSpace(req.MatchValue))
                return BadRequest(new { message = "กรุณาระบุชื่อกฎและคำ/ค่าที่ต้องการจับคู่" });

            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_AutomationRule (UserId, Name, Priority, IsEnabled, MatchField, MatchOperator, MatchValue, TargetCategoryId, TagsCsv, LabelText)
                OUTPUT INSERTED.RuleId
                VALUES (@UserId, @Name, @Priority, @IsEnabled, @MatchField, @MatchOperator, @MatchValue, @TargetCategoryId, @TagsCsv, @LabelText);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Name", req.Name.Trim());
            cmd.Parameters.AddWithValue("@Priority", Math.Clamp(req.Priority, 1, 999));
            cmd.Parameters.AddWithValue("@IsEnabled", req.IsEnabled);
            cmd.Parameters.AddWithValue("@MatchField", req.MatchField);
            cmd.Parameters.AddWithValue("@MatchOperator", req.MatchOperator);
            cmd.Parameters.AddWithValue("@MatchValue", req.MatchValue.Trim());
            cmd.Parameters.AddWithValue("@TargetCategoryId", req.TargetCategoryId);
            cmd.Parameters.AddWithValue("@TagsCsv", string.IsNullOrWhiteSpace(req.TagsCsv) ? DBNull.Value : req.TagsCsv.Trim());
            cmd.Parameters.AddWithValue("@LabelText", string.IsNullOrWhiteSpace(req.LabelText) ? DBNull.Value : req.LabelText.Trim());
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { ruleId = id });
        }

        [HttpPatch("{id:int}/toggle")]
        public async Task<IActionResult> Toggle(int id, [FromBody] ToggleRecurringRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "UPDATE dbo.T_AutomationRule SET IsEnabled = @En, UpdatedAt = SYSUTCDATETIME() WHERE RuleId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@En", req.IsActive);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { isEnabled = req.IsActive }) : NotFound();
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "DELETE FROM dbo.T_AutomationRule WHERE RuleId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { deleted = true }) : NotFound();
        }

        [HttpPost("evaluate")]
        public async Task<IActionResult> EvaluateSuggestion([FromBody] EvaluateRuleRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();

            const string sql = @"
                SELECT r.RuleId, r.Name, r.MatchField, r.MatchOperator, r.MatchValue, r.TargetCategoryId, ISNULL(c.CategoryName, N'อื่นๆ'), r.TagsCsv, r.LabelText
                FROM dbo.T_AutomationRule r
                LEFT JOIN dbo.T_Category c ON r.TargetCategoryId = c.CategoryID
                WHERE r.UserId = @UserId AND r.IsEnabled = 1
                ORDER BY r.Priority ASC, r.RuleId ASC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                var ruleId = r.GetInt32(0);
                var ruleName = r.GetString(1);
                var field = r.GetString(2);
                var op = r.GetString(3);
                var val = r.GetString(4);
                var targetCatId = r.GetInt32(5);
                var targetCatName = r.GetString(6);
                var tags = r.IsDBNull(7) ? null : r.GetString(7);
                var label = r.IsDBNull(8) ? null : r.GetString(8);

                bool matched = false;
                if (field is "Description" or "Merchant")
                {
                    var text = req?.Description ?? string.Empty;
                    matched = op == "Equals"
                        ? string.Equals(text.Trim(), val.Trim(), StringComparison.OrdinalIgnoreCase)
                        : text.Contains(val, StringComparison.OrdinalIgnoreCase);
                }
                else if (field == "Wallet")
                {
                    matched = string.Equals(req?.Wallet ?? "", val, StringComparison.OrdinalIgnoreCase);
                }
                else if (field == "TransType")
                {
                    matched = string.Equals(req?.TransType ?? "", val, StringComparison.OrdinalIgnoreCase);
                }
                else if (field == "Amount" && decimal.TryParse(val, out var threshold))
                {
                    matched = op == "GreaterThan" ? (req?.Amount ?? 0) > threshold
                            : op == "LessThan" ? (req?.Amount ?? 0) < threshold
                            : (req?.Amount ?? 0) == threshold;
                }

                if (matched)
                {
                    r.Close();
                    const string logSql = @"
                        INSERT INTO dbo.T_AutomationExecution (RuleId, UserId, MatchedSummary, WasConfirmed)
                        VALUES (@RuleId, @UserId, @Summary, 0);";
                    using var lCmd = new SqlCommand(logSql, conn);
                    lCmd.Parameters.AddWithValue("@RuleId", ruleId);
                    lCmd.Parameters.AddWithValue("@UserId", userId);
                    lCmd.Parameters.AddWithValue("@Summary", $"แนะนำหมวด \"{targetCatName}\" จากกฎ \"{ruleName}\" (โหมดคำแนะนำ)");
                    await lCmd.ExecuteNonQueryAsync();

                    return Ok(new
                    {
                        matched = true,
                        suggestionMode = true,
                        ruleId,
                        ruleName,
                        targetCategoryId = targetCatId,
                        targetCategoryName = targetCatName,
                        tagsCsv = tags,
                        labelText = label
                    });
                }
            }

            return Ok(new { matched = false, suggestionMode = true });
        }
    }
}
