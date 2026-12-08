using System;
using System.Collections.Generic;
using System.Data;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public class RecurringRepository : IRecurringRepository
    {
        private readonly string _connectionString;
        private static bool _schemaReady = false;
        private static readonly object _schemaLock = new();

        public RecurringRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");
        }

        public async Task EnsureSchemaAsync()
        {
            if (_schemaReady) return;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                IF OBJECT_ID('dbo.T_RecurringTransaction', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_RecurringTransaction (
                        RecurringId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Title NVARCHAR(150) NOT NULL,
                        TransType NVARCHAR(20) NOT NULL,
                        Amount DECIMAL(18,2) NOT NULL,
                        CategoryId INT NOT NULL,
                        PaymentMethod NVARCHAR(50) NOT NULL CONSTRAINT DF_Recurring_PayMethod DEFAULT N'โอนเงิน',
                        Frequency NVARCHAR(20) NOT NULL,
                        IntervalValue INT NOT NULL CONSTRAINT DF_Recurring_Interval DEFAULT 1,
                        DayOfMonth INT NULL,
                        DayOfWeek INT NULL,
                        StartDate DATE NOT NULL,
                        EndDate DATE NULL,
                        NextRunDate DATE NOT NULL,
                        LastRunDate DATE NULL,
                        AutoCreateTransaction BIT NOT NULL CONSTRAINT DF_Recurring_Auto DEFAULT 1,
                        IsActive BIT NOT NULL CONSTRAINT DF_Recurring_Active DEFAULT 1,
                        Notes NVARCHAR(500) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Recurring_Created DEFAULT SYSUTCDATETIME(),
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Recurring_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = 'IX_T_RecurringTransaction_User_NextRun'
                      AND object_id = OBJECT_ID('dbo.T_RecurringTransaction')
                )
                BEGIN
                    CREATE INDEX IX_T_RecurringTransaction_User_NextRun
                    ON dbo.T_RecurringTransaction (UserId, IsActive, NextRunDate);
                END;

                IF OBJECT_ID('dbo.T_RecurringOccurrence', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_RecurringOccurrence (
                        OccurrenceId INT IDENTITY(1,1) PRIMARY KEY,
                        RecurringId INT NOT NULL,
                        UserId INT NOT NULL,
                        ScheduledDate DATE NOT NULL,
                        Status NVARCHAR(20) NOT NULL,
                        CreatedTransId INT NULL,
                        ProcessedAt DATETIME2 NOT NULL CONSTRAINT DF_RecurringOcc_Processed DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_RecurringOccurrence_Rec_Date UNIQUE (RecurringId, ScheduledDate)
                    );
                END;";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_schemaLock)
            {
                _schemaReady = true;
            }
        }

        public async Task<RecurringOverviewDto> GetOverviewAsync(int userId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var rules = new List<RecurringTransactionDto>();
            const string rulesSql = @"
                SELECT r.RecurringId, r.UserId, r.Title, r.TransType, r.Amount, r.CategoryId,
                       ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       r.PaymentMethod, r.Frequency, r.IntervalValue, r.DayOfMonth, r.DayOfWeek,
                       r.StartDate, r.EndDate, r.NextRunDate, r.LastRunDate,
                       r.AutoCreateTransaction, r.IsActive, r.Notes
                FROM dbo.T_RecurringTransaction r
                LEFT JOIN dbo.T_Category c ON r.CategoryId = c.CategoryID
                WHERE r.UserId = @UserId
                ORDER BY r.IsActive DESC, r.NextRunDate ASC, r.RecurringId DESC;";

            using (var cmd = new SqlCommand(rulesSql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    rules.Add(MapRule(reader));
                }
            }

            var occurrences = new List<RecurringOccurrenceDto>();
            const string occSql = @"
                SELECT TOP 30 o.OccurrenceId, o.RecurringId, r.Title, o.ScheduledDate, o.Status,
                       o.CreatedTransId, r.Amount, r.TransType, ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       o.ProcessedAt
                FROM dbo.T_RecurringOccurrence o
                INNER JOIN dbo.T_RecurringTransaction r ON o.RecurringId = r.RecurringId
                LEFT JOIN dbo.T_Category c ON r.CategoryId = c.CategoryID
                WHERE o.UserId = @UserId
                ORDER BY o.ScheduledDate DESC, o.OccurrenceId DESC;";

            using (var cmd = new SqlCommand(occSql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    occurrences.Add(new RecurringOccurrenceDto
                    {
                        OccurrenceId = reader.GetInt32(0),
                        RecurringId = reader.GetInt32(1),
                        Title = reader.GetString(2),
                        ScheduledDate = reader.GetDateTime(3).ToString("yyyy-MM-dd"),
                        Status = reader.GetString(4),
                        CreatedTransId = reader.IsDBNull(5) ? null : reader.GetInt32(5),
                        Amount = reader.GetDecimal(6),
                        TransType = reader.GetString(7),
                        CategoryName = reader.GetString(8),
                        ProcessedAt = reader.GetDateTime(9).ToString("o")
                    });
                }
            }

            var today = DateTime.Today;
            var horizon = today.AddDays(7);
            var upcoming = new List<RecurringTransactionDto>();
            foreach (var r in rules)
            {
                if (!r.IsActive) continue;
                if (DateTime.TryParse(r.NextRunDate, out var nextDt) && nextDt.Date >= today && nextDt.Date <= horizon)
                {
                    upcoming.Add(r);
                }
            }

            return new RecurringOverviewDto
            {
                Rules = rules,
                RecentOccurrences = occurrences,
                Upcoming = upcoming
            };
        }

        public async Task<RecurringTransactionDto> CreateAsync(int userId, RecurringTransactionRequest req)
        {
            await EnsureSchemaAsync();
            ValidateRequest(req);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var start = req.StartDate.Date;
            var dayOfMonth = req.DayOfMonth ?? (req.Frequency == "Monthly" || req.Frequency == "Yearly" ? start.Day : (int?)null);
            var dayOfWeek = req.DayOfWeek ?? (req.Frequency == "Weekly" ? (int)start.DayOfWeek : (int?)null);

            const string sql = @"
                INSERT INTO dbo.T_RecurringTransaction
                (UserId, Title, TransType, Amount, CategoryId, PaymentMethod, Frequency, IntervalValue,
                 DayOfMonth, DayOfWeek, StartDate, EndDate, NextRunDate, LastRunDate, AutoCreateTransaction, IsActive, Notes)
                OUTPUT INSERTED.RecurringId
                VALUES
                (@UserId, @Title, @TransType, @Amount, @CategoryId, @PaymentMethod, @Frequency, @IntervalValue,
                 @DayOfMonth, @DayOfWeek, @StartDate, @EndDate, @NextRunDate, NULL, @AutoCreateTransaction, @IsActive, @Notes);";

            using var cmd = new SqlCommand(sql, conn);
            BindParams(cmd, userId, req, dayOfMonth, dayOfWeek, start);
            var newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return (await GetByIdAsync(conn, userId, newId))!;
        }

        public async Task<RecurringTransactionDto?> UpdateAsync(int userId, int recurringId, RecurringTransactionRequest req)
        {
            await EnsureSchemaAsync();
            ValidateRequest(req);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var existing = await GetByIdAsync(conn, userId, recurringId);
            if (existing == null) return null;

            var start = req.StartDate.Date;
            var dayOfMonth = req.DayOfMonth ?? (req.Frequency == "Monthly" || req.Frequency == "Yearly" ? start.Day : (int?)null);
            var dayOfWeek = req.DayOfWeek ?? (req.Frequency == "Weekly" ? (int)start.DayOfWeek : (int?)null);

            var nextRun = DateTime.TryParse(existing.NextRunDate, out var parsedNext) ? parsedNext.Date : start;
            if (nextRun < start) nextRun = start;

            const string sql = @"
                UPDATE dbo.T_RecurringTransaction
                SET Title = @Title,
                    TransType = @TransType,
                    Amount = @Amount,
                    CategoryId = @CategoryId,
                    PaymentMethod = @PaymentMethod,
                    Frequency = @Frequency,
                    IntervalValue = @IntervalValue,
                    DayOfMonth = @DayOfMonth,
                    DayOfWeek = @DayOfWeek,
                    StartDate = @StartDate,
                    EndDate = @EndDate,
                    NextRunDate = @NextRunDate,
                    AutoCreateTransaction = @AutoCreateTransaction,
                    IsActive = @IsActive,
                    Notes = @Notes,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE RecurringId = @RecurringId AND UserId = @UserId;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
            BindParams(cmd, userId, req, dayOfMonth, dayOfWeek, nextRun);
            await cmd.ExecuteNonQueryAsync();
            return await GetByIdAsync(conn, userId, recurringId);
        }

        public async Task<bool> ToggleActiveAsync(int userId, int recurringId, bool isActive)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_RecurringTransaction
                SET IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
                WHERE RecurringId = @RecurringId AND UserId = @UserId;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@IsActive", SqlDbType.Bit).Value = isActive;
            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        public async Task<bool> DeleteAsync(int userId, int recurringId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            try
            {
                const string delOcc = "DELETE FROM dbo.T_RecurringOccurrence WHERE RecurringId = @RecurringId AND UserId = @UserId;";
                using (var cmd1 = new SqlCommand(delOcc, conn, tx))
                {
                    cmd1.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
                    cmd1.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                    await cmd1.ExecuteNonQueryAsync();
                }

                const string delRule = "DELETE FROM dbo.T_RecurringTransaction WHERE RecurringId = @RecurringId AND UserId = @UserId;";
                int rows;
                using (var cmd2 = new SqlCommand(delRule, conn, tx))
                {
                    cmd2.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
                    cmd2.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                    rows = await cmd2.ExecuteNonQueryAsync();
                }

                await tx.CommitAsync();
                return rows > 0;
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }

        public async Task<RecurringTransactionDto?> SkipNextAsync(int userId, int recurringId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            try
            {
                var rule = await GetByIdAsync(conn, userId, recurringId, tx);
                if (rule == null)
                {
                    await tx.RollbackAsync();
                    return null;
                }

                var currentRun = DateTime.Parse(rule.NextRunDate).Date;
                var nextRun = ComputeNextRunDate(currentRun, rule.Frequency, rule.IntervalValue, rule.DayOfMonth);
                bool stillActive = rule.IsActive;
                if (DateTime.TryParse(rule.EndDate, out var endDt) && nextRun > endDt.Date)
                {
                    stillActive = false;
                }

                const string insertOcc = @"
                    IF NOT EXISTS (SELECT 1 FROM dbo.T_RecurringOccurrence WHERE RecurringId = @RecurringId AND ScheduledDate = @ScheduledDate)
                    BEGIN
                        INSERT INTO dbo.T_RecurringOccurrence (RecurringId, UserId, ScheduledDate, Status, CreatedTransId)
                        VALUES (@RecurringId, @UserId, @ScheduledDate, N'Skipped', NULL);
                    END;";

                using (var cmdOcc = new SqlCommand(insertOcc, conn, tx))
                {
                    cmdOcc.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
                    cmdOcc.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                    cmdOcc.Parameters.Add("@ScheduledDate", SqlDbType.Date).Value = currentRun;
                    await cmdOcc.ExecuteNonQueryAsync();
                }

                const string updRule = @"
                    UPDATE dbo.T_RecurringTransaction
                    SET NextRunDate = @NextRunDate,
                        IsActive = @IsActive,
                        UpdatedAt = SYSUTCDATETIME()
                    WHERE RecurringId = @RecurringId AND UserId = @UserId;";

                using (var cmdUpd = new SqlCommand(updRule, conn, tx))
                {
                    cmdUpd.Parameters.Add("@NextRunDate", SqlDbType.Date).Value = nextRun;
                    cmdUpd.Parameters.Add("@IsActive", SqlDbType.Bit).Value = stillActive;
                    cmdUpd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
                    cmdUpd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                    await cmdUpd.ExecuteNonQueryAsync();
                }

                await tx.CommitAsync();
                return await GetByIdAsync(conn, userId, recurringId);
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }

        public async Task<ProcessDueResultDto> ProcessDueAsync(int? userId, DateTime asOfDate)
        {
            await EnsureSchemaAsync();
            var result = new ProcessDueResultDto();
            var cutoff = asOfDate.Date;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var dueRules = new List<RecurringTransactionDto>();
            const string dueSql = @"
                SELECT r.RecurringId, r.UserId, r.Title, r.TransType, r.Amount, r.CategoryId,
                       ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       r.PaymentMethod, r.Frequency, r.IntervalValue, r.DayOfMonth, r.DayOfWeek,
                       r.StartDate, r.EndDate, r.NextRunDate, r.LastRunDate,
                       r.AutoCreateTransaction, r.IsActive, r.Notes
                FROM dbo.T_RecurringTransaction r
                LEFT JOIN dbo.T_Category c ON r.CategoryId = c.CategoryID
                WHERE r.IsActive = 1
                  AND r.NextRunDate <= @Cutoff
                  AND (@UserId IS NULL OR r.UserId = @UserId);";

            using (var cmd = new SqlCommand(dueSql, conn))
            {
                cmd.Parameters.Add("@Cutoff", SqlDbType.Date).Value = cutoff;
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = (object?)userId ?? DBNull.Value;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    dueRules.Add(MapRule(reader));
                }
            }

            foreach (var rule in dueRules)
            {
                var currentRun = DateTime.Parse(rule.NextRunDate).Date;
                DateTime? endDate = DateTime.TryParse(rule.EndDate, out var ed) ? ed.Date : null;
                int safetyCounter = 0;

                while (currentRun <= cutoff && (!endDate.HasValue || currentRun <= endDate.Value) && safetyCounter < 31)
                {
                    safetyCounter++;
                    using var tx = conn.BeginTransaction();
                    try
                    {
                        const string existsSql = @"
                            SELECT COUNT(1) FROM dbo.T_RecurringOccurrence WITH (UPDLOCK, HOLDLOCK)
                            WHERE RecurringId = @RecurringId AND ScheduledDate = @ScheduledDate;";
                        int existsCount;
                        using (var checkCmd = new SqlCommand(existsSql, conn, tx))
                        {
                            checkCmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = rule.RecurringId;
                            checkCmd.Parameters.Add("@ScheduledDate", SqlDbType.Date).Value = currentRun;
                            existsCount = Convert.ToInt32(await checkCmd.ExecuteScalarAsync());
                        }

                        var nextRun = ComputeNextRunDate(currentRun, rule.Frequency, rule.IntervalValue, rule.DayOfMonth);
                        bool stillActive = !endDate.HasValue || nextRun <= endDate.Value;

                        if (existsCount == 0)
                        {
                            int? createdTransId = null;
                            string occStatus = "Pending";

                            if (rule.AutoCreateTransaction)
                            {
                                const string insertTrans = @"
                                    INSERT INTO dbo.T_Transaction
                                    (TransDate, Description, Amount, CategoryID, UserID, PaymentMethod)
                                    OUTPUT INSERTED.TransID
                                    VALUES
                                    (@TransDate, @Description, @Amount, @CategoryID, @UserID, @PaymentMethod);";

                                using var tCmd = new SqlCommand(insertTrans, conn, tx);
                                tCmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = currentRun;
                                tCmd.Parameters.Add("@Description", SqlDbType.NVarChar, 250).Value = $"[รายการประจำ] {rule.Title}";
                                tCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = rule.Amount;
                                tCmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = rule.CategoryId;
                                tCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = rule.UserId;
                                tCmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = rule.PaymentMethod;
                                createdTransId = Convert.ToInt32(await tCmd.ExecuteScalarAsync());
                                occStatus = "Created";
                                result.CreatedCount++;
                            }

                            const string insertOcc = @"
                                INSERT INTO dbo.T_RecurringOccurrence
                                (RecurringId, UserId, ScheduledDate, Status, CreatedTransId)
                                OUTPUT INSERTED.OccurrenceId
                                VALUES
                                (@RecurringId, @UserId, @ScheduledDate, @Status, @CreatedTransId);";

                            int occId;
                            using (var oCmd = new SqlCommand(insertOcc, conn, tx))
                            {
                                oCmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = rule.RecurringId;
                                oCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = rule.UserId;
                                oCmd.Parameters.Add("@ScheduledDate", SqlDbType.Date).Value = currentRun;
                                oCmd.Parameters.Add("@Status", SqlDbType.NVarChar, 20).Value = occStatus;
                                oCmd.Parameters.Add("@CreatedTransId", SqlDbType.Int).Value = (object?)createdTransId ?? DBNull.Value;
                                occId = Convert.ToInt32(await oCmd.ExecuteScalarAsync());
                            }

                            result.ProcessedCount++;
                            result.Occurrences.Add(new RecurringOccurrenceDto
                            {
                                OccurrenceId = occId,
                                RecurringId = rule.RecurringId,
                                Title = rule.Title,
                                ScheduledDate = currentRun.ToString("yyyy-MM-dd"),
                                Status = occStatus,
                                CreatedTransId = createdTransId,
                                Amount = rule.Amount,
                                TransType = rule.TransType,
                                CategoryName = rule.CategoryName,
                                ProcessedAt = DateTime.UtcNow.ToString("o")
                            });
                        }

                        const string updateRule = @"
                            UPDATE dbo.T_RecurringTransaction
                            SET LastRunDate = @LastRunDate,
                                NextRunDate = @NextRunDate,
                                IsActive = @IsActive,
                                UpdatedAt = SYSUTCDATETIME()
                            WHERE RecurringId = @RecurringId;";

                        using (var uCmd = new SqlCommand(updateRule, conn, tx))
                        {
                            uCmd.Parameters.Add("@LastRunDate", SqlDbType.Date).Value = currentRun;
                            uCmd.Parameters.Add("@NextRunDate", SqlDbType.Date).Value = nextRun;
                            uCmd.Parameters.Add("@IsActive", SqlDbType.Bit).Value = stillActive;
                            uCmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = rule.RecurringId;
                            await uCmd.ExecuteNonQueryAsync();
                        }

                        await tx.CommitAsync();
                        currentRun = nextRun;
                        if (!stillActive) break;
                    }
                    catch
                    {
                        await tx.RollbackAsync();
                        throw;
                    }
                }
            }

            return result;
        }

        public static DateTime ComputeNextRunDate(DateTime currentRun, string frequency, int intervalValue, int? preferredDayOfMonth)
        {
            int interval = Math.Max(1, intervalValue);
            return frequency switch
            {
                "Daily" => currentRun.AddDays(interval),
                "Weekly" => currentRun.AddDays(7 * interval),
                "Monthly" => AddMonthsClamped(currentRun, interval, preferredDayOfMonth ?? currentRun.Day),
                "Yearly" => AddMonthsClamped(currentRun, 12 * interval, preferredDayOfMonth ?? currentRun.Day),
                _ => currentRun.AddDays(interval)
            };
        }

        private static DateTime AddMonthsClamped(DateTime date, int months, int preferredDay)
        {
            var baseNext = new DateTime(date.Year, date.Month, 1).AddMonths(months);
            int maxDay = DateTime.DaysInMonth(baseNext.Year, baseNext.Month);
            int clampedDay = Math.Min(Math.Max(1, preferredDay), maxDay);
            return new DateTime(baseNext.Year, baseNext.Month, clampedDay);
        }

        private static void ValidateRequest(RecurringTransactionRequest req)
        {
            if (req == null) throw new ArgumentException("ข้อมูลรายการประจำไม่ถูกต้อง");
            if (string.IsNullOrWhiteSpace(req.Title)) throw new ArgumentException("กรุณาระบุชื่อรายการประจำ");
            if (req.Amount <= 0) throw new ArgumentException("จำนวนเงินต้องมากกว่า 0");
            if (req.CategoryId <= 0) throw new ArgumentException("กรุณาเลือกหมวดหมู่");
            if (req.TransType != "Expense" && req.TransType != "Income")
                throw new ArgumentException("ประเภทต้องเป็น Expense หรือ Income");
            if (req.Frequency is not ("Daily" or "Weekly" or "Monthly" or "Yearly" or "Custom"))
                throw new ArgumentException("ความถี่ไม่ถูกต้อง");
            if (req.IntervalValue < 1 || req.IntervalValue > 365)
                throw new ArgumentException("ช่วงห่างต้องอยู่ระหว่าง 1 ถึง 365");
            if (req.EndDate.HasValue && req.EndDate.Value.Date < req.StartDate.Date)
                throw new ArgumentException("วันสิ้นสุดต้องไม่น้อยกว่าวันเริ่มต้น");
        }

        private static void BindParams(SqlCommand cmd, int userId, RecurringTransactionRequest req, int? dayOfMonth, int? dayOfWeek, DateTime nextRunDate)
        {
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@Title", SqlDbType.NVarChar, 150).Value = req.Title.Trim();
            cmd.Parameters.Add("@TransType", SqlDbType.NVarChar, 20).Value = req.TransType;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@CategoryId", SqlDbType.Int).Value = req.CategoryId;
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "โอนเงิน" : req.PaymentMethod.Trim();
            cmd.Parameters.Add("@Frequency", SqlDbType.NVarChar, 20).Value = req.Frequency;
            cmd.Parameters.Add("@IntervalValue", SqlDbType.Int).Value = Math.Max(1, req.IntervalValue);
            cmd.Parameters.Add("@DayOfMonth", SqlDbType.Int).Value = (object?)dayOfMonth ?? DBNull.Value;
            cmd.Parameters.Add("@DayOfWeek", SqlDbType.Int).Value = (object?)dayOfWeek ?? DBNull.Value;
            cmd.Parameters.Add("@StartDate", SqlDbType.Date).Value = req.StartDate.Date;
            cmd.Parameters.Add("@EndDate", SqlDbType.Date).Value = req.EndDate.HasValue ? req.EndDate.Value.Date : DBNull.Value;
            cmd.Parameters.Add("@NextRunDate", SqlDbType.Date).Value = nextRunDate.Date;
            cmd.Parameters.Add("@AutoCreateTransaction", SqlDbType.Bit).Value = req.AutoCreateTransaction;
            cmd.Parameters.Add("@IsActive", SqlDbType.Bit).Value = req.IsActive;
            cmd.Parameters.Add("@Notes", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim();
        }

        private static async Task<RecurringTransactionDto?> GetByIdAsync(SqlConnection conn, int userId, int recurringId, SqlTransaction? tx = null)
        {
            const string sql = @"
                SELECT r.RecurringId, r.UserId, r.Title, r.TransType, r.Amount, r.CategoryId,
                       ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       r.PaymentMethod, r.Frequency, r.IntervalValue, r.DayOfMonth, r.DayOfWeek,
                       r.StartDate, r.EndDate, r.NextRunDate, r.LastRunDate,
                       r.AutoCreateTransaction, r.IsActive, r.Notes
                FROM dbo.T_RecurringTransaction r
                LEFT JOIN dbo.T_Category c ON r.CategoryId = c.CategoryID
                WHERE r.RecurringId = @RecurringId AND r.UserId = @UserId;";

            using var cmd = new SqlCommand(sql, conn, tx);
            cmd.Parameters.Add("@RecurringId", SqlDbType.Int).Value = recurringId;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            using var reader = await cmd.ExecuteReaderAsync();
            return await reader.ReadAsync() ? MapRule(reader) : null;
        }

        private static RecurringTransactionDto MapRule(SqlDataReader reader)
        {
            return new RecurringTransactionDto
            {
                RecurringId = reader.GetInt32(0),
                UserId = reader.GetInt32(1),
                Title = reader.GetString(2),
                TransType = reader.GetString(3),
                Amount = reader.GetDecimal(4),
                CategoryId = reader.GetInt32(5),
                CategoryName = reader.GetString(6),
                PaymentMethod = reader.GetString(7),
                Frequency = reader.GetString(8),
                IntervalValue = reader.GetInt32(9),
                DayOfMonth = reader.IsDBNull(10) ? null : reader.GetInt32(10),
                DayOfWeek = reader.IsDBNull(11) ? null : reader.GetInt32(11),
                StartDate = reader.GetDateTime(12).ToString("yyyy-MM-dd"),
                EndDate = reader.IsDBNull(13) ? null : reader.GetDateTime(13).ToString("yyyy-MM-dd"),
                NextRunDate = reader.GetDateTime(14).ToString("yyyy-MM-dd"),
                LastRunDate = reader.IsDBNull(15) ? null : reader.GetDateTime(15).ToString("yyyy-MM-dd"),
                AutoCreateTransaction = reader.GetBoolean(16),
                IsActive = reader.GetBoolean(17),
                Notes = reader.IsDBNull(18) ? null : reader.GetString(18)
            };
        }
    }
}
