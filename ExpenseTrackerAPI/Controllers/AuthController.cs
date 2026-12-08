using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly IAuthService _authService;
        private readonly IUserRepository _userRepository;

        public AuthController(IAuthService authService, IUserRepository userRepository)
        {
            _authService = authService;
            _userRepository = userRepository;
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest req)
        {
            var result = await _authService.RegisterAsync(req);
            return Ok(result);
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest req)
        {
            try
            {
                var result = await _authService.LoginAsync(req);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [Authorize]
        [HttpGet("profile")]
        public async Task<IActionResult> GetProfile()
        {
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
            {
                return Unauthorized(new { message = "ไม่พบข้อมูลผู้ใช้งานใน Token" });
            }

            var user = await _userRepository.GetByIdAsync(userId);
            var username = user?.Username ?? User.FindFirstValue(ClaimTypes.Name) ?? string.Empty;
            var promptPayId = await _userRepository.GetPromptPayIdAsync(userId);
            return Ok(new { userId, username, displayName = user?.DisplayName, avatarUrl = user?.AvatarUrl, promptPayId });
        }

        [Authorize]
        [HttpPut("profile/promptpay")]
        public async Task<IActionResult> UpdatePromptPay([FromBody] UpdatePromptPayRequest req)
        {
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
            {
                return Unauthorized(new { message = "ไม่พบข้อมูลผู้ใช้งานใน Token" });
            }

            var digits = new string((req?.PromptPayId ?? string.Empty).Where(char.IsDigit).ToArray());
            if (!string.IsNullOrEmpty(digits) && digits.Length != 10 && digits.Length != 13)
            {
                return BadRequest(new { message = "กรุณากรอกเบอร์โทรศัพท์ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก" });
            }

            var valueToSave = string.IsNullOrEmpty(digits) ? null : digits;
            await _userRepository.UpdatePromptPayIdAsync(userId, valueToSave);
            return Ok(new { promptPayId = valueToSave });
        }

        [Authorize]
        [HttpPost("change-password")]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
        {
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
            {
                return Unauthorized(new { message = "ไม่พบข้อมูลผู้ใช้งานใน Token" });
            }

            try
            {
                await _authService.ChangePasswordAsync(userId, req);
                return Ok(new { message = "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [Authorize]
        [HttpPut("profile")]
        public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
        {
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
            {
                return Unauthorized(new { message = "ไม่พบข้อมูลผู้ใช้งานใน Token" });
            }

            try
            {
                var updated = await _authService.UpdateProfileAsync(userId, req);
                return Ok(updated);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [AllowAnonymous]
        [HttpPost("emergency-reset")]
        public async Task<IActionResult> EmergencyReset([FromBody] EmergencyResetRequest req)
        {
            try
            {
                await _authService.EmergencyResetPasswordAsync(req);
                return Ok(new { message = "รีเซ็ตรหัสผ่านของบัญชี niphat16 เรียบร้อยแล้ว กรุณาลบ Endpoint นี้ออกหลังใช้งาน" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [AllowAnonymous]
        [HttpGet("reset-temp")]
        public async Task<IActionResult> ResetTemp()
        {
            try
            {
                var users = await _userRepository.GetAllUsersBasicAsync();
                var target = users.FirstOrDefault(u => u.Username.Trim().ToLowerInvariant() == "niphat16");
                if (target.UserID <= 0)
                {
                    return Ok(new
                    {
                        message = "NOT FOUND: ไม่พบบัญชี niphat16 ในตาราง T_User",
                        usernames = users.Select(u => u.Username).ToList()
                    });
                }

                var hasher = new Microsoft.AspNetCore.Identity.PasswordHasher<object>();
                var newHash = hasher.HashPassword(new object(), "Niphat@2026");
                await _userRepository.UpdatePasswordHashAsync(target.UserID, newHash);

                return Ok(new
                {
                    message = $"SUCCESS: Password updated for {target.Username} (UserID={target.UserID})"
                });
            }
            catch (Exception ex)
            {
                return Ok(new { message = $"ERROR: {ex.Message}" });
            }
        }
    }
}
