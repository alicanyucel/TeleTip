namespace MyProject.Application.Abstractions.Payments;

public sealed record IyziBuyer(
    string Id,
    string Name,
    string Surname,
    string Email,
    string? GsmNumber,
    string IpAddress,
    string IdentityNumber,
    string Address,
    string City,
    string ZipCode);

public sealed record IyziCheckoutRequest(
    Guid SubscriptionId,
    string ConversationId,
    string BasketId,
    decimal Price,
    string Currency,
    string ProductName,
    IyziBuyer Buyer,
    string CallbackUrl);

public sealed record IyziCheckoutResult(bool IsSuccess, string? Token, string? PaymentPageUrl, string? ErrorMessage);

public sealed record IyziPaymentResult(bool IsSuccess, string? PaymentId, decimal? PaidPrice, string? BasketId, string? Status, string? ErrorMessage);

public interface IIyziPaymentService
{
    Task<IyziCheckoutResult> InitializeCheckoutAsync(IyziCheckoutRequest request);
    Task<IyziPaymentResult> RetrieveCheckoutAsync(string token, string conversationId);
}
