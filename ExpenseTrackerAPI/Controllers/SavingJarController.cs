using ExpenseTrackerAPI.Hubs;
using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/saving-jars")]
    [ApiController]
    [Authorize]
    public class SavingJarController : ControllerBase
    {
        private readonly ISavingJarRepository _jarRepository;
        private readonly ICoupleRepository _coupleRepository;
        private readonly IHubContext<CoupleSyncHub> _hubContext;

        public SavingJarController(
            ISavingJarRepository jarRepository,
            ICoupleRepository coupleRepository,
            IHubContext<CoupleSyncHub> hubContext)
        {
            _jarRepository = jarRepository;
            _coupleRepository = coupleRepository;
            _hubContext = hubContext;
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
        public async Task<IActionResult> GetAll()
        {
            try
            {
                var jars = await _jarRepository.GetAllAsync(GetCurrentUserId());
                return Ok(jars);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateSavingJarRequest req)
        {
            try
            {
                var userId = GetCurrentUserId();
                var coupleStatus = await _coupleRepository.GetOrCreateStatusAsync(userId);
                var created = await _jarRepository.CreateAsync(userId, coupleStatus.PartnerUserId, req);

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, created.PartnerUserId, new
                {
                    type = "JAR_CREATED",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = created.JarId,
                    title = created.Title,
                    message = $"{actorName} สร้างกระปุกเป้าหมายใหม่ \"{created.Title}\""
                });

                return Ok(created);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateSavingJarRequest req)
        {
            try
            {
                var userId = GetCurrentUserId();
                var (jar, otherUserId) = await _jarRepository.UpdateAsync(userId, id, req);

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, otherUserId, new
                {
                    type = "JAR_UPDATED",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = jar.JarId,
                    title = jar.Title,
                    message = $"{actorName} แก้ไขข้อมูลกระปุก \"{jar.Title}\""
                });

                return Ok(jar);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpPost("{id:int}/deposit")]
        public async Task<IActionResult> Deposit(int id, [FromBody] DepositSavingJarRequest req)
        {
            try
            {
                var userId = GetCurrentUserId();
                var (jar, otherUserId) = await _jarRepository.DepositAsync(userId, id, req.Amount, req.DeductFromBalance);

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                var sign = req.Amount >= 0 ? "+" : "";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, otherUserId, new
                {
                    type = "JAR_DEPOSIT",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = jar.JarId,
                    title = jar.Title,
                    amount = req.Amount,
                    message = $"{actorName} เพิ่งหยอดเงินเข้ากระปุก \"{jar.Title}\" {sign}{req.Amount:N0} ฿"
                });

                return Ok(jar);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpPut("logs/{logId:int}")]
        public async Task<IActionResult> UpdateLog(int logId, [FromBody] UpdateSavingJarLogRequest req)
        {
            try
            {
                var userId = GetCurrentUserId();
                var (jar, otherUserId) = await _jarRepository.UpdateLogAsync(userId, logId, req.Amount);

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, otherUserId, new
                {
                    type = "JAR_LOG_UPDATED",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = jar.JarId,
                    title = jar.Title,
                    message = $"{actorName} แก้ไขยอดหยอดกระปุก \"{jar.Title}\""
                });

                return Ok(jar);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpDelete("logs/{logId:int}")]
        public async Task<IActionResult> DeleteLog(int logId)
        {
            try
            {
                var userId = GetCurrentUserId();
                var (jar, otherUserId) = await _jarRepository.DeleteLogAsync(userId, logId);

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, otherUserId, new
                {
                    type = "JAR_LOG_DELETED",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = jar.JarId,
                    title = jar.Title,
                    message = $"{actorName} ยกเลิกรายการหยอดกระปุก \"{jar.Title}\""
                });

                return Ok(jar);
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                var userId = GetCurrentUserId();
                var (deleted, otherUserId) = await _jarRepository.DeleteAsync(userId, id);
                if (!deleted)
                {
                    return NotFound(new { message = "ไม่พบกระปุกเป้าหมายที่ต้องการลบ" });
                }

                var actorName = User.FindFirstValue(ClaimTypes.Name) ?? "คู่ของคุณ";
                await CoupleSyncHub.BroadcastSyncEventAsync(_hubContext, userId, otherUserId, new
                {
                    type = "JAR_DELETED",
                    actorUserId = userId,
                    actorUsername = actorName,
                    jarId = id,
                    message = $"{actorName} ลบกระปุกเป้าหมายออกแล้ว"
                });

                return Ok(new { message = "ลบกระปุกเป้าหมายเรียบร้อยแล้ว" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }
    }
}
