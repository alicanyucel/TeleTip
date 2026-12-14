using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public sealed class SubscriptionPlan : Entity
    {
        private SubscriptionPlan() { }

        public string Code { get; private set; } = default!;
        public string Name { get; private set; } = default!;
        public string Description { get; private set; } = default!;
        public decimal Price { get; private set; }
        public string Currency { get; private set; } = "TRY";
        public int DurationMonths { get; private set; }
        public bool IsActive { get; private set; }

        public static SubscriptionPlan Create(
            string code,
            string name,
            string description,
            decimal price,
            int durationMonths)
        {
            if (string.IsNullOrWhiteSpace(code))
                throw new ArgumentException("Plan code is required.", nameof(code));
            if (durationMonths is not (1 or 3 or 6 or 12))
                throw new ArgumentOutOfRangeException(nameof(durationMonths), "Supported durations are 1, 3, 6 and 12 months.");
            if (price <= 0)
                throw new ArgumentOutOfRangeException(nameof(price), "Price must be greater than zero.");

            return new SubscriptionPlan
            {
                Code = code.Trim().ToUpperInvariant(),
                Name = name.Trim(),
                Description = description.Trim(),
                Price = decimal.Round(price, 2),
                Currency = "TRY",
                DurationMonths = durationMonths,
                IsActive = true
            };
        }

        public void UpdatePrice(decimal price)
        {
            if (price <= 0)
                throw new ArgumentOutOfRangeException(nameof(price), "Price must be greater than zero.");

            var rounded = decimal.Round(price, 2);
            if (Price == rounded)
                return;

            Price = rounded;
            MarkUpdated();
        }
    }
}
