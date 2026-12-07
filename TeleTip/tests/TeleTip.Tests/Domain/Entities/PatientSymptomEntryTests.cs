using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientSymptomEntryTests
{
    [Fact]
    public void Create_ValidInput_NormalizesTextAndUsesUtcTimestamp()
    {
        var reportedAt = DateTime.SpecifyKind(DateTime.UtcNow.AddMinutes(-5), DateTimeKind.Unspecified);

        var result = PatientSymptomEntry.Create(Guid.NewGuid(), "  Baş ağrısı  ", 4, "  Hafif başladı  ", reportedAt);

        result.IsSuccess.Should().BeTrue();
        result.Value.Symptom.Should().Be("Baş ağrısı");
        result.Value.Severity.Should().Be(4);
        result.Value.Notes.Should().Be("Hafif başladı");
        result.Value.ReportedAtUtc.Kind.Should().Be(DateTimeKind.Utc);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(11)]
    public void Create_SeverityOutsideRange_Fails(int severity)
    {
        var result = PatientSymptomEntry.Create(Guid.NewGuid(), "Baş ağrısı", severity, null, DateTime.UtcNow);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Create_FutureTimestamp_Fails()
    {
        var result = PatientSymptomEntry.Create(Guid.NewGuid(), "Baş ağrısı", 4, null, DateTime.UtcNow.AddHours(1));

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Update_ValidInput_ChangesEntryAndMarksItUpdated()
    {
        var entry = PatientSymptomEntry.Create(Guid.NewGuid(), "Yorgunluk", 2, null, DateTime.UtcNow.AddHours(-1)).Value;
        var updatedAt = DateTime.UtcNow;

        var result = entry.Update("  Öksürük ", 6, " Gece arttı ", updatedAt);

        result.IsSuccess.Should().BeTrue();
        entry.Symptom.Should().Be("Öksürük");
        entry.Severity.Should().Be(6);
        entry.Notes.Should().Be("Gece arttı");
        entry.UpdatedAt.Should().NotBeNull();
    }
}
