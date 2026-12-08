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
    public class NotificationPreferencesDto
    {
        public bool Bills { get; set; } = true;
        public bool Subscriptions { get; set; } = true;
        public bool Milestones { get; set; } = true;
        public bool ForecastAlerts { get; set; } = true;
        public bool SpendingInsights { get; set; } = true;
        public bool Warranties { get; set; } = true;
        public bool BackupStatus { get; set; } = true;
    }

    public class SaveNotificationPreferencesRequest
    {
        public NotificationPreferencesDto Preferences { get; set; } = new();
        public List<string>? ReadIds { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/notifications/preferences")]
    public class NotificationPreferencesController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public NotificationPreferencesController(IUltimateSchemaInitializer schema, IConfiguration configuration)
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
        public async Task<IActionResult> Get()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "SELECT PrefsJson, ReadIdsJson FROM dbo.T_NotificationPreference WHERE UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            if (await r.ReadAsync())
            {
                var prefs = JsonSerializer.Deserialize<NotificationPreferencesDto>(r.GetString(0)) ?? new();
                var readIds = r.IsDBNull(1) ? new List<string>() : (JsonSerializer.Deserialize<List<string>>(r.GetString(1)) ?? new());
                return Ok(new { preferences = prefs, readIds });
            }
            return Ok(new { preferences = new NotificationPreferencesDto(), readIds = new List<string>() });
        }

        [HttpPut]
        public async Task<IActionResult> Save([FromBody] SaveNotificationPreferencesRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var prefsJson = JsonSerializer.Serialize(req?.Preferences ?? new NotificationPreferencesDto());
            var readJson = JsonSerializer.Serialize(req?.ReadIds ?? new List<string>());

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                IF EXISTS (SELECT 1 FROM dbo.T_NotificationPreference WHERE UserId = @UserId)
                    UPDATE dbo.T_NotificationPreference SET PrefsJson = @P, ReadIdsJson = @R, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @UserId;
                ELSE
                    INSERT INTO dbo.T_NotificationPreference (UserId, PrefsJson, ReadIdsJson) VALUES (@UserId, @P, @R);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@P", prefsJson);
            cmd.Parameters.AddWithValue("@R", readJson);
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { saved = true });
        }
    }
}
