using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface ITransactionService
    {
        Task<List<TransactionDto>> GetAllTransactionsAsync(int userId, int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate);
        Task CreateTransactionAsync(int userId, TransactionRequest req);
        Task UpdateTransactionAsync(int userId, int id, TransactionRequest req);
        Task DeleteTransactionAsync(int userId, int id);
        Task<TransactionSummaryDto> GetSummaryAsync(int userId);
    }
}
