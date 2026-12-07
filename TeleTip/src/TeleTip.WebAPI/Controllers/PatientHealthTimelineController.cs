using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastaya ait farklı sağlık kayıtlarını kaynak kimlikleriyle tek bir zaman çizelgesinde birleştirir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class PatientHealthTimelineController(AppDbContext db) : ControllerBase
{
    private const int MaximumReturnedEvents = 5_000;

    /// <summary>Yetkili kullanıcının erişebildiği hastanın sağlık olaylarını tarihe göre sıralı döndürür.</summary>
    /// <remarks>
    /// Yanıt yalnızca kaynak kayıtlardaki zaman ve özetleri bir araya getirir; olaylar arasında neden-sonuç ilişkisi kurmaz.
    /// İstek aralığı en fazla 90 gün, yanıt sayfası en fazla 200 olay olabilir.
    /// </remarks>
    [HttpGet("{patientId:guid}/health-timeline")]
    [ProducesResponseType(typeof(PatientHealthTimelineResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTimeline(
        Guid patientId,
        [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 100,
        CancellationToken ct = default)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > TimeSpan.FromDays(90))
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz zaman aralığı.",
                Detail = "fromUtc ve toUtc geçerli olmalı; aralık 90 günü aşmamalıdır."
            });
        if (page < 1 || pageSize is < 1 or > 200)
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz sayfalama bilgisi.",
                Detail = "page en az 1, pageSize ise 1 ile 200 arasında olmalıdır."
            });
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (!await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct))
            return NotFound();

        var startUtc = fromUtc.UtcDateTime;
        var endUtc = toUtc.UtcDateTime;
        var requestedOffset = (long)(page - 1) * pageSize;
        var measurements = await db.HealthMeasurements.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.MeasuredAt >= startUtc && item.MeasuredAt <= endUtc)
            .OrderByDescending(item => item.MeasuredAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "Measurement", item.MeasuredAt, $"{item.Type}: {item.Value} {item.Unit}", null))
            .ToListAsync(ct);

        var prescriptions = await db.Prescriptions.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.IssuedAt >= startUtc && item.IssuedAt <= endUtc)
            .OrderByDescending(item => item.IssuedAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "Prescription", item.IssuedAt, $"{item.MedicationName} — {item.Dosage}", item.ConsultationId))
            .ToListAsync(ct);

        var reports = await db.MedicalReports.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.IssuedAt >= startUtc && item.IssuedAt <= endUtc)
            .OrderByDescending(item => item.IssuedAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "MedicalReport", item.IssuedAt, item.Title, item.ConsultationId))
            .ToListAsync(ct);

        var consultations = await db.TelemedicineConsultations.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.ScheduledAt >= startUtc && item.ScheduledAt <= endUtc)
            .OrderByDescending(item => item.ScheduledAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "Consultation", item.ScheduledAt, item.Status.ToString(), null))
            .ToListAsync(ct);

        var analyses = await db.AiAnalyses.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.AnalyzedAt >= startUtc && item.AnalyzedAt <= endUtc)
            .OrderByDescending(item => item.AnalyzedAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "AiAnalysis", item.AnalyzedAt, item.Type.ToString(), item.ConsultationId))
            .ToListAsync(ct);

        var emergencies = await db.EmergencyIncidents.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.CreatedAt >= startUtc && item.CreatedAt <= endUtc)
            .OrderByDescending(item => item.CreatedAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "EmergencyIncident", item.CreatedAt, item.Status.ToString(), null))
            .ToListAsync(ct);

        var symptoms = await db.PatientSymptomEntries.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.ReportedAtUtc >= startUtc && item.ReportedAtUtc <= endUtc)
            .OrderByDescending(item => item.ReportedAtUtc)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(
                item.Id, "PatientSymptom", item.ReportedAtUtc, $"{item.Symptom} (şiddet {item.Severity}/10)", null))
            .ToListAsync(ct);

        var carePlans = await db.PatientCarePlans.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.CreatedAt >= startUtc && item.CreatedAt <= endUtc)
            .OrderByDescending(item => item.CreatedAt)
            .Take(MaximumReturnedEvents + 1)
            .Select(item => new PatientTimelineEvent(item.Id, "CarePlan", item.CreatedAt,
                $"{item.Title}: {item.Status}", null))
            .ToListAsync(ct);

        var medicationEvents = await (
            from entry in db.MedicationAdherenceEntries.AsNoTracking()
            join prescription in db.Prescriptions.AsNoTracking() on entry.PrescriptionId equals prescription.Id
            where entry.PatientId == patientId && prescription.PatientId == patientId &&
                entry.ScheduledAtUtc >= startUtc && entry.ScheduledAtUtc <= endUtc
            orderby entry.ScheduledAtUtc descending
            select new PatientTimelineEvent(entry.Id, "MedicationDose", entry.ScheduledAtUtc,
                prescription.MedicationName + ": " + entry.Status, null))
            .Take(MaximumReturnedEvents + 1).ToListAsync(ct);

        var sources = new[] { measurements, prescriptions, reports, consultations, analyses, emergencies, symptoms, carePlans, medicationEvents };
        var sourceLimitReached = sources.Any(source => source.Count > MaximumReturnedEvents);
        var events = sources.SelectMany(source => source.Take(MaximumReturnedEvents))
            .OrderByDescending(item => item.OccurredAtUtc)
            .ThenBy(item => item.SourceType, StringComparer.Ordinal)
            .ThenBy(item => item.SourceId)
            .ToArray();
        var pageOffset = (int)Math.Min(requestedOffset, events.Length);

        return Ok(new PatientHealthTimelineResponse(
            patientId,
            startUtc,
            endUtc,
            page,
            pageSize,
            events.Length,
            !sourceLimitReached,
            sourceLimitReached,
            events.Skip(pageOffset).Take(pageSize).ToArray(),
            "Zaman çizelgesi kayıtları birleştirir; kayıtlar arasında klinik neden-sonuç ilişkisi kurmaz."));
    }
}

public sealed record PatientTimelineEvent(
    Guid SourceId,
    string SourceType,
    DateTime OccurredAtUtc,
    string Summary,
    Guid? RelatedConsultationId);

public sealed record PatientHealthTimelineResponse(
    Guid PatientId,
    DateTime FromUtc,
    DateTime ToUtc,
    int Page,
    int PageSize,
    int TotalCount,
    bool TotalCountIsComplete,
    bool SourceLimitReached,
    IReadOnlyList<PatientTimelineEvent> Events,
    string Disclaimer);
