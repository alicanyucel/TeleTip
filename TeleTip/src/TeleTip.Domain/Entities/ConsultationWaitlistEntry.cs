using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class ConsultationWaitlistEntry : Entity
{
    private ConsultationWaitlistEntry() { }

    public Guid PatientId { get; private set; }
    public Guid DoctorId { get; private set; }
    public DateTime AvailableFromUtc { get; private set; }
    public DateTime AvailableUntilUtc { get; private set; }
    public WaitlistEntryStatus Status { get; private set; }
    public DateTime? OfferedScheduledAtUtc { get; private set; }
    public DateTime? OfferExpiresAtUtc { get; private set; }

    public static Result<ConsultationWaitlistEntry> Create(
        Guid patientId,
        Guid doctorId,
        DateTime availableFromUtc,
        DateTime availableUntilUtc)
    {
        if (patientId == Guid.Empty)
            return Result.Failure<ConsultationWaitlistEntry>(Error.Validation(nameof(PatientId), "Patient is required."));
        if (doctorId == Guid.Empty)
            return Result.Failure<ConsultationWaitlistEntry>(Error.Validation(nameof(DoctorId), "Doctor is required."));
        if (availableFromUtc <= DateTime.UtcNow || availableUntilUtc <= availableFromUtc)
            return Result.Failure<ConsultationWaitlistEntry>(Error.Validation(nameof(AvailableFromUtc), "The availability window must be in the future and end after it starts."));

        return Result.Success(new ConsultationWaitlistEntry
        {
            PatientId = patientId,
            DoctorId = doctorId,
            AvailableFromUtc = availableFromUtc,
            AvailableUntilUtc = availableUntilUtc,
            Status = WaitlistEntryStatus.Waiting
        });
    }

    public Result OfferSlot(DateTime scheduledAtUtc, DateTime nowUtc)
    {
        if (Status == WaitlistEntryStatus.Offered && OfferExpiresAtUtc is DateTime expiresAt && expiresAt <= nowUtc)
            Status = WaitlistEntryStatus.Waiting;
        if (Status != WaitlistEntryStatus.Waiting)
            return Result.Failure(Error.Validation(nameof(Status), "Only a waiting entry can receive an offer."));
        if (scheduledAtUtc < AvailableFromUtc || scheduledAtUtc > AvailableUntilUtc || scheduledAtUtc <= nowUtc)
            return Result.Failure(Error.Validation(nameof(OfferedScheduledAtUtc), "The offered time must be in the patient's future availability window."));

        OfferedScheduledAtUtc = scheduledAtUtc;
        OfferExpiresAtUtc = nowUtc.AddHours(24);
        Status = WaitlistEntryStatus.Offered;
        MarkUpdated();
        return Result.Success();
    }

    public Result AcceptOffer(DateTime nowUtc)
    {
        if (Status != WaitlistEntryStatus.Offered || OfferedScheduledAtUtc is not DateTime scheduledAt ||
            scheduledAt <= nowUtc || OfferExpiresAtUtc is not DateTime expiresAt || expiresAt <= nowUtc)
            return Result.Failure(Error.Validation(nameof(Status), "There is no active waitlist offer to accept."));

        Status = WaitlistEntryStatus.Accepted;
        MarkUpdated();
        return Result.Success();
    }

    public Result Cancel()
    {
        if (Status is WaitlistEntryStatus.Accepted or WaitlistEntryStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "This waitlist entry can no longer be cancelled."));

        Status = WaitlistEntryStatus.Cancelled;
        MarkUpdated();
        return Result.Success();
    }
}

public enum WaitlistEntryStatus
{
    Waiting,
    Offered,
    Accepted,
    Cancelled
}
