using MyProject.Domain.Abstractions;
using System.Text.RegularExpressions;

namespace MyProject.Domain.Entities;

public sealed class Ambulance : Entity
{
    private Ambulance() { }

    public string Name { get; private set; } = default!;
    public string PlateNumber { get; private set; } = default!;
    public string? PhoneNumber { get; private set; }
    public string? DeviceTokenHash { get; private set; }
    public string[] Capabilities { get; private set; } = [];
    public DateTime? LastHeartbeatAt { get; private set; }
    public double Latitude { get; private set; }
    public double Longitude { get; private set; }
    public AmbulanceStatus Status { get; private set; }

    public static Result<Ambulance> Create(string name, string plateNumber, double latitude, double longitude, string? phoneNumber = null)
    {
        if (string.IsNullOrWhiteSpace(name))
            return Result.Failure<Ambulance>(Error.Validation(nameof(Name), "Ambulance name cannot be empty."));
        if (string.IsNullOrWhiteSpace(plateNumber))
            return Result.Failure<Ambulance>(Error.Validation(nameof(PlateNumber), "Plate number cannot be empty."));
        if (phoneNumber is not null)
        {
            phoneNumber = phoneNumber.Trim();
            var digitCount = phoneNumber.Count(char.IsAsciiDigit);
            if (phoneNumber.Length > 30 || digitCount is < 7 or > 15 ||
                !Regex.IsMatch(phoneNumber, @"^\+?[0-9 ()-]+$"))
                return Result.Failure<Ambulance>(Error.Validation(nameof(PhoneNumber), "Enter a valid phone number with 7 to 15 digits."));
        }
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            return Result.Failure<Ambulance>(Error.Validation(nameof(Latitude), "Latitude must be between -90 and 90."));
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            return Result.Failure<Ambulance>(Error.Validation(nameof(Longitude), "Longitude must be between -180 and 180."));

        return Result.Success(new Ambulance
        {
            Name = name.Trim(),
            PlateNumber = plateNumber.Trim().ToUpperInvariant(),
            PhoneNumber = phoneNumber,
            Latitude = latitude,
            Longitude = longitude,
            Status = AmbulanceStatus.Available,
            LastHeartbeatAt = DateTime.UtcNow
        });
    }

    public void SetDeviceTokenHash(string tokenHash)
    {
        if (string.IsNullOrWhiteSpace(tokenHash) || tokenHash.Length != 64)
            throw new ArgumentException("Device token hash must be a SHA-256 hex string.", nameof(tokenHash));

        DeviceTokenHash = tokenHash;
        MarkUpdated();
    }

    public void UpdateAvailability(bool available, IEnumerable<string> capabilities)
    {
        ArgumentNullException.ThrowIfNull(capabilities);
        var normalized = capabilities
            .Where(item => !string.IsNullOrWhiteSpace(item))
            .Select(item => item.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        if (normalized.Any(item => item.Length > 50) || normalized.Length > 30)
            throw new ArgumentOutOfRangeException(nameof(capabilities), "Provide at most 30 capability names, each up to 50 characters.");
        if (Status is AmbulanceStatus.Dispatched or AmbulanceStatus.OnScene)
            throw new InvalidOperationException("Availability cannot be changed while an ambulance is assigned to active work.");

        Capabilities = normalized;
        Status = available ? AmbulanceStatus.Available : AmbulanceStatus.Offline;
        MarkUpdated();
    }

    public void RecordHeartbeat()
    {
        LastHeartbeatAt = DateTime.UtcNow;
        MarkUpdated();
    }

    public void UpdateLocation(double latitude, double longitude)
    {
        if (double.IsNaN(latitude) || double.IsInfinity(latitude) || latitude is < -90 or > 90)
            throw new ArgumentOutOfRangeException(nameof(latitude));
        if (double.IsNaN(longitude) || double.IsInfinity(longitude) || longitude is < -180 or > 180)
            throw new ArgumentOutOfRangeException(nameof(longitude));

        Latitude = latitude;
        Longitude = longitude;
        LastHeartbeatAt = DateTime.UtcNow;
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
