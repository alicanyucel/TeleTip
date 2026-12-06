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
    /// <summary>Sağlık kaydının güncel sürümünün SHA-256 özetini blockchain'e ekler.</summary>
    /// <remarks>Yeni bir hash mevcut kaydın son sürümü olur; eski blockchain kayıtları silinmez. Kayıt veritabanından okunur ve hassas sağlık verisi zincire gönderilmez.</remarks>
    [HttpPost("{recordType}/{id:guid}/notarize")]
    [HttpPost("{recordType}/{id:guid}")]
    [HttpPut("{recordType}/{id:guid}")]
    [ProducesResponseType(typeof(BlockchainNotarizationResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> NotarizeHealthRecord(string recordType, Guid id, CancellationToken ct)
    {
        if (!TryGetDoctorIdentity(out var identity))
            return Forbid();

        var (payload, error) = await GetCanonicalPayloadAsync(recordType, id, identity, ct);
        if (error is not null)
            return error;

        var normalizedRecordType = recordType.Trim().ToLowerInvariant();
        var result = await notarizer.NotarizeAsync(id, normalizedRecordType, payload!, ct);
        return result.IsFailure ? MapBlockchainError(result.Error) : Ok(result.Value);
    }

    /// <summary>Sağlık kaydının blockchain'deki güncel doğrulama kaydını kimliğine göre getirir.</summary>
    [HttpGet("{recordType}/{id:guid}")]
    [ProducesResponseType(typeof(BlockchainRecordDetails), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> GetHealthRecordRegistration(string recordType, Guid id, CancellationToken ct)
    {
        if (!TryGetDoctorIdentity(out var identity))
            return Forbid();

        var (_, error) = await GetCanonicalPayloadAsync(recordType, id, identity, ct);
        if (error is not null)
            return error;

        var result = await notarizer.GetRegistrationAsync(id, recordType, ct);
        return result.IsFailure ? MapBlockchainError(result.Error) : Ok(result.Value);
    }

    /// <summary>Blockchain kaydını silmek yerine iptal edildi olarak işaretleyen bir işlem ekler.</summary>
    /// <remarks>Blockchain değiştirilemez; kayıt ve geçmiş sürümleri zincirde kalır.</remarks>
    [HttpDelete("{recordType}/{id:guid}")]
    [ProducesResponseType(typeof(BlockchainRecordDetails), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status502BadGateway)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> RevokeHealthRecordRegistration(string recordType, Guid id, CancellationToken ct)
    {
        if (!TryGetDoctorIdentity(out var identity))
            return Forbid();

        var (_, error) = await GetCanonicalPayloadAsync(recordType, id, identity, ct);
        if (error is not null)
            return error;

        var result = await notarizer.RevokeAsync(id, recordType, ct);
        return result.IsFailure ? MapBlockchainError(result.Error) : Ok(result.Value);
    }

    private bool TryGetDoctorIdentity(out ConsultationIdentity identity)
    {
        return ConsultationAccess.TryGetIdentity(User, out identity) && identity.Role == ApiParticipantRole.Doctor;
    }

    private async Task<(string? Payload, IActionResult? Error)> GetCanonicalPayloadAsync(
        string recordType,
        Guid id,
        ConsultationIdentity identity,
        CancellationToken ct)
    {
        var normalizedRecordType = recordType.Trim().ToLowerInvariant();
        switch (normalizedRecordType)
        {
            case "measurement":
            {
                var item = await db.HealthMeasurements.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return (null, NotFound());
                return (JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DeviceId, item.Type, item.Value, item.Unit, item.MeasuredAt, item.CreatedAt, item.UpdatedAt }), null);
            }
            case "prescription":
            {
                var item = await db.Prescriptions.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || item.DoctorId != identity.UserId || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return (null, NotFound());
                return (JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DoctorId, item.ConsultationId, item.MedicationName, item.Dosage, item.Instructions, item.IssuedAt, item.ExpiresAt, item.CreatedAt, item.UpdatedAt }), null);
            }
            case "report":
            {
                var item = await db.MedicalReports.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || item.DoctorId != identity.UserId || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return (null, NotFound());
                return (JsonSerializer.Serialize(new { item.Id, item.PatientId, item.DoctorId, item.ConsultationId, item.Title, item.Content, item.IssuedAt, item.CreatedAt, item.UpdatedAt }), null);
            }
            case "analysis":
            {
                var item = await db.AiAnalyses.AsNoTracking().FirstOrDefaultAsync(record => record.Id == id, ct);
                if (item is null || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
                    return (null, NotFound());
                return (JsonSerializer.Serialize(new { item.Id, item.PatientId, item.ConsultationId, item.Type, item.AnalysisResult, item.RiskScore, item.RequiresDoctorReview, item.AnalyzedAt, item.CreatedAt, item.UpdatedAt }), null);
            }
            default:
                return (null, BadRequest(new ProblemDetails
                {
                    Title = "Desteklenmeyen sağlık kaydı türü.",
                    Detail = "Desteklenen türler: measurement, prescription, report, analysis."
                }));
        }
    }

    private IActionResult MapBlockchainError(MyProject.Domain.Abstractions.Error error) => error.Code switch
    {
        "Validation.Blockchain" => StatusCode(StatusCodes.Status503ServiceUnavailable, error),
        "Blockchain.NotarizationFailed" or "Blockchain.ReadFailed" or "Blockchain.RevocationFailed" =>
            StatusCode(StatusCodes.Status502BadGateway, error),
        "BlockchainRecord.NotFound" => NotFound(error),
        _ => BadRequest(error)
    };
}
