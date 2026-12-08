using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface IAuthService
    {
        Task<AuthResponseDto> RegisterAsync(RegisterRequest req);
        Task<AuthResponseDto> LoginAsync(LoginRequest req);
        Task ChangePasswordAsync(int userId, ChangePasswordRequest req);
        Task<AuthResponseDto> UpdateProfileAsync(int userId, UpdateProfileRequest req);
        Task EmergencyResetPasswordAsync(EmergencyResetRequest req);
    }
}
