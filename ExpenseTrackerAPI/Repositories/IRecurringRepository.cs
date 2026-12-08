using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Models;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IRecurringRepository
    {
        Task EnsureSchemaAsync();
        Task<RecurringOverviewDto> GetOverviewAsync(int userId);
        Task<RecurringTransactionDto> CreateAsync(int userId, RecurringTransactionRequest req);
        Task<RecurringTransactionDto?> UpdateAsync(int userId, int recurringId, RecurringTransactionRequest req);
        Task<bool> ToggleActiveAsync(int userId, int recurringId, bool isActive);
        Task<bool> DeleteAsync(int userId, int recurringId);
        Task<RecurringTransactionDto?> SkipNextAsync(int userId, int recurringId);
        Task<ProcessDueResultDto> ProcessDueAsync(int? userId, DateTime asOfDate);
    }
}
