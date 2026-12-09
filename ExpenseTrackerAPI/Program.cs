using ExpenseTrackerAPI.Hubs;
using ExpenseTrackerAPI.Middleware;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;
using ExpenseTrackerAPI.Repositories;
using ExpenseTrackerAPI.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

// รองรับพอร์ตจาก Environment Variable (เช่น Render / Railway จะส่ง PORT มาให้)
var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddHttpClient();
builder.Services.AddSignalR();
builder.Services.AddHostedService<TrashCleanupService>();
builder.Services.AddHostedService<RecurringProcessorService>();

// จับคู่ใบสัญญา (Interface) กับคลาสทำงานจริงในระบบ Dependency Injection
builder.Services.AddScoped<ICategoryRepository, CategoryRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<ITransactionRepository, TransactionRepository>();
builder.Services.AddScoped<IBudgetRepository, BudgetRepository>();
builder.Services.AddScoped<ICoupleRepository, CoupleRepository>();
builder.Services.AddScoped<ISavingJarRepository, SavingJarRepository>();
builder.Services.AddScoped<IRecurringRepository, RecurringRepository>();
builder.Services.AddScoped<IReconciliationRepository, ReconciliationRepository>();
builder.Services.AddScoped<ISubscriptionRepository, SubscriptionRepository>();
builder.Services.AddScoped<ISyncRepository, SyncRepository>();
builder.Services.AddScoped<IWorldRepository, WorldRepository>();
builder.Services.AddScoped<IUltimateSchemaInitializer, UltimateSchemaInitializer>();
builder.Services.AddScoped<IFinancialCalculationService, FinancialCalculationService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<ITransactionService, TransactionService>();
builder.Services.AddScoped<ISlipParserService, SlipParserService>();

// ตั้งค่า JWT Authentication (รองรับทั้ง appsettings.json และ Env Var Jwt__Key)
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
{
    throw new InvalidOperationException("Jwt:Key is not configured. Please set Jwt__Key environment variable or appsettings.");
}
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "ExpenseTrackerAPI";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "ExpenseTrackerWeb";

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtIssuer,
        ValidAudience = jwtAudience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs/couple-sync"))
            {
                context.Token = accessToken;
            }
            return Task.CompletedTask;
        },
        OnTokenValidated = async context =>
        {
            var tvClaim = context.Principal?.FindFirst("tv")?.Value;
            var uidClaim = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            if (!string.IsNullOrEmpty(tvClaim) && int.TryParse(tvClaim, out var tokenVer) && int.TryParse(uidClaim, out var uid))
            {
                var cs = builder.Configuration.GetConnectionString("DefaultConnection");
                if (!string.IsNullOrWhiteSpace(cs))
                {
                    try
                    {
                        using var conn = new SqlConnection(cs);
                        await conn.OpenAsync();
                        const string sql = "IF COL_LENGTH('dbo.T_User', 'TokenVersion') IS NOT NULL SELECT ISNULL(TokenVersion, 1) FROM dbo.T_User WHERE UserID = @Uid; ELSE SELECT 1;";
                        using var cmd = new SqlCommand(sql, conn);
                        cmd.Parameters.AddWithValue("@Uid", uid);
                        var dbVer = Convert.ToInt32(await cmd.ExecuteScalarAsync());
                        if (dbVer != tokenVer)
                        {
                            context.Fail("Session has been revoked.");
                        }
                    }
                    catch { }
                }
            }
        }
    };
});

builder.Services.AddAuthorization();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            message = "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
        }, cancellationToken: token);
    };
    options.AddPolicy("auth", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
            QueueLimit = 0
        });
    });
    options.AddPolicy("ai", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(ip, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 20,
            Window = TimeSpan.FromMinutes(1),
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
            QueueLimit = 0
        });
    });
});

// อ่าน AllowedOrigins จาก appsettings.json หรือ Env Var ALLOWED_ORIGINS (คั่นด้วยจุลภาค) สำหรับ Cloud
var configuredOrigins = builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? [];
var envOriginsRaw = Environment.GetEnvironmentVariable("ALLOWED_ORIGINS") ?? builder.Configuration["AllowedOrigins"];
var envOrigins = string.IsNullOrWhiteSpace(envOriginsRaw)
    ? []
    : envOriginsRaw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

var allowedOrigins = configuredOrigins
    .Concat(envOrigins)
    .Concat(["https://expense-tracker-fullstack-tau.vercel.app", "http://localhost:4200"])
    .Select(o => o.Trim().TrimEnd('/'))
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowConfiguredOrigins", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyMethod()
            .AllowAnyHeader()
            .AllowCredentials();
    });
});

var app = builder.Build();

app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        context.Response.StatusCode = 400;
        context.Response.ContentType = "application/json";
        var feature = context.Features.Get<Microsoft.AspNetCore.Diagnostics.IExceptionHandlerFeature>();
        var ex = feature?.Error;
        var isDev = app.Environment.IsDevelopment();
        await context.Response.WriteAsJsonAsync(new
        {
            message = isDev ? (ex?.Message ?? "Unhandled server error") : "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง",
            detail = isDev ? ex?.ToString() : null
        });
    });
});

// เปิดใช้งานตาข่ายดักจับ Error กลางเป็นด่านแรกสุด
app.UseMiddleware<ExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// เปิดให้บริการไฟล์รูปภาพที่อัปโหลดไว้ใน wwwroot/uploads
var webRoot = app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot");
Directory.CreateDirectory(Path.Combine(webRoot, "uploads"));
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(webRoot),
    RequestPath = ""
});

app.UseCors("AllowConfiguredOrigins");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<CoupleSyncHub>("/hubs/couple-sync");

// Ensure T_User.PromptPayId exists on startup & shrink transaction log in background
try
{
    var startupConnStr = app.Configuration.GetConnectionString("DefaultConnection");
    if (!string.IsNullOrWhiteSpace(startupConnStr))
    {
        using var conn = new SqlConnection(startupConnStr);
        conn.Open();
        const string ensurePromptPayColSql = @"
            IF COL_LENGTH('dbo.T_User', 'PromptPayId') IS NULL
            BEGIN
                ALTER TABLE dbo.T_User ADD PromptPayId NVARCHAR(20) NULL;
            END
            IF OBJECT_ID('dbo.T_Trip', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.T_Trip (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    UserId INT NOT NULL,
                    PartnerUserId INT NULL,
                    Name NVARCHAR(120) NOT NULL,
                    Budget DECIMAL(18, 2) NOT NULL DEFAULT 0,
                    StartDate DATE NOT NULL,
                    EndDate DATE NOT NULL,
                    Status NVARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
                    CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
                );
            END
            IF OBJECT_ID('dbo.T_TripExpense', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.T_TripExpense (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    TripId INT NOT NULL,
                    PaidByUserId INT NOT NULL,
                    Title NVARCHAR(200) NOT NULL,
                    Category NVARCHAR(80) NOT NULL DEFAULT N'ทั่วไป',
                    Amount DECIMAL(18, 2) NOT NULL,
                    SplitType NVARCHAR(20) NOT NULL DEFAULT 'EQUAL',
                    ExpenseDate DATE NOT NULL,
                    CONSTRAINT FK_TripExpense_Trip FOREIGN KEY (TripId) REFERENCES dbo.T_Trip(Id) ON DELETE CASCADE
                );
            END
            IF OBJECT_ID('dbo.T_SavingsGoal', 'U') IS NOT NULL
            BEGIN
                IF COL_LENGTH('dbo.T_SavingsGoal', 'PartnerUserId') IS NULL
                    ALTER TABLE dbo.T_SavingsGoal ADD PartnerUserId INT NULL;
                IF COL_LENGTH('dbo.T_SavingsGoal', 'Category') IS NULL
                    ALTER TABLE dbo.T_SavingsGoal ADD Category NVARCHAR(60) NOT NULL CONSTRAINT DF_SavingsGoal_Category DEFAULT N'ทั่วไป';
                IF COL_LENGTH('dbo.T_SavingsGoal', 'TargetDate') IS NULL
                    ALTER TABLE dbo.T_SavingsGoal ADD TargetDate DATE NULL;
            END
            IF OBJECT_ID('dbo.T_GoalDeposit', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.T_GoalDeposit (
                    Id INT IDENTITY(1,1) PRIMARY KEY,
                    GoalId INT NOT NULL,
                    UserId INT NOT NULL,
                    Amount DECIMAL(18, 2) NOT NULL,
                    Note NVARCHAR(200) NULL,
                    DepositDate DATE NOT NULL DEFAULT CAST(GETDATE() AS DATE),
                    CreatedAt DATETIME2 NOT NULL DEFAULT GETDATE()
                );
            END
            IF OBJECT_ID('dbo.T_User', 'U') IS NOT NULL
            BEGIN
                IF COL_LENGTH('dbo.T_User', 'AvatarUrl') IS NULL
                    ALTER TABLE dbo.T_User ADD AvatarUrl NVARCHAR(MAX) NULL;
                IF COL_LENGTH('dbo.T_User', 'DisplayName') IS NULL
                    ALTER TABLE dbo.T_User ADD DisplayName NVARCHAR(100) NULL;
            END";
        using var cmd = new SqlCommand(ensurePromptPayColSql, conn);
        cmd.ExecuteNonQuery();



        _ = Task.Run(async () =>
        {
            try
            {
                using var bgConn = new SqlConnection(startupConnStr);
                await bgConn.OpenAsync();
                using var shrinkCmd = new SqlCommand("DBCC SHRINKDATABASE (0);", bgConn);
                shrinkCmd.CommandTimeout = 60;
                await shrinkCmd.ExecuteNonQueryAsync();
            }
            catch
            {
                // Ignore background shrink failure
            }
        });
    }
}
catch
{
    // Ignore startup schema check failure if DB is temporarily unreachable
}

app.Run();
