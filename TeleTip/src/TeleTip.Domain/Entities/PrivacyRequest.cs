using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PrivacyRequest : Entity
{
    private PrivacyRequest() { }

    public Guid SubjectId { get; private set; }
    public string SubjectRole { get; private set; } = default!;
    public PrivacyRequestType Type { get; private set; }
    public string Details { get; private set; } = default!;
    public string Status { get; private set; } = "Submitted";

    public static PrivacyRequest Create(Guid subjectId, string subjectRole, PrivacyRequestType type, string details)
    {
        if (subjectId == Guid.Empty)
            throw new ArgumentException("Subject is required.", nameof(subjectId));
        if (string.IsNullOrWhiteSpace(subjectRole))
            throw new ArgumentException("Subject role is required.", nameof(subjectRole));
        if (!Enum.IsDefined(type))
            throw new ArgumentOutOfRangeException(nameof(type));
        if (string.IsNullOrWhiteSpace(details) || details.Trim().Length > 2000)
            throw new ArgumentException("Request details are required and cannot exceed 2,000 characters.", nameof(details));

        return new PrivacyRequest
        {
            SubjectId = subjectId,
            SubjectRole = subjectRole,
            Type = type,
            Details = details.Trim()
        };
    }
}

public enum PrivacyRequestType
{
    Access,
    Correction,
    Deletion
}
