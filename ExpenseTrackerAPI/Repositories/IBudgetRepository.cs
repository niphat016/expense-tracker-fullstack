using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IBudgetRepository
    {
        Task<List<BudgetDto>> GetByUserIdAsync(int userId);
        Task UpsertOrDeleteAsync(int userId, int categoryId, decimal monthlyLimit);
        Task UpsertOrDeleteBatchAsync(int userId, IEnumerable<BudgetUpsertRequest> items);
    }
}
