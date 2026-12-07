using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientCarePlan : Entity
{
    private PatientCarePlan() { }

    public Guid PatientId { get; private set; }
    public Guid CreatedByDoctorId { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string? Summary { get; private set; }
    public DateTime StartsAtUtc { get; private set; }
    public DateTime? TargetReviewAtUtc { get; private set; }
    public DateTime? LastReviewedAtUtc { get; private set; }
    public PatientCarePlanStatus Status { get; private set; }

    public static Result<PatientCarePlan> Create(Guid patientId, Guid doctorId, string title, string? summary,
        DateTime startsAtUtc, DateTime? targetReviewAtUtc)
    {
        var error = Validate(patientId, doctorId, title, summary, startsAtUtc, targetReviewAtUtc);
        if (error is not null)
            return Result.Failure<PatientCarePlan>(error);
        return Result.Success(new PatientCarePlan
        {
            PatientId = patientId,
            CreatedByDoctorId = doctorId,
            Title = title.Trim(),
            Summary = Normalize(summary),
            StartsAtUtc = DateTime.SpecifyKind(startsAtUtc, DateTimeKind.Utc),
            TargetReviewAtUtc = targetReviewAtUtc is null ? null : DateTime.SpecifyKind(targetReviewAtUtc.Value, DateTimeKind.Utc),
            Status = PatientCarePlanStatus.Draft
        });
    }

    public Result Update(string title, string? summary, DateTime startsAtUtc, DateTime? targetReviewAtUtc)
    {
        if (Status is PatientCarePlanStatus.Completed or PatientCarePlanStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed care plan cannot be edited."));
        var error = Validate(PatientId, CreatedByDoctorId, title, summary, startsAtUtc, targetReviewAtUtc);
        if (error is not null)
            return Result.Failure(error);
        Title = title.Trim();
        Summary = Normalize(summary);
        StartsAtUtc = DateTime.SpecifyKind(startsAtUtc, DateTimeKind.Utc);
        TargetReviewAtUtc = targetReviewAtUtc is null ? null : DateTime.SpecifyKind(targetReviewAtUtc.Value, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    public Result SetStatus(PatientCarePlanStatus status)
    {
        if (!Enum.IsDefined(status))
            return Result.Failure(Error.Validation(nameof(Status), "Care plan status is invalid."));
        var allowed = Status switch
        {
            PatientCarePlanStatus.Draft => status is PatientCarePlanStatus.Active or PatientCarePlanStatus.Cancelled,
            PatientCarePlanStatus.Active => status is PatientCarePlanStatus.Paused or PatientCarePlanStatus.Completed or PatientCarePlanStatus.Cancelled,
            PatientCarePlanStatus.Paused => status is PatientCarePlanStatus.Active or PatientCarePlanStatus.Cancelled,
            _ => false
        };
        if (!allowed)
            return Result.Failure(Error.Validation(nameof(Status), "This care plan status transition is not allowed."));
        Status = status;
        MarkUpdated();
        return Result.Success();
    }

    public Result MarkReviewed(DateTime reviewedAtUtc, DateTime? nextReviewAtUtc)
    {
        if (Status is not (PatientCarePlanStatus.Active or PatientCarePlanStatus.Paused))
            return Result.Failure(Error.Validation(nameof(Status), "Only active or paused care plans can be reviewed."));
        if (reviewedAtUtc == default || reviewedAtUtc > DateTime.UtcNow.AddMinutes(5) ||
            (nextReviewAtUtc is not null && nextReviewAtUtc <= reviewedAtUtc))
            return Result.Failure(Error.Validation(nameof(reviewedAtUtc), "Review dates are invalid."));
        LastReviewedAtUtc = DateTime.SpecifyKind(reviewedAtUtc, DateTimeKind.Utc);
        if (nextReviewAtUtc is not null)
            TargetReviewAtUtc = DateTime.SpecifyKind(nextReviewAtUtc.Value, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid patientId, Guid doctorId, string title, string? summary, DateTime startsAtUtc, DateTime? targetReviewAtUtc)
    {
        if (patientId == Guid.Empty || doctorId == Guid.Empty)
            return Error.Validation(nameof(PatientId), "Patient and clinician are required.");
        if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 160)
            return Error.Validation(nameof(Title), "Title must contain between 1 and 160 characters.");
        if (summary?.Length > 4000)
            return Error.Validation(nameof(Summary), "Summary cannot exceed 4000 characters.");
        if (startsAtUtc == default || (targetReviewAtUtc is not null && targetReviewAtUtc < startsAtUtc))
            return Error.Validation(nameof(StartsAtUtc), "Plan dates are invalid.");
        return null;
    }

    private static string? Normalize(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public enum PatientCarePlanStatus
{
    Draft,
    Active,
    Paused,
    Completed,
    Cancelled
}
