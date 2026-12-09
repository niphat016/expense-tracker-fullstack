using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public class WorldRepository : IWorldRepository
    {
        private readonly string _connectionString;
        private static bool _schemaReady = false;
        private static readonly object _schemaLock = new();
        private const int XpPerLevel = 120;

        public WorldRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");
        }

        public async Task EnsureSchemaAsync()
        {
            if (_schemaReady) return;
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string ddl = @"
                IF OBJECT_ID('dbo.T_WorldProfile', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldProfile (
                        WorldProfileId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        TotalXp INT NOT NULL CONSTRAINT DF_WorldProfile_TotalXp DEFAULT 0,
                        Level INT NOT NULL CONSTRAINT DF_WorldProfile_Level DEFAULT 1,
                        CurrentStreak INT NOT NULL CONSTRAINT DF_WorldProfile_Streak DEFAULT 0,
                        ActiveTitle NVARCHAR(100) NOT NULL CONSTRAINT DF_WorldProfile_Title DEFAULT N'นักสำรวจเกาะมรกต',
                        LastSyncedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldProfile_Synced DEFAULT SYSUTCDATETIME(),
                        CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldProfile_Created DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldProfile_UserId UNIQUE (UserId)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldRegionState', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldRegionState (
                        RegionStateId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        RegionCode NVARCHAR(64) NOT NULL,
                        IsVisited BIT NOT NULL CONSTRAINT DF_WorldRegion_Visited DEFAULT 0,
                        FirstVisitedAtUtc DATETIME2 NULL,
                        CONSTRAINT UQ_WorldRegion_User_Code UNIQUE (UserId, RegionCode)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldQuestClaim', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldQuestClaim (
                        QuestClaimId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        QuestCode NVARCHAR(64) NOT NULL,
                        PeriodKey NVARCHAR(32) NOT NULL,
                        XpAwarded INT NOT NULL,
                        ClaimedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldQuest_Claimed DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldQuest_User_Code_Period UNIQUE (UserId, QuestCode, PeriodKey)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldAchievementUnlock', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldAchievementUnlock (
                        AchievementUnlockId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        AchievementCode NVARCHAR(64) NOT NULL,
                        UnlockedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldAchievement_Unlocked DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldAchievement_User_Code UNIQUE (UserId, AchievementCode)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldCollectible', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldCollectible (
                        CollectibleId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        CollectibleCode NVARCHAR(64) NOT NULL,
                        DiscoveredAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldCollectible_Discovered DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldCollectible_User_Code UNIQUE (UserId, CollectibleCode)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldCompanion', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldCompanion (
                        CompanionId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Name NVARCHAR(50) NOT NULL CONSTRAINT DF_WorldCompanion_Name DEFAULT N'น้องมรกต',
                        SkinCode NVARCHAR(50) NOT NULL CONSTRAINT DF_WorldCompanion_Skin DEFAULT 'emerald-classic',
                        AccessoryCode NVARCHAR(50) NOT NULL CONSTRAINT DF_WorldCompanion_Accessory DEFAULT 'none',
                        AuraCode NVARCHAR(50) NOT NULL CONSTRAINT DF_WorldCompanion_Aura DEFAULT 'soft-glow',
                        UpdatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldCompanion_Updated DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldCompanion_UserId UNIQUE (UserId)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldRewardLedger', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldRewardLedger (
                        RewardLedgerId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        IdempotencyKey NVARCHAR(128) NOT NULL,
                        SourceType NVARCHAR(40) NOT NULL,
                        SourceCode NVARCHAR(64) NOT NULL,
                        XpDelta INT NOT NULL,
                        CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldLedger_Created DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_WorldRewardLedger_IdempotencyKey UNIQUE (IdempotencyKey)
                    );
                END;

                IF OBJECT_ID('dbo.T_WorldActivityHistory', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WorldActivityHistory (
                        ActivityId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        EventType NVARCHAR(40) NOT NULL,
                        TitleTh NVARCHAR(200) NOT NULL,
                        XpDelta INT NOT NULL DEFAULT 0,
                        CreatedAtUtc DATETIME2 NOT NULL CONSTRAINT DF_WorldActivity_Created DEFAULT SYSUTCDATETIME()
                    );
                    CREATE INDEX IX_WorldActivity_User_Created ON dbo.T_WorldActivityHistory (UserId, CreatedAtUtc DESC);
                END;
            ";

            using var cmd = new SqlCommand(ddl, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_schemaLock)
            {
                _schemaReady = true;
            }
        }

        private static (int level, int xpIntoLevel, int xpForNext) ComputeLevel(int totalXp)
        {
            var safeXp = Math.Max(0, totalXp);
            var level = 1 + (safeXp / XpPerLevel);
            var into = safeXp % XpPerLevel;
            return (level, into, XpPerLevel);
        }

        private static string GetTitleForLevel(int level) => level switch
        {
            >= 10 => "ผู้พิทักษ์อาณาจักรมรกต",
            >= 7 => "สถาปนิกแห่งความมั่งคั่ง",
            >= 5 => "นักวางแผนผู้เชี่ยวชาญ",
            >= 3 => "ผู้ดูแลสวนแห่งการออม",
            _ => "นักสำรวจเกาะมรกต"
        };

        private async Task EnsureUserRowsAsync(SqlConnection conn, int userId, SqlTransaction? tx = null)
        {
            const string sql = @"
                IF NOT EXISTS (SELECT 1 FROM dbo.T_WorldProfile WHERE UserId = @UserId)
                    INSERT INTO dbo.T_WorldProfile (UserId, TotalXp, Level, CurrentStreak, ActiveTitle)
                    VALUES (@UserId, 0, 1, 0, N'นักสำรวจเกาะมรกต');

                IF NOT EXISTS (SELECT 1 FROM dbo.T_WorldCompanion WHERE UserId = @UserId)
                    INSERT INTO dbo.T_WorldCompanion (UserId, Name, SkinCode, AccessoryCode, AuraCode)
                    VALUES (@UserId, N'น้องมรกต', 'emerald-classic', 'none', 'soft-glow');
            ";
            using var cmd = new SqlCommand(sql, conn, tx);
            cmd.Parameters.AddWithValue("@UserId", userId);
            await cmd.ExecuteNonQueryAsync();
        }

        private async Task<WorldFinancialSignalsDto> GetFinancialSignalsAsync(SqlConnection conn, int userId, SqlTransaction? tx = null)
        {
            var signals = new WorldFinancialSignalsDto();
            const string sql = @"
                DECLARE @TotalTrans INT = 0, @TodayTrans INT = 0, @WeekTrans INT = 0, @ActiveDays INT = 0;
                DECLARE @ActiveGoals INT = 0, @CompletedGoals INT = 0, @ActiveBudgets INT = 0;
                DECLARE @ReconCount INT = 0, @MilestoneCount INT = 0, @RecurringCount INT = 0;

                IF OBJECT_ID('dbo.T_Transaction', 'U') IS NOT NULL
                BEGIN
                    SELECT
                        @TotalTrans = COUNT(*),
                        @TodayTrans = SUM(CASE WHEN CAST(TransDate AS DATE) = CAST(GETDATE() AS DATE) THEN 1 ELSE 0 END),
                        @WeekTrans = SUM(CASE WHEN TransDate >= DATEADD(DAY, -7, GETDATE()) THEN 1 ELSE 0 END),
                        @ActiveDays = COUNT(DISTINCT CASE WHEN TransDate >= DATEADD(DAY, -30, GETDATE()) THEN CAST(TransDate AS DATE) END)
                    FROM dbo.T_Transaction
                    WHERE UserID = @UserId AND ISNULL(IsDeleted, 0) = 0;
                END

                IF OBJECT_ID('dbo.T_SavingsGoal', 'U') IS NOT NULL
                BEGIN
                    SELECT
                        @ActiveGoals = COUNT(*),
                        @CompletedGoals = SUM(CASE WHEN ISNULL(CurrentAmount, 0) >= ISNULL(TargetAmount, 1) AND ISNULL(TargetAmount, 0) > 0 THEN 1 ELSE 0 END)
                    FROM dbo.T_SavingsGoal
                    WHERE UserId = @UserId;
                END

                IF OBJECT_ID('dbo.T_Budget', 'U') IS NOT NULL
                    SELECT @ActiveBudgets = COUNT(*) FROM dbo.T_Budget WHERE UserID = @UserId;

                IF OBJECT_ID('dbo.T_Reconciliation', 'U') IS NOT NULL
                    SELECT @ReconCount = COUNT(*) FROM dbo.T_Reconciliation WHERE UserId = @UserId;

                IF OBJECT_ID('dbo.T_Milestone', 'U') IS NOT NULL
                    SELECT @MilestoneCount = COUNT(*) FROM dbo.T_Milestone WHERE UserId = @UserId;

                IF OBJECT_ID('dbo.T_RecurringTransaction', 'U') IS NOT NULL
                    SELECT @RecurringCount = COUNT(*) FROM dbo.T_RecurringTransaction WHERE UserId = @UserId AND ISNULL(IsActive, 1) = 1;

                SELECT
                    ISNULL(@TotalTrans, 0), ISNULL(@TodayTrans, 0), ISNULL(@WeekTrans, 0), ISNULL(@ActiveDays, 0),
                    ISNULL(@ActiveGoals, 0), ISNULL(@CompletedGoals, 0), ISNULL(@ActiveBudgets, 0),
                    ISNULL(@ReconCount, 0), ISNULL(@MilestoneCount, 0), ISNULL(@RecurringCount, 0);
            ";
            using var cmd = new SqlCommand(sql, conn, tx);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                signals.TotalTransactions = reader.GetInt32(0);
                signals.TransactionsToday = reader.GetInt32(1);
                signals.TransactionsThisWeek = reader.GetInt32(2);
                signals.ActiveDaysLast30 = reader.GetInt32(3);
                signals.ActiveSavingsGoals = reader.GetInt32(4);
                signals.CompletedSavingsGoals = reader.GetInt32(5);
                signals.ActiveBudgets = reader.GetInt32(6);
                signals.ReconciliationsCount = reader.GetInt32(7);
                signals.MilestonesCount = reader.GetInt32(8);
                signals.RecurringRulesCount = reader.GetInt32(9);
            }
            return signals;
        }

        private async Task<bool> TryAwardXpAsync(
            SqlConnection conn,
            SqlTransaction tx,
            int userId,
            string idempotencyKey,
            string sourceType,
            string sourceCode,
            int xpDelta,
            string activityTitleTh)
        {
            const string insertLedgerSql = @"
                IF NOT EXISTS (SELECT 1 FROM dbo.T_WorldRewardLedger WHERE IdempotencyKey = @IdemKey)
                BEGIN
                    INSERT INTO dbo.T_WorldRewardLedger (UserId, IdempotencyKey, SourceType, SourceCode, XpDelta)
                    VALUES (@UserId, @IdemKey, @SourceType, @SourceCode, @XpDelta);

                    UPDATE dbo.T_WorldProfile
                    SET TotalXp = TotalXp + @XpDelta,
                        LastSyncedAtUtc = SYSUTCDATETIME()
                    WHERE UserId = @UserId;

                    INSERT INTO dbo.T_WorldActivityHistory (UserId, EventType, TitleTh, XpDelta)
                    VALUES (@UserId, @SourceType, @TitleTh, @XpDelta);

                    SELECT 1;
                END
                ELSE
                    SELECT 0;
            ";

            using var cmd = new SqlCommand(insertLedgerSql, conn, tx);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@IdemKey", idempotencyKey);
            cmd.Parameters.AddWithValue("@SourceType", sourceType);
            cmd.Parameters.AddWithValue("@SourceCode", sourceCode);
            cmd.Parameters.AddWithValue("@XpDelta", xpDelta);
            cmd.Parameters.AddWithValue("@TitleTh", activityTitleTh);
            var inserted = Convert.ToInt32(await cmd.ExecuteScalarAsync()) == 1;

            if (inserted)
            {
                const string readXpSql = "SELECT TotalXp FROM dbo.T_WorldProfile WHERE UserId = @UserId;";
                using var readCmd = new SqlCommand(readXpSql, conn, tx);
                readCmd.Parameters.AddWithValue("@UserId", userId);
                var totalXp = Convert.ToInt32(await readCmd.ExecuteScalarAsync());
                var (lvl, _, _) = ComputeLevel(totalXp);
                var title = GetTitleForLevel(lvl);

                const string updLevelSql = "UPDATE dbo.T_WorldProfile SET Level = @Lvl, ActiveTitle = @Title WHERE UserId = @UserId;";
                using var updCmd = new SqlCommand(updLevelSql, conn, tx);
                updCmd.Parameters.AddWithValue("@Lvl", lvl);
                updCmd.Parameters.AddWithValue("@Title", title);
                updCmd.Parameters.AddWithValue("@UserId", userId);
                await updCmd.ExecuteNonQueryAsync();
            }

            return inserted;
        }

        private async Task<WorldProfileDto> ReadProfileAsync(SqlConnection conn, int userId, SqlTransaction? tx = null)
        {
            const string sql = @"
                SELECT p.UserId, p.TotalXp, p.CurrentStreak, p.LastSyncedAtUtc,
                    (SELECT COUNT(*) FROM dbo.T_WorldQuestClaim q WHERE q.UserId = p.UserId),
                    (SELECT COUNT(*) FROM dbo.T_WorldAchievementUnlock a WHERE a.UserId = p.UserId),
                    (SELECT COUNT(*) FROM dbo.T_WorldCollectible c WHERE c.UserId = p.UserId)
                FROM dbo.T_WorldProfile p
                WHERE p.UserId = @UserId;
            ";
            using var cmd = new SqlCommand(sql, conn, tx);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                var totalXp = reader.GetInt32(1);
                var (lvl, into, next) = ComputeLevel(totalXp);
                return new WorldProfileDto
                {
                    UserId = reader.GetInt32(0),
                    Level = lvl,
                    TotalXp = totalXp,
                    XpIntoLevel = into,
                    XpForNextLevel = next,
                    CurrentStreak = reader.GetInt32(2),
                    ActiveTitle = GetTitleForLevel(lvl),
                    LastSyncedAtUtc = reader.GetDateTime(3),
                    CompletedQuestsCount = reader.GetInt32(4),
                    UnlockedAchievementsCount = reader.GetInt32(5),
                    DiscoveredCollectiblesCount = reader.GetInt32(6)
                };
            }
            return new WorldProfileDto { UserId = userId };
        }

        private async Task SyncAutoAchievementsAsync(
            SqlConnection conn,
            SqlTransaction tx,
            int userId,
            WorldFinancialSignalsDto signals)
        {
            var definitions = GetAchievementDefinitions(signals);
            foreach (var def in definitions)
            {
                if (def.CurrentProgress >= def.TargetProgress)
                {
                    const string checkSql = "SELECT COUNT(*) FROM dbo.T_WorldAchievementUnlock WHERE UserId = @UserId AND AchievementCode = @Code;";
                    using var checkCmd = new SqlCommand(checkSql, conn, tx);
                    checkCmd.Parameters.AddWithValue("@UserId", userId);
                    checkCmd.Parameters.AddWithValue("@Code", def.Code);
                    var exists = Convert.ToInt32(await checkCmd.ExecuteScalarAsync()) > 0;
                    if (!exists)
                    {
                        const string insSql = "INSERT INTO dbo.T_WorldAchievementUnlock (UserId, AchievementCode) VALUES (@UserId, @Code);";
                        using var insCmd = new SqlCommand(insSql, conn, tx);
                        insCmd.Parameters.AddWithValue("@UserId", userId);
                        insCmd.Parameters.AddWithValue("@Code", def.Code);
                        await insCmd.ExecuteNonQueryAsync();

                        await TryAwardXpAsync(
                            conn, tx, userId,
                            $"achievement:{userId}:{def.Code}",
                            "achievement",
                            def.Code,
                            def.XpReward,
                            $"ปลดล็อกความสำเร็จ: {def.TitleTh}");
                    }
                }
            }
        }

        public async Task<WorldStateDto> GetWorldStateAsync(int userId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            await EnsureUserRowsAsync(conn, userId, tx);
            var signals = await GetFinancialSignalsAsync(conn, userId, tx);

            // Keep streak synced with active days
            const string updStreakSql = "UPDATE dbo.T_WorldProfile SET CurrentStreak = @Streak, LastSyncedAtUtc = SYSUTCDATETIME() WHERE UserId = @UserId;";
            using (var sCmd = new SqlCommand(updStreakSql, conn, tx))
            {
                sCmd.Parameters.AddWithValue("@Streak", signals.ActiveDaysLast30);
                sCmd.Parameters.AddWithValue("@UserId", userId);
                await sCmd.ExecuteNonQueryAsync();
            }

            await SyncAutoAchievementsAsync(conn, tx, userId, signals);
            tx.Commit();

            var profile = await ReadProfileAsync(conn, userId);
            var visitedRegions = await ReadVisitedRegionsAsync(conn, userId);
            var unlockedAchievements = await ReadUnlockedAchievementsAsync(conn, userId);
            var discoveredCollectibles = await ReadDiscoveredCollectiblesAsync(conn, userId);
            var claimedQuests = await ReadClaimedQuestsAsync(conn, userId);

            var regions = BuildRegions(profile.Level, signals, visitedRegions, unlockedAchievements.Count, discoveredCollectibles.Count);
            profile.UnlockedRegionsCount = regions.Count(r => r.IsUnlocked);

            var quests = BuildQuests(signals, claimedQuests);
            var achievements = BuildAchievements(signals, unlockedAchievements);
            var collectibles = BuildCollectibles(regions, signals, discoveredCollectibles);
            var companion = await BuildCompanionAsync(conn, userId, profile, signals);
            var events = BuildEvents();
            var storyChapters = BuildStoryChapters(profile.Level, regions);
            var history = await ReadHistoryAsync(conn, userId, 25);

            return new WorldStateDto
            {
                Profile = profile,
                Regions = regions,
                Quests = quests,
                Achievements = achievements,
                Collectibles = collectibles,
                Companion = companion,
                Events = events,
                StoryChapters = storyChapters,
                RecentHistory = history,
                Signals = signals
            };
        }

        public async Task<List<WorldRegionDto>> GetMapAsync(int userId)
        {
            var state = await GetWorldStateAsync(userId);
            return state.Regions;
        }

        public async Task<bool> VisitRegionAsync(int userId, string regionCode)
        {
            await EnsureSchemaAsync();
            var state = await GetWorldStateAsync(userId);
            var region = state.Regions.FirstOrDefault(r => r.Code.Equals(regionCode, StringComparison.OrdinalIgnoreCase));
            if (region == null || !region.IsUnlocked) return false;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            const string sql = @"
                IF NOT EXISTS (SELECT 1 FROM dbo.T_WorldRegionState WHERE UserId = @UserId AND RegionCode = @Code)
                    INSERT INTO dbo.T_WorldRegionState (UserId, RegionCode, IsVisited, FirstVisitedAtUtc)
                    VALUES (@UserId, @Code, 1, SYSUTCDATETIME());
                ELSE
                    UPDATE dbo.T_WorldRegionState SET IsVisited = 1, FirstVisitedAtUtc = ISNULL(FirstVisitedAtUtc, SYSUTCDATETIME())
                    WHERE UserId = @UserId AND RegionCode = @Code;
            ";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Code", region.Code);
            await cmd.ExecuteNonQueryAsync();
            return true;
        }

        public async Task<List<WorldQuestDto>> GetQuestsAsync(int userId)
        {
            var state = await GetWorldStateAsync(userId);
            return state.Quests;
        }

        public async Task<ClaimQuestResponseDto> ClaimQuestAsync(int userId, string questCode)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            await EnsureUserRowsAsync(conn, userId, tx);
            var signals = await GetFinancialSignalsAsync(conn, userId, tx);
            var claimed = await ReadClaimedQuestsAsync(conn, userId, tx);
            var quests = BuildQuests(signals, claimed);

            var quest = quests.FirstOrDefault(q => q.Code.Equals(questCode, StringComparison.OrdinalIgnoreCase));
            if (quest == null)
            {
                tx.Rollback();
                return new ClaimQuestResponseDto { Success = false, Message = "ไม่พบภารกิจที่ระบุ" };
            }

            if (quest.IsClaimed)
            {
                tx.Rollback();
                var currentProfile = await ReadProfileAsync(conn, userId);
                return new ClaimQuestResponseDto
                {
                    Success = true,
                    AlreadyClaimed = true,
                    Message = "รับรางวัลภารกิจนี้ไปแล้ว",
                    XpAwarded = 0,
                    Profile = currentProfile
                };
            }

            if (!quest.IsCompleted)
            {
                tx.Rollback();
                return new ClaimQuestResponseDto { Success = false, Message = "ภารกิจยังไม่สำเร็จตามเงื่อนไข" };
            }

            const string insertClaimSql = @"
                INSERT INTO dbo.T_WorldQuestClaim (UserId, QuestCode, PeriodKey, XpAwarded)
                VALUES (@UserId, @Code, @PeriodKey, @Xp);
            ";
            using (var cmd = new SqlCommand(insertClaimSql, conn, tx))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@Code", quest.Code);
                cmd.Parameters.AddWithValue("@PeriodKey", quest.PeriodKey);
                cmd.Parameters.AddWithValue("@Xp", quest.XpReward);
                await cmd.ExecuteNonQueryAsync();
            }

            var idemKey = $"quest:{userId}:{quest.Code}:{quest.PeriodKey}";
            var awarded = await TryAwardXpAsync(conn, tx, userId, idemKey, "quest", quest.Code, quest.XpReward, $"สำเร็จภารกิจ: {quest.TitleTh}");

            tx.Commit();
            var updatedProfile = await ReadProfileAsync(conn, userId);
            return new ClaimQuestResponseDto
            {
                Success = true,
                AlreadyClaimed = !awarded,
                Message = awarded ? $"รับรางวัล +{quest.XpReward} XP สำเร็จ!" : "รับรางวัลไปแล้ว",
                XpAwarded = awarded ? quest.XpReward : 0,
                Profile = updatedProfile
            };
        }

        public async Task<List<WorldAchievementDto>> GetAchievementsAsync(int userId)
        {
            var state = await GetWorldStateAsync(userId);
            return state.Achievements;
        }

        public async Task<List<WorldCollectibleDto>> GetCollectionsAsync(int userId)
        {
            var state = await GetWorldStateAsync(userId);
            return state.Collectibles;
        }

        public async Task<DiscoverCollectibleResponseDto> DiscoverCollectibleAsync(int userId, string collectibleCode)
        {
            await EnsureSchemaAsync();
            var state = await GetWorldStateAsync(userId);
            var item = state.Collectibles.FirstOrDefault(c => c.Code.Equals(collectibleCode, StringComparison.OrdinalIgnoreCase));
            if (item == null)
            {
                return new DiscoverCollectibleResponseDto { Success = false, Message = "ไม่พบของสะสมที่ระบุ" };
            }

            if (item.IsDiscovered)
            {
                return new DiscoverCollectibleResponseDto
                {
                    Success = true,
                    AlreadyDiscovered = true,
                    Message = "ค้นพบของสะสมนี้ไปแล้ว",
                    XpAwarded = 0,
                    Collectible = item,
                    Profile = state.Profile
                };
            }

            if (!item.CanDiscover)
            {
                return new DiscoverCollectibleResponseDto { Success = false, Message = $"ยังไม่ผ่านเงื่อนไข: {item.DiscoverHintTh}" };
            }

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            using var tx = conn.BeginTransaction();

            const string insSql = "INSERT INTO dbo.T_WorldCollectible (UserId, CollectibleCode) VALUES (@UserId, @Code);";
            using (var cmd = new SqlCommand(insSql, conn, tx))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@Code", item.Code);
                await cmd.ExecuteNonQueryAsync();
            }

            const int discoverXp = 45;
            var awarded = await TryAwardXpAsync(
                conn, tx, userId,
                $"collectible:{userId}:{item.Code}",
                "collectible",
                item.Code,
                discoverXp,
                $"ค้นพบของสะสม: {item.NameTh}");

            tx.Commit();
            item.IsDiscovered = true;
            item.CanDiscover = false;
            item.DiscoveredAtUtc = DateTime.UtcNow;

            var updatedProfile = await ReadProfileAsync(conn, userId);
            return new DiscoverCollectibleResponseDto
            {
                Success = true,
                AlreadyDiscovered = false,
                Message = $"ค้นพบ {item.NameTh} สำเร็จ (+{discoverXp} XP)",
                XpAwarded = awarded ? discoverXp : 0,
                Collectible = item,
                Profile = updatedProfile
            };
        }

        public async Task<WorldCompanionDto> GetCompanionAsync(int userId)
        {
            var state = await GetWorldStateAsync(userId);
            return state.Companion;
        }

        public async Task<WorldCompanionDto> UpdateCompanionAsync(int userId, UpdateCompanionRequest request)
        {
            await EnsureSchemaAsync();
            var state = await GetWorldStateAsync(userId);
            var cosmetics = state.Companion.Cosmetics;

            var nextName = string.IsNullOrWhiteSpace(request.Name) ? state.Companion.Name : request.Name.Trim();
            if (nextName.Length > 30) nextName = nextName[..30];

            var skin = string.IsNullOrWhiteSpace(request.SkinCode) ? state.Companion.SkinCode : request.SkinCode.Trim();
            var accessory = string.IsNullOrWhiteSpace(request.AccessoryCode) ? state.Companion.AccessoryCode : request.AccessoryCode.Trim();
            var aura = string.IsNullOrWhiteSpace(request.AuraCode) ? state.Companion.AuraCode : request.AuraCode.Trim();

            if (!cosmetics.Any(c => c.Slot == "skin" && c.Code == skin && c.IsUnlocked))
                throw new InvalidOperationException("สกินที่เลือกยังไม่ถูกปลดล็อก");
            if (!cosmetics.Any(c => c.Slot == "accessory" && c.Code == accessory && c.IsUnlocked))
                throw new InvalidOperationException("เครื่องประดับที่เลือกยังไม่ถูกปลดล็อก");
            if (!cosmetics.Any(c => c.Slot == "aura" && c.Code == aura && c.IsUnlocked))
                throw new InvalidOperationException("ออร่าที่เลือกยังไม่ถูกปลดล็อก");

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            const string sql = @"
                UPDATE dbo.T_WorldCompanion
                SET Name = @Name, SkinCode = @Skin, AccessoryCode = @Acc, AuraCode = @Aura, UpdatedAtUtc = SYSUTCDATETIME()
                WHERE UserId = @UserId;
            ";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@Name", nextName);
            cmd.Parameters.AddWithValue("@Skin", skin);
            cmd.Parameters.AddWithValue("@Acc", accessory);
            cmd.Parameters.AddWithValue("@Aura", aura);
            await cmd.ExecuteNonQueryAsync();

            return await GetCompanionAsync(userId);
        }

        public Task<List<WorldEventDto>> GetEventsAsync(int userId)
        {
            return Task.FromResult(BuildEvents());
        }

        public async Task<List<WorldActivityDto>> GetHistoryAsync(int userId, int limit = 30)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();
            return await ReadHistoryAsync(conn, userId, limit);
        }

        private async Task<HashSet<string>> ReadVisitedRegionsAsync(SqlConnection conn, int userId)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using var cmd = new SqlCommand("SELECT RegionCode FROM dbo.T_WorldRegionState WHERE UserId = @UserId AND IsVisited = 1;", conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync()) set.Add(r.GetString(0));
            return set;
        }

        private async Task<Dictionary<string, DateTime>> ReadUnlockedAchievementsAsync(SqlConnection conn, int userId)
        {
            var dict = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
            using var cmd = new SqlCommand("SELECT AchievementCode, UnlockedAtUtc FROM dbo.T_WorldAchievementUnlock WHERE UserId = @UserId;", conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync()) dict[r.GetString(0)] = r.GetDateTime(1);
            return dict;
        }

        private async Task<Dictionary<string, DateTime>> ReadDiscoveredCollectiblesAsync(SqlConnection conn, int userId)
        {
            var dict = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
            using var cmd = new SqlCommand("SELECT CollectibleCode, DiscoveredAtUtc FROM dbo.T_WorldCollectible WHERE UserId = @UserId;", conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync()) dict[r.GetString(0)] = r.GetDateTime(1);
            return dict;
        }

        private async Task<HashSet<string>> ReadClaimedQuestsAsync(SqlConnection conn, int userId, SqlTransaction? tx = null)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            using var cmd = new SqlCommand("SELECT QuestCode + '|' + PeriodKey FROM dbo.T_WorldQuestClaim WHERE UserId = @UserId;", conn, tx);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync()) set.Add(r.GetString(0));
            return set;
        }

        private async Task<List<WorldActivityDto>> ReadHistoryAsync(SqlConnection conn, int userId, int limit)
        {
            var list = new List<WorldActivityDto>();
            using var cmd = new SqlCommand($"SELECT TOP ({Math.Clamp(limit, 1, 100)}) ActivityId, EventType, TitleTh, XpDelta, CreatedAtUtc FROM dbo.T_WorldActivityHistory WHERE UserId = @UserId ORDER BY CreatedAtUtc DESC;", conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                list.Add(new WorldActivityDto
                {
                    ActivityId = r.GetInt32(0),
                    EventType = r.GetString(1),
                    TitleTh = r.GetString(2),
                    XpDelta = r.GetInt32(3),
                    CreatedAtUtc = r.GetDateTime(4)
                });
            }
            return list;
        }

        private static string GetStageLabel(int stage) => stage switch
        {
            5 => "แลนด์มาร์กเรืองแสง (ขั้น 5)",
            4 => "อาคารสมบูรณ์ (ขั้น 4)",
            3 => "กำลังก่อสร้าง (ขั้น 3)",
            2 => "วางรากฐาน (ขั้น 2)",
            _ => "พื้นที่เริ่มต้น (ขั้น 1)"
        };

        private static int ComputeStage(int value, int step2, int step3, int step4, int step5)
        {
            if (value >= step5) return 5;
            if (value >= step4) return 4;
            if (value >= step3) return 3;
            if (value >= step2) return 2;
            return 1;
        }

        private static List<WorldRegionDto> BuildRegions(
            int level,
            WorldFinancialSignalsDto s,
            HashSet<string> visited,
            int achievementsUnlocked,
            int collectiblesDiscovered)
        {
            var regions = new List<WorldRegionDto>
            {
                new()
                {
                    Code = "emerald-village",
                    NameTh = "หมู่บ้านมรกต",
                    NameEn = "Emerald Village",
                    DescriptionTh = "ศูนย์กลางอันอบอุ่นของเกาะ เติบโตตามวินัยการบันทึกรายรับรายจ่ายประจำวัน",
                    ThemeColor = "#10B981",
                    OrderIndex = 1,
                    RequiredLevel = 1,
                    IsUnlocked = true,
                    IsVisited = visited.Contains("emerald-village") || true,
                    UnlockRequirementTh = "เปิดใช้งานตั้งแต่วันแรก",
                    Landmarks = new()
                    {
                        CreateLandmark("village-hall", "emerald-village", "ศาลาการเงินมรกต", "พัฒนาตามจำนวนรายการที่บันทึกทั้งหมด", ComputeStage(s.TotalTransactions, 1, 5, 15, 30), Math.Min(100, s.TotalTransactions * 100 / 30), $"บันทึก {s.TotalTransactions}/30 รายการ"),
                        CreateLandmark("lantern-square", "emerald-village", "ลานโคมไฟวินัย", "สว่างไสวตามจำนวนวันที่บันทึกต่อเนื่อง", ComputeStage(s.ActiveDaysLast30, 1, 3, 7, 14), Math.Min(100, s.ActiveDaysLast30 * 100 / 14), $"บันทึก {s.ActiveDaysLast30}/14 วัน")
                    }
                },
                new()
                {
                    Code = "savings-forest",
                    NameTh = "ป่าแห่งการออม",
                    NameEn = "Savings Forest",
                    DescriptionTh = "ผืนป่าเขียวขจีที่ต้นไม้ทุกต้นเติบโตจากเป้าหมายการออมของคุณ",
                    ThemeColor = "#059669",
                    OrderIndex = 2,
                    RequiredLevel = 1,
                    IsUnlocked = level >= 1 || s.ActiveSavingsGoals >= 1,
                    IsVisited = visited.Contains("savings-forest"),
                    UnlockRequirementTh = "เลเวล 1 หรือมีเป้าหมายออมเงิน",
                    Landmarks = new()
                    {
                        CreateLandmark("elder-tree", "savings-forest", "ต้นไม้ออมทรัพย์พันปี", "เติบโตตามจำนวนเป้าหมายการออมที่ตั้งไว้", ComputeStage(s.ActiveSavingsGoals + s.CompletedSavingsGoals * 2, 1, 2, 3, 5), Math.Min(100, (s.ActiveSavingsGoals + s.CompletedSavingsGoals) * 25), $"เป้าหมายออม {s.ActiveSavingsGoals} รายการ")
                    }
                },
                new()
                {
                    Code = "crystal-lake",
                    NameTh = "ทะเลสาบคริสตัล",
                    NameEn = "Crystal Lake",
                    DescriptionTh = "ผืนน้ำใสสะท้อนความสมดุลของงบประมาณและการวางแผนรายเดือน",
                    ThemeColor = "#38BDF8",
                    OrderIndex = 3,
                    RequiredLevel = 2,
                    IsUnlocked = level >= 2 || s.ActiveBudgets >= 1 || s.ActiveDaysLast30 >= 3,
                    IsVisited = visited.Contains("crystal-lake"),
                    UnlockRequirementTh = "เลเวล 2 หรือตั้งงบประมาณอย่างน้อย 1 หมวด",
                    Landmarks = new()
                    {
                        CreateLandmark("balance-fountain", "crystal-lake", "น้ำพุสมดุลงบประมาณ", "พัฒนาเมื่อคุณตั้งงบประมาณเพื่อดูแลค่าใช้จ่าย", ComputeStage(s.ActiveBudgets, 1, 2, 3, 5), Math.Min(100, s.ActiveBudgets * 20), $"งบประมาณ {s.ActiveBudgets}/5 หมวด")
                    }
                },
                new()
                {
                    Code = "achievement-mountain",
                    NameTh = "ขุนเขาแห่งความสำเร็จ",
                    NameEn = "Achievement Mountain",
                    DescriptionTh = "ยอดเขาสูงตระหง่านที่เป็นประจักษ์พยานของหมุดหมายสำคัญ",
                    ThemeColor = "#F59E0B",
                    OrderIndex = 4,
                    RequiredLevel = 3,
                    IsUnlocked = level >= 3 || s.TotalTransactions >= 10 || achievementsUnlocked >= 2,
                    IsVisited = visited.Contains("achievement-mountain"),
                    UnlockRequirementTh = "เลเวล 3 หรือบันทึกครบ 10 รายการ",
                    Landmarks = new()
                    {
                        CreateLandmark("summit-beacon", "achievement-mountain", "ประภาคารยอดเขา", "ส่องแสงเมื่อปลดล็อกความสำเร็จเพิ่มขึ้น", ComputeStage(achievementsUnlocked, 1, 2, 4, 6), Math.Min(100, achievementsUnlocked * 100 / 6), $"ความสำเร็จ {achievementsUnlocked}/6")
                    }
                },
                new()
                {
                    Code = "dream-district",
                    NameTh = "ย่านแห่งความฝัน",
                    NameEn = "Dream District",
                    DescriptionTh = "ย่านสถาปัตยกรรมอบอุ่นสำหรับผู้ที่วางแผนเป้าหมายระยะยาวและรายการประจำ",
                    ThemeColor = "#A78BFA",
                    OrderIndex = 5,
                    RequiredLevel = 4,
                    IsUnlocked = level >= 4 || s.CompletedSavingsGoals >= 1 || s.RecurringRulesCount >= 1,
                    IsVisited = visited.Contains("dream-district"),
                    UnlockRequirementTh = "เลเวล 4 หรือสร้างรายการประจำ / ออมสำเร็จ",
                    Landmarks = new()
                    {
                        CreateLandmark("clockwork-observatory", "dream-district", "หอดูดาวแผนอัตโนมัติ", "ทำงานสม่ำเสมอตามจำนวนรายการประจำ", ComputeStage(s.RecurringRulesCount + s.CompletedSavingsGoals, 1, 2, 4, 6), Math.Min(100, (s.RecurringRulesCount + s.CompletedSavingsGoals) * 20), $"รายการประจำ {s.RecurringRulesCount} รายการ")
                    }
                },
                new()
                {
                    Code = "adventure-harbor",
                    NameTh = "ท่าเรือผจญภัย",
                    NameEn = "Adventure Harbor",
                    DescriptionTh = "ท่าเรือแห่งการตรวจสอบความถูกต้องและการกระทบยอดบัญชีอย่างแม่นยำ",
                    ThemeColor = "#2DD4BF",
                    OrderIndex = 6,
                    RequiredLevel = 5,
                    IsUnlocked = level >= 5 || s.ReconciliationsCount >= 1,
                    IsVisited = visited.Contains("adventure-harbor"),
                    UnlockRequirementTh = "เลเวล 5 หรือกระทบยอดบัญชีอย่างน้อย 1 ครั้ง",
                    Landmarks = new()
                    {
                        CreateLandmark("compass-pier", "adventure-harbor", "ท่าเรือเข็มทิศเที่ยงตรง", "อัปเกรดทุกครั้งที่กระทบยอดบัญชีสำเร็จ", ComputeStage(s.ReconciliationsCount, 1, 2, 3, 5), Math.Min(100, s.ReconciliationsCount * 20), $"กระทบยอด {s.ReconciliationsCount}/5 ครั้ง")
                    }
                },
                new()
                {
                    Code = "collectors-garden",
                    NameTh = "สวนนักสะสม",
                    NameEn = "Collectors' Garden",
                    DescriptionTh = "เรือนกระจกแห่งพฤกษชาติและวัตถุหายากที่รวบรวมจากทั่วเกาะ",
                    ThemeColor = "#F472B6",
                    OrderIndex = 7,
                    RequiredLevel = 6,
                    IsUnlocked = level >= 6 || collectiblesDiscovered >= 3,
                    IsVisited = visited.Contains("collectors-garden"),
                    UnlockRequirementTh = "เลเวล 6 หรือค้นพบของสะสม 3 ชิ้น",
                    Landmarks = new()
                    {
                        CreateLandmark("botanical-dome", "collectors-garden", "โดมแก้วพฤกษชาติ", "บานสะพรั่งตามจำนวนของสะสมที่ค้นพบ", ComputeStage(collectiblesDiscovered, 1, 3, 5, 8), Math.Min(100, collectiblesDiscovered * 100 / 8), $"ของสะสม {collectiblesDiscovered}/8 ชิ้น")
                    }
                },
                new()
                {
                    Code = "future-expansion",
                    NameTh = "ดินแดนแห่งอนาคต",
                    NameEn = "Future Expansion Zone",
                    DescriptionTh = "เขตแดนลอยฟ้าสำหรับนักการเงินระดับตำนานที่พร้อมต่อยอดสู่อนาคต",
                    ThemeColor = "#F4C76A",
                    OrderIndex = 8,
                    RequiredLevel = 8,
                    IsUnlocked = level >= 8 || achievementsUnlocked >= 5,
                    IsVisited = visited.Contains("future-expansion"),
                    UnlockRequirementTh = "เลเวล 8 หรือปลดล็อก 5 ความสำเร็จ",
                    Landmarks = new()
                    {
                        CreateLandmark("sky-citadel", "future-expansion", "ป้อมปราการลอยฟ้า", "สัญลักษณ์สูงสุดแห่งเสถียรภาพทางการเงิน", ComputeStage(level, 8, 9, 10, 12), Math.Min(100, level * 10), $"เลเวล {level}/12")
                    }
                }
            };
            return regions;
        }

        private static WorldLandmarkDto CreateLandmark(string code, string region, string name, string desc, int stage, int pct, string metric) =>
            new()
            {
                Code = code,
                RegionCode = region,
                NameTh = name,
                DescriptionTh = desc,
                Stage = stage,
                MaxStage = 5,
                StageLabelTh = GetStageLabel(stage),
                ProgressPercent = pct,
                LinkedMetricTh = metric
            };

        private static List<WorldQuestDto> BuildQuests(WorldFinancialSignalsDto s, HashSet<string> claimed)
        {
            var todayKey = DateTime.UtcNow.ToString("yyyy-MM-dd");
            var weekKey = $"{DateTime.UtcNow:yyyy}-W{System.Globalization.ISOWeek.GetWeekOfYear(DateTime.UtcNow):D2}";
            const string milestoneKey = "lifetime";

            var list = new List<WorldQuestDto>
            {
                MakeQuest("daily-log-1", "บันทึกการเงินประจำวัน", "บันทึกรายรับหรือรายจ่ายอย่างน้อย 1 รายการในวันนี้", "daily", 40, Math.Min(1, s.TransactionsToday), 1, todayKey, claimed),
                MakeQuest("weekly-active-3", "นักบันทึกสม่ำเสมอ", "บันทึกรายการในสัปดาห์นี้อย่างน้อย 3 รายการ", "weekly", 75, Math.Min(3, s.TransactionsThisWeek), 3, weekKey, claimed),
                MakeQuest("milestone-first-goal", "ผู้ตั้งเป้าหมายการออม", "สร้างเป้าหมายการออมในระบบอย่างน้อย 1 เป้าหมาย", "milestone", 80, Math.Min(1, s.ActiveSavingsGoals), 1, milestoneKey, claimed),
                MakeQuest("milestone-budget-1", "ผู้พิทักษ์งบประมาณ", "กำหนดงบประมาณรายหมวดหมู่อย่างน้อย 1 หมวด", "milestone", 80, Math.Min(1, s.ActiveBudgets), 1, milestoneKey, claimed),
                MakeQuest("milestone-reconcile-1", "นักบัญชีเที่ยงตรง", "ทำการกระทบยอดบัญชี (Reconciliation) สำเร็จ 1 ครั้ง", "milestone", 100, Math.Min(1, s.ReconciliationsCount), 1, milestoneKey, claimed),
                MakeQuest("milestone-10-trans", "รากฐานที่มั่นคง", "มีประวัติบันทึกรายการสะสมครบ 10 รายการ", "milestone", 120, Math.Min(10, s.TotalTransactions), 10, milestoneKey, claimed)
            };
            return list;
        }

        private static WorldQuestDto MakeQuest(
            string code, string title, string desc, string category, int xp,
            int progress, int target, string periodKey, HashSet<string> claimed)
        {
            var isClaimed = claimed.Contains($"{code}|{periodKey}");
            var isCompleted = progress >= target;
            return new WorldQuestDto
            {
                Code = code,
                TitleTh = title,
                DescriptionTh = desc,
                Category = category,
                XpReward = xp,
                CurrentProgress = progress,
                TargetProgress = target,
                IsCompleted = isCompleted,
                IsClaimed = isClaimed,
                CanClaim = isCompleted && !isClaimed,
                PeriodKey = periodKey
            };
        }

        private static List<WorldAchievementDto> GetAchievementDefinitions(WorldFinancialSignalsDto s) => new()
        {
            new() { Code = "first-step", TitleTh = "ก้าวแรกสู่เกาะมรกต", DescriptionTh = "บันทึกรายการการเงินรายการแรกของคุณ", IconName = "footprints", Rarity = "common", XpReward = 50, CurrentProgress = Math.Min(1, s.TotalTransactions), TargetProgress = 1 },
            new() { Code = "steady-scribe", TitleTh = "นักจดบันทึกผู้มุ่งมั่น", DescriptionTh = "บันทึกรายการครบ 15 รายการ", IconName = "book-open", Rarity = "rare", XpReward = 90, CurrentProgress = Math.Min(15, s.TotalTransactions), TargetProgress = 15 },
            new() { Code = "goal-architect", TitleTh = "สถาปนิกแห่งความฝัน", DescriptionTh = "สร้างเป้าหมายการออมอย่างน้อย 1 เป้าหมาย", IconName = "target", Rarity = "common", XpReward = 60, CurrentProgress = Math.Min(1, s.ActiveSavingsGoals), TargetProgress = 1 },
            new() { Code = "budget-guardian", TitleTh = "ผู้พิทักษ์งบประมาณ", DescriptionTh = "ตั้งงบประมาณอย่างน้อย 2 หมวดหมู่", IconName = "shield-check", Rarity = "rare", XpReward = 100, CurrentProgress = Math.Min(2, s.ActiveBudgets), TargetProgress = 2 },
            new() { Code = "consistency-7", TitleTh = "วินัย 7 วัน", DescriptionTh = "มีวันที่มีการบันทึกอย่างน้อย 7 วันใน 30 วันล่าสุด", IconName = "flame", Rarity = "epic", XpReward = 140, CurrentProgress = Math.Min(7, s.ActiveDaysLast30), TargetProgress = 7 },
            new() { Code = "master-auditor", TitleTh = "ยอดนักตรวจสอบบัญชี", DescriptionTh = "กระทบยอดบัญชีสำเร็จอย่างน้อย 1 ครั้ง", IconName = "scale", Rarity = "epic", XpReward = 120, CurrentProgress = Math.Min(1, s.ReconciliationsCount), TargetProgress = 1 }
        };

        private static List<WorldAchievementDto> BuildAchievements(WorldFinancialSignalsDto s, Dictionary<string, DateTime> unlocked)
        {
            var list = GetAchievementDefinitions(s);
            foreach (var item in list)
            {
                if (unlocked.TryGetValue(item.Code, out var dt))
                {
                    item.IsUnlocked = true;
                    item.UnlockedAtUtc = dt;
                }
            }
            return list;
        }

        private static List<WorldCollectibleDto> BuildCollectibles(
            List<WorldRegionDto> regions,
            WorldFinancialSignalsDto s,
            Dictionary<string, DateTime> discovered)
        {
            var unlockedSet = regions.Where(r => r.IsUnlocked).Select(r => r.Code).ToHashSet(StringComparer.OrdinalIgnoreCase);

            var items = new List<(string code, string name, string cat, string rarity, string desc, string lore, string region, bool cond, string hint)>
            {
                ("emerald-seed", "เมล็ดพันธุ์มรกต", "flora", "common", "เมล็ดเรืองแสงที่เป็นจุดเริ่มต้นของหมู่บ้าน", "ตำนานเล่าว่าเมล็ดนี้เติบโตจากความตั้งใจในการวางแผนการเงินครั้งแรก", "emerald-village", unlockedSet.Contains("emerald-village"), "ปลดล็อกหมู่บ้านมรกต"),
                ("lantern-moss", "มอสโคมไฟ", "flora", "common", "มอสสีเขียวอ่อนที่เรืองแสงยามค่ำคืน", "มักขึ้นตามลานโคมไฟของนักบันทึกที่มีวินัย", "emerald-village", s.TotalTransactions >= 3, "บันทึกรายการครบ 3 รายการ"),
                ("golden-acorn", "ลูกโอ๊กทองคำ", "treasure", "rare", "ผลโอ๊กที่เก็บสะสมความมั่งคั่งจากป่าแห่งการออม", "สัญลักษณ์ของการออมที่ค่อยๆ เติบโตทีละน้อยอย่างมั่นคง", "savings-forest", unlockedSet.Contains("savings-forest") && s.ActiveSavingsGoals >= 1, "ปลดล็อกป่าแห่งการออมและมีเป้าหมายออม"),
                ("crystal-drop", "หยดน้ำคริสตัล", "mineral", "rare", "หยดน้ำบริสุทธิ์จากใจกลางทะเลสาบคริสตัล", "สะท้อนความสมดุลระหว่างรายรับและรายจ่าย", "crystal-lake", unlockedSet.Contains("crystal-lake"), "ปลดล็อกทะเลสาบคริสตัล"),
                ("summit-feather", "ขนนกยอดเขา", "artifact", "epic", "ขนนกสีทองอร่ามจากประภาคารขุนเขา", "มอบแด่ผู้ที่ก้าวข้ามหมุดหมายความสำเร็จ", "achievement-mountain", unlockedSet.Contains("achievement-mountain"), "ปลดล็อกขุนเขาแห่งความสำเร็จ"),
                ("starlight-compass", "เข็มทิศแสงดาว", "artifact", "epic", "เข็มทิศนำทางที่เที่ยงตรงเสมอ", "เครื่องมือคู่ใจของนักตรวจสอบยอดบัญชี", "adventure-harbor", unlockedSet.Contains("adventure-harbor"), "ปลดล็อกท่าเรือผจญภัย"),
                ("chrono-flower", "ดอกไม้นาฬิกา", "flora", "rare", "ดอกไม้ที่บานตรงเวลาทุกเดือน", "เติบโตจากรายการประจำที่วางแผนไว้ล่วงหน้า", "dream-district", unlockedSet.Contains("dream-district"), "ปลดล็อกย่านแห่งความฝัน"),
                ("aurora-prism", "ปริซึมแสงเหนือ", "legendary", "legendary", "อัญมณีแห่งดินแดนลอยฟ้า", "ส่องประกายเจ็ดสีเมื่ออาณาจักรการเงินมั่นคง", "future-expansion", unlockedSet.Contains("future-expansion"), "ปลดล็อกดินแดนแห่งอนาคต")
            };

            return items.Select(i =>
            {
                var isDisc = discovered.TryGetValue(i.code, out var dt);
                return new WorldCollectibleDto
                {
                    Code = i.code,
                    NameTh = i.name,
                    Category = i.cat,
                    Rarity = i.rarity,
                    DescriptionTh = i.desc,
                    LoreTh = i.lore,
                    RegionCode = i.region,
                    IsDiscovered = isDisc,
                    CanDiscover = !isDisc && i.cond,
                    DiscoverHintTh = i.hint,
                    DiscoveredAtUtc = isDisc ? dt : null
                };
            }).ToList();
        }

        private async Task<WorldCompanionDto> BuildCompanionAsync(
            SqlConnection conn,
            int userId,
            WorldProfileDto profile,
            WorldFinancialSignalsDto s)
        {
            var dto = new WorldCompanionDto();
            using var cmd = new SqlCommand("SELECT Name, SkinCode, AccessoryCode, AuraCode FROM dbo.T_WorldCompanion WHERE UserId = @UserId;", conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            if (await r.ReadAsync())
            {
                dto.Name = r.GetString(0);
                dto.SkinCode = r.GetString(1);
                dto.AccessoryCode = r.GetString(2);
                dto.AuraCode = r.GetString(3);
            }

            if (s.TransactionsToday > 0)
            {
                dto.Mood = "celebrating";
                dto.GreetingTh = $"เยี่ยมมาก! วันนี้คุณบันทึกรายการแล้ว {s.TransactionsToday} รายการ เกาะของเราสดใสขึ้นเยอะเลย!";
            }
            else if (s.ActiveSavingsGoals > 0)
            {
                dto.Mood = "greeting";
                dto.GreetingTh = $"สวัสดีครับ! เป้าหมายออมเงินของคุณกำลังเติบโต อย่าลืมแวะดูภารกิจประจำวันนะครับ";
            }
            else
            {
                dto.Mood = "thinking";
                dto.GreetingTh = "ลองตั้งเป้าหมายออมเงินหรือบันทึกรายการวันนี้ เพื่อปลุกพลังให้เกาะมรกตกันเถอะ!";
            }

            dto.Cosmetics = new()
            {
                new() { Code = "emerald-classic", Slot = "skin", NameTh = "มรกตดั้งเดิม", DescriptionTh = "โทนสีเขียวมรกตอบอุ่น", IsUnlocked = true, UnlockHintTh = "เริ่มต้น" },
                new() { Code = "golden-meadow", Slot = "skin", NameTh = "ทุ่งหญ้าสีทอง", DescriptionTh = "ขนสีทองอ่อนประกายแสงแดด", IsUnlocked = profile.Level >= 3, UnlockHintTh = "ปลดล็อกที่เลเวล 3" },
                new() { Code = "aurora-spirit", Slot = "skin", NameTh = "วิญญาณแสงเหนือ", DescriptionTh = "สีเทอร์ควอยซ์เรืองแสง", IsUnlocked = profile.Level >= 6, UnlockHintTh = "ปลดล็อกที่เลเวล 6" },

                new() { Code = "none", Slot = "accessory", NameTh = "ไม่สวมใส่", DescriptionTh = "ลุคธรรมชาติ", IsUnlocked = true, UnlockHintTh = "เริ่มต้น" },
                new() { Code = "leaf-crown", Slot = "accessory", NameTh = "มงกุฎใบไม้", DescriptionTh = "มงกุฎใบมรกตสดใส", IsUnlocked = s.ActiveSavingsGoals >= 1 || profile.Level >= 2, UnlockHintTh = "มีเป้าหมายออม หรือเลเวล 2" },
                new() { Code = "explorer-scarf", Slot = "accessory", NameTh = "ผ้าพันคอนักสำรวจ", DescriptionTh = "ผ้าพันคอสีทองสำหรับนักเดินทาง", IsUnlocked = profile.Level >= 4, UnlockHintTh = "ปลดล็อกที่เลเวล 4" },

                new() { Code = "soft-glow", Slot = "aura", NameTh = "แสงอุ่นอ่อน", DescriptionTh = "รัศมีสีเขียวมรกตอ่อนโยน", IsUnlocked = true, UnlockHintTh = "เริ่มต้น" },
                new() { Code = "firefly-dance", Slot = "aura", NameTh = "หิ่งห้อยเริงระบำ", DescriptionTh = "ละอองแสงหิ่งห้อยรอบตัว", IsUnlocked = s.ActiveDaysLast30 >= 3 || profile.Level >= 3, UnlockHintTh = "บันทึกครบ 3 วัน หรือเลเวล 3" }
            };

            return dto;
        }

        private static List<WorldEventDto> BuildEvents()
        {
            var now = DateTime.UtcNow;
            var monthStart = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
            var monthEnd = monthStart.AddMonths(1).AddDays(-1);
            return new()
            {
                new()
                {
                    Code = "emerald-bloom",
                    TitleTh = "เทศกาลมรกตผลิบาน",
                    DescriptionTh = "ช่วงเวลาแห่งการสร้างวินัยทางการเงิน บันทึกรายการทุกวันเพื่อรับ XP จากภารกิจประจำวัน",
                    ThemeColor = "#10B981",
                    StartDate = monthStart,
                    EndDate = monthEnd,
                    IsActive = true,
                    BonusSummaryTh = "ภารกิจรายวันและของสะสมประจำเกาะเปิดให้ค้นหาแล้ว"
                },
                new()
                {
                    Code = "savings-harvest",
                    TitleTh = "ฤดูกาลเก็บเกี่ยวการออม",
                    DescriptionTh = "ตั้งเป้าหมายออมเงินและดูแลงบประมาณเพื่อพัฒนาต้นไม้ออมทรัพย์ในป่าแห่งการออม",
                    ThemeColor = "#F4C76A",
                    StartDate = monthStart,
                    EndDate = monthEnd,
                    IsActive = true,
                    BonusSummaryTh = "ปลดล็อกเครื่องประดับมงกุฎใบไม้เมื่อมีเป้าหมายการออม"
                }
            };
        }

        private static List<WorldStoryChapterDto> BuildStoryChapters(int level, List<WorldRegionDto> regions)
        {
            var unlocked = regions.Where(r => r.IsUnlocked).Select(r => r.Code).ToHashSet(StringComparer.OrdinalIgnoreCase);
            return new()
            {
                new() { ChapterNumber = 1, Code = "ch-1", TitleTh = "บทที่ 1: จุดเริ่มต้นใหม่", NarrativeTh = "เกาะมรกตตื่นขึ้นจากความตั้งใจแรกในการจดบันทึกการเงินของคุณ ศาลาเล็กๆ เริ่มมีแสงไฟอบอุ่น", UnlockHintTh = "เริ่มต้นการเดินทาง", IsUnlocked = true },
                new() { ChapterNumber = 2, Code = "ch-2", TitleTh = "บทที่ 2: สวนแห่งแรก", NarrativeTh = "ต้นกล้าในป่าแห่งการออมเริ่มผลิใบ เมื่อคุณตั้งเป้าหมายเพื่ออนาคตของตัวเอง", UnlockHintTh = "ปลดล็อกป่าแห่งการออม", IsUnlocked = unlocked.Contains("savings-forest") },
                new() { ChapterNumber = 3, Code = "ch-3", TitleTh = "บทที่ 3: หมู่บ้านตื่นขึ้น", NarrativeTh = "เสียงหัวเราะและโคมไฟแห่งวินัยส่องสว่างไปทั่วหมู่บ้านมรกต", UnlockHintTh = "เลเวล 2 ขึ้นไป", IsUnlocked = level >= 2 },
                new() { ChapterNumber = 4, Code = "ch-4", TitleTh = "บทที่ 4: ทะเลสาบคริสตัล", NarrativeTh = "ผืนน้ำใสสะท้อนความสมดุลระหว่างรายรับและงบประมาณที่วางไว้อย่างรอบคอบ", UnlockHintTh = "ปลดล็อกทะเลสาบคริสตัล", IsUnlocked = unlocked.Contains("crystal-lake") },
                new() { ChapterNumber = 5, Code = "ch-5", TitleTh = "บทที่ 5: ย่านแห่งความฝัน", NarrativeTh = "หอดูดาวและสะพานเชื่อมย่านแห่งความฝันเปิดออกสำหรับนักวางแผนระยะยาว", UnlockHintTh = "ปลดล็อกย่านแห่งความฝัน", IsUnlocked = unlocked.Contains("dream-district") },
                new() { ChapterNumber = 6, Code = "ch-6", TitleTh = "บทที่ 6: เทศกาลมรกตอันยิ่งใหญ่", NarrativeTh = "ทั้งเกาะเฉลิมฉลองความมั่นคงทางการเงินและวินัยอันยั่งยืนของคุณ", UnlockHintTh = "ปลดล็อกดินแดนแห่งอนาคต", IsUnlocked = unlocked.Contains("future-expansion") }
            };
        }
    }
}
