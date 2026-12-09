using ExpenseTrackerAPI.Models;
using ExpenseTrackerAPI.Repositories;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;

namespace ExpenseTrackerAPI.Services
{
    public class AuthService : IAuthService
    {
        private readonly IUserRepository _userRepository;
        private readonly IConfiguration _configuration;
        private readonly PasswordHasher<object> _passwordHasher = new();

        public AuthService(IUserRepository userRepository, IConfiguration configuration)
        {
            _userRepository = userRepository;
            _configuration = configuration;
        }

        public async Task<AuthResponseDto> RegisterAsync(RegisterRequest req)
        {
            var username = req.Username?.Trim() ?? string.Empty;
            var password = req.Password ?? string.Empty;

            if (username.Length < 3)
                throw new ArgumentException("ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร");

            if (password.Length < 6)
                throw new ArgumentException("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");

            var existing = await _userRepository.GetByUsernameAsync(username);
            if (existing != null)
                throw new ArgumentException("ชื่อผู้ใช้นี้ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น");

            var hash = _passwordHasher.HashPassword(new object(), password);
            var userId = await _userRepository.CreateUserAsync(username, hash);

            var token = GenerateJwtToken(userId, username);
            return new AuthResponseDto
            {
                Token = token,
                Username = username,
                UserId = userId
            };
        }

        public async Task<AuthResponseDto> LoginAsync(LoginRequest req)
        {
            var username = req?.Username?.Trim() ?? string.Empty;
            var password = req?.Password ?? string.Empty;

            if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
                throw new ArgumentException("กรุณากรอกชื่อผู้ใช้และรหัสผ่าน");

            var user = await _userRepository.GetByUsernameAsync(username);
            if (user == null || string.IsNullOrEmpty(user.PasswordHash))
                throw new UnauthorizedAccessException("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");

            var (failedAttempts, lockoutUntil, tokenVersion) = await GetSecurityStateAsync(user.UserID);
            if (lockoutUntil.HasValue && lockoutUntil.Value > DateTime.UtcNow)
            {
                throw new UnauthorizedAccessException("บัญชีถูกล็อกชั่วคราว 5 นาที เนื่องจากกรอกรหัสผ่านผิดเกินกำหนด");
            }

            bool isValid = false;
            try
            {
                var verifyResult = _passwordHasher.VerifyHashedPassword(new object(), user.PasswordHash, password);
                isValid = verifyResult != PasswordVerificationResult.Failed;
            }
            catch (FormatException)
            {
                // Legacy non-Identity hash fallback
                isValid = false;
            }

            if (!isValid)
            {
                // Backward-compatible legacy SHA256 or plain-text check
                using var sha = System.Security.Cryptography.SHA256.Create();
                var shaHex = Convert.ToHexString(sha.ComputeHash(Encoding.UTF8.GetBytes(password)));
                if (string.Equals(user.PasswordHash, shaHex, StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(user.PasswordHash, password, StringComparison.Ordinal))
                {
                    isValid = true;
                }
            }

            if (!isValid)
            {
                await RecordFailedLoginAsync(user.UserID, failedAttempts);
                throw new UnauthorizedAccessException("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
            }

            await ResetFailedLoginAsync(user.UserID);
            var token = GenerateJwtToken(user.UserID, user.Username, tokenVersion);
            return new AuthResponseDto
            {
                Token = token,
                Username = user.Username,
                DisplayName = user.DisplayName,
                UserId = user.UserID,
                AvatarUrl = user.AvatarUrl
            };
        }

        public async Task ChangePasswordAsync(int userId, ChangePasswordRequest req)
        {
            var currentPassword = req?.CurrentPassword ?? string.Empty;
            var newPassword = req?.NewPassword ?? string.Empty;

            if (string.IsNullOrWhiteSpace(currentPassword) || newPassword.Length < 6)
                throw new ArgumentException("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");

            var user = await _userRepository.GetByIdAsync(userId);
            if (user == null)
                throw new ArgumentException("ไม่พบข้อมูลผู้ใช้งาน");

            var verifyResult = _passwordHasher.VerifyHashedPassword(new object(), user.PasswordHash, currentPassword);
            if (verifyResult == PasswordVerificationResult.Failed)
                throw new ArgumentException("รหัสผ่านปัจจุบันไม่ถูกต้อง");

            var newHash = _passwordHasher.HashPassword(new object(), newPassword);
            await _userRepository.UpdatePasswordHashAsync(userId, newHash);
            await IncrementTokenVersionAsync(userId);
        }

        public async Task<AuthResponseDto> UpdateProfileAsync(int userId, UpdateProfileRequest req)
        {
            var user = await _userRepository.GetByIdAsync(userId);
            if (user == null)
                throw new ArgumentException("ไม่พบข้อมูลผู้ใช้งาน");

            var rawDisplay = !string.IsNullOrWhiteSpace(req?.DisplayName) ? req.DisplayName : req?.Username;
            var newDisplayName = string.IsNullOrWhiteSpace(rawDisplay) ? user.DisplayName : rawDisplay.Trim();

            if (!string.IsNullOrEmpty(newDisplayName) && newDisplayName.Length < 2)
                throw new ArgumentException("ชื่อที่แสดงต้องมีอย่างน้อย 2 ตัวอักษร");

            bool updateAvatar = req?.ClearAvatar == true || req?.AvatarUrl != null;
            string? nextAvatar = req?.ClearAvatar == true
                ? null
                : (string.IsNullOrWhiteSpace(req?.AvatarUrl) ? null : req.AvatarUrl.Trim());

            await _userRepository.UpdateProfileAsync(userId, newDisplayName, nextAvatar, updateAvatar);
            var finalAvatar = updateAvatar ? nextAvatar : user.AvatarUrl;
            var token = GenerateJwtToken(userId, user.Username);
            return new AuthResponseDto
            {
                Token = token,
                Username = user.Username,
                DisplayName = newDisplayName,
                UserId = userId,
                AvatarUrl = finalAvatar
            };
        }

        private string GenerateJwtToken(int userId, string username, int tokenVersion = 1)
        {
            var jwtKey = _configuration["Jwt:Key"]
                ?? throw new InvalidOperationException("Jwt:Key is not configured.");
            var issuer = _configuration["Jwt:Issuer"] ?? "ExpenseTrackerAPI";
            var audience = _configuration["Jwt:Audience"] ?? "ExpenseTrackerWeb";
            var expireMinutes = int.TryParse(_configuration["Jwt:ExpireMinutes"], out var mins) ? mins : 1440;

            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Name, username),
                new Claim("tv", tokenVersion.ToString()),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
            };

            var token = new JwtSecurityToken(
                issuer: issuer,
                audience: audience,
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(expireMinutes),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private async Task<(int FailedAttempts, DateTime? LockoutUntilUtc, int TokenVersion)> GetSecurityStateAsync(int userId)
        {
            var cs = _configuration.GetConnectionString("DefaultConnection");
            if (string.IsNullOrWhiteSpace(cs)) return (0, null, 1);
            try
            {
                using var conn = new SqlConnection(cs);
                await conn.OpenAsync();
                const string sql = @"
                    IF COL_LENGTH('dbo.T_User', 'FailedLoginAttempts') IS NOT NULL
                    SELECT ISNULL(FailedLoginAttempts, 0), LockoutUntilUtc, ISNULL(TokenVersion, 1) FROM dbo.T_User WHERE UserID = @Uid;
                    ELSE SELECT 0, CAST(NULL AS DATETIME2), 1;";
                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@Uid", userId);
                using var r = await cmd.ExecuteReaderAsync();
                if (await r.ReadAsync())
                {
                    return (r.GetInt32(0), r.IsDBNull(1) ? null : r.GetDateTime(1), r.GetInt32(2));
                }
            }
            catch { }
            return (0, null, 1);
        }

        private async Task RecordFailedLoginAsync(int userId, int currentAttempts)
        {
            var cs = _configuration.GetConnectionString("DefaultConnection");
            if (string.IsNullOrWhiteSpace(cs)) return;
            try
            {
                int next = currentAttempts + 1;
                DateTime? lockUntil = next >= 5 ? DateTime.UtcNow.AddMinutes(5) : null;
                using var conn = new SqlConnection(cs);
                await conn.OpenAsync();
                const string sql = @"
                    IF COL_LENGTH('dbo.T_User', 'FailedLoginAttempts') IS NOT NULL
                    UPDATE dbo.T_User SET FailedLoginAttempts = @Next, LockoutUntilUtc = @Lock WHERE UserID = @Uid;";
                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@Next", next);
                cmd.Parameters.AddWithValue("@Lock", (object?)lockUntil ?? DBNull.Value);
                cmd.Parameters.AddWithValue("@Uid", userId);
                await cmd.ExecuteNonQueryAsync();
            }
            catch { }
        }

        private async Task ResetFailedLoginAsync(int userId)
        {
            var cs = _configuration.GetConnectionString("DefaultConnection");
            if (string.IsNullOrWhiteSpace(cs)) return;
            try
            {
                using var conn = new SqlConnection(cs);
                await conn.OpenAsync();
                const string sql = @"
                    IF COL_LENGTH('dbo.T_User', 'FailedLoginAttempts') IS NOT NULL
                    UPDATE dbo.T_User SET FailedLoginAttempts = 0, LockoutUntilUtc = NULL WHERE UserID = @Uid;";
                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@Uid", userId);
                await cmd.ExecuteNonQueryAsync();
            }
            catch { }
        }

        private async Task IncrementTokenVersionAsync(int userId)
        {
            var cs = _configuration.GetConnectionString("DefaultConnection");
            if (string.IsNullOrWhiteSpace(cs)) return;
            try
            {
                using var conn = new SqlConnection(cs);
                await conn.OpenAsync();
                const string sql = @"
                    IF COL_LENGTH('dbo.T_User', 'TokenVersion') IS NOT NULL
                    UPDATE dbo.T_User SET TokenVersion = ISNULL(TokenVersion, 1) + 1 WHERE UserID = @Uid;";
                using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@Uid", userId);
                await cmd.ExecuteNonQueryAsync();
            }
            catch { }
        }
    }
}
