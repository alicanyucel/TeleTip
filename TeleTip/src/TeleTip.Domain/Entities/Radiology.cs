using System.Security.Cryptography;
using System.Text;
using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class RadiologyOrder : Entity
{
    private RadiologyOrder() { }

    public Guid PatientId { get; private set; }
    public Guid OrderingDoctorId { get; private set; }
    public Guid? DicomStudyId { get; private set; }
    public Guid? AssignedRadiologistId { get; private set; }
    public string RequestedExam { get; private set; } = default!;
    public string ClinicalIndication { get; private set; } = default!;
    public RadiologyPriority Priority { get; private set; }
    public RadiologyOrderStatus Status { get; private set; }

    public static Result<RadiologyOrder> Create(Guid patientId, Guid orderingDoctorId, Guid? dicomStudyId,
        string requestedExam, string clinicalIndication, RadiologyPriority priority)
    {
        if (patientId == Guid.Empty || orderingDoctorId == Guid.Empty)
            return Result.Failure<RadiologyOrder>(Error.Validation("RadiologyOrder", "Patient and ordering doctor are required."));
        if (string.IsNullOrWhiteSpace(requestedExam) || requestedExam.Trim().Length > 300)
            return Result.Failure<RadiologyOrder>(Error.Validation(nameof(RequestedExam), "Requested exam is required and cannot exceed 300 characters."));
        if (string.IsNullOrWhiteSpace(clinicalIndication) || clinicalIndication.Trim().Length > 4000)
            return Result.Failure<RadiologyOrder>(Error.Validation(nameof(ClinicalIndication), "Clinical indication is required and cannot exceed 4,000 characters."));
        if (!Enum.IsDefined(priority))
            return Result.Failure<RadiologyOrder>(Error.Validation(nameof(Priority), "Radiology priority is invalid."));

        return Result.Success(new RadiologyOrder
        {
            PatientId = patientId,
            OrderingDoctorId = orderingDoctorId,
            DicomStudyId = dicomStudyId,
            RequestedExam = requestedExam.Trim(),
            ClinicalIndication = clinicalIndication.Trim(),
            Priority = priority,
            Status = RadiologyOrderStatus.Requested
        });
    }

    public Result UpdateDetails(Guid? dicomStudyId, string requestedExam, string clinicalIndication, RadiologyPriority priority)
    {
        if (Status is not (RadiologyOrderStatus.Requested or RadiologyOrderStatus.Assigned))
            return Result.Failure(Error.Validation(nameof(Status), "Only a requested or assigned order can be edited."));
        if (string.IsNullOrWhiteSpace(requestedExam) || requestedExam.Trim().Length > 300)
            return Result.Failure(Error.Validation(nameof(RequestedExam), "Requested exam is required and cannot exceed 300 characters."));
        if (string.IsNullOrWhiteSpace(clinicalIndication) || clinicalIndication.Trim().Length > 4000)
            return Result.Failure(Error.Validation(nameof(ClinicalIndication), "Clinical indication is required and cannot exceed 4,000 characters."));
        if (!Enum.IsDefined(priority))
            return Result.Failure(Error.Validation(nameof(Priority), "Radiology priority is invalid."));

        DicomStudyId = dicomStudyId;
        RequestedExam = requestedExam.Trim();
        ClinicalIndication = clinicalIndication.Trim();
        Priority = priority;
        MarkUpdated();
        return Result.Success();
    }

    public Result Assign(Guid radiologistId)
    {
        if (radiologistId == Guid.Empty)
            return Result.Failure(Error.Validation(nameof(AssignedRadiologistId), "Radiologist is required."));
        if (Status is RadiologyOrderStatus.Completed or RadiologyOrderStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A closed radiology order cannot be assigned."));

        AssignedRadiologistId = radiologistId;
        Status = RadiologyOrderStatus.Assigned;
        MarkUpdated();
        return Result.Success();
    }

    public Result Start()
    {
        if (Status != RadiologyOrderStatus.Assigned)
            return Result.Failure(Error.Validation(nameof(Status), "Only an assigned order can be started."));
        Status = RadiologyOrderStatus.InProgress;
        MarkUpdated();
        return Result.Success();
    }

    public Result Complete()
    {
        if (Status != RadiologyOrderStatus.InProgress)
            return Result.Failure(Error.Validation(nameof(Status), "Only an in-progress order can be completed."));
        Status = RadiologyOrderStatus.Completed;
        MarkUpdated();
        return Result.Success();
    }

    public Result Cancel()
    {
        if (Status is RadiologyOrderStatus.Completed or RadiologyOrderStatus.Cancelled)
            return Result.Failure(Error.Validation(nameof(Status), "A completed or cancelled order cannot be cancelled."));
        Status = RadiologyOrderStatus.Cancelled;
        MarkUpdated();
        return Result.Success();
    }
}

public sealed class RadiologyReport : Entity
{
    private RadiologyReport() { }

    public Guid RadiologyOrderId { get; private set; }
    public Guid PatientId { get; private set; }
    public Guid RadiologistId { get; private set; }
    public Guid? DicomStudyId { get; private set; }
    public string Findings { get; private set; } = default!;
    public string Impression { get; private set; } = default!;
    public string? Recommendation { get; private set; }
    public bool IsCriticalResult { get; private set; }
    public RadiologyReportStatus Status { get; private set; }
    public Guid? SignedByDoctorId { get; private set; }
    public DateTime? SignedAtUtc { get; private set; }
    public string? SignatureHash { get; private set; }

    public static Result<RadiologyReport> Create(Guid orderId, Guid patientId, Guid radiologistId,
        Guid? dicomStudyId, string findings, string impression, string? recommendation, bool isCriticalResult)
    {
        if (orderId == Guid.Empty || patientId == Guid.Empty || radiologistId == Guid.Empty)
            return Result.Failure<RadiologyReport>(Error.Validation("RadiologyReport", "Order, patient and radiologist are required."));
        if (string.IsNullOrWhiteSpace(findings) || findings.Trim().Length > 10000)
            return Result.Failure<RadiologyReport>(Error.Validation(nameof(Findings), "Findings are required and cannot exceed 10,000 characters."));
        if (string.IsNullOrWhiteSpace(impression) || impression.Trim().Length > 4000)
            return Result.Failure<RadiologyReport>(Error.Validation(nameof(Impression), "Impression is required and cannot exceed 4,000 characters."));

        return Result.Success(new RadiologyReport
        {
            RadiologyOrderId = orderId,
            PatientId = patientId,
            RadiologistId = radiologistId,
            DicomStudyId = dicomStudyId,
            Findings = findings.Trim(),
            Impression = impression.Trim(),
            Recommendation = string.IsNullOrWhiteSpace(recommendation) ? null : recommendation.Trim(),
            IsCriticalResult = isCriticalResult,
            Status = RadiologyReportStatus.Draft
        });
    }

    public Result UpdateDraft(string findings, string impression, string? recommendation, bool isCriticalResult)
    {
        if (Status is not (RadiologyReportStatus.Draft or RadiologyReportStatus.Preliminary))
            return Result.Failure(Error.Validation(nameof(Status), "Only a draft or preliminary report can be edited. Use the amend endpoint for a final report."));
        if (string.IsNullOrWhiteSpace(findings) || findings.Trim().Length > 10000)
            return Result.Failure(Error.Validation(nameof(Findings), "Findings are required and cannot exceed 10,000 characters."));
        if (string.IsNullOrWhiteSpace(impression) || impression.Trim().Length > 4000)
            return Result.Failure(Error.Validation(nameof(Impression), "Impression is required and cannot exceed 4,000 characters."));

        Findings = findings.Trim();
        Impression = impression.Trim();
        Recommendation = string.IsNullOrWhiteSpace(recommendation) ? null : recommendation.Trim();
        IsCriticalResult = isCriticalResult;
        MarkUpdated();
        return Result.Success();
    }

    public Result Submit()
    {
        if (Status is RadiologyReportStatus.Final or RadiologyReportStatus.Amended)
            return Result.Failure(Error.Validation(nameof(Status), "A finalized or amended report cannot be submitted again."));
        Status = RadiologyReportStatus.Preliminary;
        MarkUpdated();
        return Result.Success();
    }

    public Result Sign()
    {
        if (Status == RadiologyReportStatus.Final)
            return Result.Failure(Error.Validation(nameof(Status), "A final report is already signed."));
        Status = RadiologyReportStatus.Final;
        SignedByDoctorId = RadiologistId;
        SignedAtUtc = DateTime.UtcNow;
        var canonical = string.Join("\n", RadiologyOrderId, PatientId, RadiologistId, DicomStudyId, Findings,
            Impression, Recommendation, IsCriticalResult, SignedAtUtc.Value.ToUniversalTime().ToString("O"));
        SignatureHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical))).ToLowerInvariant();
        MarkUpdated();
        return Result.Success();
    }

    public Result Amend(string findings, string impression, string? recommendation)
    {
        if (Status != RadiologyReportStatus.Final)
            return Result.Failure(Error.Validation(nameof(Status), "Only a final report can be amended."));
        if (string.IsNullOrWhiteSpace(findings) || findings.Trim().Length > 10000)
            return Result.Failure(Error.Validation(nameof(Findings), "Findings are required and cannot exceed 10,000 characters."));
        if (string.IsNullOrWhiteSpace(impression) || impression.Trim().Length > 4000)
            return Result.Failure(Error.Validation(nameof(Impression), "Impression is required and cannot exceed 4,000 characters."));

        Findings = findings.Trim();
        Impression = impression.Trim();
        Recommendation = string.IsNullOrWhiteSpace(recommendation) ? null : recommendation.Trim();
        Status = RadiologyReportStatus.Amended;
        SignedByDoctorId = null;
        SignedAtUtc = null;
        SignatureHash = null;
        MarkUpdated();
        return Result.Success();
    }
}

public sealed class CriticalRadiologyResult : Entity
{
    private CriticalRadiologyResult() { }

    public Guid RadiologyReportId { get; private set; }
    public Guid OrderingDoctorId { get; private set; }
    public Guid? AcknowledgedByUserId { get; private set; }
    public DateTime? AcknowledgedAtUtc { get; private set; }
    public string NotificationChannel { get; private set; } = default!;

    public static Result<CriticalRadiologyResult> Create(Guid reportId, Guid orderingDoctorId, string channel)
    {
        if (reportId == Guid.Empty || orderingDoctorId == Guid.Empty ||
            string.IsNullOrWhiteSpace(channel) || channel.Trim().Length > 100)
            return Result.Failure<CriticalRadiologyResult>(Error.Validation("CriticalResult", "Report, ordering doctor and channel are required."));
        return Result.Success(new CriticalRadiologyResult
        {
            RadiologyReportId = reportId,
            OrderingDoctorId = orderingDoctorId,
            NotificationChannel = channel.Trim()
        });
    }

    public Result Acknowledge(Guid userId)
    {
        if (userId == Guid.Empty)
            return Result.Failure(Error.Validation(nameof(AcknowledgedByUserId), "Acknowledging user is required."));
        if (AcknowledgedByUserId is not null)
            return Result.Failure(Error.Validation(nameof(AcknowledgedByUserId), "Critical result has already been acknowledged."));

        AcknowledgedByUserId = userId;
        AcknowledgedAtUtc = DateTime.UtcNow;
        MarkUpdated();
        return Result.Success();
    }
}

public enum RadiologyPriority { Routine, Urgent, Critical }

public enum RadiologyOrderStatus { Requested, Assigned, InProgress, Completed, Cancelled }

public enum RadiologyReportStatus { Draft, Preliminary, Final, Amended }
