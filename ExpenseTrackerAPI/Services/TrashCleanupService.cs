using ExpenseTrackerAPI.Repositories;

namespace ExpenseTrackerAPI.Services
{
    public class TrashCleanupService : BackgroundService
    {
        private static readonly TimeSpan CleanupInterval = TimeSpan.FromMinutes(10);
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly IWebHostEnvironment _env;
        private readonly ILogger<TrashCleanupService> _logger;

        public TrashCleanupService(
            IServiceScopeFactory scopeFactory,
            IWebHostEnvironment env,
            ILogger<TrashCleanupService> logger)
        {
            _scopeFactory = scopeFactory;
            _env = env;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(CleanupInterval);
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var repo = scope.ServiceProvider.GetRequiredService<ITransactionRepository>();
                    var expiredFiles = await repo.CleanupExpiredTrashAsync();

                    foreach (var (imageUrl, slipUrl) in expiredFiles)
                    {
                        DeleteUploadFileIfLocal(_env, imageUrl);
                        DeleteUploadFileIfLocal(_env, slipUrl);
                    }
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Failed to clean up expired trash transactions.");
                }
            }
        }

        public static void DeleteUploadFileIfLocal(IWebHostEnvironment env, string? fileUrl)
        {
            if (string.IsNullOrWhiteSpace(fileUrl)) return;

            var trimmed = fileUrl.Trim();
            var idx = trimmed.IndexOf("/uploads/", StringComparison.OrdinalIgnoreCase);
            if (idx < 0 && !trimmed.StartsWith("uploads/", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }

            var fileName = Path.GetFileName(trimmed);
            if (string.IsNullOrWhiteSpace(fileName)) return;

            var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
            var uploadsDir = Path.Combine(webRoot, "uploads");
            var fullPath = Path.Combine(uploadsDir, fileName);

            if (File.Exists(fullPath))
            {
                try
                {
                    File.Delete(fullPath);
                }
                catch
                {
                    // Ignore transient file lock errors during cleanup
                }
            }
        }
    }
}
