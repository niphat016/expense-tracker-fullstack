using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseTrackerAPI.Controllers
{
    [Authorize]
    [ApiController]
    [Route("api/[controller]")]
    public class CalendarController : ControllerBase
    {
        private readonly ITransactionRepository _transactionRepository;

        public CalendarController(ITransactionRepository transactionRepository)
        {
            _transactionRepository = transactionRepository;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet("month")]
        public async Task<IActionResult> GetMonth([FromQuery] int? year, [FromQuery] int? month)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();

            var now = DateTime.Today;
            int y = year is >= 2000 and <= 2100 ? year.Value : now.Year;
            int m = month is >= 1 and <= 12 ? month.Value : now.Month;

            var start = new DateTime(y, m, 1);
            var end = new DateTime(y, m, DateTime.DaysInMonth(y, m));

            var txs = await _transactionRepository.GetAllAsync(userId, null, null, null, start, end);

            var grouped = txs
                .GroupBy(t => t.TransDate.Length >= 10 ? t.TransDate[..10] : t.TransDate)
                .ToDictionary(g => g.Key, g => g.ToList());

            decimal maxExpense = 0m;
            foreach (var kv in grouped)
            {
                var exp = kv.Value.Where(x => x.TransType != "INCOME").Sum(x => x.Amount);
                if (exp > maxExpense) maxExpense = exp;
            }

            var days = new List<object>();
            for (int d = 1; d <= DateTime.DaysInMonth(y, m); d++)
            {
                var dateStr = new DateTime(y, m, d).ToString("yyyy-MM-dd");
                grouped.TryGetValue(dateStr, out var dayList);
                var inc = dayList?.Where(x => x.TransType == "INCOME").Sum(x => x.Amount) ?? 0m;
                var exp = dayList?.Where(x => x.TransType != "INCOME").Sum(x => x.Amount) ?? 0m;

                int intensity = 0;
                if (exp > 0 && maxExpense > 0)
                {
                    var ratio = exp / maxExpense;
                    intensity = ratio >= 0.75m ? 4 : ratio >= 0.45m ? 3 : ratio >= 0.2m ? 2 : 1;
                }

                days.Add(new
                {
                    date = dateStr,
                    day = d,
                    income = inc,
                    expense = exp,
                    net = inc - exp,
                    transactionCount = dayList?.Count ?? 0,
                    intensityLevel = intensity
                });
            }

            var totalIncome = txs.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            var totalExpense = txs.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            return Ok(new
            {
                year = y,
                month = m,
                totalIncome,
                totalExpense,
                netBalance = totalIncome - totalExpense,
                maxDailyExpense = maxExpense,
                days
            });
        }

        [HttpGet("day")]
        public async Task<IActionResult> GetDay([FromQuery] string? date)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (!DateTime.TryParse(date, out var target))
            {
                target = DateTime.Today;
            }
            var day = target.Date;
            var txs = await _transactionRepository.GetAllAsync(userId, null, null, null, day, day);
            var totalIncome = txs.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            var totalExpense = txs.Where(t => t.TransType != "INCOME").Sum(t => t.Amount);

            return Ok(new
            {
                date = day.ToString("yyyy-MM-dd"),
                totalIncome,
                totalExpense,
                netBalance = totalIncome - totalExpense,
                transactions = txs
            });
        }
    }
}
