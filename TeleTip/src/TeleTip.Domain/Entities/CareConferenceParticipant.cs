using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class CareConferenceParticipant : Entity
{
    private CareConferenceParticipant() { }

    public Guid ConferenceId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid DoctorId { get; private set; }
    public Guid InvitedByDoctorId { get; private set; }
    public CareConferenceParticipantStatus Status { get; private set; }
    public DateTime InvitedAtUtc { get; private set; }
    public DateTime? AcceptedAtUtc { get; private set; }

    public static Result<CareConferenceParticipant> Invite(
        Guid conferenceId,
        Guid patientId,
        Guid doctorId,
        Guid invitedByDoctorId,
        DateTime invitedAtUtc)
    {
        if (conferenceId == Guid.Empty || patientId == Guid.Empty || doctorId == Guid.Empty || invitedByDoctorId == Guid.Empty)
            return Result.Failure<CareConferenceParticipant>(Error.Validation("Participant", "Conference, patient and doctors are required."));
        if (doctorId == invitedByDoctorId)
            return Result.Failure<CareConferenceParticipant>(Error.Validation(nameof(DoctorId), "The conference creator is already a participant."));

        return Result.Success(new CareConferenceParticipant
        {
            ConferenceId = conferenceId,
            PatientId = patientId,
            DoctorId = doctorId,
            InvitedByDoctorId = invitedByDoctorId,
            Status = CareConferenceParticipantStatus.Invited,
            InvitedAtUtc = invitedAtUtc
        });
    }

    public Result Reinvite(Guid invitedByDoctorId, DateTime invitedAtUtc)
    {
        if (Status != CareConferenceParticipantStatus.Revoked || invitedByDoctorId == Guid.Empty)
            return Result.Failure(Error.Validation(nameof(Status), "Only a revoked participant can be invited again."));

        InvitedByDoctorId = invitedByDoctorId;
        InvitedAtUtc = invitedAtUtc;
        AcceptedAtUtc = null;
        Status = CareConferenceParticipantStatus.Invited;
        MarkUpdated();
        return Result.Success();
    }

    public Result Accept(Guid doctorId, DateTime acceptedAtUtc)
    {
        if (doctorId != DoctorId)
            return Result.Failure(Error.Unauthorized());
        if (Status != CareConferenceParticipantStatus.Invited)
            return Result.Failure(Error.Validation(nameof(Status), "Only an active invitation can be accepted."));

        Status = CareConferenceParticipantStatus.Accepted;
        AcceptedAtUtc = acceptedAtUtc;
        MarkUpdated();
        return Result.Success();
    }

    public void Revoke()
    {
        if (Status == CareConferenceParticipantStatus.Revoked)
            return;
        Status = CareConferenceParticipantStatus.Revoked;
        MarkUpdated();
    }
}

public enum CareConferenceParticipantStatus
{
    Invited,
    Accepted,
    Revoked
}
