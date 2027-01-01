using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.Infrastructure.Notifications;

public sealed class PrescriptionExpiryReminderWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<PrescriptionExpiryReminderWorker> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromMinutes(30);
    private static readonly TimeSpan ReminderWindow = TimeSpan.FromDays(14);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(PollInterval);
        do
        {
            try
            {
                await SendDueRemindersAsync(stoppingToken);
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "Failed to process prescription expiry reminders.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private async Task SendDueRemindersAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var deliveryService = scope.ServiceProvider.GetRequiredService<INotificationDeliveryService>();
        var now = DateTime.UtcNow;

        var prescriptions = await db.Prescriptions.IgnoreQueryFilters()
            .Where(item => !item.IsDeleted && item.TenantId != null &&
                item.ExpiresAt != null && item.ExpiresAt > now &&
                item.ExpiresAt <= now.Add(ReminderWindow))
            .OrderBy(item => item.ExpiresAt)
            .Take(100)
            .Select(item => new
            {
                item.Id,
                item.PatientId,
                item.MedicationName,
                item.ExpiresAt,
                item.TenantId
            })
            .ToListAsync(cancellationToken);

        foreach (var prescription in prescriptions)
        {
            var expiresAt = prescription.ExpiresAt!.Value;
            var title = "İlaç reçetesi son kullanım hatırlatması";
            var message = $"{prescription.MedicationName} ilacının reçetesinin son kullanım tarihi " +
                $"{expiresAt.ToString("dd.MM.yyyy HH:mm", CultureInfo.GetCultureInfo("tr-TR"))} tarihinde doluyor. " +
                "Reçete yenileme ihtiyacını doktorunuzla görüşün.";

            var alreadyCreated = await db.Notifications.IgnoreQueryFilters()
                .AnyAsync(item => item.PatientId == prescription.PatientId &&
                    item.Type == NotificationType.PrescriptionIssued &&
                    item.Title == title && item.Message == message &&
                    !item.IsDeleted, cancellationToken);
            if (alreadyCreated)
                continue;

            var reminder = Notification.Create(
                prescription.PatientId,
                NotificationType.PrescriptionIssued,
                title,
                message,
                null,
                null);
            if (reminder.IsFailure)
                throw new InvalidOperationException($"Could not create prescription expiry reminder: {reminder.Error.Description}");

            reminder.Value.SetTenant(prescription.TenantId!);
            db.Notifications.Add(reminder.Value);
            await db.SaveChangesAsync(cancellationToken);
            await deliveryService.SendPatientNotificationAsync(reminder.Value, cancellationToken);
        }
    }
}
