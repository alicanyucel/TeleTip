using System.ComponentModel.DataAnnotations;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Application.Features.TeleCare;
using MyProject.Infrastructure.Persistence;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;
using DeviceType = MyProject.Domain.Entities.DeviceType;
using IoTDevice = MyProject.Domain.Entities.IoTDevice;
using MeasurementType = MyProject.Domain.Entities.MeasurementType;
using MyProject.WebAPI.Security;

namespace MyProject.WebAPI.Controllers;

/// <summary>Yetkili kullanıcıların IoT sağlık cihazlarını ve cihaz ölçümlerini yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/iot/devices")]
public sealed class IoTDevicesController(ISender sender, AppDbContext db) : ControllerBase
{
    /// <summary>Erişim yetkisi doğrulandıktan sonra hasta için yeni bir IoT cihazı kaydeder.</summary>
    [HttpPost]
    public async Task<IActionResult> RegisterDevice([FromBody] RegisterIoTDeviceRequest request, CancellationToken ct)
    {
        if (!Enum.IsDefined(request.Type))
            return BadRequest("Device type is invalid.");
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
            return NotFound();

        var patientExists = await db.Patients.AsNoTracking().AnyAsync(patient => patient.Id == request.PatientId, ct);
        if (!patientExists)
            return NotFound();
        if (request.DeviceId.HasValue && await db.IoTDevices.IgnoreQueryFilters()
                .AnyAsync(device => device.Id == request.DeviceId.Value, ct))
            return Conflict("A device with this ID is already registered.");
        if (await SerialNumberExistsAsync(request.SerialNumber, null, ct))
            return Conflict("A device with this serial number is already registered.");

        var currentTenantId = User.FindFirst("tenant_id")?.Value;
        if (!string.IsNullOrWhiteSpace(currentTenantId))
        {
            var tenant = await db.Tenants.FirstOrDefaultAsync(item => item.Slug == currentTenantId, ct);
            if (tenant is not null)
            {
                var quotaError = await TenantResolver.CheckQuotaAsync(db, tenant, "Device", ct);
                if (quotaError is not null)
                    return StatusCode(StatusCodes.Status402PaymentRequired, new ProblemDetails { Title = quotaError });
            }
        }

        var result = await sender.Send(new CreateIoTDeviceCommand(
            request.PatientId, request.Name, request.SerialNumber, request.Type, request.DeviceId), ct);
        if (result.IsFailure)
            return BadRequest(result.Error);

        return CreatedAtAction(nameof(GetDevice), new { id = result.Value }, new
        {
            id = result.Value,
            request.PatientId,
            request.Name,
            request.SerialNumber,
            request.Type,
            isActive = true
        });
    }

    /// <summary>Kullanıcının erişebildiği sağlık cihazlarını listeler.</summary>
    [HttpGet]
    public async Task<IActionResult> GetDevices(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity))
            return Forbid();

        var devices = await db.IoTDevices.AsNoTracking()
            .Where(device => identity.IsAdmin || (identity.Role == ApiParticipantRole.Doctor
                ? db.TelemedicineConsultations.Any(consultation =>
                    consultation.DoctorId == identity.UserId && consultation.PatientId == device.PatientId)
                : device.PatientId == identity.UserId))
            .ToListAsync(ct);

        return Ok(devices);
    }

    /// <summary>Belirtilen cihazı, yalnızca cihazın hastasına erişim yetkisi varsa döndürür.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetDevice(Guid id, CancellationToken ct)
    {
        var device = await db.IoTDevices.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (device is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct))
        {
            return NotFound();
        }

        return Ok(device);
    }

    /// <summary>Yetkili doktor veya hastanın cihaz bilgilerini günceller.</summary>
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateDevice(Guid id, [FromBody] UpdateIoTDeviceRequest request, CancellationToken ct)
    {
        var device = await GetTrackedAuthorizedDeviceAsync(id, ct);
        if (device is null) return NotFound();
        if (!device.IsActive) return Conflict("Inactive devices cannot be updated.");
        if (await SerialNumberExistsAsync(request.SerialNumber, id, ct))
            return Conflict("A device with this serial number is already registered.");

        var result = device.UpdateDetails(request.Name, request.SerialNumber, request.Type);
        if (result.IsFailure) return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(device);
    }

    /// <summary>Cihazı devre dışı bırakıp geri alınabilir biçimde siler.</summary>
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteDevice(Guid id, CancellationToken ct)
    {
        var device = await GetTrackedAuthorizedDeviceAsync(id, ct);
        if (device is null) return NotFound();
        device.Deactivate();
        device.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Yetkili hastanın cihazına ait ölçümleri, en yeniden eskiye sayfalı olarak listeler.</summary>
    [HttpGet("{deviceId:guid}/measurements")]
    public async Task<IActionResult> GetMeasurements(
        Guid deviceId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
    {
        if (page < 1 || pageSize is < 1 or > 100 || page > int.MaxValue / pageSize)
            return BadRequest("Page must be positive and pageSize must be between 1 and 100.");

        var device = await GetAuthorizedDeviceAsync(deviceId, ct);
        if (device is null)
            return NotFound();

        var query = db.HealthMeasurements.AsNoTracking()
            .Where(measurement => measurement.DeviceId == deviceId);
        var totalCount = await query.CountAsync(ct);
        var fetched = await query
            .OrderByDescending(measurement => measurement.MeasuredAt)
            .ThenByDescending(measurement => measurement.Id)
            .Take(page * pageSize)
            .ToListAsync(ct);
        var measurements = fetched.Skip((page - 1) * pageSize).ToList();

        return Ok(new { items = measurements, page, pageSize, totalCount });
    }

    /// <summary>Bir cihaz ölçümünü kaydeder; hasta kimliği doğrulanmış cihaz kaydından alınır.</summary>
    [HttpPost("{deviceId:guid}/measurements")]
    public async Task<IActionResult> CreateMeasurement(
        Guid deviceId,
        [FromBody] IoTMeasurementRequest request,
        CancellationToken ct)
    {
        var device = await GetAuthorizedDeviceAsync(deviceId, ct);
        if (device is null || !device.IsActive)
            return NotFound();

        if (!Enum.IsDefined(request.Type) || request.Value < 0 ||
            string.IsNullOrWhiteSpace(request.Unit) || request.MeasuredAt == default)
        {
            return BadRequest("Measurement type, value, unit, or measuredAt is invalid.");
        }

        var result = await sender.Send(new CreateHealthMeasurementCommand(
            device.PatientId,
            device.Id,
            request.Type,
            request.Value,
            request.Unit,
            request.MeasuredAt), ct);

        if (result.IsFailure)
            return BadRequest(result.Error);

        var measurement = await db.HealthMeasurements.AsNoTracking()
            .FirstAsync(item => item.Id == result.Value, ct);
        return CreatedAtAction(nameof(GetDeviceMeasurement),
            new { deviceId, measurementId = result.Value }, measurement);
    }

    /// <summary>Yetkili kullanıcıya belirtilen cihaz ölçümünü döndürür.</summary>
    [HttpGet("{deviceId:guid}/measurements/{measurementId:guid}")]
    public async Task<IActionResult> GetDeviceMeasurement(Guid deviceId, Guid measurementId, CancellationToken ct)
    {
        var device = await GetAuthorizedDeviceAsync(deviceId, ct);
        if (device is null)
            return NotFound();

        var measurement = await db.HealthMeasurements.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == measurementId && item.DeviceId == deviceId, ct);
        return measurement is null ? NotFound() : Ok(measurement);
    }

    private async Task<IoTDevice?> GetAuthorizedDeviceAsync(Guid deviceId, CancellationToken ct)
    {
        var device = await db.IoTDevices.AsNoTracking().FirstOrDefaultAsync(item => item.Id == deviceId, ct);
        if (device is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct))
        {
            return null;
        }

        return device;
    }

    private async Task<IoTDevice?> GetTrackedAuthorizedDeviceAsync(Guid deviceId, CancellationToken ct)
    {
        var device = await db.IoTDevices.FirstOrDefaultAsync(item => item.Id == deviceId, ct);
        if (device is null || !ConsultationAccess.TryGetIdentity(User, out var identity) ||
            !await ConsultationAccess.CanAccessPatientAsync(db, device.PatientId, identity, ct))
        {
            return null;
        }

        return device;
    }

    private Task<bool> SerialNumberExistsAsync(string serialNumber, Guid? exceptId, CancellationToken ct)
    {
        var serial = serialNumber.Trim();
        return db.IoTDevices.IgnoreQueryFilters()
            .AnyAsync(device => !device.IsDeleted && device.SerialNumber == serial && device.Id != exceptId, ct);
    }

    public sealed record RegisterIoTDeviceRequest(
        Guid PatientId,
        [param: Required, StringLength(150, MinimumLength = 1)] string Name,
        [param: Required, StringLength(150, MinimumLength = 1)] string SerialNumber,
        DeviceType Type,
        Guid? DeviceId = null);

    public sealed record UpdateIoTDeviceRequest(
        [param: Required, StringLength(150, MinimumLength = 1)] string Name,
        [param: Required, StringLength(150, MinimumLength = 1)] string SerialNumber,
        DeviceType Type);

    public sealed record IoTMeasurementRequest(
        MeasurementType Type,
        decimal Value,
        [param: Required, StringLength(30, MinimumLength = 1)] string Unit,
        DateTime MeasuredAt);
}
