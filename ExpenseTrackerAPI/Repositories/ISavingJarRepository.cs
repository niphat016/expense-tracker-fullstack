using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ISavingJarRepository
    {
        Task<List<SavingJarDto>> GetAllAsync(int userId);
        Task<SavingJarDto> CreateAsync(int userId, int? partnerUserId, CreateSavingJarRequest req);
        Task<(SavingJarDto Jar, int? OtherUserId)> DepositAsync(int userId, int jarId, decimal amount);
        Task<(bool Deleted, int? OtherUserId)> DeleteAsync(int userId, int jarId);
    }
}
