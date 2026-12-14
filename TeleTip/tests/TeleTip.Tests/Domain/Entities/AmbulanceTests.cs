using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class AmbulanceTests
{
    [Theory]
    [InlineData("")]
    [InlineData("123456")]
    [InlineData("1234567x")]
    [InlineData("1234567890123456")]
    public void Create_InvalidPhone_ShouldFail(string phoneNumber)
    {
        var result = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0, phoneNumber);
        result.IsFailure.Should().BeTrue();
    }

    [Fact]
    public void Create_ValidPhone_ShouldTrimAndStoreIt()
    {
        var result = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0, " +90 555 123 45 67 ");
        result.Value.PhoneNumber.Should().Be("+90 555 123 45 67");
    }

    [Fact]
    public void SetDeviceTokenHash_ShouldStoreOnlyHash()
    {
        var ambulance = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0).Value;
        var tokenHash = new string('A', 64);

        ambulance.SetDeviceTokenHash(tokenHash);

        ambulance.DeviceTokenHash.Should().Be(tokenHash);
    }

    [Theory]
    [InlineData("")]
    [InlineData("invalid")]
    public void SetDeviceTokenHash_InvalidHash_ShouldThrow(string tokenHash)
    {
        var ambulance = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0).Value;

        var act = () => ambulance.SetDeviceTokenHash(tokenHash);

        act.Should().Throw<ArgumentException>();
        ambulance.DeviceTokenHash.Should().BeNull();
    }

    [Fact]
    public void UpdateAvailability_ShouldNormalizeCapabilitiesAndSetStatus()
    {
        var ambulance = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0).Value;

        ambulance.UpdateAvailability(true, ["  oxygen  ", "OXYGEN", "AED"]);

        ambulance.Status.Should().Be(AmbulanceStatus.Available);
        ambulance.Capabilities.Should().Equal("oxygen", "AED");
    }

    [Fact]
    public void RecordHeartbeat_ShouldSetHeartbeatTimestamp()
    {
        var ambulance = Ambulance.Create("Ambulance 1", "34 ABC 123", 41.0, 29.0).Value;

        ambulance.RecordHeartbeat();

        ambulance.LastHeartbeatAt.Should().NotBeNull();
    }
}
