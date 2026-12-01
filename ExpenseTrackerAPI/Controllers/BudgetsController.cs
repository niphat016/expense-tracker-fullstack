using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using System.Text.Json;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/budgets")]
    [ApiController]
    [Authorize]
    public class BudgetsController : ControllerBase
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true
        };

        private readonly IBudgetRepository _budgetRepository;

        public BudgetsController(IBudgetRepository budgetRepository)
        {
            _budgetRepository = budgetRepository;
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
                var userId = GetCurrentUserId();
                var budgets = await _budgetRepository.GetByUserIdAsync(userId);
                return Ok(budgets);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }

        [HttpPost]
        public async Task<IActionResult> Upsert([FromBody] JsonElement body)
        {
            try
            {
                var userId = GetCurrentUserId();
                List<BudgetUpsertRequest> items;

                if (body.ValueKind == JsonValueKind.Array)
                {
                    items = JsonSerializer.Deserialize<List<BudgetUpsertRequest>>(body.GetRawText(), JsonOptions) ?? [];
                }
                else if (body.ValueKind == JsonValueKind.Object)
                {
                    var single = JsonSerializer.Deserialize<BudgetUpsertRequest>(body.GetRawText(), JsonOptions);
                    items = single != null ? [single] : [];
                }
                else
                {
                    return BadRequest(new { message = "รูปแบบข้อมูลไม่ถูกต้อง" });
                }

                if (items.Count == 0 || items.All(i => i.CategoryId <= 0))
                {
                    return BadRequest(new { message = "กรุณาระบุหมวดหมู่ที่ถูกต้อง" });
                }

                await _budgetRepository.UpsertOrDeleteBatchAsync(userId, items);

                return Ok(new { message = "บันทึกงบประมาณรายเดือนเรียบร้อยแล้ว" });
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (JsonException)
            {
                return BadRequest(new { message = "รูปแบบข้อมูล JSON ไม่ถูกต้อง" });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = ex.Message });
            }
        }
    }
}
