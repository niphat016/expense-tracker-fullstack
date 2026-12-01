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
                        BudgetID     INT IDENTITY(1,1) PRIMARY KEY,
                        UserID       INT NOT NULL,
                        CategoryID   INT NOT NULL,
                        MonthlyLimit DECIMAL(12, 2) NOT NULL,
                        UpdatedDate  DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT UQ_Budget_User_Category UNIQUE (UserID, CategoryID),
                        CONSTRAINT FK_Budget_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID),
                        CONSTRAINT FK_Budget_Category FOREIGN KEY (CategoryID) REFERENCES dbo.T_Category(CategoryID)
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
                SELECT b.BudgetID, b.CategoryID, c.CategoryName, c.TransType, b.MonthlyLimit
                FROM dbo.T_Budget b
                INNER JOIN dbo.T_Category c ON b.CategoryID = c.CategoryID
                WHERE b.UserID = @UserID
                ORDER BY c.CategoryID ASC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);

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
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTableExistsAsync(conn);

            if (monthlyLimit <= 0)
            {
                const string deleteSql = @"
                    DELETE FROM dbo.T_Budget
                    WHERE UserID = @UserID AND CategoryID = @CategoryID;";

                using var deleteCmd = new SqlCommand(deleteSql, conn);
                deleteCmd.Parameters.AddWithValue("@UserID", userId);
                deleteCmd.Parameters.AddWithValue("@CategoryID", categoryId);
                await deleteCmd.ExecuteNonQueryAsync();
                return;
            }

            const string upsertSql = @"
                IF EXISTS (SELECT 1 FROM dbo.T_Budget WHERE UserID = @UserID AND CategoryID = @CategoryID)
                BEGIN
                    UPDATE dbo.T_Budget
                    SET MonthlyLimit = @MonthlyLimit,
                        UpdatedDate = GETDATE()
                    WHERE UserID = @UserID AND CategoryID = @CategoryID;
                END
                ELSE
                BEGIN
                    INSERT INTO dbo.T_Budget (UserID, CategoryID, MonthlyLimit, UpdatedDate)
                    VALUES (@UserID, @CategoryID, @MonthlyLimit, GETDATE());
                END";

            using var upsertCmd = new SqlCommand(upsertSql, conn);
            upsertCmd.Parameters.AddWithValue("@UserID", userId);
            upsertCmd.Parameters.AddWithValue("@CategoryID", categoryId);
            upsertCmd.Parameters.AddWithValue("@MonthlyLimit", monthlyLimit);
            await upsertCmd.ExecuteNonQueryAsync();
        }
    }
}
