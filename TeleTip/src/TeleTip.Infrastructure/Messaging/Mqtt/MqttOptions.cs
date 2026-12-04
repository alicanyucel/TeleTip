namespace MyProject.Infrastructure.Messaging.Mqtt
{
    public sealed class MqttOptions
    {
        public const string SectionName = "Mqtt";

        public string Host { get; set; } = "127.0.0.1";
        public int Port { get; set; } = 1883;
        public string ClientId { get; set; } = "teletip-api";
        public string? Username { get; set; }
        public string? Password { get; set; }
        public bool UseTls { get; set; }
        public bool RequireTls { get; set; }
        public string TopicFilter { get; set; } = "teletip/tenants/+/patients/+/devices/+/measurements";

        public bool IsValid(bool isProduction)
        {
            var hasUsername = !string.IsNullOrWhiteSpace(Username);
            var hasPassword = !string.IsNullOrWhiteSpace(Password);
            var hasStrongPassword = Password is { Length: >= 32 };
            return !string.IsNullOrWhiteSpace(Host) && Port is > 0 and <= 65535 &&
                !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(TopicFilter) &&
                hasUsername == hasPassword && (!hasUsername || UseTls) &&
                (!isProduction || (UseTls && RequireTls && Username == "teletip-api" && hasStrongPassword));
        }
    }
}
