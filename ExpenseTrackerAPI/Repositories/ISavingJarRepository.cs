using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ISavingJarRepository
    {
        Task<List<SavingJarDto>> GetAllAsync(int userId);
        Task<SavingJarDto> CreateAsync(int userId, int? partnerUserId, CreateSavingJarRequest req);
        Task<(SavingJarDto Jar, int? OtherUserId)> UpdateAsync(int userId, int jarId, UpdateSavingJarRequest req);
        Task<(SavingJarDto Jar, int? OtherUserId)> DepositAsync(int userId, int jarId, decimal amount, bool deductFromBalance);
        Task<(SavingJarDto Jar, int? OtherUserId)> UpdateLogAsync(int userId, int logId, decimal newAmount);
        Task<(SavingJarDto Jar, int? OtherUserId)> DeleteLogAsync(int userId, int logId);
        Task<(bool Deleted, int? OtherUserId)> DeleteAsync(int userId, int jarId);
    }
}
