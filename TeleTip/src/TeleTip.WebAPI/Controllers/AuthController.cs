using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.WebAPI.Controllers;

/// <summary>
/// Felhasználói regisztrációt és bejelentkezést kezelő végpontokat biztosít.
/// </summary>
[ApiController]
[Route("api/auth")]
[EnableRateLimiting("fixed")]
public sealed class AuthController(
    AppDbContext db,
    IConfiguration configuration,
    IPasswordHasher<UserAccount> passwordHasher) : ControllerBase
{
    private static readonly string[] SupportedRoles = ["Patient", "Doctor", "Operator"];

    /// <summary>
    /// Új felhasználói fiókot hoz létre, és siker esetén JWT hozzáférési tokent ad vissza.
    /// Az orvos- és operátorfiókok létrehozásához regisztrációs kulcs szükséges.
    /// </summary>
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken ct)
    {
        var role = SupportedRoles.FirstOrDefault(value =>
            string.Equals(value, request.Role?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (role is null)
            return BadRequest(new ProblemDetails { Title = "Role must be Patient, Doctor, or Operator." });

        if (role == "Patient" && request.DateOfBirth is null)
            return BadRequest(new ProblemDetails { Title = "DateOfBirth is required for patient registration." });
        if (role == "Doctor" &&
            (string.IsNullOrWhiteSpace(request.Specialization) || string.IsNullOrWhiteSpace(request.LicenseNumber)))
            return BadRequest(new ProblemDetails { Title = "Specialization and LicenseNumber are required for doctor registration." });
        if (role == "Doctor" && !HasValidRegistrationKey(request.DoctorRegistrationKey, "Auth:DoctorRegistrationKey"))
            return Forbid();
        if (role == "Operator" && !HasValidRegistrationKey(request.OperatorRegistrationKey, "Auth:OperatorRegistrationKey"))
            return Forbid();

        var tenantId = configuration["Auth:TenantId"]!;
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
                request.PhoneNumber,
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
                request.PhoneNumber,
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
    /// Ellenőrzi a felhasználó hitelesítő adatait, majd JWT hozzáférési tokent ad vissza.
    /// </summary>
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        var tenantId = configuration["Auth:TenantId"]!;
        var normalizedEmail = request.Email.Trim().Normalize(NormalizationForm.FormKC).ToUpperInvariant();
        var account = await db.UserAccounts.IgnoreQueryFilters()
            .SingleOrDefaultAsync(user => user.TenantId == tenantId &&
                user.NormalizedEmail == normalizedEmail && !user.IsDeleted, ct);

        if (account is null || passwordHasher.VerifyHashedPassword(account, account.PasswordHash, request.Password)
            == PasswordVerificationResult.Failed)
            return Unauthorized(new ProblemDetails { Title = "Email or password is incorrect." });

        return Ok(CreateAuthResponse(account, tenantId));
    }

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
    /// A felhasználói fiók létrehozásához szükséges adatokat tartalmazza.
    /// </summary>
    public sealed class RegisterRequest
    {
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

        [StringLength(30)]
        public string? PhoneNumber { get; init; }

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
    /// A bejelentkezéshez szükséges e-mail-címet és jelszót tartalmazza.
    /// </summary>
    public sealed class LoginRequest
    {
        [Required, EmailAddress, StringLength(320)]
        public string Email { get; init; } = string.Empty;

        [Required, StringLength(128)]
        public string Password { get; init; } = string.Empty;
    }

    /// <summary>
    /// A sikeres hitelesítés eredményét, a JWT-t és a felhasználói adatokat tartalmazza.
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
