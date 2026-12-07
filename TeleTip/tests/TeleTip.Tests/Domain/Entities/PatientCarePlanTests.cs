using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientCarePlanTests
{
    [Fact]
    public void Create_ValidInput_NormalizesTextAndStartsAsDraft()
    {
        var startsAt = DateTime.SpecifyKind(DateTime.UtcNow.AddMinutes(-1), DateTimeKind.Unspecified);
        var reviewAt = startsAt.AddDays(30);

        var result = PatientCarePlan.Create(Guid.NewGuid(), Guid.NewGuid(), "  Recovery plan  ", "  Follow-up  ", startsAt, reviewAt);

        result.IsSuccess.Should().BeTrue();
        result.Value.Title.Should().Be("Recovery plan");
        result.Value.Summary.Should().Be("Follow-up");
        result.Value.Status.Should().Be(PatientCarePlanStatus.Draft);
        result.Value.StartsAtUtc.Kind.Should().Be(DateTimeKind.Utc);
        result.Value.TargetReviewAtUtc!.Value.Kind.Should().Be(DateTimeKind.Utc);
    }

    [Fact]
    public void Create_ReviewBeforeStart_Fails()
    {
        var startsAt = DateTime.UtcNow.AddDays(5);

        var result = PatientCarePlan.Create(Guid.NewGuid(), Guid.NewGuid(), "Plan", null, startsAt, startsAt.AddDays(-1));

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void SetStatus_EnforcesAllowedTransitions()
    {
        var plan = CreatePlan();

        plan.SetStatus(PatientCarePlanStatus.Completed).IsFailure.Should().BeTrue();
        plan.SetStatus(PatientCarePlanStatus.Active).IsSuccess.Should().BeTrue();
        plan.SetStatus(PatientCarePlanStatus.Paused).IsSuccess.Should().BeTrue();
        plan.SetStatus(PatientCarePlanStatus.Active).IsSuccess.Should().BeTrue();
        plan.SetStatus(PatientCarePlanStatus.Completed).IsSuccess.Should().BeTrue();
        plan.SetStatus(PatientCarePlanStatus.Paused).IsFailure.Should().BeTrue();
    }

    [Fact]
    public void MarkReviewed_ActivePlan_UpdatesReviewDateAndNextReview()
    {
        var plan = CreatePlan();
        plan.SetStatus(PatientCarePlanStatus.Active);
        var reviewedAt = DateTime.UtcNow;
        var nextReviewAt = reviewedAt.AddDays(14);

        var result = plan.MarkReviewed(reviewedAt, nextReviewAt);

        result.IsSuccess.Should().BeTrue();
        plan.LastReviewedAtUtc.Should().Be(reviewedAt);
        plan.TargetReviewAtUtc.Should().Be(nextReviewAt);
    }

    [Fact]
    public void MarkReviewed_DraftPlan_Fails()
    {
        var plan = CreatePlan();

        var result = plan.MarkReviewed(DateTime.UtcNow, null);

        result.IsFailure.Should().BeTrue();
    }

    private static PatientCarePlan CreatePlan() =>
        PatientCarePlan.Create(Guid.NewGuid(), Guid.NewGuid(), "Plan", null, DateTime.UtcNow, null).Value;
}
