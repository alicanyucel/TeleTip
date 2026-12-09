using System.Text.Json.Serialization;
using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientReportPlainLanguageVersion : Entity
{
    private PatientReportPlainLanguageVersion() { }

    public Guid MedicalReportId { get; private set; }
    public Guid AiAnalysisId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid AuthorDoctorId { get; private set; }
    public string SourceContentHash { get; private set; } = string.Empty;
    public string PlainLanguageText { get; private set; } = string.Empty;
    public PatientReportExplanationStatus Status { get; private set; }
    public DateTime GeneratedAtUtc { get; private set; }
    public DateTime? ApprovedAtUtc { get; private set; }
    public Guid? ApprovedByDoctorId { get; private set; }

    public static Result<PatientReportPlainLanguageVersion> Create(Guid medicalReportId, Guid aiAnalysisId,
        Guid patientId, Guid authorDoctorId, string sourceContentHash, string plainLanguageText, DateTime generatedAtUtc)
    {
        var error = Validate(medicalReportId, aiAnalysisId, patientId, authorDoctorId,
            sourceContentHash, plainLanguageText, generatedAtUtc);
        if (error is not null)
            return Result.Failure<PatientReportPlainLanguageVersion>(error);

        return Result.Success(new PatientReportPlainLanguageVersion
        {
            MedicalReportId = medicalReportId,
            AiAnalysisId = aiAnalysisId,
            PatientId = patientId,
            AuthorDoctorId = authorDoctorId,
            SourceContentHash = sourceContentHash,
            PlainLanguageText = plainLanguageText.Trim(),
            Status = PatientReportExplanationStatus.Draft,
            GeneratedAtUtc = DateTime.SpecifyKind(generatedAtUtc, DateTimeKind.Utc)
        });
    }

    public Result Regenerate(Guid aiAnalysisId, string sourceContentHash, string plainLanguageText, DateTime generatedAtUtc)
    {
        var error = Validate(MedicalReportId, aiAnalysisId, PatientId, AuthorDoctorId,
            sourceContentHash, plainLanguageText, generatedAtUtc);
        if (error is not null)
            return Result.Failure(error);

        AiAnalysisId = aiAnalysisId;
        SourceContentHash = sourceContentHash;
        PlainLanguageText = plainLanguageText.Trim();
        Status = PatientReportExplanationStatus.Draft;
        GeneratedAtUtc = DateTime.SpecifyKind(generatedAtUtc, DateTimeKind.Utc);
        ApprovedAtUtc = null;
        ApprovedByDoctorId = null;
        MarkUpdated();
        return Result.Success();
    }

    public Result Approve(Guid doctorId, string currentSourceContentHash, DateTime approvedAtUtc)
    {
        if (doctorId != AuthorDoctorId)
            return Result.Failure(Error.Validation(nameof(doctorId), "Only the report author can approve this explanation."));
        if (!string.Equals(SourceContentHash, currentSourceContentHash, StringComparison.Ordinal))
            return Result.Failure(Error.Validation(nameof(SourceContentHash), "The medical report changed after this explanation was generated. Generate a new draft."));
        if (Status != PatientReportExplanationStatus.Draft)
            return Result.Failure(Error.Validation(nameof(Status), "Only a draft explanation can be approved."));
        if (approvedAtUtc == default || approvedAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Result.Failure(Error.Validation(nameof(ApprovedAtUtc), "Approval time is invalid."));

        Status = PatientReportExplanationStatus.Approved;
        ApprovedByDoctorId = doctorId;
        ApprovedAtUtc = DateTime.SpecifyKind(approvedAtUtc, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid medicalReportId, Guid aiAnalysisId, Guid patientId,
        Guid authorDoctorId, string sourceContentHash, string plainLanguageText, DateTime generatedAtUtc)
    {
        if (medicalReportId == Guid.Empty || aiAnalysisId == Guid.Empty || patientId == Guid.Empty || authorDoctorId == Guid.Empty)
            return Error.Validation(nameof(MedicalReportId), "Report, AI analysis, patient, and author are required.");
        if (string.IsNullOrWhiteSpace(sourceContentHash) || sourceContentHash.Length != 64)
            return Error.Validation(nameof(SourceContentHash), "A SHA-256 source content hash is required.");
        if (string.IsNullOrWhiteSpace(plainLanguageText) || plainLanguageText.Length > 10000)
            return Error.Validation(nameof(PlainLanguageText), "Explanation must contain 1–10000 characters.");
        if (generatedAtUtc == default || generatedAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Error.Validation(nameof(GeneratedAtUtc), "Generation time is invalid.");
        return null;
    }
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PatientReportExplanationStatus
{
    Draft,
    Approved
}
