using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;
using System.Data;

namespace ExpenseTrackerAPI.Repositories
{
    public class TransactionRepository : ITransactionRepository
    {
        private readonly string _connectionString;

        public TransactionRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        public async Task<List<TransactionDto>> GetAllAsync(int userId, int? categoryId, string? search, string? paymentMethod, DateTime? startDate, DateTime? endDate)
        {
            var list = new List<TransactionDto>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_GetTransactions", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@CategoryID", (object?)categoryId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Search", string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim());
            cmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(paymentMethod) ? DBNull.Value : paymentMethod.Trim());
            cmd.Parameters.AddWithValue("@StartDate", (object?)startDate ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@EndDate", (object?)endDate ?? DBNull.Value);

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new TransactionDto
                {
                    TransID = reader.GetInt32(0),
                    TransDate = reader.GetDateTime(1).ToString("yyyy-MM-dd"),
                    TransType = reader.GetString(2),
                    CategoryName = reader.GetString(3),
                    Description = reader.IsDBNull(4) ? "" : reader.GetString(4),
                    Amount = reader.GetDecimal(5),
                    CategoryID = reader.GetInt32(6),
                    PaymentMethod = reader.IsDBNull(7) ? "เงินสด" : reader.GetString(7)
                });
            }
            return list;
        }

        public async Task AddAsync(int userId, TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_AddTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@TransDate", req.TransDate);
            cmd.Parameters.AddWithValue("@CategoryID", req.CategoryID);
            cmd.Parameters.AddWithValue("@Description", (object?)req.Description ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod);

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task UpdateAsync(int userId, int id, TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_UpdateTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@TransID", id);
            cmd.Parameters.AddWithValue("@UserID", userId);
            cmd.Parameters.AddWithValue("@TransDate", req.TransDate);
            cmd.Parameters.AddWithValue("@CategoryID", req.CategoryID);
            cmd.Parameters.AddWithValue("@Description", (object?)req.Description ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod);

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task DeleteAsync(int userId, int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_DeleteTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@TransID", id);
            cmd.Parameters.AddWithValue("@UserID", userId);

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<TransactionSummaryDto> GetSummaryAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_GetSummary", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@UserID", userId);

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return new TransactionSummaryDto
                {
                    TotalIncome = reader.GetDecimal(0),
                    TotalExpense = reader.GetDecimal(1),
                    NetBalance = reader.GetDecimal(2)
                };
            }
            return new TransactionSummaryDto();
        }
    }
}
