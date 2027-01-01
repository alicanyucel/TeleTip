using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class SmartProfileSnapshot : Entity
{
    private SmartProfileSnapshot() { }

    public Guid UserId { get; private set; }
    public string OcrFieldsJson { get; private set; } = "{}";
    public string? EmotionLabel { get; private set; }
    public decimal? EmotionScore { get; private set; }
    public decimal CarbonFootprintKg { get; private set; }
    public bool BiometricsConsentGranted { get; private set; }
    public DateTime ConsentedAtUtc { get; private set; }
    public bool ImageStorageConsentGranted { get; private set; }
    public DateTime? ImageStorageConsentedAtUtc { get; private set; }
    public byte[]? IdentityImageEncrypted { get; private set; }
    public string? IdentityImageContentType { get; private set; }
    public byte[]? BiometricImageEncrypted { get; private set; }
    public string? BiometricImageContentType { get; private set; }
    public DateTime? ImagesExpireAtUtc { get; private set; }

    public bool HasIdentityImage => IdentityImageEncrypted is not null;
    public bool HasBiometricImage => BiometricImageEncrypted is not null;

    public static SmartProfileSnapshot Create(
        Guid userId,
        string ocrFieldsJson,
        string? emotionLabel,
        decimal? emotionScore,
        decimal carbonFootprintKg,
        bool biometricsConsentGranted,
        bool imageStorageConsentGranted)
    {
        if (userId == Guid.Empty)
            throw new ArgumentException("User id is required.", nameof(userId));
        if (!biometricsConsentGranted)
            throw new InvalidOperationException("Biometric consent is required.");
        if (carbonFootprintKg < 0)
            throw new ArgumentOutOfRangeException(nameof(carbonFootprintKg));

        return new SmartProfileSnapshot
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            OcrFieldsJson = ocrFieldsJson,
            EmotionLabel = emotionLabel,
            EmotionScore = emotionScore is >= 0 and <= 1 ? emotionScore : null,
            CarbonFootprintKg = carbonFootprintKg,
            BiometricsConsentGranted = true,
            ConsentedAtUtc = DateTime.UtcNow,
            ImageStorageConsentGranted = imageStorageConsentGranted,
            ImageStorageConsentedAtUtc = imageStorageConsentGranted ? DateTime.UtcNow : null
        };
    }

    public void StoreImages(
        byte[]? identityImageEncrypted,
        string? identityImageContentType,
        byte[]? biometricImageEncrypted,
        string? biometricImageContentType)
    {
        if (!ImageStorageConsentGranted)
            throw new InvalidOperationException("Image storage consent is required.");
        if (identityImageEncrypted is null && biometricImageEncrypted is null)
            throw new ArgumentException("At least one image is required.");
        if (HasIdentityImage || HasBiometricImage)
            throw new InvalidOperationException("Images are already stored for this snapshot.");
        if ((identityImageEncrypted is null) != (identityImageContentType is null) ||
            (biometricImageEncrypted is null) != (biometricImageContentType is null))
            throw new ArgumentException("Image content and content type must be provided together.");

        IdentityImageEncrypted = identityImageEncrypted;
        IdentityImageContentType = identityImageContentType;
        BiometricImageEncrypted = biometricImageEncrypted;
        BiometricImageContentType = biometricImageContentType;
        ImagesExpireAtUtc = DateTime.UtcNow.AddDays(90);
        MarkUpdated();
    }

    public void ClearStoredImages()
    {
        IdentityImageEncrypted = null;
        IdentityImageContentType = null;
        BiometricImageEncrypted = null;
        BiometricImageContentType = null;
        ImagesExpireAtUtc = null;
        MarkUpdated();
    }
}
