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
                        OwnerUserID   INT NOT NULL,
                        PartnerUserID INT NULL,
                        Title         NVARCHAR(150) NOT NULL,
                        TargetAmount  DECIMAL(12, 2) NOT NULL,
                        CurrentAmount DECIMAL(12, 2) NOT NULL DEFAULT 0,
                        Icon          NVARCHAR(50) NOT NULL DEFAULT N'piggy-bank',
                        CreatedAt     DATETIME NOT NULL DEFAULT GETUTCDATE(),
                        CONSTRAINT FK_SavingJar_OwnerUser FOREIGN KEY (OwnerUserID) REFERENCES dbo.T_User(UserID),
                        CONSTRAINT FK_SavingJar_Partner FOREIGN KEY (PartnerUserID) REFERENCES dbo.T_User(UserID)
                    );
                END
                ELSE
                BEGIN
                    IF COL_LENGTH('dbo.T_SavingJar', 'OwnerUserID') IS NULL AND COL_LENGTH('dbo.T_SavingJar', 'UserID') IS NOT NULL
                    BEGIN
                        EXEC sp_rename 'dbo.T_SavingJar.UserID', 'OwnerUserID', 'COLUMN';
                    END
                    ELSE IF COL_LENGTH('dbo.T_SavingJar', 'OwnerUserID') IS NULL
                    BEGIN
                        ALTER TABLE dbo.T_SavingJar ADD OwnerUserID INT NOT NULL CONSTRAINT DF_T_SavingJar_Owner DEFAULT 0;
                    END
                END

                IF OBJECT_ID(N'dbo.T_SavingJarLog', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SavingJarLog (
                        LogID         INT IDENTITY(1,1) PRIMARY KEY,
                        JarID         INT NOT NULL,
                        UserID        INT NOT NULL,
                        Amount        DECIMAL(12, 2) NOT NULL,
                        Note          NVARCHAR(255) NULL,
                        LinkedTransID INT NULL,
                        CreatedAt     DATETIME NOT NULL DEFAULT GETUTCDATE(),
                        CONSTRAINT FK_SavingJarLog_Jar FOREIGN KEY (JarID) REFERENCES dbo.T_SavingJar(JarID),
                        CONSTRAINT FK_SavingJarLog_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID)
                    );
                END
                ELSE
                BEGIN
                    IF COL_LENGTH('dbo.T_SavingJarLog', 'Note') IS NULL
                    BEGIN
                        ALTER TABLE dbo.T_SavingJarLog ADD Note NVARCHAR(255) NULL;
                    END
                    IF COL_LENGTH('dbo.T_SavingJarLog', 'LinkedTransID') IS NULL
                    BEGIN
                        ALTER TABLE dbo.T_SavingJarLog ADD LinkedTransID INT NULL;
                    END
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
                SELECT JarID, OwnerUserID, PartnerUserID, Title, TargetAmount, CurrentAmount, Icon
                FROM dbo.T_SavingJar
                WHERE OwnerUserID = @UserID OR PartnerUserID = @UserID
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
                SELECT l.LogID, l.JarID, l.UserID, u.Username, l.Amount, l.LinkedTransID, l.CreatedAt
                FROM dbo.T_SavingJarLog l
                INNER JOIN dbo.T_User u ON l.UserID = u.UserID
                INNER JOIN dbo.T_SavingJar j ON l.JarID = j.JarID
                WHERE j.OwnerUserID = @UserID OR j.PartnerUserID = @UserID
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
                    if (list.Count >= 10) continue;

                    var createdUtc = DateTime.SpecifyKind(reader.GetDateTime(6), DateTimeKind.Utc);
                    list.Add(new SavingJarLogDto
                    {
                        LogId = reader.GetInt32(0),
                        JarId = jarId,
                        UserId = reader.GetInt32(2),
                        Username = reader.GetString(3),
                        Amount = reader.GetDecimal(4),
                        LinkedTransId = reader.IsDBNull(5) ? null : reader.GetInt32(5),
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
                INSERT INTO dbo.T_SavingJar (OwnerUserID, PartnerUserID, Title, TargetAmount, CurrentAmount, Icon, CreatedAt)
                OUTPUT INSERTED.JarID
                VALUES (@OwnerUserID, @PartnerUserID, @Title, @TargetAmount, 0, @Icon, @CreatedAt);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@OwnerUserID", SqlDbType.Int).Value = userId;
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

        public async Task<(SavingJarDto Jar, int? OtherUserId)> UpdateAsync(int userId, int jarId, UpdateSavingJarRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Title))
                throw new ArgumentException("กรุณากรอกชื่อกระปุกเป้าหมาย");
            if (req.TargetAmount <= 0)
                throw new ArgumentException("จำนวนเงินเป้าหมายต้องมากกว่า 0 บาท");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int ownerId;
            int? partnerId;
            const string checkSql = @"
                SELECT OwnerUserID, PartnerUserID
                FROM dbo.T_SavingJar
                WHERE JarID = @JarID AND (OwnerUserID = @UserID OR PartnerUserID = @UserID);";

            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                checkCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await checkCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    throw new ArgumentException("ไม่พบกระปุกเป้าหมายที่ต้องการแก้ไข");
                }
                ownerId = reader.GetInt32(0);
                partnerId = reader.IsDBNull(1) ? null : reader.GetInt32(1);
            }

            var safeCurrent = Math.Max(0, req.CurrentAmount);
            var safeIcon = string.IsNullOrWhiteSpace(req.Icon) ? "piggy-bank" : req.Icon.Trim();

            const string updateSql = @"
                UPDATE dbo.T_SavingJar
                SET Title = @Title,
                    TargetAmount = @TargetAmount,
                    CurrentAmount = @CurrentAmount,
                    Icon = @Icon
                WHERE JarID = @JarID;";

            using (var updateCmd = new SqlCommand(updateSql, conn))
            {
                updateCmd.Parameters.Add("@Title", SqlDbType.NVarChar, 150).Value = req.Title.Trim();
                updateCmd.Parameters.Add("@TargetAmount", SqlDbType.Decimal).Value = req.TargetAmount;
                updateCmd.Parameters.Add("@CurrentAmount", SqlDbType.Decimal).Value = safeCurrent;
                updateCmd.Parameters.Add("@Icon", SqlDbType.NVarChar, 50).Value = safeIcon;
                updateCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await updateCmd.ExecuteNonQueryAsync();
            }

            var all = await GetAllAsync(userId);
            var refreshed = all.First(j => j.JarId == jarId);
            var otherUserId = ownerId == userId ? partnerId : ownerId;
            return (refreshed, otherUserId);
        }

        public async Task<(SavingJarDto Jar, int? OtherUserId)> DepositAsync(int userId, int jarId, decimal amount, bool deductFromBalance)
        {
            if (amount == 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่ต้องการหยอดกระปุก");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int ownerId;
            int? partnerId;
            string title;
            decimal current;

            const string checkSql = @"
                SELECT OwnerUserID, PartnerUserID, Title, CurrentAmount
                FROM dbo.T_SavingJar
                WHERE JarID = @JarID AND (OwnerUserID = @UserID OR PartnerUserID = @UserID);";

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
                current = reader.GetDecimal(3);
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

            int? linkedTransId = null;
            if (deductFromBalance && amount > 0)
            {
                const string catSql = @"
                    SELECT TOP 1 CategoryID
                    FROM dbo.T_Category
                    WHERE TransType = N'EXPENSE'
                    ORDER BY CASE WHEN CategoryName LIKE N'%ออม%' THEN 0 ELSE 1 END, CategoryID ASC;";

                using var catCmd = new SqlCommand(catSql, conn);
                var catObj = await catCmd.ExecuteScalarAsync();
                if (catObj != null && catObj != DBNull.Value)
                {
                    var categoryId = Convert.ToInt32(catObj);
                    const string transSql = @"
                        INSERT INTO dbo.T_Transaction (UserID, TransDate, CategoryID, Description, Amount, PaymentMethod, IsDeleted)
                        OUTPUT INSERTED.TransID
                        VALUES (@UserID, @TransDate, @CategoryID, @Description, @Amount, @PaymentMethod, 0);";

                    using var transCmd = new SqlCommand(transSql, conn);
                    transCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                    transCmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = DateTime.UtcNow.AddHours(7).Date;
                    transCmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = categoryId;
                    transCmd.Parameters.Add("@Description", SqlDbType.NVarChar, 255).Value = $"ออมเงิน: {title}";
                    transCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = amount;
                    transCmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = "โอนจ่าย";
                    linkedTransId = Convert.ToInt32(await transCmd.ExecuteScalarAsync());
                }
            }

            const string logSql = @"
                INSERT INTO dbo.T_SavingJarLog (JarID, UserID, Amount, Note, LinkedTransID, CreatedAt)
                VALUES (@JarID, @UserID, @Amount, @Note, @LinkedTransID, @CreatedAt);";

            using (var logCmd = new SqlCommand(logSql, conn))
            {
                logCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                logCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                logCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = amount;
                logCmd.Parameters.Add("@Note", SqlDbType.NVarChar, 255).Value = deductFromBalance ? "หักจากยอดหลัก" : DBNull.Value;
                logCmd.Parameters.Add("@LinkedTransID", SqlDbType.Int).Value = (object?)linkedTransId ?? DBNull.Value;
                logCmd.Parameters.Add("@CreatedAt", SqlDbType.DateTime).Value = DateTime.UtcNow;
                await logCmd.ExecuteNonQueryAsync();
            }

            var all = await GetAllAsync(userId);
            var refreshed = all.First(j => j.JarId == jarId);
            var otherUserId = ownerId == userId ? partnerId : ownerId;
            return (refreshed, otherUserId);
        }

        public async Task<(SavingJarDto Jar, int? OtherUserId)> UpdateLogAsync(int userId, int logId, decimal newAmount)
        {
            if (newAmount == 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่ไม่เป็น 0");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int jarId;
            int ownerId;
            int? partnerId;
            decimal oldAmount;
            int? linkedTransId;

            const string checkSql = @"
                SELECT l.JarID, l.Amount, l.LinkedTransID, j.OwnerUserID, j.PartnerUserID
                FROM dbo.T_SavingJarLog l
                INNER JOIN dbo.T_SavingJar j ON l.JarID = j.JarID
                WHERE l.LogID = @LogID AND (j.OwnerUserID = @UserID OR j.PartnerUserID = @UserID);";

            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.Add("@LogID", SqlDbType.Int).Value = logId;
                checkCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await checkCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    throw new ArgumentException("ไม่พบประวัติรายการหยอดเงินที่ต้องการแก้ไข");
                }
                jarId = reader.GetInt32(0);
                oldAmount = reader.GetDecimal(1);
                linkedTransId = reader.IsDBNull(2) ? null : reader.GetInt32(2);
                ownerId = reader.GetInt32(3);
                partnerId = reader.IsDBNull(4) ? null : reader.GetInt32(4);
            }

            var delta = newAmount - oldAmount;

            const string updLogSql = "UPDATE dbo.T_SavingJarLog SET Amount = @Amount WHERE LogID = @LogID;";
            using (var updLogCmd = new SqlCommand(updLogSql, conn))
            {
                updLogCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = newAmount;
                updLogCmd.Parameters.Add("@LogID", SqlDbType.Int).Value = logId;
                await updLogCmd.ExecuteNonQueryAsync();
            }

            const string updJarSql = @"
                UPDATE dbo.T_SavingJar
                SET CurrentAmount = CASE WHEN CurrentAmount + @Delta < 0 THEN 0 ELSE CurrentAmount + @Delta END
                WHERE JarID = @JarID;";
            using (var updJarCmd = new SqlCommand(updJarSql, conn))
            {
                updJarCmd.Parameters.Add("@Delta", SqlDbType.Decimal).Value = delta;
                updJarCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await updJarCmd.ExecuteNonQueryAsync();
            }

            if (linkedTransId.HasValue && newAmount > 0)
            {
                const string updTransSql = @"
                    UPDATE dbo.T_Transaction
                    SET Amount = @Amount
                    WHERE TransID = @TransID AND ISNULL(IsDeleted, 0) = 0;";
                using var updTransCmd = new SqlCommand(updTransSql, conn);
                updTransCmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = newAmount;
                updTransCmd.Parameters.Add("@TransID", SqlDbType.Int).Value = linkedTransId.Value;
                await updTransCmd.ExecuteNonQueryAsync();
            }

            var all = await GetAllAsync(userId);
            var refreshed = all.First(j => j.JarId == jarId);
            var otherUserId = ownerId == userId ? partnerId : ownerId;
            return (refreshed, otherUserId);
        }

        public async Task<(SavingJarDto Jar, int? OtherUserId)> DeleteLogAsync(int userId, int logId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesAsync(conn);

            int jarId;
            int ownerId;
            int? partnerId;
            decimal oldAmount;
            int? linkedTransId;

            const string checkSql = @"
                SELECT l.JarID, l.Amount, l.LinkedTransID, j.OwnerUserID, j.PartnerUserID
                FROM dbo.T_SavingJarLog l
                INNER JOIN dbo.T_SavingJar j ON l.JarID = j.JarID
                WHERE l.LogID = @LogID AND (j.OwnerUserID = @UserID OR j.PartnerUserID = @UserID);";

            using (var checkCmd = new SqlCommand(checkSql, conn))
            {
                checkCmd.Parameters.Add("@LogID", SqlDbType.Int).Value = logId;
                checkCmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
                using var reader = await checkCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    throw new ArgumentException("ไม่พบประวัติรายการหยอดเงินที่ต้องการลบ");
                }
                jarId = reader.GetInt32(0);
                oldAmount = reader.GetDecimal(1);
                linkedTransId = reader.IsDBNull(2) ? null : reader.GetInt32(2);
                ownerId = reader.GetInt32(3);
                partnerId = reader.IsDBNull(4) ? null : reader.GetInt32(4);
            }

            const string delLogSql = "DELETE FROM dbo.T_SavingJarLog WHERE LogID = @LogID;";
            using (var delLogCmd = new SqlCommand(delLogSql, conn))
            {
                delLogCmd.Parameters.Add("@LogID", SqlDbType.Int).Value = logId;
                await delLogCmd.ExecuteNonQueryAsync();
            }

            const string updJarSql = @"
                UPDATE dbo.T_SavingJar
                SET CurrentAmount = CASE WHEN CurrentAmount - @OldAmount < 0 THEN 0 ELSE CurrentAmount - @OldAmount END
                WHERE JarID = @JarID;";
            using (var updJarCmd = new SqlCommand(updJarSql, conn))
            {
                updJarCmd.Parameters.Add("@OldAmount", SqlDbType.Decimal).Value = oldAmount;
                updJarCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                await updJarCmd.ExecuteNonQueryAsync();
            }

            if (linkedTransId.HasValue)
            {
                const string delTransSql = "DELETE FROM dbo.T_Transaction WHERE TransID = @TransID;";
                using var delTransCmd = new SqlCommand(delTransSql, conn);
                delTransCmd.Parameters.Add("@TransID", SqlDbType.Int).Value = linkedTransId.Value;
                await delTransCmd.ExecuteNonQueryAsync();
            }

            var all = await GetAllAsync(userId);
            var refreshed = all.First(j => j.JarId == jarId);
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
            string title;

            const string checkSql = @"
                SELECT OwnerUserID, PartnerUserID, Title
                FROM dbo.T_SavingJar
                WHERE JarID = @JarID AND (OwnerUserID = @UserID OR PartnerUserID = @UserID);";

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
                title = reader.GetString(2);
            }

            const string refundTransSql = @"
                DELETE FROM dbo.T_Transaction
                WHERE TransID IN (
                    SELECT LinkedTransID
                    FROM dbo.T_SavingJarLog
                    WHERE JarID = @JarID AND LinkedTransID IS NOT NULL
                )
                   OR (
                    Description = @SavingsDesc
                    AND (UserID = @OwnerUserID OR (@PartnerUserID IS NOT NULL AND UserID = @PartnerUserID))
                );";

            using (var refundCmd = new SqlCommand(refundTransSql, conn))
            {
                refundCmd.Parameters.Add("@JarID", SqlDbType.Int).Value = jarId;
                refundCmd.Parameters.Add("@SavingsDesc", SqlDbType.NVarChar, 255).Value = $"ออมเงิน: {title}";
                refundCmd.Parameters.Add("@OwnerUserID", SqlDbType.Int).Value = ownerId;
                refundCmd.Parameters.Add("@PartnerUserID", SqlDbType.Int).Value = (object?)partnerId ?? DBNull.Value;
                await refundCmd.ExecuteNonQueryAsync();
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
