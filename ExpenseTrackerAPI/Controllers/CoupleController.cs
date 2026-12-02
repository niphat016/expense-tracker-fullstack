using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/couple")]
    [ApiController]
    [Authorize]
    public class CoupleController : ControllerBase
    {
        private readonly ICoupleRepository _coupleRepository;
        private readonly ISlipParserService _slipParserService;

        public CoupleController(ICoupleRepository coupleRepository, ISlipParserService slipParserService)
        {
            _coupleRepository = coupleRepository;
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

        [HttpGet("status")]
        public async Task<IActionResult> GetStatus()
        {
            try
            {
                var status = await _coupleRepository.GetOrCreateStatusAsync(GetCurrentUserId());
                return Ok(status);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("join")]
        public async Task<IActionResult> Join([FromBody] JoinCoupleRequest req)
        {
            try
            {
                var status = await _coupleRepository.JoinByInviteCodeAsync(GetCurrentUserId(), req.InviteCode);
                return Ok(status);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpGet("ious")]
        public async Task<IActionResult> GetIous()
        {
            try
            {
                var summary = await _coupleRepository.GetIousAsync(GetCurrentUserId());
                return Ok(summary);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("ious")]
        public async Task<IActionResult> CreateIou([FromBody] CreateIouRequest req)
        {
            try
            {
                await _coupleRepository.CreateIouAsync(GetCurrentUserId(), req);
                return Ok(new { message = "บันทึกรายการสำรองจ่ายเรียบร้อยแล้ว" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("ious/settle")]
        public async Task<IActionResult> SettleIous()
        {
            try
            {
                await _coupleRepository.SettleAllIousAsync(GetCurrentUserId());
                return Ok(new { message = "เคลียร์ยอดค้างทั้งหมดเรียบร้อยแล้ว" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("parse-text")]
        public async Task<IActionResult> ParseText([FromBody] ParseTextRequest? req, CancellationToken cancellationToken)
        {
            try
            {
                var userId = GetCurrentUserId();
                var currentUsername = User.FindFirstValue(ClaimTypes.Name) ?? $"User#{userId}";
                var coupleStatus = await _coupleRepository.GetOrCreateStatusAsync(userId);
                var goals = await _coupleRepository.GetGoalsAsync(userId);
                var result = await _slipParserService.ParseCoupleTextAsync(
                    req?.Text,
                    currentUsername,
                    coupleStatus,
                    goals,
                    cancellationToken);
                return Ok(result);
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
                return StatusCode(500, new { message = $"เกิดข้อผิดพลาดในการวิเคราะห์ข้อความ: {ex.Message}" });
            }
        }

        [HttpGet("goals")]
        public async Task<IActionResult> GetGoals()
        {
            try
            {
                var goals = await _coupleRepository.GetGoalsAsync(GetCurrentUserId());
                return Ok(goals);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("goals")]
        public async Task<IActionResult> CreateGoal([FromBody] CreateSavingsGoalRequest req)
        {
            try
            {
                await _coupleRepository.CreateGoalAsync(GetCurrentUserId(), req);
                return Ok(new { message = "สร้างกระปุกออมเงินเรียบร้อยแล้ว" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost("goals/{id:int}/deposit")]
        public async Task<IActionResult> DepositGoal(int id, [FromBody] DepositGoalRequest req)
        {
            try
            {
                var updated = await _coupleRepository.DepositGoalAsync(GetCurrentUserId(), id, req.Amount);
                return Ok(updated);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpDelete("goals/{id:int}")]
        public async Task<IActionResult> DeleteGoal(int id)
        {
            try
            {
                await _coupleRepository.DeleteGoalAsync(GetCurrentUserId(), id);
                return Ok(new { message = "ลบกระปุกออมเงินเรียบร้อยแล้ว" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }
    }
}
