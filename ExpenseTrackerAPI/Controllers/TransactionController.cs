using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class TransactionController : ControllerBase
    {
        private readonly TransactionService _service;

        // คุยกับผู้จัดการร้าน (Service) อย่างเดียว ไม่ยุ่งกับ SQL แล้ว
        public TransactionController(TransactionService service)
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
            try
            {
                await _service.CreateTransactionAsync(req);
                return Ok(new { message = "บันทึกข้อมูลลง SQL สำเร็จ!" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> Update(int id, [FromBody] TransactionRequest req)
        {
            try
            {
                await _service.UpdateTransactionAsync(id, req);
                return Ok(new { message = "แก้ไขข้อมูลสำเร็จ!" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                await _service.DeleteTransactionAsync(id);
                return Ok(new { message = "ลบข้อมูลสำเร็จ!" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            var summary = await _service.GetSummaryAsync();
            return Ok(summary);
        }
    }
}