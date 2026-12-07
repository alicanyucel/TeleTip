using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class CareConferenceNote : Entity
{
    private CareConferenceNote() { }

    public Guid ConferenceId { get; private set; }
    public Guid AuthorId { get; private set; }
    public CareConferenceActorRole AuthorRole { get; private set; }
    public string Content { get; private set; } = default!;

    public static Result<CareConferenceNote> Create(Guid conferenceId, Guid authorId, CareConferenceActorRole role, string content)
    {
        if (conferenceId == Guid.Empty || authorId == Guid.Empty || !Enum.IsDefined(role))
            return Result.Failure<CareConferenceNote>(Error.Validation("Note", "Conference and valid author are required."));
        if (string.IsNullOrWhiteSpace(content) || content.Trim().Length > 4000)
            return Result.Failure<CareConferenceNote>(Error.Validation(nameof(Content), "Note is required and cannot exceed 4,000 characters."));

        return Result.Success(new CareConferenceNote
        {
            ConferenceId = conferenceId,
            AuthorId = authorId,
            AuthorRole = role,
            Content = content.Trim()
        });
    }
}

public sealed class CareConferenceDecision : Entity
{
    private CareConferenceDecision() { }

    public Guid ConferenceId { get; private set; }
    public Guid RecordedByDoctorId { get; private set; }
    public string Decision { get; private set; } = default!;

    public static Result<CareConferenceDecision> Create(Guid conferenceId, Guid doctorId, string decision)
    {
        if (conferenceId == Guid.Empty || doctorId == Guid.Empty)
            return Result.Failure<CareConferenceDecision>(Error.Validation("Decision", "Conference and doctor are required."));
        if (string.IsNullOrWhiteSpace(decision) || decision.Trim().Length > 4000)
            return Result.Failure<CareConferenceDecision>(Error.Validation(nameof(Decision), "Decision is required and cannot exceed 4,000 characters."));

        return Result.Success(new CareConferenceDecision
        {
            ConferenceId = conferenceId,
            RecordedByDoctorId = doctorId,
            Decision = decision.Trim()
        });
    }
}

public sealed class CareActionItem : Entity
{
    private CareActionItem() { }

    public Guid ConferenceId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid CreatedByDoctorId { get; private set; }
    public Guid AssignedDoctorId { get; private set; }
    public string Description { get; private set; } = default!;
    public DateTime? DueAt { get; private set; }
    public CareActionItemStatus Status { get; private set; }
    public DateTime? CompletedAt { get; private set; }

    public static Result<CareActionItem> Create(Guid conferenceId, Guid patientId, Guid createdByDoctorId, Guid assignedDoctorId, string description, DateTime? dueAt)
    {
        if (conferenceId == Guid.Empty || patientId == Guid.Empty || createdByDoctorId == Guid.Empty || assignedDoctorId == Guid.Empty)
            return Result.Failure<CareActionItem>(Error.Validation("ActionItem", "Conference, patient, and assigned doctors are required."));
        if (string.IsNullOrWhiteSpace(description) || description.Trim().Length > 1000)
            return Result.Failure<CareActionItem>(Error.Validation(nameof(Description), "Description is required and cannot exceed 1,000 characters."));

        return Result.Success(new CareActionItem
        {
            ConferenceId = conferenceId,
            PatientId = patientId,
            CreatedByDoctorId = createdByDoctorId,
            AssignedDoctorId = assignedDoctorId,
            Description = description.Trim(),
            DueAt = dueAt?.ToUniversalTime(),
            Status = CareActionItemStatus.Open
        });
    }

    public Result SetStatus(CareActionItemStatus status)
    {
        if (!Enum.IsDefined(status))
            return Result.Failure(Error.Validation(nameof(Status), "Action item status is invalid."));
        if (Status is CareActionItemStatus.Completed or CareActionItemStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed action item cannot be changed."));

        Status = status;
        CompletedAt = status == CareActionItemStatus.Completed ? DateTime.UtcNow : null;
        MarkUpdated();
        return Result.Success();
    }

    public Result UpdateDetails(string description, DateTime? dueAt)
    {
        if (Status is CareActionItemStatus.Completed or CareActionItemStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed action item cannot be changed."));
        if (string.IsNullOrWhiteSpace(description) || description.Trim().Length > 1000)
            return Result.Failure(Error.Validation(nameof(Description), "Description is required and cannot exceed 1,000 characters."));
        Description = description.Trim();
        DueAt = dueAt?.ToUniversalTime();
        MarkUpdated();
        return Result.Success();
    }

    public Result Reassign(Guid assignedDoctorId)
    {
        if (Status is CareActionItemStatus.Completed or CareActionItemStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed action item cannot be reassigned."));
        if (assignedDoctorId == Guid.Empty)
            return Result.Failure(Error.Validation(nameof(AssignedDoctorId), "An assigned clinician is required."));
        AssignedDoctorId = assignedDoctorId;
        MarkUpdated();
        return Result.Success();
    }
}

public enum CareConferenceActorRole
{
    Doctor,
    Patient
}

public enum CareActionItemStatus
{
    Open,
    InProgress,
    Completed,
    Cancelled
}
