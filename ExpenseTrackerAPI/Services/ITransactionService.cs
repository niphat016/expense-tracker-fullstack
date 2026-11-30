using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface ITransactionService
    {
        Task<List<TransactionDto>> GetAllTransactionsAsync(int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate);
        Task CreateTransactionAsync(TransactionRequest req);
        Task UpdateTransactionAsync(int id, TransactionRequest req);
        Task DeleteTransactionAsync(int id);
        Task<TransactionSummaryDto> GetSummaryAsync();
    }
}
