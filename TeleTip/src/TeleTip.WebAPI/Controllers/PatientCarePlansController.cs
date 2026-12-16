using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Doktorların bakım planı oluşturup hastanın hedef ilerlemesini izlemesini sağlar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/care-plans")]
public sealed class PatientCarePlansController(AppDbContext db) : ControllerBase
{
    private const int MaximumPageSize = 100;

    /// <summary>Hastanın bakım planlarını sayfalı olarak listeler.</summary>
    [HttpGet]
    public Task<IActionResult> GetPlans(Guid patientId, [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default) => ListPlans(patientId, null, page, pageSize, ct);

    /// <summary>Hastanın etkin bakım planlarını listeler.</summary>
    [HttpGet("active")]
    public Task<IActionResult> GetActivePlans(Guid patientId, [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default) => ListPlans(patientId, PatientCarePlanStatus.Active, page, pageSize, ct);

    /// <summary>Hastanın tamamlanmış veya iptal edilmiş bakım planlarını listeler.</summary>
    [HttpGet("history")]
    public Task<IActionResult> GetPlanHistory(Guid patientId, [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default) => ListPlans(patientId, null, page, pageSize, ct, historyOnly: true);

    /// <summary>Hastanın son tarihi geçmiş ve tamamlanmamış hedeflerini listeler.</summary>
    [HttpGet("overdue-goals")]
    public async Task<IActionResult> GetOverdueGoals(Guid patientId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var now = DateTime.UtcNow;
        var goals = await db.PatientCarePlanGoals.AsNoTracking()
            .Where(goal => goal.DueAtUtc < now && goal.Status != PatientCarePlanGoalStatus.Completed &&
                db.PatientCarePlans.Any(plan => plan.Id == goal.CarePlanId && plan.PatientId == patientId &&
                    plan.Status == PatientCarePlanStatus.Active))
            .OrderBy(goal => goal.DueAtUtc).Take(100).ToListAsync(ct);
        return Ok(goals);
    }

    /// <summary>Doktor hastaya yeni bir bakım planı tanımlar.</summary>
    [HttpPost]
    public async Task<IActionResult> CreatePlan(Guid patientId, CreateCarePlanRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var result = PatientCarePlan.Create(patientId, doctorId, request.Title, request.Summary,
            request.StartsAtUtc.UtcDateTime, request.TargetReviewAtUtc?.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);
        var plan = result.Value;
        db.PatientCarePlans.Add(plan);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetPlan), new { patientId, planId = plan.Id }, plan);
    }

    /// <summary>Tek bir bakım planını döndürür.</summary>
    [HttpGet("{planId:guid}")]
    public async Task<IActionResult> GetPlan(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var plan = await db.PatientCarePlans.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == planId && item.PatientId == patientId, ct);
        return plan is null ? NotFound() : Ok(plan);
    }

    /// <summary>Planın başlık ve tarih bilgilerini günceller.</summary>
    [HttpPut("{planId:guid}")]
    public async Task<IActionResult> UpdatePlan(Guid patientId, Guid planId, UpdateCarePlanRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var plan = await GetDoctorPlan(patientId, planId, doctorId, ct);
        if (plan is null)
            return NotFound();
        var result = plan.Update(request.Title, request.Summary, request.StartsAtUtc.UtcDateTime,
            request.TargetReviewAtUtc?.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(plan);
    }

    /// <summary>Planı silmek yerine iptal ederek denetim geçmişini korur.</summary>
    [HttpDelete("{planId:guid}")]
    public async Task<IActionResult> CancelPlan(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var plan = await GetDoctorPlan(patientId, planId, doctorId, ct);
        if (plan is null)
            return NotFound();
        var result = plan.SetStatus(PatientCarePlanStatus.Cancelled);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Özet ölçüleri, hedef sayıları ve son inceleme zamanını döndürür.</summary>
    [HttpGet("{planId:guid}/summary")]
    public async Task<IActionResult> GetPlanSummary(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var plan = await db.PatientCarePlans.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == planId && item.PatientId == patientId, ct);
        if (plan is null)
            return NotFound();
        var counts = await db.PatientCarePlanGoals.AsNoTracking().Where(goal => goal.CarePlanId == planId)
            .GroupBy(_ => 1)
            .Select(group => new CarePlanGoalCounts(group.Count(), group.Count(goal => goal.Status == PatientCarePlanGoalStatus.Completed),
                group.Count(goal => goal.Status == PatientCarePlanGoalStatus.InProgress)))
            .FirstOrDefaultAsync(ct) ?? new CarePlanGoalCounts(0, 0, 0);
        return Ok(new CarePlanSummary(plan, counts, await db.PatientCarePlanReviews.CountAsync(review => review.CarePlanId == planId, ct)));
    }

    /// <summary>Bakım planındaki hedefleri listeler.</summary>
    [HttpGet("{planId:guid}/goals")]
    public async Task<IActionResult> GetGoals(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!await CanAccessPlan(patientId, planId, ct))
            return NotFound();
        return Ok(await db.PatientCarePlanGoals.AsNoTracking().Where(goal => goal.CarePlanId == planId)
            .OrderBy(goal => goal.DueAtUtc).ThenBy(goal => goal.CreatedAt).ToListAsync(ct));
    }

    /// <summary>Doktor bir bakım planına ölçülebilir hedef ekler.</summary>
    [HttpPost("{planId:guid}/goals")]
    public async Task<IActionResult> CreateGoal(Guid patientId, Guid planId, CreateCarePlanGoalRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var plan = await GetDoctorPlan(patientId, planId, doctorId, ct);
        if (plan is null)
            return NotFound();
        if (plan.Status is PatientCarePlanStatus.Completed or PatientCarePlanStatus.Cancelled)
            return Conflict("Kapalı bakım planına hedef eklenemez.");
        var result = PatientCarePlanGoal.Create(planId, request.Title, request.Description, request.DueAtUtc?.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);
        var goal = result.Value;
        db.PatientCarePlanGoals.Add(goal);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetGoal), new { patientId, planId, goalId = goal.Id }, goal);
    }

    /// <summary>Bir hedefin ayrıntılarını getirir.</summary>
    [HttpGet("{planId:guid}/goals/{goalId:guid}")]
    public async Task<IActionResult> GetGoal(Guid patientId, Guid planId, Guid goalId, CancellationToken ct)
    {
        if (!await CanAccessPlan(patientId, planId, ct))
            return NotFound();
        var goal = await db.PatientCarePlanGoals.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == goalId && item.CarePlanId == planId, ct);
        return goal is null ? NotFound() : Ok(goal);
    }

    /// <summary>Doktor bir hedefin tanımını veya son tarihini günceller.</summary>
    [HttpPut("{planId:guid}/goals/{goalId:guid}")]
    public async Task<IActionResult> UpdateGoal(Guid patientId, Guid planId, Guid goalId, UpdateCarePlanGoalRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        if (await GetDoctorPlan(patientId, planId, doctorId, ct) is null)
            return NotFound();
        var goal = await db.PatientCarePlanGoals.FirstOrDefaultAsync(item => item.Id == goalId && item.CarePlanId == planId, ct);
        if (goal is null)
            return NotFound();
        var result = goal.Update(request.Title, request.Description, request.DueAtUtc?.UtcDateTime);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(goal);
    }

    /// <summary>Doktor bir hedefi denetim kaydı korunacak şekilde arşivler.</summary>
    [HttpDelete("{planId:guid}/goals/{goalId:guid}")]
    public async Task<IActionResult> DeleteGoal(Guid patientId, Guid planId, Guid goalId, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        if (await GetDoctorPlan(patientId, planId, doctorId, ct) is null)
            return NotFound();
        var goal = await db.PatientCarePlanGoals.FirstOrDefaultAsync(item => item.Id == goalId && item.CarePlanId == planId, ct);
        if (goal is null)
            return NotFound();
        goal.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Hasta kendi hedef ilerlemesini, doktor ise erişebildiği hastanın ilerlemesini kaydeder.</summary>
    [HttpPut("{planId:guid}/goals/{goalId:guid}/progress")]
    public async Task<IActionResult> UpdateGoalProgress(Guid patientId, Guid planId, Guid goalId, UpdateGoalProgressRequest request, CancellationToken ct)
    {
        if (!await CanAccessPlan(patientId, planId, ct))
            return NotFound();
        var goal = await db.PatientCarePlanGoals.FirstOrDefaultAsync(item => item.Id == goalId && item.CarePlanId == planId, ct);
        if (goal is null)
            return NotFound();
        var result = goal.SetProgress(request.ProgressPercent);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(goal);
    }

    /// <summary>Doktor bakım planını etkinleştirir.</summary>
    [HttpPost("{planId:guid}/activate")]
    public Task<IActionResult> ActivatePlan(Guid patientId, Guid planId, CancellationToken ct) => SetPlanStatus(patientId, planId, PatientCarePlanStatus.Active, ct);

    /// <summary>Doktor bakım planını geçici olarak duraklatır.</summary>
    [HttpPost("{planId:guid}/pause")]
    public Task<IActionResult> PausePlan(Guid patientId, Guid planId, CancellationToken ct) => SetPlanStatus(patientId, planId, PatientCarePlanStatus.Paused, ct);

    /// <summary>Doktor tamamlanan bakım planını kapatır.</summary>
    [HttpPost("{planId:guid}/complete")]
    public Task<IActionResult> CompletePlan(Guid patientId, Guid planId, CancellationToken ct) => SetPlanStatus(patientId, planId, PatientCarePlanStatus.Completed, ct);

    /// <summary>Bir bakım planı için tarih sıralı doktor incelemelerini döndürür.</summary>
    [HttpGet("{planId:guid}/reviews")]
    public async Task<IActionResult> GetReviews(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!await CanAccessPlan(patientId, planId, ct))
            return NotFound();
        return Ok(await db.PatientCarePlanReviews.AsNoTracking().Where(review => review.CarePlanId == planId)
            .OrderByDescending(review => review.ReviewedAtUtc).Take(100).ToListAsync(ct));
    }

    /// <summary>Doktor inceleme notu ve sonraki değerlendirme tarihini kaydeder.</summary>
    [HttpPost("{planId:guid}/reviews")]
    public async Task<IActionResult> CreateReview(Guid patientId, Guid planId, CreateCarePlanReviewRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var plan = await GetDoctorPlan(patientId, planId, doctorId, ct);
        if (plan is null)
            return NotFound();
        var result = PatientCarePlanReview.Create(planId, doctorId, request.ReviewedAtUtc.UtcDateTime,
            request.NextReviewAtUtc?.UtcDateTime, request.Notes);
        if (result.IsFailure)
            return BadRequest(result.Error);
        var review = result.Value;
        var reviewResult = plan.MarkReviewed(review.ReviewedAtUtc, request.NextReviewAtUtc?.UtcDateTime);
        if (reviewResult.IsFailure)
            return Conflict(reviewResult.Error);
        db.PatientCarePlanReviews.Add(review);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetReview), new { patientId, planId, reviewId = review.Id }, review);
    }

    /// <summary>Tek bir bakım planı inceleme kaydını döndürür.</summary>
    [HttpGet("{planId:guid}/reviews/{reviewId:guid}")]
    public async Task<IActionResult> GetReview(Guid patientId, Guid planId, Guid reviewId, CancellationToken ct)
    {
        if (!await CanAccessPlan(patientId, planId, ct))
            return NotFound();
        var review = await db.PatientCarePlanReviews.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == reviewId && item.CarePlanId == planId, ct);
        return review is null ? NotFound() : Ok(review);
    }

    private async Task<IActionResult> ListPlans(Guid patientId, PatientCarePlanStatus? status, int page, int pageSize,
        CancellationToken ct, bool historyOnly = false)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize)
            return BadRequest("page en az 1, pageSize 1 ile 100 arasında olmalıdır.");
        if (!await CanAccessPatient(patientId, ct))
            return NotFound();
        var query = db.PatientCarePlans.AsNoTracking().Where(plan => plan.PatientId == patientId);
        if (status is not null)
            query = query.Where(plan => plan.Status == status);
        if (historyOnly)
            query = query.Where(plan => plan.Status == PatientCarePlanStatus.Completed || plan.Status == PatientCarePlanStatus.Cancelled);
        var totalCount = await query.CountAsync(ct);
        var offset = (long)(page - 1) * pageSize;
        var plans = new List<PatientCarePlan>();
        if (offset < totalCount)
        {
            var fetched = await query.OrderByDescending(plan => plan.StartsAtUtc).ThenBy(plan => plan.Id)
                .Take((int)Math.Min(offset + pageSize, totalCount)).ToListAsync(ct);
            plans = fetched.Skip((int)offset).ToList();
        }
        return Ok(new CarePlanPage(page, pageSize, totalCount, plans));
    }

    private async Task<IActionResult> SetPlanStatus(Guid patientId, Guid planId, PatientCarePlanStatus status, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var plan = await GetDoctorPlan(patientId, planId, doctorId, ct);
        if (plan is null)
            return NotFound();
        var result = plan.SetStatus(status);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(plan);
    }

    private Task<PatientCarePlan?> GetDoctorPlan(Guid patientId, Guid planId, Guid doctorId, CancellationToken ct) =>
        db.PatientCarePlans.FirstOrDefaultAsync(plan => plan.Id == planId && plan.PatientId == patientId && plan.CreatedByDoctorId == doctorId, ct);

    private async Task<bool> CanAccessPlan(Guid patientId, Guid planId, CancellationToken ct)
    {
        if (!await db.PatientCarePlans.AsNoTracking().AnyAsync(plan => plan.Id == planId && plan.PatientId == patientId, ct))
            return false;
        return await CanAccessPatient(patientId, ct);
    }

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

    private bool TryGetDoctor(out Guid doctorId)
    {
        doctorId = Guid.Empty;
        return ConsultationAccess.TryGetIdentity(User, out var identity) &&
            identity.Role == ApiParticipantRole.Doctor && (doctorId = identity.UserId) != Guid.Empty;
    }
}

public sealed record CreateCarePlanRequest(string Title, string? Summary, DateTimeOffset StartsAtUtc, DateTimeOffset? TargetReviewAtUtc);
public sealed record UpdateCarePlanRequest(string Title, string? Summary, DateTimeOffset StartsAtUtc, DateTimeOffset? TargetReviewAtUtc);
public sealed record CreateCarePlanGoalRequest(string Title, string? Description, DateTimeOffset? DueAtUtc);
public sealed record UpdateCarePlanGoalRequest(string Title, string? Description, DateTimeOffset? DueAtUtc);
public sealed record UpdateGoalProgressRequest(int ProgressPercent);
public sealed record CreateCarePlanReviewRequest(DateTimeOffset ReviewedAtUtc, DateTimeOffset? NextReviewAtUtc, string Notes);
public sealed record CarePlanPage(int Page, int PageSize, int TotalCount, IReadOnlyList<PatientCarePlan> Items);
public sealed record CarePlanGoalCounts(int Total, int Completed, int InProgress);
public sealed record CarePlanSummary(PatientCarePlan Plan, CarePlanGoalCounts Goals, int ReviewCount);
