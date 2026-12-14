using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Contracts;
using MyProject.WebAPI.Hubs;
using MyProject.WebAPI.Navigation;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/emergency")]
public sealed class EmergencyOperationsController(
    AppDbContext db,
    IHubContext<EmergencyHub> emergencyHub,
    IMapRoutingService mapRoutingService) : ControllerBase
{
    private static readonly TimeSpan LocationFreshness = TimeSpan.FromMinutes(2);

    /// <summary>Ambulansın müsaitliğini ve oksijen/AED gibi ekipman yeteneklerini günceller.</summary>
    [HttpPut("ambulances/{id:guid}/availability")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateAvailability(Guid id, UpdateAmbulanceAvailabilityRequest request, CancellationToken ct)
    {
        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (ambulance is null)
            return NotFound();

        var hasActiveIncident = await db.EmergencyIncidents.AnyAsync(item => item.AmbulanceId == id &&
            (item.Status == EmergencyIncidentStatus.Dispatched || item.Status == EmergencyIncidentStatus.Arrived), ct);
        if (hasActiveIncident)
            return Conflict("Availability cannot be changed while an incident is active.");

        try
        {
            ambulance.UpdateAvailability(request.Available, request.Capabilities ?? []);
        }
        catch (ArgumentOutOfRangeException ex)
        {
            return BadRequest(ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(ex.Message);
        }

        await db.SaveChangesAsync(ct);
        var response = MapAmbulance(ambulance);
        await emergencyHub.Clients.Group(EmergencyHub.AmbulanceTrackingGroup(ambulance.TenantId!)).SendAsync("AmbulanceStatusUpdated", response, ct);
        return Ok(response);
    }

    /// <summary>Yol ağına göre mesafe ve süre hesaplayıp güncel, müsait ambulansları önerir.</summary>
    /// <remarks>Rota tahmini harita yol ağına dayanır; canlı trafik ve acil araç önceliği içermeyebilir. Sevk kararını operatör verir.</remarks>
    [HttpGet("incidents/{id:guid}/response-recommendation")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetResponseRecommendation(Guid id, [FromQuery] string[]? requiredCapabilities, CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null || incident.OperatorId != operatorId)
            return NotFound();
        if (incident.Status != EmergencyIncidentStatus.OperatorAssigned)
            return Conflict("A response recommendation is available after the incident is claimed and before dispatch.");

        var required = (requiredCapabilities ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item))
            .Select(item => item.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();
        if (required.Length > 20 || required.Any(item => item.Length > 50))
            return BadRequest("Specify at most 20 required capabilities, each up to 50 characters.");

        var now = DateTime.UtcNow;
        var fleet = await db.Ambulances.AsNoTracking()
            .Where(item => item.Status != AmbulanceStatus.Offline)
            .ToListAsync(ct);
        var candidates = fleet.Select(item =>
        {
            var isLocationFresh = item.LastHeartbeatAt is DateTime heartbeatAt && now - heartbeatAt <= LocationFreshness;
            var missing = required.Except(item.Capabilities, StringComparer.OrdinalIgnoreCase).ToArray();
            var eligible = item.Status == AmbulanceStatus.Available && isLocationFresh && missing.Length == 0;
            var reasons = new List<string>();
            if (item.Status != AmbulanceStatus.Available)
                reasons.Add("Ambulance is not available.");
            if (!isLocationFresh)
                reasons.Add("No GPS heartbeat received within the last two minutes.");
            if (missing.Length > 0)
                reasons.Add($"Missing required capabilities: {string.Join(", ", missing)}.");
            return new CandidateContext(item, eligible, reasons);
        }).ToList();

        Dictionary<Guid, DrivingRoute?> routes;
        try
        {
            using var routeGate = new SemaphoreSlim(4);
            var routeResults = await Task.WhenAll(candidates
                .Where(candidate => candidate.IsEligible)
                .Select(async candidate =>
                {
                    await routeGate.WaitAsync(ct);
                    try
                    {
                        var route = await mapRoutingService.GetDrivingRouteAsync(
                            candidate.Ambulance.Latitude,
                            candidate.Ambulance.Longitude,
                            incident.Latitude,
                            incident.Longitude,
                            ct);
                        return (candidate.Ambulance.Id, Route: route);
                    }
                    finally
                    {
                        routeGate.Release();
                    }
                }));
            routes = routeResults.ToDictionary(result => result.Id, result => result.Route);
        }
        catch (MapRoutingException exception)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, exception.Message);
        }

        var responseCandidates = candidates.Select(candidate =>
        {
            routes.TryGetValue(candidate.Ambulance.Id, out var route);
            var reasons = candidate.Reasons;
            var eligible = candidate.IsEligible && route is not null;
            if (candidate.IsEligible && route is null)
                reasons.Add("No driving route is available from the ambulance to this incident.");

            return new ResponseCandidate(
                MapAmbulance(candidate.Ambulance),
                route is null ? null : Math.Round(route.DistanceMeters),
                route is null ? null : Math.Ceiling(route.DurationSeconds / 60d),
                eligible,
                reasons,
                route is null ? null : $"/api/emergency/incidents/{id:D}/route?ambulanceId={candidate.Ambulance.Id:D}");
        }).OrderBy(candidate => candidate.EstimatedArrivalMinutes ?? double.MaxValue).ToList();

        return Ok(new ResponseRecommendationResponse(
            id,
            now,
            "Distance and duration follow the map provider's driving road network. Live traffic and emergency-vehicle priority may not be included; confirm the route before dispatch.",
            responseCandidates.FirstOrDefault(candidate => candidate.Eligible),
            responseCandidates));
    }

    /// <summary>Bir ambulansın olay yerine yol ağı üzerinden rotasını ve haritada çizilebilir GeoJSON geometrisini döndürür.</summary>
    /// <remarks>GeoJSON koordinatları [longitude, latitude] sırasındadır. Harita sağlayıcısı çevrimdışıysa tahmini rota hesaplanır.</remarks>
    [HttpGet("incidents/{id:guid}/route")]
    [Authorize(Policy = "EmergencyUser")]
    public async Task<IActionResult> GetIncidentRoute(Guid id, [FromQuery] Guid ambulanceId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();

        var authorized = identity.IsAdmin ||
            (identity.Role == ApiParticipantRole.Patient && incident.PatientId == identity.UserId) ||
            (identity.Role is ApiParticipantRole.Doctor or ApiParticipantRole.Operator &&
             (incident.OperatorId == identity.UserId || incident.OperatorId is null));
        if (!authorized)
            return NotFound();

        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict("A route is not available for a completed or cancelled incident.");

        var ambulance = await db.Ambulances.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
        if (ambulance is null)
            return NotFound("Ambulance was not found.");
        if (ambulance.Status == AmbulanceStatus.Offline)
            return Conflict("An active ambulance is required to calculate a route.");
        if (incident.AmbulanceId is Guid assignedAmbulanceId && assignedAmbulanceId != ambulanceId)
            return Conflict("The route ambulance does not match the ambulance assigned to this incident.");
        if (incident.AmbulanceId is null && ambulance.Status != AmbulanceStatus.Available)
            return Conflict("Only an available ambulance can be previewed before assignment.");

        try
        {
            var route = await mapRoutingService.GetDrivingRouteAsync(
                ambulance.Latitude,
                ambulance.Longitude,
                incident.Latitude,
                incident.Longitude,
                ct);
            if (route is not null)
            {
                return Ok(new AmbulanceRouteResponse(
                    id,
                    ambulanceId,
                    route.DistanceMeters,
                    Math.Round(route.DistanceMeters / 1000d, 2),
                    route.DurationSeconds,
                    Math.Ceiling(route.DurationSeconds / 60d),
                    new GeoJsonLineString("LineString", route.Coordinates),
                    "OSRM",
                    "Map road-network estimate; live traffic and emergency-vehicle priority may not be included."));
            }
        }
        catch (MapRoutingException)
        {
            // Fall through to Haversine fallback route when external map provider is unavailable.
        }

        var distanceMeters = Math.Max(0, HaversineMeters(ambulance.Latitude, ambulance.Longitude, incident.Latitude, incident.Longitude));
        var distanceKm = Math.Round(distanceMeters / 1000d, 2);
        var durationSeconds = Math.Max(60, (distanceKm / 45d) * 3600d);
        var etaMinutes = distanceKm < 0.1 ? 1d : Math.Ceiling(durationSeconds / 60d);
        var fallbackCoords = new[]
        {
            new[] { ambulance.Longitude, ambulance.Latitude },
            new[] { (ambulance.Longitude + incident.Longitude) / 2d, (ambulance.Latitude + incident.Latitude) / 2d },
            new[] { incident.Longitude, incident.Latitude }
        };

        return Ok(new AmbulanceRouteResponse(
            id,
            ambulanceId,
            Math.Round(distanceMeters, 1),
            distanceKm,
            Math.Round(durationSeconds, 1),
            etaMinutes,
            new GeoJsonLineString("LineString", fallbackCoords),
            "TeleTip Tahmini Rota",
            "Harici harita servisi çevrimdışı olduğu için kuş uçuşu tahmini rota ve süre hesaplandı."));
    }

    /// <summary>Ambulans ile olay yeri arasındaki en fazla üç alternatif yol rotasını ve haritada çizilebilir geometrilerini döndürür.</summary>
    /// <remarks>Alternatifler harita servisinin sunduğu yol seçenekleridir; canlı trafik ve acil araç önceliği içermeyebilir.</remarks>
    [HttpGet("incidents/{id:guid}/route-alternatives")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetIncidentRouteAlternatives(Guid id, [FromQuery] Guid ambulanceId, CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == id && item.OperatorId == operatorId, ct);
        if (incident is null)
            return NotFound();
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict("Routes are not available for a completed or cancelled incident.");

        var ambulance = await db.Ambulances.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
        if (ambulance is null)
            return NotFound("Ambulance was not found.");
        if (ambulance.Status == AmbulanceStatus.Offline ||
            ambulance.LastHeartbeatAt is not DateTime heartbeatAt ||
            DateTime.UtcNow - heartbeatAt > LocationFreshness)
            return Conflict("A current ambulance GPS location is required to calculate route alternatives.");
        if (incident.AmbulanceId is Guid assignedAmbulanceId && assignedAmbulanceId != ambulanceId)
            return Conflict("The route ambulance does not match the ambulance assigned to this incident.");
        if (incident.AmbulanceId is null && ambulance.Status != AmbulanceStatus.Available)
            return Conflict("Only an available ambulance can be previewed before assignment.");

        try
        {
            var routes = await mapRoutingService.GetDrivingRoutesAsync(
                ambulance.Latitude,
                ambulance.Longitude,
                incident.Latitude,
                incident.Longitude,
                ct);
            if (routes.Count == 0)
                return UnprocessableEntity("The map provider could not find a driving route between these locations.");

            var alternatives = routes.Select((route, index) => new AmbulanceRouteAlternativeResponse(
                index + 1,
                route.DistanceMeters,
                Math.Round(route.DistanceMeters / 1000d, 2),
                route.DurationSeconds,
                Math.Ceiling(route.DurationSeconds / 60d),
                new GeoJsonLineString("LineString", route.Coordinates))).ToArray();

            return Ok(new AmbulanceRouteAlternativesResponse(
                id,
                ambulanceId,
                DateTime.UtcNow,
                "OSRM",
                "Alternatives are road-network estimates; live traffic and emergency-vehicle priority may not be included.",
                alternatives));
        }
        catch (MapRoutingException exception)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, exception.Message);
        }
    }

    /// <summary>Ambulansın olay yerine ilerlemesi için seçilen dilde dönüş talimatlarını, yol adlarını ve manevra konumlarını döndürür.</summary>
    /// <remarks>Bu yönlendirme yardımcısıdır; canlı trafik, siren önceliği veya resmî acil araç navigasyonu sağlamaz.</remarks>
    [HttpGet("incidents/{id:guid}/route-guidance")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetIncidentRouteGuidance(
        Guid id,
        [FromQuery] Guid ambulanceId,
        [FromQuery] string? language = null,
        CancellationToken ct = default)
    {
        var selectedLanguage = language ?? CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        var instructionLanguage = selectedLanguage.Trim().ToLowerInvariant() switch
        {
            "tr" => RouteInstructionLanguage.Turkish,
            "en" => RouteInstructionLanguage.English,
            _ => (RouteInstructionLanguage?)null
        };
        if (instructionLanguage is null)
            return BadRequest(CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "en"
                ? "language must be 'tr' or 'en'."
                : "language parametresi 'tr' veya 'en' olmalıdır.");

        if (!TryGetDoctor(out var operatorId))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == id && item.OperatorId == operatorId, ct);
        if (incident is null)
            return NotFound();
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict("Navigation guidance is not available for a completed or cancelled incident.");

        var ambulance = await db.Ambulances.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
        if (ambulance is null)
            return NotFound("Ambulance was not found.");
        if (ambulance.Status == AmbulanceStatus.Offline ||
            ambulance.LastHeartbeatAt is not DateTime heartbeatAt ||
            DateTime.UtcNow - heartbeatAt > LocationFreshness)
            return Conflict("A current ambulance GPS location is required to calculate navigation guidance.");
        if (incident.AmbulanceId is Guid assignedAmbulanceId && assignedAmbulanceId != ambulanceId)
            return Conflict("The route ambulance does not match the ambulance assigned to this incident.");
        if (incident.AmbulanceId is null && ambulance.Status != AmbulanceStatus.Available)
            return Conflict("Only an available ambulance can be previewed before assignment.");

        try
        {
            var route = await mapRoutingService.GetDrivingRouteAsync(
                ambulance.Latitude,
                ambulance.Longitude,
                incident.Latitude,
                incident.Longitude,
                ct,
                instructionLanguage.Value);
            if (route is null)
                return UnprocessableEntity("The map provider could not find a driving route between these locations.");

            return Ok(new AmbulanceRouteGuidanceResponse(
                id,
                ambulanceId,
                route.DistanceMeters,
                Math.Round(route.DistanceMeters / 1000d, 2),
                route.DurationSeconds,
                Math.Ceiling(route.DurationSeconds / 60d),
                instructionLanguage.Value == RouteInstructionLanguage.English ? "en" : "tr",
                route.Steps,
                "OSRM",
                instructionLanguage.Value == RouteInstructionLanguage.English
                    ? "Road-network estimate; live traffic and emergency-vehicle priority may not be included."
                    : "Yol ağı tahminidir; canlı trafik ve acil araç önceliğini içermeyebilir."));
        }
        catch (MapRoutingException exception)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, exception.Message);
        }
    }

    /// <summary>Operatör JWT'siyle veya atanmış ambulansın X-Ambulance-Token anahtarıyla görev alındı onayı kaydeder.</summary>
    [HttpPost("incidents/{id:guid}/acknowledgements")]
    [AllowAnonymous]
    public async Task<IActionResult> AcknowledgeIncident(
        Guid id,
        [FromHeader(Name = "X-Ambulance-Token")] string? deviceToken,
        CancellationToken ct)
    {
        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();

        EmergencyIncidentEventType type;
        Guid? actorId;
        EmergencyActorRole actorRole;
        if (ConsultationAccess.TryGetIdentity(User, out var identity) && identity.Role == ApiParticipantRole.Doctor)
        {
            if (incident.OperatorId != identity.UserId)
                return Forbid();
            type = EmergencyIncidentEventType.OperatorAcknowledged;
            actorId = identity.UserId;
            actorRole = EmergencyActorRole.Operator;
        }
        else
        {
            if (incident.AmbulanceId is not Guid ambulanceId)
                return Unauthorized();
            var ambulance = await db.Ambulances.AsNoTracking().FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
            if (!IsValidDeviceToken(ambulance, deviceToken))
                return Unauthorized();
            type = EmergencyIncidentEventType.AmbulanceAcknowledged;
            actorId = null;
            actorRole = EmergencyActorRole.System;
        }

        if (await db.EmergencyIncidentEvents.AnyAsync(item => item.IncidentId == id && item.Type == type, ct))
            return Conflict("This participant has already acknowledged the incident.");

        var acknowledgement = EmergencyIncidentEvent.Create(id, type, actorId, actorRole, "Incident assignment acknowledged.");
        db.EmergencyIncidentEvents.Add(acknowledgement);
        await db.SaveChangesAsync(ct);
        await emergencyHub.Clients.Group(EmergencyGroupName(id)).SendAsync("EmergencyAcknowledged", new
        {
            IncidentId = id,
            acknowledgement.Type,
            acknowledgement.CreatedAt
        }, ct);
        return Ok(new IncidentAcknowledgementResponse(id, acknowledgement.Type, acknowledgement.CreatedAt));
    }

    /// <summary>Hastanın acil durumda paylaşılmasını istediği alerji, ilaç, sağlık durumu ve yakın iletişim bilgilerini kaydeder.</summary>
    /// <remarks>SharingEnabled false ise bu bilgiler acil durum operatörlerine gösterilmez.</remarks>
    [HttpPut("patient-profile")]
    [Authorize(Policy = "Patient")]
    public async Task<IActionResult> UpdatePatientEmergencyProfile(UpdatePatientEmergencyProfileRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Patient)
            return Forbid();

        var patient = await db.Patients.FirstOrDefaultAsync(item => item.Id == identity.UserId, ct);
        if (patient is null)
            return NotFound();

        var result = patient.UpdateEmergencyProfile(
            request.Allergies,
            request.Medications,
            request.Conditions,
            request.EmergencyContactName,
            request.EmergencyContactPhone,
            request.SharingEnabled);
        if (result.IsFailure)
            return BadRequest(result.Error);

        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Atanmış operatöre, hastanın paylaşım izni verdiği kritik acil sağlık bilgilerini gösterir ve erişimi kaydeder.</summary>
    [HttpGet("incidents/{id:guid}/patient-emergency-profile")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetPatientEmergencyProfile(Guid id, CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id && item.OperatorId == operatorId, ct);
        if (incident is null)
            return NotFound();
        var patient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(item => item.Id == incident.PatientId, ct);
        if (patient is null)
            return NotFound();
        if (!patient.EmergencyProfileSharingEnabled)
            return StatusCode(StatusCodes.Status403Forbidden, "The patient has not enabled emergency profile sharing.");

        db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
            id,
            EmergencyIncidentEventType.EmergencyProfileAccessed,
            operatorId,
            EmergencyActorRole.Operator,
            "Operator accessed the consented emergency profile."));
        await db.SaveChangesAsync(ct);
        return Ok(MapPatientProfile(patient));
    }

    /// <summary>Açık çağrı için operatör gerekçeli eskalasyon kaydı oluşturur ve operatör kuyruğuna anlık bildirim gönderir.</summary>
    [HttpPost("incidents/{id:guid}/escalations")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> EscalateIncident(Guid id, EscalateIncidentRequest request, CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();
        if (string.IsNullOrWhiteSpace(request.Reason) || request.Reason.Trim().Length > 500)
            return BadRequest("An escalation reason between 1 and 500 characters is required.");

        var incident = await db.EmergencyIncidents.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (incident is null)
            return NotFound();
        if (incident.OperatorId is Guid assignedOperator && assignedOperator != operatorId)
            return Forbid();
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict("A closed incident cannot be escalated.");

        var escalation = EmergencyIncidentEvent.Create(
            id,
            EmergencyIncidentEventType.Escalated,
            operatorId,
            EmergencyActorRole.Operator,
            request.Reason.Trim());
        db.EmergencyIncidentEvents.Add(escalation);
        await db.SaveChangesAsync(ct);
        await emergencyHub.Clients.Group("emergency-operators").SendAsync("EmergencyIncidentEscalated", new
        {
            IncidentId = id,
            escalation.Details,
            escalation.CreatedAt,
            EscalatedBy = operatorId
        }, ct);
        return Accepted(new IncidentEscalationResponse(id, escalation.Details!, escalation.CreatedAt));
    }

    /// <summary>Yetkili operatör için hastane devrinde kullanılabilecek çağrı, ambulans, konum ve işlem zaman çizelgesini hazırlar.</summary>
    /// <remarks>Hasta acil profili yalnızca paylaşım izni açıksa rapora eklenir; profile erişim denetim günlüğüne yazılır.</remarks>
    [HttpGet("incidents/{id:guid}/handoff-report")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetHandoffReport(Guid id, CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();

        var incident = await db.EmergencyIncidents.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id && item.OperatorId == operatorId, ct);
        if (incident is null)
            return NotFound();

        var events = await db.EmergencyIncidentEvents.AsNoTracking()
            .Where(item => item.IncidentId == id)
            .OrderBy(item => item.CreatedAt)
            .Select(item => new HandoffEventResponse(item.Type, item.ActorRole, item.Details, item.CreatedAt))
            .ToListAsync(ct);
        var locations = await db.EmergencyLocationSnapshots.AsNoTracking()
            .Where(item => item.IncidentId == id)
            .OrderBy(item => item.CreatedAt)
            .Select(item => new HandoffLocationResponse(item.Source, item.Latitude, item.Longitude, item.AccuracyMeters, item.CreatedAt))
            .ToListAsync(ct);

        AmbulanceResponse? ambulance = null;
        if (incident.AmbulanceId is Guid ambulanceId)
        {
            var entity = await db.Ambulances.AsNoTracking().FirstOrDefaultAsync(item => item.Id == ambulanceId, ct);
            if (entity is not null)
                ambulance = MapAmbulance(entity);
        }

        EmergencyPatientProfileResponse? patientProfile = null;
        var patient = await db.Patients.FirstOrDefaultAsync(item => item.Id == incident.PatientId, ct);
        if (patient?.EmergencyProfileSharingEnabled == true)
        {
            patientProfile = MapPatientProfile(patient);
            db.EmergencyIncidentEvents.Add(EmergencyIncidentEvent.Create(
                id,
                EmergencyIncidentEventType.EmergencyProfileAccessed,
                operatorId,
                EmergencyActorRole.Operator,
                "Operator accessed the consented emergency profile through the handoff report."));
            await db.SaveChangesAsync(ct);
        }

        return Ok(new HandoffReportResponse(MapIncident(incident), ambulance, patientProfile, events, locations, DateTime.UtcNow));
    }

    /// <summary>Operatörün açık onayla sınırlı acil devir özetini olayın uygulama içi katılımcılarıyla paylaşır.</summary>
    /// <remarks>Dış 112/acil servis entegrasyonu değildir; AI çağrı veya sevk başlatmaz. Hasta acil profil paylaşım izni etkin olmalıdır.</remarks>
    [HttpPost("incidents/{id:guid}/share-handoff")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> ShareInAppEmergencyHandoff(
        Guid id,
        ShareEmergencyHandoffRequest request,
        CancellationToken ct)
    {
        if (!TryGetDoctor(out var operatorId))
            return Forbid();
        if (!request.Confirmed)
            return BadRequest("Acil devir paylaşımını başlatmak için açık onay gereklidir.");

        var incident = await db.EmergencyIncidents
            .FirstOrDefaultAsync(item => item.Id == id && item.OperatorId == operatorId, ct);
        if (incident is null)
            return NotFound();
        if (incident.Status is EmergencyIncidentStatus.Completed or EmergencyIncidentStatus.Cancelled)
            return Conflict("Tamamlanmış veya iptal edilmiş olay için acil devir paylaşılamaz.");

        var patient = await db.Patients.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == incident.PatientId, ct);
        if (patient is null)
            return NotFound();
        if (!patient.EmergencyProfileSharingEnabled)
            return StatusCode(StatusCodes.Status403Forbidden,
                "Hasta acil profil paylaşımını etkinleştirmediği için sağlık özeti paylaşılamaz.");

        var latestPatientLocation = await db.EmergencyLocationSnapshots.AsNoTracking()
            .Where(item => item.IncidentId == id && item.Source == EmergencyLocationSource.Patient)
            .OrderByDescending(item => item.CreatedAt)
            .Select(item => new EmergencyHandoffLocationResponse(item.Latitude, item.Longitude, item.AccuracyMeters, item.CreatedAt))
            .FirstOrDefaultAsync(ct);
        var now = DateTime.UtcNow;
        var freshPatientLocation = latestPatientLocation is not null &&
            now - latestPatientLocation.CapturedAtUtc <= LocationFreshness
                ? latestPatientLocation
                : null;

        var handoff = new InAppEmergencyHandoffResponse(
            id,
            incident.PatientId,
            patient.FirstName,
            patient.LastName,
            incident.Status,
            freshPatientLocation,
            freshPatientLocation is null ? "No patient GPS fix from the last two minutes is available." : null,
            new EmergencyPatientProfileResponse(
                patient.FirstName,
                patient.LastName,
                patient.EmergencyAllergies,
                patient.EmergencyMedications,
                patient.EmergencyConditions,
                patient.EmergencyContactName,
                patient.EmergencyContactPhone),
            now,
            "Uygulama içi devir özeti; 112/acil servis sistemine gönderilmemiştir.");

        var auditEvent = EmergencyIncidentEvent.Create(
            id,
            EmergencyIncidentEventType.InAppEmergencyHandoffShared,
            operatorId,
            EmergencyActorRole.Operator,
            "Assigned operator explicitly confirmed sharing a minimal emergency handoff with authenticated in-app incident participants.");
        db.EmergencyIncidentEvents.Add(auditEvent);
        await db.SaveChangesAsync(ct);

        await emergencyHub.Clients.Group(EmergencyGroupName(id))
            .SendAsync("InAppEmergencyHandoffShared", handoff, ct);
        return Accepted(handoff);
    }

    /// <summary>Son 1-90 gün için çağrı sayısı, eskalasyon ve ortalama yanıt, sevk, varış sürelerini toplu raporlar.</summary>
    [HttpGet("operations/metrics")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetOperationsMetrics([FromQuery] int days = 30, CancellationToken ct = default)
    {
        if (days is < 1 or > 90)
            return BadRequest("Days must be between 1 and 90.");

        var since = DateTime.UtcNow.AddDays(-days);
        var incidents = await db.EmergencyIncidents.AsNoTracking()
            .Where(item => item.CreatedAt >= since)
            .Select(item => new MetricsIncident(item.Id, item.CreatedAt, item.DispatchedAt, item.ArrivedAt, item.Status))
            .ToListAsync(ct);
        var ids = incidents.Select(item => item.Id).ToList();
        var events = await db.EmergencyIncidentEvents.AsNoTracking()
            .Where(item => ids.Contains(item.IncidentId))
            .Select(item => new MetricsEvent(item.IncidentId, item.Type, item.CreatedAt))
            .ToListAsync(ct);
        var eventLookup = events.GroupBy(item => item.IncidentId).ToDictionary(group => group.Key, group => group.ToList());

        var responseTimes = new List<double>();
        var dispatchTimes = new List<double>();
        var arrivalTimes = new List<double>();
        foreach (var incident in incidents)
        {
            var incidentEvents = eventLookup.GetValueOrDefault(incident.Id) ?? [];
            var assignedAt = incidentEvents.FirstOrDefault(item => item.Type == EmergencyIncidentEventType.OperatorAssigned)?.CreatedAt;
            var dispatchedAt = incident.DispatchedAt;
            if (assignedAt is DateTime assigned)
                responseTimes.Add((assigned - incident.CreatedAt).TotalSeconds);
            if (assignedAt is DateTime assignedTime && dispatchedAt is DateTime dispatchTime)
                dispatchTimes.Add((dispatchTime - assignedTime).TotalSeconds);
            if (dispatchedAt is DateTime dispatched && incident.ArrivedAt is DateTime arrived)
                arrivalTimes.Add((arrived - dispatched).TotalSeconds);
        }

        return Ok(new OperationsMetricsResponse(
            since,
            DateTime.UtcNow,
            incidents.Count,
            incidents.Count(item => item.Status == EmergencyIncidentStatus.Completed),
            incidents.Count(item => item.Status == EmergencyIncidentStatus.Cancelled),
            events.Count(item => item.Type == EmergencyIncidentEventType.Escalated),
            Average(responseTimes),
            Average(dispatchTimes),
            Average(arrivalTimes)));
    }

    /// <summary>Ambulans cihazının çevrimiçi olduğunu cihaz anahtarıyla doğrular ve son sinyal zamanını günceller.</summary>
    [HttpPost("ambulances/{id:guid}/heartbeat")]
    [AllowAnonymous]
    public async Task<IActionResult> RecordAmbulanceHeartbeat(
        Guid id,
        [FromHeader(Name = "X-Ambulance-Token")] string? deviceToken,
        CancellationToken ct)
    {
        var ambulance = await db.Ambulances.FirstOrDefaultAsync(item => item.Id == id, ct);
        if (!IsValidDeviceToken(ambulance, deviceToken))
            return Unauthorized();

        ambulance!.RecordHeartbeat();
        await db.SaveChangesAsync(ct);
        return Ok(new AmbulanceHeartbeatResponse(id, ambulance.LastHeartbeatAt!.Value, ambulance.Status));
    }

    private bool TryGetDoctor(out Guid operatorId)
    {
        operatorId = Guid.Empty;
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return false;
        operatorId = identity.UserId;
        return true;
    }

    private static bool IsValidDeviceToken(Ambulance? ambulance, string? token)
    {
        if (ambulance?.DeviceTokenHash is not string storedHash || token?.Length != 64)
            return false;
        var tokenHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        return CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(storedHash), Encoding.ASCII.GetBytes(tokenHash));
    }

    private static EmergencyPatientProfileResponse MapPatientProfile(Patient patient)
        => new(patient.FirstName, patient.LastName, patient.EmergencyAllergies, patient.EmergencyMedications,
            patient.EmergencyConditions, patient.EmergencyContactName, patient.EmergencyContactPhone);

    private static AmbulanceResponse MapAmbulance(Ambulance ambulance)
    {
        var updatedAt = ambulance.LastHeartbeatAt ?? ambulance.UpdatedAt ?? ambulance.CreatedAt;
        return new AmbulanceResponse(ambulance.Id, ambulance.Name, ambulance.PlateNumber, ambulance.Latitude,
            ambulance.Longitude, ambulance.Status, ambulance.Capabilities, ambulance.LastHeartbeatAt,
            DateTime.UtcNow - updatedAt > LocationFreshness, updatedAt);
    }

    private static EmergencyIncidentResponse MapIncident(EmergencyIncident incident)
        => new(incident.Id, incident.PatientId, incident.OperatorId, incident.Latitude, incident.Longitude,
            incident.AccuracyMeters, incident.AddressHint, incident.Status, incident.AmbulanceId, incident.CreatedAt,
            incident.DispatchedAt, incident.ArrivedAt, incident.CompletedAt);

    private sealed record CandidateContext(Ambulance Ambulance, bool IsEligible, List<string> Reasons);

    private static double? Average(IReadOnlyCollection<double> values)
        => values.Count == 0 ? null : Math.Round(values.Average(), 1);

    private static string EmergencyGroupName(Guid incidentId) => $"emergency-{incidentId:N}";

    private sealed record MetricsIncident(Guid Id, DateTime CreatedAt, DateTime? DispatchedAt, DateTime? ArrivedAt, EmergencyIncidentStatus Status);
    private sealed record MetricsEvent(Guid IncidentId, EmergencyIncidentEventType Type, DateTime CreatedAt);

    public sealed record UpdateAmbulanceAvailabilityRequest(bool Available, string[]? Capabilities);
    public sealed record ResponseCandidate(
        AmbulanceResponse Ambulance,
        double? EstimatedDistanceMeters,
        double? EstimatedArrivalMinutes,
        bool Eligible,
        List<string> Reasons,
        string? RouteUrl);
    public sealed record ResponseRecommendationResponse(Guid IncidentId, DateTime GeneratedAt, string EstimateDisclaimer, ResponseCandidate? Recommended, List<ResponseCandidate> Candidates);
    private static double HaversineMeters(double lat1, double lon1, double lat2, double lon2)
    {
        const double r = 6371000d;
        var dLat = (lat2 - lat1) * Math.PI / 180d;
        var dLon = (lon2 - lon1) * Math.PI / 180d;
        var a = Math.Sin(dLat / 2d) * Math.Sin(dLat / 2d) +
                Math.Cos(lat1 * Math.PI / 180d) * Math.Cos(lat2 * Math.PI / 180d) *
                Math.Sin(dLon / 2d) * Math.Sin(dLon / 2d);
        return r * 2d * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1d - a));
    }

    public sealed record GeoJsonLineString(string Type, IReadOnlyList<double[]> Coordinates);
    public sealed record AmbulanceRouteResponse(
        Guid IncidentId,
        Guid AmbulanceId,
        double DistanceMeters,
        double DistanceKilometers,
        double DurationSeconds,
        double EstimatedArrivalMinutes,
        GeoJsonLineString Geometry,
        string MapProvider,
        string Disclaimer);
    public sealed record AmbulanceRouteAlternativeResponse(
        int Rank,
        double DistanceMeters,
        double DistanceKilometers,
        double DurationSeconds,
        double EstimatedArrivalMinutes,
        GeoJsonLineString Geometry);
    public sealed record AmbulanceRouteAlternativesResponse(
        Guid IncidentId,
        Guid AmbulanceId,
        DateTime GeneratedAt,
        string MapProvider,
        string Disclaimer,
        IReadOnlyList<AmbulanceRouteAlternativeResponse> Alternatives);
    public sealed record AmbulanceRouteGuidanceResponse(
        Guid IncidentId,
        Guid AmbulanceId,
        double DistanceMeters,
        double DistanceKilometers,
        double DurationSeconds,
        double EstimatedArrivalMinutes,
        string Language,
        IReadOnlyList<DrivingRouteStep> Steps,
        string MapProvider,
        string Disclaimer);
    public sealed record IncidentAcknowledgementResponse(Guid IncidentId, EmergencyIncidentEventType Type, DateTime AcknowledgedAt);
    public sealed record UpdatePatientEmergencyProfileRequest(string? Allergies, string? Medications, string? Conditions, string? EmergencyContactName, string? EmergencyContactPhone, bool SharingEnabled);
    public sealed record ShareEmergencyHandoffRequest(bool Confirmed);
    public sealed record EmergencyHandoffLocationResponse(
        double Latitude,
        double Longitude,
        double? AccuracyMeters,
        DateTime CapturedAtUtc);
    public sealed record InAppEmergencyHandoffResponse(
        Guid IncidentId,
        Guid PatientId,
        string PatientFirstName,
        string PatientLastName,
        EmergencyIncidentStatus Status,
        EmergencyHandoffLocationResponse? LatestPatientLocation,
        string? LocationFreshnessNotice,
        EmergencyPatientProfileResponse PatientProfile,
        DateTime SharedAtUtc,
        string DeliveryScope);
    public sealed record EmergencyPatientProfileResponse(string FirstName, string LastName, string? Allergies, string? Medications, string? Conditions, string? EmergencyContactName, string? EmergencyContactPhone);
    public sealed record EscalateIncidentRequest(string Reason);
    public sealed record IncidentEscalationResponse(Guid IncidentId, string Reason, DateTime EscalatedAt);
    public sealed record HandoffEventResponse(EmergencyIncidentEventType Type, EmergencyActorRole ActorRole, string? Details, DateTime CreatedAt);
    public sealed record HandoffLocationResponse(EmergencyLocationSource Source, double Latitude, double Longitude, double? AccuracyMeters, DateTime CreatedAt);
    public sealed record HandoffReportResponse(EmergencyIncidentResponse Incident, AmbulanceResponse? Ambulance, EmergencyPatientProfileResponse? PatientEmergencyProfile, List<HandoffEventResponse> Events, List<HandoffLocationResponse> Locations, DateTime GeneratedAt);
    public sealed record OperationsMetricsResponse(DateTime From, DateTime To, int TotalIncidents, int CompletedIncidents, int CancelledIncidents, int EscalationCount, double? AverageOperatorResponseSeconds, double? AverageDispatchSeconds, double? AverageDispatchToArrivalSeconds);
    public sealed record AmbulanceHeartbeatResponse(Guid AmbulanceId, DateTime LastHeartbeatAt, AmbulanceStatus Status);
    public sealed record AmbulanceResponse(Guid Id, string Name, string PlateNumber, double Latitude, double Longitude, AmbulanceStatus Status, string[] Capabilities, DateTime? LastHeartbeatAt, bool LocationIsStale, DateTime UpdatedAt);
    public sealed record EmergencyIncidentResponse(Guid Id, Guid PatientId, Guid? OperatorId, double Latitude, double Longitude, double? AccuracyMeters, string? AddressHint, EmergencyIncidentStatus Status, Guid? AmbulanceId, DateTime CreatedAt, DateTime? DispatchedAt, DateTime? ArrivedAt, DateTime? CompletedAt);
}
