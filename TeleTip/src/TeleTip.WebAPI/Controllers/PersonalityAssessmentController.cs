using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.PersonalityAssessment;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "Patient")]
[Route("api/personality-assessment")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class PersonalityAssessmentController(AppDbContext db) : ControllerBase
{
    private const string Disclaimer =
        "Bu özgün öz değerlendirme tanı koymaz, klinik test değildir ve NEO-PI-R değildir. Sonuçlar yalnızca bu formdaki yanıtlarının özetidir.";

    [HttpGet("questions")]
    [ProducesResponseType(typeof(IReadOnlyList<PersonalityQuestion>), StatusCodes.Status200OK)]
    public IActionResult GetQuestions()
        => Ok(new
        {
            title = "Kişilik Eğilimleri Öz Değerlendirmesi",
            description = "Günlük hayattaki eğilimlerini düşünerek her cümleye ne ölçüde katıldığını seç.",
            questionCount = PersonalityQuestionnaire.QuestionCount,
            estimatedMinutes = 20,
            disclaimer = Disclaimer,
            responseOptions = new[]
            {
                new { value = 1, label = "Hiç bana uymuyor" },
                new { value = 2, label = "Pek bana uymuyor" },
                new { value = 3, label = "Kısmen uyuyor" },
                new { value = 4, label = "Bana uyuyor" },
                new { value = 5, label = "Tam bana uyuyor" }
            },
            questions = PersonalityQuestionnaire.GetQuestions()
        });

    [HttpGet("me/latest")]
    [ProducesResponseType(typeof(PersonalityQuestionnaireResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetLatest(CancellationToken ct)
    {
        if (!TryGetPatient(out var userId))
            return Forbid();

        var result = await db.PersonalityAssessments
            .AsNoTracking()
            .Where(item => item.UserId == userId)
            .OrderByDescending(item => item.CompletedAtUtc)
            .Select(item => item.ScoresJson)
            .FirstOrDefaultAsync(ct);

        return result is null ? Ok(null) : Ok(JsonSerializer.Deserialize<PersonalityQuestionnaireResult>(result));
    }

    [HttpPost("me/results")]
    [ProducesResponseType(typeof(PersonalityQuestionnaireResult), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Submit([FromBody] SubmitPersonalityAssessmentRequest? request, CancellationToken ct)
    {
        if (!TryGetPatient(out var userId))
            return Forbid();

        if (request?.Answers is null || request.Answers.Count != PersonalityQuestionnaire.QuestionCount)
            return BadRequest(new ProblemDetails
            {
                Title = "Yanıtlar tamamlanmadı.",
                Detail = $"Devam etmek için {PersonalityQuestionnaire.QuestionCount} sorunun tamamını yanıtlayın."
            });

        if (request.Answers.Any(answer => answer is null))
            return BadRequest(new ProblemDetails
            {
                Title = "Yanıtlar geçersiz.",
                Detail = "Her soru için bir yanıt seçin."
            });

        var submittedAnswers = request.Answers.Select(answer => answer!).ToArray();
        if (submittedAnswers.Select(answer => answer.QuestionId).Distinct().Count() != PersonalityQuestionnaire.QuestionCount)
            return BadRequest(new ProblemDetails
            {
                Title = "Yanıtlarda tekrar var.",
                Detail = "Her soru için yalnızca bir yanıt gönderilmelidir."
            });

        var knownQuestionIds = PersonalityQuestionnaire.GetQuestions().Select(question => question.Id).ToHashSet();
        if (submittedAnswers.Any(answer => !knownQuestionIds.Contains(answer.QuestionId)))
            return BadRequest(new ProblemDetails
            {
                Title = "Yanıtlar geçersiz.",
                Detail = "Gönderilen sorular bu değerlendirmeye ait değil."
            });
        if (submittedAnswers.Any(answer => answer.Value is < 1 or > 5))
            return BadRequest(new ProblemDetails
            {
                Title = "Yanıtlar geçersiz.",
                Detail = "Her soru için 1 ile 5 arasında bir yanıt seçin."
            });

        var answers = submittedAnswers.ToDictionary(answer => answer.QuestionId, answer => answer.Value);
        var result = PersonalityQuestionnaire.Calculate(answers, DateTime.UtcNow);

        var tenantId = db.CurrentTenantId;
        if (string.IsNullOrWhiteSpace(tenantId))
            return Forbid();

        var answersJson = JsonSerializer.Serialize(submittedAnswers);
        var scoresJson = JsonSerializer.Serialize(result);
        var assessment = PersonalityAssessment.Create(userId, tenantId, answersJson, scoresJson);
        db.PersonalityAssessments.Add(assessment);
        await db.SaveChangesAsync(ct);

        return CreatedAtAction(nameof(GetLatest), null, result);
    }

    private bool TryGetPatient(out Guid userId)
    {
        userId = Guid.Empty;
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return false;
        if (identity.Role != MyProject.WebAPI.Contracts.ConsultationParticipantRole.Patient)
            return false;

        userId = identity.UserId;
        return true;
    }
}

public sealed record SubmitPersonalityAssessmentRequest(IReadOnlyList<PersonalityAnswer?>? Answers);
public sealed record PersonalityAnswer(int QuestionId, int Value);
