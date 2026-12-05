using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class ConsultationReadinessChecklist : Entity
{
    private ConsultationReadinessChecklist() { }

    public Guid ConsultationId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid DoctorId { get; private set; }
    public int ChecklistVersion { get; private set; }
    public bool PatientIdentityConfirmed { get; private set; }
    public bool PatientLocationConfirmed { get; private set; }
    public bool PrivacyAndAbilityToSpeakConfirmed { get; private set; }
    public bool EmergencyPlanReviewed { get; private set; }
    public bool RelevantRecordsReviewed { get; private set; }
    public bool AudioVideoConnectionChecked { get; private set; }
    public DateTime ReviewedAtUtc { get; private set; }

    public bool IsComplete => PatientIdentityConfirmed && PatientLocationConfirmed &&
        PrivacyAndAbilityToSpeakConfirmed && EmergencyPlanReviewed && RelevantRecordsReviewed &&
        AudioVideoConnectionChecked;

    public static Result<ConsultationReadinessChecklist> Create(
        Guid consultationId,
        Guid patientId,
        Guid doctorId,
        bool patientIdentityConfirmed,
        bool patientLocationConfirmed,
        bool privacyAndAbilityToSpeakConfirmed,
        bool emergencyPlanReviewed,
        bool relevantRecordsReviewed,
        bool audioVideoConnectionChecked,
        DateTime reviewedAtUtc)
    {
        if (consultationId == Guid.Empty)
            return Result.Failure<ConsultationReadinessChecklist>(Error.Validation(nameof(ConsultationId), "Consultation is required."));
        if (patientId == Guid.Empty)
            return Result.Failure<ConsultationReadinessChecklist>(Error.Validation(nameof(PatientId), "Patient is required."));
        if (doctorId == Guid.Empty)
            return Result.Failure<ConsultationReadinessChecklist>(Error.Validation(nameof(DoctorId), "Doctor is required."));

        return Result.Success(new ConsultationReadinessChecklist
        {
            ConsultationId = consultationId,
            PatientId = patientId,
            DoctorId = doctorId,
            ChecklistVersion = 1,
            PatientIdentityConfirmed = patientIdentityConfirmed,
            PatientLocationConfirmed = patientLocationConfirmed,
            PrivacyAndAbilityToSpeakConfirmed = privacyAndAbilityToSpeakConfirmed,
            EmergencyPlanReviewed = emergencyPlanReviewed,
            RelevantRecordsReviewed = relevantRecordsReviewed,
            AudioVideoConnectionChecked = audioVideoConnectionChecked,
            ReviewedAtUtc = reviewedAtUtc
        });
    }
}
