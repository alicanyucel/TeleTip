using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class EmergencyLocationSnapshot : Entity
{
    private EmergencyLocationSnapshot() { }

    public Guid IncidentId { get; private set; }
    public EmergencyLocationSource Source { get; private set; }
    public double Latitude { get; private set; }
    public double Longitude { get; private set; }
    public double? AccuracyMeters { get; private set; }

    public static EmergencyLocationSnapshot Create(
        Guid incidentId,
        EmergencyLocationSource source,
        double latitude,
        double longitude,
        double? accuracyMeters)
    {
        if (incidentId == Guid.Empty)
            throw new ArgumentException("Incident is required.", nameof(incidentId));
        if (!Enum.IsDefined(source))
            throw new ArgumentOutOfRangeException(nameof(source));
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            throw new ArgumentOutOfRangeException(nameof(latitude));
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            throw new ArgumentOutOfRangeException(nameof(longitude));
        if (accuracyMeters is double accuracy &&
            (double.IsNaN(accuracy) || double.IsInfinity(accuracy) || accuracy < 0))
            throw new ArgumentOutOfRangeException(nameof(accuracyMeters));

        return new EmergencyLocationSnapshot
        {
            IncidentId = incidentId,
            Source = source,
            Latitude = latitude,
            Longitude = longitude,
            AccuracyMeters = accuracyMeters
        };
    }
}
