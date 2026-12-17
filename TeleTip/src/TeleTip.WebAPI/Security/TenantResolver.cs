using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;

namespace MyProject.WebAPI.Security;

public sealed record TenantUsage(int Doctors, int Patients, int Devices);

public static class TenantResolver
{
    public static string DefaultSlug(IConfiguration configuration)
    {
        var configured = configuration["Auth:TenantId"];
        return string.IsNullOrWhiteSpace(configured) ? "tenant-1" : configured.Trim();
    }

    /// <summary>Boş slug varsayılan kiracıyı seçer; varsayılan kiracı kaydı yoksa ilk kullanımda oluşturulur.</summary>
    public static async Task<Tenant?> ResolveAsync(AppDbContext db, IConfiguration configuration, string? slug, CancellationToken ct)
    {
        var defaultSlug = DefaultSlug(configuration);
        var normalized = string.IsNullOrWhiteSpace(slug) ? defaultSlug : slug.Trim().ToLowerInvariant();

        var tenant = await db.Tenants.FirstOrDefaultAsync(item => item.Slug == normalized, ct);
        if (tenant is not null || normalized != defaultSlug)
            return tenant;

        tenant = Tenant.Create(defaultSlug, configuration["Tenant:DefaultName"] ?? "TeleTip", "PRO");
        db.Tenants.Add(tenant);
        await db.SaveChangesAsync(ct);
        return tenant;
    }

    public static async Task<TenantUsage> GetUsageAsync(AppDbContext db, string tenantId, CancellationToken ct)
    {
        var doctors = await db.UserAccounts.IgnoreQueryFilters()
            .CountAsync(item => item.TenantId == tenantId && !item.IsDeleted && item.Role == "Doctor", ct);
        var patients = await db.UserAccounts.IgnoreQueryFilters()
            .CountAsync(item => item.TenantId == tenantId && !item.IsDeleted && item.Role == "Patient", ct);
        var devices = await db.IoTDevices.IgnoreQueryFilters()
            .CountAsync(item => item.TenantId == tenantId && !item.IsDeleted, ct);
        return new TenantUsage(doctors, patients, devices);
    }

    /// <summary>Kota aşılmışsa hata mesajı, aksi halde null döner.</summary>
    public static async Task<string?> CheckQuotaAsync(AppDbContext db, Tenant tenant, string resource, CancellationToken ct)
    {
        var plan = TenantPlans.Find(tenant.PlanCode) ?? TenantPlans.All[0];
        var usage = await GetUsageAsync(db, tenant.Slug, ct);
        var (used, limit) = resource switch
        {
            "Doctor" => (usage.Doctors, plan.MaxDoctors),
            "Patient" => (usage.Patients, plan.MaxPatients),
            "Device" => (usage.Devices, plan.MaxDevices),
            _ => (0, TenantPlans.Unlimited)
        };

        return used >= limit
            ? $"'{plan.Name}' planının {resource.ToLowerInvariant()} kotası ({limit}) doldu. Planı yükseltin."
            : null;
    }
}
