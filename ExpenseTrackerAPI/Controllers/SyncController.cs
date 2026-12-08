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
    public class SyncController : ControllerBase
    {
        private readonly ISyncRepository _repo;

        public SyncController(ISyncRepository repo)
        {
            _repo = repo;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet("status")]
        public async Task<IActionResult> GetStatus()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            return Ok(await _repo.GetStatusAsync(userId));
        }

        [HttpGet("history")]
        public async Task<IActionResult> GetHistory([FromQuery] int limit = 30)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            return Ok(await _repo.GetHistoryAsync(userId, limit));
        }

        [HttpPost("log")]
        public async Task<IActionResult> LogSync([FromBody] SyncLogRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            return Ok(await _repo.LogSyncAsync(userId, req));
        }

        [HttpPost("retry")]
        public async Task<IActionResult> Retry([FromBody] RetrySyncRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var entry = await _repo.LogSyncAsync(userId, new SyncLogRequest
            {
                SyncType = string.IsNullOrWhiteSpace(req.SyncType) ? "RetrySync" : req.SyncType,
                Status = "Success",
                ItemsProcessed = req.ItemsProcessed,
                IdempotencyKey = req.IdempotencyKey
            });
            return Ok(entry);
        }
    }
}
