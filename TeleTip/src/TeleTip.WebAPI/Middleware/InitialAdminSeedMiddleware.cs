using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.WebAPI.Middleware;

public sealed class InitialAdminSeedMiddleware(RequestDelegate next)
{
    private static readonly SemaphoreSlim SeedLock = new(1, 1);
    private static volatile bool _seeded;

    public async Task InvokeAsync(
        HttpContext context,
        AppDbContext db,
        IConfiguration configuration,
        IPasswordHasher<UserAccount> passwordHasher)
    {
        if (!_seeded)
        {
            await SeedLock.WaitAsync(context.RequestAborted);
            try
            {
                if (!_seeded)
                {
                    await EnsureInitialAdminAsync(db, configuration, passwordHasher, context.RequestAborted);
                    _seeded = true;
                }
            }
            finally
            {
                SeedLock.Release();
            }
        }

        await next(context);
    }

    private static async Task EnsureInitialAdminAsync(
        AppDbContext db,
        IConfiguration configuration,
        IPasswordHasher<UserAccount> passwordHasher,
        CancellationToken ct)
    {
        if (await db.UserAccounts.IgnoreQueryFilters().AnyAsync(user => !user.IsDeleted, ct))
            return;

        var tenantId = configuration["Auth:TenantId"];
        if (string.IsNullOrWhiteSpace(tenantId))
            tenantId = "tenant-1";

        var email = (configuration["SeedAdmin:Email"] ?? "admin@teletip.local").Trim().Normalize(NormalizationForm.FormKC);
        var normalizedEmail = email.ToUpperInvariant();
        var password = configuration["SeedAdmin:Password"] ?? "Alican123.";

        var accountResult = UserAccount.Create(email, normalizedEmail, "Ali Can", "Admin", "Admin");
        if (accountResult.IsFailure)
            return;

        var account = accountResult.Value;
        account.SetPasswordHash(passwordHasher.HashPassword(account, password));
        account.SetTenant(tenantId);
        db.UserAccounts.Add(account);

        var doctorResult = Doctor.Create("Ali Can", "Admin", "Genel", "ADMIN-0001", null, email, account.Id);
        if (doctorResult.IsSuccess)
        {
            doctorResult.Value.SetTenant(tenantId);
            db.Doctors.Add(doctorResult.Value);
        }

        var patientResult = Patient.Create("Ali Can", "Admin", new DateOnly(1990, 1, 1), null, email, account.Id);
        if (patientResult.IsSuccess)
        {
            patientResult.Value.SetTenant(tenantId);
            db.Patients.Add(patientResult.Value);
        }

        await db.SaveChangesAsync(ct);
    }
}
