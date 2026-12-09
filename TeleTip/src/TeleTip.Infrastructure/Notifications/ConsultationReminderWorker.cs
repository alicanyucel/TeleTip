using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.Infrastructure.Notifications;

public sealed class ConsultationReminderWorker(
    IServiceScopeFactory scopeFactory,
    ILogger<ConsultationReminderWorker> logger) : BackgroundService
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan ReminderLeadTime = TimeSpan.FromHours(24);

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
                logger.LogError(exception, "Failed to process consultation reminders.");
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken));
    }

    private async Task SendDueRemindersAsync(CancellationToken cancellationToken)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var notificationDeliveryService = scope.ServiceProvider.GetRequiredService<INotificationDeliveryService>();
        var now = DateTime.UtcNow;
        var dueIds = await db.TelemedicineConsultations.IgnoreQueryFilters()
            .Where(item => !item.IsDeleted && item.TenantId != null && item.Status == ConsultationStatus.Scheduled &&
                item.ScheduledAt > now && item.ScheduledAt <= now.Add(ReminderLeadTime) &&
                (item.ReminderSentForScheduledAtUtc == null || item.ReminderSentForScheduledAtUtc != item.ScheduledAt))
            .OrderBy(item => item.ScheduledAt)
            .Take(100)
            .Select(item => item.Id)
            .ToListAsync(cancellationToken);

        foreach (var consultationId in dueIds)
            await TrySendReminderAsync(db, notificationDeliveryService, consultationId, now, cancellationToken);
    }

    private static async Task TrySendReminderAsync(
        AppDbContext db,
        INotificationDeliveryService notificationDeliveryService,
        Guid consultationId,
        DateTime now,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var claimed = await db.TelemedicineConsultations.IgnoreQueryFilters()
            .Where(item => item.Id == consultationId && !item.IsDeleted && item.TenantId != null &&
                item.Status == ConsultationStatus.Scheduled && item.ScheduledAt > now &&
                item.ScheduledAt <= now.Add(ReminderLeadTime) &&
                (item.ReminderSentForScheduledAtUtc == null || item.ReminderSentForScheduledAtUtc != item.ScheduledAt))
            .ExecuteUpdateAsync(update => update.SetProperty(
                item => item.ReminderSentForScheduledAtUtc,
                item => item.ScheduledAt), cancellationToken);
        if (claimed == 0)
        {
            await transaction.RollbackAsync(cancellationToken);
            return;
        }

        var consultation = await db.TelemedicineConsultations.IgnoreQueryFilters()
            .Where(item => item.Id == consultationId)
            .Select(item => new
            {
                item.PatientId,
                item.DoctorId,
                item.ScheduledAt,
                item.TenantId
            })
            .SingleAsync(cancellationToken);

        var reminder = Notification.Create(
            consultation.PatientId,
            NotificationType.ConsultationReminder,
            "Yaklaşan randevu hatırlatması",
            $"{consultation.ScheduledAt.ToString("dd.MM.yyyy HH:mm", CultureInfo.GetCultureInfo("tr-TR"))} UTC tarihinde planlanmış bir görüşmeniz var.",
            consultation.DoctorId,
            consultationId);
        if (reminder.IsFailure)
            throw new InvalidOperationException($"Could not create consultation reminder: {reminder.Error.Description}");

        reminder.Value.SetTenant(consultation.TenantId!);
        db.Notifications.Add(reminder.Value);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await notificationDeliveryService.SendPatientNotificationAsync(reminder.Value, cancellationToken);
    }
}
