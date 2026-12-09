using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientSymptomEpisodeProfileTests
{
    [Fact]
    public void Create_ValidInput_NormalizesDetailsAndUsesUtcOnset()
    {
        var onsetAt = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(-2), DateTimeKind.Unspecified);

        var result = PatientSymptomEpisodeProfile.Create(Guid.NewGuid(), Guid.NewGuid(), onsetAt,
            45, "  Left shoulder  ", "  Movement  ", "  Rest  ", "  Mild nausea  ",
            SymptomActivityImpact.Moderate);

        result.IsSuccess.Should().BeTrue();
        result.Value.OnsetAtUtc!.Value.Kind.Should().Be(DateTimeKind.Utc);
        result.Value.OnsetAtUtc.Value.Ticks.Should().Be(onsetAt.Ticks);
        result.Value.DurationMinutes.Should().Be(45);
        result.Value.BodyLocation.Should().Be("Left shoulder");
        result.Value.PatientReportedTrigger.Should().Be("Movement");
        result.Value.PatientReportedRelief.Should().Be("Rest");
        result.Value.AssociatedSymptoms.Should().Be("Mild nausea");
        result.Value.ActivityImpact.Should().Be(SymptomActivityImpact.Moderate);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(10081)]
    public void Create_DurationOutsideSevenDays_Fails(int durationMinutes)
    {
        var result = PatientSymptomEpisodeProfile.Create(Guid.NewGuid(), Guid.NewGuid(), null,
            durationMinutes, null, null, null, null, SymptomActivityImpact.None);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Update_InvalidImpact_DoesNotChangeExistingProfile()
    {
        var profile = PatientSymptomEpisodeProfile.Create(Guid.NewGuid(), Guid.NewGuid(), null,
            20, "Head", null, null, null, SymptomActivityImpact.Mild).Value;

        var result = profile.Update(null, 30, "Neck", null, null, null, (SymptomActivityImpact)99);

        result.IsFailure.Should().BeTrue();
        profile.DurationMinutes.Should().Be(20);
        profile.BodyLocation.Should().Be("Head");
    }
}
