using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using System.Text.Json;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class TransactionController : ControllerBase
    {
        private static readonly HashSet<string> AllowedImageExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        private const long MaxImageBytes = 5 * 1024 * 1024;
        private readonly ITransactionService _service;
        private readonly ISlipParserService _slipParserService;
        private readonly IWebHostEnvironment _env;

        public TransactionController(
            ITransactionService service,
            ISlipParserService slipParserService,
            IWebHostEnvironment env)
        {
            _service = service;
            _slipParserService = slipParserService;
            _env = env;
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
        [HttpGet("/api/transactions")]
        public async Task<IActionResult> GetAll(
            [FromQuery] int? categoryId,
            [FromQuery] string? search,
            [FromQuery] string? paymentMethod,
            [FromQuery] DateTime? startDate,
            [FromQuery] DateTime? endDate)
        {
            var result = await _service.GetAllTransactionsAsync(GetCurrentUserId(), categoryId, search, paymentMethod, startDate, endDate);
            return Ok(result);
        }

        [HttpPost]
        public async Task<IActionResult> Create([FromBody] TransactionRequest req)
        {
            await _service.CreateTransactionAsync(GetCurrentUserId(), req);
            return Ok(new { message = "บันทึกข้อมูลลง SQL สำเร็จ!" });
        }

        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] TransactionRequest req)
        {
            await _service.UpdateTransactionAsync(GetCurrentUserId(), id, req);
            return Ok(new { message = "แก้ไขข้อมูลสำเร็จ!" });
        }

        [HttpDelete("{id:int}")]
        [HttpDelete("/api/transactions/{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            await _service.DeleteTransactionAsync(GetCurrentUserId(), id);
            return Ok(new { message = "ย้ายรายการไปยังถังขยะแล้ว (เก็บไว้ 1 ชั่วโมง)" });
        }

        [HttpGet("trash")]
        [HttpGet("/api/transactions/trash")]
        public async Task<IActionResult> GetTrash()
        {
            var items = await _service.GetTrashAsync(GetCurrentUserId());
            return Ok(items);
        }

        [HttpPost("{id:int}/restore")]
        [HttpPost("/api/transactions/{id:int}/restore")]
        public async Task<IActionResult> Restore(int id)
        {
            var restored = await _service.RestoreTransactionAsync(GetCurrentUserId(), id);
            if (!restored)
            {
                return NotFound(new { message = "ไม่พบรายการที่ต้องการกู้คืนในถังขยะ" });
            }
            return Ok(new { message = "กู้คืนรายการกลับหน้าหลักเรียบร้อยแล้ว" });
        }

        [HttpDelete("{id:int}/permanent")]
        [HttpDelete("/api/transactions/{id:int}/permanent")]
        public async Task<IActionResult> PermanentDelete(int id)
        {
            var (deleted, imageUrl, slipUrl) = await _service.PermanentDeleteTransactionAsync(GetCurrentUserId(), id);
            if (!deleted)
            {
                return NotFound(new { message = "ไม่พบรายการที่ต้องการลบถาวร" });
            }

            TrashCleanupService.DeleteUploadFileIfLocal(_env, imageUrl);
            TrashCleanupService.DeleteUploadFileIfLocal(_env, slipUrl);
            return Ok(new { message = "ลบรายการและไฟล์แนบถาวรเรียบร้อยแล้ว" });
        }

        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            var summary = await _service.GetSummaryAsync(GetCurrentUserId());
            return Ok(summary);
        }

        [HttpPost("parse-slip")]
        public async Task<IActionResult> ParseSlip(IFormFile? file, CancellationToken cancellationToken)
        {
            var result = await _slipParserService.ParseSlipAsync(file, cancellationToken);
            return Ok(result);
        }

        [HttpPost("itemize-receipt")]
        [HttpPost("/api/Transaction/itemize-receipt")]
        [HttpPost("/api/transactions/itemize-receipt")]
        public async Task<IActionResult> ItemizeReceipt(IFormFile? file, CancellationToken cancellationToken)
        {
            try
            {
                var targetFile = file ?? (Request.HasFormContentType ? Request.Form.Files.FirstOrDefault() : null);
                if (targetFile == null || targetFile.Length == 0)
                {
                    return Ok(new
                    {
                        isTransferSlip = false,
                        error = "ไม่พบไฟล์รูปภาพ",
                        detail = (string?)null,
                        items = Array.Empty<object>()
                    });
                }

                var result = await _slipParserService.ItemizeReceiptAsync(targetFile, cancellationToken);
                return Ok(result);
            }
            catch (Exception ex)
            {
                return Ok(new
                {
                    isTransferSlip = false,
                    error = ex.Message,
                    detail = ex.InnerException?.Message,
                    items = Array.Empty<object>()
                });
            }
        }

        [HttpPost("/api/transactions/parse-text")]
        public async Task<IActionResult> ParseText([FromBody] ParseTextRequest? req, CancellationToken cancellationToken)
        {
            try
            {
                var result = await _slipParserService.ParseTextAsync(req?.Text, cancellationToken);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (HttpRequestException ex)
            {
                var statusCode = (int)(ex.StatusCode ?? System.Net.HttpStatusCode.BadGateway);
                return StatusCode(statusCode, new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"เกิดข้อผิดพลาดในการวิเคราะห์ข้อความ: {ex.Message}" });
            }
        }

        [HttpPost("/api/transactions/ai-insights")]
        public async Task<IActionResult> GetAiInsights([FromBody] AiInsightsRequest? req, CancellationToken cancellationToken)
        {
            if (req == null)
            {
                return BadRequest(new { message = "กรุณาระบุเดือนและปีที่ต้องการวิเคราะห์" });
            }

            try
            {
                var result = await _slipParserService.GenerateMonthlyInsightsAsync(
                    GetCurrentUserId(),
                    req.Month,
                    req.Year,
                    cancellationToken);
                return Ok(result);
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (HttpRequestException ex)
            {
                var statusCode = (int)(ex.StatusCode ?? System.Net.HttpStatusCode.BadGateway);
                return StatusCode(statusCode, new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { message = $"เกิดข้อผิดพลาดในการวิเคราะห์สุขภาพการเงิน: {ex.Message}" });
            }
        }

        [HttpPost("/api/ai/spending-roast")]
        public async Task<IActionResult> SpendingRoast([FromBody] JsonElement? body, CancellationToken cancellationToken)
        {
            try
            {
                var persona = "bestie";
                if (body.HasValue && body.Value.ValueKind == JsonValueKind.Object)
                {
                    if (body.Value.TryGetProperty("persona", out var pEl) && pEl.ValueKind == JsonValueKind.String)
                    {
                        persona = pEl.GetString() ?? "bestie";
                    }
                    else if (body.Value.TryGetProperty("Persona", out var pUpperEl) && pUpperEl.ValueKind == JsonValueKind.String)
                    {
                        persona = pUpperEl.GetString() ?? "bestie";
                    }
                }

                var result = await _slipParserService.GenerateSpendingRoastAsync(
                    GetCurrentUserId(),
                    persona,
                    cancellationToken);
                return Ok(result);
            }
            catch (UnauthorizedAccessException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
            catch (Exception ex)
            {
                return BadRequest(new { message = ex.Message, detail = ex.ToString() });
            }
        }

        [HttpPost("upload-image")]
        public async Task<IActionResult> UploadImage(IFormFile? file, CancellationToken cancellationToken)
        {
            if (file == null || file.Length == 0)
                throw new ArgumentException("กรุณาเลือกไฟล์รูปภาพที่ต้องการแนบ");

            if (file.Length > MaxImageBytes)
                throw new ArgumentException("ขนาดรูปภาพต้องไม่เกิน 5 MB");

            var ext = Path.GetExtension(file.FileName);
            if (string.IsNullOrWhiteSpace(ext) || !AllowedImageExtensions.Contains(ext))
                throw new ArgumentException("รองรับเฉพาะไฟล์รูปภาพ (.jpg, .jpeg, .png, .webp) เท่านั้น");

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms, cancellationToken);
            var bytes = ms.ToArray();

            if (!HasValidImageSignature(bytes))
                throw new ArgumentException("ไฟล์ที่อัปโหลดไม่ใช่ไฟล์รูปภาพที่ถูกต้อง");

            var webRoot = _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
            var uploadsDir = Path.Combine(webRoot, "uploads");
            Directory.CreateDirectory(uploadsDir);

            var fileName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
            var fullPath = Path.Combine(uploadsDir, fileName);
            await System.IO.File.WriteAllBytesAsync(fullPath, bytes, cancellationToken);

            return Ok(new { imageUrl = $"/uploads/{fileName}" });
        }

        private static bool HasValidImageSignature(byte[] bytes)
        {
            if (bytes.Length < 12) return false;
            if (bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) return true;
            if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) return true;
            if (bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' &&
                bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') return true;
            return false;
        }
    }
}
