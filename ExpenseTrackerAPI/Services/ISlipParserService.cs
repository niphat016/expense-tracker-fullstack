using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Services
{
    public interface ISlipParserService
    {
        Task<SlipParseResultDto> ParseSlipAsync(IFormFile? file, CancellationToken cancellationToken = default);
    }
}
