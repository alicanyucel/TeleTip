using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed class TelemedicineConsultation : Entity
    {
        private TelemedicineConsultation() { }

        public Guid PatientId { get; private set; }
        public Guid DoctorId { get; private set; }
        public DateTime ScheduledAt { get; private set; }
        public DateTime? StartedAt { get; private set; }
        public DateTime? EndedAt { get; private set; }
        public ConsultationStatus Status { get; private set; }
        public string? Notes { get; private set; }
        public string? CancellationReason { get; private set; }
        public DateTime? PatientConfirmedAtUtc { get; private set; }
        public DateTime? DoctorConfirmedAtUtc { get; private set; }
        public DateTime? ReminderSentForScheduledAtUtc { get; private set; }

        public static Result<TelemedicineConsultation> Create(
            Guid patientId,
            Guid doctorId,
            DateTime scheduledAt)
        {
            if (patientId == Guid.Empty)
                return Result.Failure<TelemedicineConsultation>(Error.Validation(nameof(PatientId), "Patient is required."));

            if (doctorId == Guid.Empty)
                return Result.Failure<TelemedicineConsultation>(Error.Validation(nameof(DoctorId), "Doctor is required."));

            return Result.Success(new TelemedicineConsultation
            {
                PatientId = patientId,
                DoctorId = doctorId,
                ScheduledAt = scheduledAt,
                Status = ConsultationStatus.Scheduled
            });
        }

        public Result Reschedule(DateTime scheduledAt)
        {
            if (Status != ConsultationStatus.Scheduled)
                return Result.Failure(Error.Validation(nameof(Status), "Only scheduled consultations can be rescheduled."));

            ScheduledAt = scheduledAt;
            ReminderSentForScheduledAtUtc = null;
            MarkUpdated();
            return Result.Success();
        }

        public void Start()
        {
            StartedAt = DateTime.UtcNow;
            Status = ConsultationStatus.InProgress;
            MarkUpdated();
        }

        public void Complete(string? notes = null)
        {
            EndedAt = DateTime.UtcNow;
            Notes = notes;
            Status = ConsultationStatus.Completed;
            MarkUpdated();
        }

        public void Cancel()
        {
            Status = ConsultationStatus.Cancelled;
            MarkUpdated();
        }

        public Result ConfirmPatient(DateTime confirmedAtUtc)
        {
            if (Status != ConsultationStatus.Scheduled)
                return Result.Failure(Error.Validation(nameof(Status), "Only scheduled consultations can be confirmed."));
            if (confirmedAtUtc == default || confirmedAtUtc > DateTime.UtcNow.AddMinutes(5))
                return Result.Failure(Error.Validation(nameof(confirmedAtUtc), "Confirmation time is invalid."));
            if (PatientConfirmedAtUtc.HasValue)
                return Result.Success();
            PatientConfirmedAtUtc = DateTime.SpecifyKind(confirmedAtUtc, DateTimeKind.Utc);
            MarkUpdated();
            return Result.Success();
        }

        public Result ConfirmDoctor(DateTime confirmedAtUtc)
        {
            if (Status != ConsultationStatus.Scheduled)
                return Result.Failure(Error.Validation(nameof(Status), "Only scheduled consultations can be confirmed."));
            if (confirmedAtUtc == default || confirmedAtUtc > DateTime.UtcNow.AddMinutes(5))
                return Result.Failure(Error.Validation(nameof(confirmedAtUtc), "Confirmation time is invalid."));
            if (DoctorConfirmedAtUtc.HasValue)
                return Result.Success();
            DoctorConfirmedAtUtc = DateTime.SpecifyKind(confirmedAtUtc, DateTimeKind.Utc);
            MarkUpdated();
            return Result.Success();
        }

        public Result StartSafely(DateTime startedAtUtc)
        {
            if (Status != ConsultationStatus.Scheduled)
                return Result.Failure(Error.Validation(nameof(Status), "Only scheduled consultations can start."));
            if (startedAtUtc == default || startedAtUtc > DateTime.UtcNow.AddMinutes(5))
                return Result.Failure(Error.Validation(nameof(startedAtUtc), "Start time is invalid."));
            StartedAt = DateTime.SpecifyKind(startedAtUtc, DateTimeKind.Utc);
            Status = ConsultationStatus.InProgress;
            MarkUpdated();
            return Result.Success();
        }

        public Result CompleteSafely(DateTime endedAtUtc, string? notes)
        {
            if (Status != ConsultationStatus.InProgress)
                return Result.Failure(Error.Validation(nameof(Status), "Only in-progress consultations can be completed."));
            if (endedAtUtc == default || endedAtUtc > DateTime.UtcNow.AddMinutes(5) || notes?.Length > 4000)
                return Result.Failure(Error.Validation(nameof(Notes), "Completion time or notes are invalid."));
            EndedAt = DateTime.SpecifyKind(endedAtUtc, DateTimeKind.Utc);
            Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
            Status = ConsultationStatus.Completed;
            MarkUpdated();
            return Result.Success();
        }

        public Result CancelSafely(string? reason)
        {
            if (Status is not (ConsultationStatus.Scheduled or ConsultationStatus.InProgress))
                return Result.Failure(Error.Validation(nameof(Status), "Only open consultations can be cancelled."));
            if (reason?.Length > 500)
                return Result.Failure(Error.Validation(nameof(CancellationReason), "Cancellation reason cannot exceed 500 characters."));
            CancellationReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
            Status = ConsultationStatus.Cancelled;
            EndedAt = DateTime.UtcNow;
            MarkUpdated();
            return Result.Success();
        }
    }

    public enum ConsultationStatus
    {
        Scheduled,
        InProgress,
        Completed,
        Cancelled
    }
}
