namespace MyProject.Infrastructure.Payments;

public sealed class IyzicoOptions
{
    public const string SectionName = "Iyzico";
    public string ApiKey { get; set; } = string.Empty;
    public string SecretKey { get; set; } = string.Empty;
    public string BaseUrl { get; set; } = "https://sandbox-api.iyzipay.com";
    public string SuccessRedirectUrl { get; set; } = "/subscriptions/success";
    public string FailureRedirectUrl { get; set; } = "/subscriptions/failure";
}
