using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Contracts;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Hubs;

[Authorize]
public sealed class EmergencyHub(AppDbContext db) : Hub
{
    /// <summary>Yetkili hasta, doktor veya operatörü ilgili acil durumun gerçek zamanlı odasına bağlar.</summary>
    public async Task JoinEmergency(Guid incidentId)
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity))
            throw new HubException("Authentication is required.");

        var incident = await db.EmergencyIncidents.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == incidentId, Context.ConnectionAborted);
        if (incident is null ||
            (identity.Role == ApiParticipantRole.Patient && incident.PatientId != identity.UserId) ||
            (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator && incident.OperatorId != identity.UserId))
            throw new HubException("Emergency incident was not found or access is denied.");

        await Groups.AddToGroupAsync(Context.ConnectionId, EmergencyGroupName(incidentId), Context.ConnectionAborted);
        await Clients.Caller.SendAsync("EmergencyJoined", new
        {
            IncidentId = incidentId,
            incident.Status,
            incident.Latitude,
            incident.Longitude,
            incident.AmbulanceId,
            incident.OperatorId
        }, Context.ConnectionAborted);
    }

    /// <summary>Yetkili doktor veya operatörü gerçek zamanlı acil olay kuyruğuna ekler.</summary>
    public async Task JoinOperatorQueue()
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
            identity.Role is not (ApiParticipantRole.Doctor or ApiParticipantRole.Operator))
            throw new HubException("Only authorized operators can join the emergency queue.");

        await Groups.AddToGroupAsync(Context.ConnectionId, "emergency-operators", Context.ConnectionAborted);
    }

    /// <summary>Olayı yöneten yetkili operatörü kendisine atanmış ambulansın konum güncellemelerine bağlar.</summary>
    public async Task JoinAssignedAmbulance(Guid incidentId)
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
            identity.Role is not (ApiParticipantRole.Doctor or ApiParticipantRole.Operator))
            throw new HubException("Only authorized operators can join ambulance updates.");

        var incident = await db.EmergencyIncidents.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == incidentId && item.OperatorId == identity.UserId, Context.ConnectionAborted);
        if (incident?.AmbulanceId is not Guid ambulanceId)
            throw new HubException("No ambulance is assigned to this incident.");

        await Groups.AddToGroupAsync(Context.ConnectionId, AmbulanceGroupName(ambulanceId), Context.ConnectionAborted);
    }

    /// <summary>Hastanın kendi acil olayına ait konumunu kaydeder ve yetkili olay katılımcılarına iletir.</summary>
    public async Task UpdatePatientLocation(Guid incidentId, double latitude, double longitude, double? accuracyMeters)
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            throw new HubException("Only the patient can update the patient location.");

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == incidentId, Context.ConnectionAborted);
        if (incident is null || incident.PatientId != identity.UserId)
            throw new HubException("Emergency incident was not found or access is denied.");

        try
        {
            incident.UpdatePatientLocation(latitude, longitude, accuracyMeters);
        }
        catch (ArgumentException ex)
        {
            throw new HubException(ex.Message);
        }

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.PatientLocationUpdated,
            identity.UserId,
            EmergencyActorRole.Patient,
            "Patient location updated."));
        await db.SaveChangesAsync(Context.ConnectionAborted);
        await Clients.Group(EmergencyGroupName(incidentId)).SendAsync("PatientLocationUpdated", new
        {
            IncidentId = incidentId,
            Latitude = latitude,
            Longitude = longitude,
            AccuracyMeters = accuracyMeters,
            UpdatedAt = DateTime.UtcNow
        }, Context.ConnectionAborted);
    }

    /// <summary>Olay için atanmış ambulansın konumunu yetkili operatör adına kaydeder ve katılımcılara iletir.</summary>
    public async Task UpdateAmbulanceLocation(Guid incidentId, Guid ambulanceId, double latitude, double longitude)
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
            identity.Role is not (ApiParticipantRole.Doctor or ApiParticipantRole.Operator))
            throw new HubException("Only an authorized operator can update ambulance location.");

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == incidentId, Context.ConnectionAborted);
        if (incident is null || incident.AmbulanceId != ambulanceId || incident.OperatorId != identity.UserId)
            throw new HubException("Ambulance is not assigned to this operator's incident.");

        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == ambulanceId, Context.ConnectionAborted);
        if (ambulance is null)
            throw new HubException("Ambulance was not found.");

        try
        {
            ambulance.UpdateLocation(latitude, longitude);
        }
        catch (ArgumentOutOfRangeException ex)
        {
            throw new HubException(ex.Message);
        }

        db.EmergencyLocationSnapshots.Add(EmergencyLocationSnapshot.Create(incidentId, EmergencyLocationSource.Ambulance, latitude, longitude, null));
        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incidentId,
            EmergencyIncidentEventType.AmbulanceLocationUpdated,
            identity.UserId,
            EmergencyActorRole.Operator,
            "Ambulance location updated."));
        await db.SaveChangesAsync(Context.ConnectionAborted);

        await Clients.Group(EmergencyGroupName(incidentId)).SendAsync("AmbulanceLocationUpdated", new
        {
            IncidentId = incidentId,
            AmbulanceId = ambulanceId,
            Latitude = latitude,
            Longitude = longitude,
            UpdatedAt = DateTime.UtcNow
        }, Context.ConnectionAborted);
    }

    /// <summary>Yetkili operatörü ambulans takip güncellemeleri grubuna bağlar.</summary>
    public async Task JoinAmbulanceTracking()
    {
        if (!ConsultationAccess.TryGetIdentity(Context.User, out var identity) ||
            db.CurrentTenantId is not string tenantId ||
            identity.Role is not (ApiParticipantRole.Doctor or ApiParticipantRole.Operator))
            throw new HubException("Only authorized operators can track all ambulances.");

        await Groups.AddToGroupAsync(Context.ConnectionId, AmbulanceTrackingGroup(tenantId), Context.ConnectionAborted);
    }

    public static string AmbulanceTrackingGroup(string tenantId) => $"emergency-ambulances-{tenantId}";
    private static string EmergencyGroupName(Guid incidentId) => $"emergency-{incidentId:N}";
    private static string AmbulanceGroupName(Guid ambulanceId) => $"emergency-ambulance-{ambulanceId:N}";
}
