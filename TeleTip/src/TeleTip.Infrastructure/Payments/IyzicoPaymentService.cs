using Iyzipay;
using Iyzipay.Model;
using Iyzipay.Request;
using Microsoft.Extensions.Options;
using MyProject.Application.Abstractions.Payments;

namespace MyProject.Infrastructure.Payments;

public sealed class IyzicoPaymentService(IOptions<IyzicoOptions> options) : IIyziPaymentService
{
    private readonly IyzicoOptions _options = options.Value;

    public async Task<IyziCheckoutResult> InitializeCheckoutAsync(IyziCheckoutRequest request)
    {
        ValidateConfiguration();

        var iyziRequest = new CreateCheckoutFormInitializeRequest
        {
            Locale = "tr",
            ConversationId = request.ConversationId,
            Price = request.Price.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture),
            PaidPrice = request.Price.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture),
            Currency = "TRY",
            BasketId = request.BasketId,
            PaymentGroup = "SUBSCRIPTION",
            CallbackUrl = request.CallbackUrl,
            EnabledInstallments = [1],
            Buyer = new Buyer
            {
                Id = request.Buyer.Id,
                Name = request.Buyer.Name,
                Surname = request.Buyer.Surname,
                Email = request.Buyer.Email,
                GsmNumber = request.Buyer.GsmNumber,
                IdentityNumber = request.Buyer.IdentityNumber,
                RegistrationAddress = request.Buyer.Address,
                City = request.Buyer.City,
                Country = "Turkey",
                Ip = request.Buyer.IpAddress,
                ZipCode = request.Buyer.ZipCode,
                RegistrationDate = DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm:ss")
            },
            ShippingAddress = new Address
            {
                ContactName = $"{request.Buyer.Name} {request.Buyer.Surname}",
                Description = request.Buyer.Address,
                City = request.Buyer.City,
                Country = "Turkey",
                ZipCode = request.Buyer.ZipCode
            },
            BillingAddress = new Address
            {
                ContactName = $"{request.Buyer.Name} {request.Buyer.Surname}",
                Description = request.Buyer.Address,
                City = request.Buyer.City,
                Country = "Turkey",
                ZipCode = request.Buyer.ZipCode
            },
            BasketItems =
            [
                new BasketItem
                {
                    Id = request.BasketId,
                    Name = request.ProductName,
                    Category1 = "Subscription",
                    ItemType = "VIRTUAL",
                    Price = request.Price.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture)
                }
            ]
        };

        var result = await CheckoutFormInitialize.Create(iyziRequest, CreateOptions());
        if (result.Status?.Equals("success", StringComparison.OrdinalIgnoreCase) != true)
            return new IyziCheckoutResult(false, null, null, result.ErrorMessage ?? "Iyzico checkout could not be initialized.");

        return new IyziCheckoutResult(true, result.Token, result.PaymentPageUrl, null);
    }

    public async Task<IyziPaymentResult> RetrieveCheckoutAsync(string token, string conversationId)
    {
        ValidateConfiguration();

        var request = new RetrieveCheckoutFormRequest
        {
            Locale = "tr",
            Token = token,
            ConversationId = conversationId
        };

        var result = await CheckoutForm.Retrieve(request, CreateOptions());
        if (result.Status?.Equals("success", StringComparison.OrdinalIgnoreCase) != true)
            return new IyziPaymentResult(false, null, null, null, result.Status, result.ErrorMessage);

        var success = result.PaymentStatus?.Equals("SUCCESS", StringComparison.OrdinalIgnoreCase) == true;
        decimal? paidPrice = decimal.TryParse(result.PaidPrice,
            System.Globalization.NumberStyles.Number,
            System.Globalization.CultureInfo.InvariantCulture,
            out var parsedPrice)
            ? parsedPrice
            : null;

        return new IyziPaymentResult(success, result.PaymentId, paidPrice, result.BasketId, result.PaymentStatus, success ? null : result.ErrorMessage);
    }

    private Iyzipay.Options CreateOptions()
        => new()
        {
            ApiKey = _options.ApiKey,
            SecretKey = _options.SecretKey,
            BaseUrl = _options.BaseUrl
        };

    private void ValidateConfiguration()
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey) ||
            string.IsNullOrWhiteSpace(_options.SecretKey) ||
            string.IsNullOrWhiteSpace(_options.BaseUrl))
            throw new InvalidOperationException("Configure Iyzico:ApiKey, Iyzico:SecretKey and Iyzico:BaseUrl using User Secrets or environment variables.");
    }
}
