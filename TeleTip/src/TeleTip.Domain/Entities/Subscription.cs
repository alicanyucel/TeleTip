using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities
{
    public enum SubscriptionStatus
    {
        Pending = 0,
        Active = 1,
        Cancelled = 2,
        Expired = 3,
        Failed = 4
    }

    public sealed class Subscription : Entity
    {
        private Subscription() { }

        public Guid UserId { get; private set; }
        public Guid PlanId { get; private set; }
        public SubscriptionStatus Status { get; private set; }
        public DateTime? StartedAtUtc { get; private set; }
        public DateTime? EndsAtUtc { get; private set; }
        public DateTime? CancelledAtUtc { get; private set; }
        public string? PaymentConversationId { get; private set; }
        public string? PaymentToken { get; private set; }
        public string? PaymentId { get; private set; }

        public SubscriptionPlan Plan { get; private set; } = null!;

        public static Subscription Create(Guid userId, SubscriptionPlan plan)
        {
            if (userId == Guid.Empty)
                throw new ArgumentException("User id is required.", nameof(userId));

            return new Subscription
            {
                UserId = userId,
                PlanId = plan.Id,
                Plan = plan,
                Status = SubscriptionStatus.Pending
            };
        }

        public void SetPaymentToken(string paymentConversationId, string paymentToken)
        {
            PaymentConversationId = paymentConversationId;
            PaymentToken = paymentToken;
            Status = SubscriptionStatus.Pending;
            MarkUpdated();
        }

        public void Activate(string paymentConversationId, string paymentId, DateTime activatedAtUtc)
        {
            PaymentConversationId = paymentConversationId;
            PaymentId = paymentId;
            StartedAtUtc = activatedAtUtc;
            EndsAtUtc = Plan.DurationMonths switch
            {
                1 => activatedAtUtc.AddMonths(1),
                3 => activatedAtUtc.AddMonths(3),
                6 => activatedAtUtc.AddMonths(6),
                12 => activatedAtUtc.AddYears(1),
                _ => activatedAtUtc.AddMonths(Plan.DurationMonths)
            };
            Status = SubscriptionStatus.Active;
            MarkUpdated();
        }

        public void Fail()
        {
            Status = SubscriptionStatus.Failed;
            MarkUpdated();
        }

        public void Cancel(DateTime cancelledAtUtc)
        {
            if (Status == SubscriptionStatus.Cancelled)
                return;

            Status = SubscriptionStatus.Cancelled;
            CancelledAtUtc = cancelledAtUtc;
            MarkUpdated();
        }

        public void ChangePlan(SubscriptionPlan plan)
        {
            ArgumentNullException.ThrowIfNull(plan);
            if (Status != SubscriptionStatus.Pending)
                throw new InvalidOperationException("Only pending subscriptions can change plans.");

            PlanId = plan.Id;
            Plan = plan;
            MarkUpdated();
        }

        public void Expire(DateTime utcNow)
        {
            if (EndsAtUtc is not null && EndsAtUtc <= utcNow && Status == SubscriptionStatus.Active)
            {
                Status = SubscriptionStatus.Expired;
                MarkUpdated();
            }
        }

        public bool IsActive(DateTime utcNow)
            => Status == SubscriptionStatus.Active && EndsAtUtc > utcNow;
    }
}
