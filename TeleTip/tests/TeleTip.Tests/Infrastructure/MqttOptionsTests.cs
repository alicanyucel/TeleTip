using FluentAssertions;
using MyProject.Infrastructure.Messaging.Mqtt;

namespace MyProject.Tests.Infrastructure;

public sealed class MqttOptionsTests
{
    [Fact]
    public void IsValid_ProductionRequiresTlsAndBrokerCredentials()
    {
        var options = new MqttOptions
        {
            Host = "mqtt.example.com",
            Port = 8883,
            Username = "teletip-api",
            Password = "a-32-character-or-longer-production-api-password",
            UseTls = true,
            RequireTls = true
        };

        options.IsValid(isProduction: true).Should().BeTrue();
        options.IsValid(isProduction: false).Should().BeTrue();
    }

    [Fact]
    public void IsValid_ProductionRejectsMissingTlsOrCredentials()
    {
        new MqttOptions
        {
            Host = "mqtt.example.com",
            Port = 8883,
            Username = "teletip-api",
            Password = "a-32-character-or-longer-production-api-password",
            UseTls = true
        }.IsValid(isProduction: true).Should().BeFalse();

        new MqttOptions
        {
            Host = "mqtt.example.com",
            Port = 8883,
            Username = "unexpected-user",
            Password = "a-32-character-or-longer-production-api-password",
            UseTls = true,
            RequireTls = true
        }.IsValid(isProduction: true).Should().BeFalse();

        new MqttOptions
        {
            Host = "mqtt.example.com",
            Port = 1883
        }.IsValid(isProduction: true).Should().BeFalse();
    }

    [Fact]
    public void IsValid_RejectsCredentialsWithoutTls()
    {
        new MqttOptions
        {
            Username = "device-id",
            Password = "device-password"
        }.IsValid(isProduction: false).Should().BeFalse();
    }
}
