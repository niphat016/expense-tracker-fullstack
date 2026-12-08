using System.Collections.Generic;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ISyncRepository
    {
        Task EnsureSchemaAsync();
        Task<SyncStatusDto> GetStatusAsync(int userId);
        Task<List<SyncHistoryDto>> GetHistoryAsync(int userId, int limit = 30);
        Task<SyncHistoryDto> LogSyncAsync(int userId, SyncLogRequest req);
    }
}
