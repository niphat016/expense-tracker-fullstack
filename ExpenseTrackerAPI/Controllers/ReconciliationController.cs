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
    public class ReconciliationController : ControllerBase
    {
        private readonly IReconciliationRepository _repo;

        public ReconciliationController(IReconciliationRepository repo)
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
        public async Task<IActionResult> Create([FromBody] CreateReconciliationRequest req)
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

        [HttpPost("{id:int}/reopen")]
        public async Task<IActionResult> Reopen(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var ok = await _repo.ReopenAsync(userId, id);
            return ok ? Ok(new { message = "เปิดการตรวจสอบรายการใหม่แล้ว" }) : NotFound();
        }
    }
}
