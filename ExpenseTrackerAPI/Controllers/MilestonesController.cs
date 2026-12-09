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
    public class CreateMilestoneRequest
    {
        public string Title { get; set; } = string.Empty;
        public string Category { get; set; } = "เป้าหมายส่วนตัว";
        public string? Description { get; set; }
        public DateTime? CompletedDate { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/milestones")]
    public class MilestonesController : ControllerBase
    {
        private readonly ITransactionRepository _txRepo;
        private readonly IReconciliationRepository _reconRepo;
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        public MilestonesController(
            ITransactionRepository txRepo,
            IReconciliationRepository reconRepo,
            IUltimateSchemaInitializer schema,
            IConfiguration configuration)
        {
            _txRepo = txRepo;
            _reconRepo = reconRepo;
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] bool includeArchived = false)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var milestones = new List<object>();

            // 1. Auto-detected factual milestones from user's own history
            var txs = await _txRepo.GetAllAsync(userId, null, null, null, null, null);
            if (txs.Count > 0)
            {
                var firstDate = txs.Min(t => t.TransDate);
                milestones.Add(new
                {
                    milestoneId = -1,
                    isCustom = false,
                    title = "บันทึกรายการแรกในระบบ",
                    category = "เริ่มต้นวินัยการเงิน",
                    description = $"เริ่มต้นติดตามการเงินตั้งแต่ {firstDate}",
                    completedDate = firstDate,
                    isArchived = false
                });

                var byMonth = txs.GroupBy(t => t.TransDate.Length >= 7 ? t.TransDate[..7] : t.TransDate);
                var posMonth = byMonth.FirstOrDefault(g =>
                    g.Where(x => x.TransType == "INCOME").Sum(x => x.Amount) >
                    g.Where(x => x.TransType != "INCOME").Sum(x => x.Amount));
                if (posMonth != null)
                {
                    milestones.Add(new
                    {
                        milestoneId = -2,
                        isCustom = false,
                        title = "เดือนแรกที่รายรับมากกว่ารายจ่าย",
                        category = "เงินออมสุทธิเป็นบวก",
                        description = $"กระแสเงินสดสุทธิเป็นบวกในเดือน {posMonth.Key}",
                        completedDate = $"{posMonth.Key}-01",
                        isArchived = false
                    });
                }
            }

            var recon = await _reconRepo.GetOverviewAsync(userId);
            if (recon.History.Count > 0)
            {
                var firstRecon = recon.History[^1];
                milestones.Add(new
                {
                    milestoneId = -3,
                    isCustom = false,
                    title = "กระทบยอดบัญชีครั้งแรก",
                    category = "ความแม่นยำทางบัญชี",
                    description = $"ตรวจสอบยอดบัญชี \"{firstRecon.AccountName}\" เรียบร้อย",
                    completedDate = firstRecon.PeriodDate,
                    isArchived = false
                });
            }

            // 2. Custom user milestones
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                SELECT MilestoneId, Title, Category, Description, IsArchived, CompletedDate
                FROM dbo.T_Milestone
                WHERE UserId = @Uid AND (@IncArch = 1 OR IsArchived = 0)
                ORDER BY CompletedDate DESC, MilestoneId DESC;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            cmd.Parameters.AddWithValue("@IncArch", includeArchived ? 1 : 0);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                milestones.Add(new
                {
                    milestoneId = r.GetInt32(0),
                    isCustom = true,
                    title = r.GetString(1),
                    category = r.GetString(2),
                    description = r.IsDBNull(3) ? null : r.GetString(3),
                    isArchived = r.GetBoolean(4),
                    completedDate = r.GetDateTime(5).ToString("yyyy-MM-dd")
                });
            }

            return Ok(milestones);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateMilestoneRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.Title))
                return BadRequest(new { message = "กรุณาระบุชื่อความสำเร็จ" });
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_Milestone (UserId, Title, Category, Description, CompletedDate)
                OUTPUT INSERTED.MilestoneId
                VALUES (@Uid, @Title, @Cat, @Desc, @Dt);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Cat", string.IsNullOrWhiteSpace(req.Category) ? "เป้าหมายส่วนตัว" : req.Category.Trim());
            cmd.Parameters.AddWithValue("@Desc", string.IsNullOrWhiteSpace(req.Description) ? DBNull.Value : req.Description.Trim());
            cmd.Parameters.AddWithValue("@Dt", (req.CompletedDate ?? DateTime.Today).Date);
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { milestoneId = id });
        }

        [HttpPatch("{id:int}/archive")]
        public async Task<IActionResult> Archive(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "UPDATE dbo.T_Milestone SET IsArchived = 1 WHERE MilestoneId = @Id AND UserId = @Uid;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@Uid", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { archived = true }) : NotFound();
        }
    }
}
