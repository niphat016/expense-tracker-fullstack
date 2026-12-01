using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;

namespace ExpenseTrackerAPI.Repositories
{
    public class BudgetRepository : IBudgetRepository
    {
        private readonly string _connectionString;
        private static volatile bool _tableEnsured;

        public BudgetRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        private static async Task EnsureTableExistsAsync(SqlConnection conn)
        {
            if (_tableEnsured) return;

            const string ensureSql = @"
                IF OBJECT_ID(N'dbo.T_Budget', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_Budget (
                        BudgetId     INT IDENTITY(1,1) PRIMARY KEY,
                        UserId       INT NOT NULL,
                        CategoryId   INT NOT NULL,
                        MonthlyLimit DECIMAL(12, 2) NOT NULL,
                        UpdatedAt    DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT UQ_Budget_User_Category UNIQUE (UserId, CategoryId),
                        CONSTRAINT FK_Budget_User FOREIGN KEY (UserId) REFERENCES dbo.T_User(UserID),
                        CONSTRAINT FK_Budget_Category FOREIGN KEY (CategoryId) REFERENCES dbo.T_Category(CategoryID)
                    );
                END";

            using var cmd = new SqlCommand(ensureSql, conn);
            await cmd.ExecuteNonQueryAsync();
            _tableEnsured = true;
        }

        public async Task<List<BudgetDto>> GetByUserIdAsync(int userId)
        {
            var list = new List<BudgetDto>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTableExistsAsync(conn);

            const string sql = @"
                SELECT b.BudgetId, b.CategoryId, c.CategoryName, c.TransType, b.MonthlyLimit
                FROM dbo.T_Budget b
                INNER JOIN dbo.T_Category c ON b.CategoryId = c.CategoryID
                WHERE b.UserId = @UserId
                ORDER BY c.CategoryID ASC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new BudgetDto
                {
                    BudgetId = reader.GetInt32(0),
                    CategoryId = reader.GetInt32(1),
                    CategoryName = reader.GetString(2),
                    TransType = reader.GetString(3),
                    MonthlyLimit = reader.GetDecimal(4)
                });
            }

            return list;
        }

        public async Task UpsertOrDeleteAsync(int userId, int categoryId, decimal monthlyLimit)
        {
            await UpsertOrDeleteBatchAsync(userId, [new BudgetUpsertRequest { CategoryId = categoryId, MonthlyLimit = monthlyLimit }]);
        }

        public async Task UpsertOrDeleteBatchAsync(int userId, IEnumerable<BudgetUpsertRequest> items)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTableExistsAsync(conn);

            foreach (var item in items)
            {
                if (item.CategoryId <= 0) continue;

                if (item.MonthlyLimit <= 0)
                {
                    const string deleteSql = @"
                        DELETE FROM dbo.T_Budget
                        WHERE UserId = @UserId AND CategoryId = @CategoryId;";

                    using var deleteCmd = new SqlCommand(deleteSql, conn);
                    deleteCmd.Parameters.AddWithValue("@UserId", userId);
                    deleteCmd.Parameters.AddWithValue("@CategoryId", item.CategoryId);
                    await deleteCmd.ExecuteNonQueryAsync();
                    continue;
                }

                const string upsertSql = @"
                    IF EXISTS (SELECT 1 FROM dbo.T_Budget WHERE UserId = @UserId AND CategoryId = @CategoryId)
                    BEGIN
                        UPDATE dbo.T_Budget
                        SET MonthlyLimit = @MonthlyLimit,
                            UpdatedAt = GETDATE()
                        WHERE UserId = @UserId AND CategoryId = @CategoryId;
                    END
                    ELSE
                    BEGIN
                        INSERT INTO dbo.T_Budget (UserId, CategoryId, MonthlyLimit, UpdatedAt)
                        VALUES (@UserId, @CategoryId, @MonthlyLimit, GETDATE());
                    END";

                using var upsertCmd = new SqlCommand(upsertSql, conn);
                upsertCmd.Parameters.AddWithValue("@UserId", userId);
                upsertCmd.Parameters.AddWithValue("@CategoryId", item.CategoryId);
                upsertCmd.Parameters.AddWithValue("@MonthlyLimit", item.MonthlyLimit);
                await upsertCmd.ExecuteNonQueryAsync();
            }
        }
    }
}
