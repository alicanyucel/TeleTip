using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class ConsultationWaitlistEntryTests
{
    [Fact]
    public void OfferSlot_WithinAvailabilityAndAcceptBeforeExpiry_CreatesAcceptedState()
    {
        var now = DateTime.UtcNow;
        var entry = ConsultationWaitlistEntry.Create(
            Guid.NewGuid(), Guid.NewGuid(), now.AddDays(1), now.AddDays(3)).Value;

        var offer = entry.OfferSlot(now.AddDays(2), now);
        var accepted = entry.AcceptOffer(now.AddHours(1));

        offer.IsSuccess.Should().BeTrue();
        accepted.IsSuccess.Should().BeTrue();
        entry.Status.Should().Be(WaitlistEntryStatus.Accepted);
        entry.OfferedScheduledAtUtc.Should().Be(now.AddDays(2));
    }

    [Fact]
    public void OfferSlot_OutsideAvailability_ShouldFailWithoutChangingState()
    {
        var now = DateTime.UtcNow;
        var entry = ConsultationWaitlistEntry.Create(
            Guid.NewGuid(), Guid.NewGuid(), now.AddDays(1), now.AddDays(3)).Value;

        var result = entry.OfferSlot(now.AddDays(4), now);

        result.IsFailure.Should().BeTrue();
        entry.Status.Should().Be(WaitlistEntryStatus.Waiting);
    }

    [Fact]
    public void AcceptOffer_AfterExpiry_ShouldFail()
    {
        var now = DateTime.UtcNow;
        var entry = ConsultationWaitlistEntry.Create(
            Guid.NewGuid(), Guid.NewGuid(), now.AddDays(1), now.AddDays(3)).Value;
        entry.OfferSlot(now.AddDays(2), now);

        var result = entry.AcceptOffer(now.AddHours(25));

        result.IsFailure.Should().BeTrue();
        entry.Status.Should().Be(WaitlistEntryStatus.Offered);
    }
}
