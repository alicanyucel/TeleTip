using Microsoft.AspNetCore.Http;
using MyProject.Application.Abstractions.MultiTenancy;

namespace MyProject.Infrastructure.MultiTenancy
{
    internal sealed class TenantService(IHttpContextAccessor httpContextAccessor) : ITenantService
    {
        public string? GetCurrentTenantId()
        {
            var principal = httpContextAccessor.HttpContext?.User;
            if (principal?.Identity?.IsAuthenticated != true)
                return null;

            var tenantIds = principal.FindAll("tenant_id")
                .Select(claim => claim.Value)
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Distinct(StringComparer.Ordinal)
                .Take(2)
                .ToArray();

            return tenantIds.Length == 1 ? tenantIds[0] : null;
        }
    }
}
