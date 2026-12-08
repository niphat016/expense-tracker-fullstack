using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IUserRepository
    {
        Task<UserEntity?> GetByUsernameAsync(string username);
        Task<UserEntity?> GetByIdAsync(int userId);
        Task<List<(int UserID, string Username)>> GetAllUsersBasicAsync();
        Task<int> CreateUserAsync(string username, string passwordHash);
        Task UpdatePasswordHashAsync(int userId, string passwordHash);
        Task UpdateUsernameAsync(int userId, string username);
        Task UpdateProfileAsync(int userId, string? displayName, string? avatarUrl, bool updateAvatar);
        Task<string?> GetPromptPayIdAsync(int userId);
        Task UpdatePromptPayIdAsync(int userId, string? promptPayId);
    }
}
