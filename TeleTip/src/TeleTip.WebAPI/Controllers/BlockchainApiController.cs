using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Blockchain;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Blockchain üzerinden sağlık kaydı bütünlük doğrulamasını yönetir.</summary>
[ApiController]
[Authorize(Policy = "Doctor")]
[Route("api/blockchain/health-records")]
public sealed class BlockchainController(AppDbContext db, IHealthRecordNotarizer notarizer) : ControllerBase
{
    /// <summary>Sağlık kaydının SHA-256 hash'ini blockchain'e kaydeder.</summary>
    /// <remarks>Kayıt istemciden alınmaz, veritabanından okunur. Hassas sağlık verisi zincire gönderilmez. Desteklenen türler: measurement, prescription, report, analysis.</remarks>
    /// <param name="recordType">measurement, prescription, report veya analysis.</param>
    /// <param name="id">Sağlık kaydının kimliği.</param>
    /// <param name="ct">İstek iptal belirteci.</param>
    /// <response code="200">Hash ve blockchain işlem bilgileri.</response>
    /// <response code="400">Desteklenmeyen tür veya geçersiz kayıt.</response>
    /// <response code="403">Doktor yetkisi yok.</response>
    /// <response code="404">Kayıt yok veya erişim izni yok.</response>
    /// <response code="502">Blockchain ağı işlemi tamamlayamadı.</response>
    /// <response code="503">Blockchain ayarları eksik.</response>
    [HttpPost("{recordType}/{id:guid}/notarize")]
    [ProducesResponseType(typeof(BlockchainNotarizationResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> NotarizeHealthRecord(string recordType, Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var normalizedRecordType = recordType.Trim().ToLowerInvariant();
        string canonicalPayload;

        switch (normalizedRecordType)
        {
            case "measurement":
            {
                var item = await db.HealthMeasurements.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return NotFound();
                canonicalPayload = JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DeviceId, item.Type, item.Value, item.Unit, item.MeasuredAt, item.CreatedAt, item.UpdatedAt });
                break;
            }
            case "prescription":
            {
                var item = await db.Prescriptions.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || item.DoctorId != identity.UserId || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return NotFound();
                canonicalPayload = JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DoctorId, item.ConsultationId, item.MedicationName, item.Dosage, item.Instructions, item.IssuedAt, item.ExpiresAt, item.CreatedAt, item.UpdatedAt });
                break;
            }
            case "report":
            {
                var item = await db.MedicalReports.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || item.DoctorId != identity.UserId || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return NotFound();
                canonicalPayload = JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DoctorId, item.ConsultationId, item.Title, item.Content, item.IssuedAt, item.CreatedAt, item.UpdatedAt });
                break;
            }
            case "analysis":
            {
                var item = await db.AiAnalyses.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return NotFound();
                canonicalPayload = JsonSerializer.Serialize(new { item.Id, item.PatientId, item.ConsultationId, item.Type, item.AnalysisResult, item.RiskScore, item.RequiresDoctorReview, item.AnalyzedAt, item.CreatedAt, item.UpdatedAt });
                break;
            }
            default:
                return BadRequest(new ProblemDetails
                {
                    Title = "Desteklenmeyen sağlık kaydı türü.",
                    Detail = "Desteklenen türler: measurement, prescription, report, analysis."
                });
        }

        var result = await notarizer.NotarizeAsync(id, normalizedRecordType, canonicalPayload, ct);
        if (result.IsFailure)
        {
            return result.Error.Code switch
            {
                "Validation.Blockchain" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                "Blockchain.NotarizationFailed" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                _ => BadRequest(result.Error)
            };
        }

        return Ok(result.Value);
    }
}
