using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using System.Data;

namespace ExpenseTrackerAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class TransactionController : ControllerBase
    {
        private readonly string _connectionString;

        public TransactionController(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")!;
        }

        // 1. GET: api/Transaction -> ดึงรายการทั้งหมด (รองรับ Filter Category และ Search)
        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] int? categoryId, [FromQuery] string? search)
        {
            var list = new List<object>();
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_GetTransactions", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@CategoryID", (object?)categoryId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Search", string.IsNullOrWhiteSpace(search) ? DBNull.Value : search.Trim());

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                list.Add(new
                {
                    TransID = reader.GetInt32(0),
                    TransDate = reader.GetDateTime(1).ToString("yyyy-MM-dd"),
                    TransType = reader.GetString(2),
                    CategoryName = reader.GetString(3),
                    Description = reader.IsDBNull(4) ? "" : reader.GetString(4),
                    Amount = reader.GetDecimal(5),
                    CategoryID = reader.GetInt32(6),
                    PaymentMethod = reader.IsDBNull(7) ? "เงินสด" : reader.GetString(7) // <-- เพิ่มบรรทัดนี้ (จุดที่ 1)
                });
            }
            return Ok(list);
        }

        // 2. POST: api/Transaction -> เพิ่มรายการใหม่
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_AddTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@TransDate", req.TransDate);
            cmd.Parameters.AddWithValue("@CategoryID", req.CategoryID);
            cmd.Parameters.AddWithValue("@Description", (object?)req.Description ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod); // <-- เพิ่มบรรทัดนี้ (จุดที่ 2)

            await cmd.ExecuteNonQueryAsync();
            return Ok(new { message = "บันทึกข้อมูลลง SQL สำเร็จ!" });
        }

        // 3. DELETE: api/Transaction/5 -> ลบรายการ
        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_DeleteTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@TransID", id);

            await cmd.ExecuteNonQueryAsync();
            return Ok(new { message = "ลบข้อมูลสำเร็จ!" });
        }

        // 4. GET: api/Transaction/summary -> ดึงยอดสรุป 3 ช่อง
        [HttpGet("summary")]
        public async Task<IActionResult> GetSummary()
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_GetSummary", conn);
            cmd.CommandType = CommandType.StoredProcedure;

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                return Ok(new
                {
                    TotalIncome = reader.GetDecimal(0),
                    TotalExpense = reader.GetDecimal(1),
                    NetBalance = reader.GetDecimal(2)
                });
            }

            return Ok(new { TotalIncome = 0, TotalExpense = 0, NetBalance = 0 });
        }

        // 5. PUT: api/Transaction/5 -> แก้ไขรายการเดิมผ่าน Stored Procedure
        [HttpPut("{id}")]
        public async Task<IActionResult> Update(int id, [FromBody] TransactionRequest req)
        {
            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            using var cmd = new SqlCommand("dbo.sp_UpdateTransaction", conn);
            cmd.CommandType = CommandType.StoredProcedure;
            cmd.Parameters.AddWithValue("@TransID", id);
            cmd.Parameters.AddWithValue("@TransDate", req.TransDate);
            cmd.Parameters.AddWithValue("@CategoryID", req.CategoryID);
            cmd.Parameters.AddWithValue("@Description", (object?)req.Description ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@Amount", req.Amount);
            cmd.Parameters.AddWithValue("@PaymentMethod", string.IsNullOrWhiteSpace(req.PaymentMethod) ? "เงินสด" : req.PaymentMethod); // <-- เพิ่มบรรทัดนี้ (จุดที่ 3)

            await cmd.ExecuteNonQueryAsync();
            return Ok(new { message = "แก้ไขข้อมูลสำเร็จ!" });
        }
    }

    public class TransactionRequest
    {
        public DateTime TransDate { get; set; }
        public int CategoryID { get; set; }
        public string? Description { get; set; }
        public decimal Amount { get; set; }
        public string? PaymentMethod { get; set; } // <-- เพิ่มบรรทัดนี้ (จุดที่ 4)
    }
}
