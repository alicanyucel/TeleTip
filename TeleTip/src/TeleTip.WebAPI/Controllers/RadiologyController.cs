using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MyProject.Domain.Entities;
using MyProject.Infrastructure.Persistence;
using MyProject.WebAPI.Security;
using ApiParticipantRole = MyProject.WebAPI.Contracts.ConsultationParticipantRole;

namespace MyProject.WebAPI.Controllers;

/// <summary>Teleradyoloji siparişlerini, radyoloji raporlarını, kritik sonuçları ve imzalama akışını yönetir.</summary>
[ApiController]
[Authorize(Policy = "DoctorOrPatient")]
[Route("api/radiology")]
public sealed class RadiologyController(AppDbContext db) : ControllerBase
{
    /// <summary>Giriş yapan kullanıcının erişebildiği radyoloji siparişlerini listeler.</summary>
    [HttpGet("orders")]
    public async Task<IActionResult> GetOrders(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return Forbid();

        var query = db.RadiologyOrders.AsNoTracking();
        query = identity.Role == ApiParticipantRole.Patient
            ? query.Where(item => item.PatientId == identity.UserId)
            : query.Where(item => item.OrderingDoctorId == identity.UserId || item.AssignedRadiologistId == identity.UserId);

        return Ok(await query.OrderByDescending(item => item.Priority).ThenByDescending(item => item.CreatedAt).Take(200).ToListAsync(ct));
    }

    /// <summary>Radyoloğunun atanmış veya bekleyen iş listesini listeler.</summary>
    [HttpGet("worklist")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> GetWorklist(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var items = await db.RadiologyOrders.AsNoTracking()
            .Where(item => item.Status != RadiologyOrderStatus.Completed && item.Status != RadiologyOrderStatus.Cancelled)
            .Where(item => item.AssignedRadiologistId == null || item.AssignedRadiologistId == identity.UserId)
            .OrderByDescending(item => item.Priority)
            .ThenBy(item => item.CreatedAt)
            .Take(200)
            .ToListAsync(ct);
        return Ok(items);
    }

    /// <summary>Erişim yetkisi bulunan hasta için radyoloji çalışma siparişi oluşturur.</summary>
    [HttpPost("orders")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CreateOrder(CreateRadiologyOrderRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        if (!await ConsultationAccess.CanAccessPatientAsync(db, request.PatientId, identity, ct))
            return NotFound();
        if (request.DicomStudyId.HasValue)
        {
            var study = await db.DicomStudies.AsNoTracking().FirstOrDefaultAsync(item => item.Id == request.DicomStudyId && item.PatientId == request.PatientId, ct);
            if (study is null) return BadRequest("The DICOM study does not belong to the selected patient.");
        }

        var result = RadiologyOrder.Create(request.PatientId, identity.UserId, request.DicomStudyId,
            request.RequestedExam, request.ClinicalIndication, request.Priority);
        if (result.IsFailure) return BadRequest(result.Error);

        db.RadiologyOrders.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetOrder), new { id = result.Value.Id }, result.Value);
    }

    /// <summary>Sipariş bilgilerini yalnızca siparişi oluşturan doktor günceller.</summary>
    [HttpPut("orders/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateOrder(Guid id, UpdateRadiologyOrderRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == id && item.OrderingDoctorId == identity.UserId, ct);
        if (order is null) return NotFound();

        if (request.DicomStudyId.HasValue && !await db.DicomStudies.AsNoTracking()
                .AnyAsync(item => item.Id == request.DicomStudyId && item.PatientId == order.PatientId, ct))
            return BadRequest("The DICOM study does not belong to the order's patient.");

        var result = order.UpdateDetails(request.DicomStudyId, request.RequestedExam,
            request.ClinicalIndication, request.Priority);
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return Ok(order);
    }

    /// <summary>Siparişi iptal eder; klinik denetim izi için kayıt fiziksel olarak silinmez.</summary>
    [HttpDelete("orders/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CancelOrder(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == id && item.OrderingDoctorId == identity.UserId, ct);
        if (order is null) return NotFound();
        if (await db.RadiologyReports.AnyAsync(item => item.RadiologyOrderId == id, ct))
            return Conflict("An order with an existing report cannot be cancelled or deleted.");

        var result = order.Cancel();
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Yetkili hasta, isteyen doktor veya atanmış radyologun sipariş ayrıntısını döndürür.</summary>
    [HttpGet("orders/{id:guid}")]
    public async Task<IActionResult> GetOrder(Guid id, CancellationToken ct)
    {
        var order = await db.RadiologyOrders.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (order is null || !await CanAccessOrderAsync(order, ct)) return NotFound();
        return Ok(order);
    }

    /// <summary>Siparişin atanmasını veya bir radyoloğa yeniden atanmasını sağlar.</summary>
    [HttpPost("orders/{id:guid}/assign")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> AssignOrder(Guid id, AssignRadiologyOrderRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();

        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == id && item.OrderingDoctorId == identity.UserId, ct);
        if (order is null) return NotFound();
        var result = order.Assign(request.RadiologistId);
        if (result.IsFailure) return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(order);
    }

    /// <summary>Atanan radyoloğun çalışma siparişini değerlendirme aşamasına almasını sağlar.</summary>
    [HttpPost("orders/{id:guid}/start")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> StartOrder(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return Forbid();
        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == id && item.AssignedRadiologistId == identity.UserId, ct);
        if (order is null) return NotFound();
        var result = order.Start();
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return Ok(order);
    }

    /// <summary>Radyoloji raporu bulunduğunda çalışma siparişini tamamlar.</summary>
    [HttpPost("orders/{id:guid}/complete")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CompleteOrder(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return Forbid();
        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == id && item.AssignedRadiologistId == identity.UserId, ct);
        if (order is null) return NotFound();
        if (!await db.RadiologyReports.AnyAsync(item => item.RadiologyOrderId == id && item.Status != RadiologyReportStatus.Draft, ct))
            return Conflict("Final veya preliminary radyoloji raporu olmadan sipariş tamamlanamaz.");
        var result = order.Complete();
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return Ok(order);
    }

    /// <summary>Kullanıcının erişebildiği radyoloji raporlarını listeler.</summary>
    [HttpGet("reports")]
    public async Task<IActionResult> GetReports(CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return Forbid();
        var query = db.RadiologyReports.AsNoTracking();
        query = identity.Role == ApiParticipantRole.Patient
            ? query.Where(item => item.PatientId == identity.UserId)
            : query.Where(item => item.RadiologistId == identity.UserId ||
                db.RadiologyOrders.Any(order => order.Id == item.RadiologyOrderId && order.OrderingDoctorId == identity.UserId));
        return Ok(await query.OrderByDescending(item => item.CreatedAt).Take(200).ToListAsync(ct));
    }

    /// <summary>Atanmış radyoloji uzmanının rapor taslağı oluşturmasını sağlar.</summary>
    [HttpPost("reports")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> CreateReport(CreateRadiologyReportRequest request, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var order = await db.RadiologyOrders.FirstOrDefaultAsync(item => item.Id == request.RadiologyOrderId, ct);
        if (order is null || order.AssignedRadiologistId != identity.UserId) return NotFound();

        var result = RadiologyReport.Create(order.Id, order.PatientId, identity.UserId, order.DicomStudyId,
            request.Findings, request.Impression, request.Recommendation, request.IsCriticalResult);
        if (result.IsFailure) return BadRequest(result.Error);
        db.RadiologyReports.Add(result.Value);
        await db.SaveChangesAsync(ct);
        return CreatedAtAction(nameof(GetReport), new { id = result.Value.Id }, result.Value);
    }

    /// <summary>Radyolog kendi taslak veya ön raporunu günceller; final rapor için amend endpoint'i kullanılır.</summary>
    [HttpPut("reports/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> UpdateReport(Guid id, UpdateRadiologyReportRequest request, CancellationToken ct)
    {
        var report = await GetOwnedReportAsync(id, ct);
        if (report is null) return NotFound();
        var result = report.UpdateDraft(request.Findings, request.Impression, request.Recommendation, request.IsCriticalResult);
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return Ok(report);
    }

    /// <summary>Yalnızca imzalanmamış taslak raporu siler; imzalı ve ön raporlar klinik kayıt olarak korunur.</summary>
    [HttpDelete("reports/{id:guid}")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> DeleteReport(Guid id, CancellationToken ct)
    {
        var report = await GetOwnedReportAsync(id, ct);
        if (report is null) return NotFound();
        if (report.Status != RadiologyReportStatus.Draft)
            return Conflict("Only an unsigned draft report can be deleted. Use the amend workflow for a final report.");

        report.SoftDelete();
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    /// <summary>Yetkili kullanıcıya radyoloji raporunun ayrıntısını döndürür.</summary>
    [HttpGet("reports/{id:guid}")]
    public async Task<IActionResult> GetReport(Guid id, CancellationToken ct)
    {
        var report = await db.RadiologyReports.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (report is null || !await CanAccessReportAsync(report, ct)) return NotFound();
        return Ok(report);
    }

    /// <summary>Taslak raporu ön rapor durumuna geçirir.</summary>
    [HttpPost("reports/{id:guid}/preliminary")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> SubmitPreliminary(Guid id, CancellationToken ct)
    {
        var report = await GetOwnedReportAsync(id, ct);
        if (report is null) return NotFound();
        var result = report.Submit();
        if (result.IsFailure) return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(report);
    }

    /// <summary>Radyoloji raporunu final imzalı rapora dönüştürür.</summary>
    [HttpPost("reports/{id:guid}/sign")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> SignReport(Guid id, CancellationToken ct)
    {
        var report = await GetOwnedReportAsync(id, ct);
        if (report is null) return NotFound();
        var result = report.Sign();
        if (result.IsFailure) return BadRequest(result.Error);

        if (report.IsCriticalResult)
        {
            var order = await db.RadiologyOrders.AsNoTracking().FirstAsync(item => item.Id == report.RadiologyOrderId, ct);
            var existing = await db.CriticalRadiologyResults.AnyAsync(item => item.RadiologyReportId == report.Id, ct);
            if (!existing)
                db.CriticalRadiologyResults.Add(CriticalRadiologyResult.Create(report.Id, order.OrderingDoctorId, "InApp").Value);
        }

        await db.SaveChangesAsync(ct);
        return Ok(report);
    }

    /// <summary>Kritik rapor imzasını ve bütünlük hashini doğrular.</summary>
    [HttpGet("reports/{id:guid}/verify")]
    public async Task<IActionResult> VerifyReport(Guid id, CancellationToken ct)
    {
        var report = await db.RadiologyReports.AsNoTracking().FirstOrDefaultAsync(item => item.Id == id, ct);
        if (report is null || !await CanAccessReportAsync(report, ct)) return NotFound();

        var valid = report.SignatureHash is not null;
        if (valid)
        {
            var canonical = string.Join("\n", report.RadiologyOrderId, report.PatientId, report.RadiologistId,
                report.DicomStudyId, report.Findings, report.Impression, report.Recommendation,
                report.IsCriticalResult, report.SignedAtUtc!.Value.ToUniversalTime().ToString("O"));
            var expected = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical))).ToLowerInvariant();
            valid = CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(expected), Encoding.UTF8.GetBytes(report.SignatureHash));
        }

        return Ok(new { report.Id, report.Status, report.SignedByDoctorId, report.SignedAtUtc, IsValid = valid });
    }

    /// <summary>Final raporda düzeltme/amendman kaydı oluşturur.</summary>
    [HttpPost("reports/{id:guid}/amend")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> AmendReport(Guid id, AmendRadiologyReportRequest request, CancellationToken ct)
    {
        var report = await GetOwnedReportAsync(id, ct);
        if (report is null) return NotFound();
        var result = report.Amend(request.Findings, request.Impression, request.Recommendation);
        if (result.IsFailure) return BadRequest(result.Error);
        await db.SaveChangesAsync(ct);
        return Ok(report);
    }

    /// <summary>Kritik radyoloji sonucunu ilgili doktor adına bildirim olarak kabul eder.</summary>
    [HttpPost("critical-results/{reportId:guid}/acknowledge")]
    [Authorize(Policy = "Doctor")]
    public async Task<IActionResult> AcknowledgeCriticalResult(Guid reportId, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return Forbid();
        var report = await db.RadiologyReports.AsNoTracking().FirstOrDefaultAsync(item => item.Id == reportId, ct);
        if (report is null) return NotFound();
        var order = await db.RadiologyOrders.AsNoTracking().FirstOrDefaultAsync(item => item.Id == report.RadiologyOrderId && item.OrderingDoctorId == identity.UserId, ct);
        if (order is null) return NotFound();

        var resultRecord = await db.CriticalRadiologyResults.FirstOrDefaultAsync(item => item.RadiologyReportId == reportId, ct);
        if (resultRecord is null) return NotFound();
        var result = resultRecord.Acknowledge(identity.UserId);
        if (result.IsFailure) return Conflict(result.Error.Description);
        await db.SaveChangesAsync(ct);
        return Ok(resultRecord);
    }

    private async Task<bool> CanAccessOrderAsync(RadiologyOrder order, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return false;
        return identity.Role == ApiParticipantRole.Patient
            ? order.PatientId == identity.UserId
            : order.OrderingDoctorId == identity.UserId || order.AssignedRadiologistId == identity.UserId;
    }

    private async Task<bool> CanAccessReportAsync(RadiologyReport report, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity)) return false;
        if (identity.Role == ApiParticipantRole.Patient) return report.PatientId == identity.UserId;
        var order = await db.RadiologyOrders.AsNoTracking().FirstOrDefaultAsync(item => item.Id == report.RadiologyOrderId, ct);
        return report.RadiologistId == identity.UserId || order?.OrderingDoctorId == identity.UserId;
    }

    private async Task<RadiologyReport?> GetOwnedReportAsync(Guid id, CancellationToken ct)
    {
        if (!ConsultationAccess.TryGetIdentity(User, out var identity) || identity.Role != ApiParticipantRole.Doctor)
            return null;
        return await db.RadiologyReports.FirstOrDefaultAsync(item => item.Id == id && item.RadiologistId == identity.UserId, ct);
    }

    public sealed record CreateRadiologyOrderRequest(Guid PatientId, Guid? DicomStudyId,
        string RequestedExam, string ClinicalIndication, RadiologyPriority Priority);
    public sealed record AssignRadiologyOrderRequest(Guid RadiologistId);
    public sealed record UpdateRadiologyOrderRequest(Guid? DicomStudyId, string RequestedExam,
        string ClinicalIndication, RadiologyPriority Priority);
    public sealed record CreateRadiologyReportRequest(Guid RadiologyOrderId, string Findings,
        string Impression, string? Recommendation, bool IsCriticalResult);
    public sealed record UpdateRadiologyReportRequest(string Findings, string Impression,
        string? Recommendation, bool IsCriticalResult);
    public sealed record AmendRadiologyReportRequest(string Findings, string Impression, string? Recommendation);
}
