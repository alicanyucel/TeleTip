using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientSymptomEntry : Entity
{
    private PatientSymptomEntry() { }

    public Guid PatientId { get; private set; }
    public string Symptom { get; private set; } = string.Empty;
    public int Severity { get; private set; }
    public string? Notes { get; private set; }
    public DateTime ReportedAtUtc { get; private set; }

    public static Result<PatientSymptomEntry> Create(Guid patientId, string symptom, int severity, string? notes, DateTime reportedAtUtc)
    {
        var validation = Validate(patientId, symptom, severity, notes, reportedAtUtc);
        if (validation is not null)
            return Result.Failure<PatientSymptomEntry>(validation);

        return Result.Success(new PatientSymptomEntry
        {
            PatientId = patientId,
            Symptom = symptom.Trim(),
            Severity = severity,
            Notes = NormalizeNotes(notes),
            ReportedAtUtc = DateTime.SpecifyKind(reportedAtUtc, DateTimeKind.Utc)
        });
    }

    public Result Update(string symptom, int severity, string? notes, DateTime reportedAtUtc)
    {
        var validation = Validate(PatientId, symptom, severity, notes, reportedAtUtc);
        if (validation is not null)
            return Result.Failure(validation);

        Symptom = symptom.Trim();
        Severity = severity;
        Notes = NormalizeNotes(notes);
        ReportedAtUtc = DateTime.SpecifyKind(reportedAtUtc, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid patientId, string symptom, int severity, string? notes, DateTime reportedAtUtc)
    {
        if (patientId == Guid.Empty)
            return Error.Validation(nameof(PatientId), "Patient is required.");
        if (string.IsNullOrWhiteSpace(symptom) || symptom.Trim().Length > 120)
            return Error.Validation(nameof(Symptom), "Symptom must contain between 1 and 120 characters.");
        if (severity is < 1 or > 10)
            return Error.Validation(nameof(Severity), "Severity must be between 1 and 10.");
        if (notes?.Length > 2000)
            return Error.Validation(nameof(Notes), "Notes cannot exceed 2000 characters.");
        if (reportedAtUtc == default || reportedAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Error.Validation(nameof(ReportedAtUtc), "Reported time must be valid and cannot be in the future.");
        return null;
    }

    private static string? NormalizeNotes(string? notes) =>
        string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
}
