using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/budgets")]
    [ApiController]
    [Authorize]
    public class BudgetsController : ControllerBase
    {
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
            var userId = GetCurrentUserId();
            var budgets = await _budgetRepository.GetByUserIdAsync(userId);
            return Ok(budgets);
        }

        [HttpPost]
        public async Task<IActionResult> Upsert([FromBody] BudgetUpsertRequest req)
        {
            if (req.CategoryId <= 0)
            {
                return BadRequest(new { message = "กรุณาระบุหมวดหมู่ที่ถูกต้อง" });
            }

            var userId = GetCurrentUserId();
            await _budgetRepository.UpsertOrDeleteAsync(userId, req.CategoryId, req.MonthlyLimit);

            var actionMessage = req.MonthlyLimit <= 0
                ? "ลบงบประมาณของหมวดหมู่เรียบร้อยแล้ว"
                : "บันทึกงบประมาณรายเดือนเรียบร้อยแล้ว";

            return Ok(new { message = actionMessage });
        }
    }
}
