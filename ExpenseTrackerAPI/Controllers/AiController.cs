using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/ai")]
    [ApiController]
    [Authorize]
    public class AiController : ControllerBase
    {
        private readonly ISlipParserService _slipParserService;

        public AiController(ISlipParserService slipParserService)
        {
            _slipParserService = slipParserService;
        }

        private int GetCurrentUserId()
        {
            var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userIdClaim, out var userId) || userId <= 0)
            {
                throw new UnauthorizedAccessException("ไม่พบข้อมูลผู้ใช้งานใน Token กรุณาเข้าสู่ระบบใหม่");
            }
            return userId;
        }

        [HttpPost("spending-roast")]
        [HttpPost("/api/ai/spending-roast")]
        public async Task<IActionResult> SpendingRoast([FromBody] SpendingRoastRequest? req, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _slipParserService.GenerateSpendingRoastAsync(
                    GetCurrentUserId(),
                    req?.Persona,
                    cancellationToken);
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
            catch (HttpRequestException ex)
            {
                var statusCode = (int)(ex.StatusCode ?? System.Net.HttpStatusCode.BadGateway);
                return StatusCode(statusCode, new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message, detail = ex.InnerException?.Message });
            }
        }
    }
}
