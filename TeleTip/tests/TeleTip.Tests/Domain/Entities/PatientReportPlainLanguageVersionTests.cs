using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class PatientReportPlainLanguageVersionTests
{
    private static readonly string SourceHash = new('A', 64);

    [Fact]
    public void Approve_MatchingCurrentSource_MakesDraftPatientVisible()
    {
        var authorId = Guid.NewGuid();
        var version = CreateVersion(authorId);

        var result = version.Approve(authorId, SourceHash, DateTime.UtcNow);

        result.IsSuccess.Should().BeTrue();
        version.Status.Should().Be(PatientReportExplanationStatus.Approved);
        version.ApprovedByDoctorId.Should().Be(authorId);
        version.ApprovedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public void Approve_ChangedSource_LeavesDraftUnapproved()
    {
        var version = CreateVersion(Guid.NewGuid());

        var result = version.Approve(version.AuthorDoctorId, new string('B', 64), DateTime.UtcNow);

        result.IsFailure.Should().BeTrue();
        version.Status.Should().Be(PatientReportExplanationStatus.Draft);
        version.ApprovedAtUtc.Should().BeNull();
    }

    [Fact]
    public void Regenerate_RevokesPreviousApproval()
    {
        var version = CreateVersion(Guid.NewGuid());
        version.Approve(version.AuthorDoctorId, SourceHash, DateTime.UtcNow).IsSuccess.Should().BeTrue();

        var result = version.Regenerate(Guid.NewGuid(), new string('B', 64),
            "Updated plain-language draft", DateTime.UtcNow);

        result.IsSuccess.Should().BeTrue();
        version.Status.Should().Be(PatientReportExplanationStatus.Draft);
        version.ApprovedAtUtc.Should().BeNull();
        version.ApprovedByDoctorId.Should().BeNull();
        version.PlainLanguageText.Should().Be("Updated plain-language draft");
    }

    private static PatientReportPlainLanguageVersion CreateVersion(Guid authorId) =>
        PatientReportPlainLanguageVersion.Create(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), authorId,
            SourceHash, "Patient-friendly explanation", DateTime.UtcNow).Value;
}
