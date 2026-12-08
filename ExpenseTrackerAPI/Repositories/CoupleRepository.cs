using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using System.Security.Cryptography;

namespace ExpenseTrackerAPI.Repositories
{
    public class CoupleRepository : ICoupleRepository
    {
        private readonly string _connectionString;
        private static volatile bool _tablesEnsured;
        private const string InviteAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

        public CoupleRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        private static async Task EnsureTablesExistsAsync(SqlConnection conn)
        {
            if (_tablesEnsured) return;

            const string sql = @"
                IF OBJECT_ID(N'dbo.T_CoupleLink', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_CoupleLink (
                        CoupleID   INT IDENTITY(1,1) PRIMARY KEY,
                        User1ID    INT NOT NULL,
                        User2ID    INT NULL,
                        InviteCode NVARCHAR(10) NOT NULL,
                        CreatedAt  DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT UQ_CoupleLink_InviteCode UNIQUE (InviteCode),
                        CONSTRAINT FK_CoupleLink_User1 FOREIGN KEY (User1ID) REFERENCES dbo.T_User(UserID),
                        CONSTRAINT FK_CoupleLink_User2 FOREIGN KEY (User2ID) REFERENCES dbo.T_User(UserID)
                    );
                END

                IF OBJECT_ID(N'dbo.T_CoupleIOU', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_CoupleIOU (
                        IouID        INT IDENTITY(1,1) PRIMARY KEY,
                        CoupleID     INT NOT NULL,
                        PaidByUserID INT NOT NULL,
                        Description  NVARCHAR(255) NOT NULL,
                        TotalAmount  DECIMAL(12, 2) NOT NULL,
                        SplitAmount  DECIMAL(12, 2) NOT NULL,
                        IouDate      DATE NOT NULL,
                        IsSettled    BIT NOT NULL DEFAULT 0,
                        CreatedAt    DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT FK_CoupleIOU_Couple FOREIGN KEY (CoupleID) REFERENCES dbo.T_CoupleLink(CoupleID),
                        CONSTRAINT FK_CoupleIOU_PaidBy FOREIGN KEY (PaidByUserID) REFERENCES dbo.T_User(UserID)
                    );
                END

                IF OBJECT_ID(N'dbo.T_SavingsGoal', N'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SavingsGoal (
                        GoalID        INT IDENTITY(1,1) PRIMARY KEY,
                        CoupleID      INT NULL,
                        UserID        INT NOT NULL,
                        GoalName      NVARCHAR(150) NOT NULL,
                        TargetAmount  DECIMAL(12, 2) NOT NULL,
                        CurrentAmount DECIMAL(12, 2) NOT NULL DEFAULT 0,
                        IconName      NVARCHAR(50) NOT NULL DEFAULT N'piggy-bank',
                        CreatedAt     DATETIME NOT NULL DEFAULT GETDATE(),
                        CONSTRAINT FK_SavingsGoal_Couple FOREIGN KEY (CoupleID) REFERENCES dbo.T_CoupleLink(CoupleID),
                        CONSTRAINT FK_SavingsGoal_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID)
                    );
                END";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();
            _tablesEnsured = true;
        }

        private static string GenerateInviteCode()
        {
            var chars = new char[6];
            for (var i = 0; i < chars.Length; i++)
            {
                chars[i] = InviteAlphabet[RandomNumberGenerator.GetInt32(InviteAlphabet.Length)];
            }
            return new string(chars);
        }

        private async Task<(int CoupleId, int User1Id, int? User2Id, string InviteCode, string? PartnerUsername, string? PromptPayId, string? PartnerPromptPayId)?> GetLinkRowAsync(SqlConnection conn, int userId)
        {
            const string sql = @"
                SELECT TOP 1
                    c.CoupleID,
                    c.User1ID,
                    c.User2ID,
                    c.InviteCode,
                    CASE
                        WHEN c.User1ID = @UserID THEN u2.Username
                        ELSE u1.Username
                    END AS PartnerUsername,
                    CASE
                        WHEN c.User1ID = @UserID THEN u1.PromptPayId
                        ELSE u2.PromptPayId
                    END AS MyPromptPayId,
                    CASE
                        WHEN c.User1ID = @UserID THEN u2.PromptPayId
                        ELSE u1.PromptPayId
                    END AS PartnerPromptPayId
                FROM dbo.T_CoupleLink c
                LEFT JOIN dbo.T_User u1 ON c.User1ID = u1.UserID
                LEFT JOIN dbo.T_User u2 ON c.User2ID = u2.UserID
                WHERE c.User1ID = @UserID OR c.User2ID = @UserID
                ORDER BY CASE WHEN c.User2ID IS NOT NULL THEN 0 ELSE 1 END, c.CoupleID DESC;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);

            using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync()) return null;

            return (
                reader.GetInt32(0),
                reader.GetInt32(1),
                reader.IsDBNull(2) ? null : reader.GetInt32(2),
                reader.GetString(3),
                reader.IsDBNull(4) ? null : reader.GetString(4),
                reader.IsDBNull(5) ? null : reader.GetString(5),
                reader.IsDBNull(6) ? null : reader.GetString(6)
            );
        }

        private static async Task<string?> GetUserPromptPayIdAsync(SqlConnection conn, int userId)
        {
            const string sql = @"SELECT PromptPayId FROM dbo.T_User WHERE UserID = @UserID;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            var res = await cmd.ExecuteScalarAsync();
            return res == null || res == DBNull.Value ? null : res.ToString();
        }

        public async Task<CoupleStatusDto> GetOrCreateStatusAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var existing = await GetLinkRowAsync(conn, userId);
            if (existing == null)
            {
                string inviteCode = GenerateInviteCode();
                const string insertSql = @"
                    INSERT INTO dbo.T_CoupleLink (User1ID, User2ID, InviteCode)
                    OUTPUT INSERTED.CoupleID
                    VALUES (@User1ID, NULL, @InviteCode);";

                for (var attempt = 0; attempt < 5; attempt++)
                {
                    try
                    {
                        using var cmd = new SqlCommand(insertSql, conn);
                        cmd.Parameters.AddWithValue("@User1ID", userId);
                        cmd.Parameters.AddWithValue("@InviteCode", inviteCode);
                        var coupleId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
                        return new CoupleStatusDto
                        {
                            CoupleId = coupleId,
                            InviteCode = inviteCode,
                            IsLinked = false,
                            CurrentUserId = userId,
                            PromptPayId = await GetUserPromptPayIdAsync(conn, userId)
                        };
                    }
                    catch (SqlException ex) when (ex.Number is 2601 or 2627)
                    {
                        inviteCode = GenerateInviteCode();
                    }
                }
                throw new InvalidOperationException("ไม่สามารถสร้างรหัสเชิญได้ กรุณาลองใหม่");
            }

            var row = existing.Value;
            var isLinked = row.User2Id.HasValue;
            int? partnerId = isLinked
                ? (row.User1Id == userId ? row.User2Id : row.User1Id)
                : null;

            return new CoupleStatusDto
            {
                CoupleId = row.CoupleId,
                InviteCode = row.InviteCode,
                IsLinked = isLinked,
                CurrentUserId = userId,
                PartnerUserId = partnerId,
                PartnerUsername = row.PartnerUsername,
                PromptPayId = row.PromptPayId,
                PartnerPromptPayId = row.PartnerPromptPayId
            };
        }

        public async Task<CoupleStatusDto> JoinByInviteCodeAsync(int userId, string inviteCode)
        {
            var code = (inviteCode ?? string.Empty).Trim().ToUpperInvariant();
            if (code.Length != 6)
            {
                throw new ArgumentException("กรุณากรอกรหัสเชิญ 6 หลักให้ถูกต้อง");
            }

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var currentLink = await GetLinkRowAsync(conn, userId);
            if (currentLink.HasValue && currentLink.Value.User2Id.HasValue)
            {
                throw new ArgumentException("บัญชีของคุณเชื่อมต่อกับคู่รักอยู่แล้ว");
            }

            const string findSql = @"
                SELECT CoupleID, User1ID, User2ID
                FROM dbo.T_CoupleLink
                WHERE UPPER(InviteCode) = @InviteCode;";

            int targetCoupleId;
            int targetUser1Id;
            int? targetUser2Id;

            using (var findCmd = new SqlCommand(findSql, conn))
            {
                findCmd.Parameters.AddWithValue("@InviteCode", code);
                using var reader = await findCmd.ExecuteReaderAsync();
                if (!await reader.ReadAsync())
                {
                    throw new ArgumentException("ไม่พบรหัสเชิญนี้ในระบบ กรุณาตรวจสอบอีกครั้ง");
                }
                targetCoupleId = reader.GetInt32(0);
                targetUser1Id = reader.GetInt32(1);
                targetUser2Id = reader.IsDBNull(2) ? null : reader.GetInt32(2);
            }

            if (targetUser1Id == userId)
            {
                throw new ArgumentException("ไม่สามารถใช้รหัสเชิญของตัวเองได้");
            }
            if (targetUser2Id.HasValue)
            {
                throw new ArgumentException("รหัสเชิญนี้ถูกเชื่อมต่อกับบัญชีอื่นแล้ว");
            }

            if (currentLink.HasValue && !currentLink.Value.User2Id.HasValue)
            {
                var oldCoupleId = currentLink.Value.CoupleId;
                const string migrateGoalsSql = @"
                    UPDATE dbo.T_SavingsGoal SET CoupleID = @NewCoupleID WHERE CoupleID = @OldCoupleID;
                    DELETE FROM dbo.T_CoupleLink WHERE CoupleID = @OldCoupleID AND User2ID IS NULL;";
                using var migCmd = new SqlCommand(migrateGoalsSql, conn);
                migCmd.Parameters.AddWithValue("@NewCoupleID", targetCoupleId);
                migCmd.Parameters.AddWithValue("@OldCoupleID", oldCoupleId);
                await migCmd.ExecuteNonQueryAsync();
            }

            const string joinSql = @"
                UPDATE dbo.T_CoupleLink
                SET User2ID = @User2ID
                WHERE CoupleID = @CoupleID AND User2ID IS NULL;";
            using (var joinCmd = new SqlCommand(joinSql, conn))
            {
                joinCmd.Parameters.AddWithValue("@User2ID", userId);
                joinCmd.Parameters.AddWithValue("@CoupleID", targetCoupleId);
                await joinCmd.ExecuteNonQueryAsync();
            }

            return await GetOrCreateStatusAsync(userId);
        }

        public async Task<CoupleIouSummaryDto> GetIousAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            if (!link.HasValue || !link.Value.User2Id.HasValue)
            {
                return new CoupleIouSummaryDto();
            }

            const string sql = @"
                SELECT i.IouID, i.PaidByUserID, u.Username, i.Description, i.TotalAmount, i.SplitAmount,
                       CONVERT(VARCHAR(10), i.IouDate, 23) AS IouDate, i.IsSettled
                FROM dbo.T_CoupleIOU i
                INNER JOIN dbo.T_User u ON i.PaidByUserID = u.UserID
                WHERE i.CoupleID = @CoupleID AND i.IsSettled = 0
                ORDER BY i.IouDate DESC, i.IouID DESC;";

            var items = new List<CoupleIouItemDto>();
            decimal netBalance = 0;

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@CoupleID", link.Value.CoupleId);

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                var paidBy = reader.GetInt32(1);
                var split = reader.GetDecimal(5);
                if (paidBy == userId)
                {
                    netBalance += split;
                }
                else
                {
                    netBalance -= split;
                }

                items.Add(new CoupleIouItemDto
                {
                    IouId = reader.GetInt32(0),
                    PaidByUserId = paidBy,
                    PaidByUsername = reader.GetString(2),
                    Description = reader.GetString(3),
                    TotalAmount = reader.GetDecimal(4),
                    SplitAmount = split,
                    IouDate = reader.GetString(6),
                    IsSettled = reader.GetBoolean(7)
                });
            }

            return new CoupleIouSummaryDto
            {
                NetBalance = netBalance,
                PartnerUsername = link.Value.PartnerUsername,
                Items = items
            };
        }

        public async Task CreateIouAsync(int userId, CreateIouRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณาระบุรายละเอียดรายการ");
            if (req.SplitAmount <= 0)
                throw new ArgumentException("ยอดหารค้างจ่ายต้องมากกว่า 0 บาท");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            if (!link.HasValue || !link.Value.User2Id.HasValue)
            {
                throw new ArgumentException("กรุณาเชื่อมต่อบัญชีคู่รักก่อนบันทึกรายการหารค้าง");
            }

            var paidBy = req.PaidByUserId.HasValue && req.PaidByUserId.Value > 0
                ? req.PaidByUserId.Value
                : userId;

            if (paidBy != link.Value.User1Id && paidBy != link.Value.User2Id.Value)
            {
                throw new ArgumentException("ผู้จ่ายไม่อยู่ในบัญชีคู่รักนี้");
            }

            var iouDate = DateTime.TryParse(req.IouDate, out var parsedDate)
                ? parsedDate.Date
                : DateTime.Today;

            const string sql = @"
                INSERT INTO dbo.T_CoupleIOU (CoupleID, PaidByUserID, Description, TotalAmount, SplitAmount, IouDate, IsSettled)
                VALUES (@CoupleID, @PaidByUserID, @Description, @TotalAmount, @SplitAmount, @IouDate, 0);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@CoupleID", link.Value.CoupleId);
            cmd.Parameters.AddWithValue("@PaidByUserID", paidBy);
            cmd.Parameters.AddWithValue("@Description", req.Description.Trim());
            cmd.Parameters.AddWithValue("@TotalAmount", req.TotalAmount > 0 ? req.TotalAmount : req.SplitAmount * 2);
            cmd.Parameters.AddWithValue("@SplitAmount", req.SplitAmount);
            cmd.Parameters.AddWithValue("@IouDate", iouDate);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task SettleAllIousAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            if (!link.HasValue) return;

            const string sql = @"
                UPDATE dbo.T_CoupleIOU
                SET IsSettled = 1
                WHERE CoupleID = @CoupleID AND IsSettled = 0;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@CoupleID", link.Value.CoupleId);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<List<SavingsGoalDto>> GetGoalsAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            int? coupleId = link.HasValue && link.Value.User2Id.HasValue ? link.Value.CoupleId : null;

            const string sql = @"
                SELECT GoalID, GoalName, TargetAmount, CurrentAmount, IconName, CoupleID
                FROM dbo.T_SavingsGoal
                WHERE UserID = @UserID OR (@CoupleID IS NOT NULL AND CoupleID = @CoupleID)
                ORDER BY GoalID DESC;";

            var list = new List<SavingsGoalDto>();
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@CoupleID", (object?)coupleId ?? DBNull.Value);

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new SavingsGoalDto
                {
                    GoalId = reader.GetInt32(0),
                    GoalName = reader.GetString(1),
                    TargetAmount = reader.GetDecimal(2),
                    CurrentAmount = reader.GetDecimal(3),
                    IconName = reader.GetString(4),
                    IsShared = !reader.IsDBNull(5) && coupleId.HasValue
                });
            }

            return list;
        }

        public async Task CreateGoalAsync(int userId, CreateSavingsGoalRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.GoalName))
                throw new ArgumentException("กรุณาระบุชื่อเป้าหมายการออม");
            if (req.TargetAmount <= 0)
                throw new ArgumentException("จำนวนเงินเป้าหมายต้องมากกว่า 0 บาท");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            int? coupleId = link?.CoupleId;

            var allowedIcons = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "piggy-bank", "plane", "utensils", "gift"
            };
            var iconName = allowedIcons.Contains(req.IconName ?? "") ? req.IconName!.ToLowerInvariant() : "piggy-bank";

            const string sql = @"
                INSERT INTO dbo.T_SavingsGoal (CoupleID, UserID, GoalName, TargetAmount, CurrentAmount, IconName)
                VALUES (@CoupleID, @UserID, @GoalName, @TargetAmount, 0, @IconName);";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@CoupleID", (object?)coupleId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@GoalName", req.GoalName.Trim());
            cmd.Parameters.AddWithValue("@TargetAmount", req.TargetAmount);
            cmd.Parameters.AddWithValue("@IconName", iconName);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<SavingsGoalDto> DepositGoalAsync(int userId, int goalId, decimal amount)
        {
            if (amount == 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่ต้องการหยอดหรือถอน");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            int? coupleId = link.HasValue && link.Value.User2Id.HasValue ? link.Value.CoupleId : null;

            const string sql = @"
                UPDATE dbo.T_SavingsGoal
                SET CurrentAmount = CASE WHEN CurrentAmount + @Amount < 0 THEN 0 ELSE CurrentAmount + @Amount END
                OUTPUT INSERTED.GoalID, INSERTED.GoalName, INSERTED.TargetAmount, INSERTED.CurrentAmount, INSERTED.IconName, INSERTED.CoupleID
                WHERE GoalID = @GoalID
                  AND (UserID = @UserID OR (@CoupleID IS NOT NULL AND CoupleID = @CoupleID));";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Amount", amount);
            cmd.Parameters.AddWithValue("@GoalID", goalId);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@CoupleID", (object?)coupleId ?? DBNull.Value);

            using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync())
            {
                throw new ArgumentException("ไม่พบกระปุกออมเงินนี้หรือคุณไม่มีสิทธิ์แก้ไข");
            }

            return new SavingsGoalDto
            {
                GoalId = reader.GetInt32(0),
                GoalName = reader.GetString(1),
                TargetAmount = reader.GetDecimal(2),
                CurrentAmount = reader.GetDecimal(3),
                IconName = reader.GetString(4),
                IsShared = !reader.IsDBNull(5) && coupleId.HasValue
            };
        }

        public async Task DeleteGoalAsync(int userId, int goalId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            await EnsureTablesExistsAsync(conn);

            var link = await GetLinkRowAsync(conn, userId);
            int? coupleId = link.HasValue && link.Value.User2Id.HasValue ? link.Value.CoupleId : null;

            const string sql = @"
                DELETE FROM dbo.T_SavingsGoal
                WHERE GoalID = @GoalID
                  AND (UserID = @UserID OR (@CoupleID IS NOT NULL AND CoupleID = @CoupleID));";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@GoalID", goalId);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@CoupleID", (object?)coupleId ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync();
        }

        public async Task UnlinkAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                UPDATE dbo.T_CoupleLink
                SET User2ID = NULL
                WHERE User1ID = @UserID OR User2ID = @UserID;";

            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserID", userId);
            await cmd.ExecuteNonQueryAsync();
        }
    }
}
