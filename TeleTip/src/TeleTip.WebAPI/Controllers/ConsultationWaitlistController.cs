using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/waitlist")]
public sealed class ConsultationWaitlistController(AppDbContext db, INotificationDeliveryService notificationDeliveryService) : ControllerBase
{
    /// <summary>Giriş yapan hastanın kayıtlarını veya doktorun kendisine ait bekleme listesi adaylarını listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetEntries(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var query = db.ConsultationWaitlistEntries.AsNoTracking();
        query = identity.Role == ApiParticipantRole.Doctor
            ? query.Where(item => item.DoctorId == identity.UserId)
            : query.Where(item => item.PatientId == identity.UserId);
        return Ok(await query.OrderBy(item => item.AvailableFromUtc).Take(100).ToListAsync(ct));
    }

    /// <summary>Hastayı seçtiği doktor için uygunluk tarih aralığıyla bekleme listesine ekler.</summary>
    [HttpPost]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> JoinWaitlist(JoinWaitlistRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        if (!await db.Doctors.AnyAsync(item => item.Id == request.DoctorId, ct))
            return NotFound();

        var result = ConsultationWaitlistEntry.Create(
            identity.UserId, request.DoctorId, request.AvailableFrom.UtcDateTime, request.AvailableUntil.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);

        db.ConsultationWaitlistEntries.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return Created("/api/telecare/waitlist", result.Value);
    }

    /// <summary>Doktorun aday hastaya bir saat teklif etmesini sağlar; teklif randevuyu kendiliğinden oluşturmaz.</summary>
    [HttpPost("{id:guid}/offer")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> OfferSlot(Guid id, OfferWaitlistSlotRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var entry = await db.ConsultationWaitlistEntries
            .FirstOrDefaultAsync(item => item.Id == id && item.DoctorId == identity.UserId, ct);
        if (entry is null)
            return NotFound();

        var offeredAt = request.ScheduledAt.UtcDateTime;
        if (await db.TelemedicineConsultations.AnyAsync(item => item.DoctorId == identity.UserId &&
            item.Status == ConsultationStatus.Scheduled && item.ScheduledAt == offeredAt, ct))
            return Conflict("Bu saat için doktora ait planlanmış bir görüşme zaten bulunuyor.");

        var result = entry.OfferSlot(offeredAt, DateTime.UtcNow);
        if (result.IsFailure)
            return BadRequest(result.Error);

        var notification = Notification.Create(
            entry.PatientId,
            NotificationType.WaitlistOffer,
            "Bekleme listesinden randevu teklifi",
            $"Doktorunuz {offeredAt:dd.MM.yyyy HH:mm} UTC için size bir görüşme saati teklif etti. Bu teklif randevuyu otomatik oluşturmaz; saati kabul etmek için uygulamadaki teklifi onaylayın.");
        if (notification.IsFailure)
            return BadRequest(notification.Error);

        notification.Value.SetTenant(entry.TenantId!);
        db.Notifications.Add(notification.Value);
        await db.SaveChangesAsync(ct);
        await notificationDeliveryService.SendPatientNotificationAsync(notification.Value, ct);
        return Ok(entry);
    }

    /// <summary>Hastanın geçerli teklifi onaylayarak görüşme randevusu oluşturmasını sağlar.</summary>
    [HttpPost("{id:guid}/accept")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> AcceptOffer(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();

        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var entry = await db.ConsultationWaitlistEntries
            .FirstOrDefaultAsync(item => item.Id == id && item.PatientId == identity.UserId, ct);
        if (entry is null)
            return NotFound();
        if (entry.OfferedScheduledAtUtc is not DateTime scheduledAt)
            return Conflict("Bu bekleme listesi kaydı için etkin bir randevu teklifi bulunmuyor.");
        if (await db.TelemedicineConsultations.AnyAsync(item => item.DoctorId == entry.DoctorId &&
            item.Status == ConsultationStatus.Scheduled && item.ScheduledAt == scheduledAt, ct))
            return Conflict("Teklif edilen saat artık uygun değil; doktorunuzla yeni bir saat belirleyin.");

        var accepted = entry.AcceptOffer(DateTime.UtcNow);
        if (accepted.IsFailure)
            return Conflict(accepted.Error);

        var consultationResult = TelemedicineConsultation.Create(entry.PatientId, entry.DoctorId, scheduledAt);
        if (consultationResult.IsFailure)
            return BadRequest(consultationResult.Error);
        consultationResult.Value.SetTenant(entry.TenantId!);
        db.TelemedicineConsultations.Add(consultationResult.Value);

        var doctorNotification = Notification.Create(
            entry.PatientId,
            NotificationType.General,
            "Bekleme listesi randevusu kabul edildi",
            "Hasta randevu teklifini kabul etti.",
            entry.DoctorId);
        if (doctorNotification.IsFailure)
            return BadRequest(doctorNotification.Error);
        doctorNotification.Value.SetTenant(entry.TenantId!);
        db.Notifications.Add(doctorNotification.Value);

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Created($"/api/telecare/consultations/{consultationResult.Value.Id}", consultationResult.Value);
    }

    /// <summary>Hastanın bekleme listesi kaydını iptal etmesini sağlar.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> CancelEntry(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();

        var entry = await db.ConsultationWaitlistEntries
            .FirstOrDefaultAsync(item => item.Id == id && item.PatientId == identity.UserId, ct);
        if (entry is null)
            return NotFound();
        var result = entry.Cancel();
        if (result.IsFailure)
            return Conflict(result.Error);

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    public sealed record JoinWaitlistRequest(Guid DoctorId, DateTimeOffset AvailableFrom, DateTimeOffset AvailableUntil);
    public sealed record OfferWaitlistSlotRequest(DateTimeOffset ScheduledAt);
}
