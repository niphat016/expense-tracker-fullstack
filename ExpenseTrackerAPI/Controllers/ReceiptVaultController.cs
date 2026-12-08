using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class CreateWarrantyRequest
    {
        public int? ReceiptId { get; set; }
        public string ProductName { get; set; } = string.Empty;
        public string? Merchant { get; set; }
        public DateTime StartDate { get; set; } = DateTime.Today;
        public DateTime ExpirationDate { get; set; } = DateTime.Today.AddYears(1);
        public int ReminderDaysBefore { get; set; } = 30;
        public string? Notes { get; set; }
    }

    [Authorize]
    [ApiController]
    [Route("api/receipt-vault")]
    public class ReceiptVaultController : ControllerBase
    {
        private const long MaxBytes = 5 * 1024 * 1024;
        private static readonly HashSet<string> AllowedExt = new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".webp" };

        private readonly IUltimateSchemaInitializer _schema;
        private readonly ISlipParserService _slipParser;
        private readonly IWebHostEnvironment _env;
        private readonly string _connStr;

        public ReceiptVaultController(
            IUltimateSchemaInitializer schema,
            ISlipParserService slipParser,
            IWebHostEnvironment env,
            IConfiguration configuration)
        {
            _schema = schema;
            _slipParser = slipParser;
            _env = env;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        private string GetPrivateVaultRoot(int userId)
        {
            var dir = Path.Combine(_env.ContentRootPath, "App_Data", "receipt-vault", userId.ToString());
            Directory.CreateDirectory(dir);
            return dir;
        }

        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] string? search)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var receipts = new List<object>();
            var warranties = new List<object>();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();

            const string rSql = @"
                SELECT ReceiptId, FileName, ContentType, FileSizeBytes, Merchant, PurchaseDate, PurchaseAmount, Description, LinkedTransId, OcrStatus, CreatedAt
                FROM dbo.T_ReceiptDocument
                WHERE UserId = @UserId
                  AND (@Search IS NULL OR FileName LIKE N'%' + @Search + N'%' OR Merchant LIKE N'%' + @Search + N'%' OR Description LIKE N'%' + @Search + N'%')
                ORDER BY CreatedAt DESC;";
            using (var cmd = new SqlCommand(rSql, conn))
            {
                cmd.Parameters.AddWithValue("@UserId", userId);
                cmd.Parameters.AddWithValue("@Search", string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim());
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    receipts.Add(new
                    {
                        receiptId = r.GetInt32(0),
                        fileName = r.GetString(1),
                        contentType = r.GetString(2),
                        fileSizeBytes = r.GetInt64(3),
                        merchant = r.IsDBNull(4) ? null : r.GetString(4),
                        purchaseDate = r.IsDBNull(5) ? null : r.GetDateTime(5).ToString("yyyy-MM-dd"),
                        purchaseAmount = r.IsDBNull(6) ? (decimal?)null : r.GetDecimal(6),
                        description = r.IsDBNull(7) ? null : r.GetString(7),
                        linkedTransId = r.IsDBNull(8) ? (int?)null : r.GetInt32(8),
                        ocrStatus = r.GetString(9),
                        createdAt = r.GetDateTime(10).ToString("o")
                    });
                }
            }

            const string wSql = @"
                SELECT WarrantyId, ReceiptId, ProductName, Merchant, StartDate, ExpirationDate, ReminderDaysBefore, Notes
                FROM dbo.T_WarrantyRecord
                WHERE UserId = @UserId
                ORDER BY ExpirationDate ASC;";
            using (var wCmd = new SqlCommand(wSql, conn))
            {
                wCmd.Parameters.AddWithValue("@UserId", userId);
                using var r = await wCmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    var exp = r.GetDateTime(5).Date;
                    var daysLeft = (int)(exp - DateTime.Today).TotalDays;
                    warranties.Add(new
                    {
                        warrantyId = r.GetInt32(0),
                        receiptId = r.IsDBNull(1) ? (int?)null : r.GetInt32(1),
                        productName = r.GetString(2),
                        merchant = r.IsDBNull(3) ? null : r.GetString(3),
                        startDate = r.GetDateTime(4).ToString("yyyy-MM-dd"),
                        expirationDate = exp.ToString("yyyy-MM-dd"),
                        reminderDaysBefore = r.GetInt32(6),
                        daysRemaining = daysLeft,
                        notes = r.IsDBNull(7) ? null : r.GetString(7)
                    });
                }
            }

            return Ok(new { receipts, warranties });
        }

        [HttpPost]
        public async Task<IActionResult> Upload(
            IFormFile? file,
            [FromForm] string? merchant,
            [FromForm] string? description,
            [FromForm] decimal? purchaseAmount,
            [FromForm] DateTime? purchaseDate,
            [FromForm] bool runOcr = true,
            CancellationToken ct = default)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "กรุณาเลือกไฟล์ใบเสร็จ" });
            if (file.Length > MaxBytes)
                return BadRequest(new { message = "ขนาดไฟล์ต้องไม่เกิน 5 MB" });

            var ext = Path.GetExtension(file.FileName);
            if (string.IsNullOrWhiteSpace(ext) || !AllowedExt.Contains(ext))
                return BadRequest(new { message = "รองรับเฉพาะไฟล์ .jpg, .jpeg, .png, .webp" });

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms, ct);
            var bytes = ms.ToArray();
            if (!HasValidImageSignature(bytes))
                return BadRequest(new { message = "ไฟล์รูปภาพไม่ถูกต้อง" });

            string ocrStatus = "Skipped";
            string? ocrMerchant = merchant;
            decimal? ocrAmount = purchaseAmount;
            DateTime? ocrDate = purchaseDate;
            string? ocrDesc = description;

            if (runOcr)
            {
                try
                {
                    using var ocrStream = new MemoryStream(bytes);
                    var formFile = new FormFile(ocrStream, 0, bytes.Length, "file", file.FileName)
                    {
                        Headers = new HeaderDictionary(),
                        ContentType = file.ContentType
                    };
                    var parsed = await _slipParser.ParseSlipAsync(formFile, ct);
                    ocrStatus = "Extracted";
                    if (string.IsNullOrWhiteSpace(ocrMerchant) && !string.IsNullOrWhiteSpace(parsed.Description))
                        ocrMerchant = parsed.Description;
                    if (!ocrAmount.HasValue && parsed.Amount is > 0)
                        ocrAmount = parsed.Amount;
                    if (!ocrDate.HasValue && DateTime.TryParse(parsed.TransDate, out var dt))
                        ocrDate = dt;
                    if (string.IsNullOrWhiteSpace(ocrDesc) && !string.IsNullOrWhiteSpace(parsed.Description))
                        ocrDesc = parsed.Description;
                }
                catch
                {
                    ocrStatus = "Unavailable";
                }
            }

            await _schema.EnsureAllAsync();
            var storedName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
            var privateDir = GetPrivateVaultRoot(userId);
            var fullPath = Path.Combine(privateDir, storedName);
            await System.IO.File.WriteAllBytesAsync(fullPath, bytes, ct);

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync(ct);
            const string sql = @"
                INSERT INTO dbo.T_ReceiptDocument (UserId, FileName, StoredRelativePath, ContentType, FileSizeBytes, Merchant, PurchaseDate, PurchaseAmount, Description, OcrStatus)
                OUTPUT INSERTED.ReceiptId
                VALUES (@UserId, @FileName, @Path, @ContentType, @Size, @Merchant, @Date, @Amount, @Desc, @OcrStatus);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@FileName", Path.GetFileName(file.FileName));
            cmd.Parameters.AddWithValue("@Path", storedName);
            cmd.Parameters.AddWithValue("@ContentType", string.IsNullOrWhiteSpace(file.ContentType) ? "image/jpeg" : file.ContentType);
            cmd.Parameters.AddWithValue("@Size", file.Length);
            cmd.Parameters.AddWithValue("@Merchant", (object?)ocrMerchant ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Date", (object?)ocrDate?.Date ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Amount", (object?)ocrAmount ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Desc", (object?)ocrDesc ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@OcrStatus", ocrStatus);
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync(ct));

            return Ok(new { receiptId = id, ocrStatus, merchant = ocrMerchant, purchaseAmount = ocrAmount, purchaseDate = ocrDate?.ToString("yyyy-MM-dd") });
        }

        [HttpGet("{id:int}/file")]
        public async Task<IActionResult> GetPrivateFile(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "SELECT StoredRelativePath, ContentType FROM dbo.T_ReceiptDocument WHERE ReceiptId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync()) return NotFound();
            var rel = r.GetString(0);
            var contentType = r.GetString(1);
            var fullPath = Path.Combine(GetPrivateVaultRoot(userId), Path.GetFileName(rel));
            if (!System.IO.File.Exists(fullPath)) return NotFound();
            var bytes = await System.IO.File.ReadAllBytesAsync(fullPath);
            return File(bytes, contentType);
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteReceipt(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            string? rel = null;
            const string getSql = "SELECT StoredRelativePath FROM dbo.T_ReceiptDocument WHERE ReceiptId = @Id AND UserId = @UserId;";
            using (var gCmd = new SqlCommand(getSql, conn))
            {
                gCmd.Parameters.AddWithValue("@Id", id);
                gCmd.Parameters.AddWithValue("@UserId", userId);
                rel = await gCmd.ExecuteScalarAsync() as string;
            }
            if (rel == null) return NotFound();

            const string delSql = "DELETE FROM dbo.T_ReceiptDocument WHERE ReceiptId = @Id AND UserId = @UserId;";
            using (var dCmd = new SqlCommand(delSql, conn))
            {
                dCmd.Parameters.AddWithValue("@Id", id);
                dCmd.Parameters.AddWithValue("@UserId", userId);
                await dCmd.ExecuteNonQueryAsync();
            }

            var fullPath = Path.Combine(GetPrivateVaultRoot(userId), Path.GetFileName(rel));
            if (System.IO.File.Exists(fullPath)) System.IO.File.Delete(fullPath);
            return Ok(new { deleted = true });
        }

        [HttpPost("/api/warranties")]
        public async Task<IActionResult> CreateWarranty([FromBody] CreateWarrantyRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.ProductName))
                return BadRequest(new { message = "กรุณาระบุชื่อสินค้า" });
            await _schema.EnsureAllAsync();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                INSERT INTO dbo.T_WarrantyRecord (UserId, ReceiptId, ProductName, Merchant, StartDate, ExpirationDate, ReminderDaysBefore, Notes)
                OUTPUT INSERTED.WarrantyId
                VALUES (@UserId, @ReceiptId, @ProductName, @Merchant, @StartDate, @ExpirationDate, @Rem, @Notes);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@UserId", userId);
            cmd.Parameters.AddWithValue("@ReceiptId", (object?)req.ReceiptId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@ProductName", req.ProductName.Trim());
            cmd.Parameters.AddWithValue("@Merchant", string.IsNullOrWhiteSpace(req.Merchant) ? DBNull.Value : req.Merchant.Trim());
            cmd.Parameters.AddWithValue("@StartDate", req.StartDate.Date);
            cmd.Parameters.AddWithValue("@ExpirationDate", req.ExpirationDate.Date);
            cmd.Parameters.AddWithValue("@Rem", Math.Clamp(req.ReminderDaysBefore, 1, 365));
            cmd.Parameters.AddWithValue("@Notes", string.IsNullOrWhiteSpace(req.Notes) ? DBNull.Value : req.Notes.Trim());
            var id = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            return Ok(new { warrantyId = id });
        }

        [HttpDelete("/api/warranties/{id:int}")]
        public async Task<IActionResult> DeleteWarranty(int id)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "DELETE FROM dbo.T_WarrantyRecord WHERE WarrantyId = @Id AND UserId = @UserId;";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            cmd.Parameters.AddWithValue("@UserId", userId);
            return await cmd.ExecuteNonQueryAsync() > 0 ? Ok(new { deleted = true }) : NotFound();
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
