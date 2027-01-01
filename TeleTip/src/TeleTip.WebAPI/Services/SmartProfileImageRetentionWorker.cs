using Microsoft.EntityFrameworkCore;
using MyProject.Infrastructure.Persistence;

namespace MyProject.WebAPI.Services;

public sealed class SmartProfileImageRetentionWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<SmartProfileImageRetentionWorker> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var now = DateTime.UtcNow;
                var purgedCount = await db.SmartProfileSnapshots
                    .IgnoreQueryFilters()
                    .Where(snapshot =>
                        snapshot.ImagesExpireAtUtc <= now &&
                        (snapshot.IdentityImageEncrypted != null || snapshot.BiometricImageEncrypted != null))
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(snapshot => snapshot.IdentityImageEncrypted, (byte[]?)null)
                        .SetProperty(snapshot => snapshot.IdentityImageContentType, (string?)null)
                        .SetProperty(snapshot => snapshot.BiometricImageEncrypted, (byte[]?)null)
                        .SetProperty(snapshot => snapshot.BiometricImageContentType, (string?)null)
                        .SetProperty(snapshot => snapshot.ImagesExpireAtUtc, (DateTime?)null)
                        .SetProperty(snapshot => snapshot.UpdatedAt, now), stoppingToken);

                if (purgedCount > 0)
                    logger.LogInformation("Purged expired images from {SnapshotCount} smart profile snapshots.", purgedCount);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Failed to purge expired smart profile images.");
            }

            try
            {
                await Task.Delay(PollInterval, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }
}
