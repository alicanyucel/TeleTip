namespace MyProject.WebAPI.Options;

public sealed class TurnServerOptions
{
    public const string SectionName = "Turn";

    public string[] Urls { get; set; } = [];
    public string? SharedSecret { get; set; }
    public int CredentialTtlMinutes { get; set; } = 60;

    public bool IsValid(bool requireSecureTurn = false)
    {
        if (Urls.Length == 0)
            return !requireSecureTurn;

        var validUrls = Urls.All(url => url.StartsWith("turn:", StringComparison.OrdinalIgnoreCase) ||
                                        url.StartsWith("turns:", StringComparison.OrdinalIgnoreCase));
        var hasStrongSecret = !string.IsNullOrWhiteSpace(SharedSecret) &&
            System.Text.Encoding.UTF8.GetByteCount(SharedSecret) >= 32;
        return validUrls && hasStrongSecret && CredentialTtlMinutes is >= 1 and <= 1440 &&
            (!requireSecureTurn || (Urls.All(url => url.StartsWith("turns:", StringComparison.OrdinalIgnoreCase)) &&
                                    CredentialTtlMinutes <= 60));
    }
}
