using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class MedicationAdherenceEntry : Entity
{
    private MedicationAdherenceEntry() { }

    public Guid PatientId { get; private set; }
    public Guid PrescriptionId { get; private set; }
    public MedicationAdherenceStatus Status { get; private set; }
    public DateTime ScheduledAtUtc { get; private set; }
    public DateTime? RecordedAtUtc { get; private set; }
    public string? Notes { get; private set; }

    public static Result<MedicationAdherenceEntry> Create(Guid patientId, Guid prescriptionId,
        MedicationAdherenceStatus status, DateTime scheduledAtUtc, DateTime? recordedAtUtc, string? notes)
    {
        var error = Validate(patientId, prescriptionId, status, scheduledAtUtc, recordedAtUtc, notes);
        if (error is not null)
            return Result.Failure<MedicationAdherenceEntry>(error);
        return Result.Success(new MedicationAdherenceEntry
        {
            PatientId = patientId,
            PrescriptionId = prescriptionId,
            Status = status,
            ScheduledAtUtc = DateTime.SpecifyKind(scheduledAtUtc, DateTimeKind.Utc),
            RecordedAtUtc = recordedAtUtc is null ? null : DateTime.SpecifyKind(recordedAtUtc.Value, DateTimeKind.Utc),
            Notes = Normalize(notes)
        });
    }

    public Result Update(MedicationAdherenceStatus status, DateTime scheduledAtUtc, DateTime? recordedAtUtc, string? notes)
    {
        var error = Validate(PatientId, PrescriptionId, status, scheduledAtUtc, recordedAtUtc, notes);
        if (error is not null)
            return Result.Failure(error);
        Status = status;
        ScheduledAtUtc = DateTime.SpecifyKind(scheduledAtUtc, DateTimeKind.Utc);
        RecordedAtUtc = recordedAtUtc is null ? null : DateTime.SpecifyKind(recordedAtUtc.Value, DateTimeKind.Utc);
        Notes = Normalize(notes);
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid patientId, Guid prescriptionId, MedicationAdherenceStatus status,
        DateTime scheduledAtUtc, DateTime? recordedAtUtc, string? notes)
    {
        if (patientId == Guid.Empty || prescriptionId == Guid.Empty)
            return Error.Validation(nameof(PrescriptionId), "Patient and prescription are required.");
        if (!Enum.IsDefined(status))
            return Error.Validation(nameof(Status), "Medication status is invalid.");
        if (scheduledAtUtc == default || scheduledAtUtc > DateTime.UtcNow.AddDays(1) ||
            recordedAtUtc is null || recordedAtUtc == default || recordedAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Error.Validation(nameof(ScheduledAtUtc), "Medication event dates are invalid.");
        if (notes?.Length > 1000)
            return Error.Validation(nameof(Notes), "Notes cannot exceed 1000 characters.");
        return null;
    }

    private static string? Normalize(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public enum MedicationAdherenceStatus
{
    Taken,
    Delayed,
    Skipped
}
