using System.Net.Mail;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Notifications;
using MyProject.Infrastructure.Persistence;
using Microsoft.Extensions.Options;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Yetkili kullanıcının bildirim kutusunu filtreler ve okundu durumunu yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/notifications/inbox")]
public sealed class NotificationInboxController(AppDbContext db, IOptions<ExternalNotificationOptions> notificationOptions) : ControllerBase
{
    private const int MaximumPageSize = 100;

    /// <summary>Okunmamış bildirimleri en yeniden eskiye sayfalı olarak listeler.</summary>
    [HttpGet("unread")]
    public Task<IActionResult> GetUnread([FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default) => GetPage(true, page, pageSize, ct);

    /// <summary>Okunmuş bildirimleri en yeniden eskiye sayfalı olarak listeler.</summary>
    [HttpGet("read")]
    public Task<IActionResult> GetRead([FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default) => GetPage(false, page, pageSize, ct);

    /// <summary>Okunmamış bildirim sayısını döndürür.</summary>
    [HttpGet("unread-count")]
    public async Task<IActionResult> GetUnreadCount(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var query = GetUserQuery(identity);
        var count = await query.CountAsync(item => !item.IsRead, ct);
        return Ok(new NotificationUnreadCount(count));
    }

    /// <summary>Bildirimleri türe ve okundu durumuna göre özetler.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var grouped = await GetUserQuery(identity)
            .GroupBy(item => new { item.Type, item.IsRead })
            .Select(group => new { group.Key.Type, group.Key.IsRead, Count = group.Count() })
            .OrderBy(item => item.Type)
            .ThenBy(item => item.IsRead)
            .ToListAsync(ct);
        var rows = grouped
            .Select(item => new NotificationTypeSummary(item.Type, item.IsRead, item.Count))
            .ToList();
        return Ok(rows);
    }

    /// <summary>Kullanıcının bildirim türlerini listeler.</summary>
    [HttpGet("types")]
    public async Task<IActionResult> GetTypes(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        return Ok(await GetUserQuery(identity).Select(item => item.Type).Distinct().OrderBy(type => type).ToListAsync(ct));
    }

    /// <summary>Bildirim türüne göre sonuçları sayfalı olarak getirir.</summary>
    [HttpGet("type/{type}")]
    public async Task<IActionResult> GetByType(NotificationType type, [FromQuery] bool? unreadOnly = null,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 50, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(type))
            return BadRequest("Bildirim türü geçersiz.");
        if (!TryValidatePaging(page, pageSize, out var error))
            return BadRequest(error);
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var query = GetUserQuery(identity).Where(item => item.Type == type);
        if (unreadOnly.HasValue)
            query = query.Where(item => item.IsRead == !unreadOnly.Value);
        return await ToPage(query, page, pageSize, ct);
    }

    /// <summary>Belirli bir tarih aralığındaki bildirimleri listeler.</summary>
    [HttpGet("range")]
    public async Task<IActionResult> GetRange([FromQuery] DateTimeOffset fromUtc, [FromQuery] DateTimeOffset toUtc,
        [FromQuery] bool? unreadOnly = null, [FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > TimeSpan.FromDays(180))
            return BadRequest("Tarih aralığı geçersiz veya 180 günden uzun.");
        if (!TryValidatePaging(page, pageSize, out var error))
            return BadRequest(error);
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var query = GetUserQuery(identity).Where(item => item.CreatedAt >= fromUtc.UtcDateTime && item.CreatedAt <= toUtc.UtcDateTime);
        if (unreadOnly.HasValue)
            query = query.Where(item => item.IsRead == !unreadOnly.Value);
        return await ToPage(query, page, pageSize, ct);
    }

    /// <summary>Hastanın e-posta ve SMS bildirim izinlerini getirir.</summary>
    [HttpGet("preferences")]
    [Authorize(Policy = "Patient")]
        public async Task<IActionResult> GetPreferences(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(item => item.Id == identity.UserId, ct);
        return patient is null
            ? NotFound()
            : Ok(new NotificationDeliveryPreferences(patient.EmailNotificationsEnabled, patient.SmsNotificationsEnabled));
    }

    /// <summary>Hastanın e-posta ve SMS bildirim tercihlerini günceller.</summary>
    [HttpPut("preferences")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> UpdatePreferences(UpdateNotificationDeliveryPreferencesRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var patient = await db.Patients.FirstOrDefaultAsync(item => item.Id == identity.UserId, ct);
        if (patient is null)
            return NotFound();
        var settings = notificationOptions.Value;
        if (request.EmailEnabled && !settings.EmailEnabled)
            return Conflict("E-posta bildirimi sunucuda yapılandırılmamış.");
        if (request.SmsEnabled && !settings.SmsEnabled)
            return Conflict("SMS bildirimi sunucuda yapılandırılmamış.");
        if (request.EmailEnabled && !MailAddress.TryCreate(patient.Email, out _))
            return BadRequest("E-posta bildirimini açmadan önce profilinize geçerli bir e-posta adresi ekleyin.");
        if (request.SmsEnabled && !Regex.IsMatch(patient.PhoneNumber ?? string.Empty, @"^\+[1-9]\d{7,14}$"))
            return BadRequest("SMS bildirimini açmadan önce profilinize E.164 biçiminde telefon numarası ekleyin.");
        patient.UpdateNotificationPreferences(request.EmailEnabled, request.SmsEnabled);
        await db.SaveChangesAsync(ct);
        return Ok(new NotificationDeliveryPreferences(patient.EmailNotificationsEnabled, patient.SmsNotificationsEnabled));
    }

    /// <summary>Son bildirimleri isteğe bağlı türe ve okundu durumuna göre listeler.</summary>
    [HttpGet("recent")]
    public async Task<IActionResult> GetRecent([FromQuery] NotificationType? type = null, [FromQuery] bool? unreadOnly = null,
        [FromQuery] int take = 20, CancellationToken ct = default)
    {
        if (take is < 1 or > MaximumPageSize || (type.HasValue && !Enum.IsDefined(type.Value)))
            return BadRequest("Bildirim filtresi veya take değeri geçersiz.");
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var query = GetUserQuery(identity);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        if (unreadOnly.HasValue)
            query = query.Where(item => item.IsRead == !unreadOnly.Value);
        return Ok(await query.OrderByDescending(item => item.CreatedAt).ThenByDescending(item => item.Id).Take(take).ToListAsync(ct));
    }

    /// <summary>Görüşmeye bağlı bildirimleri yalnızca görüşme katılımcısına sunar.</summary>
    [HttpGet("consultations/{consultationId:guid}")]
    public async Task<IActionResult> GetForConsultation(Guid consultationId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.IsParticipantAsync(db, consultationId, identity, ct))
            return NotFound();
        var query = GetUserQuery(identity).Where(item => item.ConsultationId == consultationId);
        return Ok(await query.OrderByDescending(item => item.CreatedAt).Take(100).ToListAsync(ct));
    }

    /// <summary>Günlük bildirim adetlerini okundu durumuna göre gruplar.</summary>
    [HttpGet("daily-summary")]
    public async Task<IActionResult> GetDailySummary([FromQuery] DateTimeOffset fromUtc,
        [FromQuery] DateTimeOffset toUtc, CancellationToken ct)
    {
        if (toUtc <= fromUtc || toUtc - fromUtc > TimeSpan.FromDays(90))
            return BadRequest("Tarih aralığı geçersiz veya 90 günden uzun.");
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var rows = await GetUserQuery(identity).Where(item => item.CreatedAt >= fromUtc.UtcDateTime && item.CreatedAt <= toUtc.UtcDateTime)
            .GroupBy(item => new { Date = item.CreatedAt.Date, item.IsRead })
            .Select(group => new NotificationDailyCount(group.Key.Date, group.Key.IsRead, group.Count()))
            .OrderBy(item => item.DateUtc).ThenBy(item => item.IsRead).ToListAsync(ct);
        return Ok(rows);
    }

    /// <summary>Yetkili kullanıcının tek bildirimi okundu olarak işaretlemesini sağlar.</summary>
    [HttpPost("{notificationId:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid notificationId, CancellationToken ct)
    {
        var notification = await GetTrackedNotification(notificationId, ct);
        if (notification is null)
            return NotFound();
        notification.MarkAsRead();
        await db.SaveChangesAsync(ct);
        return Ok(notification);
    }

    /// <summary>Yetkili kullanıcının bildirimi yeniden okunmamış olarak işaretlemesini sağlar.</summary>
    [HttpPost("{notificationId:guid}/unread")]
    public async Task<IActionResult> MarkUnread(Guid notificationId, CancellationToken ct)
    {
        var notification = await GetTrackedNotification(notificationId, ct);
        if (notification is null)
            return NotFound();
        notification.MarkAsUnread();
        await db.SaveChangesAsync(ct);
        return Ok(notification);
    }

    /// <summary>Kullanıcının tüm okunmamış bildirimlerini okundu olarak işaretler.</summary>
    [HttpPost("read-all")]
    public Task<IActionResult> MarkAllRead(CancellationToken ct) => MarkMatchingRead(null, null, ct);

    /// <summary>Seçilen türdeki okunmamış bildirimleri okundu olarak işaretler.</summary>
    [HttpPost("type/{type}/read-all")]
    public async Task<IActionResult> MarkTypeRead(NotificationType type, CancellationToken ct)
    {
        if (!Enum.IsDefined(type))
            return BadRequest("Bildirim türü geçersiz.");
        return await MarkMatchingRead(type, null, ct);
    }

    /// <summary>Görüşmeye bağlı okunmamış bildirimleri okundu olarak işaretler.</summary>
    [HttpPost("consultations/{consultationId:guid}/read-all")]
    public async Task<IActionResult> MarkConsultationRead(Guid consultationId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.IsParticipantAsync(db, consultationId, identity, ct))
            return NotFound();
        return await MarkMatchingRead(null, consultationId, ct);
    }

    /// <summary>Bildirim kimliği ve okundu zamanını döndürür.</summary>
    [HttpGet("{notificationId:guid}/status")]
    public async Task<IActionResult> GetStatus(Guid notificationId, CancellationToken ct)
    {
        var item = await GetTrackedNotification(notificationId, ct);
        return item is null ? NotFound() : Ok(new NotificationReadStatus(item.Id, item.IsRead, item.ReadAt));
    }

    private async Task<IActionResult> GetPage(bool unread, int page, int pageSize, CancellationToken ct)
    {
        if (!TryValidatePaging(page, pageSize, out var error))
            return BadRequest(error);
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        return await ToPage(GetUserQuery(identity).Where(item => item.IsRead == !unread), page, pageSize, ct);
    }

    private async Task<IActionResult> ToPage(IQueryable<Notification> query, int page, int pageSize, CancellationToken ct)
    {
        var total = await query.CountAsync(ct);
        var fetched = await query.OrderByDescending(item => item.CreatedAt).ThenByDescending(item => item.Id)
            .Take(page * pageSize).ToListAsync(ct);
        var items = fetched.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new NotificationPage(page, pageSize, total, items));
    }

    private async Task<IActionResult> MarkMatchingRead(NotificationType? type, Guid? consultationId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var query = GetUserQuery(identity).Where(item => !item.IsRead);
        if (type.HasValue)
            query = query.Where(item => item.Type == type.Value);
        if (consultationId.HasValue)
            query = query.Where(item => item.ConsultationId == consultationId.Value);
        var items = await query.ToListAsync(ct);
        foreach (var item in items)
            item.MarkAsRead();
        await db.SaveChangesAsync(ct);
        return Ok(new NotificationsMarkedRead(items.Count));
    }

    private async Task<Notification?> GetTrackedNotification(Guid notificationId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return null;
        var item = await GetUserQuery(identity).FirstOrDefaultAsync(notification => notification.Id == notificationId, ct);
        if (item is null || !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
            return null;
        return item;
    }

    private IQueryable<Notification> GetUserQuery(MyProject.WebAPI.Security.ConsultationIdentity identity) =>
        db.Notifications.Where(item => identity.Role == ApiParticipantRole.Doctor
            ? item.DoctorId == identity.UserId && db.TelemedicineConsultations.Any(consultation =>
                consultation.DoctorId == identity.UserId && consultation.PatientId == item.PatientId)
            : item.PatientId == identity.UserId);

    private static bool TryValidatePaging(int page, int pageSize, out string error)
    {
        if (page < 1 || pageSize is < 1 or > MaximumPageSize || page > int.MaxValue / pageSize)
        {
            error = "page en az 1, pageSize 1 ile 100 arasında olmalıdır.";
            return false;
        }
        error = string.Empty;
        return true;
    }
}

public sealed record NotificationPage(int Page, int PageSize, int TotalCount, IReadOnlyList<Notification> Items);
public sealed record NotificationUnreadCount(int Count);
public sealed record NotificationTypeSummary(NotificationType Type, bool IsRead, int Count);
public sealed record NotificationDailyCount(DateTime DateUtc, bool IsRead, int Count);
public sealed record NotificationReadStatus(Guid Id, bool IsRead, DateTime? ReadAtUtc);
public sealed record NotificationsMarkedRead(int UpdatedCount);
public sealed record NotificationDeliveryPreferences(bool EmailEnabled, bool SmsEnabled);
public sealed record UpdateNotificationDeliveryPreferencesRequest(bool EmailEnabled, bool SmsEnabled);
