using ExpenseTrackerAPI.Hubs;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    public class CreateGoalDto
    {
        public string Title { get; set; } = string.Empty;
        public string Category { get; set; } = "ท่องเที่ยว";
        public string Icon { get; set; } = "target";
        public decimal TargetAmount { get; set; }
        public string? TargetDate { get; set; }
        public decimal? MonthlyTarget { get; set; }
    }

    public class UpdateGoalStatusDto
    {
        public string Status { get; set; } = "Active";
    }

    public class UpdateGoalPlanDto
    {
        public decimal? MonthlyTarget { get; set; }
        public string? TargetDate { get; set; }
    }

    public class DepositGoalDto
    {
        public decimal Amount { get; set; }
        public string? Note { get; set; }
        public string? DepositDate { get; set; }
    }

    public class GoalDepositDto
    {
        public int Id { get; set; }
        public int GoalId { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string? Note { get; set; }
        public string DepositDate { get; set; } = string.Empty;
    }

    public class GoalAnalyticsItemDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public int? PartnerUserId { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Category { get; set; } = "ทั่วไป";
        public string Icon { get; set; } = "target";
        public decimal TargetAmount { get; set; }
        public decimal CurrentAmount { get; set; }
        public string? TargetDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public string Status { get; set; } = "Active";
        public decimal? MonthlyTarget { get; set; }
        public List<GoalDepositDto> Deposits { get; set; } = [];
    }

    [Route("api/goals")]
    [ApiController]
    [Authorize]
    public class GoalsController : ControllerBase
    {
        private readonly string _connectionString;
        private readonly ICoupleRepository _coupleRepository;
        private readonly IHubContext<CoupleSyncHub> _hubContext;

        public GoalsController(
            IConfiguration configuration,
            ICoupleRepository coupleRepository,
            IHubContext<CoupleSyncHub> hubContext)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
            _coupleRepository = coupleRepository;
            _hubContext = hubContext;
        }

        private int GetCurrentUserId()
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claim, out var userId) || userId <= 0)
            {
                throw new UnauthorizedAccessException("ไม่พบข้อมูลผู้ใช้งานใน Token");
            }
            return userId;
        }

        private static async Task EnsureGoalTablesAsync(SqlConnection conn)
        {
            const string sql = @"
                IF OBJECT_ID(N'dbo.T_SavingsGoal', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SavingsGoal (
                        GoalID        INT IDENTITY(1,1) PRIMARY KEY,
                        CoupleID      INT NULL,
                        UserID        INT NOT NULL,
                        PartnerUserId INT NULL,
                        GoalName      NVARCHAR(150) NOT NULL,
                        Category      NVARCHAR(60) NOT NULL DEFAULT N'ทั่วไป',
                        TargetAmount  DECIMAL(12, 2) NOT NULL,
                        CurrentAmount DECIMAL(12, 2) NOT NULL DEFAULT 0,
                        IconName      NVARCHAR(50) NOT NULL DEFAULT N'target',
                        TargetDate    DATE NULL,
                        CreatedAt     DATETIME NOT NULL DEFAULT GETDATE()
                    );
                END
                ELSE
                BEGIN
                    IF COL_LENGTH('dbo.T_SavingsGoal', 'PartnerUserId') IS NULL
                        ALTER TABLE dbo.T_SavingsGoal ADD PartnerUserId INT NULL;
                    IF COL_LENGTH('dbo.T_SavingsGoal', 'Category') IS NULL
                        ALTER TABLE dbo.T_SavingsGoal ADD Category NVARCHAR(60) NOT NULL CONSTRAINT DF_SavingsGoal_Category DEFAULT N'ทั่วไป';
                    IF COL_LENGTH('dbo.T_SavingsGoal', 'TargetDate') IS NULL
                        ALTER TABLE dbo.T_SavingsGoal ADD TargetDate DATE NULL;
                END

                IF COL_LENGTH('dbo.T_SavingsGoal', 'Status') IS NULL
                    ALTER TABLE dbo.T_SavingsGoal ADD Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Goal_Status2 DEFAULT N'Active';
                IF COL_LENGTH('dbo.T_SavingsGoal', 'MonthlyTarget') IS NULL
                    ALTER TABLE dbo.T_SavingsGoal ADD MonthlyTarget DECIMAL(18,2) NULL;
                IF OBJECT_ID(N'dbo.T_GoalDeposit', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_GoalDeposit (
                        Id          INT IDENTITY(1,1) PRIMARY KEY,
                        GoalId      INT NOT NULL,
                        UserId      INT NOT NULL,
                        Amount      DECIMAL(18, 2) NOT NULL,
                        Note        NVARCHAR(200) NULL,
                        DepositDate DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE),
                        CreatedAt   DATETIME2 NOT NULL DEFAULT GETDATE()
                    );
                END";
            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();
        }

        [HttpGet]
        public async Task<IActionResult> GetGoals()
        {
            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);

            const string sql = @"
                SELECT
                    GoalID, UserID, PartnerUserId, GoalName,
                    ISNULL(Category, N'ทั่วไป') AS Category,
                    ISNULL(IconName, N'target') AS IconName,
                    TargetAmount, CurrentAmount, TargetDate, CreatedAt,
                    ISNULL(Status, N'Active') AS Status, MonthlyTarget
                FROM dbo.T_SavingsGoal
                WHERE UserID = @UserId
                   OR PartnerUserId = @UserId
                   OR (@CoupleId IS NOT NULL AND CoupleID = @CoupleId)
                ORDER BY GoalID DESC;";

            var list = new List<GoalAnalyticsItemDto>();
            using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);

                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    list.Add(new GoalAnalyticsItemDto
                    {
                        Id = reader.GetInt32(0),
                        UserId = reader.GetInt32(1),
                        PartnerUserId = reader.IsDBNull(2) ? null : reader.GetInt32(2),
                        Title = reader.GetString(3),
                        Category = reader.GetString(4),
                        Icon = reader.GetString(5),
                        TargetAmount = reader.GetDecimal(6),
                        CurrentAmount = reader.GetDecimal(7),
                        TargetDate = reader.IsDBNull(8) ? null : reader.GetDateTime(8).ToString("yyyy-MM-dd"),
                        CreatedAt = reader.GetDateTime(9),
                        Status = reader.IsDBNull(10) ? "Active" : reader.GetString(10),
                        MonthlyTarget = reader.IsDBNull(11) ? null : reader.GetDecimal(11)
                    });
                }
            }

            if (list.Count > 0)
            {
                var ids = string.Join(",", list.Select(g => g.Id));
                var depSql = $@"
                    SELECT d.Id, d.GoalId, d.UserId, ISNULL(u.Username, N'ผู้ใช้') AS Username, d.Amount, d.Note, d.DepositDate
                    FROM dbo.T_GoalDeposit d
                    LEFT JOIN dbo.T_User u ON d.UserId = u.UserID
                    WHERE d.GoalId IN ({ids})
                    ORDER BY d.DepositDate ASC, d.Id ASC;";

                var map = list.ToDictionary(g => g.Id);
                using var depCmd = new SqlCommand(depSql, conn);
                using var depReader = await depCmd.ExecuteReaderAsync();
                while (await depReader.ReadAsync())
                {
                    var gid = depReader.GetInt32(1);
                    if (map.TryGetValue(gid, out var goal))
                    {
                        goal.Deposits.Add(new GoalDepositDto
                        {
                            Id = depReader.GetInt32(0),
                            GoalId = gid,
                            UserId = depReader.GetInt32(2),
                            Username = depReader.GetString(3),
                            Amount = depReader.GetDecimal(4),
                            Note = depReader.IsDBNull(5) ? null : depReader.GetString(5),
                            DepositDate = depReader.GetDateTime(6).ToString("yyyy-MM-dd")
                        });
                    }
                }
            }

            return Ok(list);
        }

        [HttpPost]
        public async Task<IActionResult> CreateGoal([FromBody] CreateGoalDto req)
        {
            if (string.IsNullOrWhiteSpace(req?.Title) || req.TargetAmount <= 0)
            {
                return BadRequest(new { message = "กรุณากรอกชื่อเป้าหมายและยอดเป้าหมายที่มากกว่า 0" });
            }

            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);
            DateTime? targetDate = DateTime.TryParse(req.TargetDate, out var parsedDate) ? parsedDate.Date : null;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);

            const string sql = @"
                INSERT INTO dbo.T_SavingsGoal (CoupleID, UserID, PartnerUserId, GoalName, Category, TargetAmount, CurrentAmount, IconName, TargetDate)
                OUTPUT INSERTED.GoalID
                VALUES (@CoupleId, @UserId, @PartnerUserId, @Title, @Category, @TargetAmount, 0, @Icon, @TargetDate);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@PartnerUserId", (object?)couple.PartnerUserId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Category", string.IsNullOrWhiteSpace(req.Category) ? "ทั่วไป" : req.Category.Trim());
            cmd.Parameters.AddWithValue("@TargetAmount", req.TargetAmount);
            cmd.Parameters.AddWithValue("@Icon", string.IsNullOrWhiteSpace(req.Icon) ? "target" : req.Icon.Trim());
            cmd.Parameters.AddWithValue("@TargetDate", (object?)targetDate ?? DBNull.Value);

            var newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { id = newId });
        }

        [HttpPost("{id:int}/deposit")]
        public async Task<IActionResult> DepositGoal(int id, [FromBody] DepositGoalDto req)
        {
            if (req == null || req.Amount <= 0)
            {
                return BadRequest(new { message = "กรุณาระบุจำนวนเงินฝากที่มากกว่า 0" });
            }

            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);
            var depositDate = DateTime.TryParse(req.DepositDate, out var dt) ? dt.Date : DateTime.Today;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);

            const string updateSql = @"
                UPDATE dbo.T_SavingsGoal
                SET CurrentAmount = CurrentAmount + @Amount
                OUTPUT INSERTED.GoalName, INSERTED.CurrentAmount
                WHERE GoalID = @GoalId
                  AND (UserID = @UserId OR PartnerUserId = @UserId OR (@CoupleId IS NOT NULL AND CoupleID = @CoupleId));";

            string? goalName = null;
            decimal currentAmount = 0;
            using (var cmd = new SqlCommand(updateSql, conn))
            {
                cmd.Parameters.AddWithValue("@Amount", req.Amount);
                cmd.Parameters.AddWithValue("@GoalId", id);
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);

                using var reader = await cmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    return NotFound(new { message = "ไม่พบเป้าหมายการออมนี้" });
                }
                goalName = reader.GetString(0);
                currentAmount = reader.GetDecimal(1);
            }

            const string insertDepSql = @"
                INSERT INTO dbo.T_GoalDeposit (GoalId, UserId, Amount, Note, DepositDate)
                VALUES (@GoalId, @UserId, @Amount, @Note, @DepositDate);";

            using (var depCmd = new SqlCommand(insertDepSql, conn))
            {
                depCmd.Parameters.AddWithValue("@GoalId", id);
                depCmd.Parameters.AddWithValue("@UserId", userId);
                depCmd.Parameters.AddWithValue("@Amount", req.Amount);
                depCmd.Parameters.AddWithValue("@Note", (object?)req.Note?.Trim() ?? DBNull.Value);
                depCmd.Parameters.AddWithValue("@DepositDate", depositDate);
                await depCmd.ExecuteNonQueryAsync();
            }

            if (couple.IsLinked && couple.PartnerUserId.HasValue)
            {
                var actor = User.FindFirstValue(ClaimTypes.Name) ?? "คู่รัก";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, couple.PartnerUserId, new
                {
                    type = "GOAL_DEPOSIT",
                    actorUserId = userId,
                    actorUsername = actor,
                    title = goalName,
                    amount = req.Amount,
                    message = $"{actor} ฝากเงินเข้าเป้าหมาย \"{goalName}\" +{req.Amount:N0} ฿"
                });
            }

            return Ok(new { id, currentAmount });
        }

        [HttpPatch("{id:int}/status")]
        public async Task<IActionResult> UpdateGoalStatus(int id, [FromBody] UpdateGoalStatusDto req)
        {
            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);
            var status = req?.Status?.Trim() ?? "Active";
            if (status is not ("Active" or "Paused" or "Completed" or "Archived"))
                return BadRequest(new { message = "สถานะเป้าหมายไม่ถูกต้อง" });

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);
            const string sql = @"
                UPDATE dbo.T_SavingsGoal
                SET Status = @Status
                WHERE GoalID = @GoalId
                  AND (UserID = @UserId OR PartnerUserId = @UserId OR (@CoupleId IS NOT NULL AND CoupleID = @CoupleId));";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Status", status);
            cmd.Parameters.AddWithValue("@GoalId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { status }) : NotFound();
        }

        [HttpPatch("{id:int}/plan")]
        public async Task<IActionResult> UpdateGoalPlan(int id, [FromBody] UpdateGoalPlanDto req)
        {
            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);
            DateTime? parsedDate = DateTime.TryParse(req?.TargetDate, out var dt) ? dt.Date : null;
            const string sql = @"
                UPDATE dbo.T_SavingsGoal
                SET MonthlyTarget = @MonthlyTarget,
                    TargetDate = COALESCE(@TargetDate, TargetDate)
                WHERE GoalID = @GoalId
                  AND (UserID = @UserId OR PartnerUserId = @UserId OR (@CoupleId IS NOT NULL AND CoupleID = @CoupleId));";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@MonthlyTarget", (object?)req?.MonthlyTarget ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@TargetDate", (object?)parsedDate ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@GoalId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { updated = true }) : NotFound();
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteGoal(int id)
        {
            var userId = GetCurrentUserId();
            var couple = await _coupleRepository.GetOrCreateStatusAsync(userId);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureGoalTablesAsync(conn);

            const string delDepSql = @"DELETE FROM dbo.T_GoalDeposit WHERE GoalId = @GoalId;";
            using (var depCmd = new SqlCommand(delDepSql, conn))
            {
                depCmd.Parameters.AddWithValue("@GoalId", id);
                await depCmd.ExecuteNonQueryAsync();
            }

            const string delGoalSql = @"
                DELETE FROM dbo.T_SavingsGoal
                WHERE GoalID = @GoalId
                  AND (UserID = @UserId OR PartnerUserId = @UserId OR (@CoupleId IS NOT NULL AND CoupleID = @CoupleId));";
            using var cmd = new SqlCommand(delGoalSql, conn);
            cmd.Parameters.AddWithValue("@GoalId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@CoupleId", (object?)couple.CoupleId ?? DBNull.Value);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบเป้าหมายการออม" });
            return Ok(new { deleted = true });
        }
    }
}
