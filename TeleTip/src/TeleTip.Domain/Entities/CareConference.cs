using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class CareConference : Entity
{
    private CareConference() { }

    public Guid PatientId { get; private set; }
    public Guid CreatedByDoctorId { get; private set; }
    public string Title { get; private set; } = default!;
    public DateTime ScheduledAt { get; private set; }
    public CareConferenceStatus Status { get; private set; }
    public DateTime? StartedAt { get; private set; }
    public DateTime? CompletedAt { get; private set; }
    public string? AiSummary { get; private set; }
    public DateTime? PatientSharingConsentAtUtc { get; private set; }
    public DateTime? PatientSharingRevokedAtUtc { get; private set; }

    public static Result<CareConference> Create(Guid patientId, Guid doctorId, string title, DateTime scheduledAt)
    {
        if (patientId == Guid.Empty || doctorId == Guid.Empty)
            return Result.Failure<CareConference>(Error.Validation("Participants", "Patient and doctor are required."));
        if (scheduledAt == default)
            return Result.Failure<CareConference>(Error.Validation(nameof(ScheduledAt), "A scheduled date and time are required."));
        if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 200)
            return Result.Failure<CareConference>(Error.Validation(nameof(Title), "Title is required and cannot exceed 200 characters."));

        return Result.Success(new CareConference
        {
            PatientId = patientId,
            CreatedByDoctorId = doctorId,
            Title = title.Trim(),
            ScheduledAt = scheduledAt,
            Status = CareConferenceStatus.Scheduled
        });
    }

    public Result SetStatus(CareConferenceStatus status)
    {
        if (!Enum.IsDefined(status))
            return Result.Failure(Error.Validation(nameof(Status), "Conference status is invalid."));
        if (Status is CareConferenceStatus.Completed or CareConferenceStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed conference cannot be changed."));
        if (status == CareConferenceStatus.InProgress && Status != CareConferenceStatus.Scheduled)
            return Result.Failure(Error.Validation(nameof(Status), "Only a scheduled conference can start."));
        if (status == CareConferenceStatus.Completed && Status != CareConferenceStatus.InProgress)
            return Result.Failure(Error.Validation(nameof(Status), "Only an active conference can be completed."));

        Status = status;
        if (status == CareConferenceStatus.InProgress)
            StartedAt = DateTime.UtcNow;
        if (status is CareConferenceStatus.Completed or CareConferenceStatus.Cancelled)
            CompletedAt = DateTime.UtcNow;
        MarkUpdated();
        return Result.Success();
    }

    public void SetPatientSharingConsent(bool consent, DateTime changedAtUtc)
    {
        if (consent)
            PatientSharingConsentAtUtc = changedAtUtc;
        else
            PatientSharingRevokedAtUtc = changedAtUtc;
        MarkUpdated();
    }

    public Result SetAiSummary(string summary)
    {
        if (string.IsNullOrWhiteSpace(summary) || summary.Length > 10000)
            return Result.Failure(Error.Validation(nameof(AiSummary), "AI summary is required and cannot exceed 10,000 characters."));
        AiSummary = summary.Trim();
        MarkUpdated();
        return Result.Success();
    }
}

public enum CareConferenceStatus
{
    Scheduled,
    InProgress,
    Completed,
    Cancelled
}
