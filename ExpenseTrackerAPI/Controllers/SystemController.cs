using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/system")]
    [ApiController]
    [Authorize]
    public class SystemController : ControllerBase
    {
        private readonly string _connectionString;
        private readonly double _maxMB;

        public SystemController(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
            _maxMB = configuration.GetValue<double?>("Database:MaxMB") ?? 1024.0;
        }

        [AllowAnonymous]
        [HttpGet("/api/health")]
        public IActionResult HealthCheck()
        {
            return Ok(new { status = "ok", timestamp = DateTime.UtcNow });
        }

        [HttpDelete("/api/transactions/all")]
        public async Task<IActionResult> ClearAllUserTransactions()
        {
            var claim = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!int.TryParse(claim, out var userId) || userId <= 0)
            {
                return Unauthorized(new { message = "ไม่พบข้อมูลผู้ใช้งาน" });
            }

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            const string sql = @"DELETE FROM dbo.T_Transaction WHERE UserID = @UserID;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            var deleted = await cmd.ExecuteNonQueryAsync();
            return Ok(new { deleted });
        }

        [HttpGet("db-stats")]
        public async Task<IActionResult> GetDbStats()
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var usedMB = await MeasureDatabaseSizeMbAsync(conn);
            var usagePercent = _maxMB > 0 ? Math.Round((usedMB / _maxMB) * 100.0, 2) : 0;
            var isNearFull = usagePercent >= 80.0;

            return Ok(new
            {
                usedMB,
                maxMB = _maxMB,
                usagePercent,
                isNearFull
            });
        }

        [HttpPost("auto-maintain")]
        public async Task<IActionResult> AutoMaintain()
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var beforeMB = await MeasureDatabaseSizeMbAsync(conn);
            var archivedCount = 0;

            // Step 1: Shrink database to reclaim Transaction Log space
            await TryShrinkDatabaseAsync(conn);

            var currentUsedMB = await MeasureDatabaseSizeMbAsync(conn);
            var usagePercent = _maxMB > 0 ? (currentUsedMB / _maxMB) * 100.0 : 0;

            // Step 2: If still >= 80%, compact old transactions into monthly summaries
            if (usagePercent >= 80.0)
            {
                archivedCount = await CompactOldTransactionsAsync(conn);
                await TryShrinkDatabaseAsync(conn);
            }

            var afterMB = await MeasureDatabaseSizeMbAsync(conn);

            return Ok(new
            {
                beforeMB,
                afterMB,
                archivedCount
            });
        }

        private static async Task<double> MeasureDatabaseSizeMbAsync(SqlConnection conn)
        {
            const string sql = @"
                SELECT ISNULL(SUM(CAST(size AS float)) * 8.0 / 1024.0, 0)
                FROM sys.database_files;";
            try
            {
                using var cmd = new SqlCommand(sql, conn);
                var result = await cmd.ExecuteScalarAsync();
                var mb = result == null || result == DBNull.Value ? 0.0 : Convert.ToDouble(result);
                return Math.Round(mb, 2);
            }
            catch
            {
                return 0.0;
            }
        }

        private static async Task TryShrinkDatabaseAsync(SqlConnection conn)
        {
            try
            {
                using var cmd = new SqlCommand("DBCC SHRINKDATABASE (0);", conn);
                cmd.CommandTimeout = 60;
                await cmd.ExecuteNonQueryAsync();
            }
            catch
            {
                // Ignore if hosting permissions restrict DBCC
            }
        }

        private static async Task<int> CompactOldTransactionsAsync(SqlConnection conn)
        {
            using var tx = conn.BeginTransaction();
            try
            {
                // Purge expired soft-deleted rows first
                const string purgeTrashSql = @"
                    DELETE FROM dbo.T_Transaction
                    WHERE ISNULL(IsDeleted, 0) = 1;";
                using (var purgeCmd = new SqlCommand(purgeTrashSql, conn, tx))
                {
                    await purgeCmd.ExecuteNonQueryAsync();
                }

                // Check count of rows older than 1 year
                const string oldCountSql = @"
                    SELECT COUNT(*)
                    FROM dbo.T_Transaction
                    WHERE ISNULL(IsDeleted, 0) = 0
                      AND TransDate < DATEADD(YEAR, -1, CAST(GETDATE() AS DATE))
                      AND ISNULL(Description, N'') NOT LIKE N'[[]สรุปยอดรายเดือนอัตโนมัติ]%';";
                int oldCount;
                using (var oldCmd = new SqlCommand(oldCountSql, conn, tx))
                {
                    oldCount = Convert.ToInt32(await oldCmd.ExecuteScalarAsync());
                }

                DateTime cutoffDate;
                if (oldCount > 0)
                {
                    cutoffDate = DateTime.Today.AddYears(-1);
                }
                else
                {
                    // Fallback: compact the oldest half of existing transactions
                    const string medianSql = @"
                        SELECT MIN(TransDate) + (DATEDIFF(DAY, MIN(TransDate), MAX(TransDate)) / 2)
                        FROM dbo.T_Transaction
                        WHERE ISNULL(IsDeleted, 0) = 0
                          AND ISNULL(Description, N'') NOT LIKE N'[[]สรุปยอดรายเดือนอัตโนมัติ]%';";
                    using var medCmd = new SqlCommand(medianSql, conn, tx);
                    var medObj = await medCmd.ExecuteScalarAsync();
                    if (medObj == null || medObj == DBNull.Value)
                    {
                        tx.Commit();
                        return 0;
                    }
                    cutoffDate = Convert.ToDateTime(medObj);
                }

                const string compactSql = @"
                    DECLARE @Archived TABLE (
                        TransID INT PRIMARY KEY,
                        UserID INT,
                        CategoryID INT,
                        TransDate DATE,
                        Amount DECIMAL(18, 2)
                    );

                    INSERT INTO @Archived (TransID, UserID, CategoryID, TransDate, Amount)
                    SELECT TransID, UserID, CategoryID, TransDate, Amount
                    FROM dbo.T_Transaction
                    WHERE ISNULL(IsDeleted, 0) = 0
                      AND TransDate <= @CutoffDate
                      AND ISNULL(Description, N'') NOT LIKE N'[[]สรุปยอดรายเดือนอัตโนมัติ]%';

                    DECLARE @ArchivedCount INT = (SELECT COUNT(*) FROM @Archived);

                    IF @ArchivedCount > 1
                    BEGIN
                        INSERT INTO dbo.T_Transaction (UserID, TransDate, CategoryID, Description, Amount, PaymentMethod, IsDeleted)
                        SELECT
                            UserID,
                            DATEFROMPARTS(YEAR(TransDate), MONTH(TransDate), 1),
                            CategoryID,
                            N'[สรุปยอดรายเดือนอัตโนมัติ] ' + FORMAT(DATEFROMPARTS(YEAR(TransDate), MONTH(TransDate), 1), 'yyyy-MM'),
                            SUM(Amount),
                            N'สรุปรายเดือน',
                            0
                        FROM @Archived
                        GROUP BY UserID, CategoryID, YEAR(TransDate), MONTH(TransDate);

                        DELETE t
                        FROM dbo.T_Transaction t
                        INNER JOIN @Archived a ON t.TransID = a.TransID;
                    END

                    SELECT @ArchivedCount;";

                using var compactCmd = new SqlCommand(compactSql, conn, tx);
                compactCmd.Parameters.AddWithValue("@CutoffDate", cutoffDate.Date);
                var archived = Convert.ToInt32(await compactCmd.ExecuteScalarAsync());

                tx.Commit();
                return archived > 1 ? archived : 0;
            }
            catch
            {
                tx.Rollback();
                throw;
            }
        }
    }
}
