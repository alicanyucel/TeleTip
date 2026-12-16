using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ConsultationParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Bakım toplantılarından doğan klinik takip görevlerini atar, izler ve sonuçlandırır.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/care-action-items")]
public sealed class CareActionItemsController(AppDbContext db) : ControllerBase
{
    private const int MaximumPageSize = 100;

    /// <summary>Kullanıcının erişebildiği takip görevlerini duruma ve tarihe göre sayfalı listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetItems([FromQuery] CareActionItemStatus? status = null,
        [FromQuery] DateTimeOffset? dueFromUtc = null, [FromQuery] DateTimeOffset? dueToUtc = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!TryValidateQuery(status, dueFromUtc, dueToUtc, page, pageSize, out var error))
            return BadRequest(error);
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var query = GetAccessibleQuery(identity);
        if (status.HasValue)
            query = query.Where(item => item.Status == status.Value);
        if (dueFromUtc.HasValue)
            query = query.Where(item => item.DueAt >= dueFromUtc.Value.UtcDateTime);
        if (dueToUtc.HasValue)
            query = query.Where(item => item.DueAt <= dueToUtc.Value.UtcDateTime);
        return await ToPage(query, page, pageSize, ct);
    }

    /// <summary>Giriş yapan doktorun atandığı görevleri; hastaya ise kendi takip görevlerini döndürür.</summary>
    [HttpGet("mine")]
    public async Task<IActionResult> GetMine([FromQuery] CareActionItemStatus? status = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!TryValidateQuery(status, null, null, page, pageSize, out var error))
            return BadRequest(error);
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var query = GetAccessibleQuery(identity);
        query = identity.Role == ConsultationParticipantRole.Doctor
            ? query.Where(item => item.AssignedDoctorId == identity.UserId)
            : query.Where(item => item.PatientId == identity.UserId);
        if (status.HasValue)
            query = query.Where(item => item.Status == status.Value);
        return await ToPage(query, page, pageSize, ct);
    }

    /// <summary>Son tarihi geçmiş ve halen açık olan görevleri döndürür.</summary>
    [HttpGet("overdue")]
    public async Task<IActionResult> GetOverdue(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var now = DateTime.UtcNow;
        return Ok(await GetAccessibleQuery(identity).Where(item => item.DueAt < now &&
                (item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress))
            .OrderBy(item => item.DueAt).Take(500).ToListAsync(ct));
    }

    /// <summary>Önümüzdeki yedi gün içinde tamamlanması gereken görevleri listeler.</summary>
    [HttpGet("due-soon")]
    public async Task<IActionResult> GetDueSoon(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var now = DateTime.UtcNow;
        return Ok(await GetAccessibleQuery(identity).Where(item => item.DueAt >= now && item.DueAt < now.AddDays(7) &&
                (item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress))
            .OrderBy(item => item.DueAt).Take(500).ToListAsync(ct));
    }

    /// <summary>Giriş yapan kullanıcının UTC gününde son tarihi bulunan görevleri listeler.</summary>
    [HttpGet("due-today")]
    public async Task<IActionResult> GetDueToday(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var start = DateTime.UtcNow.Date;
        return Ok(await GetAccessibleQuery(identity).Where(item => item.DueAt >= start && item.DueAt < start.AddDays(1))
            .OrderBy(item => item.DueAt).ToListAsync(ct));
    }

    /// <summary>Görev durumlarına göre toplam adetleri ve geciken açık görev sayısını özetler.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var query = GetAccessibleQuery(identity);
        var counts = await query.GroupBy(item => item.Status)
            .Select(group => new { Status = group.Key, Count = group.Count() })
            .OrderBy(item => item.Status).ToListAsync(ct);
        var overdueCount = await query.CountAsync(item => item.DueAt < DateTime.UtcNow &&
            (item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress), ct);
        return Ok(new CareActionItemsSummary(
            counts.Select(item => new CareActionItemStatusCount(item.Status, item.Count)).ToArray(),
            overdueCount));
    }

    /// <summary>Yetkili kullanıcının hastaya ait takip görevlerini listeler.</summary>
    [HttpGet("patients/{patientId:guid}")]
    public async Task<IActionResult> GetForPatient(Guid patientId, [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
            return BadRequest("Sayfalama bilgisi geçersiz.");
        if (!TryGetIdentity(out var identity) || !await ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct))
            return NotFound();
        return await ToPage(GetAccessibleQuery(identity).Where(item => item.PatientId == patientId), page, pageSize, ct);
    }

    /// <summary>Yetkili katılımcının bir bakım konferansına bağlı takip görevlerini listeler.</summary>
    [HttpGet("conferences/{conferenceId:guid}")]
    public async Task<IActionResult> GetForConference(Guid conferenceId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var conference = await GetAccessibleConference(conferenceId, identity, ct);
        if (conference is null)
            return NotFound();
        return Ok(await db.CareActionItems.AsNoTracking().Where(item => item.ConferenceId == conferenceId)
            .OrderBy(item => item.DueAt).Take(500).ToListAsync(ct));
    }

    /// <summary>Yetkili kullanıcının bir takip görevinin ayrıntılarını getirir.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetItem(Guid id, CancellationToken ct)
    {
        var item = await GetAuthorizedItem(id, tracked: false, ct);
        return item is null ? NotFound() : Ok(item);
    }

    /// <summary>Görevi oluşturan doktor görev tanımını ve son tarihini değiştirir.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateItem(Guid id, UpdateCareActionItemRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var item = await GetAuthorizedItem(id, tracked: true, ct);
        if (item is null || item.CreatedByDoctorId != doctorId)
            return NotFound();
        var result = item.UpdateDetails(request.Description, request.DueAtUtc?.UtcDateTime);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    /// <summary>Görevi oluşturan doktor görevi hastaya erişebilen başka bir doktora atar.</summary>
    [HttpPut("{id:guid}/assignee")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> Reassign(Guid id, ReassignCareActionItemRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var item = await GetAuthorizedItem(id, tracked: true, ct);
        if (item is null || item.CreatedByDoctorId != doctorId)
            return NotFound();
        var newAssignee = new ConsultationIdentity(request.AssignedDoctorId, ConsultationParticipantRole.Doctor);
        if (!await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, newAssignee, ct))
            return BadRequest("Atanan doktorun hastaya erişimi bulunmuyor.");
        var result = item.Reassign(request.AssignedDoctorId);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    /// <summary>Atanan veya oluşturan doktor açık takip görevini çalışmaya alır.</summary>
    [HttpPost("{id:guid}/start")]
    [Authorize(Policy = "Doctor")]
    public Task<IActionResult> Start(Guid id, CancellationToken ct) => SetStatus(id, CareActionItemStatus.InProgress, ct);

    /// <summary>Atanan veya oluşturan doktor takip görevini tamamlar.</summary>
    [HttpPost("{id:guid}/complete")]
    [Authorize(Policy = "Doctor")]
    public Task<IActionResult> Complete(Guid id, CancellationToken ct) => SetStatus(id, CareActionItemStatus.Completed, ct);

    /// <summary>Görevi oluşturan doktor artık gerekli olmayan açık görevi iptal eder.</summary>
    [HttpPost("{id:guid}/cancel")]
    [Authorize(Policy = "Doctor")]
    public Task<IActionResult> Cancel(Guid id, CancellationToken ct) => SetStatus(id, CareActionItemStatus.Cancelled, ct, creatorOnly: true);

    private async Task<IActionResult> SetStatus(Guid id, CareActionItemStatus status, CancellationToken ct, bool creatorOnly = false)
    {
        if (!TryGetDoctor(out var doctorId))
            return Forbid();
        var item = await GetAuthorizedItem(id, tracked: true, ct);
        if (item is null || (creatorOnly ? item.CreatedByDoctorId != doctorId :
                item.AssignedDoctorId != doctorId && item.CreatedByDoctorId != doctorId))
            return NotFound();
        var result = item.SetStatus(status);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    private async Task<IActionResult> ToPage(IQueryable<CareActionItem> query, int page, int pageSize, CancellationToken ct)
    {
        var total = await query.CountAsync(ct);
        var fetched = await query.OrderBy(item => item.DueAt).ThenBy(item => item.CreatedAt)
            .Take(page * pageSize).ToListAsync(ct);
        var items = fetched.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new CareActionItemsPage(page, pageSize, total, items));
    }

    private async Task<CareActionItem?> GetAuthorizedItem(Guid id, bool tracked, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return null;
        var query = tracked ? db.CareActionItems : db.CareActionItems.AsNoTracking();
        return await GetAccessibleQuery(identity, query).FirstOrDefaultAsync(item => item.Id == id, ct);
    }

    private IQueryable<CareActionItem> GetAccessibleQuery(MyProject.WebAPI.Security.ConsultationIdentity identity,
        IQueryable<CareActionItem>? source = null)
    {
        var query = source ?? db.CareActionItems.AsNoTracking();
        if (identity.IsAdmin)
            return query;
        return identity.Role == ConsultationParticipantRole.Patient
            ? query.Where(item => item.PatientId == identity.UserId)
            : query.Where(item => (item.AssignedDoctorId == identity.UserId || item.CreatedByDoctorId == identity.UserId) &&
                db.TelemedicineConsultations.Any(consultation => consultation.DoctorId == identity.UserId &&
                    consultation.PatientId == item.PatientId));
    }

    private async Task<CareConference?> GetAccessibleConference(Guid id,
        MyProject.WebAPI.Security.ConsultationIdentity identity, CancellationToken ct) =>
        await db.CareConferences.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id &&
            (identity.Role == ConsultationParticipantRole.Patient
                ? item.PatientId == identity.UserId
                : item.CreatedByDoctorId == identity.UserId ||
                    (item.PatientSharingConsentAtUtc != null &&
                     (item.PatientSharingRevokedAtUtc == null || item.PatientSharingConsentAtUtc > item.PatientSharingRevokedAtUtc) &&
                     db.CareConferenceParticipants.Any(participant => participant.ConferenceId == item.Id &&
                         participant.DoctorId == identity.UserId && participant.Status == CareConferenceParticipantStatus.Accepted))), ct);

    private bool TryGetIdentity(out MyProject.WebAPI.Security.ConsultationIdentity identity) =>
        ConsultationAccess.TryGetIdentity(User, out identity);

    private bool TryGetDoctor(out Guid doctorId)
    {
        doctorId = Guid.Empty;
        return TryGetIdentity(out var identity) && identity.Role == ConsultationParticipantRole.Doctor &&
            (doctorId = identity.UserId) != Guid.Empty;
    }

    private static bool TryValidateQuery(CareActionItemStatus? status, DateTimeOffset? dueFromUtc,
        DateTimeOffset? dueToUtc, int page, int pageSize, out string error)
    {
        if ((status.HasValue && !Enum.IsDefined(status.Value)) || (dueFromUtc.HasValue != dueToUtc.HasValue) ||
            (dueFromUtc.HasValue && dueToUtc < dueFromUtc) || page < 1 || pageSize is < 1 or > MaximumPageSize ||
            page > int.MaxValue / pageSize)
        {
            error = "Görev filtresi, tarih aralığı veya sayfalama bilgisi geçersiz.";
            return false;
        }
        error = string.Empty;
        return true;
    }
}

public sealed record CareActionItemsPage(int Page, int PageSize, int TotalCount, IReadOnlyList<CareActionItem> Items);
public sealed record CareActionItemStatusCount(CareActionItemStatus Status, int Count);
public sealed record CareActionItemsSummary(IReadOnlyList<CareActionItemStatusCount> StatusCounts, int OverdueOpenItems);
public sealed record UpdateCareActionItemRequest(string Description, DateTimeOffset? DueAtUtc);
public sealed record ReassignCareActionItemRequest(Guid AssignedDoctorId);
