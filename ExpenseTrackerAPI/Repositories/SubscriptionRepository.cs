using System;
using System.Collections.Generic;
using System.Data;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public class SubscriptionRepository : ISubscriptionRepository
    {
        private readonly string _connectionString;
        private static bool _schemaReady = false;
        private static readonly object _schemaLock = new();

        public SubscriptionRepository(IConfiguration configuration)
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
                IF OBJECT_ID('dbo.T_Subscription', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_Subscription (
                        SubscriptionId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        ServiceName NVARCHAR(150) NOT NULL,
                        CategoryId INT NOT NULL,
                        Amount DECIMAL(18,2) NOT NULL,
                        BillingCycle NVARCHAR(20) NOT NULL,
                        NextBillingDate DATE NOT NULL,
                        ReminderDaysBefore INT NOT NULL CONSTRAINT DF_Sub_Rem DEFAULT 3,
                        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Sub_Status DEFAULT N'Active',
                        AutoLogExpense BIT NOT NULL CONSTRAINT DF_Sub_Auto DEFAULT 0,
                        LastLoggedDate DATE NULL,
                        Notes NVARCHAR(500) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Sub_Created DEFAULT SYSUTCDATETIME(),
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Sub_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = 'IX_T_Subscription_User_Status'
                      AND object_id = OBJECT_ID('dbo.T_Subscription')
                )
                BEGIN
                    CREATE INDEX IX_T_Subscription_User_Status
                    ON dbo.T_Subscription (UserId, Status, NextBillingDate);
                END;";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_schemaLock)
            {
                _schemaReady = true;
            }
        }

        public async Task<SubscriptionOverviewDto> GetOverviewAsync(int userId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT s.SubscriptionId, s.UserId, s.ServiceName, s.CategoryId,
                       ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       s.Amount, s.BillingCycle, s.NextBillingDate, s.ReminderDaysBefore,
                       s.Status, s.AutoLogExpense, s.LastLoggedDate, s.Notes
                FROM dbo.T_Subscription s
                LEFT JOIN dbo.T_Category c ON s.CategoryId = c.CategoryID
                WHERE s.UserId = @UserId
                ORDER BY CASE s.Status WHEN N'Active' THEN 0 WHEN N'Paused' THEN 1 ELSE 2 END, s.NextBillingDate ASC;";

            var items = new List<SubscriptionDto>();
            using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    items.Add(MapDto(reader));
                }
            }

            decimal totalMonthly = 0m;
            decimal totalAnnual = 0m;
            var upcoming = new List<SubscriptionDto>();
            var today = DateTime.Today;

            foreach (var item in items)
            {
                if (item.Status == "Active")
                {
                    totalMonthly += item.MonthlyEquivalent;
                    totalAnnual += item.AnnualEquivalent;
                    if (DateTime.TryParse(item.NextBillingDate, out var nextDt))
                    {
                        var daysLeft = (nextDt.Date - today).TotalDays;
                        if (daysLeft >= 0 && daysLeft <= item.ReminderDaysBefore)
                        {
                            upcoming.Add(item);
                        }
                    }
                }
            }

            return new SubscriptionOverviewDto
            {
                Items = items,
                TotalMonthlyCost = Math.Round(totalMonthly, 2),
                TotalAnnualCost = Math.Round(totalAnnual, 2),
                UpcomingRenewals = upcoming
            };
        }

        public async Task<SubscriptionDto> CreateAsync(int userId, SubscriptionRequest req)
        {
            await EnsureSchemaAsync();
            ValidateRequest(req);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                INSERT INTO dbo.T_Subscription
                (UserId, ServiceName, CategoryId, Amount, BillingCycle, NextBillingDate, ReminderDaysBefore, Status, AutoLogExpense, Notes)
                OUTPUT INSERTED.SubscriptionId
                VALUES
                (@UserId, @ServiceName, @CategoryId, @Amount, @BillingCycle, @NextBillingDate, @ReminderDaysBefore, @Status, @AutoLogExpense, @Notes);";

            using var cmd = new SqlCommand(sql, conn);
            BindParams(cmd, userId, req);
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return (await GetByIdAsync(conn, userId, id))!;
        }

        public async Task<SubscriptionDto?> UpdateAsync(int userId, int id, SubscriptionRequest req)
        {
            await EnsureSchemaAsync();
            ValidateRequest(req);

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_Subscription
                SET ServiceName = @ServiceName,
                    CategoryId = @CategoryId,
                    Amount = @Amount,
                    BillingCycle = @BillingCycle,
                    NextBillingDate = @NextBillingDate,
                    ReminderDaysBefore = @ReminderDaysBefore,
                    Status = @Status,
                    AutoLogExpense = @AutoLogExpense,
                    Notes = @Notes,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE SubscriptionId = @Id AND UserId = @UserId;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
            BindParams(cmd, userId, req);
            var rows = await cmd.ExecuteNonQueryAsync();
            return rows > 0 ? await GetByIdAsync(conn, userId, id) : null;
        }

        public async Task<bool> SetStatusAsync(int userId, int id, string status)
        {
            await EnsureSchemaAsync();
            if (status is not ("Active" or "Paused" or "Cancelled"))
                throw new ArgumentException("สถานะต้องเป็น Active, Paused หรือ Cancelled");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_Subscription
                SET Status = @Status, UpdatedAt = SYSUTCDATETIME()
                WHERE SubscriptionId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@Status", SqlDbType.NVarChar, 20).Value = status;
            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        public async Task<bool> DeleteAsync(int userId, int id)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = "DELETE FROM dbo.T_Subscription WHERE SubscriptionId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        public async Task<int> ProcessDueAsync(int? userId, DateTime asOfDate)
        {
            await EnsureSchemaAsync();
            var cutoff = asOfDate.Date;
            int created = 0;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string dueSql = @"
                SELECT SubscriptionId, UserId, ServiceName, CategoryId, Amount, BillingCycle, NextBillingDate, LastLoggedDate
                FROM dbo.T_Subscription
                WHERE Status = N'Active'
                  AND AutoLogExpense = 1
                  AND NextBillingDate <= @Cutoff
                  AND (@UserId IS NULL OR UserId = @UserId);";

            var due = new List<(int Id, int Uid, string Name, int CatId, decimal Amount, string Cycle, DateTime NextDate, DateTime? LastLogged)>();
            using (var cmd = new SqlCommand(dueSql, conn))
            {
                cmd.Parameters.Add("@Cutoff", SqlDbType.Date).Value = cutoff;
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = (object?)userId ?? DBNull.Value;
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    due.Add((r.GetInt32(0), r.GetInt32(1), r.GetString(2), r.GetInt32(3), r.GetDecimal(4), r.GetString(5), r.GetDateTime(6).Date, r.IsDBNull(7) ? null : r.GetDateTime(7).Date));
                }
            }

            foreach (var sub in due)
            {
                var currentRun = sub.NextDate;
                int guard = 0;
                while (currentRun <= cutoff && guard < 12)
                {
                    guard++;
                    using var tx = conn.BeginTransaction();
                    try
                    {
                        bool alreadyLogged = sub.LastLogged.HasValue && sub.LastLogged.Value == currentRun;
                        if (!alreadyLogged)
                        {
                            const string insTx = @"
                                INSERT INTO dbo.T_Transaction (TransDate, Description, Amount, CategoryID, UserID, PaymentMethod)
                                VALUES (@TransDate, @Description, @Amount, @CategoryID, @UserID, N'โอนเงิน');";
                            using var tCmd = new SqlCommand(insTx, conn, tx);
                            tCmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = currentRun;
                            tCmd.Parameters.Add("@Description", SqlDbType.NVarChar, 250).Value = $"[ค่าสมาชิก] {sub.Name}";
                            tCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = sub.Amount;
                            tCmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = sub.CatId;
                            tCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = sub.Uid;
                            await tCmd.ExecuteNonQueryAsync();
                            created++;
                        }

                        int monthsToAdd = sub.Cycle == "Yearly" ? 12 : sub.Cycle == "Quarterly" ? 3 : 1;
                        var nextRun = currentRun.AddMonths(monthsToAdd);

                        const string updSub = @"
                            UPDATE dbo.T_Subscription
                            SET LastLoggedDate = @LastLoggedDate,
                                NextBillingDate = @NextBillingDate,
                                UpdatedAt = SYSUTCDATETIME()
                            WHERE SubscriptionId = @Id AND UserId = @UserId;";
                        using var uCmd = new SqlCommand(updSub, conn, tx);
                        uCmd.Parameters.Add("@LastLoggedDate", SqlDbType.Date).Value = currentRun;
                        uCmd.Parameters.Add("@NextBillingDate", SqlDbType.Date).Value = nextRun;
                        uCmd.Parameters.Add("@Id", SqlDbType.Int).Value = sub.Id;
                        uCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = sub.Uid;
                        await uCmd.ExecuteNonQueryAsync();

                        await tx.CommitAsync();
                        currentRun = nextRun;
                    }
                    catch
                    {
                        await tx.RollbackAsync();
                        throw;
                    }
                }
            }

            return created;
        }

        private static async Task<SubscriptionDto?> GetByIdAsync(SqlConnection conn, int userId, int id)
        {
            const string sql = @"
                SELECT s.SubscriptionId, s.UserId, s.ServiceName, s.CategoryId,
                       ISNULL(c.CategoryName, N'อื่นๆ') AS CategoryName,
                       s.Amount, s.BillingCycle, s.NextBillingDate, s.ReminderDaysBefore,
                       s.Status, s.AutoLogExpense, s.LastLoggedDate, s.Notes
                FROM dbo.T_Subscription s
                LEFT JOIN dbo.T_Category c ON s.CategoryId = c.CategoryID
                WHERE s.SubscriptionId = @Id AND s.UserId = @UserId;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            using var reader = await cmd.ExecuteReaderAsync();
            return await reader.ReadAsync() ? MapDto(reader) : null;
        }

        private static void ValidateRequest(SubscriptionRequest req)
        {
            if (req == null) throw new ArgumentException("ข้อมูลไม่ถูกต้อง");
            if (string.IsNullOrWhiteSpace(req.ServiceName)) throw new ArgumentException("กรุณาระบุชื่อบริการ");
            if (req.Amount <= 0) throw new ArgumentException("จำนวนเงินต้องมากกว่า 0");
            if (req.BillingCycle is not ("Monthly" or "Quarterly" or "Yearly"))
                throw new ArgumentException("รอบบิลต้องเป็น Monthly, Quarterly หรือ Yearly");
            if (req.ReminderDaysBefore < 0 || req.ReminderDaysBefore > 30)
                throw new ArgumentException("จำนวนวันแจ้งเตือนล่วงหน้าต้องอยู่ระหว่าง 0 ถึง 30 วัน");
            if (req.Status is not ("Active" or "Paused" or "Cancelled"))
                req.Status = "Active";
        }

        private static void BindParams(SqlCommand cmd, int userId, SubscriptionRequest req)
        {
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@ServiceName", SqlDbType.NVarChar, 150).Value = req.ServiceName.Trim();
            cmd.Parameters.Add("@CategoryId", SqlDbType.Int).Value = req.CategoryId > 0 ? req.CategoryId : 1;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@BillingCycle", SqlDbType.NVarChar, 20).Value = req.BillingCycle;
            cmd.Parameters.Add("@NextBillingDate", SqlDbType.Date).Value = (req.NextBillingDate == default ? DateTime.Today : req.NextBillingDate).Date;
            cmd.Parameters.Add("@ReminderDaysBefore", SqlDbType.Int).Value = req.ReminderDaysBefore;
            cmd.Parameters.Add("@Status", SqlDbType.NVarChar, 20).Value = req.Status;
            cmd.Parameters.Add("@AutoLogExpense", SqlDbType.Bit).Value = req.AutoLogExpense;
            cmd.Parameters.Add("@Notes", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim();
        }

        private static SubscriptionDto MapDto(SqlDataReader reader)
        {
            var amount = reader.GetDecimal(5);
            var cycle = reader.GetString(6);
            decimal monthly = cycle switch
            {
                "Yearly" => Math.Round(amount / 12m, 2),
                "Quarterly" => Math.Round(amount / 3m, 2),
                _ => amount
            };
            decimal annual = cycle switch
            {
                "Yearly" => amount,
                "Quarterly" => amount * 4m,
                _ => amount * 12m
            };

            return new SubscriptionDto
            {
                SubscriptionId = reader.GetInt32(0),
                UserId = reader.GetInt32(1),
                ServiceName = reader.GetString(2),
                CategoryId = reader.GetInt32(3),
                CategoryName = reader.GetString(4),
                Amount = amount,
                BillingCycle = cycle,
                NextBillingDate = reader.GetDateTime(7).ToString("yyyy-MM-dd"),
                ReminderDaysBefore = reader.GetInt32(8),
                Status = reader.GetString(9),
                AutoLogExpense = reader.GetBoolean(10),
                LastLoggedDate = reader.IsDBNull(11) ? null : reader.GetDateTime(11).ToString("yyyy-MM-dd"),
                Notes = reader.IsDBNull(12) ? null : reader.GetString(12),
                MonthlyEquivalent = monthly,
                AnnualEquivalent = annual
            };
        }
    }
}
