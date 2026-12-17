using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.Tokens;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace MyProject.WebAPI.Controllers;

/// <summary>
/// Kullanıcı kaydı ve giriş işlemlerini sağlayan uç noktaları içerir.
/// </summary>
[ApiController]
[Route("api/auth")]
[EnableRateLimiting("fixed")]
public sealed class AuthController(
    AppDbContext db,
    IConfiguration configuration,
    IPasswordHasher<UserAccount> passwordHasher,
    IMemoryCache cache) : ControllerBase
{
    private static readonly string[] SupportedRoles = ["Patient", "Doctor", "Operator"];

    /// <summary>
    /// Yeni bir kullanıcı hesabı oluşturur ve işlem başarılı olursa JWT erişim belirteci döndürür.
    /// Doktor ve operatör hesaplarının oluşturulması için kayıt anahtarı gerekir.
    /// </summary>
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken ct)
    {
        var role = SupportedRoles.FirstOrDefault(value =>
            string.Equals(value, request.Role?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (role is null)
            return BadRequest(new ProblemDetails { Title = "Role must be Patient, Doctor, or Operator." });

        var phoneNumber = request.PhoneNumber.Trim();
        var phoneDigitCount = phoneNumber.Count(char.IsAsciiDigit);
        if (phoneNumber.Length > 30 || phoneDigitCount is < 7 or > 15 ||
            !Regex.IsMatch(phoneNumber, @"^\+?[0-9 ()-]+$"))
            return BadRequest(new ProblemDetails { Title = "Enter a valid phone number with 7 to 15 digits." });

        if (role == "Patient" && request.DateOfBirth is null)
            return BadRequest(new ProblemDetails { Title = "DateOfBirth is required for patient registration." });
        if (role == "Doctor" &&
            (string.IsNullOrWhiteSpace(request.Specialization) || string.IsNullOrWhiteSpace(request.LicenseNumber)))
            return BadRequest(new ProblemDetails { Title = "Specialization and LicenseNumber are required for doctor registration." });
        var tenant = await TenantResolver.ResolveAsync(db, configuration, request.TenantSlug, ct);
        if (tenant is null || !tenant.IsActive)
            return BadRequest(new ProblemDetails { Title = "Kurum bulunamadı veya pasif." });
        var tenantId = tenant.Slug;
        var isDefaultTenant = tenantId == TenantResolver.DefaultSlug(configuration);

        if (role == "Doctor" && !HasValidTenantKey(request.DoctorRegistrationKey, tenant, isDefaultTenant, "Auth:DoctorRegistrationKey"))
            return Forbid();
        if (role == "Operator" && !HasValidTenantKey(request.OperatorRegistrationKey, tenant, isDefaultTenant, "Auth:OperatorRegistrationKey"))
            return Forbid();

        if (role is "Doctor" or "Patient")
        {
            var quotaError = await TenantResolver.CheckQuotaAsync(db, tenant, role, ct);
            if (quotaError is not null)
                return StatusCode(StatusCodes.Status402PaymentRequired, new ProblemDetails { Title = quotaError });
        }

        var email = request.Email.Trim().Normalize(NormalizationForm.FormKC);
        var normalizedEmail = email.ToUpperInvariant();
        if (await db.UserAccounts.IgnoreQueryFilters()
            .AnyAsync(account => account.TenantId == tenantId && account.NormalizedEmail == normalizedEmail && !account.IsDeleted, ct))
            return Conflict(new ProblemDetails { Title = "An account with this email already exists." });

        if (role == "Doctor" && await db.Doctors.IgnoreQueryFilters()
            .AnyAsync(doctor => doctor.LicenseNumber == request.LicenseNumber!.Trim() && !doctor.IsDeleted, ct))
            return Conflict(new ProblemDetails { Title = "A doctor with this license number already exists." });

        var result = UserAccount.Create(email, normalizedEmail, request.FirstName, request.LastName, role);
        if (result.IsFailure)
            return BadRequest(new ProblemDetails { Title = result.Error.Description });

        var account = result.Value;
        account.SetPasswordHash(passwordHasher.HashPassword(account, request.Password));
        account.SetTenant(tenantId);
        db.UserAccounts.Add(account);

        if (role == "Patient")
        {
            var patientResult = Patient.Create(
                request.FirstName,
                request.LastName,
                request.DateOfBirth!.Value,
                phoneNumber,
                email,
                account.Id);
            if (patientResult.IsFailure)
                return BadRequest(new ProblemDetails { Title = patientResult.Error.Description });

            patientResult.Value.SetTenant(tenantId);
            db.Patients.Add(patientResult.Value);
        }
        else if (role == "Doctor")
        {
            var doctorResult = Doctor.Create(
                request.FirstName,
                request.LastName,
                request.Specialization!,
                request.LicenseNumber!,
                phoneNumber,
                email,
                account.Id);
            if (doctorResult.IsFailure)
                return BadRequest(new ProblemDetails { Title = doctorResult.Error.Description });

            doctorResult.Value.SetTenant(tenantId);
            db.Doctors.Add(doctorResult.Value);
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException exception) when (IsUniqueConstraintViolation(exception))
        {
            return Conflict(new ProblemDetails { Title = "An account with the supplied email or license number already exists." });
        }

        return Ok(CreateAuthResponse(account, tenantId));
    }

    /// <summary>
    /// Kullanıcının giriş bilgilerini doğrular ve JWT erişim belirteci döndürür.
    /// </summary>
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        var tenant = await TenantResolver.ResolveAsync(db, configuration, request.TenantSlug, ct);
        if (tenant is null)
            return Unauthorized(new ProblemDetails { Title = "Email or password is incorrect." });
        if (!tenant.IsActive)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails { Title = "Bu kurumun hesabı askıya alınmış." });
        var tenantId = tenant.Slug;
        var normalizedEmail = request.Email.Trim().Normalize(NormalizationForm.FormKC).ToUpperInvariant();
        var account = await db.UserAccounts.IgnoreQueryFilters()
            .SingleOrDefaultAsync(user => user.TenantId == tenantId &&
                user.NormalizedEmail == normalizedEmail && !user.IsDeleted, ct);

        if (account is null || passwordHasher.VerifyHashedPassword(account, account.PasswordHash, request.Password)
            == PasswordVerificationResult.Failed)
            return Unauthorized(new ProblemDetails { Title = "Email or password is incorrect." });

        return Ok(CreateAuthResponse(account, tenantId));
    }

    /// <summary>
    /// QR kod ile giriş için kısa ömürlü, tek kullanımlık bir QR oturumu başlatır.
    /// </summary>
    [AllowAnonymous]
    [HttpPost("qr-session")]
    public IActionResult CreateQrSession()
    {
        var sessionId = Guid.NewGuid().ToString("N");
        var secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        var expiresAtUtc = DateTime.UtcNow.AddMinutes(2);
        var entry = new QrSessionEntry(secret, expiresAtUtc, null);

        cache.Set(QrCacheKey(sessionId), entry, expiresAtUtc);
        return Ok(new QrSessionCreatedResponse(sessionId, secret, expiresAtUtc));
    }

    /// <summary>
    /// QR giriş oturumunun onay durumunu sorgular; onaylandıysa tek seferlik JWT yanıtı döndürür.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("qr-session/{sessionId}")]
    public IActionResult GetQrSessionStatus(string sessionId)
    {
        if (string.IsNullOrWhiteSpace(sessionId) || !cache.TryGetValue<QrSessionEntry>(QrCacheKey(sessionId), out var entry) || entry is null)
            return Ok(new QrSessionStatusResponse("Expired", null, null));

        if (entry.ExpiresAtUtc <= DateTime.UtcNow)
        {
            cache.Remove(QrCacheKey(sessionId));
            return Ok(new QrSessionStatusResponse("Expired", null, null));
        }

        if (entry.Auth is not null)
        {
            cache.Remove(QrCacheKey(sessionId));
            return Ok(new QrSessionStatusResponse("Approved", entry.ExpiresAtUtc, entry.Auth));
        }

        return Ok(new QrSessionStatusResponse("Pending", entry.ExpiresAtUtc, null));
    }

    /// <summary>
    /// Oturumu açık olan kullanıcının QR kod ile başka bir cihazdaki girişi onaylamasını sağlar.
    /// </summary>
    [Authorize]
    [HttpPost("qr-session/{sessionId}/approve")]
    public async Task<IActionResult> ApproveQrSession(string sessionId, [FromBody] ApproveQrSessionRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Unauthorized();

        var key = QrCacheKey(sessionId);
        if (!cache.TryGetValue<QrSessionEntry>(key, out var entry) || entry is null || entry.ExpiresAtUtc <= DateTime.UtcNow)
        {
            cache.Remove(key);
            return NotFound(new ProblemDetails { Title = "QR oturumu bulunamadı veya süresi doldu." });
        }

        if (entry.Auth is not null)
            return Conflict(new ProblemDetails { Title = "QR oturumu zaten onaylandı." });

        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(entry.Secret));
        var suppliedHash = SHA256.HashData(Encoding.UTF8.GetBytes(request.Secret?.Trim() ?? string.Empty));
        if (!CryptographicOperations.FixedTimeEquals(expectedHash, suppliedHash))
            return BadRequest(new ProblemDetails { Title = "QR doğrulama kodu geçersiz." });

        var tenantId = User.FindFirst("tenant_id")?.Value;
        if (string.IsNullOrWhiteSpace(tenantId))
            return Unauthorized();

        var account = await db.UserAccounts.IgnoreQueryFilters()
            .SingleOrDefaultAsync(user => user.Id == identity.UserId && user.TenantId == tenantId && !user.IsDeleted, ct);
        if (account is null)
            return Unauthorized();

        var authResponse = CreateAuthResponse(account, tenantId);
        cache.Set(key, entry with { Auth = authResponse }, entry.ExpiresAtUtc);

        return Ok(new { status = "Approved" });
    }

    private static string QrCacheKey(string sessionId) => $"qr-login:{sessionId}";

    private sealed record QrSessionEntry(string Secret, DateTime ExpiresAtUtc, AuthResponse? Auth);
    public sealed record QrSessionCreatedResponse(string SessionId, string Secret, DateTime ExpiresAtUtc);
    public sealed record QrSessionStatusResponse(string Status, DateTime? ExpiresAtUtc, AuthResponse? Auth);
    public sealed record ApproveQrSessionRequest([Required] string Secret);

    private AuthResponse CreateAuthResponse(UserAccount account, string tenantId)
    {
        var issuer = configuration["Jwt:Issuer"]!;
        var audience = configuration["Jwt:Audience"]!;
        var secretKey = configuration["Jwt:SecretKey"]!;
        var lifetimeMinutes = int.TryParse(configuration["Jwt:AccessTokenMinutes"], out var configuredMinutes)
            ? configuredMinutes
            : 60;
        var expiresAt = DateTime.UtcNow.AddMinutes(lifetimeMinutes);
        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, account.Id.ToString()),
            new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()),
            new Claim(ClaimTypes.Name, $"{account.FirstName} {account.LastName}"),
            new Claim(ClaimTypes.Email, account.Email),
            new Claim(ClaimTypes.Role, account.Role),
            new Claim("tenant_id", tenantId)
        };
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
            SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(issuer, audience, claims, DateTime.UtcNow, expiresAt, credentials);

        return new AuthResponse(new JwtSecurityTokenHandler().WriteToken(token), "Bearer", expiresAt,
            account.Id, account.Email, account.FirstName, account.LastName, account.Role);
    }

    private bool HasValidTenantKey(string? suppliedKey, Tenant tenant, bool isDefaultTenant, string configurationKey)
    {
        if (string.IsNullOrWhiteSpace(suppliedKey))
            return false;
        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(tenant.RegistrationKey));
        var suppliedHash = SHA256.HashData(Encoding.UTF8.GetBytes(suppliedKey.Trim()));
        if (CryptographicOperations.FixedTimeEquals(expectedHash, suppliedHash))
            return true;
        return isDefaultTenant && HasValidRegistrationKey(suppliedKey, configurationKey);
    }

    private bool HasValidRegistrationKey(string? suppliedKey, string configurationKey)
    {
        var configuredKey = configuration[configurationKey];
        if (string.IsNullOrWhiteSpace(configuredKey) || string.IsNullOrWhiteSpace(suppliedKey))
            return false;

        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(configuredKey));
        var suppliedHash = SHA256.HashData(Encoding.UTF8.GetBytes(suppliedKey));
        return CryptographicOperations.FixedTimeEquals(expectedHash, suppliedHash);
    }

    private static bool IsUniqueConstraintViolation(DbUpdateException exception)
    {
        for (Exception? current = exception; current is not null; current = current.InnerException)
        {
            if (current is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
                return true;
        }

        return false;
    }

    /// <summary>
    /// Kullanıcı hesabı oluşturmak için gereken bilgileri içerir.
    /// </summary>
    public sealed class RegisterRequest
    {
        [StringLength(40)]
        public string? TenantSlug { get; init; }

        [Required, StringLength(100, MinimumLength = 1)]
        public string FirstName { get; init; } = string.Empty;

        [Required, StringLength(100, MinimumLength = 1)]
        public string LastName { get; init; } = string.Empty;

        [Required, EmailAddress, StringLength(320)]
        public string Email { get; init; } = string.Empty;

        [Required, MinLength(12), StringLength(128)]
        public string Password { get; init; } = string.Empty;

        [Required, StringLength(20)]
        public string Role { get; init; } = string.Empty;

        public DateOnly? DateOfBirth { get; init; }

        [Required, Phone, StringLength(30, MinimumLength = 7)]
        public string PhoneNumber { get; init; } = string.Empty;

        [StringLength(150)]
        public string? Specialization { get; init; }

        [StringLength(100)]
        public string? LicenseNumber { get; init; }

        [StringLength(256)]
        public string? DoctorRegistrationKey { get; init; }

        [StringLength(256)]
        public string? OperatorRegistrationKey { get; init; }
    }

    /// <summary>
    /// Giriş için gereken e-posta adresini ve parolayı içerir.
    /// </summary>
    public sealed class LoginRequest
    {
        [StringLength(40)]
        public string? TenantSlug { get; init; }

        [Required, EmailAddress, StringLength(320)]
        public string Email { get; init; } = string.Empty;

        [Required, StringLength(128)]
        public string Password { get; init; } = string.Empty;
    }

    /// <summary>
    /// Başarılı kimlik doğrulama sonucunda verilen JWT'yi ve kullanıcı bilgilerini içerir.
    /// </summary>
    public sealed record AuthResponse(
        string AccessToken,
        string TokenType,
        DateTime ExpiresAtUtc,
        Guid UserId,
        string Email,
        string FirstName,
        string LastName,
        string Role);
}
