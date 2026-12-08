using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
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

        [EnableRateLimiting("auth")]
        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest req)
        {
            var result = await _authService.RegisterAsync(req);
            return Ok(result);
        }

        [EnableRateLimiting("auth")]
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
    }
}
