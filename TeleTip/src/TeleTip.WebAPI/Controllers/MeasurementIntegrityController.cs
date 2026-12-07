using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Sağlık ölçümlerinin kaynağı ve zaman damgaları için teknik tutarlılık raporu sunar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class MeasurementIntegrityController(AppDbContext db) : ControllerBase
{
    private const int MaximumAnalyzedMeasurements = 50_000;

    /// <summary>Belirtilen aralıktaki olası mükerrer, kaynağı belirsiz ve zaman damgası tutarsız ölçümleri listeler.</summary>
    /// <remarks>
    /// Denetim yalnızca teknik metadata ve birebir aynı tür/birim/değer/zaman ölçümlerini karşılaştırır.
    /// Klinik doğruluk, cihaz kalibrasyonu veya hasta riski hakkında hüküm vermez; verileri değiştirmez.
    /// </remarks>
    [HttpGet("{patientId:guid}/measurement-integrity")]
    [ProducesResponseType(typeof(MeasurementIntegrityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMeasurementIntegrity(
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

        var analyzedAtUtc = DateTime.UtcNow;
        var startUtc = fromUtc.UtcDateTime;
        var endUtc = toUtc.UtcDateTime;
        var measurements = await db.HealthMeasurements
            .AsNoTracking()
            .Where(item => item.PatientId == patientId &&
                item.MeasuredAt >= startUtc && item.MeasuredAt <= endUtc)
            .OrderByDescending(item => item.MeasuredAt)
            .Take(MaximumAnalyzedMeasurements + 1)
            .ToListAsync(ct);

        var dataLimitReached = measurements.Count > MaximumAnalyzedMeasurements;
        if (dataLimitReached)
            measurements.RemoveAt(measurements.Count - 1);

        var deviceIds = measurements
            .Where(item => item.DeviceId.HasValue)
            .Select(item => item.DeviceId!.Value)
            .Distinct()
            .ToArray();
        var deviceActivity = await db.IoTDevices
            .AsNoTracking()
            .Where(device => deviceIds.Contains(device.Id))
            .ToDictionaryAsync(device => device.Id, device => device.IsActive, ct);

        var report = MeasurementIntegrityAnalyzer.Analyze(measurements, deviceActivity, analyzedAtUtc);
        return Ok(new MeasurementIntegrityResponse(
            patientId,
            startUtc,
            endUtc,
            analyzedAtUtc,
            dataLimitReached,
            "Bu teknik veri denetimi tanı, klinik risk değerlendirmesi veya cihaz kalibrasyon sonucu değildir.",
            report));
    }
}

public sealed record MeasurementIntegrityResponse(
    Guid PatientId,
    DateTime FromUtc,
    DateTime ToUtc,
    DateTime AnalyzedAtUtc,
    bool DataLimitReached,
    string Disclaimer,
    MeasurementIntegrityReport Report);
