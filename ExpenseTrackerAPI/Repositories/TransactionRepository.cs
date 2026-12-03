using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using System.Data;

namespace ExpenseTrackerAPI.Repositories
{
    public class TransactionRepository : ITransactionRepository
    {
        private readonly string _connectionString;
        private static volatile bool _trashSchemaEnsured;

        public TransactionRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        private static async Task EnsureTrashSchemaAsync(SqlConnection conn)
        {
            if (_trashSchemaEnsured) return;

            const string sql = @"
                IF COL_LENGTH('dbo.T_Transaction', 'IsDeleted') IS NULL
                BEGIN
                    ALTER TABLE dbo.T_Transaction ADD IsDeleted BIT NOT NULL CONSTRAINT DF_T_Transaction_IsDeleted DEFAULT 0;
                END
                IF COL_LENGTH('dbo.T_Transaction', 'DeletedAt') IS NULL
                BEGIN
                    ALTER TABLE dbo.T_Transaction ADD DeletedAt DATETIME NULL;
                END";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();
            _trashSchemaEnsured = true;
        }

        public async Task<List<TransactionDto>> GetAllAsync(int userId, int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate)
        {
            var list = new List<TransactionDto>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            const string sql = @"
                SELECT t.TransID, t.TransDate, c.TransType, c.CategoryName, t.Description, t.Amount,
                       t.CategoryID, t.PaymentMethod, t.ImageUrl, t.SlipUrl
                FROM dbo.T_Transaction t
                INNER JOIN dbo.T_Category c ON t.CategoryID = c.CategoryID
                WHERE t.UserID = @UserID
                  AND ISNULL(t.IsDeleted, 0) = 0
                  AND (@CategoryID IS NULL OR t.CategoryID = @CategoryID)
                  AND (@Search IS NULL OR t.Description LIKE N'%' + @Search + N'%' OR c.CategoryName LIKE N'%' + @Search + N'%')
                  AND (@PaymentMethod IS NULL OR t.PaymentMethod = @PaymentMethod)
                  AND (@StartDate IS NULL OR t.TransDate >= @StartDate)
                  AND (@EndDate IS NULL OR t.TransDate <= @EndDate)
                ORDER BY t.TransDate DESC, t.TransID DESC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = (object?)categoryId ?? DBNull.Value;
            cmd.Parameters.Add("@Search", SqlDbType.NVarChar, 100).Value = string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim();
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(paymentMethod) ? DBNull.Value : paymentMethod.Trim();
            cmd.Parameters.Add("@StartDate", SqlDbType.Date).Value = (object?)startDate ?? DBNull.Value;
            cmd.Parameters.Add("@EndDate", SqlDbType.Date).Value = (object?)endDate ?? DBNull.Value;

            using var reader = await cmd.ExecuteReaderAsync();
            var columns = GetColumnNames(reader);

            while (await reader.ReadAsync())
            {
                list.Add(new TransactionDto
                {
                    TransID = reader.GetInt32(reader.GetOrdinal("TransID")),
                    TransDate = reader.GetDateTime(reader.GetOrdinal("TransDate")).ToString("yyyy-MM-dd"),
                    TransType = reader.GetString(reader.GetOrdinal("TransType")),
                    CategoryName = reader.GetString(reader.GetOrdinal("CategoryName")),
                    Description = TryGetNullableString(reader, columns, "Description") ?? "",
                    Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                    CategoryID = reader.GetInt32(reader.GetOrdinal("CategoryID")),
                    PaymentMethod = TryGetNullableString(reader, columns, "PaymentMethod") ?? "เงินสด",
                    ImageUrl = TryGetNullableString(reader, columns, "ImageUrl"),
                    SlipUrl = TryGetNullableString(reader, columns, "SlipUrl")
                });
            }
            return list;
        }

        public async Task AddAsync(int userId, TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_AddTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = req.TransDate;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = req.CategoryID;
            cmd.Parameters.Add("@Description", SqlDbType.NVarChar, 255).Value = (object?)req.Description ?? DBNull.Value;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod.Trim();
            cmd.Parameters.Add("@ImageUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.ImageUrl) ? DBNull.Value : req.ImageUrl.Trim();
            cmd.Parameters.Add("@SlipUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.SlipUrl) ? DBNull.Value : req.SlipUrl.Trim();

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task UpdateAsync(int userId, int id, TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_UpdateTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = req.TransDate;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = req.CategoryID;
            cmd.Parameters.Add("@Description", SqlDbType.NVarChar, 255).Value = (object?)req.Description ?? DBNull.Value;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod.Trim();
            cmd.Parameters.Add("@ImageUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.ImageUrl) ? DBNull.Value : req.ImageUrl.Trim();
            cmd.Parameters.Add("@SlipUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.SlipUrl) ? DBNull.Value : req.SlipUrl.Trim();

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task DeleteAsync(int userId, int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            const string sql = @"
                UPDATE dbo.T_Transaction
                SET IsDeleted = 1,
                    DeletedAt = @DeletedAt
                WHERE TransID = @TransID
                  AND UserID = @UserID
                  AND ISNULL(IsDeleted, 0) = 0;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@DeletedAt", SqlDbType.DateTime).Value = DateTime.UtcNow;
            cmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<TransactionSummaryDto> GetSummaryAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            const string sql = @"
                SELECT
                    ISNULL(SUM(CASE WHEN c.TransType = N'INCOME' THEN t.Amount ELSE 0 END), 0) AS TotalIncome,
                    ISNULL(SUM(CASE WHEN c.TransType = N'EXPENSE' THEN t.Amount ELSE 0 END), 0) AS TotalExpense
                FROM dbo.T_Transaction t
                INNER JOIN dbo.T_Category c ON t.CategoryID = c.CategoryID
                WHERE t.UserID = @UserID
                  AND ISNULL(t.IsDeleted, 0) = 0;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                var income = reader.GetDecimal(0);
                var expense = reader.GetDecimal(1);
                return new TransactionSummaryDto
                {
                    TotalIncome = income,
                    TotalExpense = expense,
                    NetBalance = income - expense
                };
            }
            return new TransactionSummaryDto();
        }

        public async Task<List<TrashTransactionDto>> GetTrashAsync(int userId)
        {
            var list = new List<TrashTransactionDto>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            var nowUtc = DateTime.UtcNow;
            var cutoffTime = nowUtc.AddHours(-1);

            const string sql = @"
                SELECT t.TransID, t.TransDate, c.TransType, c.CategoryName, t.Description, t.Amount,
                       t.CategoryID, t.PaymentMethod, t.ImageUrl, t.SlipUrl, t.DeletedAt
                FROM dbo.T_Transaction t
                INNER JOIN dbo.T_Category c ON t.CategoryID = c.CategoryID
                WHERE t.UserID = @UserID
                  AND t.IsDeleted = 1
                  AND t.DeletedAt > @CutoffTime
                ORDER BY t.DeletedAt DESC, t.TransID DESC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@CutoffTime", SqlDbType.DateTime).Value = cutoffTime;

            using var reader = await cmd.ExecuteReaderAsync();
            var columns = GetColumnNames(reader);

            while (await reader.ReadAsync())
            {
                var deletedAtRaw = reader.GetDateTime(reader.GetOrdinal("DeletedAt"));
                var deletedAtUtc = DateTime.SpecifyKind(deletedAtRaw, DateTimeKind.Utc);
                var remainingSec = Math.Clamp((int)Math.Ceiling((deletedAtUtc.AddHours(1) - nowUtc).TotalSeconds), 0, 3600);
                var remainingMin = Math.Clamp((int)Math.Ceiling(remainingSec / 60.0), 1, 60);

                list.Add(new TrashTransactionDto
                {
                    TransID = reader.GetInt32(reader.GetOrdinal("TransID")),
                    TransDate = reader.GetDateTime(reader.GetOrdinal("TransDate")).ToString("yyyy-MM-dd"),
                    TransType = reader.GetString(reader.GetOrdinal("TransType")),
                    CategoryName = reader.GetString(reader.GetOrdinal("CategoryName")),
                    Description = TryGetNullableString(reader, columns, "Description") ?? "",
                    Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                    CategoryID = reader.GetInt32(reader.GetOrdinal("CategoryID")),
                    PaymentMethod = TryGetNullableString(reader, columns, "PaymentMethod") ?? "เงินสด",
                    ImageUrl = TryGetNullableString(reader, columns, "ImageUrl"),
                    SlipUrl = TryGetNullableString(reader, columns, "SlipUrl"),
                    DeletedAt = deletedAtUtc.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"),
                    RemainingSeconds = remainingSec,
                    RemainingMinutes = remainingMin
                });
            }

            return list;
        }

        public async Task<bool> RestoreAsync(int userId, int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            const string sql = @"
                UPDATE dbo.T_Transaction
                SET IsDeleted = 0,
                    DeletedAt = NULL
                WHERE TransID = @TransID
                  AND UserID = @UserID
                  AND IsDeleted = 1;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;

            return await cmd.ExecuteNonQueryAsync() > 0;
        }

        public async Task<(bool Deleted, string? ImageUrl, string? SlipUrl)> PermanentDeleteAsync(int userId, int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            string? imageUrl = null;
            string? slipUrl = null;

            const string selectSql = @"
                SELECT ImageUrl, SlipUrl
                FROM dbo.T_Transaction
                WHERE TransID = @TransID AND UserID = @UserID;";

            using (var selectCmd = new SqlCommand(selectSql, conn))
            {
                selectCmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
                selectCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await selectCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    return (false, null, null);
                }
                imageUrl = reader.IsDBNull(0) ? null : reader.GetString(0);
                slipUrl = reader.IsDBNull(1) ? null : reader.GetString(1);
            }

            const string deleteSql = @"
                DELETE FROM dbo.T_Transaction
                WHERE TransID = @TransID AND UserID = @UserID;";

            using var deleteCmd = new SqlCommand(deleteSql, conn);
            deleteCmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            deleteCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            var rows = await deleteCmd.ExecuteNonQueryAsync();
            return (rows > 0, imageUrl, slipUrl);
        }

        public async Task<List<(string? ImageUrl, string? SlipUrl)>> CleanupExpiredTrashAsync()
        {
            var files = new List<(string? ImageUrl, string? SlipUrl)>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTrashSchemaAsync(conn);

            var cutoffTime = DateTime.UtcNow.AddHours(-1);

            const string selectSql = @"
                SELECT ImageUrl, SlipUrl
                FROM dbo.T_Transaction
                WHERE IsDeleted = 1
                  AND DeletedAt <= @CutoffTime;";

            using (var selectCmd = new SqlCommand(selectSql, conn))
            {
                selectCmd.Parameters.Add("@CutoffTime", SqlDbType.DateTime).Value = cutoffTime;
                using var reader = await selectCmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    var img = reader.IsDBNull(0) ? null : reader.GetString(0);
                    var slip = reader.IsDBNull(1) ? null : reader.GetString(1);
                    if (!string.IsNullOrWhiteSpace(img) || !string.IsNullOrWhiteSpace(slip))
                    {
                        files.Add((img, slip));
                    }
                }
            }

            const string deleteSql = @"
                DELETE FROM dbo.T_Transaction
                WHERE IsDeleted = 1
                  AND DeletedAt <= @CutoffTime;";

            using var deleteCmd = new SqlCommand(deleteSql, conn);
            deleteCmd.Parameters.Add("@CutoffTime", SqlDbType.DateTime).Value = cutoffTime;
            await deleteCmd.ExecuteNonQueryAsync();
            return files;
        }

        private static HashSet<string> GetColumnNames(SqlDataReader reader)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < reader.FieldCount; i++)
            {
                set.Add(reader.GetName(i));
            }
            return set;
        }

        private static string? TryGetNullableString(SqlDataReader reader, HashSet<string> columns, string columnName)
        {
            if (!columns.Contains(columnName)) return null;
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
        }
    }
}
