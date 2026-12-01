using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using System.Text;
using System.Text.Json;

namespace ExpenseTrackerAPI.Services
{
    public class SlipParserService : ISlipParserService
    {
        private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        private const long MaxFileSizeBytes = 10 * 1024 * 1024;
        private readonly ICategoryRepository _categoryRepository;
        private readonly IConfiguration _configuration;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<SlipParserService> _logger;

        public SlipParserService(
            ICategoryRepository categoryRepository,
            IConfiguration configuration,
            IHttpClientFactory httpClientFactory,
            IWebHostEnvironment env,
            ILogger<SlipParserService> logger)
        {
            _categoryRepository = categoryRepository;
            _configuration = configuration;
            _httpClientFactory = httpClientFactory;
            _env = env;
            _logger = logger;
        }

        public async Task<SlipParseResultDto> ParseSlipAsync(IFormFile? file, CancellationToken cancellationToken = default)
        {
            ValidateImageFile(file);
            var geminiApiKey = ResolveGeminiApiKey();

            using var memoryStream = new MemoryStream();
            await file!.CopyToAsync(memoryStream, cancellationToken);
            var bytes = memoryStream.ToArray();

            if (!HasValidImageSignature(bytes))
            {
                throw new ArgumentException("ไฟล์ที่อัปโหลดไม่ใช่ไฟล์รูปภาพที่ถูกต้อง");
            }

            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            var mimeType = GetMimeType(extension);
            var categories = await _categoryRepository.GetAllAsync();

            var result = await ParseWithGeminiAsync(bytes, mimeType, geminiApiKey.Trim(), categories, cancellationToken);
            result.SlipUrl = await SaveSlipImageAsync(bytes, extension, cancellationToken);
            return result;
        }

        private async Task<string> SaveSlipImageAsync(byte[] bytes, string extension, CancellationToken cancellationToken)
        {
            var webRoot = _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
            var uploadsDir = Path.Combine(webRoot, "uploads");
            Directory.CreateDirectory(uploadsDir);

            var fileName = $"slip_{Guid.NewGuid():N}{extension}";
            var fullPath = Path.Combine(uploadsDir, fileName);
            await File.WriteAllBytesAsync(fullPath, bytes, cancellationToken);
            return $"/uploads/{fileName}";
        }

        private static void ValidateImageFile(IFormFile? file)
        {
            if (file == null || file.Length == 0)
            {
                throw new ArgumentException("กรุณาเลือกไฟล์รูปภาพสลิป");
            }

            if (file.Length > MaxFileSizeBytes)
            {
                throw new ArgumentException("ขนาดไฟล์รูปภาพต้องไม่เกิน 10 MB");
            }

            var extension = Path.GetExtension(file.FileName);
            if (string.IsNullOrWhiteSpace(extension) || !AllowedExtensions.Contains(extension))
            {
                throw new ArgumentException("รองรับเฉพาะไฟล์รูปภาพ (.jpg, .jpeg, .png, .webp) เท่านั้น");
            }

            if (!string.IsNullOrWhiteSpace(file.ContentType) &&
                !file.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
            {
                throw new ArgumentException("ประเภทไฟล์ไม่ถูกต้อง กรุณาอัปโหลดไฟล์รูปภาพเท่านั้น");
            }
        }

        private static bool HasValidImageSignature(byte[] bytes)
        {
            if (bytes.Length < 12) return false;
            if (bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) return true;
            if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) return true;
            if (bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' &&
                bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P')
            {
                return true;
            }
            return false;
        }

        private static string GetMimeType(string extension) => extension switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };

        public async Task<TextParseResultDto> ParseTextAsync(string? text, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ArgumentException("กรุณาพิมพ์ข้อความรายการที่ต้องการบันทึก");
            }

            var geminiApiKey = ResolveGeminiApiKey();
            var categories = await _categoryRepository.GetAllAsync();

            var categoryListText = categories.Count > 0
                ? string.Join("\n", categories.Select(c => $"- categoryId: {c.CategoryID}, name: \"{c.CategoryName}\", type: \"{c.TransType}\""))
                : "- categoryId: 2, name: \"ค่าอาหารและเครื่องดื่ม\", type: \"EXPENSE\"";

            var prompt = $@"You are a smart Thai personal finance assistant.
Parse the user's short Thai/English transaction note into strict JSON with ONLY these exact keys:
- ""type"": string (either ""รายจ่าย"" or ""รายรับ"")
- ""amount"": number (transaction amount in THB; null if not mentioned)
- ""description"": string (concise, clean item description in Thai/English without the price or payment method)
- ""categoryId"": integer (choose the best matching categoryId from the list below)
- ""paymentMethod"": string (must be one of: ""เงินสด"", ""โอนจ่าย"", ""บัตรเครดิต""; default to ""เงินสด"" if not specified)

User input: ""{text.Trim()}""

Available categories:
{categoryListText}";

            var payload = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new object[]
                        {
                            new { text = prompt }
                        }
                    }
                },
                generationConfig = new
                {
                    responseMimeType = "application/json"
                }
            };

            var (cleanJson, _) = await CallGeminiJsonAsync(payload, geminiApiKey, cancellationToken);
            using var parsed = JsonDocument.Parse(cleanJson);
            var root = parsed.RootElement;

            var parsedType = root.TryGetProperty("type", out var typeEl) && typeEl.ValueKind == JsonValueKind.String
                ? typeEl.GetString()?.Trim()
                : null;
            var isIncome = string.Equals(parsedType, "รายรับ", StringComparison.OrdinalIgnoreCase)
                || string.Equals(parsedType, "INCOME", StringComparison.OrdinalIgnoreCase);
            var normalizedType = isIncome ? "รายรับ" : "รายจ่าย";

            decimal? amount = root.TryGetProperty("amount", out var amtEl) && amtEl.ValueKind == JsonValueKind.Number
                ? amtEl.GetDecimal()
                : null;

            var description = root.TryGetProperty("description", out var descEl) && descEl.ValueKind == JsonValueKind.String
                ? descEl.GetString()?.Trim() ?? text.Trim()
                : text.Trim();

            int? aiCategoryId = root.TryGetProperty("categoryId", out var catEl) && catEl.ValueKind == JsonValueKind.Number
                ? catEl.GetInt32()
                : null;

            var expectedTransType = isIncome ? "INCOME" : "EXPENSE";
            var validCategoryId = aiCategoryId.HasValue && categories.Any(c => c.CategoryID == aiCategoryId.Value)
                ? aiCategoryId
                : categories.FirstOrDefault(c => c.TransType.Equals(expectedTransType, StringComparison.OrdinalIgnoreCase))?.CategoryID;

            var rawMethod = root.TryGetProperty("paymentMethod", out var methodEl) && methodEl.ValueKind == JsonValueKind.String
                ? methodEl.GetString()?.Trim()
                : null;
            var normalizedMethod = rawMethod is "เงินสด" or "โอนจ่าย" or "บัตรเครดิต"
                ? rawMethod
                : "เงินสด";

            return new TextParseResultDto
            {
                Type = normalizedType,
                Amount = amount,
                Description = string.IsNullOrWhiteSpace(description) ? text.Trim() : description,
                CategoryId = validCategoryId,
                PaymentMethod = normalizedMethod
            };
        }

        private string ResolveGeminiApiKey()
        {
            var geminiApiKey = _configuration["Ocr:GeminiApiKey"];
            if (string.IsNullOrWhiteSpace(geminiApiKey))
            {
                geminiApiKey = _configuration["GeminiApiKey"]
                    ?? Environment.GetEnvironmentVariable("GEMINI_API_KEY");
            }

            if (string.IsNullOrWhiteSpace(geminiApiKey))
            {
                throw new ArgumentException("กรุณาตั้งค่า GeminiApiKey (Ocr__GeminiApiKey หรือ GEMINI_API_KEY) ก่อนใช้งานระบบวิเคราะห์ด้วย AI");
            }

            return geminiApiKey;
        }

        private async Task<(string CleanJson, string UsedModel)> CallGeminiJsonAsync(
            object payload,
            string apiKey,
            CancellationToken cancellationToken)
        {
            var client = _httpClientFactory.CreateClient();
            var configuredModel = _configuration["Ocr:GeminiModel"];
            var modelsToTry = string.IsNullOrWhiteSpace(configuredModel)
                ? new[] { "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview", "gemini-flash-latest" }
                : new[] { configuredModel.Trim(), "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview" };

            var jsonPayload = JsonSerializer.Serialize(payload);
            string? responseJson = null;
            string usedModel = modelsToTry[0];
            System.Net.HttpStatusCode lastStatus = System.Net.HttpStatusCode.ServiceUnavailable;

            foreach (var model in modelsToTry.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent?key={Uri.EscapeDataString(apiKey)}";
                using var content = new StringContent(jsonPayload, Encoding.UTF8, "application/json");
                using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                timeoutCts.CancelAfter(TimeSpan.FromSeconds(15));

                try
                {
                    using var response = await client.PostAsync(url, content, timeoutCts.Token);
                    var body = await response.Content.ReadAsStringAsync(timeoutCts.Token);

                    if (response.IsSuccessStatusCode)
                    {
                        responseJson = body;
                        usedModel = model;
                        break;
                    }

                    lastStatus = response.StatusCode;
                    _logger.LogWarning("Gemini model {Model} failed with {StatusCode}: {Body}", model, response.StatusCode, body);

                    if (response.StatusCode is not (System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.TooManyRequests or System.Net.HttpStatusCode.ServiceUnavailable))
                    {
                        break;
                    }
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    _logger.LogWarning("Gemini model {Model} timed out after 15s, trying next model", model);
                    lastStatus = System.Net.HttpStatusCode.GatewayTimeout;
                }
            }

            if (string.IsNullOrWhiteSpace(responseJson))
            {
                throw new ArgumentException($"ไม่สามารถเรียกใช้งาน Gemini API ได้ (HTTP {(int)lastStatus}) กรุณาลองใหม่อีกครั้งหรือตรวจสอบ GeminiApiKey");
            }

            using var doc = JsonDocument.Parse(responseJson);
            var text = doc.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString();

            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ArgumentException("Gemini AI ไม่สามารถวิเคราะห์ข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
            }

            var cleanJson = text.Trim().Trim('`');
            if (cleanJson.StartsWith("json", StringComparison.OrdinalIgnoreCase))
            {
                cleanJson = cleanJson[4..].Trim();
            }

            return (cleanJson, usedModel);
        }

        private async Task<SlipParseResultDto> ParseWithGeminiAsync(
            byte[] imageBytes,
            string mimeType,
            string apiKey,
            List<CategoryDto> categories,
            CancellationToken cancellationToken)
        {
            var categoryListText = categories.Count > 0
                ? string.Join("\n", categories.Select(c => $"- categoryId: {c.CategoryID}, name: \"{c.CategoryName}\", type: \"{c.TransType}\""))
                : "- categoryId: 2, name: \"ค่าอาหารและเครื่องดื่ม\", type: \"EXPENSE\"";

            var prompt = $@"You are an expert Thai bank transfer slip reader.
Extract the transfer details from this Thai bank slip image and return strict JSON with these exact keys:
- ""amount"": number (transfer amount in THB, e.g. 150.00; null if unreadable)
- ""transDate"": string (transfer date in YYYY-MM-DD Gregorian format; if Thai Buddhist Era year like 2569 or 69 is shown, convert to Gregorian by subtracting 543, e.g. 2569 -> 2026; use today ""{DateTime.Today:yyyy-MM-dd}"" only if unreadable)
- ""description"": string (concise readable payee/merchant name or memo in Thai/English, e.g. ""โอนให้ นายสมชาย"" or ""Starbucks"" or memo text)
- ""paymentMethod"": ""โอนจ่าย""
- ""categoryId"": integer (choose the best matching categoryId from the list below)
- ""rawText"": string (visible text extracted from the slip)

Available categories:
{categoryListText}";

            var payload = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new object[]
                        {
                            new { text = prompt },
                            new
                            {
                                inline_data = new
                                {
                                    mime_type = mimeType,
                                    data = Convert.ToBase64String(imageBytes)
                                }
                            }
                        }
                    }
                },
                generationConfig = new
                {
                    responseMimeType = "application/json"
                }
            };

            var (cleanJson, usedModel) = await CallGeminiJsonAsync(payload, apiKey, cancellationToken);

            using var parsed = JsonDocument.Parse(cleanJson);
            var root = parsed.RootElement;

            decimal? amount = root.TryGetProperty("amount", out var amtEl) && amtEl.ValueKind == JsonValueKind.Number
                ? amtEl.GetDecimal()
                : null;

            var transDate = root.TryGetProperty("transDate", out var dateEl) && dateEl.ValueKind == JsonValueKind.String
                ? dateEl.GetString() ?? DateTime.Today.ToString("yyyy-MM-dd")
                : DateTime.Today.ToString("yyyy-MM-dd");

            var description = root.TryGetProperty("description", out var descEl) && descEl.ValueKind == JsonValueKind.String
                ? descEl.GetString() ?? string.Empty
                : string.Empty;

            var rawText = root.TryGetProperty("rawText", out var rawEl) && rawEl.ValueKind == JsonValueKind.String
                ? rawEl.GetString() ?? string.Empty
                : string.Empty;

            int? aiCategoryId = root.TryGetProperty("categoryId", out var catEl) && catEl.ValueKind == JsonValueKind.Number
                ? catEl.GetInt32()
                : null;

            var validCategoryId = aiCategoryId.HasValue && categories.Any(c => c.CategoryID == aiCategoryId.Value)
                ? aiCategoryId
                : categories.FirstOrDefault(c => c.TransType.Equals("EXPENSE", StringComparison.OrdinalIgnoreCase))?.CategoryID;

            return new SlipParseResultDto
            {
                Amount = amount,
                TransDate = transDate,
                Description = description.Trim(),
                CategoryId = validCategoryId,
                PaymentMethod = "โอนจ่าย",
                RawText = rawText,
                Engine = $"{usedModel} OCR"
            };
        }
    }
}
