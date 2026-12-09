using MyProject.Domain.Entities;

namespace MyProject.Application.Abstractions.Notifications;

public interface INotificationDeliveryService
{
    Task SendPatientNotificationAsync(Notification notification, CancellationToken cancellationToken);
}
