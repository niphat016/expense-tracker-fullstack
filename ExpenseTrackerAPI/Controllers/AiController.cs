using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Text;
using System.Text.Json;

namespace ExpenseTrackerAPI.Controllers
{
    public class CoachCategoryComparisonDto
    {
        public string CategoryName { get; set; } = string.Empty;
        public decimal CurrentAmount { get; set; }
        public decimal PreviousAmount { get; set; }
    }

    public class SpendingCoachRequest
    {
        public decimal TotalIncome { get; set; }
        public decimal TotalExpense { get; set; }
        public int DayOfMonth { get; set; }
        public int DaysInMonth { get; set; }
        public List<CoachCategoryComparisonDto> Categories { get; set; } = [];
    }

    public class SpendingCoachResponse
    {
        public string Summary { get; set; } = string.Empty;
        public List<string> Insights { get; set; } = [];
        public decimal RecommendedDailyLimit { get; set; }
    }

    [Route("api/ai")]
    [ApiController]
    [Authorize]
    public class AiController : ControllerBase
    {
        private readonly IConfiguration _configuration;
        private readonly IHttpClientFactory _httpClientFactory;

        public AiController(IConfiguration configuration, IHttpClientFactory httpClientFactory)
        {
            _configuration = configuration;
            _httpClientFactory = httpClientFactory;
        }

        [HttpPost("spending-coach")]
        public async Task<IActionResult> SpendingCoach([FromBody] SpendingCoachRequest req, CancellationToken ct)
        {
            var apiKey = _configuration["Ocr:GeminiApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                apiKey = _configuration["GeminiApiKey"] ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY");
            }
            if (string.IsNullOrWhiteSpace(apiKey))
            {
                return BadRequest(new { message = "ยังไม่ได้ตั้งค่า Gemini API Key" });
            }

            var elapsed = Math.Max(1, req.DayOfMonth);
            var totalDays = Math.Max(elapsed, req.DaysInMonth);
            var remainingDays = Math.Max(1, totalDays - elapsed);
            var dailyAvg = Math.Round(req.TotalExpense / elapsed, 2);
            var projectedEndExpense = Math.Round(dailyAvg * totalDays, 2);
            var projectedEndBalance = Math.Round(req.TotalIncome - projectedEndExpense, 2);
            var safeDailyRemaining = req.TotalIncome > req.TotalExpense
                ? Math.Round((req.TotalIncome - req.TotalExpense) / remainingDays, 0)
                : 0m;

            var catLines = req.Categories
                .OrderByDescending(c => c.CurrentAmount)
                .Take(8)
                .Select(c =>
                {
                    var diffPct = c.PreviousAmount > 0
                        ? Math.Round(((c.CurrentAmount - c.PreviousAmount) / c.PreviousAmount) * 100m, 1)
                        : (c.CurrentAmount > 0 ? 100m : 0m);
                    return $"- {c.CategoryName}: เดือนนี้ {c.CurrentAmount:N0} ฿ vs เดือนก่อน {c.PreviousAmount:N0} ฿ ({(diffPct >= 0 ? "+" : "")}{diffPct}%)";
                });

            var prompt = $@"คุณคือโค้ชการเงินส่วนตัว (AI Spending Coach) พูดภาษาไทยที่กระชับ ตรงจุด เป็นมิตร และนำไปใช้ได้จริงทันที
ข้อมูลการเงินเดือนนี้ (วันที่ {elapsed} จาก {totalDays} วัน):
- รายรับรวม: {req.TotalIncome:N0} ฿
- รายจ่ายรวมปัจจุบัน: {req.TotalExpense:N0} ฿ (เฉลี่ย {dailyAvg:N0} ฿/วัน)
- คาดการณ์รายจ่ายสิ้นเดือน: {projectedEndExpense:N0} ฿
- คาดการณ์เงินเหลือเก็บสิ้นเดือน: {projectedEndBalance:N0} ฿
- งบใช้ต่อวันที่แนะนำเบื้องต้นสำหรับ {remainingDays} วันที่เหลือ: {safeDailyRemaining:N0} ฿/วัน
หมวดหมู่รายจ่ายเทียบเดือนก่อน:
{string.Join("\n", catLines)}

จงตอบกลับเป็น JSON เท่านั้น (ห้ามมี Markdown หรือข้อความอื่นนอก JSON) ตามโครงสร้างนี้:
{{
  ""summary"": ""สรุปภาพรวมสั้นๆ 1-2 ประโยค เช่น สถานการณ์เดือนนี้และจุดที่ต้องระวัง"",
  ""insights"": [
    ""คำแนะนำข้อที่ 1 (ระบุหมวดที่พุ่งหรือควรลดพร้อมตัวเลข)"",
    ""คำแนะนำข้อที่ 2 (วิธีคุมงบรายวันที่ทำได้จริง)"",
    ""คำแนะนำข้อที่ 3 (แผนเก็บเงินให้ถึงเป้าสิ้นเดือน)""
  ],
  ""recommendedDailyLimit"": {safeDailyRemaining}
}}";

            var model = _configuration["Ocr:GeminiModel"];
            var modelsToTry = string.IsNullOrWhiteSpace(model)
                ? new[] { "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview", "gemini-flash-latest" }
                : new[] { model.Trim(), "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview" };

            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(30);

            foreach (var m in modelsToTry.Distinct())
            {
                try
                {
                    var url = $"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={apiKey.Trim()}";
                    var body = new
                    {
                        contents = new[]
                        {
                            new
                            {
                                parts = new[] { new { text = prompt } }
                            }
                        },
                        generationConfig = new
                        {
                            temperature = 0.4,
                            responseMimeType = "application/json"
                        }
                    };

                    var jsonPayload = JsonSerializer.Serialize(body);
                    using var resp = await client.PostAsync(url, new StringContent(jsonPayload, Encoding.UTF8, "application/json"), ct);
                    if (!resp.IsSuccessStatusCode) continue;

                    var respText = await resp.Content.ReadAsStringAsync(ct);
                    using var doc = JsonDocument.Parse(respText);
                    var rawText = doc.RootElement
                        .GetProperty("candidates")[0]
                        .GetProperty("content")
                        .GetProperty("parts")[0]
                        .GetProperty("text")
                        .GetString();

                    if (string.IsNullOrWhiteSpace(rawText)) continue;

                    var clean = rawText.Trim();
                    if (clean.StartsWith("```"))
                    {
                        var firstBrace = clean.IndexOf('{');
                        var lastBrace = clean.LastIndexOf('}');
                        if (firstBrace >= 0 && lastBrace > firstBrace)
                        {
                            clean = clean.Substring(firstBrace, lastBrace - firstBrace + 1);
                        }
                    }

                    var parsed = JsonSerializer.Deserialize<SpendingCoachResponse>(clean, new JsonSerializerOptions
                    {
                        PropertyNameCaseInsensitive = true
                    });

                    if (parsed != null && !string.IsNullOrWhiteSpace(parsed.Summary))
                    {
                        return Ok(new
                        {
                            summary = parsed.Summary,
                            insights = parsed.Insights.Take(3).ToList(),
                            recommendedDailyLimit = parsed.RecommendedDailyLimit > 0 ? parsed.RecommendedDailyLimit : safeDailyRemaining
                        });
                    }
                }
                catch
                {
                    // Try next fallback model
                }
            }

            // Deterministic fallback if Gemini is unreachable
            var topSpike = req.Categories
                .Where(c => c.CurrentAmount > 0)
                .OrderByDescending(c => c.PreviousAmount > 0 ? (c.CurrentAmount - c.PreviousAmount) / c.PreviousAmount : c.CurrentAmount)
                .FirstOrDefault();

            var fallbackInsights = new List<string>
            {
                topSpike != null
                    ? $"หมวด \"{topSpike.CategoryName}\" มียอดใช้จ่าย {topSpike.CurrentAmount:N0} ฿ — ลองตั้งเพดานรายสัปดาห์เพื่อชะลอการไหลออก"
                    : "ติดตามรายจ่ายทุกวันเพื่อไม่ให้ยอดรวมทะลุเป้ารายรับ",
                $"จำกัดรายจ่ายเฉลี่ยไม่เกิน {safeDailyRemaining:N0} ฿/วัน ในช่วง {remainingDays} วันที่เหลือของเดือน",
                projectedEndBalance >= 0
                    ? $"หากรักษาวินัยนี้ได้ คาดว่าสิ้นเดือนจะมีเงินเหลือเก็บประมาณ {projectedEndBalance:N0} ฿"
                    : "แนวโน้มรายจ่ายสูงกว่ารายรับ แนะนำชะลอรายจ่ายไม่จำเป็นในสัปดาห์นี้"
            };

            return Ok(new
            {
                summary = projectedEndBalance >= 0
                    ? $"เดือนนี้ใช้จ่ายเฉลี่ยวันละ {dailyAvg:N0} ฿ คาดว่าสิ้นเดือนจะเหลือเก็บราว {projectedEndBalance:N0} ฿"
                    : $"เดือนนี้ใช้จ่ายเฉลี่ยวันละ {dailyAvg:N0} ฿ มีแนวโน้มเกินรายรับราว {Math.Abs(projectedEndBalance):N0} ฿",
                insights = fallbackInsights,
                recommendedDailyLimit = safeDailyRemaining
            });
        }
    }
}
