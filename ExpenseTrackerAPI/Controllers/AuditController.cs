using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class AuditRecordRequest
    {
        public string ActionType { get; set; } = string.Empty;
        public string EntityType { get; set; } = string.Empty;
        public string? EntityId { get; set; }
        public string SafeSummary { get; set; } = string.Empty;
    }

    [Authorize]
    [ApiController]
    [Route("api/audit-logs")]
    public class AuditController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public AuditController(IUltimateSchemaInitializer schema, IConfiguration configuration)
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
        public async Task<IActionResult> GetLogs(
            [FromQuery] string? actionType,
            [FromQuery] string? search,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 30)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 5, 100);
            int offset = (page - 1) * pageSize;

            var items = new List<object>();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();

            const string sql = @"
                SELECT AuditId, ActionType, EntityType, EntityId, SafeSummary, TimestampUtc
                FROM dbo.T_AuditLog
                WHERE UserId = @UserId
                  AND (@ActionType IS NULL OR ActionType = @ActionType)
                  AND (@Search IS NULL OR SafeSummary LIKE N'%' + @Search + N'%' OR EntityType LIKE N'%' + @Search + N'%')
                  AND (@Start IS NULL OR TimestampUtc >= @Start)
                  AND (@End IS NULL OR TimestampUtc < @End)
                ORDER BY TimestampUtc DESC, AuditId DESC
                OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@ActionType", string.IsNullOrWhiteSpace(actionType) ? DBNull.Value : actionType.Trim());
            cmd.Parameters.AddWithValue("@Search", string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim());
            cmd.Parameters.AddWithValue("@Start", (object?)startDate?.Date ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@End", (object?)endDate?.Date.AddDays(1) ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Offset", offset);
            cmd.Parameters.AddWithValue("@PageSize", pageSize);

            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                items.Add(new
                {
                    auditId = r.GetInt32(0),
                    actionType = r.GetString(1),
                    entityType = r.GetString(2),
                    entityId = r.IsDBNull(3) ? null : r.GetString(3),
                    safeSummary = r.GetString(4),
                    timestampUtc = r.GetDateTime(5).ToString("o")
                });
            }

            return Ok(new { page, pageSize, items });
        }

        [HttpPost("record")]
        public async Task<IActionResult> Record([FromBody] AuditRecordRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.ActionType) || string.IsNullOrWhiteSpace(req.SafeSummary))
                return BadRequest();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_AuditLog (UserId, ActionType, EntityType, EntityId, SafeSummary)
                VALUES (@Uid, @Act, @Ent, @EntId, @Sum);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            cmd.Parameters.AddWithValue("@Act", req.ActionType.Trim());
            cmd.Parameters.AddWithValue("@Ent", string.IsNullOrWhiteSpace(req.EntityType) ? "System" : req.EntityType.Trim());
            cmd.Parameters.AddWithValue("@EntId", (object?)req.EntityId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Sum", req.SafeSummary.Trim());
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { recorded = true });
        }
    }
}
