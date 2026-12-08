using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface ICoupleRepository
    {
        Task<CoupleStatusDto> GetOrCreateStatusAsync(int userId);
        Task<CoupleStatusDto> JoinByInviteCodeAsync(int userId, string inviteCode);
        Task UnlinkAsync(int userId);
        Task<CoupleIouSummaryDto> GetIousAsync(int userId);
        Task CreateIouAsync(int userId, CreateIouRequest req);
        Task SettleAllIousAsync(int userId);
        Task<List<SavingsGoalDto>> GetGoalsAsync(int userId);
        Task CreateGoalAsync(int userId, CreateSavingsGoalRequest req);
        Task<SavingsGoalDto> DepositGoalAsync(int userId, int goalId, decimal amount);
        Task DeleteGoalAsync(int userId, int goalId);
    }
}
