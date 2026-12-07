using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using StackExchange.Redis;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın acil durum bilgisini kısa süreli ve tek kullanımlık erişim kapsülüyle paylaşır.</summary>
[ApiController]
[Route("api/emergency")]
public sealed class EmergencyHandoffCapsulesController(
    AppDbContext db,
    IConnectionMultiplexer redis,
    OfflineRelayEncryptionService offlineRelayEncryption) : ControllerBase
{
    private const string RedisKeyPrefix = "teletip:emergency-handoff-capsule:";
    private const string RedeemScript = "local v=redis.call('GET',KEYS[1]); if v then redis.call('DEL',KEYS[1]); end; return v";
    private const int MinimumLifetimeMinutes = 1;
    private const int MaximumLifetimeMinutes = 10;

    /// <summary>Bluetooth röle paketini şifrelemek için cihazın kullandığı RSA public key'i döndürür.</summary>
    [HttpGet("offline-relay/public-key")]
    [AllowAnonymous]
    [EnableRateLimiting("fixed")]
    [ProducesResponseType(typeof(OfflineRelayPublicKeyResponse), StatusCodes.Status200OK)]
    public IActionResult GetOfflineRelayPublicKey()
    {
        Response.Headers.CacheControl = "no-store";
        return Ok(new OfflineRelayPublicKeyResponse(
            "RSA-OAEP",
            "SHA-256",
            offlineRelayEncryption.PublicKeyPem));
    }

    /// <summary>Yakındaki bir TeleTip cihazından gelen RSA-OAEP şifreli kapsülü çözüp atomik olarak tek kez tüketir.</summary>
    [HttpPost("offline-relay/redeem")]
    [AllowAnonymous]
    [EnableRateLimiting("fixed")]
    [ProducesResponseType(typeof(EmergencyHandoffCapsuleResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status410Gone)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> RedeemOfflineRelay(
        RedeemOfflineRelayRequest request,
        CancellationToken ct)
    {
        string token;
        try
        {
            token = Encoding.UTF8.GetString(offlineRelayEncryption.DecryptBase64(request.CiphertextBase64));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Şifreli acil paket geçersiz.",
                Detail = ex.Message
            });
        }
        catch (CryptographicException)
        {
            return BadRequest(new ProblemDetails { Title = "Şifreli acil paket çözülemedi." });
        }

        return await RedeemCapsule(new RedeemEmergencyHandoffCapsuleRequest(token), ct);
    }

    /// <summary>Hastanın kendi aktif acil çağrısı için kısa ömürlü ve bir defa kullanılabilir paylaşım belirteci üretir.</summary>
    /// <remarks>Hasta açıkça onay vermeli ve acil profil paylaşımını etkinleştirmiş olmalıdır. Belirteç yanıt dışında saklanmaz.</remarks>
    [HttpPost("incidents/{id:guid}/handoff-capsules")]
    [Authorize(Policy = "Patient")]
    [EnableRateLimiting("fixed")]
    [ProducesResponseType(typeof(EmergencyHandoffCapsuleIssuedResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> IssueCapsule(
        Guid id,
        IssueEmergencyHandoffCapsuleRequest request,
        CancellationToken ct)
    {
        if (!request.Confirmed)
            return BadRequest(new ProblemDetails
            {
                Title = "Açık onay gerekli.",
                Detail = "Acil durum bilgilerinin tek kullanımlık olarak paylaşılmasını açıkça onaylamalısınız."
            });
        if (request.LifetimeMinutes is < MinimumLifetimeMinutes or > MaximumLifetimeMinutes)
            return BadRequest(new ProblemDetails
            {
                Title = "Geçersiz geçerlilik süresi.",
                Detail = "Kapsül 1 ile 10 dakika arasında geçerli olabilir."
            });
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            identity.Role != ApiParticipantRole.Patient)
            return Forbid();

        var incident = await db.EmergencyIncidents
            .FirstOrDefaultAsync(item => item.Id == id && item.PatientId == identity.UserId, ct);
        if (incident is null)
            return NotFound();
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict(new ProblemDetails { Title = "Kapalı acil çağrı için kapsül oluşturulamaz." });

        var patient = await db.Patients.FirstOrDefaultAsync(item => item.Id == identity.UserId, ct);
        if (patient is null)
            return NotFound();
        if (!patient.EmergencyProfileSharingEnabled)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Title = "Acil profil paylaşımı kapalı.",
                Detail = "Acil durum profili paylaşımını etkinleştirmeden kapsül oluşturulamaz."
            });

        if (db.CurrentTenantId is not string tenantId)
            return Forbid();

        var issuedAtUtc = DateTime.UtcNow;
        var expiresAtUtc = issuedAtUtc.AddMinutes(request.LifetimeMinutes);
        var capsule = new EmergencyHandoffCapsulePayload(id, identity.UserId, tenantId, issuedAtUtc, expiresAtUtc);
        var database = redis.GetDatabase();
        string? token = null;
        string? redisKey = null;

        for (var attempt = 0; attempt < 3; attempt++)
        {
            token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
            redisKey = GetRedisKey(token);
            bool stored;
            try
            {
                stored = await database.StringSetAsync(
                    redisKey,
                    JsonSerializer.Serialize(capsule),
                    TimeSpan.FromMinutes(request.LifetimeMinutes),
                    When.NotExists);
            }
            catch (RedisException)
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
                {
                    Title = "Acil paylaşım servisi kullanılamıyor."
                });
            }

            if (stored)
                break;
            token = null;
            redisKey = null;
        }

        if (token is null || redisKey is null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
            {
                Title = "Tek kullanımlık belirteç oluşturulamadı."
            });

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            id,
            EmergencyIncidentEventType.EmergencyHandoffCapsuleIssued,
            identity.UserId,
            EmergencyActorRole.Patient,
            $"Patient explicitly issued a one-time emergency handoff capsule expiring at {expiresAtUtc:O}."));

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            await database.KeyDeleteAsync(redisKey);
            throw;
        }

        return StatusCode(StatusCodes.Status201Created, new EmergencyHandoffCapsuleIssuedResponse(
            id,
            token,
            "POST /api/emergency/handoff-capsules/redeem",
            issuedAtUtc,
            expiresAtUtc,
            "Bu belirteç yalnızca bir kez kullanılabilir; yalnızca acil çağrı için gerekli sınırlı bilgileri paylaşır."));
    }

    /// <summary>Geçerli kapsülü atomik olarak tüketir ve hastanın onaylı acil durum özetini bir defa döndürür.</summary>
    /// <remarks>Giriş gerekmez; yüksek entropili belirteç gövde üzerinden gönderilir, URL'ye veya yanıta önbellek başlığı eklenmez.</remarks>
    [HttpPost("handoff-capsules/redeem")]
    [AllowAnonymous]
    [EnableRateLimiting("fixed")]
    [ProducesResponseType(typeof(EmergencyHandoffCapsuleResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status410Gone)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> RedeemCapsule(
        RedeemEmergencyHandoffCapsuleRequest request,
        CancellationToken ct)
    {
        if (request.Token.Length != 43 || request.Token.Any(character =>
                !(char.IsAsciiLetterOrDigit(character) || character is '-' or '_')))
            return BadRequest(new ProblemDetails { Title = "Belirteç biçimi geçersiz." });

        var database = redis.GetDatabase();
        RedisResult capsuleResult;
        try
        {
            capsuleResult = await database.ScriptEvaluateAsync(
                RedeemScript,
                [GetRedisKey(request.Token)]);
        }
        catch (RedisException)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
            {
                Title = "Acil paylaşım servisi kullanılamıyor."
            });
        }

        if (capsuleResult.IsNull)
            return NotFound(new ProblemDetails { Title = "Belirteç bulunamadı, süresi doldu veya daha önce kullanıldı." });

        var capsule = JsonSerializer.Deserialize<EmergencyHandoffCapsulePayload>((string)capsuleResult!);
        if (capsule is null)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
            {
                Title = "Acil paylaşım verisi okunamadı."
            });
        if (capsule.ExpiresAtUtc <= DateTime.UtcNow)
            return StatusCode(StatusCodes.Status410Gone, new ProblemDetails { Title = "Belirtecin süresi dolmuş." });

        var incident = await db.EmergencyIncidents.IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == capsule.IncidentId &&
                item.PatientId == capsule.PatientId && item.TenantId == capsule.TenantId, ct);
        var patient = await db.Patients.IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == capsule.PatientId && item.TenantId == capsule.TenantId, ct);
        if (incident is null || patient is null)
            return NotFound(new ProblemDetails { Title = "Acil paylaşım kaydı bulunamadı." });
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled ||
            !patient.EmergencyProfileSharingEnabled)
            return StatusCode(StatusCodes.Status410Gone, new ProblemDetails
            {
                Title = "Acil çağrı kapatılmış veya hasta paylaşım iznini geri çekmiştir."
            });

        var latestPatientLocation = await db.EmergencyLocationSnapshots.IgnoreQueryFilters()
            .AsNoTracking()
            .Where(item => item.IncidentId == incident.Id && item.TenantId == capsule.TenantId &&
                item.Source == EmergencyLocationSource.Patient)
            .OrderByDescending(item => item.CreatedAt)
            .Select(item => new EmergencyHandoffCapsuleLocation(
                item.Latitude, item.Longitude, item.AccuracyMeters, item.CreatedAt))
            .FirstOrDefaultAsync(ct);
        var ambulance = incident.AmbulanceId is Guid ambulanceId
            ? await db.Ambulances.IgnoreQueryFilters().AsNoTracking()
                .Where(item => item.Id == ambulanceId && item.TenantId == capsule.TenantId)
                .Select(item => new EmergencyHandoffCapsuleAmbulance(item.Name, item.PlateNumber, item.Status))
                .SingleOrDefaultAsync(ct)
            : null;

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.EmergencyHandoffCapsuleRedeemed,
            null,
            EmergencyActorRole.System,
            "A single-use emergency handoff capsule was redeemed; no token or profile values were recorded."));
        await db.SaveChangesAsync(ct);

        Response.Headers.CacheControl = "no-store, no-cache, max-age=0";
        Response.Headers.Pragma = "no-cache";
        return Ok(new EmergencyHandoffCapsuleResponse(
            incident.Id,
            incident.Status,
            new EmergencyHandoffCapsulePatient(
                patient.FirstName,
                patient.LastName,
                patient.DateOfBirth,
                patient.EmergencyAllergies,
                patient.EmergencyMedications,
                patient.EmergencyConditions,
                patient.EmergencyContactName,
                patient.EmergencyContactPhone),
            new EmergencyHandoffCapsuleIncidentLocation(
                incident.Latitude,
                incident.Longitude,
                incident.AccuracyMeters,
                latestPatientLocation?.CapturedAtUtc),
            ambulance,
            capsule.IssuedAtUtc,
            capsule.ExpiresAtUtc,
            "Tek kullanımlık onaylı acil durum özeti; tanı veya 112 sistemine otomatik bildirim değildir."));
    }

    private static string GetRedisKey(string token)
    {
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return RedisKeyPrefix + Convert.ToHexString(digest);
    }
}

public sealed record IssueEmergencyHandoffCapsuleRequest(
    [property: Required] bool Confirmed,
    [property: Range(1, 10)] int LifetimeMinutes = 5);

public sealed record RedeemEmergencyHandoffCapsuleRequest(
    [property: Required, StringLength(43, MinimumLength = 43)] string Token);

public sealed record RedeemOfflineRelayRequest(
    [property: Required, StringLength(800, MinimumLength = 128)] string CiphertextBase64);

public sealed record OfflineRelayPublicKeyResponse(
    string Algorithm,
    string Hash,
    string PublicKeyPem);

public sealed record EmergencyHandoffCapsulePayload(
    Guid IncidentId,
    Guid PatientId,
    string TenantId,
    DateTime IssuedAtUtc,
    DateTime ExpiresAtUtc);

public sealed record EmergencyHandoffCapsuleIssuedResponse(
    Guid IncidentId,
    string Token,
    string RedeemEndpoint,
    DateTime IssuedAtUtc,
    DateTime ExpiresAtUtc,
    string Notice);

public sealed record EmergencyHandoffCapsulePatient(
    string FirstName,
    string LastName,
    DateOnly DateOfBirth,
    string? Allergies,
    string? Medications,
    string? Conditions,
    string? EmergencyContactName,
    string? EmergencyContactPhone);

public sealed record EmergencyHandoffCapsuleLocation(
    double Latitude,
    double Longitude,
    double? AccuracyMeters,
    DateTime CapturedAtUtc);

public sealed record EmergencyHandoffCapsuleIncidentLocation(
    double Latitude,
    double Longitude,
    double? AccuracyMeters,
    DateTime? LastPatientLocationCapturedAtUtc);

public sealed record EmergencyHandoffCapsuleAmbulance(
    string Name,
    string PlateNumber,
    AmbulanceStatus Status);

public sealed record EmergencyHandoffCapsuleResponse(
    Guid IncidentId,
    EmergencyIncidentStatus IncidentStatus,
    EmergencyHandoffCapsulePatient Patient,
    EmergencyHandoffCapsuleIncidentLocation IncidentLocation,
    EmergencyHandoffCapsuleAmbulance? Ambulance,
    DateTime IssuedAtUtc,
    DateTime ExpiresAtUtc,
    string Notice);
