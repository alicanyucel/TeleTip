using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Farklı cihazlardan gelen yakın zamanlı ölçümlerin farklarını karşılaştırır.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients")]
public sealed class DeviceMeasurementAgreementController(AppDbContext db) : ControllerBase
{
    /// <summary>Aynı hastaya ait farklı cihaz ölçümlerini tür, birim ve zaman yakınlığına göre karşılaştırır.</summary>
    /// <remarks>
    /// Yanıt ölçümlerin klinik doğruluğunu veya cihaz kalibrasyonunu belirlemez. Yalnızca kayıtlı değerler arasındaki
    /// farkı gösterir; farklar otomatik bir uyarı, tanı veya tedavi kararı oluşturmaz.
    /// </remarks>
    [HttpGet("{patientId:guid}/device-measurement-agreement")]
    [ProducesResponseType(typeof(DeviceMeasurementAgreementResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CompareDeviceMeasurements(
        Guid patientId,
        [FromQuery] int windowDays = 30,
        [FromQuery] int matchWindowMinutes = 10,
        CancellationToken ct = default)
    {
        if (windowDays is < 1 or > 90)
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz zaman aralığı.",
                Detail = "windowDays değeri 1 ile 90 arasında olmalıdır."
            });
        if (matchWindowMinutes is < 1 or > 60)
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz karşılaştırma aralığı.",
                Detail = "matchWindowMinutes değeri 1 ile 60 arasında olmalıdır."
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

        var result = DeviceMeasurementAgreementAnalyzer.Analyze(measurements, matchWindowMinutes);
        return Ok(new DeviceMeasurementAgreementResponse(
            patientId,
            generatedAtUtc,
            windowDays,
            dataLimitReached,
            "Ölçüm farkı tek başına cihaz arızası, kalibrasyon sorunu veya klinik risk kanıtı değildir.",
            result));
    }
}

public sealed record DeviceMeasurementAgreementResponse(
    Guid PatientId,
    DateTime GeneratedAtUtc,
    int WindowDays,
    bool DataLimitReached,
    string Disclaimer,
    DeviceMeasurementAgreementResult Result);
