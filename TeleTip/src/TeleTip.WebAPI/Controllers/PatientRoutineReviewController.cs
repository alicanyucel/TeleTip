using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın bildirdiği beslenme ve uyku düzenini klinik karar üretmeden özetler.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/routine-review")]
public sealed class PatientRoutineReviewController(ISender sender, AppDbContext db) : ControllerBase
{
    private const int MaximumDaysRepresented = 14;
    private const int MaximumMealEntries = 42;
    private const int MaximumTextLength = 500;

    /// <summary>Gönderilen beslenme/uyku rutinindeki düzenlilik ve eksik veri noktaları için AI destekli özet üretir.</summary>
    [HttpPost]
    public async Task<IActionResult> Review(Guid patientId, PatientRoutineReviewRequest request, CancellationToken ct)
    {
        if (!TryValidateRequest(request, out var validationError))
            return BadRequest(new ProblemDetails { Title = "Rutin bilgileri geçersiz.", Detail = validationError });

        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct))
            return NotFound();

        if (request.ConsultationId is Guid consultationId &&
            !await db.TelemedicineConsultations.AsNoTracking().AnyAsync(consultation =>
                consultation.Id == consultationId && consultation.PatientId == patientId &&
                (identity.Role == ApiParticipantRole.Patient || consultation.DoctorId == identity.UserId), ct))
            return NotFound();

        var routine = new
        {
            source = "patient-reported-routine",
            daysRepresented = request.DaysRepresented,
            meals = request.Meals,
            typicalBedtime = request.TypicalBedtime,
            typicalWakeTime = request.TypicalWakeTime,
            reportedSleepHours = request.ReportedSleepHours,
            sleepQuality = request.SleepQuality,
            nightAwakenings = request.NightAwakenings,
            routineNotes = request.RoutineNotes
        };
        var context = JsonSerializer.Serialize(routine, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        var result = await sender.Send(new GenerateAiAnalysisCommand(patientId, request.ConsultationId,
            AnalysisType.NutritionAndSleepRoutineReview, context), ct);
        if (result.IsFailure)
            return result.Error.Code switch
            {
                "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                _ => BadRequest(result.Error)
            };

        var analysis = await db.AiAnalyses.AsNoTracking()
            .Where(item => item.Id == result.Value && item.PatientId == patientId &&
                item.Type == AnalysisType.NutritionAndSleepRoutineReview)
            .Select(item => new PatientRoutineReviewResponse(item.Id, item.AnalysisResult, item.AnalyzedAt,
                request.DaysRepresented, item.Type))
            .FirstOrDefaultAsync(ct);
        if (analysis is null)
            return StatusCode(StatusCodes.Status502BadGateway, new ProblemDetails
            {
                Status = StatusCodes.Status502BadGateway,
                Title = "Rutin özeti oluşturulamadı."
            });

        return Ok(new
        {
            analysis,
            disclaimer = "Bu özet yalnızca gönderilen öz-bildirim bilgilerine dayanır; beslenme veya uyku bozukluğu tanısı koymaz, kişiye özel diyet/tedavi önermez. Sağlıkla ilgili kararlar için doktor veya diyetisyenle görüşün."
        });
    }

    private static bool TryValidateRequest(PatientRoutineReviewRequest request, out string error)
    {
        if (request.DaysRepresented is < 1 or > MaximumDaysRepresented)
        {
            error = "daysRepresented 1 ile 14 arasında olmalıdır.";
            return false;
        }

        if (request.Meals is { Count: > MaximumMealEntries } ||
            request.Meals is not null && request.Meals.Count > request.DaysRepresented * 6 ||
            request.Meals?.Any(meal => meal is null || string.IsNullOrWhiteSpace(meal.MealName) ||
                meal.MealName.Length > 60 || meal.Description?.Length > MaximumTextLength) == true)
        {
            error = "En fazla 42 öğün kaydı gönderilebilir; her öğün adı 1–60, açıklaması en fazla 500 karakter olmalıdır.";
            return false;
        }

        if (request.ReportedSleepHours is < 0 or > 24 || request.SleepQuality is < 1 or > 5 ||
            request.NightAwakenings is < 0 or > 50 || request.RoutineNotes?.Length > 1000)
        {
            error = "Uyku süresi 0–24 saat, uyku kalitesi 1–5, gece uyanma sayısı 0–50 olmalı; notlar 1000 karakteri aşmamalıdır.";
            return false;
        }

        var hasNutrition = request.Meals is { Count: > 0 };
        var hasSleep = request.TypicalBedtime.HasValue || request.TypicalWakeTime.HasValue ||
            request.ReportedSleepHours.HasValue || request.SleepQuality.HasValue || request.NightAwakenings.HasValue;
        if (!hasNutrition && !hasSleep && string.IsNullOrWhiteSpace(request.RoutineNotes))
        {
            error = "En az bir öğün, uyku bilgisi veya rutin notu girilmelidir.";
            return false;
        }

        error = string.Empty;
        return true;
    }
}

public sealed record PatientRoutineReviewRequest(int DaysRepresented,
    IReadOnlyList<PatientRoutineMeal>? Meals, TimeOnly? TypicalBedtime, TimeOnly? TypicalWakeTime,
    decimal? ReportedSleepHours, int? SleepQuality, int? NightAwakenings,
    string? RoutineNotes, Guid? ConsultationId);

public sealed record PatientRoutineMeal(string MealName, TimeOnly? Time, string? Description);

public sealed record PatientRoutineReviewResponse(Guid AnalysisId, string Summary, DateTime AnalyzedAtUtc,
    int DaysRepresented, AnalysisType Type);
