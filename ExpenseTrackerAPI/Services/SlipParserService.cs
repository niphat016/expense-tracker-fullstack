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
        private readonly ITransactionRepository _transactionRepository;
        private readonly IBudgetRepository _budgetRepository;
        private readonly IConfiguration _configuration;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<SlipParserService> _logger;

        public SlipParserService(
            ICategoryRepository categoryRepository,
            ITransactionRepository transactionRepository,
            IBudgetRepository budgetRepository,
            IConfiguration configuration,
            IHttpClientFactory httpClientFactory,
            IWebHostEnvironment env,
            ILogger<SlipParserService> logger)
        {
            _categoryRepository = categoryRepository;
            _transactionRepository = transactionRepository;
            _budgetRepository = budgetRepository;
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
Analyze the meaning and context of the user's Thai/English transaction note (even if it is ONLY an item/service name with NO price, such as ""รองเท้า"", ""ค่าตัดผม"", ""ชาบู"") and return strict JSON with ONLY these exact keys:
- ""type"": string (either ""รายจ่าย"" or ""รายรับ"")
- ""amount"": number (transaction amount in THB; return 0 if no amount/price is mentioned)
- ""description"": string (concise, clean item description in Thai/English without the price or payment method)
- ""categoryId"": integer (choose the most accurate matching categoryId from the list below based on the meaning of the text)
- ""paymentMethod"": string (must be one of: ""เงินสด"", ""โอนจ่าย"", ""บัตรเครดิต""; default to ""เงินสด"" if not specified)

User input: ""{text.Trim()}""

Available categories:
{categoryListText}";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: null,
                geminiApiKey,
                timeoutSeconds: 8,
                disableThinkingOn25: true,
                cancellationToken);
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
                : 0m;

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

        public async Task<CoupleParseTextResultDto> ParseCoupleTextAsync(
            string? text,
            List<SavingsGoalDto> goals,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ArgumentException("กรุณาพิมพ์ข้อความรายการที่ต้องการบันทึก");
            }

            var geminiApiKey = ResolveGeminiApiKey();

            var goalsListText = goals.Count > 0
                ? string.Join("\n", goals.Select(g => $"- goalId: {g.GoalId}, name: \"{g.GoalName}\""))
                : "(no savings goals created yet)";

            var prompt = $@"You are a smart Thai couple finance & savings assistant.
Analyze the user's Thai/English natural language input (even with typos, slang, or abbreviations) and classify it into ONE of two action types, returning strict JSON:

Type 1 — ""IOU"" (shared expense with partner, splitting a bill, or paying on behalf of partner):
- ""actionType"": ""IOU""
- ""description"": string (clean, concise item description in Thai/English without the price)
- ""totalAmount"": number (total bill/payment amount in THB)
- ""splitAmount"": number (amount the partner owes. If the text indicates splitting/half like ""หารกัน"", ""หาร 2"", ""คนละครึ่ง"", ""แชร์กัน"", set splitAmount = totalAmount / 2. If the text indicates paying solely on behalf of the partner like ""จ่ายให้แฟน 200"", ""ออกให้ก่อน 200"", set splitAmount = totalAmount.)

Type 2 — ""GOAL_DEPOSIT"" (putting money into a savings goal / piggy bank like ""หยอดกระปุก"", ""ออมเงิน"", ""เก็บเงิน"", ""เติมกระปุก""):
- ""actionType"": ""GOAL_DEPOSIT""
- ""goalId"": integer or null (match the closest goalId from the available savings goals list below; return null if none of the existing goals is a reasonable match)
- ""goalName"": string (the matched goal's name, or the new goal name detected from the text if goalId is null)
- ""amount"": number (deposit amount in THB)

User input: ""{text.Trim()}""

Available savings goals:
{goalsListText}";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: null,
                geminiApiKey,
                timeoutSeconds: 8,
                disableThinkingOn25: true,
                cancellationToken);

            using var parsed = JsonDocument.Parse(cleanJson);
            var root = parsed.RootElement;

            var rawAction = root.TryGetProperty("actionType", out var actEl) && actEl.ValueKind == JsonValueKind.String
                ? actEl.GetString()?.Trim().ToUpperInvariant()
                : "IOU";

            if (rawAction == "GOAL_DEPOSIT")
            {
                int? parsedGoalId = root.TryGetProperty("goalId", out var gidEl) && gidEl.ValueKind == JsonValueKind.Number
                    ? gidEl.GetInt32()
                    : null;

                var matchedGoal = parsedGoalId.HasValue
                    ? goals.FirstOrDefault(g => g.GoalId == parsedGoalId.Value)
                    : null;

                var rawGoalName = root.TryGetProperty("goalName", out var gnameEl) && gnameEl.ValueKind == JsonValueKind.String
                    ? gnameEl.GetString()?.Trim()
                    : null;

                var amount = root.TryGetProperty("amount", out var amtEl) && amtEl.ValueKind == JsonValueKind.Number
                    ? amtEl.GetDecimal()
                    : 0m;

                return new CoupleParseTextResultDto
                {
                    ActionType = "GOAL_DEPOSIT",
                    GoalId = matchedGoal?.GoalId,
                    GoalName = matchedGoal?.GoalName ?? (string.IsNullOrWhiteSpace(rawGoalName) ? text.Trim() : rawGoalName),
                    Amount = amount < 0 ? 0 : amount
                };
            }

            var description = root.TryGetProperty("description", out var descEl) && descEl.ValueKind == JsonValueKind.String
                ? descEl.GetString()?.Trim()
                : null;

            var totalAmount = root.TryGetProperty("totalAmount", out var totEl) && totEl.ValueKind == JsonValueKind.Number
                ? totEl.GetDecimal()
                : 0m;

            var splitAmount = root.TryGetProperty("splitAmount", out var splEl) && splEl.ValueKind == JsonValueKind.Number
                ? splEl.GetDecimal()
                : 0m;

            if (totalAmount < 0) totalAmount = 0;
            if (splitAmount <= 0 && totalAmount > 0)
            {
                splitAmount = Math.Round(totalAmount / 2m, 2);
            }

            return new CoupleParseTextResultDto
            {
                ActionType = "IOU",
                Description = string.IsNullOrWhiteSpace(description) ? text.Trim() : description,
                TotalAmount = totalAmount,
                SplitAmount = splitAmount
            };
        }

        public async Task<AiInsightsResponse> GenerateMonthlyInsightsAsync(
            int userId,
            int month,
            int year,
            CancellationToken cancellationToken = default)
        {
            if (month < 1 || month > 12 || year < 2000 || year > 2100)
            {
                throw new ArgumentException("กรุณาระบุเดือน (1-12) และปี (ค.ศ.) ให้ถูกต้อง");
            }

            var startDate = new DateTime(year, month, 1);
            var endDate = new DateTime(year, month, DateTime.DaysInMonth(year, month));

            var transactions = await _transactionRepository.GetAllAsync(userId, null, null, null, startDate, endDate);
            var budgets = await _budgetRepository.GetByUserIdAsync(userId);

            var totalIncome = transactions.Where(t => t.TransType == "INCOME").Sum(t => t.Amount);
            var totalExpense = transactions.Where(t => t.TransType == "EXPENSE").Sum(t => t.Amount);

            if (transactions.Count == 0)
            {
                return new AiInsightsResponse
                {
                    Insights = "• ยังไม่มีรายการรายรับ-รายจ่ายในเดือนที่เลือก ลองบันทึกรายการก่อนแล้วให้ AI ช่วยวิเคราะห์สุขภาพการเงินนะครับ",
                    TotalIncome = 0,
                    TotalExpense = 0
                };
            }

            var expenseByCategory = transactions
                .Where(t => t.TransType == "EXPENSE")
                .GroupBy(t => new { t.CategoryID, t.CategoryName })
                .Select(g => new
                {
                    g.Key.CategoryID,
                    g.Key.CategoryName,
                    Spent = g.Sum(x => x.Amount)
                })
                .OrderByDescending(x => x.Spent)
                .ToList();

            var budgetMap = budgets.ToDictionary(b => b.CategoryId, b => b.MonthlyLimit);

            var categoryLines = expenseByCategory.Count > 0
                ? string.Join("\n", expenseByCategory.Select(c =>
                    budgetMap.TryGetValue(c.CategoryID, out var limit) && limit > 0
                        ? $"- {c.CategoryName}: ใช้ไป {c.Spent:N2} บาท (งบที่ตั้งไว้ {limit:N2} บาท)"
                        : $"- {c.CategoryName}: ใช้ไป {c.Spent:N2} บาท (ไม่ได้ตั้งงบ)"))
                : "- ไม่มีรายจ่ายในเดือนนี้";

            var geminiApiKey = ResolveGeminiApiKey();

            var prompt = $@"คุณคือผู้ช่วยวางแผนการเงินส่วนตัวที่พูดคุยเป็นกันเองและเข้าใจง่าย
วิเคราะห์ข้อมูลการเงินเดือน {month}/{year} ต่อไปนี้ แล้วสรุปเป็นภาษาไทยแบบกระชับ อ่านง่าย 3-4 ข้อ (ขึ้นต้นแต่ละข้อด้วย • ) ครอบคลุม:
1. ภาพรวมรายรับ vs รายจ่าย และเงินคงเหลือ
2. หมวดหมู่ที่ใช้จ่ายมากที่สุด
3. การเปรียบเทียบกับงบประมาณที่ตั้งไว้ (ถ้ามีหมวดที่ตั้งงบ)
4. คำแนะนำในการประหยัดหรือบริหารเงินที่ใช้ได้จริง 1 ข้อ

ข้อมูลสรุป:
- รายรับรวม: {totalIncome:N2} บาท
- รายจ่ายรวม: {totalExpense:N2} บาท
- คงเหลือสุทธิ: {(totalIncome - totalExpense):N2} บาท
- รายจ่ายแยกตามหมวดหมู่:
{categoryLines}

ตอบกลับเป็น strict JSON ที่มีคีย์เดียวคือ ""insights"" (string ที่มี 3-4 ข้อคั่นด้วย \n)";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: null,
                geminiApiKey,
                timeoutSeconds: 8,
                disableThinkingOn25: true,
                cancellationToken);

            using var parsed = JsonDocument.Parse(cleanJson);
            var insightsText = parsed.RootElement.TryGetProperty("insights", out var insEl) && insEl.ValueKind == JsonValueKind.String
                ? insEl.GetString()?.Trim() ?? string.Empty
                : string.Empty;

            if (string.IsNullOrWhiteSpace(insightsText))
            {
                throw new ArgumentException("AI ไม่สามารถสรุปข้อมูลการเงินได้ กรุณาลองใหม่อีกครั้ง");
            }

            return new AiInsightsResponse
            {
                Insights = insightsText,
                TotalIncome = totalIncome,
                TotalExpense = totalExpense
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
            string prompt,
            (string MimeType, string Base64Data)? inlineImage,
            string apiKey,
            int timeoutSeconds,
            bool disableThinkingOn25,
            CancellationToken cancellationToken)
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(timeoutSeconds);

            var configuredModel = _configuration["Ocr:GeminiModel"];
            var modelsToTry = string.IsNullOrWhiteSpace(configuredModel)
                ? new[] { "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview", "gemini-flash-latest" }
                : new[] { configuredModel.Trim(), "gemini-3-flash-preview", "gemini-3.1-flash-lite-preview" };

            string? responseJson = null;
            string usedModel = modelsToTry[0];
            System.Net.HttpStatusCode lastStatus = System.Net.HttpStatusCode.ServiceUnavailable;
            string? lastErrorBody = null;

            using var overallCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            overallCts.CancelAfter(TimeSpan.FromSeconds(timeoutSeconds));

            foreach (var model in modelsToTry.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                if (overallCts.IsCancellationRequested) break;

                var parts = new List<object> { new { text = prompt } };
                if (inlineImage.HasValue)
                {
                    parts.Add(new
                    {
                        inline_data = new
                        {
                            mime_type = inlineImage.Value.MimeType,
                            data = inlineImage.Value.Base64Data
                        }
                    });
                }

                object generationConfig = disableThinkingOn25 && model.Contains("2.5", StringComparison.OrdinalIgnoreCase)
                    ? new
                    {
                        thinkingConfig = new { thinkingBudget = 0 },
                        responseMimeType = "application/json"
                    }
                    : new
                    {
                        responseMimeType = "application/json"
                    };

                var jsonPayload = JsonSerializer.Serialize(new
                {
                    contents = new[] { new { parts } },
                    generationConfig
                });

                var url = $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent?key={Uri.EscapeDataString(apiKey)}";
                using var content = new StringContent(jsonPayload, Encoding.UTF8, "application/json");

                try
                {
                    using var response = await client.PostAsync(url, content, overallCts.Token);
                    var body = await response.Content.ReadAsStringAsync(overallCts.Token);

                    if (response.IsSuccessStatusCode)
                    {
                        responseJson = body;
                        usedModel = model;
                        break;
                    }

                    lastStatus = response.StatusCode;
                    lastErrorBody = body;
                    _logger.LogWarning("Gemini model {Model} failed with {StatusCode}: {Body}", model, response.StatusCode, body);

                    if (response.StatusCode is not (System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.TooManyRequests or System.Net.HttpStatusCode.ServiceUnavailable))
                    {
                        break;
                    }
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    _logger.LogWarning("Gemini model {Model} timed out after {Timeout}s", model, timeoutSeconds);
                    lastStatus = System.Net.HttpStatusCode.GatewayTimeout;
                    lastErrorBody = $"Gemini API ไม่ตอบกลับภายใน {timeoutSeconds} วินาที";
                    break;
                }
            }

            if (string.IsNullOrWhiteSpace(responseJson))
            {
                var detail = string.IsNullOrWhiteSpace(lastErrorBody)
                    ? $"HTTP {(int)lastStatus}"
                    : $"HTTP {(int)lastStatus}: {lastErrorBody}";
                throw new HttpRequestException($"ไม่สามารถเรียกใช้งาน Gemini API ได้ ({detail})", null, lastStatus);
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
Analyze the payee/recipient name, merchant/shop name, memo/note, and whether money is incoming or outgoing on this Thai bank slip image.
Return strict JSON with these exact keys:
- ""type"": string (""รายรับ"" if incoming/received money, or ""รายจ่าย"" if outgoing payment/transfer)
- ""amount"": number (transfer amount in THB, e.g. 150.00; null if unreadable)
- ""transDate"": string (transfer date in YYYY-MM-DD Gregorian format; if Thai Buddhist Era year like 2569 or 69 is shown, convert to Gregorian by subtracting 543, e.g. 2569 -> 2026; use today ""{DateTime.Today:yyyy-MM-dd}"" only if unreadable)
- ""description"": string (concise readable payee/merchant name or memo in Thai/English, e.g. ""โอนให้ นายสมชาย"" or ""Starbucks"" or memo text)
- ""paymentMethod"": ""โอนจ่าย""
- ""categoryId"": integer (choose the best matching categoryId from the list below based on payee, merchant, memo, and type)
- ""rawText"": string (visible text extracted from the slip)

Available categories:
{categoryListText}";

            var (cleanJson, usedModel) = await CallGeminiJsonAsync(
                prompt,
                (mimeType, Convert.ToBase64String(imageBytes)),
                apiKey,
                timeoutSeconds: 15,
                disableThinkingOn25: false,
                cancellationToken);

            using var parsed = JsonDocument.Parse(cleanJson);
            var root = parsed.RootElement;

            decimal? amount = root.TryGetProperty("amount", out var amtEl) && amtEl.ValueKind == JsonValueKind.Number
                ? amtEl.GetDecimal()
                : 0m;

            var transDate = root.TryGetProperty("transDate", out var dateEl) && dateEl.ValueKind == JsonValueKind.String
                ? dateEl.GetString() ?? DateTime.Today.ToString("yyyy-MM-dd")
                : DateTime.Today.ToString("yyyy-MM-dd");

            var description = root.TryGetProperty("description", out var descEl) && descEl.ValueKind == JsonValueKind.String
                ? descEl.GetString() ?? string.Empty
                : string.Empty;

            var rawText = root.TryGetProperty("rawText", out var rawEl) && rawEl.ValueKind == JsonValueKind.String
                ? rawEl.GetString() ?? string.Empty
                : string.Empty;

            var parsedType = root.TryGetProperty("type", out var typeEl) && typeEl.ValueKind == JsonValueKind.String
                ? typeEl.GetString()?.Trim()
                : null;
            var isIncome = string.Equals(parsedType, "รายรับ", StringComparison.OrdinalIgnoreCase)
                || string.Equals(parsedType, "INCOME", StringComparison.OrdinalIgnoreCase);
            var normalizedType = isIncome ? "รายรับ" : "รายจ่าย";

            int? aiCategoryId = root.TryGetProperty("categoryId", out var catEl) && catEl.ValueKind == JsonValueKind.Number
                ? catEl.GetInt32()
                : null;

            var expectedTransType = isIncome ? "INCOME" : "EXPENSE";
            var validCategoryId = aiCategoryId.HasValue && categories.Any(c => c.CategoryID == aiCategoryId.Value)
                ? aiCategoryId
                : categories.FirstOrDefault(c => c.TransType.Equals(expectedTransType, StringComparison.OrdinalIgnoreCase))?.CategoryID;

            return new SlipParseResultDto
            {
                Type = normalizedType,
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
