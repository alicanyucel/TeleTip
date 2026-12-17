using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using System.Text;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Route("api/tenants")]
public sealed class TenantsController(
    AppDbContext db,
    IConfiguration configuration,
    IPasswordHasher<UserAccount> passwordHasher) : ControllerBase
{
    public sealed record RegisterTenantRequest(
        [param: Required, StringLength(40, MinimumLength = 3)] string Slug,
        [param: Required, StringLength(200, MinimumLength = 2)] string Name,
        [param: Required, StringLength(100)] string AdminFirstName,
        [param: Required, StringLength(100)] string AdminLastName,
        [param: Required, EmailAddress, StringLength(320)] string AdminEmail,
        [param: Required, MinLength(12), StringLength(128)] string AdminPassword);

    public sealed record UpdateTenantRequest(
        [param: Required, StringLength(200, MinimumLength = 2)] string Name,
        [param: StringLength(7)] string? PrimaryColor,
        [param: StringLength(500)] string? LogoUrl);

    public sealed record ChangePlanRequest([param: Required] string PlanCode);

    [AllowAnonymous]
    [EnableRateLimiting("fixed")]
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterTenantRequest request, CancellationToken ct)
    {
        var slug = request.Slug.Trim().ToLowerInvariant();
        if (!Tenant.IsValidSlug(slug))
            return BadRequest(new ProblemDetails { Title = "Kurum kodu 3-40 karakter; küçük harf, rakam ve tire içermelidir." });
        if (await db.Tenants.IgnoreQueryFilters().AnyAsync(item => item.Slug == slug, ct))
            return Conflict(new ProblemDetails { Title = "Bu kurum kodu zaten kullanılıyor." });

        Tenant tenant;
        try { tenant = Tenant.Create(slug, request.Name, "FREE"); }
        catch (ArgumentException exception) { return BadRequest(new ProblemDetails { Title = exception.Message }); }

        var email = request.AdminEmail.Trim().Normalize(NormalizationForm.FormKC);
        var accountResult = UserAccount.Create(email, email.ToUpperInvariant(), request.AdminFirstName, request.AdminLastName, "Admin");
        if (accountResult.IsFailure)
            return BadRequest(new ProblemDetails { Title = accountResult.Error.Description });

        var account = accountResult.Value;
        account.SetPasswordHash(passwordHasher.HashPassword(account, request.AdminPassword));
        account.SetTenant(slug);

        var doctorResult = Doctor.Create(request.AdminFirstName, request.AdminLastName, "Genel",
            $"ADM-{Guid.NewGuid():N}"[..16].ToUpperInvariant(), null, email, account.Id);
        var patientResult = Patient.Create(request.AdminFirstName, request.AdminLastName, new DateOnly(1990, 1, 1), null, email, account.Id);
        if (doctorResult.IsFailure || patientResult.IsFailure)
            return BadRequest(new ProblemDetails { Title = "Yönetici profili oluşturulamadı." });
        doctorResult.Value.SetTenant(slug);
        patientResult.Value.SetTenant(slug);

        db.Tenants.Add(tenant);
        db.UserAccounts.Add(account);
        db.Doctors.Add(doctorResult.Value);
        db.Patients.Add(patientResult.Value);
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return Conflict(new ProblemDetails { Title = "Kurum kodu veya e-posta zaten kullanılıyor." }); }

        return Ok(new { slug, name = tenant.Name, planCode = tenant.PlanCode });
    }

    [AllowAnonymous]
    [HttpGet("public/{slug}")]
    public async Task<IActionResult> GetPublic(string slug, CancellationToken ct)
    {
        var tenant = await TenantResolver.ResolveAsync(db, configuration, slug, ct);
        return tenant is null || !tenant.IsActive
            ? NotFound()
            : Ok(new { tenant.Slug, tenant.Name, tenant.PrimaryColor, tenant.LogoUrl });
    }

    [AllowAnonymous]
    [HttpGet("plans")]
    public IActionResult GetPlans() => Ok(TenantPlans.All.Select(plan => new
    {
        plan.Code,
        plan.Name,
        maxDoctors = plan.MaxDoctors == TenantPlans.Unlimited ? (int?)null : plan.MaxDoctors,
        maxPatients = plan.MaxPatients == TenantPlans.Unlimited ? (int?)null : plan.MaxPatients,
        maxDevices = plan.MaxDevices == TenantPlans.Unlimited ? (int?)null : plan.MaxDevices,
        plan.AdvancedFeatures
    }));

    [Authorize]
    [HttpGet("current")]
    public async Task<IActionResult> GetCurrent(CancellationToken ct)
    {
        var tenant = await CurrentTenantAsync(ct);
        if (tenant is null)
            return NotFound();

        var plan = TenantPlans.Find(tenant.PlanCode) ?? TenantPlans.All[0];
        var usage = await TenantResolver.GetUsageAsync(db, tenant.Slug, ct);
        var isAdmin = ConsultationAccess.TryGetIdentity(User, out var identity) && identity.IsAdmin;
        return Ok(new
        {
            tenant.Slug,
            tenant.Name,
            tenant.PlanCode,
            planName = plan.Name,
            tenant.PrimaryColor,
            tenant.LogoUrl,
            registrationKey = isAdmin ? tenant.RegistrationKey : null,
            limits = new
            {
                maxDoctors = plan.MaxDoctors == TenantPlans.Unlimited ? (int?)null : plan.MaxDoctors,
                maxPatients = plan.MaxPatients == TenantPlans.Unlimited ? (int?)null : plan.MaxPatients,
                maxDevices = plan.MaxDevices == TenantPlans.Unlimited ? (int?)null : plan.MaxDevices
            },
            usage
        });
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("current")]
    public async Task<IActionResult> Update(UpdateTenantRequest request, CancellationToken ct)
    {
        var tenant = await CurrentTenantAsync(ct);
        if (tenant is null)
            return NotFound();
        try { tenant.UpdateProfile(request.Name, request.PrimaryColor, request.LogoUrl); }
        catch (ArgumentException exception) { return BadRequest(new ProblemDetails { Title = exception.Message }); }
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("current/plan")]
    public async Task<IActionResult> ChangePlan(ChangePlanRequest request, CancellationToken ct)
    {
        var tenant = await CurrentTenantAsync(ct);
        var plan = TenantPlans.Find(request.PlanCode);
        if (tenant is null || plan is null)
            return BadRequest(new ProblemDetails { Title = "Geçersiz plan." });

        var usage = await TenantResolver.GetUsageAsync(db, tenant.Slug, ct);
        if (usage.Doctors > plan.MaxDoctors || usage.Patients > plan.MaxPatients || usage.Devices > plan.MaxDevices)
            return Conflict(new ProblemDetails { Title = "Mevcut kullanım seçilen planın kotasını aşıyor." });

        tenant.ChangePlan(plan.Code);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    [Authorize(Roles = "Admin")]
    [HttpPost("current/registration-key")]
    public async Task<IActionResult> RotateKey(CancellationToken ct)
    {
        var tenant = await CurrentTenantAsync(ct);
        if (tenant is null)
            return NotFound();
        tenant.RotateRegistrationKey();
        await db.SaveChangesAsync(ct);
        return Ok(new { registrationKey = tenant.RegistrationKey });
    }

    private Task<Tenant?> CurrentTenantAsync(CancellationToken ct)
    {
        var tenantId = User.FindFirst("tenant_id")?.Value;
        return string.IsNullOrWhiteSpace(tenantId)
            ? Task.FromResult<Tenant?>(null)
            : TenantResolver.ResolveAsync(db, configuration, tenantId, ct);
    }
}
