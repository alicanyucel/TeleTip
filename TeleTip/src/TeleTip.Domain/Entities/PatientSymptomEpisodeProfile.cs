using System.Text.Json.Serialization;
using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientSymptomEpisodeProfile : Entity
{
    private PatientSymptomEpisodeProfile() { }

    public Guid PatientSymptomEntryId { get; private set; }
    public Guid PatientId { get; private set; }
    public DateTime? OnsetAtUtc { get; private set; }
    public int? DurationMinutes { get; private set; }
    public string? BodyLocation { get; private set; }
    public string? PatientReportedTrigger { get; private set; }
    public string? PatientReportedRelief { get; private set; }
    public string? AssociatedSymptoms { get; private set; }
    public SymptomActivityImpact ActivityImpact { get; private set; }

    public static Result<PatientSymptomEpisodeProfile> Create(Guid symptomEntryId, Guid patientId,
        DateTime? onsetAtUtc, int? durationMinutes, string? bodyLocation, string? patientReportedTrigger,
        string? patientReportedRelief, string? associatedSymptoms, SymptomActivityImpact activityImpact)
    {
        var error = Validate(symptomEntryId, patientId, onsetAtUtc, durationMinutes, bodyLocation,
            patientReportedTrigger, patientReportedRelief, associatedSymptoms, activityImpact);
        if (error is not null)
            return Result.Failure<PatientSymptomEpisodeProfile>(error);

        return Result.Success(new PatientSymptomEpisodeProfile
        {
            PatientSymptomEntryId = symptomEntryId,
            PatientId = patientId,
            OnsetAtUtc = onsetAtUtc is null ? null : DateTime.SpecifyKind(onsetAtUtc.Value, DateTimeKind.Utc),
            DurationMinutes = durationMinutes,
            BodyLocation = Normalize(bodyLocation),
            PatientReportedTrigger = Normalize(patientReportedTrigger),
            PatientReportedRelief = Normalize(patientReportedRelief),
            AssociatedSymptoms = Normalize(associatedSymptoms),
            ActivityImpact = activityImpact
        });
    }

    public Result Update(DateTime? onsetAtUtc, int? durationMinutes, string? bodyLocation,
        string? patientReportedTrigger, string? patientReportedRelief, string? associatedSymptoms,
        SymptomActivityImpact activityImpact)
    {
        var error = Validate(PatientSymptomEntryId, PatientId, onsetAtUtc, durationMinutes, bodyLocation,
            patientReportedTrigger, patientReportedRelief, associatedSymptoms, activityImpact);
        if (error is not null)
            return Result.Failure(error);

        OnsetAtUtc = onsetAtUtc is null ? null : DateTime.SpecifyKind(onsetAtUtc.Value, DateTimeKind.Utc);
        DurationMinutes = durationMinutes;
        BodyLocation = Normalize(bodyLocation);
        PatientReportedTrigger = Normalize(patientReportedTrigger);
        PatientReportedRelief = Normalize(patientReportedRelief);
        AssociatedSymptoms = Normalize(associatedSymptoms);
        ActivityImpact = activityImpact;
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid symptomEntryId, Guid patientId, DateTime? onsetAtUtc,
        int? durationMinutes, string? bodyLocation, string? patientReportedTrigger,
        string? patientReportedRelief, string? associatedSymptoms, SymptomActivityImpact activityImpact)
    {
        if (symptomEntryId == Guid.Empty || patientId == Guid.Empty)
            return Error.Validation(nameof(PatientSymptomEntryId), "A symptom entry and patient are required.");
        if (onsetAtUtc == DateTime.MinValue || onsetAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Error.Validation(nameof(OnsetAtUtc), "Onset time must be valid and cannot be in the future.");
        if (durationMinutes is < 1 or > 10080)
            return Error.Validation(nameof(DurationMinutes), "Duration must be between 1 minute and 7 days.");
        if (bodyLocation?.Length > 120 || patientReportedTrigger?.Length > 300 ||
            patientReportedRelief?.Length > 300 || associatedSymptoms?.Length > 1000)
            return Error.Validation(nameof(AssociatedSymptoms), "Episode details exceed their allowed length.");
        if (!Enum.IsDefined(activityImpact))
            return Error.Validation(nameof(ActivityImpact), "Activity impact value is invalid.");
        return null;
    }

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum SymptomActivityImpact
{
    None,
    Mild,
    Moderate,
    Severe
}
