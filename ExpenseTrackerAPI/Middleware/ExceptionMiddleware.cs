using System.Net;
using System.Text.Json;

namespace ExpenseTrackerAPI.Middleware
{
    public class ExceptionMiddleware
    {
        private readonly RequestDelegate _next;
        private readonly ILogger<ExceptionMiddleware> _logger;

        public ExceptionMiddleware(RequestDelegate next, ILogger<ExceptionMiddleware> logger)
        {
            _next = next;
            _logger = logger;
        }

        public async Task InvokeAsync(HttpContext context)
        {
            try
            {
                // ปล่อยให้ Request วิ่งผ่านเข้าไปทำงานตามปกติ (Controller -> Service -> Repository)
                await _next(context);
            }
            catch (Exception ex)
            {
                // ถ้ามี Error เกิดขึ้นจากชั้นไหนก็ตาม จะกระเด็นมาเข้าตาข่ายตรงนี้ทันที
                _logger.LogError(ex, "เกิดข้อผิดพลาดขึ้นในระบบ: {Message}", ex.Message);
                await HandleExceptionAsync(context, ex);
            }
        }

        private static Task HandleExceptionAsync(HttpContext context, Exception exception)
        {
            context.Response.ContentType = "application/json";

            // แยกประเภท Error: ถ้าเป็นกฎที่เราดักไว้ (ArgumentException) ให้ตอบ 400 Bad Request
            // ถ้าเป็น Error ร้ายแรงอื่นๆ (เช่น SQL ล่ม) ให้ตอบ 500 Internal Server Error
            var statusCode = exception switch
            {
                ArgumentException => (int)HttpStatusCode.BadRequest,
                UnauthorizedAccessException => (int)HttpStatusCode.Unauthorized,
                _ => (int)HttpStatusCode.InternalServerError
            };

            context.Response.StatusCode = statusCode;

            var response = new
            {
                statusCode,
                message = statusCode is 400 or 401
                    ? exception.Message
                    : "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง"
            };

            var json = JsonSerializer.Serialize(response);
            return context.Response.WriteAsync(json);
        }
    }
}
