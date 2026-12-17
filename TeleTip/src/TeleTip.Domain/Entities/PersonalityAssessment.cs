using MyProject.Domain.Abstractions;

namespace MyProject.Domain.Entities;

public sealed class PersonalityAssessment : Entity
{
    private PersonalityAssessment() { }

    public Guid UserId { get; private set; }
    public DateTime CompletedAtUtc { get; private set; }
    public string AnswersJson { get; private set; } = default!;
    public string ScoresJson { get; private set; } = default!;

    public static PersonalityAssessment Create(
        Guid userId,
        string tenantId,
        string answersJson,
        string scoresJson)
    {
        if (userId == Guid.Empty)
            throw new ArgumentException("User is required.", nameof(userId));
        if (string.IsNullOrWhiteSpace(tenantId))
            throw new ArgumentException("Tenant is required.", nameof(tenantId));
        if (string.IsNullOrWhiteSpace(answersJson))
            throw new ArgumentException("Answers are required.", nameof(answersJson));
        if (string.IsNullOrWhiteSpace(scoresJson))
            throw new ArgumentException("Scores are required.", nameof(scoresJson));

        var assessment = new PersonalityAssessment
        {
            UserId = userId,
            CompletedAtUtc = DateTime.UtcNow,
            AnswersJson = answersJson,
            ScoresJson = scoresJson
        };
        assessment.SetTenant(tenantId);
        return assessment;
    }
}
