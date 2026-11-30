using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ExpenseTrackerAPI.Services
{
    public class SlipParserService : ISlipParserService
    {
        private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
        {
            ".jpg", ".jpeg", ".png", ".webp"
        };

        private static readonly Dictionary<string, int> MonthMap = new(StringComparer.OrdinalIgnoreCase)
        {
            ["ม.ค."] = 1, ["มกราคม"] = 1, ["jan"] = 1, ["january"] = 1,
            ["ก.พ."] = 2, ["กุมภาพันธ์"] = 2, ["feb"] = 2, ["february"] = 2,
            ["มี.ค."] = 3, ["มีนาคม"] = 3, ["mar"] = 3, ["march"] = 3,
            ["เม.ย."] = 4, ["เมษายน"] = 4, ["apr"] = 4, ["april"] = 4,
            ["พ.ค."] = 5, ["พฤษภาคม"] = 5, ["may"] = 5,
            ["มิ.ย."] = 6, ["มิถุนายน"] = 6, ["jun"] = 6, ["june"] = 6,
            ["ก.ค."] = 7, ["กรกฎาคม"] = 7, ["jul"] = 7, ["july"] = 7,
            ["ส.ค."] = 8, ["สิงหาคม"] = 8, ["aug"] = 8, ["august"] = 8,
            ["ก.ย."] = 9, ["กันยายน"] = 9, ["sep"] = 9, ["sept"] = 9, ["september"] = 9,
            ["ต.ค."] = 10, ["ตุลาคม"] = 10, ["oct"] = 10, ["october"] = 10,
            ["พ.ย."] = 11, ["พฤศจิกายน"] = 11, ["nov"] = 11, ["november"] = 11,
            ["ธ.ค."] = 12, ["ธันวาคม"] = 12, ["dec"] = 12, ["december"] = 12
        };

        // กฎจับคู่คำสำคัญสำหรับเดาหมวดหมู่แบบ Offline OCR
        private static readonly (string CategoryHint, string[] Keywords)[] CategoryKeywordRules =
        [
            ("อาหาร", ["อาหาร", "เครื่องดื่ม", "กาแฟ", "ชา", "ข้าว", "ก๋วยเตี๋ยว", "cafe", "coffee", "starbucks", "amazon", "kfc", "mcdonald", "grabfood", "lineman", "foodpanda", "7-eleven", "7eleven", "เซเว่น", "bakery", "ขนม", "สุกี้", "ชาบู", "หมูกระทะ"]),
            ("เดินทาง", ["เดินทาง", "bts", "mrt", "arl", "grab", "bolt", "taxi", "แท็กซี่", "รถเมล์", "รถไฟ", "น้ำมัน", "ptt", "ปตท", "bangchak", "shell", "ทางด่วน", "ที่จอดรถ", "parking", "วิน", "airline", "ตั๋ว"]),
            ("เกม", ["เกม", "ไอที", "game", "steam", "playstation", "nintendo", "rov", "valorant", "apple", "google play", "it", "jib", "advice", "banana", "คอม", "อินเทอร์เน็ต", "ais", "true", "dtac", "netflix", "spotify"]),
            ("ช้อปปิ้ง", ["ช้อป", "ของใช้", "shopee", "lazada", "tiktok", "central", "robinson", "lotus", "big c", "makro", "uniqlo", "watson", "eveandboy", "ikea", "เสื้อผ้า", "รองเท้า"]),
            ("ฟรีแลนซ์", ["ฟรีแลนซ์", "ค่าจ้าง", "รายได้พิเศษ", "freelance", "commission", "ปันผล"]),
            ("เงินเดือน", ["เงินเดือน", "เบี้ยเลี้ยง", "salary", "payroll", "bonus", "โบนัส"])
        ];

        private const long MaxFileSizeBytes = 10 * 1024 * 1024;
        private readonly ICategoryRepository _categoryRepository;
        private readonly IConfiguration _configuration;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly ILogger<SlipParserService> _logger;

        public SlipParserService(
            ICategoryRepository categoryRepository,
            IConfiguration configuration,
            IHttpClientFactory httpClientFactory,
            ILogger<SlipParserService> logger)
        {
            _categoryRepository = categoryRepository;
            _configuration = configuration;
            _httpClientFactory = httpClientFactory;
            _logger = logger;
        }

        public async Task<SlipParseResultDto> ParseSlipAsync(IFormFile? file, CancellationToken cancellationToken = default)
        {
            ValidateImageFile(file);

            using var memoryStream = new MemoryStream();
            await file!.CopyToAsync(memoryStream, cancellationToken);
            var bytes = memoryStream.ToArray();

            if (!HasValidImageSignature(bytes))
            {
                throw new ArgumentException("ไฟล์ที่อัปโหลดไม่ใช่ไฟล์รูปภาพที่ถูกต้อง");
            }

            var categories = await LoadCategoriesSafelyAsync();
            var extension = Path.GetExtension(file.FileName);
            var mimeType = GetMimeType(extension);

            var geminiApiKey = _configuration["Ocr:GeminiApiKey"];
            if (!string.IsNullOrWhiteSpace(geminiApiKey))
            {
                var geminiResult = await TryParseWithGeminiAsync(bytes, mimeType, geminiApiKey, categories, cancellationToken);
                if (geminiResult != null)
                {
                    return geminiResult;
                }
            }

            var rawText = string.Empty;
            var engineName = "Fallback";

            if (OperatingSystem.IsWindows())
            {
                rawText = await TryExtractTextWithWindowsOcrAsync(bytes, extension, cancellationToken);
                if (!string.IsNullOrWhiteSpace(rawText))
                {
                    engineName = "Windows.Media.Ocr";
                }
            }

            return BuildParsedResult(rawText, engineName, categories);
        }

        private async Task<List<CategoryDto>> LoadCategoriesSafelyAsync()
        {
            try
            {
                return await _categoryRepository.GetAllAsync();
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not load categories from database during slip parsing");
                return [];
            }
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

            // JPEG: FF D8 FF
            if (bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) return true;

            // PNG: 89 50 4E 47
            if (bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) return true;

            // WEBP: RIFF....WEBP
            if (bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' &&
                bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P')
            {
                return true;
            }

            return false;
        }

        private static string GetMimeType(string extension) => extension.ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };

        private async Task<SlipParseResultDto?> TryParseWithGeminiAsync(
            byte[] imageBytes,
            string mimeType,
            string apiKey,
            List<CategoryDto> categories,
            CancellationToken cancellationToken)
        {
            try
            {
                var client = _httpClientFactory.CreateClient();
                var url = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={Uri.EscapeDataString(apiKey)}";

                var categoryListText = categories.Count > 0
                    ? string.Join("\n", categories.Select(c => $"- categoryId: {c.CategoryID}, name: \"{c.CategoryName}\", type: \"{c.TransType}\""))
                    : "- categoryId: 2, name: \"ค่าอาหารและเครื่องดื่ม\", type: \"EXPENSE\"";

                var prompt = $@"Extract Thai bank transfer slip details as strict JSON with keys:
- amount (number or null)
- transDate (YYYY-MM-DD in Gregorian year, convert Buddhist Era year by subtracting 543)
- description (concise readable merchant/payee name or memo in Thai/English)
- categoryId (integer matching the best category from the list below, or null if unsure)
- rawText (all visible text on the slip)

Available categories:
{categoryListText}

Return JSON only without markdown.";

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
                    }
                };

                using var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
                using var response = await client.PostAsync(url, content, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Gemini OCR API returned status {StatusCode}", response.StatusCode);
                    return null;
                }

                var responseJson = await response.Content.ReadAsStringAsync(cancellationToken);
                using var doc = JsonDocument.Parse(responseJson);
                var text = doc.RootElement
                    .GetProperty("candidates")[0]
                    .GetProperty("content")
                    .GetProperty("parts")[0]
                    .GetProperty("text")
                    .GetString();

                if (string.IsNullOrWhiteSpace(text)) return null;

                var cleanJson = text.Trim().Trim('`');
                if (cleanJson.StartsWith("json", StringComparison.OrdinalIgnoreCase))
                {
                    cleanJson = cleanJson[4..].Trim();
                }

                using var parsed = JsonDocument.Parse(cleanJson);
                var root = parsed.RootElement;

                decimal? amount = root.TryGetProperty("amount", out var amtEl) && amtEl.ValueKind == JsonValueKind.Number
                    ? amtEl.GetDecimal()
                    : null;

                var transDate = root.TryGetProperty("transDate", out var dateEl) && dateEl.ValueKind == JsonValueKind.String
                    ? dateEl.GetString() ?? DateTime.Today.ToString("yyyy-MM-dd")
                    : DateTime.Today.ToString("yyyy-MM-dd");

                var description = root.TryGetProperty("description", out var descEl) && descEl.ValueKind == JsonValueKind.String
                    ? descEl.GetString() ?? "โอนเงิน (สลิป)"
                    : "โอนเงิน (สลิป)";

                var rawText = root.TryGetProperty("rawText", out var rawEl) && rawEl.ValueKind == JsonValueKind.String
                    ? rawEl.GetString() ?? string.Empty
                    : string.Empty;

                int? aiCategoryId = root.TryGetProperty("categoryId", out var catEl) && catEl.ValueKind == JsonValueKind.Number
                    ? catEl.GetInt32()
                    : null;

                var validCategoryId = aiCategoryId.HasValue && categories.Any(c => c.CategoryID == aiCategoryId.Value)
                    ? aiCategoryId
                    : GuessCategoryId(description, rawText, categories);

                return new SlipParseResultDto
                {
                    Amount = amount,
                    TransDate = transDate,
                    Description = string.IsNullOrWhiteSpace(description) ? "โอนเงิน (สลิป)" : description,
                    CategoryId = validCategoryId,
                    PaymentMethod = "โอนจ่าย",
                    RawText = rawText,
                    Engine = "Gemini Vision OCR"
                };
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Gemini OCR failed, falling back to local OCR");
                return null;
            }
        }

        private async Task<string> TryExtractTextWithWindowsOcrAsync(
            byte[] imageBytes,
            string extension,
            CancellationToken cancellationToken)
        {
            var tempPath = Path.Combine(Path.GetTempPath(), $"slip_{Guid.NewGuid():N}{extension}");
            try
            {
                await File.WriteAllBytesAsync(tempPath, imageBytes, cancellationToken);

                var script = $@"
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]
function Await($WinRtTask, $ResultType) {{
    $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
    $netTask.Wait(-1) | Out-Null
    return $netTask.Result
}}

$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{tempPath.Replace("'", "''")}')) ([Windows.Storage.StorageFile])
$stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if ($null -eq $engine) {{ $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }}
$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Output $result.Text
";

                var encodedScript = Convert.ToBase64String(Encoding.Unicode.GetBytes(script));
                using var process = new Process
                {
                    StartInfo = new ProcessStartInfo
                    {
                        FileName = "powershell.exe",
                        Arguments = $"-NoProfile -NonInteractive -EncodedCommand {encodedScript}",
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        StandardOutputEncoding = Encoding.UTF8
                    }
                };

                process.Start();
                var output = await process.StandardOutput.ReadToEndAsync(cancellationToken);
                await process.WaitForExitAsync(cancellationToken);

                return process.ExitCode == 0 ? output.Trim() : string.Empty;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Windows OCR extraction failed");
                return string.Empty;
            }
            finally
            {
                if (File.Exists(tempPath))
                {
                    try { File.Delete(tempPath); } catch { /* ignore cleanup errors */ }
                }
            }
        }

        internal static SlipParseResultDto BuildParsedResult(string rawText, string engineName, List<CategoryDto> categories)
        {
            var amount = ExtractAmount(rawText);
            var transDate = ExtractDate(rawText) ?? DateTime.Today.ToString("yyyy-MM-dd");
            var description = ExtractDescription(rawText);
            var categoryId = GuessCategoryId(description, rawText, categories);

            return new SlipParseResultDto
            {
                Amount = amount,
                TransDate = transDate,
                Description = description,
                CategoryId = categoryId,
                PaymentMethod = "โอนจ่าย",
                RawText = rawText,
                Engine = engineName
            };
        }

        internal static int? GuessCategoryId(string description, string rawText, List<CategoryDto> categories)
        {
            if (categories.Count == 0) return null;

            var combinedText = $"{description} {rawText}".ToLowerInvariant();

            foreach (var (categoryHint, keywords) in CategoryKeywordRules)
            {
                if (keywords.Any(kw => combinedText.Contains(kw, StringComparison.OrdinalIgnoreCase)))
                {
                    var matchedCategory = categories.FirstOrDefault(c =>
                        c.CategoryName.Contains(categoryHint, StringComparison.OrdinalIgnoreCase));

                    if (matchedCategory != null)
                    {
                        return matchedCategory.CategoryID;
                    }
                }
            }

            // Default fallback to the first EXPENSE category
            return categories.FirstOrDefault(c => c.TransType.Equals("EXPENSE", StringComparison.OrdinalIgnoreCase))?.CategoryID
                ?? categories[0].CategoryID;
        }

        private static decimal? ExtractAmount(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return null;

            var keywordPattern = new Regex(
                @"(?:จำนวนเงิน|จำนวน|ยอดโอน|Amount|THB|฿)\s*[:\-]?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2}))",
                RegexOptions.IgnoreCase);

            var match = keywordPattern.Match(text);
            if (match.Success && TryParseDecimal(match.Groups[1].Value, out var keywordAmount) && keywordAmount > 0)
            {
                return keywordAmount;
            }

            var bahtSuffixPattern = new Regex(
                @"(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2}))\s*(?:บาท|THB|฿)",
                RegexOptions.IgnoreCase);

            match = bahtSuffixPattern.Match(text);
            if (match.Success && TryParseDecimal(match.Groups[1].Value, out var suffixAmount) && suffixAmount > 0)
            {
                return suffixAmount;
            }

            var genericDecimal = new Regex(@"\b(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})\b");
            foreach (Match m in genericDecimal.Matches(text))
            {
                if (TryParseDecimal(m.Groups[1].Value, out var val) && val > 0)
                {
                    return val;
                }
            }

            return null;
        }

        private static bool TryParseDecimal(string raw, out decimal value)
        {
            return decimal.TryParse(raw.Replace(",", ""), NumberStyles.Number, CultureInfo.InvariantCulture, out value);
        }

        private static string? ExtractDate(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return null;

            var isoMatch = Regex.Match(text, @"\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b");
            if (isoMatch.Success)
            {
                return BuildDateString(int.Parse(isoMatch.Groups[1].Value), int.Parse(isoMatch.Groups[2].Value), int.Parse(isoMatch.Groups[3].Value));
            }

            var dmyMatch = Regex.Match(text, @"\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](2[05]\d{2}|\d{2})\b");
            if (dmyMatch.Success)
            {
                var day = int.Parse(dmyMatch.Groups[1].Value);
                var month = int.Parse(dmyMatch.Groups[2].Value);
                var year = NormalizeYear(int.Parse(dmyMatch.Groups[3].Value));
                return BuildDateString(year, month, day);
            }

            var namedMatch = Regex.Match(text, @"\b(0?[1-9]|[12]\d|3[01])\s+([ก-ฮa-zA-Z\.]+)\s+(2[05]\d{2}|\d{2})\b");
            if (namedMatch.Success && MonthMap.TryGetValue(namedMatch.Groups[2].Value.Trim(), out var monthNum))
            {
                var day = int.Parse(namedMatch.Groups[1].Value);
                var year = NormalizeYear(int.Parse(namedMatch.Groups[3].Value));
                return BuildDateString(year, monthNum, day);
            }

            return null;
        }

        private static int NormalizeYear(int year)
        {
            if (year < 100)
            {
                return year >= 50 ? (2500 + year) - 543 : 2000 + year;
            }
            return year > 2400 ? year - 543 : year;
        }

        private static string? BuildDateString(int year, int month, int day)
        {
            try
            {
                return new DateTime(year, month, day).ToString("yyyy-MM-dd");
            }
            catch
            {
                return null;
            }
        }

        private static string ExtractDescription(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return "โอนเงิน (สลิป)";

            var lines = text.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            for (var i = 0; i < lines.Length; i++)
            {
                var line = lines[i];
                var memoMatch = Regex.Match(line, @"(?:บันทึกช่วยจำ|หมายเหตุ|Memo|Note)\s*[:\-]?\s*(.+)", RegexOptions.IgnoreCase);
                if (memoMatch.Success && !string.IsNullOrWhiteSpace(memoMatch.Groups[1].Value))
                {
                    return memoMatch.Groups[1].Value.Trim();
                }

                var toMatch = Regex.Match(line, @"(?:ไปยัง|ผู้รับเงิน|To)\s*[:\-]?\s*(.+)", RegexOptions.IgnoreCase);
                if (toMatch.Success && !string.IsNullOrWhiteSpace(toMatch.Groups[1].Value))
                {
                    return $"โอนให้ {toMatch.Groups[1].Value.Trim()}";
                }

                if ((line.Equals("ไปยัง", StringComparison.OrdinalIgnoreCase) ||
                     line.Equals("To", StringComparison.OrdinalIgnoreCase)) &&
                    i + 1 < lines.Length)
                {
                    return $"โอนให้ {lines[i + 1]}";
                }
            }

            return "โอนเงิน (สลิป)";
        }
    }
}
