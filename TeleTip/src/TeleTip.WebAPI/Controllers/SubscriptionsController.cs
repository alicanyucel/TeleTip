using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Application.Abstractions.Payments;
using MyProject.Infrastructure.Payments;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using Microsoft.Extensions.Options;

namespace MyProject.WebAPI.Controllers
{
    [ApiController]
    [Route("api/subscriptions")]
    [Authorize]
    public sealed class SubscriptionsController(
        AppDbContext db,
        IIyziPaymentService iyziPaymentService,
        IOptions<IyzicoOptions> iyzicoOptions) : ControllerBase
    {
        /// <summary>Aktif aylık, 3 aylık, 6 aylık ve yıllık abonelik planlarını döndürür.</summary>
        [AllowAnonymous]
        [HttpGet("plans")]
        public async Task<IActionResult> GetPlans(CancellationToken cancellationToken)
        {
            await EnsurePlansAsync(cancellationToken);

            var plans = await db.SubscriptionPlans.AsNoTracking()
                .Where(item => item.IsActive)
                .OrderBy(item => item.DurationMonths)
                .Select(item => new SubscriptionPlanResponse(
                    item.Id,
                    item.Code,
                    item.Name,
                    item.Description,
                    item.Price,
                    item.Currency,
                    item.DurationMonths))
                .ToListAsync(cancellationToken);

            return Ok(plans);
        }

        /// <summary>Giriş yapan kullanıcının mevcut abonelik durumunu döndürür.</summary>
        [HttpGet("current")]
        public async Task<IActionResult> GetCurrent(CancellationToken cancellationToken)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Unauthorized();

            var utcNow = DateTime.UtcNow;
            var subscription = await db.Subscriptions.AsNoTracking()
                .Include(item => item.Plan)
                .Where(item => item.UserId == identity.UserId)
                .OrderByDescending(item => item.CreatedAt)
                .FirstOrDefaultAsync(cancellationToken);

            if (subscription is null)
                return Ok(new { hasSubscription = false });

            return Ok(new
            {
                hasSubscription = subscription.IsActive(utcNow),
                subscription = Map(subscription)
            });
        }

        /// <summary>Seçilen plan için Iyzico 3D Secure ödeme sayfasını başlatır.</summary>
        [HttpPost("checkout")]
        public async Task<IActionResult> Checkout(
            [FromBody] SubscriptionCheckoutRequest request,
            CancellationToken cancellationToken)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Unauthorized();

            await EnsurePlansAsync(cancellationToken);

            if (!IsValidIdentityNumber(request.IdentityNumber))
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Geçersiz kimlik numarası",
                    Detail = "Kimlik numarası tam 11 rakamdan oluşmalıdır."
                });

            var plan = await db.SubscriptionPlans
                .FirstOrDefaultAsync(item => item.Code == request.PlanCode.Trim().ToUpperInvariant() && item.IsActive,
                    cancellationToken);

            if (plan is null)
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Abonelik planı bulunamadı",
                    Detail = "İstenen abonelik planı bulunmuyor veya aktif değil."
                });

            var utcNow = DateTime.UtcNow;
            var existing = await db.Subscriptions
                .Include(item => item.Plan)
                .Where(item => item.UserId == identity.UserId && item.Status == SubscriptionStatus.Active)
                .OrderByDescending(item => item.EndsAtUtc)
                .FirstOrDefaultAsync(cancellationToken);

            if (existing is not null && existing.IsActive(utcNow))
                return Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Aktif abonelik zaten var",
                    Detail = $"Mevcut aboneliğiniz {existing.EndsAtUtc:O} tarihine kadar geçerli."
                });

            var iyzico = iyzicoOptions.Value;
            if (string.IsNullOrWhiteSpace(iyzico.ApiKey) ||
                string.IsNullOrWhiteSpace(iyzico.SecretKey) ||
                string.IsNullOrWhiteSpace(iyzico.BaseUrl))
            {
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Ödeme servisi yapılandırılmamış",
                    Detail = "Iyzico ApiKey ve SecretKey bilgileri sunucuda tanımlı değil. Lütfen User Secrets veya ortam değişkenleri ile yapılandırın."
                });
            }

            var subscription = Subscription.Create(identity.UserId, plan);
            db.Subscriptions.Add(subscription);
            await db.SaveChangesAsync(cancellationToken);

            var conversationId = $"sub-{subscription.Id:N}";
            var patient = await db.Patients.AsNoTracking()
                .FirstOrDefaultAsync(item => item.Id == identity.UserId, cancellationToken);
            var doctor = patient is null
                ? await db.Doctors.AsNoTracking().FirstOrDefaultAsync(item => item.Id == identity.UserId, cancellationToken)
                : null;

            var firstName = patient?.FirstName ?? doctor?.FirstName ?? "TeleTip";
            var lastName = patient?.LastName ?? doctor?.LastName ?? "Kullanici";
            var email = patient?.Email ?? doctor?.Email ?? "abonelik@teletip.local";
            var phone = patient?.PhoneNumber ?? doctor?.PhoneNumber;
            var callbackUrl = iyzicoOptions.Value.SuccessRedirectUrl.StartsWith("http", StringComparison.OrdinalIgnoreCase)
                ? $"{Request.Scheme}://{Request.Host}/api/subscriptions/iyzico/callback"
                : $"{Request.Scheme}://{Request.Host}/api/subscriptions/iyzico/callback";

            var checkout = await iyziPaymentService.InitializeCheckoutAsync(new IyziCheckoutRequest(
                subscription.Id,
                conversationId,
                subscription.Id.ToString("D"),
                plan.Price,
                plan.Currency,
                plan.Name,
                new IyziBuyer(identity.UserId.ToString("D"), firstName, lastName, email, phone,
                    HttpContext.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1",
                    NormalizeIdentityNumber(request.IdentityNumber),
                    NormalizeCheckoutText(request.Address, "TeleTip dijital hizmeti"),
                    NormalizeCheckoutText(request.City, "Istanbul"),
                    NormalizeCheckoutText(request.ZipCode, "34000")),
                callbackUrl));

            if (!checkout.IsSuccess || string.IsNullOrWhiteSpace(checkout.Token) || string.IsNullOrWhiteSpace(checkout.PaymentPageUrl))
            {
                subscription.Fail();
                await db.SaveChangesAsync(cancellationToken);
                return StatusCode(StatusCodes.Status502BadGateway, new ProblemDetails
                {
                    Status = StatusCodes.Status502BadGateway,
                    Title = "Iyzico ödeme başlatılamadı",
                    Detail = checkout.ErrorMessage ?? "Iyzico ödeme sayfası başlatılamadı."
                });
            }

            subscription.SetPaymentToken(conversationId, checkout.Token);
            await db.SaveChangesAsync(cancellationToken);

            return Ok(new SubscriptionCheckoutResponse(
                subscription.Id,
                plan.Code,
                plan.Price,
                plan.Currency,
                plan.DurationMonths,
                "Beklemede",
                checkout.PaymentPageUrl));
        }

        /// <summary>Iyzico 3D Secure ödeme sonucunu doğrular ve aboneliği aktifleştirir.</summary>
        [AllowAnonymous]
        [HttpPost("iyzico/callback")]
        public async Task<IActionResult> IyzicoCallback([FromForm] IyzicoCallbackRequest request,
            CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(request.Token))
                return Redirect(iyzicoOptions.Value.FailureRedirectUrl);

            var subscription = await db.Subscriptions
                .Include(item => item.Plan)
                .FirstOrDefaultAsync(item => item.PaymentToken == request.Token, cancellationToken);

            if (subscription is null || string.IsNullOrWhiteSpace(subscription.PaymentConversationId))
                return Redirect(iyzicoOptions.Value.FailureRedirectUrl);

            var result = await iyziPaymentService.RetrieveCheckoutAsync(request.Token, subscription.PaymentConversationId);
            if (!result.IsSuccess ||
                result.BasketId != subscription.Id.ToString("D") ||
                result.PaidPrice != subscription.Plan.Price)
            {
                subscription.Fail();
                await db.SaveChangesAsync(cancellationToken);
                return Redirect(iyzicoOptions.Value.FailureRedirectUrl);
            }

            subscription.Activate(subscription.PaymentConversationId, result.PaymentId ?? request.Token, DateTime.UtcNow);
            await db.SaveChangesAsync(cancellationToken);
            return Redirect(iyzicoOptions.Value.SuccessRedirectUrl);
        }

        /// <summary>Giriş yapan kullanıcının kendi aboneliğini iptal eder.</summary>
        [HttpPost("{id:guid}/cancel")]
        public async Task<IActionResult> Cancel(Guid id, CancellationToken cancellationToken)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Unauthorized();

            var subscription = await db.Subscriptions
                .Include(item => item.Plan)
                .FirstOrDefaultAsync(item => item.Id == id && item.UserId == identity.UserId,
                    cancellationToken);

            if (subscription is null)
                return NotFound();

            subscription.Cancel(DateTime.UtcNow);
            await db.SaveChangesAsync(cancellationToken);
            return Ok(Map(subscription));
        }

        /// <summary>Beklemedeki aboneliğin planını günceller.</summary>
        [HttpPut("{id:guid}")]
        public async Task<IActionResult> UpdatePlan(
            Guid id,
            [FromBody] UpdateSubscriptionPlanRequest request,
            CancellationToken cancellationToken)
        {
            if (!ConsultationAccess.TryGetIdentity(User, out var identity))
                return Unauthorized();

            await EnsurePlansAsync(cancellationToken);

            var subscription = await db.Subscriptions
                .Include(item => item.Plan)
                .FirstOrDefaultAsync(item => item.Id == id && item.UserId == identity.UserId,
                    cancellationToken);
            if (subscription is null)
                return NotFound();
            if (subscription.Status != SubscriptionStatus.Pending)
                return Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Yalnızca beklemedeki abonelik güncellenebilir."
                });

            var plan = await db.SubscriptionPlans
                .FirstOrDefaultAsync(item => item.Code == request.PlanCode.Trim().ToUpperInvariant() && item.IsActive,
                    cancellationToken);
            if (plan is null)
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Abonelik planı bulunamadı"
                });

            subscription.ChangePlan(plan);
            await db.SaveChangesAsync(cancellationToken);
            return Ok(Map(subscription));
        }

        private async Task EnsurePlansAsync(CancellationToken cancellationToken)
        {
            var plans = new[]
            {
                SubscriptionPlan.Create("MONTHLY", "Aylık", "1 aylık TeleTip aboneliği", 299m, 1),
                SubscriptionPlan.Create("QUARTERLY", "3 Aylık", "3 aylık TeleTip aboneliği", 799m, 3),
                SubscriptionPlan.Create("SEMI_ANNUAL", "6 Aylık", "6 aylık TeleTip aboneliği", 1499m, 6),
                SubscriptionPlan.Create("YEARLY", "Yıllık", "12 aylık TeleTip aboneliği", 2600m, 12)
            };

            foreach (var plan in plans)
            {
                var existing = await db.SubscriptionPlans.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(item => item.Code == plan.Code, cancellationToken);
                if (existing is null)
                    db.SubscriptionPlans.Add(plan);
                else if (existing.Price != plan.Price)
                    existing.UpdatePrice(plan.Price);
            }

            await db.SaveChangesAsync(cancellationToken);
        }

        private static bool IsValidIdentityNumber(string? value)
            => !string.IsNullOrWhiteSpace(value) && value.Length == 11 && value.All(char.IsDigit);

        private static string NormalizeIdentityNumber(string? value)
            => value?.Trim() ?? string.Empty;

        private static string SubscriptionStatusText(SubscriptionStatus status)
            => status switch
            {
                SubscriptionStatus.Pending => "Beklemede",
                SubscriptionStatus.Active => "Aktif",
                SubscriptionStatus.Cancelled => "İptal edildi",
                SubscriptionStatus.Expired => "Süresi doldu",
                SubscriptionStatus.Failed => "Başarısız",
                _ => "Bilinmiyor"
            };

        private static string NormalizeCheckoutText(string? value, string fallback)
            => string.IsNullOrWhiteSpace(value) ? fallback : value.Trim();

        private static SubscriptionResponse Map(Subscription subscription)
            => new(
                subscription.Id,
                subscription.Plan.Code,
                subscription.Plan.Name,
                SubscriptionStatusText(subscription.Status),
                subscription.StartedAtUtc,
                subscription.EndsAtUtc,
                subscription.CancelledAtUtc,
                subscription.PaymentId);

        public sealed record SubscriptionPlanResponse(
            Guid Id,
            string Code,
            string Name,
            string Description,
            decimal Price,
            string Currency,
            int DurationMonths);

        public sealed record SubscriptionCheckoutRequest(
            string PlanCode,
            string IdentityNumber,
            string? Address,
            string? City,
            string? ZipCode);

        public sealed record UpdateSubscriptionPlanRequest(string PlanCode);

        public sealed record SubscriptionCheckoutResponse(
            Guid SubscriptionId,
            string PlanCode,
            decimal Price,
            string Currency,
            int DurationMonths,
            string Status,
            string PaymentPageUrl);

        public sealed record IyzicoCallbackRequest(string Token);

        public sealed record SubscriptionResponse(
            Guid Id,
            string PlanCode,
            string PlanName,
            string Status,
            DateTime? StartedAtUtc,
            DateTime? EndsAtUtc,
            DateTime? CancelledAtUtc,
            string? PaymentId);
    }
}
