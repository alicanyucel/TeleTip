using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class ConsultationWorkflowTests
{
    [Fact]
    public void ConfirmPatient_OnlyScheduledConsultationCanBeConfirmed()
    {
        var consultation = CreateConsultation();
        var confirmedAt = DateTime.UtcNow;

        var result = consultation.ConfirmPatient(confirmedAt);

        result.IsSuccess.Should().BeTrue();
        consultation.PatientConfirmedAtUtc.Should().Be(confirmedAt);
        consultation.ConfirmPatient(confirmedAt.AddMinutes(1)).IsSuccess.Should().BeTrue();
        consultation.PatientConfirmedAtUtc.Should().Be(confirmedAt);
    }

    [Fact]
    public void StartSafely_TransitionsScheduledConsultationToInProgress()
    {
        var consultation = CreateConsultation();

        var result = consultation.StartSafely(DateTime.UtcNow);

        result.IsSuccess.Should().BeTrue();
        consultation.Status.Should().Be(ConsultationStatus.InProgress);
        consultation.StartedAt.Should().NotBeNull();
        consultation.StartSafely(DateTime.UtcNow).IsFailure.Should().BeTrue();
    }

    [Fact]
    public void CompleteSafely_RequiresInProgressAndStoresNotes()
    {
        var consultation = CreateConsultation();
        var endedAt = DateTime.UtcNow;

        consultation.CompleteSafely(endedAt, "  Follow-up needed  ").IsFailure.Should().BeTrue();
        consultation.StartSafely(endedAt.AddMinutes(-20)).IsSuccess.Should().BeTrue();
        var result = consultation.CompleteSafely(endedAt, "  Follow-up needed  ");

        result.IsSuccess.Should().BeTrue();
        consultation.Status.Should().Be(ConsultationStatus.Completed);
        consultation.Notes.Should().Be("Follow-up needed");
        consultation.EndedAt.Should().Be(endedAt);
    }

    [Fact]
    public void CancelSafely_StoresReasonAndRejectsClosedConsultations()
    {
        var consultation = CreateConsultation();

        var result = consultation.CancelSafely("  Patient requested  ");

        result.IsSuccess.Should().BeTrue();
        consultation.Status.Should().Be(ConsultationStatus.Cancelled);
        consultation.CancellationReason.Should().Be("Patient requested");
        consultation.CancelSafely(null).IsFailure.Should().BeTrue();
    }

    private static TelemedicineConsultation CreateConsultation() =>
        TelemedicineConsultation.Create(Guid.NewGuid(), Guid.NewGuid(), DateTime.UtcNow.AddDays(1)).Value;
}
