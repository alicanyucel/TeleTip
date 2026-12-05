using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "Doctor")]
[Route("api/telecare/consultations/{consultationId:guid}/readiness-checklist")]
public sealed class ConsultationReadinessController(AppDbContext db) : ControllerBase
{
    /// <summary>Atanmış doktorun bu görüşme için gönderdiği kontrol listesi geçmişini döndürür.</summary>
    [HttpGet]
    public async Task<IActionResult> GetChecklistHistory(Guid consultationId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        if (!await db.TelemedicineConsultations.AnyAsync(item => item.Id == consultationId && item.DoctorId == identity.UserId, ct))
            return NotFound();

        var history = await db.ConsultationReadinessChecklists.AsNoTracking()
            .Where(item => item.ConsultationId == consultationId && item.DoctorId == identity.UserId)
            .OrderByDescending(item => item.ReviewedAtUtc)
            .ToListAsync(ct);
        return Ok(history);
    }

    /// <summary>Doktorun görüşme hazırlık kontrollerini denetlenebilir bir kayıt olarak ekler.</summary>
    /// <remarks>Bu kayıt hukuki onamın alındığını veya klinik değerlendirme yapıldığını kanıtlamaz.</remarks>
    [HttpPost]
    public async Task<IActionResult> SubmitChecklist(
        Guid consultationId,
        SubmitConsultationReadinessRequest request,
        CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var consultation = await db.TelemedicineConsultations.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == consultationId && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        if (consultation.Status is not (ConsultationStatus.Scheduled or ConsultationStatus.InProgress))
            return Conflict("Kontrol listesi yalnızca planlanmış veya devam eden görüşmeler için kaydedilebilir.");

        var checklist = ConsultationReadinessChecklist.Create(
            consultation.Id,
            consultation.PatientId,
            identity.UserId,
            request.PatientIdentityConfirmed,
            request.PatientLocationConfirmed,
            request.PrivacyAndAbilityToSpeakConfirmed,
            request.EmergencyPlanReviewed,
            request.RelevantRecordsReviewed,
            request.AudioVideoConnectionChecked,
            DateTime.UtcNow);
        if (checklist.IsFailure)
            return BadRequest(checklist.Error);

        checklist.Value.SetTenant(consultation.TenantId!);
        db.ConsultationReadinessChecklists.Add(checklist.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetChecklistHistory), new { consultationId }, checklist.Value);
    }

    public sealed record SubmitConsultationReadinessRequest(
        bool PatientIdentityConfirmed,
        bool PatientLocationConfirmed,
        bool PrivacyAndAbilityToSpeakConfirmed,
        bool EmergencyPlanReviewed,
        bool RelevantRecordsReviewed,
        bool AudioVideoConnectionChecked);
}
