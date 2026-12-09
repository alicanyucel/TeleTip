using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Hasta beyanına dayalı yapılandırılmış belirti epizodu ayrıntılarını yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/telecare/patients/{patientId:guid}/symptoms/{entryId:guid}/episode-profile")]
public sealed class PatientSymptomEpisodeProfilesController(AppDbContext db) : ControllerBase
{
    /// <summary>Belirti epizodu profilini yetkili hastaya veya klinisyene döndürür.</summary>
    [HttpGet]
    public async Task<IActionResult> GetProfile(Guid patientId, Guid entryId, CancellationToken ct)
    {
        if (!await CanAccessPatient(patientId, ct) ||
            !await db.PatientSymptomEntries.AnyAsync(item => item.Id == entryId && item.PatientId == patientId, ct))
            return NotFound();

        var profile = await db.PatientSymptomEpisodeProfiles.AsNoTracking()
            .Where(item => item.PatientId == patientId && item.PatientSymptomEntryId == entryId)
            .Select(item => new PatientSymptomEpisodeProfileResponse(item.PatientSymptomEntryId, item.PatientId,
                item.OnsetAtUtc, item.DurationMinutes, item.BodyLocation, item.PatientReportedTrigger,
                item.PatientReportedRelief, item.AssociatedSymptoms, item.ActivityImpact,
                item.CreatedAt, item.UpdatedAt))
            .SingleOrDefaultAsync(ct);
        return profile is null ? NotFound() : Ok(profile);
    }

    /// <summary>Hastanın kendi belirti kaydına yapılandırılmış epizot ayrıntısı eklemesini veya güncellemesini sağlar.</summary>
    [HttpPut]
    public async Task<IActionResult> UpsertProfile(Guid patientId, Guid entryId,
        UpsertPatientSymptomEpisodeProfileRequest request, CancellationToken ct)
    {
        if (!IsOwningPatient(patientId))
            return Forbid();

        var symptom = await db.PatientSymptomEntries
            .FirstOrDefaultAsync(item => item.Id == entryId && item.PatientId == patientId, ct);
        if (symptom is null)
            return NotFound();

        var profile = await db.PatientSymptomEpisodeProfiles
            .SingleOrDefaultAsync(item => item.PatientId == patientId && item.PatientSymptomEntryId == entryId, ct);
        if (profile is null)
        {
            var result = PatientSymptomEpisodeProfile.Create(entryId, patientId, request.OnsetAtUtc?.UtcDateTime,
                request.DurationMinutes, request.BodyLocation, request.PatientReportedTrigger,
                request.PatientReportedRelief, request.AssociatedSymptoms, request.ActivityImpact);
            if (result.IsFailure)
                return BadRequest(result.Error);
            profile = result.Value;
            db.PatientSymptomEpisodeProfiles.Add(profile);
        }
        else
        {
            var result = profile.Update(request.OnsetAtUtc?.UtcDateTime, request.DurationMinutes,
                request.BodyLocation, request.PatientReportedTrigger, request.PatientReportedRelief,
                request.AssociatedSymptoms, request.ActivityImpact);
            if (result.IsFailure)
                return BadRequest(result.Error);
        }

        await db.SaveChangesAsync(ct);
        return Ok(ToResponse(profile));
    }

    private Task<bool> CanAccessPatient(Guid patientId, CancellationToken ct) =>
        ConsultationAccess.TryGetIdentity(User, out var identity)
            ? ConsultationAccess.CanAccessPatientAsync(db, patientId, identity, ct)
            : Task.FromResult(false);

    private bool IsOwningPatient(Guid patientId) =>
        ConsultationAccess.TryGetIdentity(User, out var identity) &&
        identity.Role == ApiParticipantRole.Patient && identity.UserId == patientId;

    private static PatientSymptomEpisodeProfileResponse ToResponse(PatientSymptomEpisodeProfile profile) =>
        new(profile.PatientSymptomEntryId, profile.PatientId, profile.OnsetAtUtc, profile.DurationMinutes,
            profile.BodyLocation, profile.PatientReportedTrigger, profile.PatientReportedRelief,
            profile.AssociatedSymptoms, profile.ActivityImpact, profile.CreatedAt, profile.UpdatedAt);
}

public sealed record UpsertPatientSymptomEpisodeProfileRequest(DateTimeOffset? OnsetAtUtc,
    int? DurationMinutes, string? BodyLocation, string? PatientReportedTrigger,
    string? PatientReportedRelief, string? AssociatedSymptoms, SymptomActivityImpact ActivityImpact);

public sealed record PatientSymptomEpisodeProfileResponse(Guid PatientSymptomEntryId, Guid PatientId,
    DateTime? OnsetAtUtc, int? DurationMinutes, string? BodyLocation, string? PatientReportedTrigger,
    string? PatientReportedRelief, string? AssociatedSymptoms, SymptomActivityImpact ActivityImpact,
    DateTime CreatedAtUtc, DateTime? UpdatedAtUtc);
