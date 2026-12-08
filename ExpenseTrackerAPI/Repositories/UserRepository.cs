using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;

namespace ExpenseTrackerAPI.Repositories
{
    public class UserRepository : IUserRepository
    {
        private readonly string _connectionString;

        public UserRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        public async Task<UserEntity?> GetByUsernameAsync(string username)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT UserID, Username, PasswordHash, CreatedAt
                FROM dbo.T_User
                WHERE Username = @Username;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Username", username);

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return new UserEntity
                {
                    UserID = reader.GetInt32(0),
                    Username = reader.GetString(1),
                    PasswordHash = reader.GetString(2),
                    CreatedAt = reader.GetDateTime(3)
                };
            }

            return null;
        }

        public async Task<UserEntity?> GetByIdAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT UserID, Username, PasswordHash, CreatedAt
                FROM dbo.T_User
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return new UserEntity
                {
                    UserID = reader.GetInt32(0),
                    Username = reader.GetString(1),
                    PasswordHash = reader.GetString(2),
                    CreatedAt = reader.GetDateTime(3)
                };
            }

            return null;
        }

        public async Task UpdatePasswordHashAsync(int userId, string passwordHash)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_User
                SET PasswordHash = @PasswordHash
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@PasswordHash", passwordHash);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task UpdateUsernameAsync(int userId, string username)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_User
                SET Username = @Username
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@Username", username);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<int> CreateUserAsync(string username, string passwordHash)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                INSERT INTO dbo.T_User (Username, PasswordHash)
                OUTPUT INSERTED.UserID
                VALUES (@Username, @PasswordHash);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Username", username);
            cmd.Parameters.AddWithValue("@PasswordHash", passwordHash);

            var result = await cmd.ExecuteScalarAsync();
            return Convert.ToInt32(result);
        }

        public async Task<string?> GetPromptPayIdAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT PromptPayId
                FROM dbo.T_User
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);

            var result = await cmd.ExecuteScalarAsync();
            return result == null || result == DBNull.Value ? null : result.ToString();
        }

        public async Task UpdatePromptPayIdAsync(int userId, string? promptPayId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_User
                SET PromptPayId = @PromptPayId
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@PromptPayId", (object?)promptPayId ?? DBNull.Value);

            await cmd.ExecuteNonQueryAsync();
        }
    }
}
