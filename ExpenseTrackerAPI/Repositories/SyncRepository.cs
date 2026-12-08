using System;
using System.Collections.Generic;
using System.Data;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public class SyncRepository : ISyncRepository
    {
        private readonly string _connectionString;
        private static bool _schemaReady = false;
        private static readonly object _schemaLock = new();

        public SyncRepository(IConfiguration configuration)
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
                IF OBJECT_ID('dbo.T_SyncHistory', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_SyncHistory (
                        SyncId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        SyncType NVARCHAR(40) NOT NULL,
                        Status NVARCHAR(30) NOT NULL,
                        ItemsProcessed INT NOT NULL CONSTRAINT DF_Sync_Items DEFAULT 0,
                        ErrorMessage NVARCHAR(500) NULL,
                        IdempotencyKey NVARCHAR(120) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Sync_Created DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (
                    SELECT 1 FROM sys.indexes
                    WHERE name = 'UX_T_SyncHistory_User_IdemKey'
                      AND object_id = OBJECT_ID('dbo.T_SyncHistory')
                )
                BEGIN
                    CREATE UNIQUE INDEX UX_T_SyncHistory_User_IdemKey
                    ON dbo.T_SyncHistory (UserId, IdempotencyKey)
                    WHERE IdempotencyKey IS NOT NULL;
                END;";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_schemaLock)
            {
                _schemaReady = true;
            }
        }

        public async Task<SyncStatusDto> GetStatusAsync(int userId)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            int txCount = 0;
            const string cntSql = "SELECT COUNT(1) FROM dbo.T_Transaction WHERE UserID = @UserId AND ISNULL(IsDeleted, 0) = 0;";
            using (var cmd = new SqlCommand(cntSql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                txCount = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            }

            var history = await GetHistoryAsync(userId, 20);
            var lastSuccess = history.Find(h => h.Status == "Success")?.CreatedAt;

            return new SyncStatusDto
            {
                ServerTimeUtc = DateTime.UtcNow.ToString("o"),
                DatabaseConnected = true,
                TransactionCount = txCount,
                LastSuccessfulSyncAt = lastSuccess,
                RecentHistory = history
            };
        }

        public async Task<List<SyncHistoryDto>> GetHistoryAsync(int userId, int limit = 30)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT TOP (@Limit) SyncId, UserId, SyncType, Status, ItemsProcessed, ErrorMessage, IdempotencyKey, CreatedAt
                FROM dbo.T_SyncHistory
                WHERE UserId = @UserId
                ORDER BY CreatedAt DESC, SyncId DESC;";

            var list = new List<SyncHistoryDto>();
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.Add("@Limit", SqlDbType.Int).Value = Math.Clamp(limit, 1, 100);
            cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(MapDto(reader));
            }
            return list;
        }

        public async Task<SyncHistoryDto> LogSyncAsync(int userId, SyncLogRequest req)
        {
            await EnsureSchemaAsync();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            var idemKey = string.IsNullOrWhiteSpace(req.IdempotencyKey) ? null : req.IdempotencyKey.Trim();
            if (idemKey != null)
            {
                const string findSql = @"
                    SELECT SyncId, UserId, SyncType, Status, ItemsProcessed, ErrorMessage, IdempotencyKey, CreatedAt
                    FROM dbo.T_SyncHistory
                    WHERE UserId = @UserId AND IdempotencyKey = @IdemKey;";
                using var fCmd = new SqlCommand(findSql, conn);
                fCmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                fCmd.Parameters.Add("@IdemKey", SqlDbType.NVarChar, 120).Value = idemKey;
                using var fReader = await fCmd.ExecuteReaderAsync();
                if (await fReader.ReadAsync())
                {
                    return MapDto(fReader);
                }
            }

            const string insSql = @"
                INSERT INTO dbo.T_SyncHistory (UserId, SyncType, Status, ItemsProcessed, ErrorMessage, IdempotencyKey)
                OUTPUT INSERTED.SyncId
                VALUES (@UserId, @SyncType, @Status, @ItemsProcessed, @ErrorMessage, @IdemKey);";

            int newId;
            using (var cmd = new SqlCommand(insSql, conn))
            {
                cmd.Parameters.Add("@UserId", SqlDbType.Int).Value = userId;
                cmd.Parameters.Add("@SyncType", SqlDbType.NVarChar, 40).Value = string.IsNullOrWhiteSpace(req.SyncType) ? "ManualSync" : req.SyncType.Trim();
                cmd.Parameters.Add("@Status", SqlDbType.NVarChar, 30).Value = string.IsNullOrWhiteSpace(req.Status) ? "Success" : req.Status.Trim();
                cmd.Parameters.Add("@ItemsProcessed", SqlDbType.Int).Value = Math.Max(0, req.ItemsProcessed);
                cmd.Parameters.Add("@ErrorMessage", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.ErrorMessage) ? DBNull.Value : req.ErrorMessage.Trim();
                cmd.Parameters.Add("@IdemKey", SqlDbType.NVarChar, 120).Value = (object?)idemKey ?? DBNull.Value;
                newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            }

            const string getSql = @"
                SELECT SyncId, UserId, SyncType, Status, ItemsProcessed, ErrorMessage, IdempotencyKey, CreatedAt
                FROM dbo.T_SyncHistory WHERE SyncId = @SyncId;";
            using var gCmd = new SqlCommand(getSql, conn);
            gCmd.Parameters.Add("@SyncId", SqlDbType.Int).Value = newId;
            using var reader = await gCmd.ExecuteReaderAsync();
            await reader.ReadAsync();
            return MapDto(reader);
        }

        private static SyncHistoryDto MapDto(SqlDataReader reader)
        {
            return new SyncHistoryDto
            {
                SyncId = reader.GetInt32(0),
                UserId = reader.GetInt32(1),
                SyncType = reader.GetString(2),
                Status = reader.GetString(3),
                ItemsProcessed = reader.GetInt32(4),
                ErrorMessage = reader.IsDBNull(5) ? null : reader.GetString(5),
                IdempotencyKey = reader.IsDBNull(6) ? null : reader.GetString(6),
                CreatedAt = reader.GetDateTime(7).ToString("o")
            };
        }
    }
}
