using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class TransactionController : ControllerBase
    {
        private readonly ITransactionService _service;
        private readonly ISlipParserService _slipParserService;

        public TransactionController(ITransactionService service, ISlipParserService slipParserService)
        {
            _service = service;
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

        [HttpGet]
        public async Task<IActionResult> GetAll(
            [FromQuery] int? categoryId,
            [FromQuery] string? search,
            [FromQuery] string? paymentMethod,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var result = await _service.GetAllTransactionsAsync(GetCurrentUserId(), categoryId, search, paymentMethod, startDate, endDate);
            return Ok(result);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] TransactionRequest req)
        {
            await _service.CreateTransactionAsync(GetCurrentUserId(), req);
            return Ok(new { message = "บันทึกข้อมูลลง SQL สำเร็จ!" });
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(int id, [FromBody] TransactionRequest req)
        {
            await _service.UpdateTransactionAsync(GetCurrentUserId(), id, req);
            return Ok(new { message = "แก้ไขข้อมูลสำเร็จ!" });
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            await _service.DeleteTransactionAsync(GetCurrentUserId(), id);
            return Ok(new { message = "ลบข้อมูลสำเร็จ!" });
        }

        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            var summary = await _service.GetSummaryAsync(GetCurrentUserId());
            return Ok(summary);
        }

        [HttpPost("parse-slip")]
        public async Task<IActionResult> ParseSlip(IFormFile? file, CancellationToken cancellationToken)
        {
            var result = await _slipParserService.ParseSlipAsync(file, cancellationToken);
            return Ok(result);
        }
    }
}
