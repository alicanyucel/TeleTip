using FluentAssertions;
using MyProject.Domain.Entities;

namespace TeleTip.Tests.Domain.Entities;

public sealed class SmartProfileSnapshotTests
{
    [Fact]
    public void StoreImages_RequiresExplicitImageStorageConsent()
    {
        var snapshot = SmartProfileSnapshot.Create(
            Guid.NewGuid(), "{}", null, null, 0, biometricsConsentGranted: true, imageStorageConsentGranted: false);

        var act = () => snapshot.StoreImages([1, 2, 3], "image/jpeg", null, null);

        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void StoreImages_ExpiresImagesAfterNinetyDays_AndClearRemovesThem()
    {
        var snapshot = SmartProfileSnapshot.Create(
            Guid.NewGuid(), "{}", null, null, 0, biometricsConsentGranted: true, imageStorageConsentGranted: true);
        var now = DateTime.UtcNow;

        snapshot.StoreImages([1, 2, 3], "image/jpeg", [4, 5, 6], "image/png");

        snapshot.HasIdentityImage.Should().BeTrue();
        snapshot.HasBiometricImage.Should().BeTrue();
        snapshot.ImagesExpireAtUtc.Should().BeAfter(now.AddDays(89));
        snapshot.ImagesExpireAtUtc!.Value.Should().BeBefore(now.AddDays(90).AddSeconds(1));

        snapshot.ClearStoredImages();

        snapshot.HasIdentityImage.Should().BeFalse();
        snapshot.HasBiometricImage.Should().BeFalse();
        snapshot.ImagesExpireAtUtc.Should().BeNull();
    }
}
