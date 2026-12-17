using System.Text.RegularExpressions;
using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed record TenantPlanLimits(string Code, string Name, int MaxDoctors, int MaxPatients, int MaxDevices, bool AdvancedFeatures);

    public static class TenantPlans
    {
        public const int Unlimited = int.MaxValue;

        public static readonly IReadOnlyList<TenantPlanLimits> All =
        [
            new("FREE", "Ücretsiz", 2, 25, 5, false),
            new("STARTER", "Başlangıç", 10, 250, 50, false),
            new("PRO", "Profesyonel", Unlimited, Unlimited, Unlimited, true)
        ];

        public static TenantPlanLimits? Find(string? code)
            => All.FirstOrDefault(plan => string.Equals(plan.Code, code?.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    public sealed partial class Tenant : Entity
    {
        private Tenant() { }

        public string Slug { get; private set; } = default!;
        public string Name { get; private set; } = default!;
        public string PlanCode { get; private set; } = "FREE";
        public bool IsActive { get; private set; } = true;
        public string? PrimaryColor { get; private set; }
        public string? LogoUrl { get; private set; }
        public string RegistrationKey { get; private set; } = NewRegistrationKey();

        public static string NewRegistrationKey()
            => Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(12));

        public void RotateRegistrationKey()
        {
            RegistrationKey = NewRegistrationKey();
            MarkUpdated();
        }

        public static bool IsValidSlug(string? slug)
            => !string.IsNullOrWhiteSpace(slug) && SlugPattern().IsMatch(slug);

        public static Tenant Create(string slug, string name, string planCode = "FREE")
        {
            var normalized = slug?.Trim().ToLowerInvariant() ?? string.Empty;
            if (!IsValidSlug(normalized))
                throw new ArgumentException("Slug must be 3-40 characters of lowercase letters, digits or hyphens.", nameof(slug));
            if (string.IsNullOrWhiteSpace(name))
                throw new ArgumentException("Tenant name is required.", nameof(name));
            var plan = TenantPlans.Find(planCode) ?? throw new ArgumentException("Unknown plan.", nameof(planCode));

            return new Tenant { Slug = normalized, Name = name.Trim(), PlanCode = plan.Code };
        }

        public void UpdateProfile(string name, string? primaryColor, string? logoUrl)
        {
            if (string.IsNullOrWhiteSpace(name))
                throw new ArgumentException("Tenant name is required.", nameof(name));
            if (!string.IsNullOrWhiteSpace(primaryColor) && !ColorPattern().IsMatch(primaryColor))
                throw new ArgumentException("Color must be a hex value such as #0f766e.", nameof(primaryColor));
            if (!string.IsNullOrWhiteSpace(logoUrl) &&
                !(Uri.TryCreate(logoUrl, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps))
                throw new ArgumentException("Logo must be an https URL.", nameof(logoUrl));

            Name = name.Trim();
            PrimaryColor = string.IsNullOrWhiteSpace(primaryColor) ? null : primaryColor.Trim();
            LogoUrl = string.IsNullOrWhiteSpace(logoUrl) ? null : logoUrl.Trim();
            MarkUpdated();
        }

        public void ChangePlan(string planCode)
        {
            var plan = TenantPlans.Find(planCode) ?? throw new ArgumentException("Unknown plan.", nameof(planCode));
            PlanCode = plan.Code;
            MarkUpdated();
        }

        public void SetActive(bool isActive)
        {
            IsActive = isActive;
            MarkUpdated();
        }

        [GeneratedRegex("^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$")]
        private static partial Regex SlugPattern();

        [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
        private static partial Regex ColorPattern();
    }
}
