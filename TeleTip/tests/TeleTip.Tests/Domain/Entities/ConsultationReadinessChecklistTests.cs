using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class ConsultationReadinessChecklistTests
{
    [Fact]
    public void Create_AllChecksConfirmed_IsCompleteAndVersioned()
    {
        var result = ConsultationReadinessChecklist.Create(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), true, true, true, true, true, true, DateTime.UtcNow);

        result.IsSuccess.Should().BeTrue();
        result.Value.IsComplete.Should().BeTrue();
        result.Value.ChecklistVersion.Should().Be(1);
    }

    [Fact]
    public void Create_AnyCheckNotConfirmed_IsNotComplete()
    {
        var result = ConsultationReadinessChecklist.Create(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), true, true, true, true, false, true, DateTime.UtcNow);

        result.IsSuccess.Should().BeTrue();
        result.Value.IsComplete.Should().BeFalse();
    }

    [Fact]
    public void Create_EmptyConsultationId_ShouldFail()
    {
        var result = ConsultationReadinessChecklist.Create(
            Guid.Empty, Guid.NewGuid(), Guid.NewGuid(), true, true, true, true, true, true, DateTime.UtcNow);

        result.IsFailure.Should().BeTrue();
    }
}
