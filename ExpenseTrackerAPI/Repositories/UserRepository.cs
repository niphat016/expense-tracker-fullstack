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
                SELECT UserID, Username, PasswordHash, CreatedAt,
                       CASE WHEN COL_LENGTH('dbo.T_User', 'AvatarUrl') IS NOT NULL THEN AvatarUrl ELSE NULL END AS AvatarUrl,
                       CASE WHEN COL_LENGTH('dbo.T_User', 'DisplayName') IS NOT NULL THEN DisplayName ELSE NULL END AS DisplayName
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
                    CreatedAt = reader.GetDateTime(3),
                    AvatarUrl = reader.IsDBNull(4) ? null : reader.GetString(4),
                    DisplayName = reader.IsDBNull(5) ? null : reader.GetString(5)
                };
            }

            return null;
        }

        public async Task<List<(int UserID, string Username)>> GetAllUsersBasicAsync()
        {
            var list = new List<(int UserID, string Username)>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"SELECT UserID, Username FROM dbo.T_User ORDER BY UserID;";
            using var cmd = new SqlCommand(sql, conn);
            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add((reader.GetInt32(0), reader.GetString(1)));
            }
            return list;
        }

        public async Task<UserEntity?> GetByIdAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT UserID, Username, PasswordHash, CreatedAt,
                       CASE WHEN COL_LENGTH('dbo.T_User', 'AvatarUrl') IS NOT NULL THEN AvatarUrl ELSE NULL END AS AvatarUrl,
                       CASE WHEN COL_LENGTH('dbo.T_User', 'DisplayName') IS NOT NULL THEN DisplayName ELSE NULL END AS DisplayName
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
                    CreatedAt = reader.GetDateTime(3),
                    AvatarUrl = reader.IsDBNull(4) ? null : reader.GetString(4),
                    DisplayName = reader.IsDBNull(5) ? null : reader.GetString(5)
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

        public async Task UpdateProfileAsync(int userId, string? displayName, string? avatarUrl, bool updateAvatar)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string ensureCol = @"
                IF COL_LENGTH('dbo.T_User', 'AvatarUrl') IS NULL
                    ALTER TABLE dbo.T_User ADD AvatarUrl NVARCHAR(MAX) NULL;
                IF COL_LENGTH('dbo.T_User', 'DisplayName') IS NULL
                    ALTER TABLE dbo.T_User ADD DisplayName NVARCHAR(100) NULL;";
            using (var ensureCmd = new SqlCommand(ensureCol, conn))
            {
                await ensureCmd.ExecuteNonQueryAsync();
            }

            const string sql = @"
                UPDATE dbo.T_User
                SET DisplayName = @DisplayName,
                    AvatarUrl = CASE WHEN @UpdateAvatar = 1 THEN @AvatarUrl ELSE AvatarUrl END
                WHERE UserID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@DisplayName", string.IsNullOrWhiteSpace(displayName) ? DBNull.Value : displayName.Trim());
            cmd.Parameters.AddWithValue("@UpdateAvatar", updateAvatar ? 1 : 0);
            cmd.Parameters.AddWithValue("@AvatarUrl", (object?)avatarUrl ?? DBNull.Value);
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
