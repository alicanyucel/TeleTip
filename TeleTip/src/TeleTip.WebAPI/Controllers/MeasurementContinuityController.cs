using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastaya ait ölçümlerin sensör ve zaman bazlı veri sürekliliğini raporlar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class MeasurementContinuityController(AppDbContext db) : ControllerBase
{
    /// <summary>Ölçüm sıklığını aynı seri içindeki geçmiş aralıklardan çıkarır ve olağandışı uzun boşlukları gösterir.</summary>
    /// <remarks>
    /// Analiz klinik eşik veya tanı kullanmaz. Olası boşluk, yalnızca o serinin gözlenen ölçüm sıklığına göre
    /// belirlenir; ölçüm cihazının neden veri göndermediğini kanıtlamaz.
    /// </remarks>
    [HttpGet("{patientId:guid}/measurement-continuity")]
    [ProducesResponseType(typeof(MeasurementContinuityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMeasurementContinuity(
        Guid patientId,
        [FromQuery] int windowDays = 30,
        CancellationToken ct = default)
    {
        if (windowDays is < 7 or > 90)
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz zaman aralığı.",
                Detail = "windowDays değeri 7 ile 90 arasında olmalıdır."
            });

        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (!await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct))
            return NotFound();

        var generatedAtUtc = DateTime.UtcNow;
        var windowStartUtc = generatedAtUtc.AddDays(-windowDays);
        var measurements = await db.HealthMeasurements
            .AsNoTracking()
            .Where(item => item.PatientId == patientId &&
                item.MeasuredAt >= windowStartUtc && item.MeasuredAt <= generatedAtUtc)
            .OrderByDescending(item => item.MeasuredAt)
            .Take(50_001)
            .ToListAsync(ct);

        var dataLimitReached = measurements.Count > 50_000;
        if (dataLimitReached)
            measurements.RemoveAt(measurements.Count - 1);

        var metrics = PersonalMeasurementContinuityAnalyzer.Analyze(
            measurements, windowStartUtc, generatedAtUtc);
        return Ok(new MeasurementContinuityResponse(
            patientId,
            generatedAtUtc,
            windowDays,
            dataLimitReached,
            "Bu rapor yalnızca kayıtlı ölçümlerin zaman aralıklarını inceler; tanı, klinik risk değerlendirmesi veya cihaz arızası tespiti değildir.",
            metrics));
    }
}

public sealed record MeasurementContinuityResponse(
    Guid PatientId,
    DateTime GeneratedAtUtc,
    int WindowDays,
    bool DataLimitReached,
    string Disclaimer,
    IReadOnlyList<MeasurementContinuityMetric> Metrics);
