using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Giriş yapmış kullanıcıların kendi kişisel verilerini dışa aktarmasını ve KVKK başvurularını yönetmesini sağlar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/privacy")]
public sealed class PrivacyController(AppDbContext db) : ControllerBase
{
    /// <summary>Kullanıcının kendi profil ve ilişkili kişisel verilerini JSON dosyası olarak dışa aktarır.</summary>
    [HttpGet("export")]
    public async Task<IActionResult> ExportMyData(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || db.CurrentTenantId is not string tenantId)
            return Forbid();

        var export = new Dictionary<string, object?>
        {
            ["exportedAtUtc"] = DateTime.UtcNow,
            ["subjectId"] = identity.UserId,
            ["subjectRole"] = identity.Role.ToString()
        };
        export["privacyRequests"] = await db.PrivacyRequests.AsNoTracking()
            .Where(item => item.SubjectId == identity.UserId && item.SubjectRole == identity.Role.ToString())
            .Select(item => new { item.Id, item.Type, item.Details, item.Status, item.CreatedAt })
            .ToArrayAsync(ct);
        export["subscriptions"] = await db.Subscriptions.IgnoreQueryFilters()
            .Where(item => item.UserId == identity.UserId && item.TenantId == tenantId)
            .Select(item => new { item.Id, item.PlanId, item.Status, item.StartedAtUtc, item.EndsAtUtc, item.CancelledAtUtc, item.PaymentConversationId, item.PaymentId, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
            .ToArrayAsync(ct);
        export["smartProfileSnapshots"] = await db.SmartProfileSnapshots.IgnoreQueryFilters()
            .Where(item => item.UserId == identity.UserId && item.TenantId == tenantId)
            .Select(item => new
            {
                item.Id,
                item.OcrFieldsJson,
                item.EmotionLabel,
                item.EmotionScore,
                item.CarbonFootprintKg,
                item.BiometricsConsentGranted,
                item.ConsentedAtUtc,
                item.ImageStorageConsentGranted,
                item.ImageStorageConsentedAtUtc,
                item.HasIdentityImage,
                item.HasBiometricImage,
                item.ImagesExpireAtUtc,
                item.CreatedAt,
                item.UpdatedAt,
                item.IsDeleted,
                item.DeletedAt
            })
            .ToArrayAsync(ct);

        if (identity.Role == ApiParticipantRole.Patient)
        {
            var patient = await db.Patients.IgnoreQueryFilters()
                .Where(item => item.Id == identity.UserId && item.TenantId == tenantId)
                .Select(item => new
                {
                    item.Id,
                    item.FirstName,
                    item.LastName,
                    item.DateOfBirth,
                    item.PhoneNumber,
                    item.Email,
                    item.EmergencyAllergies,
                    item.EmergencyMedications,
                    item.EmergencyConditions,
                    item.EmergencyContactName,
                    item.EmergencyContactPhone,
                    item.EmergencyProfileSharingEnabled,
                    item.CreatedAt,
                    item.UpdatedAt,
                    item.IsDeleted,
                    item.DeletedAt
                })
                .SingleOrDefaultAsync(ct);
            if (patient is null)
                return NotFound();

            export["profile"] = patient;
            export["healthMeasurements"] = await db.HealthMeasurements.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.DeviceId, item.Type, item.Value, item.Unit, item.MeasuredAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["devices"] = await db.IoTDevices.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.Name, item.SerialNumber, item.Type, item.IsActive, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["consultations"] = await db.TelemedicineConsultations.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.DoctorId, item.ScheduledAt, item.StartedAt, item.EndedAt, item.Status, item.Notes, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["prescriptions"] = await db.Prescriptions.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.DoctorId, item.ConsultationId, item.MedicationName, item.Dosage, item.Instructions, item.IssuedAt, item.ExpiresAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["medicalReports"] = await db.MedicalReports.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.DoctorId, item.ConsultationId, item.Title, item.Content, item.IssuedAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["aiAnalyses"] = await db.AiAnalyses.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.ConsultationId, item.Type, item.AnalysisResult, item.RiskScore, item.RequiresDoctorReview, item.AnalyzedAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["notifications"] = await db.Notifications.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.DoctorId, item.Type, item.Title, item.Message, item.IsRead, item.ReadAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["chatMessages"] = await db.ChatMessages.IgnoreQueryFilters()
                .Where(item => item.TenantId == tenantId && db.TelemedicineConsultations.IgnoreQueryFilters()
                    .Any(consultation => consultation.Id == item.ConsultationId && consultation.PatientId == identity.UserId && consultation.TenantId == tenantId))
                .Select(item => new { item.Id, item.ConsultationId, item.SenderId, item.SenderRole, item.Message, item.SentAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["emergencyIncidents"] = await db.EmergencyIncidents.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.OperatorId, item.Latitude, item.Longitude, item.AccuracyMeters, item.AddressHint, item.Status, item.AmbulanceId, item.DispatchedAt, item.ArrivedAt, item.CompletedAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["emergencyLocationSnapshots"] = await db.EmergencyLocationSnapshots.IgnoreQueryFilters()
                .Where(item => item.TenantId == tenantId && db.EmergencyIncidents.IgnoreQueryFilters()
                    .Any(incident => incident.Id == item.IncidentId && incident.PatientId == identity.UserId && incident.TenantId == tenantId))
                .Select(item => new { item.Id, item.IncidentId, item.Source, item.Latitude, item.Longitude, item.AccuracyMeters, item.CreatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["emergencyEvents"] = await db.EmergencyIncidentEvents.IgnoreQueryFilters()
                .Where(item => item.TenantId == tenantId && db.EmergencyIncidents.IgnoreQueryFilters()
                    .Any(incident => incident.Id == item.IncidentId && incident.PatientId == identity.UserId && incident.TenantId == tenantId))
                .Select(item => new { item.Id, item.IncidentId, item.Type, item.ActorId, item.ActorRole, item.Details, item.CreatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["dicomStudies"] = await db.DicomStudies.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.OriginalFileName, item.StudyInstanceUid, item.SeriesInstanceUid, item.SopInstanceUid, item.Modality, item.StudyDate, item.SeriesDescription, item.StudyDescription, item.MetadataJson, item.Status, item.AiAnalysisId, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["careConferences"] = await db.CareConferences.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.CreatedByDoctorId, item.Title, item.ScheduledAt, item.Status, item.StartedAt, item.CompletedAt, item.AiSummary, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["careConferenceNotes"] = await db.CareConferenceNotes.IgnoreQueryFilters()
                .Where(item => item.TenantId == tenantId && db.CareConferences.IgnoreQueryFilters()
                    .Any(conference => conference.Id == item.ConferenceId && conference.PatientId == identity.UserId && conference.TenantId == tenantId))
                .Select(item => new { item.Id, item.ConferenceId, item.AuthorId, item.AuthorRole, item.Content, item.CreatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["careConferenceDecisions"] = await db.CareConferenceDecisions.IgnoreQueryFilters()
                .Where(item => item.TenantId == tenantId && db.CareConferences.IgnoreQueryFilters()
                    .Any(conference => conference.Id == item.ConferenceId && conference.PatientId == identity.UserId && conference.TenantId == tenantId))
                .Select(item => new { item.Id, item.ConferenceId, item.RecordedByDoctorId, item.Decision, item.CreatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
            export["careActionItems"] = await db.CareActionItems.IgnoreQueryFilters()
                .Where(item => item.PatientId == identity.UserId && item.TenantId == tenantId)
                .Select(item => new { item.Id, item.ConferenceId, item.CreatedByDoctorId, item.AssignedDoctorId, item.Description, item.DueAt, item.Status, item.CompletedAt, item.CreatedAt, item.UpdatedAt, item.IsDeleted, item.DeletedAt })
                .ToArrayAsync(ct);
        }
        else
        {
            var doctor = await db.Doctors.IgnoreQueryFilters()
                .Where(item => item.Id == identity.UserId && item.TenantId == tenantId)
                .Select(item => new
                {
                    item.Id,
                    item.FirstName,
                    item.LastName,
                    item.Specialization,
                    item.LicenseNumber,
                    item.PhoneNumber,
                    item.Email,
                    item.CreatedAt,
                    item.UpdatedAt,
                    item.IsDeleted,
                    item.DeletedAt
                })
                .SingleOrDefaultAsync(ct);
            if (doctor is null)
                return NotFound();

            export["profile"] = doctor;
        }

        var bytes = JsonSerializer.SerializeToUtf8Bytes(export, new JsonSerializerOptions(JsonSerializerDefaults.Web)
        {
            WriteIndented = true
        });
        return File(bytes, "application/json", $"teletip-personal-data-{DateTime.UtcNow:yyyyMMdd}.json");
    }

    /// <summary>Erişim, düzeltme veya silme türünde kişisel veri başvurusu oluşturur.</summary>
    [HttpPost("requests")]
    public Task<IActionResult> SubmitRequest(CreatePrivacyRequest request, CancellationToken ct)
        => CreateRequest(request.Type, request.Details, ct);

    /// <summary>Kullanıcı adına kişisel verilerin silinmesi için başvuru kaydı oluşturur.</summary>
    [HttpPost("deletion-requests")]
    public Task<IActionResult> SubmitDeletionRequest(CreatePrivacyRequest request, CancellationToken ct)
        => CreateRequest(nameof(PrivacyRequestType.Deletion), request.Details, ct);

    /// <summary>Giriş yapmış kullanıcının kendi KVKK başvurularını ve durumlarını listeler.</summary>
    [HttpGet("requests")]
    public async Task<IActionResult> GetMyRequests(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var requests = await db.PrivacyRequests.AsNoTracking()
            .Where(item => item.SubjectId == identity.UserId && item.SubjectRole == identity.Role.ToString())
            .OrderByDescending(item => item.CreatedAt)
            .Select(item => new PrivacyRequestResponse(item.Id, item.Type.ToString(), item.Details, item.Status, item.CreatedAt))
            .ToArrayAsync(ct);
        return Ok(requests);
    }

    private async Task<IActionResult> CreateRequest(string? requestType, string? details, CancellationToken ct)
    {
        var tenantId = db.CurrentTenantId;
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || tenantId is null)
            return Forbid();
        if (!Enum.TryParse<PrivacyRequestType>(requestType, true, out var type) || !Enum.IsDefined(type))
            return BadRequest(new ProblemDetails { Status = 400, Title = "Geçersiz başvuru türü", Detail = "Tür Access, Correction veya Deletion olmalıdır." });
        if (string.IsNullOrWhiteSpace(details) || details.Trim().Length > 2000)
            return BadRequest(new ProblemDetails { Status = 400, Title = "Geçersiz başvuru açıklaması", Detail = "Açıklama zorunludur ve 2.000 karakteri aşamaz." });

        var subjectExists = identity.Role == ApiParticipantRole.Patient
            ? await db.Patients.IgnoreQueryFilters().AnyAsync(item => item.Id == identity.UserId && item.TenantId == tenantId, ct)
            : await db.Doctors.IgnoreQueryFilters().AnyAsync(item => item.Id == identity.UserId && item.TenantId == tenantId, ct);
        if (!subjectExists)
            return Forbid();

        var privacyRequest = PrivacyRequest.Create(identity.UserId, identity.Role.ToString(), type, details);
        db.PrivacyRequests.Add(privacyRequest);
        await db.SaveChangesAsync(ct);

        var response = new PrivacyRequestResponse(privacyRequest.Id, privacyRequest.Type.ToString(), privacyRequest.Details, privacyRequest.Status, privacyRequest.CreatedAt);
        return CreatedAtAction(nameof(GetMyRequests), new { }, response);
    }

    public sealed record CreatePrivacyRequest(string? Type, string? Details);
    public sealed record PrivacyRequestResponse(Guid Id, string Type, string Details, string Status, DateTime CreatedAtUtc);
}
