using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ITransactionRepository
    {
        Task<List<TransactionDto>> GetAllAsync(int userId, int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate);
        Task AddAsync(int userId, TransactionRequest req);
        Task UpdateAsync(int userId, int id, TransactionRequest req);
        Task DeleteAsync(int userId, int id);
        Task<TransactionSummaryDto> GetSummaryAsync(int userId);
        Task<List<TrashTransactionDto>> GetTrashAsync(int userId);
        Task<bool> RestoreAsync(int userId, int id);
        Task<(bool Deleted, string? ImageUrl, string? SlipUrl)> PermanentDeleteAsync(int userId, int id);
        Task<List<(string? ImageUrl, string? SlipUrl)>> CleanupExpiredTrashAsync();
    }
}
