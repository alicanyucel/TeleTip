using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class EmergencyIncident : Entity
{
    private readonly List<EmergencyLocationSnapshot> _locationSnapshots = [];

    private EmergencyIncident() { }

    public Guid PatientId { get; private set; }
    public Guid? OperatorId { get; private set; }
    public double Latitude { get; private set; }
    public double Longitude { get; private set; }
    public double? AccuracyMeters { get; private set; }
    public string? AddressHint { get; private set; }
    public EmergencyIncidentStatus Status { get; private set; }
    public Guid? AmbulanceId { get; private set; }
    public byte[] RowVersion { get; private set; } = [];
    public DateTime? DispatchedAt { get; private set; }
    public DateTime? ArrivedAt { get; private set; }
    public DateTime? CompletedAt { get; private set; }
    public IReadOnlyCollection<EmergencyLocationSnapshot> LocationSnapshots => _locationSnapshots.AsReadOnly();

    public static Result<EmergencyIncident> Create(
        Guid patientId,
        double latitude,
        double longitude,
        double? accuracyMeters,
        string? addressHint)
    {
        if (patientId == Guid.Empty)
            return Result.Failure<EmergencyIncident>(Error.Validation(nameof(PatientId), "Patient is required."));

        var locationError = ValidateLocation(latitude, longitude, accuracyMeters);
        if (locationError is not null)
            return Result.Failure<EmergencyIncident>(locationError);

        var normalizedAddress = NormalizeAddress(addressHint);
        if (normalizedAddress?.Length > 500)
            return Result.Failure<EmergencyIncident>(Error.Validation(nameof(AddressHint), "Address hint cannot exceed 500 characters."));

        var incident = new EmergencyIncident
        {
            PatientId = patientId,
            Latitude = latitude,
            Longitude = longitude,
            AccuracyMeters = accuracyMeters,
            AddressHint = normalizedAddress,
            Status = EmergencyIncidentStatus.Requested
        };

        incident._locationSnapshots.Add(EmergencyLocationSnapshot.Create(incident.Id, EmergencyLocationSource.Patient, latitude, longitude, accuracyMeters));
        return Result.Success(incident);
    }

    public void AssignOperator(Guid operatorId)
    {
        if (operatorId == Guid.Empty)
            throw new ArgumentException("Operator is required.", nameof(operatorId));
        if (Status != EmergencyIncidentStatus.Requested || OperatorId is not null)
            throw new InvalidOperationException("This incident has already been assigned or is no longer available.");

        OperatorId = operatorId;
        Status = EmergencyIncidentStatus.OperatorAssigned;
        MarkUpdated();
    }

    public void AssignAmbulance(Guid ambulanceId)
    {
        if (ambulanceId == Guid.Empty)
            throw new ArgumentException("Ambulance is required.", nameof(ambulanceId));
        if (Status != EmergencyIncidentStatus.OperatorAssigned || OperatorId is null)
            throw new InvalidOperationException("An operator must claim the incident before dispatch.");

        AmbulanceId = ambulanceId;
        Status = EmergencyIncidentStatus.Dispatched;
        DispatchedAt = DateTime.UtcNow;
        MarkUpdated();
    }

    public void CancelAmbulanceAssignment()
    {
        if (Status != EmergencyIncidentStatus.Dispatched || AmbulanceId is null)
            throw new InvalidOperationException("Only a dispatched ambulance that has not arrived can be unassigned.");

        AmbulanceId = null;
        DispatchedAt = null;
        Status = EmergencyIncidentStatus.OperatorAssigned;
        MarkUpdated();
    }

    public void UpdatePatientLocation(double latitude, double longitude, double? accuracyMeters)
    {
        var locationError = ValidateLocation(latitude, longitude, accuracyMeters);
        if (locationError is not null)
            throw new ArgumentException(locationError.Description, nameof(latitude));
        if (Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            throw new InvalidOperationException("Patient location cannot be updated after the incident is closed.");

        Latitude = latitude;
        Longitude = longitude;
        AccuracyMeters = accuracyMeters;
        _locationSnapshots.Add(EmergencyLocationSnapshot.Create(Id, EmergencyLocationSource.Patient, latitude, longitude, accuracyMeters));
        MarkUpdated();
    }

    public void UpdateStatus(EmergencyIncidentStatus status)
    {
        if (!Enum.IsDefined(status))
            throw new ArgumentOutOfRangeException(nameof(status));
        if (status == EmergencyIncidentStatus.Arrived && Status != EmergencyIncidentStatus.Dispatched)
            throw new InvalidOperationException("An ambulance must be dispatched before it can arrive.");
        if (status == EmergencyIncidentStatus.Completed && Status != EmergencyIncidentStatus.Arrived)
            throw new InvalidOperationException("The incident can only be completed after arrival.");
        if (status == EmergencyIncidentStatus.Cancelled && Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            throw new InvalidOperationException("A completed incident cannot be cancelled.");
        if (status is not (EmergencyIncidentStatus.Arrived or EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled))
            throw new ArgumentOutOfRangeException(nameof(status));

        Status = status;
        if (status == EmergencyIncidentStatus.Arrived)
            ArrivedAt = DateTime.UtcNow;
        if (status == EmergencyIncidentStatus.Completed || status == EmergencyIncidentStatus.Cancelled)
            CompletedAt = DateTime.UtcNow;
        MarkUpdated();
    }

    private static Error? ValidateLocation(double latitude, double longitude, double? accuracyMeters)
    {
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            return Error.Validation(nameof(Latitude), "Latitude must be between -90 and 90.");
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            return Error.Validation(nameof(Longitude), "Longitude must be between -180 and 180.");
        if (accuracyMeters is double accuracy &&
            (double.IsNaN(accuracy) || double.IsInfinity(accuracy) || accuracy < 0))
            return Error.Validation(nameof(AccuracyMeters), "Accuracy must be a finite non-negative value.");
        return null;
    }

    private static string? NormalizeAddress(string? addressHint)
        => string.IsNullOrWhiteSpace(addressHint) ? null : addressHint.Trim();
}

public enum EmergencyIncidentStatus
{
    Requested,
    OperatorAssigned,
    Dispatched,
    Arrived,
    Completed,
    Cancelled
}

public enum EmergencyLocationSource
{
    Patient,
    Ambulance
}
