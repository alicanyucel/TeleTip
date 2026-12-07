using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class MedicationAdherenceEntryTests
{
    [Fact]
    public void Create_ValidInput_NormalizesNotesAndUtcTimes()
    {
        var scheduledAt = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(-2), DateTimeKind.Unspecified);
        var recordedAt = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(-1), DateTimeKind.Unspecified);

        var result = MedicationAdherenceEntry.Create(Guid.NewGuid(), Guid.NewGuid(),
            MedicationAdherenceStatus.Delayed, scheduledAt, recordedAt, "  Took after meal  ");

        result.IsSuccess.Should().BeTrue();
        result.Value.Status.Should().Be(MedicationAdherenceStatus.Delayed);
        result.Value.Notes.Should().Be("Took after meal");
        result.Value.ScheduledAtUtc.Kind.Should().Be(DateTimeKind.Utc);
        result.Value.RecordedAtUtc!.Value.Kind.Should().Be(DateTimeKind.Utc);
    }

    [Fact]
    public void Create_MissingRecordedTime_Fails()
    {
        var result = MedicationAdherenceEntry.Create(Guid.NewGuid(), Guid.NewGuid(),
            MedicationAdherenceStatus.Taken, DateTime.UtcNow, null, null);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Create_InvalidStatus_Fails()
    {
        var result = MedicationAdherenceEntry.Create(Guid.NewGuid(), Guid.NewGuid(),
            (MedicationAdherenceStatus)99, DateTime.UtcNow, DateTime.UtcNow, null);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Update_ValidInput_ReplacesStatusAndMarksEntryUpdated()
    {
        var entry = MedicationAdherenceEntry.Create(Guid.NewGuid(), Guid.NewGuid(),
            MedicationAdherenceStatus.Skipped, DateTime.UtcNow.AddHours(-1), DateTime.UtcNow, null).Value;

        var result = entry.Update(MedicationAdherenceStatus.Taken, DateTime.UtcNow.AddHours(-1), DateTime.UtcNow, "confirmed");

        result.IsSuccess.Should().BeTrue();
        entry.Status.Should().Be(MedicationAdherenceStatus.Taken);
        entry.Notes.Should().Be("confirmed");
        entry.UpdatedAt.Should().NotBeNull();
    }
}
