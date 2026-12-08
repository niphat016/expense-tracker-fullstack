using System;
using System.Collections.Generic;
using System.Data;
using System.Text.Json;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public class ReconciliationRepository : IReconciliationRepository
    {
        private readonly string _connectionString;
        private static bool _schemaReady = false;
        private static readonly object _schemaLock = new();

        private static readonly (string Name, string[] Aliases)[] AccountDefinitions =
        [
            ("กระเป๋าสตางค์", ["กระเป๋าสตางค์", "เงินสด"]),
            ("บัญชีธนาคาร", ["บัญชีธนาคาร", "โอนจ่าย", "โอนเงิน", "PromptPay"]),
            ("บัตรเครดิต", ["บัตรเครดิต"])
        ];

        public ReconciliationRepository(IConfiguration configuration)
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
                IF OBJECT_ID('dbo.T_Reconciliation', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_Reconciliation (
                        ReconciliationId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        AccountName NVARCHAR(80) NOT NULL,
                        PeriodDate DATE NOT NULL,
                        RecordedBalance DECIMAL(18,2) NOT NULL,
                        ActualBalance DECIMAL(18,2) NOT NULL,
                        Difference DECIMAL(18,2) NOT NULL,
                        Status NVARCHAR(30) NOT NULL,
                        AdjustmentTransId INT NULL,
                        CheckedTransactionIdsJson NVARCHAR(MAX) NULL,
                        Notes NVARCHAR(500) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Recon_Created DEFAULT SYSUTCDATETIME(),
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Recon_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = 'IX_T_Reconciliation_User_Created'
                      AND object_id = OBJECT_ID('dbo.T_Reconciliation')
                )
                BEGIN
                    CREATE INDEX IX_T_Reconciliation_User_Created
                    ON dbo.T_Reconciliation (UserId, CreatedAt DESC);
                END;";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_schemaLock)
            {
                _schemaReady = true;
            }
        }

        public async Task<ReconciliationOverviewDto> GetOverviewAsync(int userId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var history = new List<ReconciliationDto>();
            const string histSql = @"
                SELECT TOP 30 ReconciliationId, UserId, AccountName, PeriodDate, RecordedBalance, ActualBalance,
                       Difference, Status, AdjustmentTransId, CheckedTransactionIdsJson, Notes, CreatedAt
                FROM dbo.T_Reconciliation
                WHERE UserId = @UserId
                ORDER BY CreatedAt DESC, ReconciliationId DESC;";

            using (var cmd = new SqlCommand(histSql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    history.Add(MapDto(reader));
                }
            }

            var accounts = new List<AccountRecordedSummaryDto>();
            foreach (var def in AccountDefinitions)
            {
                var (bal, cnt) = await ComputeRecordedBalanceAsync(conn, null, userId, def.Name, DateTime.Today);
                var last = history.Find(h => h.AccountName == def.Name);
                accounts.Add(new AccountRecordedSummaryDto
                {
                    AccountName = def.Name,
                    RecordedBalance = bal,
                    TransactionCount = cnt,
                    LastReconciledDate = last?.PeriodDate,
                    LastStatus = last?.Status
                });
            }

            return new ReconciliationOverviewDto
            {
                Accounts = accounts,
                History = history
            };
        }

        public async Task<ReconciliationDto> CreateAsync(int userId, CreateReconciliationRequest req)
        {
            await EnsureSchemaAsync();
            if (req == null || string.IsNullOrWhiteSpace(req.AccountName))
                throw new ArgumentException("กรุณาเลือกบัญชีที่ต้องการกระทบยอด");

            var accountName = req.AccountName.Trim();
            var periodDate = req.PeriodDate == default ? DateTime.Today : req.PeriodDate.Date;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            try
            {
                var (recorded, _) = await ComputeRecordedBalanceAsync(conn, tx, userId, accountName, periodDate);
                var difference = req.ActualBalance - recorded;
                int? adjustmentTransId = null;
                string status = difference == 0m ? "Matched" : "Unresolved";

                if (req.CreateAdjustmentTransaction && difference != 0m)
                {
                    var transType = difference > 0m ? "INCOME" : "EXPENSE";
                    var absAmount = Math.Abs(difference);

                    const string catSql = @"
                        SELECT TOP 1 CategoryID FROM dbo.T_Category
                        WHERE TransType = @TransType
                        ORDER BY CategoryID ASC;";
                    int categoryId = 1;
                    using (var catCmd = new SqlCommand(catSql, conn, tx))
                    {
                        catCmd.Parameters.Add("@TransType", SqlDbType.NVarChar, 20).Value = transType;
                        var catObj = await catCmd.ExecuteScalarAsync();
                        if (catObj != null && catObj != DBNull.Value)
                        {
                            categoryId = Convert.ToInt32(catObj);
                        }
                    }

                    const string adjSql = @"
                        INSERT INTO dbo.T_Transaction
                        (TransDate, Description, Amount, CategoryID, UserID, PaymentMethod)
                        OUTPUT INSERTED.TransID
                        VALUES
                        (@TransDate, @Description, @Amount, @CategoryID, @UserID, @PaymentMethod);";

                    using var adjCmd = new SqlCommand(adjSql, conn, tx);
                    adjCmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = periodDate;
                    adjCmd.Parameters.Add("@Description", SqlDbType.NVarChar, 250).Value = $"[ปรับยอดกระทบยอด] {accountName}";
                    adjCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = absAmount;
                    adjCmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = categoryId;
                    adjCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                    adjCmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = accountName;
                    adjustmentTransId = Convert.ToInt32(await adjCmd.ExecuteScalarAsync());
                    status = "Adjusted";
                }

                var checkedJson = req.CheckedTransactionIds != null
                    ? JsonSerializer.Serialize(req.CheckedTransactionIds)
                    : null;

                const string insSql = @"
                    INSERT INTO dbo.T_Reconciliation
                    (UserId, AccountName, PeriodDate, RecordedBalance, ActualBalance, Difference, Status, AdjustmentTransId, CheckedTransactionIdsJson, Notes)
                    OUTPUT INSERTED.ReconciliationId
                    VALUES
                    (@UserId, @AccountName, @PeriodDate, @RecordedBalance, @ActualBalance, @Difference, @Status, @AdjustmentTransId, @CheckedTransactionIdsJson, @Notes);";

                int newId;
                using (var insCmd = new SqlCommand(insSql, conn, tx))
                {
                    insCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                    insCmd.Parameters.Add("@AccountName", SqlDbType.NVarChar, 80).Value = accountName;
                    insCmd.Parameters.Add("@PeriodDate", SqlDbType.Date).Value = periodDate;
                    insCmd.Parameters.Add("@RecordedBalance", SqlDbType.Decimal).Value = recorded;
                    insCmd.Parameters.Add("@ActualBalance", SqlDbType.Decimal).Value = req.ActualBalance;
                    insCmd.Parameters.Add("@Difference", SqlDbType.Decimal).Value = difference;
                    insCmd.Parameters.Add("@Status", SqlDbType.NVarChar, 30).Value = status;
                    insCmd.Parameters.Add("@AdjustmentTransId", SqlDbType.Int).Value = (object?)adjustmentTransId ?? DBNull.Value;
                    insCmd.Parameters.Add("@CheckedTransactionIdsJson", SqlDbType.NVarChar, -1).Value = (object?)checkedJson ?? DBNull.Value;
                    insCmd.Parameters.Add("@Notes", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim();
                    newId = Convert.ToInt32(await insCmd.ExecuteScalarAsync());
                }

                await tx.CommitAsync();

                const string getSql = @"
                    SELECT ReconciliationId, UserId, AccountName, PeriodDate, RecordedBalance, ActualBalance,
                           Difference, Status, AdjustmentTransId, CheckedTransactionIdsJson, Notes, CreatedAt
                    FROM dbo.T_Reconciliation
                    WHERE ReconciliationId = @Id AND UserId = @UserId;";
                using var gCmd = new SqlCommand(getSql, conn);
                gCmd.Parameters.Add("@Id", SqlDbType.Int).Value = newId;
                gCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                using var reader = await gCmd.ExecuteReaderAsync();
                await reader.ReadAsync();
                return MapDto(reader);
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }
        }

        public async Task<bool> ReopenAsync(int userId, int reconciliationId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_Reconciliation
                SET Status = N'Unresolved', UpdatedAt = SYSUTCDATETIME()
                WHERE ReconciliationId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Id", SqlDbType.Int).Value = reconciliationId;
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        private static async Task<(decimal Balance, int Count)> ComputeRecordedBalanceAsync(
            SqlConnection conn, SqlTransaction? tx, int userId, string accountName, DateTime upToDate)
        {
            var aliases = Array.Find(AccountDefinitions, a => a.Name == accountName).Aliases ?? [accountName];
            var paramNames = new List<string>();
            for (int i = 0; i < aliases.Length; i++) paramNames.Add($"@p{i}");

            var sql = $@"
                SELECT
                    ISNULL(SUM(CASE WHEN c.TransType = N'INCOME' THEN t.Amount ELSE -t.Amount END), 0) AS Bal,
                    COUNT(1) AS Cnt
                FROM dbo.T_Transaction t
                INNER JOIN dbo.T_Category c ON t.CategoryID = c.CategoryID
                WHERE t.UserID = @UserId
                  AND ISNULL(t.IsDeleted, 0) = 0
                  AND t.TransDate <= @UpToDate
                  AND ISNULL(t.PaymentMethod, N'เงินสด') IN ({string.Join(", ", paramNames)});";

            using var cmd = new SqlCommand(sql, conn, tx);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@UpToDate", SqlDbType.Date).Value = upToDate.Date;
            for (int i = 0; i < aliases.Length; i++)
            {
                cmd.Parameters.Add($"@p{i}", SqlDbType.NVarChar, 50).Value = aliases[i];
            }

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return (reader.GetDecimal(0), reader.GetInt32(1));
            }
            return (0m, 0);
        }

        private static ReconciliationDto MapDto(SqlDataReader reader)
        {
            return new ReconciliationDto
            {
                ReconciliationId = reader.GetInt32(0),
                UserId = reader.GetInt32(1),
                AccountName = reader.GetString(2),
                PeriodDate = reader.GetDateTime(3).ToString("yyyy-MM-dd"),
                RecordedBalance = reader.GetDecimal(4),
                ActualBalance = reader.GetDecimal(5),
                Difference = reader.GetDecimal(6),
                Status = reader.GetString(7),
                AdjustmentTransId = reader.IsDBNull(8) ? null : reader.GetInt32(8),
                CheckedTransactionIdsJson = reader.IsDBNull(9) ? null : reader.GetString(9),
                Notes = reader.IsDBNull(10) ? null : reader.GetString(10),
                CreatedAt = reader.GetDateTime(11).ToString("o")
            };
        }
    }
}
