using System;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class RecurringController : ControllerBase
    {
        private readonly IRecurringRepository _repo;

        public RecurringController(IRecurringRepository repo)
        {
            _repo = repo;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetOverview()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var data = await _repo.GetOverviewAsync(userId);
            return Ok(data);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] RecurringTransactionRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                var created = await _repo.CreateAsync(userId, req);
                return Ok(created);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] RecurringTransactionRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                var updated = await _repo.UpdateAsync(userId, id, req);
                return updated == null ? NotFound(new { message = "ไม่พบรายการประจำที่ต้องการแก้ไข" }) : Ok(updated);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPatch("{id:int}/toggle")]
        public async Task<IActionResult> Toggle(int id, [FromBody] ToggleRecurringRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var ok = await _repo.ToggleActiveAsync(userId, id, req.IsActive);
            return ok ? Ok(new { message = req.IsActive ? "เปิดใช้งานรายการประจำแล้ว" : "หยุดชั่วคราวแล้ว" }) : NotFound();
        }

        [HttpPost("{id:int}/skip")]
        public async Task<IActionResult> SkipNext(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var updated = await _repo.SkipNextAsync(userId, id);
            return updated == null ? NotFound() : Ok(updated);
        }

        [HttpPost("process-due")]
        public async Task<IActionResult> ProcessDue()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var res = await _repo.ProcessDueAsync(userId, DateTime.Today);
            return Ok(res);
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var ok = await _repo.DeleteAsync(userId, id);
            return ok ? Ok(new { message = "ลบรายการประจำเรียบร้อยแล้ว" }) : NotFound();
        }
    }
}
