using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientConsultationAgendaItemTests
{
    [Fact]
    public void Create_TrimsPatientTextAndStartsOpen()
    {
        var result = PatientConsultationAgendaItem.Create(Guid.NewGuid(), Guid.NewGuid(), "  Ask about sleep  ",
            PatientConsultationAgendaCategory.Question, PatientConsultationAgendaPriority.Important);

        result.IsSuccess.Should().BeTrue();
        result.Value.Text.Should().Be("Ask about sleep");
        result.Value.Status.Should().Be(PatientConsultationAgendaStatus.Open);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Create_RejectsEmptyText(string text)
    {
        var result = PatientConsultationAgendaItem.Create(Guid.NewGuid(), Guid.NewGuid(), text,
            PatientConsultationAgendaCategory.Question, PatientConsultationAgendaPriority.Standard);

        result.IsFailure.Should().BeTrue();
        result.Error.Code.Should().StartWith("Validation.");
    }

    [Fact]
    public void Review_RecordsOutcomeAndPreventsFurtherChanges()
    {
        var item = PatientConsultationAgendaItem.Create(Guid.NewGuid(), Guid.NewGuid(), "Review symptom pattern",
            PatientConsultationAgendaCategory.Symptom, PatientConsultationAgendaPriority.Standard).Value;

        var reviewedAt = DateTime.UtcNow;
        var result = item.Review(PatientConsultationAgendaStatus.FollowUpNeeded, "Schedule a check-in", reviewedAt);
        var updateResult = item.Update("Changed after review", PatientConsultationAgendaCategory.Question,
            PatientConsultationAgendaPriority.Important);

        result.IsSuccess.Should().BeTrue();
        item.Status.Should().Be(PatientConsultationAgendaStatus.FollowUpNeeded);
        item.ClinicianNote.Should().Be("Schedule a check-in");
        item.ReviewedAtUtc.Should().Be(reviewedAt);
        updateResult.IsFailure.Should().BeTrue();
        item.Text.Should().Be("Review symptom pattern");
    }
}
