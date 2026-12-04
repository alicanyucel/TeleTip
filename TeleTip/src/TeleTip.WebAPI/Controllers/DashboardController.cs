using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/dashboard")]
public sealed class DashboardController(AppDbContext db) : ControllerBase
{
    /// <summary>Yetkili doktor veya hastanın toplantı, takip görevi, randevu ve acil durum özetini döndürür.</summary>
    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var isDoctor = identity.Role == ApiParticipantRole.Doctor;
        var patientIds = isDoctor
            ? db.TelemedicineConsultations.AsNoTracking().Where(item => item.DoctorId == identity.UserId)
                .Select(item => item.PatientId).Distinct()
            : db.Patients.AsNoTracking().Where(item => item.Id == identity.UserId).Select(item => item.Id);

        var consultationQuery = db.TelemedicineConsultations.AsNoTracking()
            .Where(item => isDoctor ? item.DoctorId == identity.UserId : item.PatientId == identity.UserId);
        var conferenceQuery = db.CareConferences.AsNoTracking()
            .Where(item => patientIds.Contains(item.PatientId));
        var actionItemQuery = db.CareActionItems.AsNoTracking()
            .Where(item => isDoctor
                ? item.AssignedDoctorId == identity.UserId || item.CreatedByDoctorId == identity.UserId
                : item.PatientId == identity.UserId);
        var emergencyQuery = db.EmergencyIncidents.AsNoTracking()
            .Where(item => patientIds.Contains(item.PatientId) &&
                item.Status != EmergencyIncidentStatus.Completed && item.Status != EmergencyIncidentStatus.Cancelled);
        var now = DateTime.UtcNow;
        var nextWeek = now.AddDays(7);

        var recentTasks = await actionItemQuery
            .Where(item => item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress)
            .OrderBy(item => item.DueAt ?? DateTime.MaxValue)
            .Take(10)
            .Select(item => new
            {
                item.Id,
                item.PatientId,
                item.ConferenceId,
                item.Description,
                item.AssignedDoctorId,
                item.DueAt,
                item.Status
            }).ToListAsync(ct);

        var recentConferences = await conferenceQuery
            .OrderByDescending(item => item.ScheduledAt)
            .Take(10)
            .Select(item => new
            {
                item.Id,
                item.PatientId,
                item.Title,
                item.ScheduledAt,
                item.Status,
                item.AiSummary
            }).ToListAsync(ct);

        var activeEmergencies = await emergencyQuery
            .OrderByDescending(item => item.CreatedAt)
            .Take(10)
            .Select(item => new
            {
                item.Id,
                item.PatientId,
                item.Status,
                item.Latitude,
                item.Longitude,
                item.CreatedAt,
                item.DispatchedAt,
                item.AmbulanceId
            }).ToListAsync(ct);

        var summary = new
        {
            AsOfUtc = now,
            Role = identity.Role.ToString(),
            PatientCount = await patientIds.CountAsync(ct),
            UpcomingConsultationCount = await consultationQuery.CountAsync(item =>
                item.ScheduledAt >= now && item.ScheduledAt <= nextWeek && item.Status == ConsultationStatus.Scheduled, ct),
            UpcomingConferenceCount = await conferenceQuery.CountAsync(item =>
                item.ScheduledAt >= now && item.ScheduledAt <= nextWeek && item.Status == CareConferenceStatus.Scheduled, ct),
            OpenActionItemCount = await actionItemQuery.CountAsync(item =>
                item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress, ct),
            OverdueActionItemCount = await actionItemQuery.CountAsync(item =>
                item.DueAt < now && (item.Status == CareActionItemStatus.Open || item.Status == CareActionItemStatus.InProgress), ct),
            ActiveEmergencyCount = await emergencyQuery.CountAsync(ct),
            RecentActionItems = recentTasks,
            RecentConferences = recentConferences,
            ActiveEmergencies = activeEmergencies
        };

        return Ok(summary);
    }
}
