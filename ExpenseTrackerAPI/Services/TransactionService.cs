using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;

namespace ExpenseTrackerAPI.Services
{
    public class TransactionService : ITransactionService
    {
        private readonly ITransactionRepository _repository;

        public TransactionService(ITransactionRepository repository)
        {
            _repository = repository;
        }

        public async Task<List<TransactionDto>> GetAllTransactionsAsync(int userId, int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate)
        {
            return await _repository.GetAllAsync(userId, categoryId, search, paymentMethod, startDate, endDate);
        }

        public async Task CreateTransactionAsync(int userId, TransactionRequest req)
        {
            if (req.Amount <= 0)
                throw new ArgumentException("จำนวนเงินต้องมากกว่า 0 บาท");

            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณาระบุรายละเอียดรายการ");

            await _repository.AddAsync(userId, req);
        }

        public async Task UpdateTransactionAsync(int userId, int id, TransactionRequest req)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            if (req.Amount <= 0)
                throw new ArgumentException("จำนวนเงินต้องมากกว่า 0 บาท");

            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณาระบุรายละเอียดรายการ");

            await _repository.UpdateAsync(userId, id, req);
        }

        public async Task DeleteTransactionAsync(int userId, int id)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            await _repository.DeleteAsync(userId, id);
        }

        public async Task<TransactionSummaryDto> GetSummaryAsync(int userId)
        {
            return await _repository.GetSummaryAsync(userId);
        }
    }
}
