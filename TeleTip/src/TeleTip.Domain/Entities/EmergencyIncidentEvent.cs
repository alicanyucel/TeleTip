using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class EmergencyIncidentEvent : Entity
{
    private EmergencyIncidentEvent() { }

    public Guid IncidentId { get; private set; }
    public EmergencyIncidentEventType Type { get; private set; }
    public Guid? ActorId { get; private set; }
    public EmergencyActorRole ActorRole { get; private set; }
    public string? Details { get; private set; }

    public static EmergencyIncidentEvent Create(
        Guid incidentId,
        EmergencyIncidentEventType type,
        Guid? actorId,
        EmergencyActorRole actorRole,
        string? details = null)
    {
        if (incidentId == Guid.Empty)
            throw new ArgumentException("Incident is required.", nameof(incidentId));
        if (!Enum.IsDefined(type))
            throw new ArgumentOutOfRangeException(nameof(type));
        if (actorId == Guid.Empty)
            throw new ArgumentException("Actor id cannot be empty.", nameof(actorId));
        if (!Enum.IsDefined(actorRole))
            throw new ArgumentOutOfRangeException(nameof(actorRole));
        if (details?.Length > 1000)
            throw new ArgumentOutOfRangeException(nameof(details), "Event details cannot exceed 1000 characters.");

        return new EmergencyIncidentEvent
        {
            IncidentId = incidentId,
            Type = type,
            ActorId = actorId,
            ActorRole = actorRole,
            Details = string.IsNullOrWhiteSpace(details) ? null : details.Trim()
        };
    }
}

public enum EmergencyIncidentEventType
{
    PanicTriggered,
    OperatorAssigned,
    AmbulanceDispatched,
    PatientLocationUpdated,
    AmbulanceLocationUpdated,
    AmbulanceStatusChanged,
    StatusChanged,
    OperatorAcknowledged,
    AmbulanceAcknowledged,
    Escalated,
    EmergencyProfileAccessed,
    InAppEmergencyHandoffShared,
    EmergencyHandoffCapsuleIssued,
    EmergencyHandoffCapsuleRedeemed,
    AmbulanceAssignmentCancelled
}

public enum EmergencyActorRole
{
    Patient,
    Operator,
    System
}
