using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientCarePlanGoal : Entity
{
    private PatientCarePlanGoal() { }

    public Guid CarePlanId { get; private set; }
    public string Title { get; private set; } = string.Empty;
    public string? Description { get; private set; }
    public DateTime? DueAtUtc { get; private set; }
    public int ProgressPercent { get; private set; }
    public PatientCarePlanGoalStatus Status { get; private set; }

    public static Result<PatientCarePlanGoal> Create(Guid carePlanId, string title, string? description, DateTime? dueAtUtc)
    {
        var error = Validate(carePlanId, title, description);
        if (error is not null)
            return Result.Failure<PatientCarePlanGoal>(error);
        return Result.Success(new PatientCarePlanGoal
        {
            CarePlanId = carePlanId,
            Title = title.Trim(),
            Description = Normalize(description),
            DueAtUtc = dueAtUtc is null ? null : DateTime.SpecifyKind(dueAtUtc.Value, DateTimeKind.Utc),
            Status = PatientCarePlanGoalStatus.NotStarted
        });
    }

    public Result Update(string title, string? description, DateTime? dueAtUtc)
    {
        if (Status == PatientCarePlanGoalStatus.Completed)
            return Result.Failure(Error.Validation(nameof(Status), "A completed goal cannot be edited."));
        var error = Validate(CarePlanId, title, description);
        if (error is not null)
            return Result.Failure(error);
        Title = title.Trim();
        Description = Normalize(description);
        DueAtUtc = dueAtUtc is null ? null : DateTime.SpecifyKind(dueAtUtc.Value, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    public Result SetProgress(int progressPercent)
    {
        if (progressPercent is < 0 or > 100)
            return Result.Failure(Error.Validation(nameof(ProgressPercent), "Progress must be between 0 and 100."));
        if (Status == PatientCarePlanGoalStatus.Completed && progressPercent < 100)
            return Result.Failure(Error.Validation(nameof(Status), "A completed goal cannot be reopened."));
        ProgressPercent = progressPercent;
        Status = progressPercent == 100
            ? PatientCarePlanGoalStatus.Completed
            : progressPercent == 0 ? PatientCarePlanGoalStatus.NotStarted : PatientCarePlanGoalStatus.InProgress;
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid carePlanId, string title, string? description)
    {
        if (carePlanId == Guid.Empty)
            return Error.Validation(nameof(CarePlanId), "Care plan is required.");
        if (string.IsNullOrWhiteSpace(title) || title.Trim().Length > 160)
            return Error.Validation(nameof(Title), "Goal title must contain between 1 and 160 characters.");
        if (description?.Length > 2000)
            return Error.Validation(nameof(Description), "Goal description cannot exceed 2000 characters.");
        return null;
    }

    private static string? Normalize(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public enum PatientCarePlanGoalStatus
{
    NotStarted,
    InProgress,
    Completed
}
