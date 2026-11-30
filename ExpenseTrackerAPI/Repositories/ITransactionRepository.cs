using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ITransactionRepository
    {
        Task<List<TransactionDto>> GetAllAsync(int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate);
        Task AddAsync(TransactionRequest req);
        Task UpdateAsync(int id, TransactionRequest req);
        Task DeleteAsync(int id);
        Task<TransactionSummaryDto> GetSummaryAsync();
    }
}
