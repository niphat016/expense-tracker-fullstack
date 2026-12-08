using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    public class CreateTripRequest
    {
        public string Name { get; set; } = string.Empty;
        public decimal Budget { get; set; }
        public string StartDate { get; set; } = string.Empty;
        public string EndDate { get; set; } = string.Empty;
    }

    public class CreateTripExpenseRequest
    {
        public int? PaidByUserId { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Category { get; set; } = "ทั่วไป";
        public decimal Amount { get; set; }
        public string SplitType { get; set; } = "EQUAL"; // EQUAL | OWNER_ONLY | PARTNER_ONLY
        public string ExpenseDate { get; set; } = string.Empty;
    }

    public class TripExpenseDto
    {
        public int Id { get; set; }
        public int TripId { get; set; }
        public int PaidByUserId { get; set; }
        public string PaidByUsername { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string Category { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string SplitType { get; set; } = "EQUAL";
        public string ExpenseDate { get; set; } = string.Empty;
    }

    public class TripDto
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public int? PartnerUserId { get; set; }
        public string OwnerUsername { get; set; } = string.Empty;
        public string? PartnerUsername { get; set; }
        public string Name { get; set; } = string.Empty;
        public decimal Budget { get; set; }
        public string StartDate { get; set; } = string.Empty;
        public string EndDate { get; set; } = string.Empty;
        public string Status { get; set; } = "ACTIVE";
        public DateTime CreatedAt { get; set; }
        public List<TripExpenseDto> Expenses { get; set; } = [];
    }

    [Route("api/trips")]
    [ApiController]
    [Authorize]
    public class TripsController : ControllerBase
    {
        private readonly string _connectionString;
        private readonly ICoupleRepository _coupleRepository;

        public TripsController(IConfiguration configuration, ICoupleRepository coupleRepository)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
            _coupleRepository = coupleRepository;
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

        private static async Task EnsureTripTablesAsync(SqlConnection conn)
        {
            const string sql = @"
                IF OBJECT_ID('dbo.T_Trip', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_Trip (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        PartnerUserId INT NULL,
                        Name NVARCHAR(120) NOT NULL,
                        Budget DECIMAL(18, 2) NOT NULL DEFAULT 0,
                        StartDate DATE NOT NULL,
                        EndDate DATE NOT NULL,
                        Status NVARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
                        CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
                    );
                END

                IF OBJECT_ID('dbo.T_TripExpense', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_TripExpense (
                        Id INT IDENTITY(1,1) PRIMARY KEY,
                        TripId INT NOT NULL,
                        PaidByUserId INT NOT NULL,
                        Title NVARCHAR(200) NOT NULL,
                        Category NVARCHAR(80) NOT NULL DEFAULT N'ทั่วไป',
                        Amount DECIMAL(18, 2) NOT NULL,
                        SplitType NVARCHAR(20) NOT NULL DEFAULT 'EQUAL',
                        ExpenseDate DATE NOT NULL,
                        CONSTRAINT FK_TripExpense_Trip FOREIGN KEY (TripId) REFERENCES dbo.T_Trip(Id) ON DELETE CASCADE
                    );
                END";
            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();
        }

        [HttpGet]
        public async Task<IActionResult> GetTrips()
        {
            var userId = GetCurrentUserId();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string tripsSql = @"
                SELECT
                    t.Id, t.UserId, t.PartnerUserId,
                    u1.Username AS OwnerUsername,
                    u2.Username AS PartnerUsername,
                    t.Name, t.Budget, t.StartDate, t.EndDate, t.Status, t.CreatedAt
                FROM dbo.T_Trip t
                LEFT JOIN dbo.T_User u1 ON t.UserId = u1.UserID
                LEFT JOIN dbo.T_User u2 ON t.PartnerUserId = u2.UserID
                WHERE t.UserId = @UserId OR t.PartnerUserId = @UserId
                ORDER BY CASE WHEN t.Status = 'ACTIVE' THEN 0 ELSE 1 END, t.CreatedAt DESC;";

            var trips = new List<TripDto>();
            using (var cmd = new SqlCommand(tripsSql, conn))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    trips.Add(new TripDto
                    {
                        Id = reader.GetInt32(0),
                        UserId = reader.GetInt32(1),
                        PartnerUserId = reader.IsDBNull(2) ? null : reader.GetInt32(2),
                        OwnerUsername = reader.IsDBNull(3) ? "ฉัน" : reader.GetString(3),
                        PartnerUsername = reader.IsDBNull(4) ? null : reader.GetString(4),
                        Name = reader.GetString(5),
                        Budget = reader.GetDecimal(6),
                        StartDate = reader.GetDateTime(7).ToString("yyyy-MM-dd"),
                        EndDate = reader.GetDateTime(8).ToString("yyyy-MM-dd"),
                        Status = reader.GetString(9),
                        CreatedAt = reader.GetDateTime(10)
                    });
                }
            }

            if (trips.Count > 0)
            {
                var tripIds = string.Join(",", trips.Select(t => t.Id));
                var expSql = $@"
                    SELECT
                        e.Id, e.TripId, e.PaidByUserId,
                        ISNULL(u.Username, N'ผู้ใช้') AS PaidByUsername,
                        e.Title, e.Category, e.Amount, e.SplitType, e.ExpenseDate
                    FROM dbo.T_TripExpense e
                    LEFT JOIN dbo.T_User u ON e.PaidByUserId = u.UserID
                    WHERE e.TripId IN ({tripIds})
                    ORDER BY e.ExpenseDate DESC, e.Id DESC;";

                var map = trips.ToDictionary(t => t.Id);
                using var expCmd = new SqlCommand(expSql, conn);
                using var expReader = await expCmd.ExecuteReaderAsync();
                while (await expReader.ReadAsync())
                {
                    var tripId = expReader.GetInt32(1);
                    if (map.TryGetValue(tripId, out var trip))
                    {
                        trip.Expenses.Add(new TripExpenseDto
                        {
                            Id = expReader.GetInt32(0),
                            TripId = tripId,
                            PaidByUserId = expReader.GetInt32(2),
                            PaidByUsername = expReader.GetString(3),
                            Title = expReader.GetString(4),
                            Category = expReader.GetString(5),
                            Amount = expReader.GetDecimal(6),
                            SplitType = expReader.GetString(7),
                            ExpenseDate = expReader.GetDateTime(8).ToString("yyyy-MM-dd")
                        });
                    }
                }
            }

            return Ok(trips);
        }

        [HttpPost]
        public async Task<IActionResult> CreateTrip([FromBody] CreateTripRequest req)
        {
            if (string.IsNullOrWhiteSpace(req?.Name))
            {
                return BadRequest(new { message = "กรุณากรอกชื่อทริป" });
            }

            var userId = GetCurrentUserId();
            var coupleStatus = await _coupleRepository.GetOrCreateStatusAsync(userId);
            var startDate = DateTime.TryParse(req.StartDate, out var s) ? s.Date : DateTime.Today;
            var endDate = DateTime.TryParse(req.EndDate, out var e) ? e.Date : startDate;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                INSERT INTO dbo.T_Trip (UserId, PartnerUserId, Name, Budget, StartDate, EndDate, Status)
                OUTPUT INSERTED.Id
                VALUES (@UserId, @PartnerUserId, @Name, @Budget, @StartDate, @EndDate, 'ACTIVE');";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@PartnerUserId", (object?)coupleStatus.PartnerUserId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Name", req.Name.Trim());
            cmd.Parameters.AddWithValue("@Budget", Math.Max(0, req.Budget));
            cmd.Parameters.AddWithValue("@StartDate", startDate);
            cmd.Parameters.AddWithValue("@EndDate", endDate);

            var newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { id = newId });
        }

        [HttpPost("{id:int}/expenses")]
        public async Task<IActionResult> AddTripExpense(int id, [FromBody] CreateTripExpenseRequest req)
        {
            if (string.IsNullOrWhiteSpace(req?.Title) || req.Amount <= 0)
            {
                return BadRequest(new { message = "กรุณากรอกชื่อรายการและยอดเงินที่มากกว่า 0" });
            }

            var userId = GetCurrentUserId();
            var split = (req.SplitType ?? "EQUAL").Trim().ToUpperInvariant();
            if (split != "EQUAL" && split != "OWNER_ONLY" && split != "PARTNER_ONLY")
            {
                split = "EQUAL";
            }

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string checkSql = @"SELECT COUNT(*) FROM dbo.T_Trip WHERE Id = @Id AND (UserId = @UserId OR PartnerUserId = @UserId);";
            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.AddWithValue("@Id", id);
                checkCmd.Parameters.AddWithValue("@UserId", userId);
                if (Convert.ToInt32(await checkCmd.ExecuteScalarAsync()) == 0)
                {
                    return NotFound(new { message = "ไม่พบทริปนี้หรือไม่มีสิทธิ์เข้าถึง" });
                }
            }

            var paidBy = req.PaidByUserId.HasValue && req.PaidByUserId.Value > 0 ? req.PaidByUserId.Value : userId;
            var expDate = DateTime.TryParse(req.ExpenseDate, out var d) ? d.Date : DateTime.Today;

            const string insertSql = @"
                INSERT INTO dbo.T_TripExpense (TripId, PaidByUserId, Title, Category, Amount, SplitType, ExpenseDate)
                OUTPUT INSERTED.Id
                VALUES (@TripId, @PaidByUserId, @Title, @Category, @Amount, @SplitType, @ExpenseDate);";

            using var cmd = new SqlCommand(insertSql, conn);
            cmd.Parameters.AddWithValue("@TripId", id);
            cmd.Parameters.AddWithValue("@PaidByUserId", paidBy);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Category", string.IsNullOrWhiteSpace(req.Category) ? "ทั่วไป" : req.Category.Trim());
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@SplitType", split);
            cmd.Parameters.AddWithValue("@ExpenseDate", expDate);

            var expId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { id = expId });
        }

        [HttpDelete("{id:int}/expenses/{expenseId:int}")]
        public async Task<IActionResult> DeleteTripExpense(int id, int expenseId)
        {
            var userId = GetCurrentUserId();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                DELETE e
                FROM dbo.T_TripExpense e
                INNER JOIN dbo.T_Trip t ON e.TripId = t.Id
                WHERE e.Id = @ExpenseId AND t.Id = @TripId
                  AND (t.UserId = @UserId OR t.PartnerUserId = @UserId);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@ExpenseId", expenseId);
            cmd.Parameters.AddWithValue("@TripId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบรายการที่ต้องการลบ" });
            return Ok(new { deleted = true });
        }

        [HttpPatch("{id:int}/complete")]
        public async Task<IActionResult> CompleteTrip(int id)
        {
            var userId = GetCurrentUserId();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                UPDATE dbo.T_Trip
                SET Status = 'COMPLETED'
                WHERE Id = @Id AND (UserId = @UserId OR PartnerUserId = @UserId);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบทริปนี้" });
            return Ok(new { status = "COMPLETED" });
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> UpdateTrip(int id, [FromBody] CreateTripRequest req)
        {
            if (string.IsNullOrWhiteSpace(req?.Name))
            {
                return BadRequest(new { message = "กรุณากรอกชื่อทริป" });
            }

            var userId = GetCurrentUserId();
            var startDate = DateTime.TryParse(req.StartDate, out var s) ? s.Date : DateTime.Today;
            var endDate = DateTime.TryParse(req.EndDate, out var e) ? e.Date : startDate;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                UPDATE dbo.T_Trip
                SET Name = @Name,
                    Budget = @Budget,
                    StartDate = @StartDate,
                    EndDate = @EndDate
                WHERE Id = @Id AND (UserId = @UserId OR PartnerUserId = @UserId);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Name", req.Name.Trim());
            cmd.Parameters.AddWithValue("@Budget", Math.Max(0, req.Budget));
            cmd.Parameters.AddWithValue("@StartDate", startDate);
            cmd.Parameters.AddWithValue("@EndDate", endDate);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบทริปที่ต้องการแก้ไข" });
            return Ok(new { updated = true });
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteTrip(int id)
        {
            var userId = GetCurrentUserId();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                DELETE e
                FROM dbo.T_TripExpense e
                INNER JOIN dbo.T_Trip t ON e.TripId = t.Id
                WHERE t.Id = @Id AND (t.UserId = @UserId OR t.PartnerUserId = @UserId);

                DELETE FROM dbo.T_Trip
                WHERE Id = @Id AND (UserId = @UserId OR PartnerUserId = @UserId);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบทริปที่ต้องการลบ" });
            return Ok(new { deleted = true });
        }

        [HttpPut("{id:int}/expenses/{expenseId:int}")]
        public async Task<IActionResult> UpdateTripExpense(int id, int expenseId, [FromBody] CreateTripExpenseRequest req)
        {
            if (string.IsNullOrWhiteSpace(req?.Title) || req.Amount <= 0)
            {
                return BadRequest(new { message = "กรุณากรอกชื่อรายการและยอดเงินที่มากกว่า 0" });
            }

            var userId = GetCurrentUserId();
            var split = (req.SplitType ?? "EQUAL").Trim().ToUpperInvariant();
            if (split != "EQUAL" && split != "OWNER_ONLY" && split != "PARTNER_ONLY")
            {
                split = "EQUAL";
            }
            var expDate = DateTime.TryParse(req.ExpenseDate, out var d) ? d.Date : DateTime.Today;
            var paidBy = req.PaidByUserId > 0 ? req.PaidByUserId : userId;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTripTablesAsync(conn);

            const string sql = @"
                UPDATE e
                SET PaidByUserId = @PaidByUserId,
                    Title = @Title,
                    Category = @Category,
                    Amount = @Amount,
                    SplitType = @SplitType,
                    ExpenseDate = @ExpenseDate
                FROM dbo.T_TripExpense e
                INNER JOIN dbo.T_Trip t ON e.TripId = t.Id
                WHERE e.Id = @ExpenseId AND t.Id = @TripId
                  AND (t.UserId = @UserId OR t.PartnerUserId = @UserId);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@ExpenseId", expenseId);
            cmd.Parameters.AddWithValue("@TripId", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@PaidByUserId", paidBy);
            cmd.Parameters.AddWithValue("@Title", req.Title.Trim());
            cmd.Parameters.AddWithValue("@Category", string.IsNullOrWhiteSpace(req.Category) ? "ทริป" : req.Category.Trim());
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@SplitType", split);
            cmd.Parameters.AddWithValue("@ExpenseDate", expDate);

            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { message = "ไม่พบรายการค่าใช้จ่ายที่ต้องการแก้ไข" });
            return Ok(new { updated = true });
        }
    }
}
