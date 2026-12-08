using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IUserRepository
    {
        Task<UserEntity?> GetByUsernameAsync(string username);
        Task<int> CreateUserAsync(string username, string passwordHash);
        Task<string?> GetPromptPayIdAsync(int userId);
        Task UpdatePromptPayIdAsync(int userId, string? promptPayId);
    }
}
