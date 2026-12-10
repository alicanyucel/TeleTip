using System.Text.Json.Serialization;
using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PatientConsultationAgendaItem : Entity
{
    private PatientConsultationAgendaItem() { }

    public Guid ConsultationId { get; private set; }
    public Guid PatientId { get; private set; }
    public string Text { get; private set; } = string.Empty;
    public PatientConsultationAgendaCategory Category { get; private set; }
    public PatientConsultationAgendaPriority Priority { get; private set; }
    public PatientConsultationAgendaStatus Status { get; private set; }
    public string? ClinicianNote { get; private set; }
    public DateTime? ReviewedAtUtc { get; private set; }

    public static Result<PatientConsultationAgendaItem> Create(Guid consultationId, Guid patientId, string text,
        PatientConsultationAgendaCategory category, PatientConsultationAgendaPriority priority)
    {
        var error = Validate(consultationId, patientId, text, category, priority);
        if (error is not null)
            return Result.Failure<PatientConsultationAgendaItem>(error);

        return Result.Success(new PatientConsultationAgendaItem
        {
            ConsultationId = consultationId,
            PatientId = patientId,
            Text = text.Trim(),
            Category = category,
            Priority = priority,
            Status = PatientConsultationAgendaStatus.Open
        });
    }

    public Result Update(string text, PatientConsultationAgendaCategory category,
        PatientConsultationAgendaPriority priority)
    {
        if (Status != PatientConsultationAgendaStatus.Open)
            return Result.Failure(Error.Validation(nameof(Status), "Only open agenda items can be edited."));
        var error = Validate(ConsultationId, PatientId, text, category, priority);
        if (error is not null)
            return Result.Failure(error);

        Text = text.Trim();
        Category = category;
        Priority = priority;
        MarkUpdated();
        return Result.Success();
    }

    public Result Review(PatientConsultationAgendaStatus status, string? clinicianNote, DateTime reviewedAtUtc)
    {
        if (Status != PatientConsultationAgendaStatus.Open)
            return Result.Failure(Error.Validation(nameof(Status), "Only open agenda items can be reviewed."));
        if (status is not (PatientConsultationAgendaStatus.Discussed or PatientConsultationAgendaStatus.FollowUpNeeded))
            return Result.Failure(Error.Validation(nameof(Status), "A review must mark the item discussed or needing follow-up."));
        if (clinicianNote?.Length > 1000 || reviewedAtUtc == default || reviewedAtUtc > DateTime.UtcNow.AddMinutes(5))
            return Result.Failure(Error.Validation(nameof(ClinicianNote), "Review note or review time is invalid."));

        Status = status;
        ClinicianNote = string.IsNullOrWhiteSpace(clinicianNote) ? null : clinicianNote.Trim();
        ReviewedAtUtc = DateTime.SpecifyKind(reviewedAtUtc, DateTimeKind.Utc);
        MarkUpdated();
        return Result.Success();
    }

    private static Error? Validate(Guid consultationId, Guid patientId, string text,
        PatientConsultationAgendaCategory category, PatientConsultationAgendaPriority priority)
    {
        if (consultationId == Guid.Empty || patientId == Guid.Empty)
            return Error.Validation(nameof(ConsultationId), "Consultation and patient are required.");
        if (string.IsNullOrWhiteSpace(text) || text.Trim().Length > 500)
            return Error.Validation(nameof(Text), "Agenda text is required and cannot exceed 500 characters.");
        if (!Enum.IsDefined(category) || !Enum.IsDefined(priority))
            return Error.Validation(nameof(Category), "Agenda category or priority is invalid.");
        return null;
    }
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PatientConsultationAgendaCategory
{
    Question,
    Symptom,
    Goal
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PatientConsultationAgendaPriority
{
    Standard,
    Important
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum PatientConsultationAgendaStatus
{
    Open,
    Discussed,
    FollowUpNeeded
}
