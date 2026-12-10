using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hastanın görüşme gündemini oluşturmasını, katılımcıların görmesini ve doktorun ele alınan konuları izlemesini sağlar.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/consultations/{consultationId:guid}/patient-agenda")]
public sealed class PatientConsultationAgendaController(AppDbContext db) : ControllerBase
{
    /// <summary>Görüşme katılımcılarına hasta gündemini öncelik ve eklenme zamanına göre döndürür.</summary>
    [HttpGet]
    public async Task<IActionResult> GetAgenda(Guid consultationId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity))
            return Forbid();
        var consultation = await GetConsultation(consultationId, identity, ct);
        if (consultation is null)
            return NotFound();
        var items = await db.PatientConsultationAgendaItems.AsNoTracking()
            .Where(item => item.ConsultationId == consultationId && item.PatientId == consultation.PatientId)
            .OrderBy(item => item.Status)
            .ThenByDescending(item => item.Priority)
            .ThenBy(item => item.CreatedAt)
            .ToListAsync(ct);
        return Ok(items.Select(ToResponse));
    }

    /// <summary>Hastanın kendi planlı veya devam eden görüşmesine bir gündem maddesi eklemesini sağlar.</summary>
    [HttpPost]
    public async Task<IActionResult> AddAgendaItem(Guid consultationId, CreatePatientAgendaItemRequest request,
        CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.PatientId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        if (consultation.Status is not (ConsultationStatus.Scheduled or ConsultationStatus.InProgress))
            return Conflict("Yalnızca planlı veya devam eden görüşmelere gündem eklenebilir.");

        var result = PatientConsultationAgendaItem.Create(consultation.Id, consultation.PatientId,
            request.Text, request.Category, request.Priority);
        if (result.IsFailure)
            return BadRequest(result.Error);
        var item = result.Value;
        db.PatientConsultationAgendaItems.Add(item);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetAgenda), new { consultationId }, ToResponse(item));
    }

    /// <summary>Hastanın henüz ele alınmamış kendi gündem maddesini düzenlemesini sağlar.</summary>
    [HttpPut("{itemId:guid}")]
    public async Task<IActionResult> UpdateAgendaItem(Guid consultationId, Guid itemId,
        UpdatePatientAgendaItemRequest request, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var item = await db.PatientConsultationAgendaItems.FirstOrDefaultAsync(entry =>
            entry.Id == itemId && entry.ConsultationId == consultationId && entry.PatientId == identity.UserId, ct);
        if (item is null)
            return NotFound();
        var consultationStatus = await GetPatientConsultationStatus(consultationId, identity.UserId, ct);
        if (consultationStatus is null)
            return NotFound();
        if (consultationStatus is not (ConsultationStatus.Scheduled or ConsultationStatus.InProgress))
            return Conflict("Tamamlanmış veya iptal edilmiş görüşmenin gündemi düzenlenemez.");
        var result = item.Update(request.Text, request.Category, request.Priority);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(item));
    }

    /// <summary>Hastanın henüz ele alınmamış gündem maddesini geri alınabilir biçimde kaldırmasını sağlar.</summary>
    [HttpDelete("{itemId:guid}")]
    public async Task<IActionResult> DeleteAgendaItem(Guid consultationId, Guid itemId, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();
        var item = await db.PatientConsultationAgendaItems.FirstOrDefaultAsync(entry =>
            entry.Id == itemId && entry.ConsultationId == consultationId && entry.PatientId == identity.UserId, ct);
        if (item is null)
            return NotFound();
        var consultationStatus = await GetPatientConsultationStatus(consultationId, identity.UserId, ct);
        if (consultationStatus is null)
            return NotFound();
        if (consultationStatus is not (ConsultationStatus.Scheduled or ConsultationStatus.InProgress))
            return Conflict("Tamamlanmış veya iptal edilmiş görüşmenin gündemi düzenlenemez.");
        if (item.Status != PatientConsultationAgendaStatus.Open)
            return Conflict("Yalnızca henüz ele alınmamış gündem maddeleri kaldırılabilir.");
        item.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Atanmış doktorun gündem maddesini görüşüldü veya takip gerekli olarak işaretlemesini sağlar.</summary>
    [HttpPost("{itemId:guid}/review")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> ReviewAgendaItem(Guid consultationId, Guid itemId,
        ReviewPatientAgendaItemRequest request, CancellationToken ct)
    {
        if (!TryGetIdentity(out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var consultation = await db.TelemedicineConsultations.AsNoTracking().FirstOrDefaultAsync(item =>
            item.Id == consultationId && item.DoctorId == identity.UserId, ct);
        if (consultation is null)
            return NotFound();
        var item = await db.PatientConsultationAgendaItems.FirstOrDefaultAsync(entry =>
            entry.Id == itemId && entry.ConsultationId == consultationId && entry.PatientId == consultation.PatientId, ct);
        if (item is null)
            return NotFound();
        var result = item.Review(request.Status, request.ClinicianNote, DateTime.UtcNow);
        if (result.IsFailure)
            return Conflict(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(item));
    }

    private Task<TelemedicineConsultation?> GetConsultation(Guid consultationId,
        ConsultationIdentity identity, CancellationToken ct) =>
        db.TelemedicineConsultations.AsNoTracking().FirstOrDefaultAsync(item => item.Id == consultationId &&
            (identity.Role == ApiParticipantRole.Patient
                ? item.PatientId == identity.UserId
                : item.DoctorId == identity.UserId), ct);

    private bool TryGetIdentity(out ConsultationIdentity identity) =>
        ConsultationAccess.TryGetIdentity(User, out identity);

    private Task<ConsultationStatus?> GetPatientConsultationStatus(Guid consultationId, Guid patientId,
        CancellationToken ct) =>
        db.TelemedicineConsultations.AsNoTracking()
            .Where(item => item.Id == consultationId && item.PatientId == patientId)
            .Select(item => (ConsultationStatus?)item.Status)
            .FirstOrDefaultAsync(ct);

    private static PatientAgendaItemResponse ToResponse(PatientConsultationAgendaItem item) =>
        new(item.Id, item.ConsultationId, item.PatientId, item.Text, item.Category, item.Priority,
            item.Status, item.ClinicianNote, item.CreatedAt, item.UpdatedAt, item.ReviewedAtUtc);
}

public sealed record CreatePatientAgendaItemRequest(string Text,
    PatientConsultationAgendaCategory Category, PatientConsultationAgendaPriority Priority);

public sealed record UpdatePatientAgendaItemRequest(string Text,
    PatientConsultationAgendaCategory Category, PatientConsultationAgendaPriority Priority);

public sealed record ReviewPatientAgendaItemRequest(PatientConsultationAgendaStatus Status, string? ClinicianNote);

public sealed record PatientAgendaItemResponse(Guid Id, Guid ConsultationId, Guid PatientId, string Text,
    PatientConsultationAgendaCategory Category, PatientConsultationAgendaPriority Priority,
    PatientConsultationAgendaStatus Status, string? ClinicianNote, DateTime CreatedAtUtc,
    DateTime? UpdatedAtUtc, DateTime? ReviewedAtUtc);
