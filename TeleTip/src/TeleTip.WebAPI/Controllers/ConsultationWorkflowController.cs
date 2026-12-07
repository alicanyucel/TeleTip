using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Katılımcıların görüşme ajandasını ve görüşme yaşam döngüsünü yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare")]
public sealed class ConsultationWorkflowController(AppDbContext db) : ControllerBase
{
    private static readonly TimeSpan MaximumRange = TimeSpan.FromDays(90);
    private const int MaximumPageSize = 100;

    /// <summary>Giriş yapan katılımcının gelecek planlı görüşmelerini listeler.</summary>
    [HttpGet("agenda/upcoming")]
    public Task<IActionResult> GetUpcoming([FromQuery] int take = 50, CancellationToken ct = default) =>
        GetAgenda(AgendaFilter.Upcoming, take, ct);

    /// <summary>Giriş yapan katılımcının bugünkü görüşmelerini listeler.</summary>
    [HttpGet("agenda/today")]
    public async Task<IActionResult> GetToday(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var start = DateTime.UtcNow.Date;
        return Ok(await ScopedQuery(identity).Where(item => item.ScheduledAt >= start && item.ScheduledAt < start.AddDays(1))
            .OrderBy(item => item.ScheduledAt).ToListAsync(ct));
    }

    /// <summary>Tamamlanmış veya iptal edilmiş görüşme geçmişini sayfalı olarak listeler.</summary>
    [HttpGet("agenda/history")]
    public Task<IActionResult> GetHistory([FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default) => GetPagedAgenda(AgendaFilter.History, page, pageSize, null, ct);

    /// <summary>Belirtilen tarih aralığındaki görüşmeleri takvim görünümünde listeler.</summary>
    [HttpGet("agenda/calendar")]
    public async Task<IActionResult> GetCalendar([FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (!TryValidateRange(fromUtc, toUtc, out var error))
            return BadRequest(error);
        if (!TryGetIdentity(out var identity))
            return Forbid();
        return Ok(await ScopedQuery(identity).Where(item => item.ScheduledAt >= fromUtc.UtcDateTime && item.ScheduledAt <= toUtc.UtcDateTime)
            .OrderBy(item => item.ScheduledAt).ToListAsync(ct));
    }

    /// <summary>Görüşme durumlarına göre ajanda adetlerini döndürür.</summary>
    [HttpGet("agenda/summary")]
    public async Task<IActionResult> GetAgendaSummary(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var query = ScopedQuery(identity);
        var counts = await query.GroupBy(item => item.Status)
            .Select(group => new ConsultationStatusCount(group.Key, group.Count()))
            .OrderBy(item => item.Status).ToListAsync(ct);
        var next = await query.Where(item => item.Status == ConsultationStatus.Scheduled && item.ScheduledAt >= DateTime.UtcNow)
            .OrderBy(item => item.ScheduledAt).Select(item => (DateTime?)item.ScheduledAt).FirstOrDefaultAsync(ct);
        return Ok(new ConsultationAgendaSummary(counts, next));
    }

    /// <summary>Katılımcı veya klinisyen onayı eksik olan gelecek görüşmeleri listeler.</summary>
    [HttpGet("agenda/unconfirmed")]
    public Task<IActionResult> GetUnconfirmed([FromQuery] int take = 50, CancellationToken ct = default) =>
        GetAgenda(AgendaFilter.Unconfirmed, take, ct);

    /// <summary>Belirli bir görüşme durumundaki kayıtları sayfalı olarak listeler.</summary>
    [HttpGet("agenda/status/{status}")]
    public Task<IActionResult> GetByStatus(ConsultationStatus status, [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(status))
            return Task.FromResult<IActionResult>(BadRequest("Görüşme durumu geçersiz."));
        return GetPagedAgenda(AgendaFilter.ByStatus, page, pageSize, status, ct);
    }

    /// <summary>Belirli UTC gününe planlanan görüşmeleri listeler.</summary>
    [HttpGet("agenda/date/{date}")]
    public async Task<IActionResult> GetByDate(DateOnly date, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var start = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        return Ok(await ScopedQuery(identity).Where(item => item.ScheduledAt >= start && item.ScheduledAt < start.AddDays(1))
            .OrderBy(item => item.ScheduledAt).ToListAsync(ct));
    }

    /// <summary>Giriş yapan katılımcının sıradaki gelecek görüşmesini döndürür.</summary>
    [HttpGet("agenda/next")]
    public async Task<IActionResult> GetNext(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var next = await ScopedQuery(identity).Where(item => item.Status == ConsultationStatus.Scheduled && item.ScheduledAt >= DateTime.UtcNow)
            .OrderBy(item => item.ScheduledAt).FirstOrDefaultAsync(ct);
        return next is null ? NotFound() : Ok(next);
    }

    /// <summary>Görüşme durumunu ve iki tarafın hazırlık onayı zamanını gösterir.</summary>
    [HttpGet("consultations/{consultationId:guid}/status")]
    public async Task<IActionResult> GetStatus(Guid consultationId, CancellationToken ct)
    {
        var consultation = await GetAuthorizedConsultation(consultationId, ct);
        return consultation is null ? NotFound() : Ok(new ConsultationWorkflowStatus(consultation.Id,
            consultation.Status, consultation.ScheduledAt, consultation.StartedAt, consultation.EndedAt,
            consultation.PatientConfirmedAtUtc, consultation.DoctorConfirmedAtUtc, consultation.CancellationReason));
    }

    /// <summary>Görüşmenin katılımcı kimliklerini yalnızca katılımcılara döndürür.</summary>
    [HttpGet("consultations/{consultationId:guid}/participants")]
    public async Task<IActionResult> GetParticipants(Guid consultationId, CancellationToken ct)
    {
        var consultation = await GetAuthorizedConsultation(consultationId, ct);
        return consultation is null ? NotFound() : Ok(new ConsultationParticipants(consultation.PatientId, consultation.DoctorId));
    }

    /// <summary>Tamamlanmış görüşmenin süresini döndürür.</summary>
    [HttpGet("consultations/{consultationId:guid}/duration")]
    public async Task<IActionResult> GetDuration(Guid consultationId, CancellationToken ct)
    {
        var consultation = await GetAuthorizedConsultation(consultationId, ct);
        if (consultation is null)
            return NotFound();
        if (consultation.Status != ConsultationStatus.Completed || consultation.StartedAt is null || consultation.EndedAt is null)
            return Conflict("Görüşme tamamlanmadığı için süresi hesaplanamaz.");
        if (consultation.EndedAt < consultation.StartedAt)
            return Conflict("Görüşme zaman kayıtları geçersiz.");
        return Ok(new ConsultationDuration(consultation.Id, consultation.StartedAt.Value,
            consultation.EndedAt.Value, consultation.EndedAt.Value - consultation.StartedAt.Value));
    }

    /// <summary>Görüşme hazırlık kontrol kayıtlarını atanmış doktora sunar.</summary>
    [HttpGet("consultations/{consultationId:guid}/readiness")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetReadiness(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        if (!await db.TelemedicineConsultations.AnyAsync(item => item.Id == consultationId && item.DoctorId == identity.UserId, ct))
            return NotFound();
        return Ok(await db.ConsultationReadinessChecklists.AsNoTracking()
            .Where(item => item.ConsultationId == consultationId && item.DoctorId == identity.UserId)
            .OrderByDescending(item => item.ReviewedAtUtc).ToListAsync(ct));
    }

    /// <summary>Görüşme notlarını yalnızca görüşme katılımcısına döndürür.</summary>
    [HttpGet("consultations/{consultationId:guid}/notes")]
    public async Task<IActionResult> GetNotes(Guid consultationId, CancellationToken ct)
    {
        var consultation = await GetAuthorizedConsultation(consultationId, ct);
        return consultation is null ? NotFound() : Ok(new ConsultationNotes(consultation.Id, consultation.Notes));
    }

    /// <summary>Hastanın planlanmış görüşmeye katılım onayını kaydeder.</summary>
    [HttpPost("consultations/{consultationId:guid}/patient-confirmation")]
    public async Task<IActionResult> ConfirmByPatient(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.PatientId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        var result = consultation.ConfirmPatient(DateTime.UtcNow);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(new ConsultationWorkflowStatus(consultation.Id, consultation.Status, consultation.ScheduledAt,
            consultation.StartedAt, consultation.EndedAt, consultation.PatientConfirmedAtUtc,
            consultation.DoctorConfirmedAtUtc, consultation.CancellationReason));
    }

    /// <summary>Doktorun planlanmış görüşmeye katılım onayını kaydeder.</summary>
    [HttpPost("consultations/{consultationId:guid}/doctor-confirmation")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> ConfirmByDoctor(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        var result = consultation.ConfirmDoctor(DateTime.UtcNow);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(consultation);
    }

    /// <summary>Atanmış doktor planlanmış görüşmeyi başlatır.</summary>
    [HttpPost("consultations/{consultationId:guid}/start")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> Start(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        var result = consultation.StartSafely(DateTime.UtcNow);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(consultation);
    }

    /// <summary>Atanmış doktor devam eden görüşmeyi notlarla tamamlar.</summary>
    [HttpPost("consultations/{consultationId:guid}/complete")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> Complete(Guid consultationId, CompleteConsultationRequest request, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        var result = consultation.CompleteSafely(DateTime.UtcNow, request.Notes);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(consultation);
    }

    /// <summary>Görüşme katılımcısı açık görüşmeyi iptal eder ve ilgili hatırlatmaları pasife alır.</summary>
    [HttpPost("consultations/{consultationId:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid consultationId, CancelConsultationRequest request, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item => item.Id == consultationId &&
            (identity.Role == ApiParticipantRole.Doctor ? item.DoctorId == identity.UserId : item.PatientId == identity.UserId), ct);
        if (consultation is null)
            return NotFound();
        var result = consultation.CancelSafely(request.Reason);
        if (result.IsFailure)
            return Conflict(result.Error);
        var reminders = await db.Notifications.Where(item => item.ConsultationId == consultationId &&
            item.Type == NotificationType.ConsultationReminder).ToListAsync(ct);
        foreach (var reminder in reminders)
            reminder.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private async Task<IActionResult> GetAgenda(AgendaFilter filter, int take, CancellationToken ct)
    {
        if (take is < 1 or > MaximumPageSize)
            return BadRequest("take 1 ile 100 arasında olmalıdır.");
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var now = DateTime.UtcNow;
        var query = ScopedQuery(identity).Where(item => item.Status == ConsultationStatus.Scheduled && item.ScheduledAt >= now);
        if (filter == AgendaFilter.Unconfirmed)
            query = query.Where(item => item.PatientConfirmedAtUtc == null || item.DoctorConfirmedAtUtc == null);
        var items = await query.OrderBy(item => item.ScheduledAt).Take(take).ToListAsync(ct);
        return Ok(items);
    }

    private async Task<IActionResult> GetPagedAgenda(AgendaFilter filter, int page, int pageSize,
        ConsultationStatus? status, CancellationToken ct)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("Sayfalama bilgisi geçersiz.");
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var query = ScopedQuery(identity);
        if (filter == AgendaFilter.History)
            query = query.Where(item => item.Status == ConsultationStatus.Completed || item.Status == ConsultationStatus.Cancelled);
        else if (filter == AgendaFilter.ByStatus && status.HasValue)
            query = query.Where(item => item.Status == status.Value);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(item => item.ScheduledAt).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new ConsultationAgendaPage(page, pageSize, total, items));
    }

    private async Task<TelemedicineConsultation?> GetAuthorizedConsultation(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return null;
        return await ScopedQuery(identity).FirstOrDefaultAsync(item => item.Id == consultationId, ct);
    }

    private IQueryable<TelemedicineConsultation> ScopedQuery(MyProject.WebAPI.Security.ConsultationIdentity identity) =>
        db.TelemedicineConsultations.AsNoTracking().Where(item => identity.Role == ApiParticipantRole.Doctor
            ? item.DoctorId == identity.UserId
            : item.PatientId == identity.UserId);

    private bool TryGetIdentity(out MyProject.WebAPI.Security.ConsultationIdentity identity) =>
        ConsultationAccess.TryGetIdentity(User, out identity);

    private enum AgendaFilter { Upcoming, Unconfirmed, History, ByStatus }

    private static bool TryValidateRange(DateTimeOffset fromUtc, DateTimeOffset toUtc, out string error)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > MaximumRange)
        {
            error = "Tarih aralığı geçersiz veya 90 günden uzun.";
            return false;
        }
        error = string.Empty;
        return true;
    }
}

public sealed record ConsultationAgendaPage(int Page, int PageSize, int TotalCount,
    IReadOnlyList<TelemedicineConsultation> Items);
public sealed record ConsultationStatusCount(ConsultationStatus Status, int Count);
public sealed record ConsultationAgendaSummary(IReadOnlyList<ConsultationStatusCount> StatusCounts,
    DateTime? NextScheduledAtUtc);
public sealed record ConsultationWorkflowStatus(Guid Id, ConsultationStatus Status, DateTime ScheduledAtUtc,
    DateTime? StartedAtUtc, DateTime? EndedAtUtc, DateTime? PatientConfirmedAtUtc,
    DateTime? DoctorConfirmedAtUtc, string? CancellationReason);
public sealed record ConsultationParticipants(Guid PatientId, Guid DoctorId);
public sealed record ConsultationDuration(Guid ConsultationId, DateTime StartedAtUtc, DateTime EndedAtUtc,
    TimeSpan Duration);
public sealed record ConsultationNotes(Guid ConsultationId, string? Notes);
public sealed record CompleteConsultationRequest(string? Notes);
public sealed record CancelConsultationRequest(string? Reason);
