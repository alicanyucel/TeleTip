using System.Net;
using System.Net.Mail;
using System.Net.Http.Headers;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.Infrastructure.Notifications;

public sealed class NotificationDeliveryService(
    AppDbContext db,
    IHttpClientFactory httpClientFactory,
    IOptions<ExternalNotificationOptions> options,
    ILogger<NotificationDeliveryService> logger) : INotificationDeliveryService
{
    private const string GenericMessage = "TeleTip hesabınızda yeni bir bildiriminiz var. Ayrıntılar için uygulamanızı kontrol edin.";

    public async Task SendPatientNotificationAsync(Notification notification, CancellationToken cancellationToken)
    {
        var patient = await db.Patients.IgnoreQueryFilters().AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == notification.PatientId && !item.IsDeleted &&
                item.TenantId == notification.TenantId, cancellationToken);
        if (patient is null)
        {
            logger.LogWarning("External notification was not delivered because patient {PatientId} was not found.", notification.PatientId);
            return;
        }

        var settings = options.Value;
        if (patient.EmailNotificationsEnabled)
        {
            if (settings.EmailEnabled)
                await TrySendEmailAsync(patient.Email, cancellationToken);
            else
                logger.LogWarning("Email notification is opted in by the patient but disabled in server configuration.");
        }

        if (patient.SmsNotificationsEnabled)
        {
            if (settings.SmsEnabled)
                await TrySendSmsAsync(patient.PhoneNumber, cancellationToken);
            else
                logger.LogWarning("SMS notification is opted in by the patient but disabled in server configuration.");
        }
    }

    private async Task TrySendEmailAsync(string? recipient, CancellationToken cancellationToken)
    {
        if (!MailAddress.TryCreate(recipient, out _))
        {
            logger.LogWarning("Email notification was requested, but the patient has no valid email address.");
            return;
        }

        var settings = options.Value;
        try
        {
            using var client = new SmtpClient(settings.SmtpHost, settings.SmtpPort)
            {
                EnableSsl = settings.SmtpUseSsl
            };
            if (!string.IsNullOrWhiteSpace(settings.SmtpUsername))
                client.Credentials = new NetworkCredential(settings.SmtpUsername, settings.SmtpPassword);
            using var message = new MailMessage(settings.FromEmail, recipient)
            {
                Subject = "TeleTip bildirimi",
                Body = GenericMessage,
                IsBodyHtml = false
            };
            await client.SendMailAsync(message, cancellationToken);
        }
        catch (Exception exception) when (exception is SmtpException or InvalidOperationException or ArgumentException)
        {
            logger.LogError(exception, "Email notification delivery failed.");
        }
    }

    private async Task TrySendSmsAsync(string? recipient, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(recipient))
        {
            logger.LogWarning("SMS notification was requested, but the patient has no phone number.");
            return;
        }

        var settings = options.Value;
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post,
                $"https://api.twilio.com/2010-04-01/Accounts/{Uri.EscapeDataString(settings.TwilioAccountSid)}/Messages.json");
            var credentials = Convert.ToBase64String(Encoding.ASCII.GetBytes($"{settings.TwilioAccountSid}:{settings.TwilioAuthToken}"));
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", credentials);
            request.Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["To"] = recipient,
                ["From"] = settings.TwilioFromNumber,
                ["Body"] = GenericMessage
            });

            using var response = await httpClientFactory.CreateClient(nameof(NotificationDeliveryService))
                .SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogError("SMS provider rejected a notification with status code {StatusCode}.", (int)response.StatusCode);
                return;
            }
        }
        catch (HttpRequestException exception)
        {
            logger.LogError(exception, "SMS notification delivery failed.");
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(exception, "SMS notification delivery timed out.");
        }
    }
}
