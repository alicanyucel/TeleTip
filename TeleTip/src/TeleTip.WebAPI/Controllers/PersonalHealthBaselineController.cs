using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>
/// Hastanın ölçümlerini kendi geçmiş verileriyle karşılaştıran kişisel eğilim analizini sunar.
/// </summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class PersonalHealthBaselineController(AppDbContext db) : ControllerBase
{
    /// <summary>
    /// Son ölçümleri, aynı hastanın geçmiş ölçümlerinden hesaplanan kişisel taban değerle karşılaştırır.
    /// </summary>
    /// <remarks>
    /// Bu araştırma amaçlı eğilim özeti tanı veya tedavi önerisi değildir; klinik eşik kullanmaz ve
    /// sağlık profesyonelinin değerlendirmesinin yerine geçmez. En az beş geçmiş ölçüm yoksa yeterli
    /// veri bulunmadığı belirtilir.
    /// </remarks>
    [HttpGet("{patientId:guid}/personal-baseline")]
    [ProducesResponseType(typeof(PersonalBaselineResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetPersonalBaseline(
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

        var asOfUtc = DateTime.UtcNow;
        var windowStartUtc = asOfUtc.AddDays(-windowDays);
        var measurements = await db.HealthMeasurements
            .AsNoTracking()
            .Where(item => item.PatientId == patientId &&
                item.MeasuredAt >= windowStartUtc && item.MeasuredAt <= asOfUtc)
            .OrderByDescending(item => item.MeasuredAt)
            .Take(50_000)
            .ToListAsync(ct);

        var metrics = PersonalHealthBaselineAnalyzer.Analyze(measurements, asOfUtc, windowDays);
        return Ok(new PersonalBaselineResponse(
            patientId,
            asOfUtc,
            windowDays,
            measurements.Count == 50_000,
            "Kişisel geçmiş ölçümlere dayalı istatistiksel eğilim özeti; tanı veya klinik risk değerlendirmesi değildir.",
            metrics));
    }
}

public sealed record PersonalBaselineResponse(
    Guid PatientId,
    DateTime GeneratedAtUtc,
    int WindowDays,
    bool DataLimitReached,
    string Disclaimer,
    IReadOnlyList<PersonalBaselineMetric> Metrics);
