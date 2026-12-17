using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using MyProject.Application.Abstractions.MultiTenancy;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using NSubstitute;

namespace MyProject.Tests.WebAPI;

public sealed class TenantResolverTests
{
    private static AppDbContext CreateDb(string? tenantId = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var tenantService = Substitute.For<ITenantService>();
        tenantService.GetCurrentTenantId().Returns(tenantId);
        return new AppDbContext(options, Substitute.For<IPublisher>(), tenantService);
    }

    private static IConfiguration Config() => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["Auth:TenantId"] = "tenant-1" }).Build();

    [Fact]
    public async Task Resolve_BlankSlug_CreatesAndReturnsDefaultTenant()
    {
        await using var db = CreateDb();
        var tenant = await TenantResolver.ResolveAsync(db, Config(), null, default);

        Assert.NotNull(tenant);
        Assert.Equal("tenant-1", tenant!.Slug);
        Assert.Null(await TenantResolver.ResolveAsync(db, Config(), "unknown-clinic", default));
    }

    [Fact]
    public async Task CheckQuota_FreePlanDoctorLimit_BlocksExtraDoctor()
    {
        await using var db = CreateDb();
        var tenant = Tenant.Create("clinic-a", "A");
        db.Tenants.Add(tenant);
        for (var i = 0; i < 2; i++)
        {
            var account = UserAccount.Create($"d{i}@x.com", $"D{i}@X.COM", "D", "R", "Doctor").Value;
            account.SetPasswordHash("hash");
            account.SetTenant("clinic-a");
            db.UserAccounts.Add(account);
        }
        var other = UserAccount.Create("o@x.com", "O@X.COM", "O", "T", "Doctor").Value;
        other.SetPasswordHash("hash");
        other.SetTenant("clinic-b");
        db.UserAccounts.Add(other);
        await db.SaveChangesAsync();

        Assert.NotNull(await TenantResolver.CheckQuotaAsync(db, tenant, "Doctor", default));
        Assert.Null(await TenantResolver.CheckQuotaAsync(db, tenant, "Patient", default));
    }

    [Fact]
    public async Task TenantFilter_HidesOtherTenantsAccounts()
    {
        var dbName = Guid.NewGuid().ToString();
        var options = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(dbName).Options;
        var seedService = Substitute.For<ITenantService>();
        seedService.GetCurrentTenantId().Returns((string?)null);
        await using (var seed = new AppDbContext(options, Substitute.For<IPublisher>(), seedService))
        {
            var mine = UserAccount.Create("m@x.com", "M@X.COM", "M", "E", "Patient").Value;
            var theirs = UserAccount.Create("t@x.com", "T@X.COM", "T", "H", "Patient").Value;
            mine.SetPasswordHash("hash");
            theirs.SetPasswordHash("hash");
            mine.SetTenant("clinic-a");
            theirs.SetTenant("clinic-b");
            seed.UserAccounts.AddRange(mine, theirs);
            await seed.SaveChangesAsync();
        }

        var service = Substitute.For<ITenantService>();
        service.GetCurrentTenantId().Returns("clinic-a");
        await using var db = new AppDbContext(options, Substitute.For<IPublisher>(), service);
        var visible = await db.UserAccounts.ToListAsync();
        Assert.Single(visible);
        Assert.Equal("clinic-a", visible[0].TenantId);
    }
}
