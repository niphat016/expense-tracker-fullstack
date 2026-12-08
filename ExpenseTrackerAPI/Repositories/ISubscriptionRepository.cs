using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ISubscriptionRepository
    {
        Task EnsureSchemaAsync();
        Task<SubscriptionOverviewDto> GetOverviewAsync(int userId);
        Task<SubscriptionDto> CreateAsync(int userId, SubscriptionRequest req);
        Task<SubscriptionDto?> UpdateAsync(int userId, int id, SubscriptionRequest req);
        Task<bool> SetStatusAsync(int userId, int id, string status);
        Task<bool> DeleteAsync(int userId, int id);
        Task<int> ProcessDueAsync(int? userId, System.DateTime asOfDate);
    }
}
