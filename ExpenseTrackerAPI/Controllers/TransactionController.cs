using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class TransactionController : ControllerBase
    {
        private readonly ITransactionService _service;

        // คุยผ่านใบสัญญา ITransactionService
        public TransactionController(ITransactionService service)
        {
            _service = service;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll(
            [FromQuery] int? categoryId,
            [FromQuery] string? search,
            [FromQuery] string? paymentMethod,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var result = await _service.GetAllTransactionsAsync(categoryId, search, paymentMethod, startDate, endDate);
            return Ok(result);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] TransactionRequest req)
        {
            await _service.CreateTransactionAsync(req);
            return Ok(new { message = "บันทึกข้อมูลลง SQL สำเร็จ!" });
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(int id, [FromBody] TransactionRequest req)
        {
            await _service.UpdateTransactionAsync(id, req);
            return Ok(new { message = "แก้ไขข้อมูลสำเร็จ!" });
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            await _service.DeleteTransactionAsync(id);
            return Ok(new { message = "ลบข้อมูลสำเร็จ!" });
        }

        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            var summary = await _service.GetSummaryAsync();
            return Ok(summary);
        }
    }
}
