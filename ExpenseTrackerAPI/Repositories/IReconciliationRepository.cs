using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IReconciliationRepository
    {
        Task EnsureSchemaAsync();
        Task<ReconciliationOverviewDto> GetOverviewAsync(int userId);
        Task<ReconciliationDto> CreateAsync(int userId, CreateReconciliationRequest req);
        Task<bool> ReopenAsync(int userId, int reconciliationId);
    }
}
