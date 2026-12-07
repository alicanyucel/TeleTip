using System.Globalization;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Yetkili hastanın sağlık kayıtlarını FHIR R4 Bundle biçiminde dışa aktarır.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class FhirExportController(AppDbContext db) : ControllerBase
{
    private const int MaximumRecordsPerResource = 1_000;

    /// <summary>Hasta, gözlem, görüşme, reçete ve rapor kaynaklarını tek bir FHIR R4 koleksiyon paketi olarak döndürür.</summary>
    /// <remarks>
    /// Tarih aralığı en fazla 90 gündür. Her kaynak türünden en fazla 1.000 kayıt alınır;
    /// kesilme olursa FHIR Bundle uzantısında bildirilir. Bilinmeyen terminoloji kodları uydurulmaz.
    /// </remarks>
    [HttpGet("{patientId:guid}/fhir-r4-bundle")]
    [Produces("application/fhir+json", "application/json")]
    [ProducesResponseType(typeof(FhirBundle), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ExportFhirBundle(
        Guid patientId,
        [FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc,
        CancellationToken ct = default)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > TimeSpan.FromDays(90))
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz zaman aralığı.",
                Detail = "fromUtc ve toUtc geçerli olmalı; aralık 90 günü aşmamalıdır."
            });
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (!await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct))
            return NotFound();

        var patientData = await db.Patients.AsNoTracking()
            .Where(item => item.Id == patientId)
            .Select(item => new
            {
                item.Id,
                item.FirstName,
                item.LastName,
                item.DateOfBirth,
                item.Email,
                item.PhoneNumber
            })
            .SingleOrDefaultAsync(ct);
        if (patientData is null)
            return NotFound();

        var patient = new FhirPatient(
            "Patient",
            patientData.Id.ToString(),
            [new FhirHumanName("official", [patientData.FirstName], patientData.LastName)],
            patientData.DateOfBirth.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            BuildTelecom(patientData.Email, patientData.PhoneNumber));

        var startUtc = fromUtc.UtcDateTime;
        var endUtc = toUtc.UtcDateTime;
        var orderedEntries = new List<(DateTime OccurredAtUtc, FhirBundleEntry Entry)>();
        var truncated = false;

        var observations = await db.HealthMeasurements.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.MeasuredAt >= startUtc && item.MeasuredAt <= endUtc)
            .OrderByDescending(item => item.MeasuredAt)
            .Take(MaximumRecordsPerResource + 1)
            .Select(item => new
            {
                item.Id, item.Type, item.Value, item.Unit, item.MeasuredAt
            })
            .ToListAsync(ct);
        truncated |= TrimOverflow(observations);
        foreach (var item in observations)
        {
            var resource = new FhirObservation(
                "Observation", item.Id.ToString(), "final",
                new FhirCodeableConcept(item.Type.ToString()),
                new FhirQuantity(item.Value, item.Unit),
                PatientReference(patientId), FormatUtc(item.MeasuredAt));
            orderedEntries.Add((item.MeasuredAt, Entry(item.Id, resource)));
        }

        var consultations = await db.TelemedicineConsultations.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.ScheduledAt >= startUtc && item.ScheduledAt <= endUtc)
            .OrderByDescending(item => item.ScheduledAt)
            .Take(MaximumRecordsPerResource + 1)
            .Select(item => new { item.Id, item.DoctorId, item.Status, item.ScheduledAt })
            .ToListAsync(ct);
        truncated |= TrimOverflow(consultations);
        foreach (var item in consultations)
        {
            var resource = new FhirEncounter(
                "Encounter", item.Id.ToString(), MapEncounterStatus(item.Status),
                new FhirCodeableConcept("virtual"), PatientReference(patientId),
                [new FhirEncounterParticipant(new FhirReference($"Practitioner/{item.DoctorId}"))],
                new FhirPeriod(FormatUtc(item.ScheduledAt), null));
            orderedEntries.Add((item.ScheduledAt, Entry(item.Id, resource)));
        }

        var prescriptions = await db.Prescriptions.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.IssuedAt >= startUtc && item.IssuedAt <= endUtc)
            .OrderByDescending(item => item.IssuedAt)
            .Take(MaximumRecordsPerResource + 1)
            .Select(item => new
            {
                item.Id, item.DoctorId, item.MedicationName, item.Dosage, item.Instructions, item.IssuedAt
            })
            .ToListAsync(ct);
        truncated |= TrimOverflow(prescriptions);
        foreach (var item in prescriptions)
        {
            var resource = new FhirMedicationRequest(
                "MedicationRequest", item.Id.ToString(), "unknown", "order",
                new FhirCodeableConcept(item.MedicationName), PatientReference(patientId),
                new FhirReference($"Practitioner/{item.DoctorId}"), FormatUtc(item.IssuedAt),
                [new FhirDosageInstruction($"{item.Dosage}. {item.Instructions}")]);
            orderedEntries.Add((item.IssuedAt, Entry(item.Id, resource)));
        }

        var reports = await db.MedicalReports.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.IssuedAt >= startUtc && item.IssuedAt <= endUtc)
            .OrderByDescending(item => item.IssuedAt)
            .Take(MaximumRecordsPerResource + 1)
            .Select(item => new { item.Id, item.Title, item.Content, item.IssuedAt })
            .ToListAsync(ct);
        truncated |= TrimOverflow(reports);
        foreach (var item in reports)
        {
            var resource = new FhirDiagnosticReport(
                "DiagnosticReport", item.Id.ToString(), "unknown",
                new FhirCodeableConcept(item.Title), PatientReference(patientId),
                FormatUtc(item.IssuedAt), item.Content);
            orderedEntries.Add((item.IssuedAt, Entry(item.Id, resource)));
        }

        var entries = new List<FhirBundleEntry>(orderedEntries.Count + 1)
        {
            Entry(patientId, patient)
        };
        entries.AddRange(orderedEntries
            .OrderBy(item => item.OccurredAtUtc)
            .ThenBy(item => item.Entry.FullUrl, StringComparer.Ordinal)
            .Select(item => item.Entry));

        var bundle = new FhirBundle(
            "Bundle",
            "collection",
            FormatUtc(DateTime.UtcNow),
            entries.Count,
            truncated
                ? [new FhirExtension("urn:teletip:fhir:StructureDefinition:export-truncated", true)]
                : null,
            entries);
        return new ContentResult
        {
            Content = System.Text.Json.JsonSerializer.Serialize(bundle),
            ContentType = "application/fhir+json; charset=utf-8",
            StatusCode = StatusCodes.Status200OK
        };
    }

    private static bool TrimOverflow<T>(List<T> items)
    {
        if (items.Count <= MaximumRecordsPerResource)
            return false;
        items.RemoveAt(items.Count - 1);
        return true;
    }

    private static IReadOnlyList<FhirContactPoint> BuildTelecom(string? email, string? phone)
    {
        var contacts = new List<FhirContactPoint>();
        if (!string.IsNullOrWhiteSpace(phone))
            contacts.Add(new FhirContactPoint("phone", phone));
        if (!string.IsNullOrWhiteSpace(email))
            contacts.Add(new FhirContactPoint("email", email));
        return contacts;
    }

    private static string MapEncounterStatus(ConsultationStatus status) => status switch
    {
        ConsultationStatus.Scheduled => "planned",
        ConsultationStatus.InProgress => "in-progress",
        ConsultationStatus.Completed => "finished",
        ConsultationStatus.Cancelled => "cancelled",
        _ => "unknown"
    };

    private static FhirReference PatientReference(Guid patientId) => new($"urn:uuid:{patientId}");

    private static FhirBundleEntry Entry(Guid id, object resource) =>
        new($"urn:uuid:{id}", resource);

    private static string FormatUtc(DateTime value) =>
        DateTime.SpecifyKind(value, DateTimeKind.Utc).ToString("O", CultureInfo.InvariantCulture);
}

public sealed record FhirBundle(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("timestamp")] string Timestamp,
    [property: JsonPropertyName("total")] int Total,
    [property: JsonPropertyName("extension")] IReadOnlyList<FhirExtension>? Extension,
    [property: JsonPropertyName("entry")] IReadOnlyList<FhirBundleEntry> Entry);

public sealed record FhirBundleEntry(
    [property: JsonPropertyName("fullUrl")] string FullUrl,
    [property: JsonPropertyName("resource")] object Resource);

public sealed record FhirExtension(
    [property: JsonPropertyName("url")] string Url,
    [property: JsonPropertyName("valueBoolean")] bool ValueBoolean);

public sealed record FhirPatient(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("name")] IReadOnlyList<FhirHumanName> Name,
    [property: JsonPropertyName("birthDate")] string BirthDate,
    [property: JsonPropertyName("telecom")] IReadOnlyList<FhirContactPoint> Telecom);

public sealed record FhirHumanName(
    [property: JsonPropertyName("use")] string Use,
    [property: JsonPropertyName("given")] IReadOnlyList<string> Given,
    [property: JsonPropertyName("family")] string Family);

public sealed record FhirContactPoint(
    [property: JsonPropertyName("system")] string System,
    [property: JsonPropertyName("value")] string Value);

public sealed record FhirObservation(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("code")] FhirCodeableConcept Code,
    [property: JsonPropertyName("valueQuantity")] FhirQuantity ValueQuantity,
    [property: JsonPropertyName("subject")] FhirReference Subject,
    [property: JsonPropertyName("effectiveDateTime")] string EffectiveDateTime);

public sealed record FhirQuantity(
    [property: JsonPropertyName("value")] decimal Value,
    [property: JsonPropertyName("unit")] string Unit);

public sealed record FhirCodeableConcept(
    [property: JsonPropertyName("text")] string Text);

public sealed record FhirReference(
    [property: JsonPropertyName("reference")] string Reference);

public sealed record FhirEncounter(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("class")] FhirCodeableConcept Class,
    [property: JsonPropertyName("subject")] FhirReference Subject,
    [property: JsonPropertyName("participant")] IReadOnlyList<FhirEncounterParticipant> Participant,
    [property: JsonPropertyName("period")] FhirPeriod Period);

public sealed record FhirPeriod(
    [property: JsonPropertyName("start")] string Start,
    [property: JsonPropertyName("end")] string? End);

public sealed record FhirEncounterParticipant(
    [property: JsonPropertyName("individual")] FhirReference Individual);

public sealed record FhirMedicationRequest(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("intent")] string Intent,
    [property: JsonPropertyName("medicationCodeableConcept")] FhirCodeableConcept MedicationCodeableConcept,
    [property: JsonPropertyName("subject")] FhirReference Subject,
    [property: JsonPropertyName("requester")] FhirReference Requester,
    [property: JsonPropertyName("authoredOn")] string AuthoredOn,
    [property: JsonPropertyName("dosageInstruction")] IReadOnlyList<FhirDosageInstruction> DosageInstruction);

public sealed record FhirDosageInstruction(
    [property: JsonPropertyName("text")] string Text);

public sealed record FhirDiagnosticReport(
    [property: JsonPropertyName("resourceType")] string ResourceType,
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("status")] string Status,
    [property: JsonPropertyName("code")] FhirCodeableConcept Code,
    [property: JsonPropertyName("subject")] FhirReference Subject,
    [property: JsonPropertyName("effectiveDateTime")] string EffectiveDateTime,
    [property: JsonPropertyName("conclusion")] string Conclusion);
