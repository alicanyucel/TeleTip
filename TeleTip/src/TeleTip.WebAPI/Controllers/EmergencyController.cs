using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using System.Security.Cryptography;
using System.Text;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Hubs;
using MyProject.WebAPI.Security;
using System.Data;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "EmergencyUser")]
[Route("api/emergency")]
public sealed class EmergencyController(AppDbContext db, IHubContext<EmergencyHub> emergencyHub) : ControllerBase
{
    /// <summary>Hastanın panik çağrısı oluşturur, başlangıç konumunu kaydeder ve operatör kuyruğuna bildirir.</summary>
    [HttpPost("incidents")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> CreateIncident(CreateEmergencyIncidentRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        if (identity.IsAdmin && !await db.Patients.AnyAsync(patient => patient.Id == identity.UserId, ct))
            return BadRequest(new ProblemDetails { Title = "Yönetici hesabına bağlı hasta profili bulunamadı." });

        var result = EmergencyIncident.Create(identity.UserId, request.Latitude, request.Longitude, request.AccuracyMeters, request.AddressHint);
        if (result.IsFailure)
            return BadRequest(result.Error);

        var incident = result.Value;
        db.EmergencyIncidents.Add(incident);
        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.PanicTriggered,
            identity.UserId,
            identity.IsAdmin ? EmergencyActorRole.Operator : EmergencyActorRole.Patient,
            identity.IsAdmin ? "Administrator created an incident for their own patient profile." : "Patient pressed the panic button."));
        await db.SaveChangesAsync(ct);

        await emergencyHub.Clients.Group("emergency-operators").SendAsync("EmergencyIncidentCreated", MapIncident(incident), ct);
        return CreatedAtAction(nameof(GetIncident), new { id = incident.Id }, MapIncident(incident));
    }

    /// <summary>Operatörlerin üstlenebileceği henüz atanmamış acil çağrıları listeler.</summary>
    [HttpGet("incidents/open")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> GetOpenIncidents(CancellationToken ct)
    {
        var incidents = await db.EmergencyIncidents.AsNoTracking()
            .Where(item => item.Status == EmergencyIncidentStatus.Requested)
            .OrderBy(item => item.CreatedAt)
            .ToListAsync(ct);
        return Ok(incidents.Select(MapIncident));
    }

    /// <summary>Canlı haritayı başlatmak için filo, açık çağrılar ve operatöre atanmış görevlerin anlık özetini döndürür.</summary>
    [HttpGet("tracking/live")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> GetLiveTrackingSnapshot(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var ambulanceEntities = await db.Ambulances.AsNoTracking()
            .Where(item => item.Status != AmbulanceStatus.Offline)
            .OrderBy(item => item.Name)
            .ToListAsync(ct);
        var ambulances = ambulanceEntities.Select(MapAmbulance).ToList();

        var incidents = await db.EmergencyIncidents.AsNoTracking()
            .Where(item => item.Status == EmergencyIncidentStatus.Requested ||
                (item.OperatorId == identity.UserId &&
                 item.Status != EmergencyIncidentStatus.Completed &&
                 item.Status != EmergencyIncidentStatus.Cancelled))
            .OrderBy(item => item.CreatedAt)
            .ToListAsync(ct);

        return Ok(new LiveTrackingSnapshotResponse(
            ambulances,
            incidents.Where(item => item.Status == EmergencyIncidentStatus.Requested).Select(MapIncident).ToList(),
            incidents.Where(item => item.OperatorId == identity.UserId).Select(MapIncident).ToList()));
    }

    /// <summary>Giriş yapan operatörün tamamlanmamış acil çağrılarını listeler.</summary>
    [HttpGet("incidents/mine")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> GetMyIncidents(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incidents = await db.EmergencyIncidents.AsNoTracking()
            .Where(item => item.OperatorId == identity.UserId &&
                item.Status != EmergencyIncidentStatus.Completed && item.Status != EmergencyIncidentStatus.Cancelled)
            .OrderBy(item => item.CreatedAt)
            .ToListAsync(ct);
        return Ok(incidents.Select(MapIncident));
    }

    /// <summary>Operatörün bekleyen acil çağrıyı üstlenmesini sağlar ve atamayı olay geçmişine yazar.</summary>
    [HttpPost("incidents/{id:guid}/claim")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> ClaimIncident(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();

        try
        {
            incident.AssignOperator(identity.UserId);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(ex.Message);
        }

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.OperatorAssigned,
            identity.UserId,
            EmergencyActorRole.Operator,
            "Operator claimed the emergency incident."));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict("Another operator has already claimed this incident.");
        }

        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("EmergencyOperatorAssigned", MapIncident(incident), ct);
        await emergencyHub.Clients.Group("emergency-operators").SendAsync("EmergencyIncidentClaimed", new { IncidentId = id, OperatorId = identity.UserId }, ct);
        return Ok(MapIncident(incident));
    }

    /// <summary>Çağrıya seçilen veya en yakın müsait ambulansı atar ve görev bilgilerini canlı iletir.</summary>
    [HttpPost("incidents/{id:guid}/dispatch")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> DispatchNearestAmbulance(Guid id, [FromQuery] Guid? ambulanceId = null, CancellationToken ct = default)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();
        if (incident.OperatorId != identity.UserId)
            return Forbid();
        if (incident.Status != EmergencyIncidentStatus.OperatorAssigned)
            return Conflict("The incident must be claimed and not yet dispatched.");

        Ambulance? selectedAmbulance;
        if (ambulanceId is Guid requestedId)
        {
            selectedAmbulance = await db.Ambulances
                .FirstOrDefaultAsync(item => item.Id == requestedId && item.Status == AmbulanceStatus.Available, ct);
        }
        else
        {
            var freshLocationSince = DateTime.UtcNow - TimeSpan.FromMinutes(2);
            var availableAmbulances = await db.Ambulances
                .Where(item => item.Status == AmbulanceStatus.Available && item.LastHeartbeatAt >= freshLocationSince)
                .ToListAsync(ct);
            selectedAmbulance = availableAmbulances
                .Select(ambulance => new
                {
                    Ambulance = ambulance,
                    Distance = DistanceInMeters(incident.Latitude, incident.Longitude, ambulance.Latitude, ambulance.Longitude)
                })
                .OrderBy(item => item.Distance)
                .Select(item => item.Ambulance)
                .FirstOrDefault();
        }

        if (selectedAmbulance is null)
            return Conflict("There are no available ambulances to dispatch.");

        selectedAmbulance.RecordHeartbeat();
        incident.AssignAmbulance(selectedAmbulance.Id);
        selectedAmbulance.UpdateStatus(AmbulanceStatus.Dispatched);
        db.EmergencyLocationSnapshots.Add(EmergencyLocationSnapshot.Create(
            incident.Id,
            EmergencyLocationSource.Ambulance,
            selectedAmbulance.Latitude,
            selectedAmbulance.Longitude,
            null));
        var navigationUrl = NavigationUrl(incident.Latitude, incident.Longitude);
        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.AmbulanceDispatched,
            identity.UserId,
            EmergencyActorRole.Operator,
            $"Ambulance {selectedAmbulance.PlateNumber} dispatched; route: {navigationUrl}"));
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        var dispatch = new AmbulanceDispatchResponse(
            MapIncident(incident),
            MapAmbulance(selectedAmbulance),
            incident.Latitude,
            incident.Longitude,
            navigationUrl);
        await emergencyHub.Clients.Group(AmbulanceGroupName(selectedAmbulance.Id)).SendAsync("AmbulanceDispatched", dispatch, ct);
        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("AmbulanceDispatched", dispatch, ct);
        await emergencyHub.Clients.Group("emergency-operators").SendAsync("EmergencyIncidentDispatched", dispatch, ct);
        return Ok(dispatch);
    }

    /// <summary>Varıştan önce ambulans görevini iptal eder; olay açık, ambulans dönüşte kalır.</summary>
    [HttpPost("incidents/{id:guid}/cancel-ambulance-assignment")]
    [Authorize(Roles = "Admin")]
    [ProducesResponseType(typeof(EmergencyIncidentResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CancelAmbulanceAssignment(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || !identity.IsAdmin)
            return Forbid();

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();
        if (incident.OperatorId != identity.UserId)
            return Forbid();
        if (incident.Status != EmergencyIncidentStatus.Dispatched || incident.AmbulanceId is not Guid ambulanceId)
            return Conflict(new ProblemDetails { Title = "Yalnızca henüz varmamış ambulansın görevi iptal edilebilir." });

        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
        if (ambulance is null || ambulance.Status != AmbulanceStatus.Dispatched)
            return Conflict(new ProblemDetails { Title = "Ambulansın görev durumu doğrulanamadı; kayıtları yenileyin." });

        incident.CancelAmbulanceAssignment();
        ambulance.UpdateStatus(AmbulanceStatus.Returning);
        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            id, EmergencyIncidentEventType.AmbulanceAssignmentCancelled, identity.UserId,
            EmergencyActorRole.Operator, AssignmentCancellationDetails(ambulanceId)));
        try
        {
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new ProblemDetails { Title = "Görev başka bir işlemle değiştirildi; kayıtları yenileyin." });
        }

        var response = MapIncident(incident);
        var notification = new { Incident = response, Ambulance = MapAmbulance(ambulance) };
        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("EmergencyAmbulanceAssignmentCancelled", notification, ct);
        await emergencyHub.Clients.Group(AmbulanceGroupName(ambulanceId)).SendAsync("EmergencyAmbulanceAssignmentCancelled", notification, ct);
        await emergencyHub.Clients.Group("emergency-operators").SendAsync("EmergencyAmbulanceAssignmentCancelled", notification, ct);
        await emergencyHub.Clients.Group(EmergencyHub.AmbulanceTrackingGroup(ambulance.TenantId!)).SendAsync("AmbulanceStatusUpdated", notification.Ambulance, ct);
        return Ok(response);
    }

    /// <summary>Çağrı sahibine veya görevlendirilmiş operatöre acil çağrının durumunu ve temel bilgilerini döndürür.</summary>
    [HttpGet("incidents/{id:guid}")]
    public async Task<IActionResult> GetIncident(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null ||
            (identity.Role == ApiParticipantRole.Patient && incident.PatientId != identity.UserId) ||
            (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator && incident.OperatorId != identity.UserId &&
             !(identity.IsAdmin && incident.PatientId == identity.UserId)))
            return NotFound();

        return Ok(MapIncident(incident));
    }

    /// <summary>Hastanın aktif acil çağrı konumunu günceller, konum geçmişine ekler ve takip ekranına iletir.</summary>
    [HttpPut("incidents/{id:guid}/patient-location")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> UpdatePatientLocation(Guid id, UpdateEmergencyLocationRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null || incident.PatientId != identity.UserId)
            return NotFound();

        try
        {
            incident.UpdatePatientLocation(request.Latitude, request.Longitude, request.AccuracyMeters);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(ex.Message);
        }

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.PatientLocationUpdated,
            identity.UserId,
            EmergencyActorRole.Patient,
            "Patient location updated."));
        await db.SaveChangesAsync(ct);
        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("PatientLocationUpdated", new
        {
            IncidentId = id,
            request.Latitude,
            request.Longitude,
            request.AccuracyMeters,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        return Ok(new LocationResponse(request.Latitude, request.Longitude, request.AccuracyMeters, DateTime.UtcNow));
    }

    /// <summary>Yetkili hasta veya operatörün acil çağrı durumunu geçerli iş akışı kurallarına göre değiştirir.</summary>
    [HttpPut("incidents/{id:guid}/status")]
    public async Task<IActionResult> UpdateIncidentStatus(Guid id, UpdateEmergencyIncidentStatusRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();
        if (identity.Role == ApiParticipantRole.Patient &&
            (incident.PatientId != identity.UserId || request.Status != EmergencyIncidentStatus.Cancelled))
            return Forbid();
        if (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator && incident.OperatorId != identity.UserId)
            return Forbid();

        var previousStatus = incident.Status;
        try
        {
            incident.UpdateStatus(request.Status);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(ex.Message);
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(ex.Message);
        }
        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            incident.Id,
            EmergencyIncidentEventType.StatusChanged,
            identity.UserId,
            identity.Role == ApiParticipantRole.Patient ? EmergencyActorRole.Patient : EmergencyActorRole.Operator,
            $"Incident status changed from {previousStatus} to {request.Status}."));
        if (incident.AmbulanceId is Guid ambulanceId)
        {
            var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
            if (ambulance is not null)
            {
                ambulance.UpdateStatus(request.Status switch
                {
                    EmergencyIncidentStatus.Arrived => AmbulanceStatus.OnScene,
                    EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled => AmbulanceStatus.Returning,
                    _ => AmbulanceStatus.Dispatched
                });
            }
        }

        await db.SaveChangesAsync(ct);
        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("EmergencyStatusUpdated", new
        {
            IncidentId = id,
            request.Status,
            UpdatedAt = incident.UpdatedAt
        }, ct);

        return Ok(MapIncident(incident));
    }

    /// <summary>Çağrı sahibine veya görevlendirilmiş operatöre hastanın ve ambulansın kayıtlı konum geçmişini döndürür.</summary>
    [HttpGet("incidents/{id:guid}/locations")]
    public async Task<IActionResult> GetLocations(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null ||
            (identity.Role == ApiParticipantRole.Patient && incident.PatientId != identity.UserId) ||
            (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator && incident.OperatorId != identity.UserId))
            return NotFound();

        var locations = await db.EmergencyLocationSnapshots
            .AsNoTracking()
            .Where(item => item.IncidentId == id)
            .OrderBy(item => item.CreatedAt)
            .Select(item => new LocationHistoryResponse(item.Id, item.Source, item.Latitude, item.Longitude, item.AccuracyMeters, item.CreatedAt))
            .ToListAsync(ct);

        return Ok(locations);
    }

    /// <summary>Çağrı sahibine veya görevlendirilmiş operatöre çağrıya ait zaman damgalı işlem günlüğünü döndürür.</summary>
    [HttpGet("incidents/{id:guid}/events")]
    public async Task<IActionResult> GetIncidentEvents(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null ||
            (identity.Role == ApiParticipantRole.Patient && incident.PatientId != identity.UserId) ||
            (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator && incident.OperatorId != identity.UserId))
            return NotFound();

        var events = await db.EmergencyIncidentEvents.AsNoTracking()
            .Where(item => item.IncidentId == id)
            .OrderBy(item => item.CreatedAt)
            .Select(item => new EmergencyIncidentEventResponse(item.Id, item.Type, item.ActorId, item.ActorRole, item.Details, item.CreatedAt))
            .ToListAsync(ct);
        return Ok(events);
    }

    /// <summary>Operatöre çevrimdışı olmayan ambulansları, yeteneklerini ve GPS güncellik bilgisini listeler.</summary>
    [HttpGet("ambulances")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> GetAmbulances(CancellationToken ct)
    {
        var ambulances = await db.Ambulances.AsNoTracking()
            .OrderBy(item => item.Status == AmbulanceStatus.Offline)
            .ThenBy(item => item.Name)
            .ToListAsync(ct);
        return Ok(ambulances.Select(MapFleetAmbulance));
    }

    /// <summary>Operatör yetkisiyle yeni bir ambulans kaydı oluşturur.</summary>
    [HttpPost("ambulances")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> CreateAmbulance(CreateAmbulanceRequest request, CancellationToken ct)
    {
        var result = Ambulance.Create(request.Name, request.PlateNumber, request.Latitude, request.Longitude, request.PhoneNumber);
        if (result.IsFailure)
            return BadRequest(result.Error);

        var plate = result.Value.PlateNumber;
        if (await db.Ambulances.IgnoreQueryFilters().AnyAsync(item => item.PlateNumber == plate && !item.IsDeleted, ct))
            return Conflict(new ProblemDetails { Title = $"'{plate}' plakalı ambulans zaten kayıtlı. Farklı bir plaka girin." });

        db.Ambulances.Add(result.Value);
        await db.SaveChangesAsync(ct);
        var ambulance = result.Value;
        return CreatedAtAction(nameof(GetAmbulances), new { }, MapFleetAmbulance(ambulance));
    }

    /// <summary>Ambulans cihazı için tek sefer gösterilen yeni GPS erişim anahtarı üretir; önceki anahtar geçersiz olur.</summary>
    [HttpPost("ambulances/{id:guid}/device-token")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> RotateAmbulanceDeviceToken(Guid id, CancellationToken ct)
    {
        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (ambulance is null)
            return NotFound();

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        ambulance.SetDeviceTokenHash(HashAmbulanceDeviceToken(token));
        await db.SaveChangesAsync(ct);

        return Ok(new AmbulanceDeviceTokenResponse(id, token, "X-Ambulance-Token"));
    }

    /// <summary>X-Ambulance-Token cihaz anahtarıyla ambulans GPS konumunu kaydeder ve canlı takip abonelerine yayınlar.</summary>
    [HttpPut("ambulances/{id:guid}/device-location")]
    [AllowAnonymous]
    public async Task<IActionResult> UpdateAmbulanceDeviceLocation(
        Guid id,
        UpdateEmergencyLocationRequest request,
        [FromHeader(Name = "X-Ambulance-Token")] string? deviceToken,
        CancellationToken ct)
    {
        var ambulance = await db.Ambulances.IgnoreQueryFilters()
            .FirstOrDefaultAsync(item => item.Id == id && !item.IsDeleted, ct);
        if (ambulance?.DeviceTokenHash is not string storedHash || deviceToken?.Length != 64 ||
            string.IsNullOrWhiteSpace(ambulance.TenantId) ||
            (db.CurrentTenantId is string currentTenant && currentTenant != ambulance.TenantId))
            return Unauthorized();

        var providedHash = HashAmbulanceDeviceToken(deviceToken);
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(storedHash), Encoding.ASCII.GetBytes(providedHash)))
            return Unauthorized();

        if (request.AccuracyMeters is double accuracy &&
            (double.IsNaN(accuracy) || double.IsInfinity(accuracy) || accuracy < 0))
            return BadRequest("Accuracy must be a finite non-negative value.");

        try
        {
            ambulance.UpdateLocation(request.Latitude, request.Longitude);
            ambulance.RecordHeartbeat();
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(ex.Message);
        }

        var incident = await db.EmergencyIncidents.IgnoreQueryFilters()
            .FirstOrDefaultAsync(item => !item.IsDeleted && item.TenantId == ambulance.TenantId && item.AmbulanceId == id &&
                (item.Status == EmergencyIncidentStatus.Dispatched || item.Status == EmergencyIncidentStatus.Arrived), ct);
        if (incident is not null)
        {
            var snapshot = EmergencyLocationSnapshot.Create(
                incident.Id, EmergencyLocationSource.Ambulance, request.Latitude, request.Longitude, request.AccuracyMeters);
            snapshot.SetTenant(ambulance.TenantId);
            db.EmergencyLocationSnapshots.Add(snapshot);
            var incidentEvent = EmergencyIncidentEvent.Create(
                incident.Id,
                EmergencyIncidentEventType.AmbulanceLocationUpdated,
                null,
                EmergencyActorRole.System,
                "Ambulance device location updated.");
            incidentEvent.SetTenant(ambulance.TenantId);
            db.EmergencyIncidentEvents.Add(incidentEvent);
        }

        await db.SaveChangesAsync(ct);
        var location = new LocationResponse(request.Latitude, request.Longitude, request.AccuracyMeters, ambulance.UpdatedAt ?? ambulance.CreatedAt);
        await emergencyHub.Clients.Group(EmergencyHub.AmbulanceTrackingGroup(ambulance.TenantId)).SendAsync("AmbulanceLocationUpdated", new
        {
            AmbulanceId = id,
            request.Latitude,
            request.Longitude,
            UpdatedAt = location.UpdatedAt
        }, ct);

        if (incident is not null)
        {
            await emergencyHub.Clients.Group(EmergencyGroupName(incident.Id)).SendAsync("AmbulanceLocationUpdated", new
            {
                IncidentId = incident.Id,
                AmbulanceId = id,
                request.Latitude,
                request.Longitude,
                UpdatedAt = location.UpdatedAt
            }, ct);
        }

        return Ok(location);
    }

    /// <summary>Operatörün ambulans konumunu manuel olarak güncellemesini ve aktif çağrıya kaydetmesini sağlar.</summary>
    [HttpPut("ambulances/{id:guid}/location")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> UpdateAmbulanceLocation(Guid id, UpdateEmergencyLocationRequest request, CancellationToken ct)
    {
        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (ambulance is null)
            return NotFound();

        try
        {
            ambulance.UpdateLocation(request.Latitude, request.Longitude);
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(ex.Message);
        }

        if (request.AccuracyMeters is double accuracy &&
            (double.IsNaN(accuracy) || double.IsInfinity(accuracy) || accuracy < 0))
            return BadRequest("Accuracy must be a finite non-negative value.");

        var incident = await db.EmergencyIncidents
            .FirstOrDefaultAsync(item => item.AmbulanceId == id &&
                (item.Status == EmergencyIncidentStatus.Dispatched || item.Status == EmergencyIncidentStatus.Arrived), ct);
        if (incident is not null &&
            (!ConsultationAccess.TryGetIdentity(User, out var identity) || incident.OperatorId != identity.UserId))
            return Forbid();
        if (incident is not null)
        {
            db.EmergencyLocationSnapshots.Add(EmergencyLocationSnapshot.Create(
                incident.Id, EmergencyLocationSource.Ambulance, request.Latitude, request.Longitude, request.AccuracyMeters));
            db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
                incident.Id,
                EmergencyIncidentEventType.AmbulanceLocationUpdated,
                incident.OperatorId,
                EmergencyActorRole.Operator,
                "Ambulance location updated."));
        }

        await db.SaveChangesAsync(ct);

        await emergencyHub.Clients.Group(EmergencyHub.AmbulanceTrackingGroup(ambulance.TenantId!)).SendAsync("AmbulanceLocationUpdated", new
        {
            AmbulanceId = id,
            request.Latitude,
            request.Longitude,
            UpdatedAt = DateTime.UtcNow
        }, ct);

        if (incident is not null)
        {
            await emergencyHub.Clients.Group(EmergencyGroupName(incident.Id)).SendAsync("AmbulanceLocationUpdated", new
            {
                IncidentId = incident.Id,
                AmbulanceId = id,
                request.Latitude,
                request.Longitude,
                UpdatedAt = ambulance.UpdatedAt
            }, ct);
        }

        return Ok(new LocationResponse(request.Latitude, request.Longitude, request.AccuracyMeters, DateTime.UtcNow));
    }

    /// <summary>Ambulansın müsait veya çevrimdışı durumunu değiştirir; aktif göreve atanmış ambulans değiştirilemez.</summary>
    [HttpPut("ambulances/{id:guid}/status")]
    [Authorize(Policy = "DoctorOrOperator")]
    public async Task<IActionResult> UpdateAmbulanceStatus(Guid id, UpdateAmbulanceStatusRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();
        if (request.Status is not (AmbulanceStatus.Available or AmbulanceStatus.Offline))
            return BadRequest("Only Available or Offline can be set directly.");

        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (ambulance is null)
            return NotFound();

        var activeIncident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.AmbulanceId == id &&
            (item.Status == EmergencyIncidentStatus.Dispatched || item.Status == EmergencyIncidentStatus.Arrived), ct);
        if (activeIncident is not null)
        {
            if (activeIncident.OperatorId != identity.UserId)
                return Forbid();
            return Conflict("An ambulance assigned to an active incident cannot be taken out of service or marked available.");
        }

        EmergencyIncident? lastIncident = null;
        if (ambulance.Status == AmbulanceStatus.Returning)
        {
            lastIncident = await db.EmergencyIncidents
                .Where(item => item.AmbulanceId == id)
                .OrderByDescending(item => item.CreatedAt)
                .FirstOrDefaultAsync(ct);
            var cancellationDetails = AssignmentCancellationDetails(id);
            var lastCancellation = await db.EmergencyIncidentEvents
                .Where(item => item.Type == EmergencyIncidentEventType.AmbulanceAssignmentCancelled &&
                    item.Details == cancellationDetails)
                .OrderByDescending(item => item.CreatedAt)
                .FirstOrDefaultAsync(ct);
            if (lastCancellation is not null &&
                (lastIncident is null || lastCancellation.CreatedAt >= (lastIncident.DispatchedAt ?? lastIncident.CreatedAt)))
                lastIncident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == lastCancellation.IncidentId, ct);
            if (!identity.IsAdmin && lastIncident?.OperatorId != identity.UserId)
                return Forbid();
        }

        ambulance.UpdateStatus(request.Status);
        if (lastIncident is not null)
        {
            db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
                lastIncident.Id,
                EmergencyIncidentEventType.AmbulanceStatusChanged,
                identity.UserId,
                EmergencyActorRole.Operator,
                $"Ambulance status changed to {request.Status}."));
        }
        await db.SaveChangesAsync(ct);

        var response = MapAmbulance(ambulance);
        await emergencyHub.Clients.Group(EmergencyHub.AmbulanceTrackingGroup(ambulance.TenantId!)).SendAsync("AmbulanceStatusUpdated", response, ct);
        return Ok(response);
    }

    private static string AssignmentCancellationDetails(Guid ambulanceId) =>
        $"Ambulance assignment cancelled: {ambulanceId}. Incident remains open.";

    private static EmergencyIncidentResponse MapIncident(EmergencyIncident incident) => new(
        incident.Id,
        incident.PatientId,
        incident.OperatorId,
        incident.Latitude,
        incident.Longitude,
        incident.AccuracyMeters,
        incident.AddressHint,
        incident.Status,
        incident.AmbulanceId,
        incident.CreatedAt,
        incident.DispatchedAt,
        incident.ArrivedAt,
        incident.CompletedAt);

    private static string HashAmbulanceDeviceToken(string token)
        => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static double DistanceInMeters(double latitude1, double longitude1, double latitude2, double longitude2)
    {
        const double earthRadiusMeters = 6371000d;
        var lat1 = latitude1 * Math.PI / 180d;
        var lat2 = latitude2 * Math.PI / 180d;
        var deltaLat = (latitude2 - latitude1) * Math.PI / 180d;
        var deltaLon = (longitude2 - longitude1) * Math.PI / 180d;
        var haversine = Math.Sin(deltaLat / 2d) * Math.Sin(deltaLat / 2d) +
                        Math.Cos(lat1) * Math.Cos(lat2) *
                        Math.Sin(deltaLon / 2d) * Math.Sin(deltaLon / 2d);
        return 2d * earthRadiusMeters * Math.Atan2(Math.Sqrt(haversine), Math.Sqrt(1d - haversine));
    }

    private static AmbulanceResponse MapAmbulance(Ambulance ambulance)
    {
        var updatedAt = ambulance.LastHeartbeatAt ?? ambulance.UpdatedAt ?? ambulance.CreatedAt;
        var isLocationStale = ambulance.LastHeartbeatAt is not DateTime heartbeatAt ||
            DateTime.UtcNow - heartbeatAt > TimeSpan.FromMinutes(2);
        return new AmbulanceResponse(ambulance.Id, ambulance.Name, ambulance.PlateNumber, ambulance.Latitude,
            ambulance.Longitude, ambulance.Status, ambulance.Capabilities, ambulance.LastHeartbeatAt,
            isLocationStale, updatedAt);
    }

    private static AmbulanceResponse MapFleetAmbulance(Ambulance ambulance) =>
        MapAmbulance(ambulance) with { PhoneNumber = ambulance.PhoneNumber };

    private static string NavigationUrl(double latitude, double longitude)
        => $"https://www.google.com/maps/dir/?api=1&destination={latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)},{longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&travelmode=driving";

    private static string EmergencyGroupName(Guid incidentId) => $"emergency-{incidentId:N}";
    private static string AmbulanceGroupName(Guid ambulanceId) => $"emergency-ambulance-{ambulanceId:N}";

    public sealed record CreateEmergencyIncidentRequest(double Latitude, double Longitude, double? AccuracyMeters, string? AddressHint);
    public sealed record UpdateEmergencyLocationRequest(double Latitude, double Longitude, double? AccuracyMeters);
    public sealed record UpdateEmergencyIncidentStatusRequest(EmergencyIncidentStatus Status);
    public sealed record UpdateAmbulanceStatusRequest(AmbulanceStatus Status);
    /// <summary>Yeni ambulansın kimlik, konum ve isteğe bağlı telefon bilgileri.</summary>
    public sealed record CreateAmbulanceRequest(string Name, string PlateNumber, double Latitude, double Longitude, string? PhoneNumber = null);
    public sealed record EmergencyIncidentResponse(Guid Id, Guid PatientId, Guid? OperatorId, double Latitude, double Longitude, double? AccuracyMeters, string? AddressHint, EmergencyIncidentStatus Status, Guid? AmbulanceId, DateTime CreatedAt, DateTime? DispatchedAt, DateTime? ArrivedAt, DateTime? CompletedAt);
    public sealed record AmbulanceResponse(Guid Id, string Name, string PlateNumber, double Latitude, double Longitude, AmbulanceStatus Status, string[] Capabilities, DateTime? LastHeartbeatAt, bool LocationIsStale, DateTime UpdatedAt, string? PhoneNumber = null);
    public sealed record AmbulanceDeviceTokenResponse(Guid AmbulanceId, string DeviceToken, string HeaderName);
    public sealed record LiveTrackingSnapshotResponse(List<AmbulanceResponse> Ambulances, List<EmergencyIncidentResponse> OpenIncidents, List<EmergencyIncidentResponse> MyIncidents);
    public sealed record AmbulanceDispatchResponse(EmergencyIncidentResponse Incident, AmbulanceResponse Ambulance, double DestinationLatitude, double DestinationLongitude, string NavigationUrl);
    public sealed record LocationResponse(double Latitude, double Longitude, double? AccuracyMeters, DateTime UpdatedAt);
    public sealed record LocationHistoryResponse(Guid Id, EmergencyLocationSource Source, double Latitude, double Longitude, double? AccuracyMeters, DateTime CreatedAt);
    public sealed record EmergencyIncidentEventResponse(Guid Id, EmergencyIncidentEventType Type, Guid? ActorId, EmergencyActorRole ActorRole, string? Details, DateTime CreatedAt);
}
