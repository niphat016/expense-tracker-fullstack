using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CategoryController : ControllerBase
    {
        private readonly string _connectionString;

        public CategoryController(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        // GET: api/Category -> ดึงหมวดหมู่ทั้งหมดจากตาราง Master (T_Category)
        [HttpGet]
        public async Task<IActionResult> GetAllCategories()
        {
            var list = new List<object>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            string sql = @"
                SELECT CategoryID, CategoryName, TransType 
                FROM dbo.T_Category 
                ORDER BY TransType DESC, CategoryID ASC;";

            using var cmd = new SqlCommand(sql, conn);
            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new
                {
                    CategoryID = reader.GetInt32(0),
                    CategoryName = reader.GetString(1),
                    TransType = reader.GetString(2)
                });
            }
            return Ok(list);
        }
    }
}
