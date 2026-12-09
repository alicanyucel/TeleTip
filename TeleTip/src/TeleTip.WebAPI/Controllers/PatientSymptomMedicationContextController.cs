using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Belirti kayıtlarını doz olayları ve yakın zamanlı ölçümlerle kaynak bilgileri korunarak bir araya getirir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/symptoms")]
public sealed class PatientSymptomClinicalContextController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);
    private const int MaximumPageSize = 100;
    private const int MaximumMedicationEvents = 2000;

    /// <summary>Belirti başına yakın doz kaydını ve zaman penceresindeki en yakın ölçümleri döndürür.</summary>
    [HttpGet("consultation-brief")]
    public async Task<IActionResult> GetConsultationBrief(Guid patientId,
        [FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc,
        [FromQuery] int windowHours = 6, [FromQuery] int measurementWindowMinutes = 60,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (windowHours is < 1 or > 24 || measurementWindowMinutes is < 1 or > 720 ||
            page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("windowHours 1–24, measurementWindowMinutes 1–720, page en az 1 ve pageSize 1–100 olmalıdır.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();

        var symptomsQuery = db.PatientSymptomEntries.AsNoTracking().Where(entry => entry.PatientId == patientId &&
            entry.ReportedAtUtc >= fromUtc.UtcDateTime && entry.ReportedAtUtc <= toUtc.UtcDateTime);
        var totalSymptoms = await symptomsQuery.CountAsync(ct);
        var symptoms = await symptomsQuery.OrderByDescending(entry => entry.ReportedAtUtc)
            .ThenByDescending(entry => entry.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(entry => new SymptomContextSource(entry.Id, entry.Symptom, entry.Severity, entry.ReportedAtUtc))
            .ToListAsync(ct);
        var episodeProfiles = new Dictionary<Guid, PatientSymptomEpisodeContext>();
        if (symptoms.Count > 0)
        {
            var symptomIds = symptoms.Select(entry => entry.Id).ToArray();
            episodeProfiles = await db.PatientSymptomEpisodeProfiles.AsNoTracking()
                .Where(profile => profile.PatientId == patientId && symptomIds.Contains(profile.PatientSymptomEntryId))
                .Select(profile => new PatientSymptomEpisodeContextSource(profile.PatientSymptomEntryId,
                    profile.OnsetAtUtc, profile.DurationMinutes, profile.BodyLocation,
                    profile.PatientReportedTrigger, profile.PatientReportedRelief, profile.AssociatedSymptoms,
                    profile.ActivityImpact))
                .ToDictionaryAsync(profile => profile.PatientSymptomEntryId,
                    profile => new PatientSymptomEpisodeContext(profile.OnsetAtUtc, profile.DurationMinutes,
                        profile.BodyLocation, profile.PatientReportedTrigger, profile.PatientReportedRelief,
                        profile.AssociatedSymptoms, profile.ActivityImpact), ct);
        }

        var medicationEvents = new List<MedicationContextSource>();
        var medicationEventsTruncated = false;
        var measurements = new List<MeasurementContextSource>();
        var measurementsTruncated = false;
        if (symptoms.Count > 0)
        {
            var earliestContext = symptoms.Min(entry => entry.ReportedAtUtc).AddHours(-windowHours);
            var latestSymptom = symptoms.Max(entry => entry.ReportedAtUtc);
            var eventsQuery = from entry in db.MedicationAdherenceEntries.AsNoTracking()
                              join prescription in db.Prescriptions.AsNoTracking()
                                  on entry.PrescriptionId equals prescription.Id
                              where entry.PatientId == patientId && prescription.PatientId == patientId &&
                                    entry.Status != MedicationAdherenceStatus.Skipped && entry.RecordedAtUtc.HasValue &&
                                    entry.RecordedAtUtc >= earliestContext && entry.RecordedAtUtc <= latestSymptom
                              orderby entry.RecordedAtUtc descending, entry.Id descending
                              select new MedicationContextSource(entry.Id, prescription.MedicationName,
                                  entry.Status, entry.ScheduledAtUtc, entry.RecordedAtUtc!.Value);
            medicationEventsTruncated = await eventsQuery.CountAsync(ct) > MaximumMedicationEvents;
            medicationEvents = await eventsQuery.Take(MaximumMedicationEvents).ToListAsync(ct);

            var measurementStart = symptoms.Min(entry => entry.ReportedAtUtc).AddMinutes(-measurementWindowMinutes);
            var measurementEnd = symptoms.Max(entry => entry.ReportedAtUtc).AddMinutes(measurementWindowMinutes);
            var measurementQuery = db.HealthMeasurements.AsNoTracking()
                .Where(entry => entry.PatientId == patientId && entry.MeasuredAt >= measurementStart &&
                    entry.MeasuredAt <= measurementEnd)
                .OrderByDescending(entry => entry.MeasuredAt).ThenByDescending(entry => entry.Id)
                .Select(entry => new MeasurementContextSource(entry.Id, entry.Type, entry.Value,
                    entry.Unit, entry.DeviceId, entry.MeasuredAt));
            measurementsTruncated = await measurementQuery.CountAsync(ct) > MaximumMedicationEvents;
            measurements = await measurementQuery.Take(MaximumMedicationEvents).ToListAsync(ct);
        }

        var items = symptoms.Select(symptom =>
        {
            var match = medicationEvents.FirstOrDefault(entry =>
                entry.RecordedAtUtc <= symptom.ReportedAtUtc &&
                symptom.ReportedAtUtc - entry.RecordedAtUtc <= TimeSpan.FromHours(windowHours));
            var nearbyMeasurements = measurements
                .Where(entry => (entry.MeasuredAtUtc - symptom.ReportedAtUtc).Duration() <=
                    TimeSpan.FromMinutes(measurementWindowMinutes))
                .GroupBy(entry => entry.Type)
                .Select(group => group.OrderBy(entry =>
                        Math.Abs((entry.MeasuredAtUtc - symptom.ReportedAtUtc).TotalMilliseconds))
                    .ThenByDescending(entry => entry.MeasuredAtUtc).ThenByDescending(entry => entry.Id).First())
                .OrderBy(entry => entry.Type)
                .Select(entry => new PatientSymptomNearbyMeasurement(entry.Id, entry.Type, entry.Value,
                    entry.Unit, entry.DeviceId, entry.MeasuredAtUtc,
                    Math.Round((entry.MeasuredAtUtc - symptom.ReportedAtUtc).TotalMinutes, 1)))
                .ToList();
            episodeProfiles.TryGetValue(symptom.Id, out var episodeProfile);
            return new PatientSymptomClinicalContextItem(symptom.Id, symptom.Symptom, symptom.Severity,
                symptom.ReportedAtUtc, episodeProfile, match is null ? null : new PatientSymptomMedicationMatch(
                    match.Id, match.MedicationName, match.Status, match.ScheduledAtUtc, match.RecordedAtUtc,
                    Math.Round((symptom.ReportedAtUtc - match.RecordedAtUtc).TotalMinutes, 1)), nearbyMeasurements);
        }).ToList();

        return Ok(new PatientSymptomClinicalContext(patientId, fromUtc.UtcDateTime, toUtc.UtcDateTime,
            windowHours, measurementWindowMinutes, page, pageSize, totalSymptoms, medicationEvents.Count,
            medicationEventsTruncated, measurements.Count, measurementsTruncated, items,
            "Bu görüşme özeti kaynak kayıtları zaman bakımından bir araya getirir; yakınlık nedensellik göstermez. Ölçümler ve doz olayları kullanıcı kayıtlarıdır. Tanı, tedavi önerisi veya doz değişikliği üretmez."));
    }

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

    private static bool TryValidateRange(DateTimeOffset fromUtc, DateTimeOffset toUtc, out ProblemDetails error)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > MaximumRange)
        {
            error = new ProblemDetails
            {
                Title = "Geçersiz tarih aralığı.",
                Detail = "fromUtc ve toUtc geçerli olmalı; aralık 90 günü aşmamalıdır."
            };
            return false;
        }

        error = new ProblemDetails();
        return true;
    }

    private sealed record SymptomContextSource(Guid Id, string Symptom, int Severity, DateTime ReportedAtUtc);
    private sealed record PatientSymptomEpisodeContextSource(Guid PatientSymptomEntryId, DateTime? OnsetAtUtc,
        int? DurationMinutes, string? BodyLocation, string? PatientReportedTrigger, string? PatientReportedRelief,
        string? AssociatedSymptoms, SymptomActivityImpact ActivityImpact);
    private sealed record MedicationContextSource(Guid Id, string MedicationName,
        MedicationAdherenceStatus Status, DateTime ScheduledAtUtc, DateTime RecordedAtUtc);
    private sealed record MeasurementContextSource(Guid Id, MeasurementType Type, decimal Value,
        string Unit, Guid? DeviceId, DateTime MeasuredAtUtc);
}

public sealed record PatientSymptomClinicalContextItem(Guid SymptomEntryId, string Symptom, int Severity,
    DateTime ReportedAtUtc, PatientSymptomEpisodeContext? EpisodeProfile,
    PatientSymptomMedicationMatch? NearestPriorMedicationEvent,
    IReadOnlyList<PatientSymptomNearbyMeasurement> NearbyMeasurements);

public sealed record PatientSymptomEpisodeContext(DateTime? OnsetAtUtc, int? DurationMinutes,
    string? BodyLocation, string? PatientReportedTrigger, string? PatientReportedRelief,
    string? AssociatedSymptoms, SymptomActivityImpact ActivityImpact);

public sealed record PatientSymptomMedicationMatch(Guid MedicationEventId, string MedicationName,
    MedicationAdherenceStatus Status, DateTime ScheduledAtUtc, DateTime RecordedAtUtc,
    double MinutesBeforeSymptom);

public sealed record PatientSymptomNearbyMeasurement(Guid MeasurementId, MeasurementType Type, decimal Value,
    string Unit, Guid? DeviceId, DateTime MeasuredAtUtc, double MinutesFromSymptom);

public sealed record PatientSymptomClinicalContext(Guid PatientId, DateTime FromUtc, DateTime ToUtc,
    int MedicationWindowHours, int MeasurementWindowMinutes, int Page, int PageSize, int TotalSymptoms,
    int MedicationEventsConsidered, bool MedicationEventsTruncated, int MeasurementsConsidered,
    bool MeasurementsTruncated, IReadOnlyList<PatientSymptomClinicalContextItem> Items, string Disclaimer);
