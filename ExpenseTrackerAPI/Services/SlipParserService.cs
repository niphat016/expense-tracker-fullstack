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
            string currentUsername,
            CoupleStatusDto coupleStatus,
            List<SavingsGoalDto> goals,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(text))
            {
                throw new ArgumentException("กรุณาพิมพ์ข้อความรายการที่ต้องการบันทึก");
            }

            var geminiApiKey = ResolveGeminiApiKey();

            var partnerContext = coupleStatus.IsLinked && coupleStatus.PartnerUserId.HasValue
                ? $"Username: \"{coupleStatus.PartnerUsername}\" (UserID: {coupleStatus.PartnerUserId.Value})"
                : "null (user has not linked a partner yet)";

            var goalsListText = goals.Count > 0
                ? string.Join("\n", goals.Select(g =>
                    $"- GoalID: {g.GoalId}, GoalName: \"{g.GoalName}\", CurrentAmount: {g.CurrentAmount:0.##}, TargetAmount: {g.TargetAmount:0.##}"))
                : "(no savings goals created yet)";

            var prompt = $@"You are an intelligent Thai couple finance & savings assistant.
Understand the user's natural Thai/English chat message, slang, shorthand, or typos by reasoning about its real-world meaning and context.

Context:
- Current User (""ME""): Username: ""{currentUsername}"" (UserID: {coupleStatus.CurrentUserId})
- Partner (""PARTNER""): {partnerContext}
- Existing Savings Goals:
{goalsListText}

Default Rules:
- If the input is a general expense or short item+price (e.g. ""หมูทะ 389"", ""ค่ากาแฟ 120"") WITHOUT mentioning saving money, piggy bank, or goals, ALWAYS classify as ""actionType"": ""IOU"", ""paidBy"": ""ME"", and ""splitAmount"": totalAmount / 2 (50/50 split).
- If the input mentions saving money, keeping money, or depositing into a piggy bank/goal (e.g. ""เก็บตัง 500"", ""หยอดกระปุกเที่ยว 300""), classify as ""actionType"": ""GOAL_DEPOSIT"".

Decide which ONE of the two action types fits best and return strict JSON ONLY:

1) ""actionType"": ""IOU"" (paying for something together, splitting a bill, buying something for the other person, or advancing money between ME and PARTNER):
- ""actionType"": ""IOU""
- ""paidBy"": ""ME"" or ""PARTNER"" (default ""ME""; use ""PARTNER"" only if the text clearly states the partner paid or bought for ME)
- ""description"": string (concise, clean Thai/English item description without the price)
- ""totalAmount"": number (total amount in THB)
- ""splitAmount"": number (amount owed to the payer; default totalAmount / 2 for shared expenses, or totalAmount if paid solely on behalf of the other person)

2) ""actionType"": ""GOAL_DEPOSIT"" (saving money, putting money into a piggy bank or savings goal):
- ""actionType"": ""GOAL_DEPOSIT""
- ""paidBy"": ""ME""
- ""goalId"": integer or null (semantically match the closest GoalID from Existing Savings Goals above — for example ""เก็บตังไปทะเล"" matches ""ทริปเที่ยว"" — or return null if no existing goal is a reasonable match)
- ""goalName"": string (the matched GoalName, or a clean suggested Thai goal name if goalId is null)
- ""amount"": number (deposit amount in THB)

User input: ""{text.Trim()}""";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: null,
                geminiApiKey,
                timeoutSeconds: 8,
                disableThinkingOn25: true,
                cancellationToken);

            var sanitizedJson = cleanJson.Trim();
            if (sanitizedJson.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
            {
                sanitizedJson = sanitizedJson[7..].Trim();
            }
            else if (sanitizedJson.StartsWith("```", StringComparison.Ordinal))
            {
                sanitizedJson = sanitizedJson[3..].Trim();
            }
            if (sanitizedJson.EndsWith("```", StringComparison.Ordinal))
            {
                sanitizedJson = sanitizedJson[..^3].Trim();
            }

            CoupleParseTextResultDto? parsedDto;
            try
            {
                parsedDto = JsonSerializer.Deserialize<CoupleParseTextResultDto>(
                    sanitizedJson,
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (JsonException ex)
            {
                throw new ArgumentException($"ไม่สามารถอ่านผลลัพธ์ JSON จาก Gemini AI ได้: {ex.Message}");
            }

            if (parsedDto == null)
            {
                throw new ArgumentException("Gemini AI ส่งผลลัพธ์ว่างเปล่า กรุณาลองใหม่อีกครั้ง");
            }

            var normalizedAction = parsedDto.ActionType?.Trim().ToUpperInvariant();
            if (normalizedAction == "GOAL_DEPOSIT")
            {
                var matchedGoal = parsedDto.GoalId.HasValue
                    ? goals.FirstOrDefault(g => g.GoalId == parsedDto.GoalId.Value)
                    : null;

                var amount = parsedDto.Amount ?? 0m;
                if (amount < 0) amount = 0;

                return new CoupleParseTextResultDto
                {
                    ActionType = "GOAL_DEPOSIT",
                    PaidBy = "ME",
                    GoalId = matchedGoal?.GoalId,
                    GoalName = matchedGoal?.GoalName ?? (string.IsNullOrWhiteSpace(parsedDto.GoalName) ? text.Trim() : parsedDto.GoalName.Trim()),
                    Amount = amount
                };
            }

            var rawPaidBy = parsedDto.PaidBy?.Trim().ToUpperInvariant() ?? "ME";
            var normalizedPaidBy = rawPaidBy == "PARTNER" && coupleStatus.IsLinked && coupleStatus.PartnerUserId.HasValue
                ? "PARTNER"
                : "ME";

            var totalAmount = parsedDto.TotalAmount ?? parsedDto.Amount ?? 0m;
            if (totalAmount < 0) totalAmount = 0;

            var splitAmount = parsedDto.SplitAmount ?? 0m;
            if (splitAmount <= 0 && totalAmount > 0)
            {
                splitAmount = Math.Round(totalAmount / 2m, 2);
            }

            return new CoupleParseTextResultDto
            {
                ActionType = "IOU",
                PaidBy = normalizedPaidBy,
                Description = string.IsNullOrWhiteSpace(parsedDto.Description) ? text.Trim() : parsedDto.Description.Trim(),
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

        public async Task<ReceiptItemizeResultDto> ItemizeReceiptAsync(IFormFile? file, CancellationToken cancellationToken = default)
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

            const string prompt = @"You are a receipt & bill itemizer AI.
First, check whether the image is a bank transfer slip (e.g. PromptPay, KBank, SCB, Bangkok Bank, Krungthai, TrueMoney transfer receipt with NO itemized products) OR a store/restaurant receipt.

If it is a bank transfer slip with NO itemized products, return strict JSON ONLY:
{
  ""isTransferSlip"": true,
  ""message"": ""รูปนี้เป็นสลิปโอนเงิน ไม่มีรายการสินค้าย่อย กรุณาเลือกรูปใบเสร็จร้านค้า""
}

If it is a store or restaurant receipt with line items, extract every line item and return strict JSON ONLY:
{
  ""isTransferSlip"": false,
  ""merchant"": ""Store or restaurant name (string)"",
  ""items"": [
    { ""name"": ""Item name"", ""qty"": 1, ""price"": 120.00 }
  ],
  ""vatAndService"": 15.00,
  ""grandTotal"": 135.00
}
Rules:
- ""price"" must be the total line price for that item (after any item-level discount, before VAT/service charge).
- ""vatAndService"" is the sum of VAT and Service Charge (0 if none).
- ""grandTotal"" is the final total payable amount on the receipt.
- Return pure JSON only, no markdown fences.";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: (mimeType, Convert.ToBase64String(bytes)),
                geminiApiKey,
                timeoutSeconds: 18,
                disableThinkingOn25: true,
                cancellationToken);

            var sanitized = StripMarkdownCodeFence(cleanJson);
            ReceiptItemizeResultDto? result;
            try
            {
                result = JsonSerializer.Deserialize<ReceiptItemizeResultDto>(
                    sanitized,
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (JsonException ex)
            {
                throw new ArgumentException($"ไม่สามารถอ่านผลลัพธ์รายการย่อยจาก Gemini AI ได้: {ex.Message}");
            }

            if (result != null && result.IsTransferSlip)
            {
                result.Message = string.IsNullOrWhiteSpace(result.Message)
                    ? "รูปนี้เป็นสลิปโอนเงิน ไม่มีรายการสินค้าย่อย กรุณาเลือกรูปใบเสร็จร้านค้า"
                    : result.Message.Trim();
                return result;
            }

            if (result == null || result.Items == null || result.Items.Count == 0)
            {
                throw new ArgumentException("ไม่พบรายการสินค้าในใบเสร็จ กรุณาถ่ายภาพให้ชัดขึ้นแล้วลองใหม่");
            }

            result.Merchant = string.IsNullOrWhiteSpace(result.Merchant) ? "บิล/ใบเสร็จ" : result.Merchant.Trim();
            foreach (var item in result.Items)
            {
                item.Name = string.IsNullOrWhiteSpace(item.Name) ? "รายการ" : item.Name.Trim();
                if (item.Qty <= 0) item.Qty = 1;
                if (item.Price < 0) item.Price = 0;
            }
            if (result.VatAndService < 0) result.VatAndService = 0;
            if (result.GrandTotal <= 0)
            {
                result.GrandTotal = result.Items.Sum(i => i.Price) + result.VatAndService;
            }

            return result;
        }

        public async Task<SpendingRoastResponse> GenerateSpendingRoastAsync(
            int userId,
            string? persona,
            CancellationToken cancellationToken = default)
        {
            var normalizedPersona = (persona ?? "bestie").Trim().ToLowerInvariant();
            if (normalizedPersona is not ("bestie" or "savage" or "mom"))
            {
                normalizedPersona = "bestie";
            }

            var thaiToday = DateTime.UtcNow.AddHours(7).Date;
            var endDate = thaiToday.AddDays(1);
            var startDate = thaiToday.AddDays(-7);
            var transactions = await _transactionRepository.GetAllAsync(userId, null, null, null, startDate, endDate);
            var expenses = transactions.Where(t => t.TransType != "INCOME").ToList();

            if (expenses.Count == 0)
            {
                return new SpendingRoastResponse
                {
                    Headline = "7 วันที่ผ่านมา ยังไม่มีรายจ่ายให้แซวเลย!",
                    RoastText = "กระเป๋าตังค์ยังนิ่งสนิทตลอด 7 วันล่าสุด ลองจดรายจ่ายสักหน่อยแล้วค่อยกลับมาให้ AI เช็กสภาพให้นะ",
                    LeakSpot = "ยังไม่มีจุดเงินรั่วไหล",
                    SavingTip = "เริ่มต้นจดทุกรายจ่ายเล็กๆ เช่น ค่ากาแฟหรือค่าส่งอาหารตั้งแต่วันนี้เลย"
                };
            }

            var totalExpense = expenses.Sum(e => e.Amount);
            var byCategory = expenses
                .GroupBy(e => e.CategoryName)
                .Select(g => new { Category = g.Key, Total = g.Sum(x => x.Amount), Count = g.Count() })
                .OrderByDescending(g => g.Total)
                .ToList();

            var categorySummary = string.Join("\n", byCategory.Select(c =>
                $"- {c.Category}: {c.Total:N2} บาท ({c.Count} ครั้ง)"));

            var topDay = expenses
                .GroupBy(e => e.TransDate)
                .Select(g => new { Date = g.Key, Total = g.Sum(x => x.Amount), Count = g.Count() })
                .OrderByDescending(g => g.Total)
                .FirstOrDefault();

            var notableItems = string.Join(", ", expenses
                .OrderByDescending(e => e.Amount)
                .Take(6)
                .Select(e => $"{(string.IsNullOrWhiteSpace(e.Description) ? e.CategoryName : e.Description)} {e.Amount:N0}฿ ({e.PaymentMethod})"));

            var personaInstruction = normalizedPersona switch
            {
                "savage" => "Persona: 'savage' — นักวิเคราะห์การเงินสายโหด ปากแจ๋ว กวนๆ จิกกัดพฤติกรรมการกิน/ช้อปแบบตลกๆ แต่ข้อมูลแม่นยำ (ห้ามหยาบคายเกินงาม)",
                "mom" => "Persona: 'mom' — ฟีลแม่บ่นลูกเรื่องใช้เงิน อบอุ่น แฝงความห่วงใย เช่น 'ลูกเอ๊ย...' 'แม่บอกแล้วใช่ไหม...'",
                _ => "Persona: 'bestie' — เพื่อนสนิทสายเตือนสติ คุยเป็นกันเอง สนุกสนาน ให้กำลังใจแต่เตือนจุดที่ฟุ่มเฟือยตรงๆ"
            };

            var geminiApiKey = ResolveGeminiApiKey();
            var prompt = $@"You are a Thai personal finance commentator.
{personaInstruction}

Analyze the user's last 7 days of expenses ({startDate:yyyy-MM-dd} to {endDate:yyyy-MM-dd}) and return strict JSON ONLY (no markdown, no emojis):
{{
  ""headline"": ""พาดหัวจี๊ดๆ 1 ประโยคสั้นๆ"",
  ""roastText"": ""เนื้อหาวิเคราะห์ 3-4 ประโยคภาษาไทยธรรมชาติ ตามคาแรกเตอร์ที่กำหนด"",
  ""leakSpot"": ""จุดเงินรั่วไหลหลัก 1 วลีสั้นๆ"",
  ""savingTip"": ""คำแนะนำที่ทำได้จริงทันที 1 ข้อ""
}}

Data:
- Total 7-day expense: {totalExpense:N2} THB ({expenses.Count} items)
- Peak spending day: {topDay?.Date} ({topDay?.Total:N2} THB, {topDay?.Count} items)
- Breakdown by category:
{categorySummary}
- Top notable expenses: {notableItems}";

            var (cleanJson, _) = await CallGeminiJsonAsync(
                prompt,
                inlineImage: null,
                geminiApiKey,
                timeoutSeconds: 12,
                disableThinkingOn25: true,
                cancellationToken);

            var sanitized = StripMarkdownCodeFence(cleanJson);
            SpendingRoastResponse? result;
            try
            {
                result = JsonSerializer.Deserialize<SpendingRoastResponse>(
                    sanitized,
                    new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            }
            catch (JsonException ex)
            {
                throw new ArgumentException($"ไม่สามารถอ่านผลลัพธ์การวิเคราะห์จาก AI ได้: {ex.Message}");
            }

            return result ?? new SpendingRoastResponse
            {
                Headline = "สรุปการใช้เงิน 7 วันล่าสุด",
                RoastText = $"สัปดาห์นี้ใช้จ่ายไปทั้งหมด {totalExpense:N2} บาท",
                LeakSpot = byCategory.FirstOrDefault()?.Category ?? "ค่าใช้จ่ายทั่วไป",
                SavingTip = "ลองตั้งงบรายสัปดาห์สำหรับหมวดที่ใช้บ่อยที่สุด"
            };
        }

        private static string StripMarkdownCodeFence(string raw)
        {
            var sanitized = raw.Trim();
            if (sanitized.StartsWith("```json", StringComparison.OrdinalIgnoreCase))
            {
                sanitized = sanitized[7..].Trim();
            }
            else if (sanitized.StartsWith("```", StringComparison.Ordinal))
            {
                sanitized = sanitized[3..].Trim();
            }
            if (sanitized.EndsWith("```", StringComparison.Ordinal))
            {
                sanitized = sanitized[..^3].Trim();
            }
            var firstBrace = sanitized.IndexOf('{');
            var lastBrace = sanitized.LastIndexOf('}');
            if (firstBrace >= 0 && lastBrace > firstBrace)
            {
                sanitized = sanitized[firstBrace..(lastBrace + 1)];
            }
            return sanitized;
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

            var prompt = $@"You are an expert Thai bank transfer slip AND store/restaurant receipt reader.
Analyze the image carefully and classify ""documentType"" using these STRICT rules:
1. ""receipt"" (Store / Restaurant / Convenience Store Receipt):
   - ANY document containing itemized products, food, drinks, quantities, or per-item prices (e.g. 7-Eleven, Lotus's, Big C, supermarkets, restaurants, cafes, delivery receipts).
   - IMPORTANT: EVEN IF the bottom of the receipt shows a QR Code, PromptPay logo, barcode, or payment summary, it MUST STILL be classified as ""receipt""!
   - Extract EVERY product/food line item with its net line price into ""items"" as [{{ ""name"": ""item name"", ""qty"": 1, ""price"": 120.00 }}].
2. ""transfer_slip"" (Bank / E-Wallet Money Transfer Slip ONLY):
   - ONLY bank/e-wallet money transfer confirmations (e.g. K PLUS, SCB EASY, Krungthai NEXT, Bangkok Bank, TrueMoney) showing sender-recipient names, transaction reference, and a SINGLE transfer amount with NO itemized products.
   - Return empty array [] for ""items"".

Return strict JSON with these exact lowercase camelCase keys:
- ""documentType"": ""receipt"" or ""transfer_slip""
- ""type"": string (""รายรับ"" if incoming/received money, or ""รายจ่าย"" if outgoing payment/transfer/purchase)
- ""amount"": number (total transfer or grand total receipt amount in THB, e.g. 150.00; null if unreadable)
- ""transDate"": string (date in YYYY-MM-DD Gregorian format; if Thai Buddhist Era year like 2569 or 69 is shown, convert to Gregorian by subtracting 543, e.g. 2569 -> 2026; use today ""{DateTime.Today:yyyy-MM-dd}"" only if unreadable)
- ""description"": string (concise readable payee/merchant/store name or memo in Thai/English, e.g. ""7-Eleven"", ""โอนให้ นายสมชาย"", ""Starbucks"")
- ""paymentMethod"": ""โอนจ่าย""
- ""categoryId"": integer (choose the best matching categoryId from the list below based on payee, merchant, memo, and type)
- ""items"": array of {{ ""name"": string, ""qty"": number, ""price"": number }}
- ""vatAndService"": number (sum of VAT and Service Charge if receipt, or 0)
- ""rawText"": string (visible text extracted from the image)

Available categories:
{categoryListText}";

            var (cleanJson, usedModel) = await CallGeminiJsonAsync(
                prompt,
                (mimeType, Convert.ToBase64String(imageBytes)),
                apiKey,
                timeoutSeconds: 15,
                disableThinkingOn25: false,
                cancellationToken);

            var sanitizedJson = StripMarkdownCodeFence(cleanJson);
            using var parsed = JsonDocument.Parse(sanitizedJson);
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

            var docTypeRaw = root.TryGetProperty("documentType", out var dtEl) && dtEl.ValueKind == JsonValueKind.String
                ? dtEl.GetString()?.Trim().ToLowerInvariant()
                : null;

            var items = new List<ReceiptItemDto>();
            if (root.TryGetProperty("items", out var itemsEl) && itemsEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var itemEl in itemsEl.EnumerateArray())
                {
                    if (itemEl.ValueKind != JsonValueKind.Object) continue;
                    var itemName = itemEl.TryGetProperty("name", out var nEl) && nEl.ValueKind == JsonValueKind.String
                        ? nEl.GetString()?.Trim()
                        : null;
                    if (string.IsNullOrWhiteSpace(itemName)) continue;

                    var itemQty = itemEl.TryGetProperty("qty", out var qEl) && qEl.ValueKind == JsonValueKind.Number
                        ? qEl.GetDecimal()
                        : 1m;
                    var itemPrice = itemEl.TryGetProperty("price", out var pEl) && pEl.ValueKind == JsonValueKind.Number
                        ? pEl.GetDecimal()
                        : 0m;

                    items.Add(new ReceiptItemDto
                    {
                        Name = itemName,
                        Qty = itemQty > 0 ? itemQty : 1m,
                        Price = itemPrice >= 0 ? itemPrice : 0m
                    });
                }
            }

            var vatAndService = root.TryGetProperty("vatAndService", out var vatEl) && vatEl.ValueKind == JsonValueKind.Number
                ? Math.Max(0m, vatEl.GetDecimal())
                : 0m;

            var normalizedDocType = items.Count > 0 || docTypeRaw == "receipt"
                ? "receipt"
                : "transfer_slip";

            return new SlipParseResultDto
            {
                Type = normalizedType,
                Amount = amount,
                TransDate = transDate,
                Description = description.Trim(),
                CategoryId = validCategoryId,
                PaymentMethod = "โอนจ่าย",
                RawText = rawText,
                Engine = $"{usedModel} OCR",
                DocumentType = normalizedDocType,
                Items = normalizedDocType == "receipt" ? items : [],
                VatAndService = vatAndService
            };
        }
    }
}
