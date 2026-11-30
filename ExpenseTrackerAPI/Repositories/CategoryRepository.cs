using ExpenseTrackerAPI.Models;
using Microsoft.Data.SqlClient;

namespace ExpenseTrackerAPI.Repositories
{
    public class CategoryRepository : ICategoryRepository
    {
        private readonly string _connectionString;

        public CategoryRepository(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        public async Task<List<CategoryDto>> GetAllAsync()
        {
            var list = new List<CategoryDto>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                SELECT CategoryID, CategoryName, TransType
                FROM dbo.T_Category
                ORDER BY TransType DESC, CategoryID ASC;";

            using var cmd = new SqlCommand(sql, conn);
            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new CategoryDto
                {
                    CategoryID = reader.GetInt32(0),
                    CategoryName = reader.GetString(1),
                    TransType = reader.GetString(2)
                });
            }
            return list;
        }
    }
}
