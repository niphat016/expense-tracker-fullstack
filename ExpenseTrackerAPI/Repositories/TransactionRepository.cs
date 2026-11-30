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
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = (object?)categoryId ?? DBNull.Value;
            cmd.Parameters.Add("@Search", SqlDbType.NVarChar, 100).Value = string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim();
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(paymentMethod) ? DBNull.Value : paymentMethod.Trim();
            cmd.Parameters.Add("@StartDate", SqlDbType.Date).Value = (object?)startDate ?? DBNull.Value;
            cmd.Parameters.Add("@EndDate", SqlDbType.Date).Value = (object?)endDate ?? DBNull.Value;

            using var reader = await cmd.ExecuteReaderAsync();
            var columns = GetColumnNames(reader);

            while (await reader.ReadAsync())
            {
                list.Add(new TransactionDto
                {
                    TransID = reader.GetInt32(reader.GetOrdinal("TransID")),
                    TransDate = reader.GetDateTime(reader.GetOrdinal("TransDate")).ToString("yyyy-MM-dd"),
                    TransType = reader.GetString(reader.GetOrdinal("TransType")),
                    CategoryName = reader.GetString(reader.GetOrdinal("CategoryName")),
                    Description = TryGetNullableString(reader, columns, "Description") ?? "",
                    Amount = reader.GetDecimal(reader.GetOrdinal("Amount")),
                    CategoryID = reader.GetInt32(reader.GetOrdinal("CategoryID")),
                    PaymentMethod = TryGetNullableString(reader, columns, "PaymentMethod") ?? "เงินสด",
                    ImageUrl = TryGetNullableString(reader, columns, "ImageUrl"),
                    SlipUrl = TryGetNullableString(reader, columns, "SlipUrl")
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
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = req.TransDate;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = req.CategoryID;
            cmd.Parameters.Add("@Description", SqlDbType.NVarChar, 255).Value = (object?)req.Description ?? DBNull.Value;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod.Trim();
            cmd.Parameters.Add("@ImageUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.ImageUrl) ? DBNull.Value : req.ImageUrl.Trim();
            cmd.Parameters.Add("@SlipUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.SlipUrl) ? DBNull.Value : req.SlipUrl.Trim();

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task UpdateAsync(int userId, int id, TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_UpdateTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;
            cmd.Parameters.Add("@TransDate", SqlDbType.Date).Value = req.TransDate;
            cmd.Parameters.Add("@CategoryID", SqlDbType.Int).Value = req.CategoryID;
            cmd.Parameters.Add("@Description", SqlDbType.NVarChar, 255).Value = (object?)req.Description ?? DBNull.Value;
            cmd.Parameters.Add("@Amount", SqlDbType.Decimal).Value = req.Amount;
            cmd.Parameters.Add("@PaymentMethod", SqlDbType.NVarChar, 50).Value = string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod.Trim();
            cmd.Parameters.Add("@ImageUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.ImageUrl) ? DBNull.Value : req.ImageUrl.Trim();
            cmd.Parameters.Add("@SlipUrl", SqlDbType.NVarChar, 500).Value = string.IsNullOrWhiteSpace(req.SlipUrl) ? DBNull.Value : req.SlipUrl.Trim();

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task DeleteAsync(int userId, int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_DeleteTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.Add("@TransID", SqlDbType.Int).Value = id;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;

            await cmd.ExecuteNonQueryAsync();
        }

        public async Task<TransactionSummaryDto> GetSummaryAsync(int userId)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_GetSummary", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.Add("@UserID", SqlDbType.Int).Value = userId;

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

        private static HashSet<string> GetColumnNames(SqlDataReader reader)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (var i = 0; i < reader.FieldCount; i++)
            {
                set.Add(reader.GetName(i));
            }
            return set;
        }

        private static string? TryGetNullableString(SqlDataReader reader, HashSet<string> columns, string columnName)
        {
            if (!columns.Contains(columnName)) return null;
            var ordinal = reader.GetOrdinal(columnName);
            return reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);
        }
    }
}
