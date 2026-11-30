using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;

namespace ExpenseTrackerAPI.Services
{
    public class TransactionService : ITransactionService
    {
        private readonly ITransactionRepository _repository;

        // รับใบสัญญา ITransactionRepository เข้ามาใช้งานแทนคลาสจริง
        public TransactionService(ITransactionRepository repository)
        {
            _repository = repository;
        }

        public async Task<List<TransactionDto>> GetAllTransactionsAsync(int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate)
        {
            return await _repository.GetAllAsync(categoryId, search, paymentMethod, startDate, endDate);
        }

        public async Task CreateTransactionAsync(TransactionRequest req)
        {
            // กฎตรวจสอบความถูกต้อง (Business Validation)
            if (req.Amount <= 0)
                throw new ArgumentException("จำนวนเงินต้องมากกว่า 0 บาท");

            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณาระบุรายละเอียดรายการ");

            await _repository.AddAsync(req);
        }

        public async Task UpdateTransactionAsync(int id, TransactionRequest req)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            if (req.Amount <= 0)
                throw new ArgumentException("จำนวนเงินต้องมากกว่า 0 บาท");

            if (string.IsNullOrWhiteSpace(req.Description))
                throw new ArgumentException("กรุณาระบุรายละเอียดรายการ");

            await _repository.UpdateAsync(id, req);
        }

        public async Task DeleteTransactionAsync(int id)
        {
            if (id <= 0)
                throw new ArgumentException("รหัสรายการไม่ถูกต้อง");

            await _repository.DeleteAsync(id);
        }

        public async Task<TransactionSummaryDto> GetSummaryAsync()
        {
            return await _repository.GetSummaryAsync();
        }
    }
}