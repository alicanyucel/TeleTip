using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientCarePlanReview : Entity
{
    private PatientCarePlanReview() { }

    public Guid CarePlanId { get; private set; }
    public Guid ReviewedByDoctorId { get; private set; }
    public DateTime ReviewedAtUtc { get; private set; }
    public DateTime? NextReviewAtUtc { get; private set; }
    public string Notes { get; private set; } = string.Empty;

    public static Result<PatientCarePlanReview> Create(Guid carePlanId, Guid doctorId, DateTime reviewedAtUtc,
        DateTime? nextReviewAtUtc, string notes)
    {
        if (carePlanId == Guid.Empty || doctorId == Guid.Empty)
            return Result.Failure<PatientCarePlanReview>(Error.Validation("CarePlan", "Care plan and reviewing clinician are required."));
        if (reviewedAtUtc == default || reviewedAtUtc > DateTime.UtcNow.AddMinutes(5) ||
            (nextReviewAtUtc is not null && nextReviewAtUtc <= reviewedAtUtc))
            return Result.Failure<PatientCarePlanReview>(Error.Validation(nameof(ReviewedAtUtc), "Review dates are invalid."));
        if (string.IsNullOrWhiteSpace(notes) || notes.Trim().Length > 4000)
            return Result.Failure<PatientCarePlanReview>(Error.Validation(nameof(Notes), "Review notes must contain between 1 and 4000 characters."));
        return Result.Success(new PatientCarePlanReview
        {
            CarePlanId = carePlanId,
            ReviewedByDoctorId = doctorId,
            ReviewedAtUtc = DateTime.SpecifyKind(reviewedAtUtc, DateTimeKind.Utc),
            NextReviewAtUtc = nextReviewAtUtc is null ? null : DateTime.SpecifyKind(nextReviewAtUtc.Value, DateTimeKind.Utc),
            Notes = notes.Trim()
        });
    }
}
