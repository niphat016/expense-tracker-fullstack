using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface IAuthService
    {
        Task<AuthResponseDto> RegisterAsync(RegisterRequest req);
        Task<AuthResponseDto> LoginAsync(LoginRequest req);
    }
}
