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
            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณากรอกรายละเอียดรายการ เพื่อให้ง่ายต่อการตรวจสอบย้อนหลัง");

            if (req.Amount <= 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่มากกว่า 0 บาท");

            await _repository.AddAsync(userId, req);
        }

        public async Task UpdateTransactionAsync(int userId, int id, TransactionRequest req)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณากรอกรายละเอียดรายการ เพื่อให้ง่ายต่อการตรวจสอบย้อนหลัง");

            if (req.Amount <= 0)
                throw new ArgumentException("กรุณาระบุจำนวนเงินที่มากกว่า 0 บาท");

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

        public async Task<List<TrashTransactionDto>> GetTrashAsync(int userId)
        {
            return await _repository.GetTrashAsync(userId);
        }

        public async Task<bool> RestoreTransactionAsync(int userId, int id)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            return await _repository.RestoreAsync(userId, id);
        }

        public async Task<(bool Deleted, string? ImageUrl, string? SlipUrl)> PermanentDeleteTransactionAsync(int userId, int id)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            return await _repository.PermanentDeleteAsync(userId, id);
        }
    }
}
