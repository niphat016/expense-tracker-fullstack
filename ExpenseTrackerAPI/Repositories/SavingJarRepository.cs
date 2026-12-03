using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using System.Data;

namespace ExpenseTrackerAPI.Repositories
{
    public class SavingJarRepository : ISavingJarRepository
    {
        private readonly string _connectionString;
        private static volatile bool _tablesEnsured;

        public SavingJarRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        private static async Task EnsureTablesAsync(SqlConnection conn)
        {
            if (_tablesEnsured) return;

            const string sql = @"
                IF OBJECT_ID(N'dbo.T_SavingJar', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SavingJar (
                        JarID         INT IDENTITY(1,1) PRIMARY KEY,
                        UserID        INT NOT NULL,
                        PartnerUserID INT NULL,
                        Title         NVARCHAR(150) NOT NULL,
                        TargetAmount  DECIMAL(12, 2) NOT NULL,
                        CurrentAmount DECIMAL(12, 2) NOT NULL DEFAULT 0,
                        Icon          NVARCHAR(50) NOT NULL DEFAULT N'piggy-bank',
                        CreatedAt     DATETIME NOT NULL DEFAULT GETUTCDATE(),
                        CONSTRAINT FK_SavingJar_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID),
                        CONSTRAINT FK_SavingJar_Partner FOREIGN KEY (PartnerUserID) REFERENCES dbo.T_User(UserID)
                    );
                END

                IF OBJECT_ID(N'dbo.T_SavingJarLog', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SavingJarLog (
                        LogID     INT IDENTITY(1,1) PRIMARY KEY,
                        JarID     INT NOT NULL,
                        UserID    INT NOT NULL,
                        Amount    DECIMAL(12, 2) NOT NULL,
                        CreatedAt DATETIME NOT NULL DEFAULT GETUTCDATE(),
                        CONSTRAINT FK_SavingJarLog_Jar FOREIGN KEY (JarID) REFERENCES dbo.T_SavingJar(JarID),
                        CONSTRAINT FK_SavingJarLog_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID)
                    );
                END";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();
            _tablesEnsured = true;
        }

        public async Task<List<SavingJarDto>> GetAllAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            var jars = new List<SavingJarDto>();
            const string jarSql = @"
                SELECT JarID, UserID, PartnerUserID, Title, TargetAmount, CurrentAmount, Icon
                FROM dbo.T_SavingJar
                WHERE UserID = @UserID OR PartnerUserID = @UserID
                ORDER BY JarID DESC;";

            using (var cmd = new SqlCommand(jarSql, conn))
            {
                cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    jars.Add(new SavingJarDto
                    {
                        JarId = reader.GetInt32(0),
                        UserId = reader.GetInt32(1),
                        PartnerUserId = reader.IsDBNull(2) ? null : reader.GetInt32(2),
                        Title = reader.GetString(3),
                        TargetAmount = reader.GetDecimal(4),
                        CurrentAmount = reader.GetDecimal(5),
                        Icon = reader.GetString(6)
                    });
                }
            }

            if (jars.Count == 0) return jars;

            const string logSql = @"
                SELECT l.LogID, l.JarID, l.UserID, u.Username, l.Amount, l.CreatedAt
                FROM dbo.T_SavingJarLog l
                INNER JOIN dbo.T_User u ON l.UserID = u.UserID
                INNER JOIN dbo.T_SavingJar j ON l.JarID = j.JarID
                WHERE j.UserID = @UserID OR j.PartnerUserID = @UserID
                ORDER BY l.LogID DESC;";

            var logsByJar = new Dictionary<int, List<SavingJarLogDto>>();
            using (var logCmd = new SqlCommand(logSql, conn))
            {
                logCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await logCmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    var jarId = reader.GetInt32(1);
                    if (!logsByJar.TryGetValue(jarId, out var list))
                    {
                        list = [];
                        logsByJar[jarId] = list;
                    }
                    if (list.Count >= 8) continue;

                    var createdUtc = DateTime.SpecifyKind(reader.GetDateTime(5), DateTimeKind.Utc);
                    list.Add(new SavingJarLogDto
                    {
                        LogId = reader.GetInt32(0),
                        JarId = jarId,
                        UserId = reader.GetInt32(2),
                        Username = reader.GetString(3),
                        Amount = reader.GetDecimal(4),
                        CreatedAt = createdUtc.ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
                    });
                }
            }

            foreach (var jar in jars)
            {
                if (logsByJar.TryGetValue(jar.JarId, out var logs))
                {
                    jar.Logs = logs;
                }
            }

            return jars;
        }

        public async Task<SavingJarDto> CreateAsync(int userId, int? partnerUserId, CreateSavingJarRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Title))
                throw new ArgumentException("กรุณากรอกชื่อกระปุกเป้าหมาย");
            if (req.TargetAmount <= 0)
                throw new ArgumentException("จำนวนเงินเป้าหมายต้องมากกว่า 0 บาท");

            var effectivePartnerId = req.PartnerUserID is > 0 ? req.PartnerUserID : partnerUserId;
            if (effectivePartnerId == userId) effectivePartnerId = null;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            const string sql = @"
                INSERT INTO dbo.T_SavingJar (UserID, PartnerUserID, Title, TargetAmount, CurrentAmount, Icon, CreatedAt)
                OUTPUT INSERTED.JarID
                VALUES (@UserID, @PartnerUserID, @Title, @TargetAmount, 0, @Icon, @CreatedAt);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@PartnerUserID", SqlDbType.Int).Value = (object?)effectivePartnerId ?? DBNull.Value;
            cmd.Parameters.Add("@Title", SqlDbType.NVarChar, 150).Value = req.Title.Trim();
            cmd.Parameters.Add("@TargetAmount", SqlDbType.Decimal).Value = req.TargetAmount;
            cmd.Parameters.Add("@Icon", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.Icon) ? "piggy-bank" : req.Icon.Trim();
            cmd.Parameters.Add("@CreatedAt", SqlDbType.DateTime).Value = DateTime.UtcNow;

            var jarId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return new SavingJarDto
            {
                JarId = jarId,
                UserId = userId,
                PartnerUserId = effectivePartnerId,
                Title = req.Title.Trim(),
                TargetAmount = req.TargetAmount,
                CurrentAmount = 0,
                Icon = string.IsNullOrWhiteSpace(req.Icon) ? "piggy-bank" : req.Icon.Trim()
            };
        }

        public async Task<(SavingJarDto Jar, int? OtherUserId)> DepositAsync(int userId, int jarId, decimal amount)
        {
            if (amount == 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่ต้องการหยอดกระปุก");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int ownerId;
            int? partnerId;
            string title;
            decimal target;
            decimal current;
            string icon;

            const string checkSql = @"
                SELECT UserID, PartnerUserID, Title, TargetAmount, CurrentAmount, Icon
                FROM dbo.T_SavingJar
                WHERE JarID = @JarID AND (UserID = @UserID OR PartnerUserID = @UserID);";

            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                checkCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await checkCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    throw new ArgumentException("ไม่พบกระปุกเป้าหมายที่ต้องการอัปเดต");
                }
                ownerId = reader.GetInt32(0);
                partnerId = reader.IsDBNull(1) ? null : reader.GetInt32(1);
                title = reader.GetString(2);
                target = reader.GetDecimal(3);
                current = reader.GetDecimal(4);
                icon = reader.GetString(5);
            }

            var updatedAmount = Math.Max(0, current + amount);

            const string updateSql = @"
                UPDATE dbo.T_SavingJar
                SET CurrentAmount = @UpdatedAmount
                WHERE JarID = @JarID;";

            using (var updateCmd = new SqlCommand(updateSql, conn))
            {
                updateCmd.Parameters.Add("@UpdatedAmount", SqlDbType.Decimal).Value = updatedAmount;
                updateCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await updateCmd.ExecuteNonQueryAsync();
            }

            const string logSql = @"
                INSERT INTO dbo.T_SavingJarLog (JarID, UserID, Amount, CreatedAt)
                VALUES (@JarID, @UserID, @Amount, @CreatedAt);";

            using (var logCmd = new SqlCommand(logSql, conn))
            {
                logCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                logCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                logCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = amount;
                logCmd.Parameters.Add("@CreatedAt", SqlDbType.DateTime).Value = DateTime.UtcNow;
                await logCmd.ExecuteNonQueryAsync();
            }

            var all = await GetAllAsync(userId);
            var refreshed = all.FirstOrDefault(j => j.JarId == jarId) ?? new SavingJarDto
            {
                JarId = jarId,
                UserId = ownerId,
                PartnerUserId = partnerId,
                Title = title,
                TargetAmount = target,
                CurrentAmount = updatedAmount,
                Icon = icon
            };

            var otherUserId = ownerId == userId ? partnerId : ownerId;
            return (refreshed, otherUserId);
        }

        public async Task<(bool Deleted, int? OtherUserId)> DeleteAsync(int userId, int jarId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int ownerId;
            int? partnerId;

            const string checkSql = @"
                SELECT UserID, PartnerUserID
                FROM dbo.T_SavingJar
                WHERE JarID = @JarID AND (UserID = @UserID OR PartnerUserID = @UserID);";

            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                checkCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await checkCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    return (false, null);
                }
                ownerId = reader.GetInt32(0);
                partnerId = reader.IsDBNull(1) ? null : reader.GetInt32(1);
            }

            const string delLogsSql = "DELETE FROM dbo.T_SavingJarLog WHERE JarID = @JarID;";
            using (var delLogsCmd = new SqlCommand(delLogsSql, conn))
            {
                delLogsCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await delLogsCmd.ExecuteNonQueryAsync();
            }

            const string delJarSql = "DELETE FROM dbo.T_SavingJar WHERE JarID = @JarID;";
            using (var delJarCmd = new SqlCommand(delJarSql, conn))
            {
                delJarCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await delJarCmd.ExecuteNonQueryAsync();
            }

            var otherUserId = ownerId == userId ? partnerId : ownerId;
            return (true, otherUserId);
        }
    }
}
