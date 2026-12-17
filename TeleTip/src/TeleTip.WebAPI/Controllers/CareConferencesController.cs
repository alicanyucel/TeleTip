using System.Text.Json;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Abstractions.Notifications;
using MyProject.Application.Features.TeleCare;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ConsultationParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/care-conferences")]
public sealed class CareConferencesController(
    AppDbContext db,
    ISender sender,
    INotificationDeliveryService notificationDeliveryService) : ControllerBase
{
    /// <summary>Giriş yapan kullanıcının erişebildiği bakım toplantılarını listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetConferences(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var query = db.CareConferences.AsNoTracking();
        query = identity.Role == ConsultationParticipantRole.Patient
            ? query.Where(item => item.PatientId == identity.UserId)
            : query.Where(item => item.CreatedByDoctorId == identity.UserId ||
                (item.PatientSharingConsentAtUtc != null &&
                    (item.PatientSharingRevokedAtUtc == null || item.PatientSharingConsentAtUtc > item.PatientSharingRevokedAtUtc) &&
                    db.CareConferenceParticipants.Any(participant =>
                        participant.ConferenceId == item.Id && participant.DoctorId == identity.UserId &&
                        participant.Status == CareConferenceParticipantStatus.Accepted)));

        return Ok(await query.OrderByDescending(item => item.ScheduledAt).Take(100).ToListAsync(ct));
    }

    /// <summary>Doktorun erişim yetkisi olan hasta için bakım toplantısı oluşturur.</summary>
    [HttpPost]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CreateConference(CreateCareConferenceRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor ||
            !await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
            return NotFound();

        var result = CareConference.Create(request.PatientId, identity.UserId, request.Title, request.ScheduledAt.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);

        db.CareConferences.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetConference), new { id = result.Value.Id }, result.Value);
    }

    /// <summary>Yetkili doktor veya hastaya bakım toplantısı ve ona ait not, karar, görev ve katılımcıları döndürür.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetConference(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        var conference = await GetAccessibleConferenceAsync(id, identity, tracked: false, ct);
        if (conference is null)
            return NotFound();

        var notes = await db.CareConferenceNotes.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderBy(item => item.CreatedAt).ToListAsync(ct);
        var decisions = await db.CareConferenceDecisions.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderBy(item => item.CreatedAt).ToListAsync(ct);
        var actionItems = await db.CareActionItems.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderBy(item => item.DueAt).ToListAsync(ct);
        var participants = await db.CareConferenceParticipants.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderBy(item => item.InvitedAtUtc).ToListAsync(ct);
        return Ok(new { Conference = conference, Notes = notes, Decisions = decisions, ActionItems = actionItems, Participants = participants });
    }

    /// <summary>Hastanın konsey paylaşım iznini verir veya geri çeker; geri çekme ek doktorların erişimini kapatır.</summary>
    [HttpPut("{id:guid}/sharing-consent")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> SetSharingConsent(Guid id, SetCareConferenceSharingConsentRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Patient)
            return Forbid();
        var conference = await db.CareConferences.FirstOrDefaultAsync(item => item.Id == id && item.PatientId == identity.UserId, ct);
        if (conference is null)
            return NotFound();

        conference.SetPatientSharingConsent(request.Consented, DateTime.UtcNow);
        if (!request.Consented)
        {
            var participants = await db.CareConferenceParticipants.Where(item => item.ConferenceId == id).ToListAsync(ct);
            foreach (var participant in participants)
                participant.Revoke();
        }
        await db.SaveChangesAsync(ct);
        return Ok(new { conference.Id, conference.PatientSharingConsentAtUtc });
    }

    /// <summary>Hastanın açık paylaşım izni bulunan toplantıya yetkili meslektaş davet eder.</summary>
    [HttpPost("{id:guid}/participants")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> InviteParticipant(Guid id, InviteCareConferenceParticipantRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var conference = await db.CareConferences.FirstOrDefaultAsync(item => item.Id == id && item.CreatedByDoctorId == identity.UserId, ct);
        if (conference is null)
            return NotFound();
        if (conference.PatientSharingConsentAtUtc is null ||
            (conference.PatientSharingRevokedAtUtc is DateTime revokedAt && conference.PatientSharingConsentAtUtc <= revokedAt))
            return Conflict("Hastanın bu konsey için açık paylaşım izni olmadan doktor davet edilemez.");
        if (request.DoctorId == identity.UserId ||
            !await ConsultationAccess.CanAccessPatientAsync(db, conference.PatientId,
                new ConsultationIdentity(request.DoctorId, ConsultationParticipantRole.Doctor), ct))
            return BadRequest("Davet edilen doktorun bu hastaya erişim yetkisi bulunmuyor.");
        var existingParticipant = await db.CareConferenceParticipants.FirstOrDefaultAsync(
            item => item.ConferenceId == id && item.DoctorId == request.DoctorId, ct);
        CareConferenceParticipant participant;
        if (existingParticipant is not null)
        {
            var reinvited = existingParticipant.Reinvite(identity.UserId, DateTime.UtcNow);
            if (reinvited.IsFailure)
                return Conflict(reinvited.Error);
            participant = existingParticipant;
        }
        else
        {
            var invite = CareConferenceParticipant.Invite(id, conference.PatientId, request.DoctorId, identity.UserId, DateTime.UtcNow);
            if (invite.IsFailure)
                return BadRequest(invite.Error);
            participant = invite.Value;
            participant.SetTenant(conference.TenantId!);
            db.CareConferenceParticipants.Add(participant);
        }
        var notification = Notification.Create(conference.PatientId, NotificationType.CareConferenceInvitation,
            "Bakım konseyi daveti", "Bir doktor sizi bakım konseyi görüşüne davet etti.", request.DoctorId);
        if (notification.IsFailure)
            return BadRequest(notification.Error);
        notification.Value.SetTenant(conference.TenantId!);
        db.Notifications.Add(notification.Value);
        await db.SaveChangesAsync(ct);
        await notificationDeliveryService.SendPatientNotificationAsync(notification.Value, ct);
        return CreatedAtAction(nameof(GetConference), new { id }, participant);
    }

    /// <summary>Davet edilen doktorun bakım konseyi davetini kabul etmesini sağlar.</summary>
    [HttpPost("{id:guid}/participants/accept")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> AcceptParticipantInvitation(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var participant = await db.CareConferenceParticipants.FirstOrDefaultAsync(item =>
            item.ConferenceId == id && item.DoctorId == identity.UserId, ct);
        if (participant is null || !await db.CareConferences.AnyAsync(item =>
            item.Id == id && item.PatientSharingConsentAtUtc != null &&
                (item.PatientSharingRevokedAtUtc == null || item.PatientSharingConsentAtUtc > item.PatientSharingRevokedAtUtc), ct))
            return NotFound();
        var accepted = participant.Accept(identity.UserId, DateTime.UtcNow);
        if (accepted.IsFailure)
            return Conflict(accepted.Error);
        await db.SaveChangesAsync(ct);
        return Ok(participant);
    }

    /// <summary>Bakım toplantısının durumunu başlatır, tamamlar veya iptal eder.</summary>
    [HttpPut("{id:guid}/status")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateConferenceStatus(Guid id, UpdateCareConferenceStatusRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var conference = await GetAccessibleConferenceAsync(id, identity, tracked: true, ct);
        if (conference is null || conference.CreatedByDoctorId != identity.UserId)
            return NotFound();
        var result = conference.SetStatus(request.Status);
        if (result.IsFailure)
            return BadRequest(result.Error);
        Notification? startNotification = null;
        if (request.Status == CareConferenceStatus.InProgress)
        {
            var created = Notification.Create(conference.PatientId, NotificationType.CareConferenceInvitation,
                "Bakım toplantısı başladı",
                $"\"{conference.Title}\" toplantısı başladı. Bakım toplantıları ekranından görüntülü toplantıya katılabilirsiniz.",
                conference.CreatedByDoctorId);
            if (created.IsFailure)
                return BadRequest(created.Error);
            created.Value.SetTenant(conference.TenantId!);
            db.Notifications.Add(created.Value);
            startNotification = created.Value;
        }
        // The in-app notification is saved in the same transaction as the status change, so it cannot be lost.
        await db.SaveChangesAsync(ct);
        if (startNotification is not null)
            await notificationDeliveryService.SendPatientNotificationAsync(startNotification, ct);
        return Ok(conference);
    }

    /// <summary>Toplantıya hastanın veya yetkili doktorun yazdığı notu ekler; yazar kimliği token'dan alınır.</summary>
    [HttpPost("{id:guid}/notes")]
    public async Task<IActionResult> AddNote(Guid id, AddCareConferenceNoteRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (await GetAccessibleConferenceAsync(id, identity, tracked: false, ct) is null)
            return NotFound();

        var role = identity.Role == ConsultationParticipantRole.Doctor
            ? CareConferenceActorRole.Doctor
            : CareConferenceActorRole.Patient;
        var result = CareConferenceNote.Create(id, identity.UserId, role, request.Content);
        if (result.IsFailure)
            return BadRequest(result.Error);
        db.CareConferenceNotes.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetConference), new { id }, result.Value);
    }

    /// <summary>Yetkili doktorun toplantıda alınan kararı kaydetmesini sağlar.</summary>
    [HttpPost("{id:guid}/decisions")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> AddDecision(Guid id, AddCareConferenceDecisionRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        if (await GetAccessibleConferenceAsync(id, identity, tracked: false, ct) is null)
            return NotFound();

        var result = CareConferenceDecision.Create(id, identity.UserId, request.Decision);
        if (result.IsFailure)
            return BadRequest(result.Error);
        db.CareConferenceDecisions.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetConference), new { id }, result.Value);
    }

    /// <summary>Toplantı kararı için sorumlusu ve son tarihi belirlenmiş takip görevi oluşturur.</summary>
    [HttpPost("{id:guid}/action-items")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CreateActionItem(Guid id, CreateCareActionItemRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var conference = await GetAccessibleConferenceAsync(id, identity, tracked: false, ct);
        if (conference is null)
            return NotFound();
        if (!await ConsultationAccess.CanAccessPatientAsync(db, conference.PatientId,
                new ConsultationIdentity(request.AssignedDoctorId, ConsultationParticipantRole.Doctor), ct))
            return BadRequest("Atanan doktorun bu hastaya erişimi bulunmuyor.");

        var result = CareActionItem.Create(id, conference.PatientId, identity.UserId,
            request.AssignedDoctorId, request.Description, request.DueAt?.UtcDateTime);
        if (result.IsFailure)
            return BadRequest(result.Error);
        db.CareActionItems.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetConference), new { id }, result.Value);
    }

    /// <summary>Atanan doktorun veya görevi oluşturan doktorun takip görevi durumunu güncellemesini sağlar.</summary>
    [HttpPut("action-items/{id:guid}/status")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateActionItemStatus(Guid id, UpdateCareActionItemStatusRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var item = await db.CareActionItems.FirstOrDefaultAsync(action => action.Id == id, ct);
        if (item is null || (item.AssignedDoctorId != identity.UserId && item.CreatedByDoctorId != identity.UserId) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, item.PatientId, identity, ct))
            return NotFound();
        var result = item.SetStatus(request.Status);
        if (result.IsFailure)
            return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(item);
    }

    /// <summary>Toplantı notları, kararlar ve mevcut sağlık ölçümlerinden AI karar/takip özeti taslağı üretip kaydeder.</summary>
    /// <remarks>AI yalnızca taslak hazırlar; klinik karar ve görevlerin onayı sağlık çalışanında kalır.</remarks>
    [HttpPost("{id:guid}/ai-summary")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GenerateAiSummary(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ConsultationParticipantRole.Doctor)
            return Forbid();
        var conference = await GetAccessibleConferenceAsync(id, identity, tracked: true, ct);
        if (conference is null)
            return NotFound();

        var notes = await db.CareConferenceNotes.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderByDescending(item => item.CreatedAt).Take(30)
            .Select(item => new
            {
                item.AuthorRole,
                item.CreatedAt,
                Content = item.Content.Length > 1200 ? item.Content.Substring(0, 1200) : item.Content
            }).ToListAsync(ct);
        var decisions = await db.CareConferenceDecisions.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderByDescending(item => item.CreatedAt).Take(30)
            .Select(item => new
            {
                item.CreatedAt,
                Decision = item.Decision.Length > 1200 ? item.Decision.Substring(0, 1200) : item.Decision
            }).ToListAsync(ct);
        var tasks = await db.CareActionItems.AsNoTracking().Where(item => item.ConferenceId == id)
            .OrderBy(item => item.DueAt).Take(30)
            .Select(item => new
            {
                Description = item.Description.Length > 500 ? item.Description.Substring(0, 500) : item.Description,
                item.AssignedDoctorId,
                item.DueAt,
                item.Status
            }).ToListAsync(ct);
        var context = JsonSerializer.Serialize(new
        {
            conference.Title,
            conference.ScheduledAt,
            Notes = notes,
            Decisions = decisions,
            ActionItems = tasks
        }, new JsonSerializerOptions(JsonSerializerDefaults.Web));

        var result = await sender.Send(new GenerateAiAnalysisCommand(
            conference.PatientId, null, AnalysisType.TeamMeetingSummary, context), ct);
        if (result.IsFailure)
            return result.Error.Code switch
            {
                "AiAnalysis.Unavailable" => StatusCode(StatusCodes.Status503ServiceUnavailable, result.Error),
                "AiAnalysis.InvalidResponse" => StatusCode(StatusCodes.Status502BadGateway, result.Error),
                _ => BadRequest(result.Error)
            };

        var analysis = await db.AiAnalyses.AsNoTracking().FirstAsync(item => item.Id == result.Value, ct);
        var saved = conference.SetAiSummary(analysis.AnalysisResult);
        if (saved.IsFailure)
            return BadRequest(saved.Error);
        await db.SaveChangesAsync(ct);
        return Ok(new { ConferenceId = id, analysis.AnalysisResult, Disclaimer = "AI taslağıdır; karar ve görev atamaları ekipçe doğrulanmalıdır." });
    }

    private Task<CareConference?> GetAccessibleConferenceAsync(
        Guid id,
        ConsultationIdentity identity,
        bool tracked,
        CancellationToken ct)
    {
        var query = tracked ? db.CareConferences : db.CareConferences.AsNoTracking();
        return query.FirstOrDefaultAsync(item => item.Id == id &&
            (identity.Role == ConsultationParticipantRole.Patient
                ? item.PatientId == identity.UserId
                : item.CreatedByDoctorId == identity.UserId ||
                    (item.PatientSharingConsentAtUtc != null &&
                        (item.PatientSharingRevokedAtUtc == null || item.PatientSharingConsentAtUtc > item.PatientSharingRevokedAtUtc) &&
                        db.CareConferenceParticipants.Any(participant =>
                            participant.ConferenceId == item.Id && participant.DoctorId == identity.UserId &&
                            participant.Status == CareConferenceParticipantStatus.Accepted))), ct);
    }

    public sealed record CreateCareConferenceRequest(Guid PatientId, string Title, DateTimeOffset ScheduledAt);
    public sealed record SetCareConferenceSharingConsentRequest(bool Consented);
    public sealed record InviteCareConferenceParticipantRequest(Guid DoctorId);
    public sealed record UpdateCareConferenceStatusRequest(CareConferenceStatus Status);
    public sealed record AddCareConferenceNoteRequest(string Content);
    public sealed record AddCareConferenceDecisionRequest(string Decision);
    public sealed record CreateCareActionItemRequest(Guid AssignedDoctorId, string Description, DateTimeOffset? DueAt);
    public sealed record UpdateCareActionItemStatusRequest(CareActionItemStatus Status);
}
