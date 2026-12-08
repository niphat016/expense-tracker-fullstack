using System;
using System.Threading;
using System.Threading.Tasks;
using ExpenseTrackerAPI.Repositories;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ExpenseTrackerAPI.Services
{
    public class RecurringProcessorService : BackgroundService
    {
        private static readonly TimeSpan Interval = TimeSpan.FromMinutes(30);
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<RecurringProcessorService> _logger;

        public RecurringProcessorService(
            IServiceScopeFactory scopeFactory,
            ILogger<RecurringProcessorService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try
            {
                await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
                await RunOnceAsync();
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Initial recurring transaction processing failed.");
            }

            using var timer = new PeriodicTimer(Interval);
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    await RunOnceAsync();
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Scheduled recurring transaction processing failed.");
                }
            }
        }

        private async Task RunOnceAsync()
        {
            using var scope = _scopeFactory.CreateScope();
            var repo = scope.ServiceProvider.GetRequiredService<IRecurringRepository>();
            var res = await repo.ProcessDueAsync(null, DateTime.Today);
            if (res.ProcessedCount > 0)
            {
                _logger.LogInformation("Processed {Count} due recurring occurrences ({Created} transactions created).", res.ProcessedCount, res.CreatedCount);
            }

            var subRepo = scope.ServiceProvider.GetRequiredService<ISubscriptionRepository>();
            var subCreated = await subRepo.ProcessDueAsync(null, DateTime.Today);
            if (subCreated > 0)
            {
                _logger.LogInformation("Processed {Count} due auto-log subscriptions.", subCreated);
            }
        }
    }
}
