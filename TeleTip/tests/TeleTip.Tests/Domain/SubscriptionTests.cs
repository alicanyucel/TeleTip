using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain;

public sealed class SubscriptionTests
{
    [Theory]
    [InlineData(1)]
    [InlineData(3)]
    [InlineData(6)]
    [InlineData(12)]
    public void PlanSupportsSupportedDurations(int durationMonths)
    {
        var plan = SubscriptionPlan.Create("TEST", "Test plan", "Test subscription", 299m, durationMonths);

        plan.DurationMonths.Should().Be(durationMonths);
        plan.Currency.Should().Be("TRY");
    }

    [Fact]
    public void ActivateSetsOneYearEndForYearlySubscription()
    {
        var plan = SubscriptionPlan.Create("YEARLY", "Yıllık", "Yıllık abonelik", 4999m, 12);
        var subscription = Subscription.Create(Guid.NewGuid(), plan);
        var startedAt = new DateTime(2026, 12, 4, 12, 0, 0, DateTimeKind.Utc);

        subscription.Activate("conversation-1", "payment-1", startedAt);

        subscription.Status.Should().Be(SubscriptionStatus.Active);
        subscription.EndsAtUtc.Should().Be(startedAt.AddYears(1));
        subscription.IsActive(startedAt.AddMonths(11)).Should().BeTrue();
        subscription.IsActive(startedAt.AddYears(1)).Should().BeFalse();
    }

    [Fact]
    public void UnsupportedDurationIsRejected()
    {
        var action = () => SubscriptionPlan.Create("TEST", "Test", "Test", 299m, 2);

        action.Should().Throw<ArgumentOutOfRangeException>();
    }
}
