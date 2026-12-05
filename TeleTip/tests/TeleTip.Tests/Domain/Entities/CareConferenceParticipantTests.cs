using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class CareConferenceParticipantTests
{
    [Fact]
    public void Invite_InvitedDoctorAccepts_TransitionsToAccepted()
    {
        var invitedDoctorId = Guid.NewGuid();
        var result = CareConferenceParticipant.Invite(
            Guid.NewGuid(), Guid.NewGuid(), invitedDoctorId, Guid.NewGuid(), DateTime.UtcNow);

        var accepted = result.Value.Accept(invitedDoctorId, DateTime.UtcNow.AddMinutes(1));

        result.IsSuccess.Should().BeTrue();
        accepted.IsSuccess.Should().BeTrue();
        result.Value.Status.Should().Be(CareConferenceParticipantStatus.Accepted);
        result.Value.AcceptedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public void Reinvite_ActiveInvitation_ShouldFail()
    {
        var participant = CareConferenceParticipant.Invite(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), DateTime.UtcNow).Value;

        var result = participant.Reinvite(Guid.NewGuid(), DateTime.UtcNow.AddMinutes(1));

        result.IsFailure.Should().BeTrue();
        participant.Status.Should().Be(CareConferenceParticipantStatus.Invited);
    }

    [Fact]
    public void Invite_OtherDoctorCannotAcceptInvitation()
    {
        var result = CareConferenceParticipant.Invite(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), DateTime.UtcNow);

        var accepted = result.Value.Accept(Guid.NewGuid(), DateTime.UtcNow);

        accepted.IsFailure.Should().BeTrue();
        result.Value.Status.Should().Be(CareConferenceParticipantStatus.Invited);
    }

    [Fact]
    public void Revoke_ThenReinvite_RequiresDoctorToAcceptAgain()
    {
        var invitedDoctorId = Guid.NewGuid();
        var participant = CareConferenceParticipant.Invite(
            Guid.NewGuid(), Guid.NewGuid(), invitedDoctorId, Guid.NewGuid(), DateTime.UtcNow).Value;
        participant.Accept(invitedDoctorId, DateTime.UtcNow.AddMinutes(1));
        participant.Revoke();

        var reinvited = participant.Reinvite(Guid.NewGuid(), DateTime.UtcNow.AddMinutes(2));

        reinvited.IsSuccess.Should().BeTrue();
        participant.Status.Should().Be(CareConferenceParticipantStatus.Invited);
        participant.AcceptedAtUtc.Should().BeNull();
    }

    [Fact]
    public void Revoke_ClosesParticipantAccessState()
    {
        var result = CareConferenceParticipant.Invite(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), DateTime.UtcNow).Value;

        result.Revoke();

        result.Status.Should().Be(CareConferenceParticipantStatus.Revoked);
        result.Accept(Guid.NewGuid(), DateTime.UtcNow).IsFailure.Should().BeTrue();
    }
}
