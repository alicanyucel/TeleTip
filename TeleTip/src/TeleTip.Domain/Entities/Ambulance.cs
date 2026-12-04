using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class Ambulance : Entity
{
    private Ambulance() { }

    public string Name { get; private set; } = default!;
    public string PlateNumber { get; private set; } = default!;
    public double Latitude { get; private set; }
    public double Longitude { get; private set; }
    public AmbulanceStatus Status { get; private set; }

    public static Result<Ambulance> Create(string name, string plateNumber, double latitude, double longitude)
    {
        if (string.IsNullOrWhiteSpace(name))
            return Result.Failure<Ambulance>(Error.Validation(nameof(Name), "Ambulance name cannot be empty."));
        if (string.IsNullOrWhiteSpace(plateNumber))
            return Result.Failure<Ambulance>(Error.Validation(nameof(PlateNumber), "Plate number cannot be empty."));
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            return Result.Failure<Ambulance>(Error.Validation(nameof(Latitude), "Latitude must be between -90 and 90."));
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            return Result.Failure<Ambulance>(Error.Validation(nameof(Longitude), "Longitude must be between -180 and 180."));

        return Result.Success(new Ambulance
        {
            Name = name.Trim(),
            PlateNumber = plateNumber.Trim().ToUpperInvariant(),
            Latitude = latitude,
            Longitude = longitude,
            Status = AmbulanceStatus.Available
        });
    }

    public void UpdateLocation(double latitude, double longitude)
    {
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            throw new ArgumentOutOfRangeException(nameof(latitude));
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            throw new ArgumentOutOfRangeException(nameof(longitude));

        Latitude = latitude;
        Longitude = longitude;
        MarkUpdated();
    }

    public void UpdateStatus(AmbulanceStatus status)
    {
        if (!Enum.IsDefined(status))
            throw new ArgumentOutOfRangeException(nameof(status));
        Status = status;
        MarkUpdated();
    }
}

public enum AmbulanceStatus
{
    Available,
    Dispatched,
    OnScene,
    Returning,
    Offline
}
