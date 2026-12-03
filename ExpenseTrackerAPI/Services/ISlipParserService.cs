using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface ISlipParserService
    {
        Task<SlipParseResultDto> ParseSlipAsync(IFormFile? file, CancellationToken cancellationToken = default);
        Task<TextParseResultDto> ParseTextAsync(string? text, CancellationToken cancellationToken = default);
        Task<CoupleParseTextResultDto> ParseCoupleTextAsync(
            string? text,
            string currentUsername,
            CoupleStatusDto coupleStatus,
            List<SavingsGoalDto> goals,
            CancellationToken cancellationToken = default);
        Task<AiInsightsResponse> GenerateMonthlyInsightsAsync(int userId, int month, int year, CancellationToken cancellationToken = default);
        Task<ReceiptItemizeResultDto> ItemizeReceiptAsync(IFormFile? file, CancellationToken cancellationToken = default);
        Task<SpendingRoastResponse> GenerateSpendingRoastAsync(int userId, string? persona, CancellationToken cancellationToken = default);
    }
}
