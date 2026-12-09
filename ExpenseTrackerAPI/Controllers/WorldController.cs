using System;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Hubs;
using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.SignalR;

namespace ExpenseTrackerAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/world")]
    public class WorldController : ControllerBase
    {
        private readonly IWorldRepository _worldRepository;
        private readonly IHubContext<CoupleSyncHub> _hubContext;

        public WorldController(IWorldRepository worldRepository, IHubContext<CoupleSyncHub> hubContext)
        {
            _worldRepository = worldRepository;
            _hubContext = hubContext;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId) && userId > 0;
        }

        [HttpGet("state")]
        public async Task<IActionResult> GetState()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var state = await _worldRepository.GetWorldStateAsync(userId);
            return Ok(state);
        }

        [HttpGet("map")]
        public async Task<IActionResult> GetMap()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var regions = await _worldRepository.GetMapAsync(userId);
            return Ok(regions);
        }

        [HttpPost("regions/{code}/visit")]
        public async Task<IActionResult> VisitRegion(string code)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var ok = await _worldRepository.VisitRegionAsync(userId, code);
            if (!ok) return BadRequest(new { message = "โซนนี้ยังไม่ปลดล็อกหรือไม่มีอยู่ในแผนที่" });
            return Ok(new { success = true });
        }

        [HttpGet("quests")]
        public async Task<IActionResult> GetQuests()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var quests = await _worldRepository.GetQuestsAsync(userId);
            return Ok(quests);
        }

        [EnableRateLimiting("ai")]
        [HttpPost("quests/{code}/claim")]
        public async Task<IActionResult> ClaimQuest(string code)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var result = await _worldRepository.ClaimQuestAsync(userId, code);
            if (!result.Success) return BadRequest(result);
            if (!result.AlreadyClaimed)
            {
                await _hubContext.Clients.Group($"user-{userId}").SendAsync("WorldProgressUpdated", new { source = "quest", code, xp = result.XpAwarded });
            }
            return Ok(result);
        }

        [HttpGet("achievements")]
        public async Task<IActionResult> GetAchievements()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var items = await _worldRepository.GetAchievementsAsync(userId);
            return Ok(items);
        }

        [HttpGet("collections")]
        public async Task<IActionResult> GetCollections()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var items = await _worldRepository.GetCollectionsAsync(userId);
            return Ok(items);
        }

        [EnableRateLimiting("ai")]
        [HttpPost("collections/{code}/discover")]
        public async Task<IActionResult> DiscoverCollectible(string code)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var result = await _worldRepository.DiscoverCollectibleAsync(userId, code);
            if (!result.Success) return BadRequest(result);
            if (!result.AlreadyDiscovered)
            {
                await _hubContext.Clients.Group($"user-{userId}").SendAsync("WorldProgressUpdated", new { source = "collectible", code, xp = result.XpAwarded });
            }
            return Ok(result);
        }

        [HttpGet("companion")]
        public async Task<IActionResult> GetCompanion()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var companion = await _worldRepository.GetCompanionAsync(userId);
            return Ok(companion);
        }

        [HttpPut("companion/customization")]
        public async Task<IActionResult> UpdateCompanion([FromBody] UpdateCompanionRequest request)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            try
            {
                var updated = await _worldRepository.UpdateCompanionAsync(userId, request ?? new UpdateCompanionRequest());
                return Ok(updated);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpGet("events")]
        public async Task<IActionResult> GetEvents()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var events = await _worldRepository.GetEventsAsync(userId);
            return Ok(events);
        }

        [HttpGet("history")]
        public async Task<IActionResult> GetHistory([FromQuery] int limit = 30)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            var history = await _worldRepository.GetHistoryAsync(userId, limit);
            return Ok(history);
        }
    }
}
