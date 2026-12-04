using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MQTTnet;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using System.Buffers;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MyProject.Infrastructure.Messaging.Mqtt
{
    internal sealed class GalaxyWatchMqttConsumer(
        IOptions<MqttOptions> options,
        IServiceScopeFactory scopeFactory,
        ILogger<GalaxyWatchMqttConsumer> logger) : BackgroundService
    {
        private static readonly JsonSerializerOptions PayloadJsonOptions = new(JsonSerializerDefaults.Web)
        {
            Converters = { new JsonStringEnumConverter() }
        };

        private readonly MqttOptions _options = options.Value;
        private IMqttClient? _client;

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            var factory = new MqttClientFactory();
            _client = factory.CreateMqttClient();
            _client.ApplicationMessageReceivedAsync += HandleMessageAsync;

            var builder = new MqttClientOptionsBuilder()
                .WithClientId($"{_options.ClientId}-{Guid.NewGuid():N}")
                .WithTcpServer(_options.Host, _options.Port)
                .WithCleanSession();

            if (!string.IsNullOrWhiteSpace(_options.Username))
                builder.WithCredentials(_options.Username, _options.Password);
            if (_options.UseTls)
                builder.WithTlsOptions(tls => tls.UseTls());

            var mqttOptions = builder.Build();

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    if (!_client.IsConnected)
                    {
                        await _client.ConnectAsync(mqttOptions, stoppingToken);
                        await _client.SubscribeAsync(
                            new MqttTopicFilterBuilder().WithTopic(_options.TopicFilter).Build(),
                            stoppingToken);
                        logger.LogInformation("MQTT telemetry consumer connected to {Host}:{Port}", _options.Host, _options.Port);
                    }

                    await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    logger.LogWarning(exception, "MQTT connection failed. Retrying in 10 seconds.");
                    await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
                }
            }

            if (_client.IsConnected)
                await _client.DisconnectAsync(cancellationToken: CancellationToken.None);
        }

        private async Task HandleMessageAsync(MqttApplicationMessageReceivedEventArgs eventArgs)
        {
            if (!TryParseTopic(eventArgs.ApplicationMessage.Topic, out var tenantId, out var patientId, out var topicDeviceId))
            {
                logger.LogWarning("Ignoring MQTT message with invalid topic {Topic}", eventArgs.ApplicationMessage.Topic);
                return;
            }

            try
            {
                var payload = eventArgs.ApplicationMessage.Payload;
                var message = JsonSerializer.Deserialize<WatchMeasurementMessage>(payload.ToArray(), PayloadJsonOptions);
                if (message is null || message.DeviceId == Guid.Empty || message.DeviceId != topicDeviceId ||
                    message.Value < 0 || string.IsNullOrWhiteSpace(message.Unit))
                {
                    logger.LogWarning("Ignoring invalid MQTT telemetry payload or topic/device mismatch.");
                    return;
                }

                using var scope = scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var registeredDevice = await db.IoTDevices.IgnoreQueryFilters().AnyAsync(device =>
                    device.Id == message.DeviceId && device.PatientId == patientId && device.TenantId == tenantId &&
                    device.IsActive && !device.IsDeleted);
                if (!registeredDevice)
                {
                    logger.LogWarning("Ignoring MQTT telemetry from an unregistered or inactive device.");
                    return;
                }

                var measurement = HealthMeasurement.Create(
                    patientId,
                    message.Type,
                    message.Value,
                    message.Unit,
                    message.MeasuredAt,
                    message.DeviceId);

                if (measurement.IsFailure)
                {
                    logger.LogWarning("Rejected health measurement: {Error}", measurement.Error.Description);
                    return;
                }

                measurement.Value.SetTenant(tenantId);
                db.HealthMeasurements.Add(measurement.Value);
                await db.SaveChangesAsync();
            }
            catch (JsonException exception)
            {
                logger.LogWarning(exception, "Ignoring malformed MQTT telemetry payload.");
            }
            catch (Exception exception)
            {
                logger.LogError(exception, "Failed to persist MQTT telemetry measurement.");
            }
        }

        private static bool TryParseTopic(string topic, out string tenantId, out Guid patientId, out Guid deviceId)
        {
            tenantId = string.Empty;
            patientId = Guid.Empty;
            deviceId = Guid.Empty;
            var segments = topic.Split('/', StringSplitOptions.RemoveEmptyEntries);

            if (segments.Length != 8 ||
                !segments[0].Equals("teletip", StringComparison.OrdinalIgnoreCase) ||
                !segments[1].Equals("tenants", StringComparison.OrdinalIgnoreCase) ||
                !segments[3].Equals("patients", StringComparison.OrdinalIgnoreCase) ||
                !segments[5].Equals("devices", StringComparison.OrdinalIgnoreCase) ||
                !segments[7].Equals("measurements", StringComparison.OrdinalIgnoreCase) ||
                !Guid.TryParse(segments[4], out patientId) ||
                !Guid.TryParse(segments[6], out deviceId))
            {
                return false;
            }

            tenantId = segments[2];
            return !string.IsNullOrWhiteSpace(tenantId);
        }

        public override async Task StopAsync(CancellationToken cancellationToken)
        {
            if (_client?.IsConnected == true)
                await _client.DisconnectAsync(cancellationToken: cancellationToken);

            await base.StopAsync(cancellationToken);
        }
    }
}
