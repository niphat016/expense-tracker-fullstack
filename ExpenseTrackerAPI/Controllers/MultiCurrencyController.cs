using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Controllers
{
    public class UpdateWalletCurrencyRequest
    {
        public string WalletName { get; set; } = string.Empty;
        public string CurrencyCode { get; set; } = "THB";
        public decimal ManualExchangeRate { get; set; } = 1.0m;
    }

    [Authorize]
    [ApiController]
    [Route("api/wallet-currency")]
    public class MultiCurrencyController : ControllerBase
    {
        private readonly IUltimateSchemaInitializer _schema;
        private readonly string _connStr;

        private static readonly string[] DefaultWallets = ["กระเป๋าสตางค์", "บัญชีธนาคาร", "บัตรเครดิต"];

        public MultiCurrencyController(IUltimateSchemaInitializer schema, IConfiguration configuration)
        {
            _schema = schema;
            _connStr = configuration.GetConnectionString("DefaultConnection") ?? string.Empty;
        }

        private bool TryGetUserId(out int userId)
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out userId);
        }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            await _schema.EnsureAllAsync();

            var map = new Dictionary<string, (string Currency, decimal Rate, string UpdatedAt)>(StringComparer.OrdinalIgnoreCase);
            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = "SELECT WalletName, CurrencyCode, ManualExchangeRate, UpdatedAt FROM dbo.T_WalletCurrency WHERE UserId = @Uid;";
            using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.AddWithValue("@Uid", userId);
                using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    map[r.GetString(0)] = (r.GetString(1), r.GetDecimal(2), r.GetDateTime(3).ToString("o"));
                }
            }

            var wallets = new List<object>();
            foreach (var w in DefaultWallets)
            {
                if (map.TryGetValue(w, out var cfg))
                {
                    wallets.Add(new { walletName = w, currencyCode = cfg.Currency, manualExchangeRate = cfg.Rate, updatedAt = cfg.UpdatedAt, source = "ManualUserRate" });
                }
                else
                {
                    wallets.Add(new { walletName = w, currencyCode = "THB", manualExchangeRate = 1.0m, updatedAt = (string?)null, source = "BaseCurrency" });
                }
            }

            return Ok(new
            {
                baseCurrency = "THB",
                supportedCurrencies = new[] { "THB", "USD", "JPY", "EUR", "GBP", "SGD" },
                wallets
            });
        }

        [HttpPut]
        public async Task<IActionResult> Upsert([FromBody] UpdateWalletCurrencyRequest req)
        {
            if (!TryGetUserId(out var userId)) return Unauthorized();
            if (req == null || string.IsNullOrWhiteSpace(req.WalletName) || req.ManualExchangeRate <= 0)
                return BadRequest(new { message = "กรุณาระบุชื่อกระเป๋าและอัตราแลกเปลี่ยนที่มากกว่า 0" });

            await _schema.EnsureAllAsync();
            var code = string.IsNullOrWhiteSpace(req.CurrencyCode) ? "THB" : req.CurrencyCode.Trim().ToUpperInvariant();

            using var conn = new SqlConnection(_connStr);
            await conn.OpenAsync();
            const string sql = @"
                IF EXISTS (SELECT 1 FROM dbo.T_WalletCurrency WHERE UserId = @Uid AND WalletName = @W)
                    UPDATE dbo.T_WalletCurrency SET CurrencyCode = @C, ManualExchangeRate = @R, UpdatedAt = SYSUTCDATETIME() WHERE UserId = @Uid AND WalletName = @W;
                ELSE
                    INSERT INTO dbo.T_WalletCurrency (UserId, WalletName, CurrencyCode, ManualExchangeRate) VALUES (@Uid, @W, @C, @R);";
            using var cmd = new SqlCommand(sql, conn);
            cmd.Parameters.AddWithValue("@Uid", userId);
            cmd.Parameters.AddWithValue("@W", req.WalletName.Trim());
            cmd.Parameters.AddWithValue("@C", code);
            cmd.Parameters.AddWithValue("@R", req.ManualExchangeRate);
            await cmd.ExecuteNonQueryAsync();
            return Ok(new { saved = true, walletName = req.WalletName.Trim(), currencyCode = code, manualExchangeRate = req.ManualExchangeRate });
        }
    }
}
