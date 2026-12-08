using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class DashboardWidgetConfig
    {
        public string Id { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public bool Visible { get; set; } = true;
        public string Size { get; set; } = "full";
        public int Order { get; set; }
    }

    public class SaveDashboardLayoutRequest
    {
        public List<DashboardWidgetConfig> Widgets { get; set; } = [];
    }

    [Authorize]
    [ApiController]
    [Route("api/dashboard-layout")]
    public class DashboardLayoutController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public DashboardLayoutController(IUltimateSchemaInitializer schema, IConfiguration configuration)
        {
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        private static List<DashboardWidgetConfig> GetDefaultWidgets() =>
        [
            new() { Id = "balance_summary", Title = "ยอดเงินคงเหลือ & สรุปเดือนนี้", Visible = true, Size = "full", Order = 1 },
            new() { Id = "weekly_chart", Title = "สรุปการเงินสัปดาห์นี้ (7 วัน)", Visible = true, Size = "full", Order = 2 },
            new() { Id = "quick_intel", Title = "Spendly AI & พยากรณ์เงินสด", Visible = true, Size = "compact", Order = 3 },
            new() { Id = "upcoming_bills", Title = "บิล & ค่าสมาชิกใกล้ถึงกำหนด", Visible = true, Size = "compact", Order = 4 },
            new() { Id = "recent_transactions", Title = "รายการธุรกรรมล่าสุด", Visible = true, Size = "full", Order = 5 }
        ];

        [HttpGet]
        public async Task<IActionResult> GetLayout()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "SELECT LayoutJson FROM dbo.T_DashboardLayout WHERE UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            var raw = await cmd.ExecuteScalarAsync() as string;
            if (!string.IsNullOrWhiteSpace(raw))
            {
                try
                {
                    var widgets = JsonSerializer.Deserialize<List<DashboardWidgetConfig>>(raw);
                    if (widgets != null && widgets.Count > 0)
                        return Ok(new { isCustom = true, widgets });
                }
                catch { }
            }

            return Ok(new { isCustom = false, widgets = GetDefaultWidgets() });
        }

        [HttpPut]
        public async Task<IActionResult> SaveLayout([FromBody] SaveDashboardLayoutRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req?.Widgets == null || req.Widgets.Count == 0)
                return BadRequest(new { message = "ต้องมีรายการ Widget อย่างน้อย 1 รายการ" });

            await _schema.EnsureAllAsync();
            var json = JsonSerializer.Serialize(req.Widgets);

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                IF EXISTS (SELECT 1 FROM dbo.T_DashboardLayout WHERE UserId = @UserId)
                    UPDATE dbo.T_DashboardLayout SET LayoutJson = @Json, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
                ELSE
                    INSERT INTO dbo.T_DashboardLayout (UserId, LayoutJson) VALUES (@UserId, @Json);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Json", json);
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { saved = true, widgets = req.Widgets });
        }

        [HttpPost("reset")]
        public async Task<IActionResult> ResetLayout()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "DELETE FROM dbo.T_DashboardLayout WHERE UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { isCustom = false, widgets = GetDefaultWidgets() });
        }
    }
}
