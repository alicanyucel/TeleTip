using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize]
[Route("api/smart-profile")]
public sealed class SmartProfileController(
    AppDbContext db,
    IDataProtectionProvider dataProtectionProvider) : ControllerBase
{
    private const long MaxImageSizeBytes = 10 * 1024 * 1024;
    private const long MaxCombinedImageSizeBytes = 20 * 1024 * 1024 + 64 * 1024;
    private readonly IDataProtector _imageProtector = dataProtectionProvider.CreateProtector("TeleTip.SmartProfileImage.v1");

    [HttpPost("snapshots")]
    public async Task<IActionResult> SaveSnapshot(
        SaveSmartProfileSnapshotRequest request,
        CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            db.CurrentTenantId is not string tenantId)
            return Forbid();
        if (!request.BiometricsConsentGranted)
            return BadRequest(new ProblemDetails { Title = "Biyometrik veri işleme onayı gereklidir." });

        string ocrJson;
        try
        {
            var allowedFields = new[] { "firstName", "lastName", "dateOfBirth" };
            var safeOcrFields = (request.OcrFields ?? new Dictionary<string, string>())
                .Where(item => allowedFields.Contains(item.Key, StringComparer.OrdinalIgnoreCase))
                .ToDictionary(
                    item => item.Key,
                    item => item.Value?.Trim().Length > 200 ? item.Value.Trim()[..200] : item.Value?.Trim() ?? string.Empty,
                    StringComparer.OrdinalIgnoreCase);
            ocrJson = System.Text.Json.JsonSerializer.Serialize(safeOcrFields);
        }
        catch
        {
            return BadRequest(new ProblemDetails { Title = "OCR alanları geçerli JSON biçiminde olmalıdır." });
        }

        if (request.CarbonFootprintKg is < 0 or > 100000)
            return BadRequest(new ProblemDetails { Title = "Geçersiz karbon ayak izi değeri." });

        var snapshot = SmartProfileSnapshot.Create(
            identity.UserId,
            ocrJson,
            request.EmotionLabel?.Trim(),
            request.EmotionScore,
            request.CarbonFootprintKg,
            request.BiometricsConsentGranted,
            request.ImageStorageConsentGranted);
        snapshot.SetTenant(tenantId);
        db.SmartProfileSnapshots.Add(snapshot);
        await db.SaveChangesAsync(ct);

        return Ok(Map(snapshot));
    }

    [HttpPost("snapshots/{snapshotId:guid}/images")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxCombinedImageSizeBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaxCombinedImageSizeBytes)]
    public async Task<IActionResult> StoreImages(
        Guid snapshotId,
        [FromForm] StoreSmartProfileImagesRequest request,
        CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (request.IdentityImage is null && request.BiometricImage is null)
            return BadRequest(new ProblemDetails { Title = "En az bir görsel seçilmelidir." });

        var snapshot = await db.SmartProfileSnapshots
            .SingleOrDefaultAsync(item => item.Id == snapshotId && item.UserId == identity.UserId, ct);
        if (snapshot is null)
            return NotFound();
        if (!snapshot.ImageStorageConsentGranted)
            return BadRequest(new ProblemDetails { Title = "Görsel saklama için açık onay gereklidir." });
        if (snapshot.HasIdentityImage || snapshot.HasBiometricImage)
            return Conflict(new ProblemDetails { Title = "Bu profil kaydında görseller zaten saklanıyor." });

        var (identityImage, identityError) = await ProtectImageAsync(request.IdentityImage, ct);
        if (identityError is not null)
            return BadRequest(new ProblemDetails { Title = identityError });
        var (biometricImage, biometricError) = await ProtectImageAsync(request.BiometricImage, ct);
        if (biometricError is not null)
            return BadRequest(new ProblemDetails { Title = biometricError });

        snapshot.StoreImages(
            identityImage?.EncryptedContent,
            identityImage?.ContentType,
            biometricImage?.EncryptedContent,
            biometricImage?.ContentType);
        await db.SaveChangesAsync(ct);
        return Ok(Map(snapshot));
    }

    [HttpGet("snapshots/{snapshotId:guid}/images/{kind}")]
    public async Task<IActionResult> GetStoredImage(Guid snapshotId, string kind, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var snapshot = await db.SmartProfileSnapshots
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == snapshotId && item.UserId == identity.UserId, ct);
        if (snapshot is null || snapshot.ImagesExpireAtUtc <= DateTime.UtcNow)
            return NotFound();

        var (encryptedImage, contentType) = kind switch
        {
            "identity" => (snapshot.IdentityImageEncrypted, snapshot.IdentityImageContentType),
            "biometric" => (snapshot.BiometricImageEncrypted, snapshot.BiometricImageContentType),
            _ => (null, null)
        };
        if (encryptedImage is null || contentType is null)
            return NotFound();

        var image = _imageProtector.Unprotect(encryptedImage);
        Response.Headers["Cache-Control"] = "no-store";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return File(image, contentType);
    }

    [HttpGet("snapshots")]
    public async Task<IActionResult> GetSnapshots(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var now = DateTime.UtcNow;
        var snapshots = await db.SmartProfileSnapshots
            .AsNoTracking()
            .Where(item => item.UserId == identity.UserId)
            .OrderByDescending(item => item.CreatedAt)
            .Take(20)
            .Select(item => new SmartProfileSnapshotResponse(
                item.Id,
                item.OcrFieldsJson,
                item.EmotionLabel,
                item.EmotionScore,
                item.CarbonFootprintKg,
                item.CreatedAt,
                item.IdentityImageEncrypted != null && item.ImagesExpireAtUtc > now,
                item.BiometricImageEncrypted != null && item.ImagesExpireAtUtc > now,
                item.ImagesExpireAtUtc > now ? item.ImagesExpireAtUtc : null))
            .ToArrayAsync(ct);

        return Ok(snapshots);
    }

    [HttpDelete("snapshots/{snapshotId:guid}")]
    public async Task<IActionResult> DeleteSnapshot(Guid snapshotId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var snapshot = await db.SmartProfileSnapshots
            .SingleOrDefaultAsync(item => item.Id == snapshotId && item.UserId == identity.UserId, ct);
        if (snapshot is null)
            return NotFound();

        snapshot.ClearStoredImages();
        snapshot.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<(ProtectedImage? Image, string? Error)> ProtectImageAsync(IFormFile? file, CancellationToken ct)
    {
        if (file is null)
            return (null, null);
        if (file.Length is <= 0 or > MaxImageSizeBytes)
            return (null, "Her görsel 10 MB'tan küçük ve boş olmayan bir dosya olmalıdır.");

        var content = new byte[checked((int)file.Length)];
        try
        {
            await using var stream = file.OpenReadStream();
            var offset = 0;
            while (offset < content.Length)
            {
                var read = await stream.ReadAsync(content.AsMemory(offset), ct);
                if (read == 0)
                    return (null, "Görsel dosyası tam olarak okunamadı.");
                offset += read;
            }

            var contentType = DetectImageContentType(content);
            if (contentType is null)
                return (null, "Yalnızca JPEG, PNG veya WebP görselleri saklanabilir.");

            return (new ProtectedImage(_imageProtector.Protect(content), contentType), null);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(content);
        }
    }

    private static string? DetectImageContentType(ReadOnlySpan<byte> content)
    {
        if (content.Length >= 3 && content[0] == 0xff && content[1] == 0xd8 && content[2] == 0xff)
            return "image/jpeg";
        if (content.Length >= 8 && content[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a }))
            return "image/png";
        if (content.Length >= 12 &&
            content[..4].SequenceEqual("RIFF"u8) &&
            content.Slice(8, 4).SequenceEqual("WEBP"u8))
            return "image/webp";
        return null;
    }

    private static SmartProfileSnapshotResponse Map(SmartProfileSnapshot snapshot) => new(
        snapshot.Id,
        snapshot.OcrFieldsJson,
        snapshot.EmotionLabel,
        snapshot.EmotionScore,
        snapshot.CarbonFootprintKg,
        snapshot.CreatedAt,
        snapshot.HasIdentityImage,
        snapshot.HasBiometricImage,
        snapshot.ImagesExpireAtUtc);

    private sealed record ProtectedImage(byte[] EncryptedContent, string ContentType);
}

public sealed record SaveSmartProfileSnapshotRequest(
    Dictionary<string, string>? OcrFields,
    string? EmotionLabel,
    decimal? EmotionScore,
    decimal CarbonFootprintKg,
    bool BiometricsConsentGranted,
    bool ImageStorageConsentGranted);

public sealed record StoreSmartProfileImagesRequest(
    IFormFile? IdentityImage,
    IFormFile? BiometricImage);

public sealed record SmartProfileSnapshotResponse(
    Guid Id,
    string OcrFieldsJson,
    string? EmotionLabel,
    decimal? EmotionScore,
    decimal CarbonFootprintKg,
    DateTime CreatedAt,
    bool HasIdentityImage,
    bool HasBiometricImage,
    DateTime? ImagesExpireAtUtc);
