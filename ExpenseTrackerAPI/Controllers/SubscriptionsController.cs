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
    public class SubscriptionsController : ControllerBase
    {
        private readonly ISubscriptionRepository _repo;

        public SubscriptionsController(ISubscriptionRepository repo)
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
            return Ok(await _repo.GetOverviewAsync(userId));
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] SubscriptionRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                return Ok(await _repo.CreateAsync(userId, req));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] SubscriptionRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                var updated = await _repo.UpdateAsync(userId, id, req);
                return updated == null ? NotFound() : Ok(updated);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPatch("{id:int}/status")]
        public async Task<IActionResult> SetStatus(int id, [FromBody] UpdateSubscriptionStatusRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                var ok = await _repo.SetStatusAsync(userId, id, req.Status);
                return ok ? Ok(new { message = "อัปเดตสถานะสมาชิกแล้ว" }) : NotFound();
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("process-due")]
        public async Task<IActionResult> ProcessDue()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var createdCount = await _repo.ProcessDueAsync(userId, DateTime.Today);
            return Ok(new { createdCount });
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var ok = await _repo.DeleteAsync(userId, id);
            return ok ? Ok(new { message = "ลบรายการสมาชิกแล้ว" }) : NotFound();
        }
    }
}
