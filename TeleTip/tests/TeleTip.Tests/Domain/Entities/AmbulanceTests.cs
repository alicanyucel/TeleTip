using FluentAssertions;
using MyProject.Domain.Entities;

namespace MyProject.Tests.Domain.Entities;

public sealed class AmbulanceTests
{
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
